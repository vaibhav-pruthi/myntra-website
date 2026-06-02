const express = require("express");
const DeviceToken = require("../models/DeviceToken");
const NotificationJob = require("../models/NotificationJob");
const queue = require("../utils/notificationQueue");
const router = express.Router();

// Register a push token
router.post("/register", async (req, res) => {
  const { userId, token, platform } = req.body;
  if (!userId || !token) {
    return res.status(400).json({ message: "userId and token are required" });
  }

  try {
    // Map token to user, upserting to prevent duplicates
    const deviceToken = await DeviceToken.findOneAndUpdate(
      { token },
      { userId, token, platform: platform || "web" },
      { upsert: true, new: true }
    );
    console.log(`[API] Registered token for user ${userId}: ${token}`);
    res.status(200).json({ message: "Token registered successfully", deviceToken });
  } catch (error) {
    console.error(`[API] Error registering token:`, error);
    res.status(500).json({ message: "Failed to register token" });
  }
});

// Unregister a push token (on logout)
router.post("/unregister", async (req, res) => {
  const { token } = req.body;
  if (!token) {
    return res.status(400).json({ message: "token is required" });
  }

  try {
    const result = await DeviceToken.deleteOne({ token });
    console.log(`[API] Unregistered token: ${token}`);
    res.status(200).json({ message: "Token unregistered successfully", deleted: result.deletedCount > 0 });
  } catch (error) {
    console.error(`[API] Error unregistering token:`, error);
    res.status(500).json({ message: "Failed to unregister token" });
  }
});

// Trigger a test notification (real-time or scheduled)
router.post("/test-trigger", async (req, res) => {
  const { userId, title, body, delayMs, data } = req.body;
  if (!userId || !title || !body) {
    return res.status(400).json({ message: "userId, title, and body are required" });
  }

  try {
    const delay = parseInt(delayMs) || 0;
    const job = await queue.addJob(userId, title, body, data || {}, delay);
    res.status(200).json({ message: "Test notification enqueued", job });
  } catch (error) {
    console.error(`[API] Error enqueuing test notification:`, error);
    res.status(500).json({ message: "Failed to enqueue test notification" });
  }
});

// Get user notification history/status
router.get("/history/:userId", async (req, res) => {
  try {
    const history = await NotificationJob.find({ userId: req.params.userId })
      .sort({ createdAt: -1 })
      .limit(10);
    res.status(200).json(history);
  } catch (error) {
    console.error(`[API] Error fetching history:`, error);
    res.status(500).json({ message: "Failed to fetch notification history" });
  }
});

// Send a promotional notification to a user or all users
router.post("/promotional", async (req, res) => {
  const { userId, title, body, data } = req.body;
  if (!title || !body) {
    return res.status(400).json({ message: "title and body are required" });
  }

  try {
    if (userId) {
      // Send to a single user
      const job = await queue.addJob(userId, title, body, data || { screen: "index" });
      return res.status(200).json({ message: "Promotional notification enqueued", job });
    } else {
      // Broadcast to all users who have registered device tokens
      const activeTokens = await DeviceToken.find().distinct("userId");
      const jobs = [];
      for (const uid of activeTokens) {
        const job = await queue.addJob(uid, title, body, data || { screen: "index" });
        jobs.push(job);
      }
      return res.status(200).json({ message: `Broadcast enqueued for ${activeTokens.length} users`, jobs });
    }
  } catch (error) {
    console.error(`[API] Error sending promotional notifications:`, error);
    res.status(500).json({ message: "Failed to send promotional notifications" });
  }
});

module.exports = router;
