const express = require("express");
const Bag = require("../models/Bag");
const Order = require("../models/Order");
const Transaction = require("../models/Transaction");
const Product = require("../models/Product");
const { logAuditEvent } = require("../utils/auditLogger");
const router = express.Router();
const mongoose = require("mongoose");
const queue = require("../utils/notificationQueue");

async function runTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const result = await fn(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    if (
      error.message.includes("replica set") ||
      error.message.includes("Transaction") ||
      error.code === 20 ||
      error.code === 251 ||
      error.message.includes("does not support retryable writes")
    ) {
      console.warn("[Transaction Fallback] Running checkout without transaction wrapper.");
      return await fn(null);
    }
    throw error;
  } finally {
    session.endSession();
  }
}

function genrateRandomTracking() {
  const carriers = ["Delhivery", "Bluedart", "Ecom Express", "XpressBees"];
  const statusOptions = [
    "Shipped",
    "Out for Delivery",
    "Delivered",
    "In Transit",
  ];
  const locations = ["Mumbai", "Delhi", "Bangalore", "Hyderabad", "Pune"];
  const randomcarrier = carriers[Math.floor(Math.random() * carriers.length)];
  const randomstatusOptions =
    statusOptions[Math.floor(Math.random() * statusOptions.length)];
  const randomlocations =
    locations[Math.floor(Math.random() * locations.length)];

  return {
    number: "TRK" + Math.floor(Math.random() * 10000000),
    carrier: randomcarrier,
    estimatedDelivery: new Date(
      Date.now() + 5 * 24 * 60 * 60 * 1000
    ).toISOString(),
    currentLocation: randomlocations,
    status: randomstatusOptions,
    timeline: [
      {
        status: "Order placed",
        location: "Warehouse",
        timestamp: new Date().toISOString(),
      },
      {
        status: randomstatusOptions,
        location: randomlocations,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

router.post("/create/:userId", async (req, res) => {
  try {
    const userid = req.params.userId;
    
    // Fetch only active items (isSavedForLater: false)
    const bag = await Bag.find({ userId: userid, isSavedForLater: false }).populate("productId");
    if (bag.length === 0) {
      return res.status(400).json({ message: "No active items in the shopping bag" });
    }

    // Validate stock and price changes before transaction
    for (const item of bag) {
      const product = item.productId;
      if (!product) {
        return res.status(400).json({ message: `A product in your cart is no longer available.` });
      }
      if (!product.isActive) {
        return res.status(400).json({ message: `"${product.name}" is no longer active or available for purchase.` });
      }
      if (product.countInStock < item.quantity) {
        return res.status(400).json({ message: `"${product.name}" is out of stock (available: ${product.countInStock}).` });
      }
      if (product.price !== item.priceAtAdding) {
        return res.status(400).json({ message: `Price of "${product.name}" has changed. Please update pricing in your cart first.` });
      }
    }

    const { couponCode } = req.body;
    let discountAmount = 0;
    let isCouponValid = false;

    // Calculate subtotal and tax (5%)
    const subtotal = bag.reduce(
      (sum, item) => sum + (item.productId?.price || 0) * item.quantity,
      0
    );
    const tax = Math.round(subtotal * 0.05);

    if (couponCode) {
      if (couponCode === "DEAL599") {
        const hasQualifyingItem = bag.some(
          (item) => item.productId && item.productId.price < 599
        );
        if (hasQualifyingItem) {
          discountAmount = 50;
          isCouponValid = true;
        } else {
          return res.status(400).json({ message: "Coupon DEAL599 requires at least one active item priced under ₹599 in your bag." });
        }
      } else if (couponCode === "OFF70") {
        const hasQualifyingItem = bag.some((item) => {
          if (!item.productId || !item.productId.discount) return false;
          const discountVal = parseInt(item.productId.discount.replace(/\D/g, ""), 10);
          return !isNaN(discountVal) && discountVal >= 40 && discountVal <= 70;
        });
        if (hasQualifyingItem) {
          discountAmount = Math.round(subtotal * 0.10);
          isCouponValid = true;
        } else {
          return res.status(400).json({ message: "Coupon OFF70 requires at least one active item with 40-70% discount in your bag." });
        }
      } else {
        return res.status(400).json({ message: "Invalid coupon code." });
      }
    }

    const total = Math.max(0, subtotal + tax - discountAmount);

    const orderitem = bag.map((item) => ({
      productId: item.productId._id,
      size: item.size,
      price: item.productId.price,
      quantity: item.quantity,
    }));

    const result = await runTransaction(async (session) => {
      // 1. Decrement stock for each item atomically
      for (const item of bag) {
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: item.productId._id, countInStock: { $gte: item.quantity } },
          { $inc: { countInStock: -item.quantity } },
          { new: true, session }
        );
        if (!updatedProduct) {
          throw new Error(`Insufficient stock for "${item.productId.name}" during checkout race.`);
        }
      }

      // 2. Create and save the order
      const newOrder = new Order({
        userId: userid,
        date: new Date().toISOString(),
        status: "Processing",
        items: orderitem,
        total: total,
        couponCode: isCouponValid ? couponCode : undefined,
        couponDiscount: isCouponValid ? discountAmount : undefined,
        shippingAddress: req.body.shippingAddress,
        paymentMethod: req.body.paymentMethod,
        tracking: genrateRandomTracking(),
      });
      await newOrder.save({ session });

      // 3. Clear only active bag items
      await Bag.deleteMany({ userId: userid, isSavedForLater: false }).session(session);

      // 4. Initialize transaction record and generate invoice ID
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const randomStr = Math.floor(100000 + Math.random() * 900000);
      const invoiceId = `INV-${dateStr}-${randomStr}`;

      const transaction = new Transaction({
        userId: userid,
        orderId: newOrder._id,
        invoiceId,
        paymentMode: req.body.paymentMethod || "Card",
        amount: total,
        currency: "INR",
        status: "Success",
      });
      await transaction.save({ session });

      return { newOrder, transaction };
    });

    const { newOrder, transaction } = result;

    // Audit logs for checkout payment events (non-blocking, after transaction commit)
    await logAuditEvent({
      eventType: "transaction_created",
      userId: userid,
      transactionId: transaction._id,
      metadata: { source: "checkout" },
      updatedValues: transaction.toObject(),
    });

    await logAuditEvent({
      eventType: "payment_initiated",
      userId: userid,
      transactionId: transaction._id,
      metadata: { source: "checkout" },
    });

    await logAuditEvent({
      eventType: "payment_successful",
      userId: userid,
      transactionId: transaction._id,
      metadata: { source: "checkout" },
      updatedValues: { status: "Success" },
    });
    
    const couponAppliedMsg = isCouponValid ? ` (Coupon ${couponCode} applied!)` : "";

    // Trigger payment successful event
    await queue.addJob(
      userid,
      "Payment Successful! 💳",
      `Your payment of ₹${total} for order #${newOrder._id} has been processed successfully.${couponAppliedMsg}`,
      { screen: "orders" }
    );

    // Trigger real-time order confirmation notification
    await queue.addJob(
      userid,
      "Order Confirmed! 🎉",
      `Thank you for shopping with us! Your order #${newOrder._id} of ₹${total} has been placed.${couponAppliedMsg}`,
      { screen: "orders" }
    );

    // Cancel cart abandonment reminder since checkout is complete
    await queue.cancelPendingJobs(userid, "Cart Abandonment Reminder");

    res.status(200).json({ message: "Order placed successfully", order: newOrder, transaction });
  } catch (error) {
    console.error("[API] Checkout Error:", error);
    return res.status(500).json({ message: error.message || "Something went wrong" });
  }
});

// Update order status and trigger event-driven notifications
router.put("/status/:orderId", async (req, res) => {
  const { status } = req.body;
  if (!status) {
    return res.status(400).json({ message: "status is required" });
  }

  const validStatuses = ["Processing", "Confirmed", "Shipped", "Out for Delivery", "Delivered"];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    order.status = status;
    
    // Also update status in tracking timeline if present
    if (order.tracking) {
      order.tracking.status = status;
      order.tracking.timeline.push({
        status: `Order ${status.toLowerCase()}`,
        location: order.tracking.currentLocation || "Transit Hub",
        timestamp: new Date().toISOString(),
      });
    }

    await order.save();

    // Trigger corresponding push notifications based on status change
    if (status === "Confirmed") {
      await queue.addJob(
        order.userId,
        "Order Confirmed! 🎉",
        `Your order #${order._id} has been confirmed and is being processed.`,
        { screen: "orders" }
      );
    } else if (status === "Shipped") {
      const carrierInfo = order.tracking?.carrier ? ` via ${order.tracking.carrier}` : "";
      await queue.addJob(
        order.userId,
        "Order Shipped! 🚚",
        `Great news! Your order #${order._id} has been shipped${carrierInfo}. Tracking ID: ${order.tracking?.number || "N/A"}.`,
        { screen: "orders" }
      );
    } else if (status === "Delivered") {
      await queue.addJob(
        order.userId,
        "Order Delivered! 🎁",
        `Your order #${order._id} has been delivered successfully. We hope you enjoy your purchase!`,
        { screen: "orders" }
      );

      // Enqueue follow-up/feedback notification (e.g. asking for review) 24 hours later
      await queue.addJob(
        order.userId,
        "How is your purchase? 🌟",
        `We'd love to hear your feedback on order #${order._id}! Rate your experience in the app.`,
        { screen: "orders" },
        24 * 60 * 60 * 1000 // 24 hours delay
      );
    } else if (status === "Out for Delivery") {
      await queue.addJob(
        order.userId,
        "Out for Delivery! 📦",
        `Your order #${order._id} is out for delivery and will reach you shortly.`,
        { screen: "orders" }
      );
    }

    res.status(200).json({ message: `Order status updated to ${status} successfully`, order });
  } catch (error) {
    console.error(`[API] Error updating order status:`, error);
    res.status(500).json({ message: "Failed to update order status" });
  }
});
router.get("/user/:userid", async (req, res) => {
  try {
    const order = await Order.find({ userId: req.params.userid }).populate(
      "items.productId"
    );
    res.status(200).json(order);
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Something went wrong" });
  }
});
module.exports = router;