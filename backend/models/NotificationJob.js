const mongoose = require("mongoose");

const notificationJobSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true },
  body: { type: String, required: true },
  data: { type: Object, default: {} },
  scheduledAt: { type: Date, required: true, default: Date.now },
  status: {
    type: String,
    enum: ["pending", "processing", "completed", "failed"],
    default: "pending",
  },
  attempts: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 3 },
  error: { type: String },
  lastAttemptAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

notificationJobSchema.index({ status: 1, scheduledAt: 1 });

module.exports = mongoose.model("NotificationJob", notificationJobSchema);
