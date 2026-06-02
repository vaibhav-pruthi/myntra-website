const NotificationJob = require("../models/NotificationJob");
const DeviceToken = require("../models/DeviceToken");

/**
 * Enqueue a new notification job.
 * @param {string} userId - ID of the target user.
 * @param {string} title - Notification title.
 * @param {string} body - Notification body.
 * @param {object} data - Extra custom data.
 * @param {number} delayMs - Optional delay before sending.
 */
async function addJob(userId, title, body, data = {}, delayMs = 0) {
  try {
    const scheduledAt = new Date(Date.now() + delayMs);
    const newJob = new NotificationJob({
      userId,
      title,
      body,
      data,
      scheduledAt,
    });
    await newJob.save();
    console.log(`[Queue] Enqueued job for user ${userId}: "${title}" at ${scheduledAt.toISOString()}`);
    return newJob;
  } catch (error) {
    console.error(`[Queue] Error enqueuing job:`, error);
  }
}

/**
 * Cancel pending jobs matching criteria.
 * @param {string} userId - ID of the user.
 * @param {string} titleQuery - Substring of the title to cancel.
 */
async function cancelPendingJobs(userId, titleQuery) {
  try {
    const result = await NotificationJob.deleteMany({
      userId,
      status: "pending",
      title: { $regex: titleQuery, $options: "i" },
    });
    console.log(`[Queue] Cancelled ${result.deletedCount} pending jobs for user ${userId}`);
    return result.deletedCount;
  } catch (error) {
    console.error(`[Queue] Error cancelling jobs:`, error);
  }
}

/**
 * Sends a notification payload to Expo Push API.
 * Handles response status and purges unregistered/invalid tokens.
 */
async function sendToExpo(tokens, title, body, data) {
  if (tokens.length === 0) return { success: true };

  const expoUrl = "https://exp.host/--/api/v2/push/send";
  const messages = tokens.map((token) => ({
    to: token.token,
    title,
    body,
    data,
  }));

  try {
    const response = await fetch(expoUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(messages),
    });

    if (!response.ok) {
      throw new Error(`Expo Push API response status ${response.status}`);
    }

    const result = await response.json();
    console.log(`[Expo API] Response received:`, JSON.stringify(result));

    // Expo response data is an array corresponding to message tokens
    if (result && Array.isArray(result.data)) {
      for (let i = 0; i < result.data.length; i++) {
        const statusItem = result.data[i];
        const targetToken = tokens[i];
        if (statusItem.status === "error") {
          console.error(`[Expo API] Error for token ${targetToken.token}: ${statusItem.message}`);
          if (statusItem.details && statusItem.details.error === "DeviceNotRegistered") {
            // Automatically purge invalid/unregistered token
            console.log(`[Queue] Purging invalid/unregistered token: ${targetToken.token}`);
            await DeviceToken.deleteOne({ _id: targetToken._id });
          }
        }
      }
    }
    return { success: true };
  } catch (error) {
    console.error(`[Expo API] Network/HTTP error:`, error);
    return { success: false, error: error.message };
  }
}

/**
 * Process a single notification job.
 */
async function processJob(job) {
  console.log(`[Queue] Processing job ${job._id} for user ${job.userId}`);
  
  // 1. Rate Limiting Check: Max 50 completed notifications per user in last hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentCount = await NotificationJob.countDocuments({
    userId: job.userId,
    status: "completed",
    lastAttemptAt: { $gte: oneHourAgo },
  });

  if (recentCount >= 50) {
    console.warn(`[Queue] Job ${job._id} skipped: Rate limit of 50/hr exceeded for user ${job.userId}`);
    job.status = "failed";
    job.error = "Rate limit exceeded (max 50 per hour)";
    await job.save();
    return;
  }

  // 2. Fetch target device tokens
  const tokens = await DeviceToken.find({ userId: job.userId });
  if (tokens.length === 0) {
    console.log(`[Queue] No registered tokens for user ${job.userId}. Marking completed.`);
    job.status = "completed";
    await job.save();
    return;
  }

  // Partition tokens into native and web/mock
  const nativeTokens = tokens.filter(
    (t) => t.platform === "ios" || t.platform === "android"
  );
  const webTokens = tokens.filter(
    (t) => t.platform === "web" || t.token.includes("web-mock")
  );

  // 3. Send notifications
  let sendResult = { success: true };
  if (nativeTokens.length > 0) {
    sendResult = await sendToExpo(nativeTokens, job.title, job.body, job.data);
  } else {
    console.log(`[Queue] No native tokens to send via Expo for user ${job.userId} (found ${webTokens.length} web tokens). Marking completed directly.`);
  }

  if (sendResult.success) {
    job.status = "completed";
    job.error = undefined;
  } else {
    // Increment attempts and decide if we retry or fail
    job.attempts += 1;
    if (job.attempts >= job.maxAttempts) {
      job.status = "failed";
      job.error = sendResult.error || "Max attempts exceeded";
    } else {
      // Exponential backoff retry delay: (2 ^ attempts) minutes
      const backoffMinutes = Math.pow(2, job.attempts);
      job.status = "pending";
      job.scheduledAt = new Date(Date.now() + backoffMinutes * 60 * 1000);
      job.error = `Attempt failed: ${sendResult.error}. Retrying in ${backoffMinutes}m.`;
      console.log(`[Queue] Job ${job._id} rescheduled for ${job.scheduledAt.toISOString()}`);
    }
  }

  await job.save();
}

/**
 * Starts the recurring queue processor.
 */
function startProcessor() {
  console.log(`[Queue] Starting background job queue processor...`);
  
  setInterval(async () => {
    try {
      // Find a pending job ready to be run, sort by schedule time
      const job = await NotificationJob.findOneAndUpdate(
        { status: "pending", scheduledAt: { $lte: new Date() } },
        { status: "processing", lastAttemptAt: new Date() },
        { new: true, sort: { scheduledAt: 1 } }
      );

      if (job) {
        await processJob(job);
      }
    } catch (error) {
      console.error(`[Queue Processor] Error polling pending jobs:`, error);
    }
  }, 5000); // Poll every 5 seconds
}

module.exports = {
  addJob,
  cancelPendingJobs,
  startProcessor,
};
