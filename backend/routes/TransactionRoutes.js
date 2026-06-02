const express = require("express");
const mongoose = require("mongoose");
const PDFDocument = require("pdfkit");
const Transaction = require("../models/Transaction");
const WebhookEvent = require("../models/WebhookEvent");
const Order = require("../models/Order");
const User = require("../models/User");
const { logAuditEvent } = require("../utils/auditLogger");

const router = express.Router();

// Drop legacy unique index if it exists to avoid null key collisions
const cleanupLegacyIndexes = () => {
  if (mongoose.connection.readyState === 1) {
    mongoose.connection.db
      .collection("transactions")
      .dropIndex("webhookEventId_1")
      .catch(() => {});
  } else {
    mongoose.connection.once("connected", () => {
      mongoose.connection.db
        .collection("transactions")
        .dropIndex("webhookEventId_1")
        .catch(() => {});
    });
  }
};
cleanupLegacyIndexes();

// Helper to generate a unique invoice ID
function generateInvoiceId() {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomStr = Math.floor(100000 + Math.random() * 900000);
  return `INV-${dateStr}-${randomStr}`;
}

/**
 * GET /transaction/history
 * Fetch paginated, filtered, and sorted transaction history.
 */
router.get("/history", async (req, res) => {
  const {
    userId,
    page = 1,
    limit = 10,
    startDate,
    endDate,
    status,
    paymentMode,
    minAmount,
    maxAmount,
    transactionId,
    sortBy = "createdAt",
    sortOrder = "desc",
  } = req.query;

  if (!userId) {
    return res.status(400).json({ message: "userId is required" });
  }

  try {
    const filter = { userId: new mongoose.Types.ObjectId(userId) };

    // Date range filter
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        // Extend end date to include the entire day
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    // Status filter
    if (status && status !== "All") {
      filter.status = status;
    }

    // Payment mode filter
    if (paymentMode && paymentMode !== "All") {
      filter.paymentMode = paymentMode;
    }

    // Amount range filter
    if (minAmount || maxAmount) {
      filter.amount = {};
      if (minAmount) filter.amount.$gte = Number(minAmount);
      if (maxAmount) filter.amount.$lte = Number(maxAmount);
    }

    // Search by ID/Invoice ID
    if (transactionId && transactionId.trim() !== "") {
      const trimmedId = transactionId.trim();
      if (mongoose.Types.ObjectId.isValid(trimmedId)) {
        filter.$or = [
          { _id: new mongoose.Types.ObjectId(trimmedId) },
          { invoiceId: { $regex: trimmedId, $options: "i" } },
        ];
      } else {
        filter.invoiceId = { $regex: trimmedId, $options: "i" };
      }
    }

    // Build sorting options
    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === "asc" ? 1 : -1;

    // Execute paginated queries
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.max(1, parseInt(limit));
    const skipNum = (pageNum - 1) * limitNum;

    // Use lean() for read performance optimization
    const transactions = await Transaction.find(filter)
      .sort(sortOptions)
      .skip(skipNum)
      .limit(limitNum)
      .lean();

    const totalRecords = await Transaction.countDocuments(filter);
    const totalPages = Math.ceil(totalRecords / limitNum);

    res.status(200).json({
      transactions,
      totalPages,
      currentPage: pageNum,
      totalRecords,
    });
  } catch (error) {
    console.error("[API] Error fetching transaction history:", error);
    res.status(500).json({ message: "Failed to fetch transaction history" });
  }
});

/**
 * POST /transaction/webhook
 * Idempotent payment webhook handler.
 */
