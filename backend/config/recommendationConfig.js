module.exports = {
  weights: {
    categorySimilarity: 0.4,
    wishlistOverlap: 0.3,
    browsingHistory: 0.2,
    popularity: 0.1
  },
  historyLimit: 50,
  historyRetentionDays: 30,
  cacheDurationMs: 60 * 1000 // Cache user recommendations for 1 minute
};
