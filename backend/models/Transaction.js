const mongoose = require("mongoose");

const TransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    invoiceId: { type: String, required: true, unique: true },
    paymentMode: { type: String, required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: ["Pending", "Success", "Failed", "Refunded"],
      required: true,
      default: "Pending",
    },
  },
  { timestamps: true }
);

// Indexes for performance
TransactionSchema.index({ userId: 1, createdAt: -1 });
TransactionSchema.index({ invoiceId: 1 });
TransactionSchema.index({ status: 1 });
TransactionSchema.index({ paymentMode: 1 });
TransactionSchema.index({ amount: 1 });

module.exports = mongoose.model("Transaction", TransactionSchema);