router.post("/webhook", async (req, res) => {
  const { eventId, type, data } = req.body;

  if (!eventId || !type || !data) {
    return res.status(400).json({ message: "eventId, type, and data are required" });
  }

  try {
    // 1. Enforce Webhook Idempotency
    const existingEvent = new WebhookEvent({ eventId });
    await existingEvent.save(); // Fails with code 11000 if already exists
  } catch (error) {
    if (error.code === 11000) {
      console.log(`[Webhook] Duplicate event '${eventId}' ignored.`);
      return res.status(200).json({ message: "Webhook event already processed" });
    }
    throw error;
  }

  try {
    const { orderId, userId, amount, currency = "INR", paymentMode = "Card", status, invoiceId } = data;

    let transaction = await Transaction.findOne({ orderId });
    let order = await Order.findById(orderId);

    const previousStatus = transaction ? transaction.status : null;
    const previousOrderStatus = order ? order.status : null;

    if (type === "payment.initiated") {
      if (!transaction) {
        transaction = new Transaction({
          userId,
          orderId,
          invoiceId: invoiceId || generateInvoiceId(),
          paymentMode,
          amount,
          currency,
          status: "Pending",
        });
        await transaction.save();

        await logAuditEvent({
          eventType: "transaction_created",
          userId,
          transactionId: transaction._id,
          metadata: { eventId, source: "webhook" },
          updatedValues: transaction.toObject(),
        });

        await logAuditEvent({
          eventType: "payment_initiated",
          userId,
          transactionId: transaction._id,
          metadata: { eventId, source: "webhook" },
        });
      }
    } else if (type === "payment.succeeded") {
      if (!transaction) {
        transaction = new Transaction({
          userId,
          orderId,
          invoiceId: invoiceId || generateInvoiceId(),
          paymentMode,
          amount,
          currency,
          status: "Success",
        });
      } else {
        transaction.status = "Success";
      }
      await transaction.save();

      if (order) {
        order.status = "Confirmed";
        if (order.tracking) {
          order.tracking.status = "Confirmed";
          order.tracking.timeline.push({
            status: "Order confirmed",
            location: "Warehouse",
            timestamp: new Date().toISOString(),
          });
        }
        await order.save();
      }

      await logAuditEvent({
        eventType: "payment_successful",
        userId,
        transactionId: transaction._id,
        metadata: { eventId, source: "webhook" },
        previousValues: previousStatus ? { status: previousStatus } : null,
        updatedValues: { status: "Success" },
      });
    } else if (type === "payment.failed") {
      if (!transaction) {
        transaction = new Transaction({
          userId,
          orderId,
          invoiceId: invoiceId || generateInvoiceId(),
          paymentMode,
          amount,
          currency,
          status: "Failed",
        });
      } else {
        transaction.status = "Failed";
      }
      await transaction.save();

      if (order) {
        order.status = "Cancelled";
        await order.save();
      }

      await logAuditEvent({
        eventType: "payment_failed",
        userId,
        transactionId: transaction._id,
        metadata: { eventId, reason: data.failureReason || "Declined by gateway", source: "webhook" },
        previousValues: previousStatus ? { status: previousStatus } : null,
        updatedValues: { status: "Failed" },
      });
    } else if (type === "refund.initiated") {
      if (transaction) {
        transaction.status = "Refunded";
        await transaction.save();

        await logAuditEvent({
          eventType: "refund_initiated",
          userId: transaction.userId,
          transactionId: transaction._id,
          metadata: { eventId, refundAmount: amount, source: "webhook" },
        });
      }
    } else if (type === "refund.completed") {
      if (transaction) {
        transaction.status = "Refunded";
        await transaction.save();

        if (order) {
          order.status = "Refunded";
          await order.save();
        }

        await logAuditEvent({
          eventType: "refund_completed",
          userId: transaction.userId,
          transactionId: transaction._id,
          metadata: { eventId, refundAmount: amount, source: "webhook" },
          previousValues: { status: previousStatus },
          updatedValues: { status: "Refunded" },
        });
      }
    }

    res.status(200).json({ message: "Webhook processed successfully", transactionId: transaction ? transaction._id : null });
  } catch (error) {
    console.error("[Webhook Error] Webhook processing failed:", error);
    res.status(500).json({ message: "Webhook processing failed" });
  }
});

/**
 * GET /transaction/receipt/:transactionId
 * Dynamic, secure PDF Receipt Download.
 */
