const mongoose = require("mongoose");

const AuditLogSchema = new mongoose.Schema({
  eventType: {
    type: String,
    enum: [
      "transaction_created",
      "payment_initiated",
      "payment_successful",
      "payment_failed",
      "refund_initiated",
      "refund_completed",
      "receipt_generated",
      "export_generated",
    ],
    required: true,
  },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: "Transaction", index: true },
  timestamp: { type: Date, default: Date.now, index: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  previousValues: { type: mongoose.Schema.Types.Mixed, default: null },
  updatedValues: { type: mongoose.Schema.Types.Mixed, default: null },
});

module.exports = mongoose.model("AuditLog", AuditLogSchema);
