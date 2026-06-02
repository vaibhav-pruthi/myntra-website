const RecentlyViewed = require("../models/RecentlyViewed");
const config = require("../config/recommendationConfig");

function startCleanupScheduler() {
  const retentionPeriodDays = config.historyRetentionDays || 30;
  
  // Run once every 24 hours
  const intervalMs = 24 * 60 * 60 * 1000;
  
  console.log(`[RecentlyViewed Cleanup] Scheduler initialized. Pruning views older than ${retentionPeriodDays} days every 24 hours.`);
  
  const runCleanup = async () => {
    try {
      const cutoffDate = new Date(Date.now() - retentionPeriodDays * 24 * 60 * 60 * 1000);
      
      const result = await RecentlyViewed.updateMany(
        {},
        { $pull: { products: { viewedAt: { $lt: cutoffDate } } } }
      );
      
      console.log(`[RecentlyViewed Cleanup] Pruned views before ${cutoffDate.toLocaleDateString()}. Documents modified: ${result.modifiedCount}`);
    } catch (err) {
      console.error("[RecentlyViewed Cleanup] Pruning job failed:", err);
    }
  };

  // Run cleanup once on server start (5 seconds delay)
  setTimeout(runCleanup, 5000);
  
  // Schedule periodic cleanup
  setInterval(runCleanup, intervalMs);
}

module.exports = { startCleanupScheduler };