router.get("/receipt/:transactionId", async (req, res) => {
  const { transactionId } = req.params;
  const { userId } = req.query;

  if (!userId) {
    return res.status(401).json({ message: "Unauthorized: User ID is required" });
  }

  try {
    const transaction = await Transaction.findById(transactionId);
    if (!transaction) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    // Secure Receipt Verification
    if (transaction.userId.toString() !== userId) {
      return res.status(403).json({ message: "Forbidden: You are not authorized to view this receipt" });
    }

    const user = await User.findById(userId).lean();
    const order = await Order.findById(transaction.orderId).lean();

    // Set Response Headers
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=receipt_${transaction.invoiceId}.pdf`);

    // Create PDF Document
    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);

    // Color Theme Styling
    const brandPink = "#ff3f6c";
    const darkGray = "#333333";
    const mutedGray = "#666666";
    const lightGray = "#f4f4f4";

    // 1. Header Band
    doc.rect(0, 0, 612, 15).fill(brandPink);

    // 2. Branding & Title
    doc.fillColor(brandPink).fontSize(28).font("Helvetica-Bold").text("Myntra Clone", 50, 40);
    doc.fillColor(darkGray).fontSize(10).font("Helvetica").text("123 Fashion Blvd, Suite 400", 50, 75);
    doc.text("New York, NY 10001", 50, 90);
    doc.text("support@myntraclone.com", 50, 105);

    doc.fillColor(brandPink).fontSize(14).font("Helvetica-Bold").text("INVOICE / RECEIPT", 300, 40, { width: 262, align: "right" });
    doc.fillColor(darkGray).fontSize(9).font("Helvetica").text(`Invoice ID: ${transaction.invoiceId}`, 300, 60, { width: 262, align: "right" });
    doc.text(`Transaction ID: ${transaction._id}`, 300, 75, { width: 262, align: "right" });
    doc.text(`Date: ${new Date(transaction.createdAt).toLocaleString()}`, 300, 95, { width: 262, align: "right" });

    // Divider line
    doc.moveTo(50, 130).lineTo(562, 130).strokeColor("#dddddd").stroke();

    // 3. Billing Info
    doc.fillColor(brandPink).fontSize(12).font("Helvetica-Bold").text("Billed To:", 50, 150);
    doc.fillColor(darkGray).fontSize(10).font("Helvetica").text(user?.fullName || "Valued Customer", 50, 170);
    doc.text(user?.email || "", 50, 185);
    if (order?.shippingAddress) {
      doc.text(order.shippingAddress, 50, 200, { width: 250 });
    }

    doc.fillColor(brandPink).fontSize(12).font("Helvetica-Bold").text("Payment Info:", 350, 150);
    doc.fillColor(darkGray).fontSize(10).font("Helvetica").text(`Payment Mode: ${transaction.paymentMode}`, 350, 170);
    doc.text(`Currency: ${transaction.currency}`, 350, 185);
    doc.text(`Status: ${transaction.status.toUpperCase()}`, 350, 200);

    // Divider line
    doc.moveTo(50, 240).lineTo(562, 240).strokeColor("#dddddd").stroke();

    // 4. Line Items Table Header
    let y = 260;
    doc.rect(50, y, 512, 22).fill(lightGray);
    doc.fillColor(darkGray).fontSize(10).font("Helvetica-Bold").text("Description", 60, y + 6);
    doc.text("Qty", 350, y + 6, { width: 30, align: "center" });
    doc.text("Unit Price", 400, y + 6, { width: 70, align: "right" });
    doc.text("Amount", 480, y + 6, { width: 70, align: "right" });

    y += 22;

    // Table Body
    if (order && order.items && order.items.length > 0) {
      for (const item of order.items) {
        doc.fillColor(darkGray).fontSize(10).font("Helvetica").text(`Product Purchase (Order #${order._id})`, 60, y + 8);
        doc.text(String(item.quantity || 1), 350, y + 8, { width: 30, align: "center" });
        doc.text(`INR ${item.price}`, 400, y + 8, { width: 70, align: "right" });
        doc.text(`INR ${(item.price * item.quantity).toFixed(2)}`, 480, y + 8, { width: 70, align: "right" });

        y += 24;
        doc.moveTo(50, y).lineTo(562, y).strokeColor("#eeeeee").lineWidth(0.5).stroke();
      }
    } else {
      // General fall-back row
      doc.fillColor(darkGray).fontSize(10).font("Helvetica").text(`Order Purchase (${transaction.orderId})`, 60, y + 8);
      doc.text("1", 350, y + 8, { width: 30, align: "center" });
      doc.text(`INR ${transaction.amount}`, 400, y + 8, { width: 70, align: "right" });
      doc.text(`INR ${transaction.amount.toFixed(2)}`, 480, y + 8, { width: 70, align: "right" });

      y += 24;
      doc.moveTo(50, y).lineTo(562, y).strokeColor("#eeeeee").lineWidth(0.5).stroke();
    }

    // 5. Summary block
    y += 10;
    doc.fillColor(darkGray).fontSize(10).font("Helvetica-Bold").text("Subtotal:", 380, y);
    doc.font("Helvetica").text(`INR ${transaction.amount.toFixed(2)}`, 480, y, { width: 70, align: "right" });

    y += 18;
    doc.font("Helvetica-Bold").text("Tax (GST Incl.):", 380, y);
    doc.font("Helvetica").text("INR 0.00", 480, y, { width: 70, align: "right" });

    y += 20;
    doc.rect(370, y - 4, 192, 28).fill(brandPink);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(11).text("Total Paid:", 380, y + 4);
    doc.text(`INR ${transaction.amount.toFixed(2)}`, 480, y + 4, { width: 70, align: "right" });

    // 6. Footer
    doc.fillColor(mutedGray).fontSize(8).font("Helvetica").text("Thank you for shopping with us!", 50, 700, { align: "center" });
    doc.text(`Receipt Generated at: ${new Date().toLocaleString()}`, 50, 715, { align: "center" });

    doc.end();

    // Audit generated receipt
    await logAuditEvent({
      eventType: "receipt_generated",
      userId,
      transactionId: transaction._id,
      metadata: { invoiceId: transaction.invoiceId },
    });
  } catch (error) {
    console.error("[API] Error generating receipt PDF:", error);
    res.status(500).json({ message: "Failed to generate receipt PDF" });
  }
});

