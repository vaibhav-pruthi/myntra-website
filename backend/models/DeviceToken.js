const mongoose = require("mongoose");

const deviceTokenSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  token: { type: String, required: true, unique: true },
  platform: { type: String, enum: ["web", "ios", "android"], default: "web" },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("DeviceToken", deviceTokenSchema);
