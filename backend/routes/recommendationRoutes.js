const express = require("express");
const { generateRecommendations, clearUserCache, monitoringStats } = require("../services/recommendationService");
const router = express.Router();

// 1. GET PERSONALIZED RECOMMENDATIONS
router.get("/", async (req, res) => {
  const { userId, currentProductId, limit } = req.query;
  const parsedLimit = parseInt(limit, 10) || 10;

  try {
    const recommendations = await generateRecommendations(userId, currentProductId, parsedLimit);
    res.status(200).json(recommendations);
  } catch (error) {
    console.error("[API] Error in GET /recommendations:", error);
    res.status(500).json({ message: "Failed to generate recommendations" });
  }
});

// 2. REFRESH RECOMMENDATIONS (Clear Cache)
router.post("/:userId/refresh", async (req, res) => {
  const { userId } = req.params;
  try {
    clearUserCache(userId);
    res.status(200).json({ message: "Recommendation cache cleared successfully." });
  } catch (error) {
    console.error("[API] Error in POST /recommendations/:userId/refresh:", error);
    res.status(500).json({ message: "Failed to refresh recommendations" });
  }
});

// 3. MONITORING & PERFORMANCE METRICS
router.get("/monitoring/metrics", (req, res) => {
  try {
    const total = monitoringStats.totalRequests;
    const hits = monitoringStats.cacheHits;
    const hitRate = total > 0 ? (hits / total) * 100 : 0;
    
    let avgTime = 0;
    if (monitoringStats.generationTimesMs.length > 0) {
      const sum = monitoringStats.generationTimesMs.reduce((a, b) => a + b, 0);
      avgTime = sum / monitoringStats.generationTimesMs.length;
    }

    res.status(200).json({
      totalRequests: total,
      cacheHits: hits,
      cacheMisses: monitoringStats.cacheMisses,
      cacheHitRate: `${hitRate.toFixed(2)}%`,
      averageGenerationTimeMs: `${avgTime.toFixed(2)}ms`,
      errorsCount: monitoringStats.errorsCount
    });
  } catch (error) {
    console.error("[API] Error in GET /recommendations/monitoring/metrics:", error);
    res.status(500).json({ message: "Failed to load monitoring metrics" });
  }
});

module.exports = router;