/**
 * GET /transaction/export
 * Memory-efficient, streaming CSV export of filtered transactions.
 */
router.get("/export", async (req, res) => {
  const {
    userId,
    startDate,
    endDate,
    status,
    paymentMode,
    minAmount,
    maxAmount,
    transactionId,
    sortBy = "createdAt",
    sortOrder = "desc",
  } = req.query;

  if (!userId) {
    return res.status(400).json({ message: "userId is required" });
  }

  try {
    const filter = { userId: new mongoose.Types.ObjectId(userId) };

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (status && status !== "All") {
      filter.status = status;
    }

    if (paymentMode && paymentMode !== "All") {
      filter.paymentMode = paymentMode;
    }

    if (minAmount || maxAmount) {
      filter.amount = {};
      if (minAmount) filter.amount.$gte = Number(minAmount);
      if (maxAmount) filter.amount.$lte = Number(maxAmount);
    }

    if (transactionId && transactionId.trim() !== "") {
      const trimmedId = transactionId.trim();
      if (mongoose.Types.ObjectId.isValid(trimmedId)) {
        filter.$or = [
          { _id: new mongoose.Types.ObjectId(trimmedId) },
          { invoiceId: { $regex: trimmedId, $options: "i" } },
        ];
      } else {
        filter.invoiceId = { $regex: trimmedId, $options: "i" };
      }
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === "asc" ? 1 : -1;

    // Set streaming CSV response headers
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename=transactions_export_${Date.now()}.csv`);

    // Write Header Row
    res.write("Transaction ID,Invoice ID,Order ID,Payment Mode,Amount,Currency,Status,Created At\n");

    // Retrieve cursor and stream rows line-by-line
    const cursor = Transaction.find(filter).sort(sortOptions).cursor();
    let recordsCount = 0;

    for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
      const row = [
        doc._id,
        doc.invoiceId,
        doc.orderId,
        doc.paymentMode,
        doc.amount,
        doc.currency,
        doc.status,
        doc.createdAt ? doc.createdAt.toISOString() : "",
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(",");

      res.write(row + "\n");
      recordsCount++;
    }

    res.end();

    // Log audit event
    await logAuditEvent({
      eventType: "export_generated",
      userId,
      metadata: {
        recordsCount,
        filters: { startDate, endDate, status, paymentMode, minAmount, maxAmount, transactionId },
      },
    });
  } catch (error) {
    console.error("[API] Error exporting transactions CSV:", error);
    // Express may have already sent headers, handle gracefully
    if (!res.headersSent) {
      res.status(500).json({ message: "Failed to export CSV" });
    }
  }
});

/**
 * POST /transaction/seed/:userId
 * Seed 10,000 mock transactions for performance testing.
 */
router.post("/seed/:userId", async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({ message: "userId is required" });
  }

  try {
    // 1. Clean existing records for this user (for testing repeatability)
    await Transaction.deleteMany({ userId });

    // 2. Setup mocking helpers
    const paymentModes = ["Card", "UPI", "NetBanking", "COD", "Wallet"];
    const statuses = ["Success", "Pending", "Failed", "Refunded"];
    const recordsToCreate = 10000;
    const transactionsData = [];
    const now = Date.now();

    // Pre-locate/Mock an orderId so validation works
    let mockOrderId = new mongoose.Types.ObjectId();
    const existingOrder = await Order.findOne({ userId });
    if (existingOrder) {
      mockOrderId = existingOrder._id;
    }

    console.log(`[Seeding] Starting seeding of ${recordsToCreate} transactions for user ${userId}...`);

    for (let i = 0; i < recordsToCreate; i++) {
      // Stagger dates over the last 12 months
      const randomDaysAgo = Math.random() * 365;
      const createdAtDate = new Date(now - randomDaysAgo * 24 * 60 * 60 * 1000);

      // Determine statuses based on simple weights: 80% Success, 10% Pending, 5% Failed, 5% Refunded
      const rand = Math.random();
      let status = "Success";
      if (rand < 0.1) status = "Pending";
      else if (rand < 0.15) status = "Failed";
      else if (rand < 0.2) status = "Refunded";

      const amount = Math.floor(100 + Math.random() * 4900); // 100 to 5000 INR
      const paymentMode = paymentModes[Math.floor(Math.random() * paymentModes.length)];

      const dateStr = createdAtDate.toISOString().slice(0, 10).replace(/-/g, "");
      const indexStr = String(i).padStart(5, "0");
      const randomStr = Math.floor(1000 + Math.random() * 9000);
      const invoiceId = `INV-${dateStr}-${indexStr}-${randomStr}`;

      transactionsData.push({
        userId: new mongoose.Types.ObjectId(userId),
        orderId: mockOrderId,
        invoiceId,
        paymentMode,
        amount,
        currency: "INR",
        status,
        createdAt: createdAtDate,
        updatedAt: createdAtDate,
      });
    }

    // Batch insert using insertMany (highly optimized)
    await Transaction.insertMany(transactionsData);

    console.log(`[Seeding] Completed seeding ${recordsToCreate} transactions!`);

    // Log audit event
    await logAuditEvent({
      eventType: "export_generated", // using a placeholder event or register custom if needed
      userId,
      metadata: { message: `Seeded 10,000 transactions for testing.` },
    });

    res.status(200).json({ message: `Successfully seeded ${recordsToCreate} mock transaction records` });
  } catch (error) {
    console.error("[Seeding Error] Failed to seed records:", error);
    res.status(500).json({ message: "Failed to seed transaction records" });
  }
});

module.exports = router;
