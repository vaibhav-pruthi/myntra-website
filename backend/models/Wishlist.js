const mongoose = require("mongoose");

const WishlistSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
  },
  { timestamps: true }
);

WishlistSchema.index({ userId: 1 });
WishlistSchema.index({ productId: 1 });

module.exports = mongoose.model("Wishlist", WishlistSchema);
