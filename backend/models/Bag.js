const mongoose = require("mongoose");

const BagItemSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    size: { type: String, required: true },
    quantity: { type: Number, required: true, default: 1 },
    isSavedForLater: { type: Boolean, default: false },
    priceAtAdding: { type: Number, required: true },
  },
  { timestamps: true }
);

// Ensure unique index to prevent duplicate entries for user, product, size, and status
BagItemSchema.index(
  { userId: 1, productId: 1, size: 1, isSavedForLater: 1 },
  { unique: true }
);

module.exports = mongoose.model("Bag", BagItemSchema);

