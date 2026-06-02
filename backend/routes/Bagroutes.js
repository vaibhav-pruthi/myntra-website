const express = require("express");
const mongoose = require("mongoose");
const Bag = require("../models/Bag");
const Product = require("../models/Product");
const queue = require("../utils/notificationQueue");
const router = express.Router();

// Helper to execute operations in a transaction if supported, or fallback to standard execution
async function runTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const result = await fn(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    await session.abortTransaction();
    // Fall back for standalone MongoDB deployments where transactions are not supported
    if (
      error.message.includes("replica set") ||
      error.message.includes("Transaction") ||
      error.code === 20 ||
      error.code === 251 ||
      error.message.includes("does not support retryable writes")
    ) {
      console.warn("[Transaction Fallback] Running operation without transaction wrapper.");
      return await fn(null);
    }
    throw error;
  } finally {
    session.endSession();
  }
}

// Helper to schedule cart abandonment reminders
async function refreshCartReminder(userId) {
  if (!userId) return;
  try {
    await queue.cancelPendingJobs(userId, "Cart Abandonment Reminder");
    await queue.addJob(
      userId,
      "Cart Abandonment Reminder",
      "You left items in your shopping bag! Complete your order now and get free shipping.",
      { screen: "bag" },
      15 * 60 * 1000 // 15 minutes delay
    );
  } catch (err) {
    console.error("Error refreshing cart abandonment reminder:", err);
  }
}

// 1. GET ALL CART ITEMS (Active + Saved)
router.get("/:userid", async (req, res) => {
  try {
    const bag = await Bag.find({ userId: req.params.userid }).populate("productId");
    res.status(200).json(bag);
  } catch (error) {
    console.error("[API] Error fetching bag:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
});

// 2. ADD ITEM TO CART (with Stock Verification and Duplicate Mitigation)
router.post("/", async (req, res) => {
  const { userId, productId, size, quantity } = req.body;
  const qty = parseInt(quantity, 10) || 1;

  if (!userId || !productId || !size) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  try {
    // Verify product exists, is active, and check stock
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (!product.isActive) {
      return res.status(400).json({ message: "This product is currently unavailable" });
    }
    if (qty > product.countInStock) {
      return res.status(400).json({ message: `Only ${product.countInStock} items available in stock` });
    }

    // Try finding existing active item to update quantity atomically
    let attempts = 0;
    while (attempts < 3) {
      const existingActive = await Bag.findOne({ userId, productId, size, isSavedForLater: false });

      if (existingActive) {
        const newQty = existingActive.quantity + qty;
        if (newQty > product.countInStock) {
          return res.status(400).json({ message: `Cannot add more. Total in cart would exceed stock of ${product.countInStock}` });
        }

        // Use versioning (optimistic locking) to update quantity safely
        const updated = await Bag.findOneAndUpdate(
          { _id: existingActive._id, __v: existingActive.__v },
          { quantity: newQty, $inc: { __v: 1 } },
          { new: true }
        );

        if (updated) {
          await refreshCartReminder(userId);
          return res.status(200).json(updated);
        }
        // If updated is null, a race occurred. Loop to retry.
        attempts++;
      } else {
        // Create new active item
        try {
          const newBagItem = new Bag({
            userId,
            productId,
            size,
            quantity: qty,
            isSavedForLater: false,
            priceAtAdding: product.price
          });
          const savedItem = await newBagItem.save();
          await refreshCartReminder(userId);
          return res.status(200).json(savedItem);
        } catch (saveError) {
          // Handle unique index duplicate key error
          if (saveError.code === 11000) {
            attempts++; // Duplicate entry occurred, retry and find/update existing
          } else {
            throw saveError;
          }
        }
      }
    }

    return res.status(409).json({ message: "Concurrent modification conflict. Please try again." });

  } catch (error) {
    console.error("[API] Error adding to bag:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
});

// 3. UPDATE QUANTITY (with Stock Check and Versioned Optimistic Locking)
router.put("/:itemid", async (req, res) => {
  const { quantity, version } = req.body;
  const newQty = parseInt(quantity, 10);

  if (newQty === undefined || isNaN(newQty) || newQty <= 0) {
    return res.status(400).json({ message: "Invalid quantity" });
  }

  try {
    const bagItem = await Bag.findById(req.params.itemid).populate("productId");
    if (!bagItem) {
      return res.status(404).json({ message: "Bag item not found" });
    }

    const product = bagItem.productId;
    if (!product) {
      return res.status(404).json({ message: "Associated product not found" });
    }

    if (!product.isActive) {
      return res.status(400).json({ message: "This product is no longer active" });
    }

    if (newQty > product.countInStock) {
      return res.status(400).json({ message: `Requested quantity exceeds available stock (${product.countInStock})` });
    }

    // Build version query
    const query = { _id: req.params.itemid };
    if (version !== undefined) {
      query.__v = version;
    } else if (bagItem.__v !== undefined) {
      query.__v = bagItem.__v;
    }

    // Update with version key increment
    const updatedBag = await Bag.findOneAndUpdate(
      query,
      { quantity: newQty, $inc: { __v: 1 } },
      { new: true }
    );

    if (!updatedBag) {
      return res.status(409).json({ message: "Cart was updated on another device. Please refresh." });
    }

    await refreshCartReminder(updatedBag.userId);
    res.status(200).json(updatedBag);

  } catch (error) {
    console.error("[API] Error updating bag item:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

// 4. DELETE ITEM
router.delete("/:itemid", async (req, res) => {
  try {
    const deleted = await Bag.findByIdAndDelete(req.params.itemid);
    if (deleted) {
      await refreshCartReminder(deleted.userId);
    }
    res.status(200).json({ message: "Item removed from bag" });
  } catch (error) {
    console.error("[API] Error deleting bag item:", error);
    return res.status(500).json({ message: "Error removing item from bag" });
  }
});

// 5. MOVE TO SAVE FOR LATER (Atomic transaction)
router.post("/:itemid/save-for-later", async (req, res) => {
  try {
    const result = await runTransaction(async (session) => {
      const activeItem = await Bag.findById(req.params.itemid).session(session);
      if (!activeItem) {
        throw new Error("Cart item not found");
      }
      if (activeItem.isSavedForLater) {
        return { status: 400, message: "Item is already saved for later" };
      }

      // Check if a saved-for-later item already exists
      const existingSaved = await Bag.findOne({
        userId: activeItem.userId,
        productId: activeItem.productId,
        size: activeItem.size,
        isSavedForLater: true
      }).session(session);

      if (existingSaved) {
        // Merge quantities
        existingSaved.quantity += activeItem.quantity;
        await existingSaved.save({ session });
        await Bag.deleteOne({ _id: activeItem._id }).session(session);
      } else {
        // Move item to saved state
        activeItem.isSavedForLater = true;
        await activeItem.save({ session });
      }

      return { status: 200, userId: activeItem.userId };
    });

    if (result.status === 200) {
      await refreshCartReminder(result.userId);
      return res.status(200).json({ message: "Item saved for later" });
    } else {
      return res.status(result.status).json({ message: result.message });
    }

  } catch (error) {
    console.error("[API] Error saving for later:", error);
    return res.status(500).json({ message: error.message || "Failed to save for later" });
  }
});

// 6. MOVE TO ACTIVE CART (Atomic transaction + Stock Check)
router.post("/:itemid/move-to-cart", async (req, res) => {
  try {
    const result = await runTransaction(async (session) => {
      const savedItem = await Bag.findById(req.params.itemid).populate("productId").session(session);
      if (!savedItem) {
        throw new Error("Saved item not found");
      }
      if (!savedItem.isSavedForLater) {
        return { status: 400, message: "Item is already in cart" };
      }

      const product = savedItem.productId;
      if (!product || !product.isActive) {
        return { status: 400, message: "Product is no longer available" };
      }

      // Check if a matching active item already exists
      const existingActive = await Bag.findOne({
        userId: savedItem.userId,
        productId: savedItem.productId,
        size: savedItem.size,
        isSavedForLater: false
      }).session(session);

      const targetQty = existingActive ? (existingActive.quantity + savedItem.quantity) : savedItem.quantity;
      if (targetQty > product.countInStock) {
        return { status: 400, message: `Cannot move to cart. Stock is limited to ${product.countInStock} items.` };
      }

      if (existingActive) {
        existingActive.quantity = targetQty;
        // Also update adding price to current product price
        existingActive.priceAtAdding = product.price;
        await existingActive.save({ session });
        await Bag.deleteOne({ _id: savedItem._id }).session(session);
      } else {
        savedItem.isSavedForLater = false;
        savedItem.priceAtAdding = product.price;
        await savedItem.save({ session });
      }

      return { status: 200, userId: savedItem.userId };
    });

    if (result.status === 200) {
      await refreshCartReminder(result.userId);
      return res.status(200).json({ message: "Item moved to active cart" });
    } else {
      return res.status(result.status).json({ message: result.message });
    }

  } catch (error) {
    console.error("[API] Error moving to cart:", error);
    return res.status(500).json({ message: error.message || "Failed to move to cart" });
  }
});

// 7. VALIDATE CART (Detect stock/pricing/inactivity changes)
router.post("/:userid/validate", async (req, res) => {
  try {
    const activeItems = await Bag.find({ userId: req.params.userid, isSavedForLater: false }).populate("productId");

    let isValid = true;
    const notifications = [];
    const errors = [];

    for (const item of activeItems) {
      const product = item.productId;
      if (!product) {
        isValid = false;
        errors.push(`Product "${item.size}" in your cart has been deleted/discontinued.`);
        continue;
      }

      if (!product.isActive) {
        isValid = false;
        errors.push(`"${product.name}" is no longer active or available.`);
      }

      if (product.countInStock < item.quantity) {
        isValid = false;
        errors.push(`"${product.name}" is out of stock or does not have ${item.quantity} units available.`);
      }

      if (product.price !== item.priceAtAdding) {
        // Price changed
        notifications.push(
          `Price for "${product.name}" (${item.size}) changed from ₹${item.priceAtAdding} to ₹${product.price}.`
        );
      }
    }

    res.status(200).json({
      isValid: isValid && notifications.length === 0, // pricing changes need client refresh/acknowledgment
      notifications,
      errors
    });
  } catch (error) {
    console.error("[API] Error validating cart:", error);
    res.status(500).json({ message: "Validation failed" });
  }
});

// 8. REFRESH PRICING (Sync priceAtAdding to current prices)
router.post("/:userid/refresh-pricing", async (req, res) => {
  try {
    const items = await Bag.find({ userId: req.params.userid }).populate("productId");
    let updatedCount = 0;

    for (const item of items) {
      if (item.productId && item.priceAtAdding !== item.productId.price) {
        item.priceAtAdding = item.productId.price;
        await item.save();
        updatedCount++;
      }
    }

    res.status(200).json({ message: `Pricing refreshed for ${updatedCount} items` });
  } catch (error) {
    console.error("[API] Error refreshing pricing:", error);
    res.status(500).json({ message: "Failed to refresh pricing" });
  }
});

module.exports = router;
