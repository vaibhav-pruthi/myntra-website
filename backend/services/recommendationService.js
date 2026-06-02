const mongoose = require("mongoose");
const Product = require("../models/Product");
const Wishlist = require("../models/Wishlist");
const RecentlyViewed = require("../models/RecentlyViewed");
const Order = require("../models/Order");
const Category = require("../models/Category");
const Bag = require("../models/Bag");
const config = require("../config/recommendationConfig");

// Caching layer maps
const recommendationCache = new Map(); // userId -> { recommendations, timestamp }
let popularityCache = { scores: new Map(), expiresAt: 0 };

// Monitoring counters
const monitoringStats = {
  totalRequests: 0,
  cacheHits: 0,
  cacheMisses: 0,
  generationTimesMs: [],
  errorsCount: 0
};

// Log metrics helper
function logMetrics(action, timeTakenMs, cacheStatus) {
  monitoringStats.totalRequests++;
  if (cacheStatus === "hit") {
    monitoringStats.cacheHits++;
  } else {
    monitoringStats.cacheMisses++;
  }
  monitoringStats.generationTimesMs.push(timeTakenMs);
  // Keep last 1000 generation times to prevent memory bloat
  if (monitoringStats.generationTimesMs.length > 1000) {
    monitoringStats.generationTimesMs.shift();
  }
  console.log(`[Recommendation Engine] Action: ${action} | Time: ${timeTakenMs}ms | Cache: ${cacheStatus}`);
}

/**
 * Calculates global popularity scores for all products.
 * popularity = (sales * 5) + (bag * 2) + (wishlist * 1)
 */
async function getPopularityScores() {
  const now = Date.now();
  if (popularityCache.expiresAt > now) {
    return popularityCache.scores;
  }

  const scores = new Map();

  try {
    // 1. Wishlist Counts
    const wishlistCounts = await Wishlist.aggregate([
      { $group: { _id: "$productId", count: { $sum: 1 } } }
    ]);
    wishlistCounts.forEach((item) => {
      if (item._id) {
        scores.set(item._id.toString(), (scores.get(item._id.toString()) || 0) + item.count * 1);
      }
    });

    // 2. Bag Counts
    const bagCounts = await Bag.aggregate([
      { $group: { _id: "$productId", count: { $sum: "$quantity" } } }
    ]);
    bagCounts.forEach((item) => {
      if (item._id) {
        scores.set(item._id.toString(), (scores.get(item._id.toString()) || 0) + item.count * 2);
      }
    });

    // 3. Sales/Order Counts
    // Supports both "items" and "item" fields in order schemas for resiliency
    const orders = await Order.find({});
    orders.forEach((order) => {
      const orderItems = order.items || order.item || [];
      orderItems.forEach((item) => {
        if (item.productId) {
          const prodIdStr = item.productId.toString();
          scores.set(prodIdStr, (scores.get(prodIdStr) || 0) + (item.quantity || 1) * 5);
        }
      });
    });

    // Normalize scores [0, 1]
    let maxScore = 0;
    scores.forEach((val) => {
      if (val > maxScore) maxScore = val;
    });

    const normalizedScores = new Map();
    scores.forEach((val, key) => {
      normalizedScores.set(key, maxScore > 0 ? val / maxScore : 0);
    });

    // Cache popularity for 5 minutes
    popularityCache = {
      scores: normalizedScores,
      expiresAt: now + 5 * 60 * 1000
    };

    return normalizedScores;
  } catch (error) {
    console.error("[Recommendation Engine] Error calculating popularity:", error);
    monitoringStats.errorsCount++;
    return scores;
  }
}

/**
 * Builds product-to-category and product-to-brand mapping in-memory to prevent N+1 queries.
 */
async function getCategoryAndBrandMaps() {
  const categories = await Category.find({});
  const productToCategory = {};
  
  categories.forEach((cat) => {
    if (Array.isArray(cat.productId)) {
      cat.productId.forEach((prodId) => {
        if (prodId) {
          productToCategory[prodId.toString()] = cat.name;
        }
      });
    }
  });

  return { productToCategory };
}

/**
 * Clears recommendation cache for a specific user.
 */
function clearUserCache(userId) {
  if (userId) {
    const userIdStr = userId.toString();
    for (const key of recommendationCache.keys()) {
      if (key.startsWith(userIdStr + "_")) {
        recommendationCache.delete(key);
      }
    }
  }
}

/**
 * Main Personalization Logic
 */
async function generateRecommendations(userId, currentProductId, limit = 10) {
  const startTime = Date.now();
  const cacheKey = `${userId || "anon"}_${currentProductId || "none"}`;

  // Check in-memory cache
  if (recommendationCache.has(cacheKey)) {
    const cached = recommendationCache.get(cacheKey);
    if (cached.expiresAt > startTime) {
      logMetrics("fetch_recommendations", Date.now() - startTime, "hit");
      return cached.products;
    }
    recommendationCache.delete(cacheKey);
  }

  try {
    const popularityScores = await getPopularityScores();
    const { productToCategory } = await getCategoryAndBrandMaps();

    // 1. Find all active products
    const allActiveProducts = await Product.find({ isActive: true });
    
    // 2. Fetch User Profile Context (History, Wishlist, Purchases)
    let userHistory = [];
    let userWishlist = [];
    let purchasedProductIds = new Set();

    if (userId) {
      // Browsing history
      const historyDoc = await RecentlyViewed.findOne({ userId });
      if (historyDoc && Array.isArray(historyDoc.products)) {
        userHistory = historyDoc.products
          .filter(h => h.productId !== null)
          .map(h => ({
            productId: h.productId.toString(),
            viewedAt: h.viewedAt
          }))
          .slice(0, config.historyLimit);
      }

      // Wishlist items
      const wishlistItems = await Wishlist.find({ userId });
      userWishlist = wishlistItems.map((w) => w.productId ? w.productId.toString() : "");

      // Purchased items
      const orders = await Order.find({ userId });
      orders.forEach((order) => {
        const items = order.items || order.item || [];
        items.forEach((item) => {
          if (item.productId) {
            purchasedProductIds.add(item.productId.toString());
          }
        });
      });
    }

    // 3. Define exclusion list
    const excludedIds = new Set(purchasedProductIds);
    if (currentProductId) {
      excludedIds.add(currentProductId.toString());
    }

    // 4. Calculate Category Preferences based on User Actions
    const categoryHits = {};
    const wishlistCategories = new Set();
    const wishlistBrands = new Set();

    // Purchase Categories (Weight 3)
    purchasedProductIds.forEach((prodId) => {
      const cat = productToCategory[prodId];
      if (cat) {
        categoryHits[cat] = (categoryHits[cat] || 0) + 3;
      }
    });

    // Wishlist Categories (Weight 2) & Brands
    userWishlist.forEach((prodId) => {
      const cat = productToCategory[prodId];
      if (cat) {
        categoryHits[cat] = (categoryHits[cat] || 0) + 2;
        wishlistCategories.add(cat);
      }
      // Look up brand
      const prodObj = allActiveProducts.find((p) => p._id.toString() === prodId);
      if (prodObj && prodObj.brand) {
        wishlistBrands.add(prodObj.brand.toLowerCase());
      }
    });

    // History Categories (Weight 1, decayed by position)
    userHistory.forEach((histItem, idx) => {
      const cat = productToCategory[histItem.productId];
      if (cat) {
        const decayWeight = 1.0 / (idx + 1); // decay weight based on order recency
        categoryHits[cat] = (categoryHits[cat] || 0) + decayWeight * 1;
      }
    });

    // Normalize category scores
    let maxCategoryVal = 0;
    Object.values(categoryHits).forEach((val) => {
      if (val > maxCategoryVal) maxCategoryVal = val;
    });
    const categoryPreferences = {};
    Object.keys(categoryHits).forEach((cat) => {
      categoryPreferences[cat] = maxCategoryVal > 0 ? categoryHits[cat] / maxCategoryVal : 0;
    });

    // Determine current category if viewing product page
    let currentCategory = null;
    let currentBrand = null;
    if (currentProductId) {
      const currentProduct = allActiveProducts.find(p => p._id.toString() === currentProductId.toString());
      if (currentProduct) {
        currentCategory = productToCategory[currentProductId.toString()];
        currentBrand = currentProduct.brand;
      }
    }

    // 5. Score Candidates
    const scoredCandidates = allActiveProducts
      .filter((p) => !excludedIds.has(p._id.toString()))
      .map((product) => {
        const prodIdStr = product._id.toString();
        const category = productToCategory[prodIdStr] || "";
        const brand = (product.brand || "").toLowerCase();

        // A. Category Similarity Score
        const sCat = categoryPreferences[category] || 0;

        // B. Wishlist Overlap Score
        let sWish = 0;
        if (wishlistCategories.has(category)) {
          sWish += 0.7;
        }
        if (wishlistBrands.has(brand)) {
          sWish += 0.3;
        }

        // C. Browsing History Relevance Score
        let sHistory = 0;
        const histIdx = userHistory.findIndex((h) => h.productId === prodIdStr);
        if (histIdx !== -1) {
          sHistory = 1.0 / (histIdx + 1); // direct item match
        } else {
          // category match recency
          const lastViewedCatIdx = userHistory.findIndex((h) => productToCategory[h.productId] === category);
          if (lastViewedCatIdx !== -1) {
            sHistory = (1.0 / (lastViewedCatIdx + 1)) * 0.5;
          }
        }

        // D. Popularity Score
        const sPop = popularityScores.get(prodIdStr) || 0;

        // E. Calculate Weighted Score
        let score = (
          config.weights.categorySimilarity * sCat +
          config.weights.wishlistOverlap * sWish +
          config.weights.browsingHistory * sHistory +
          config.weights.popularity * sPop
        );

        // F. Category page context boost (Product detail page matching category)
        if (currentCategory && category === currentCategory) {
          score += 0.5; // relevance booster
        }
        if (currentBrand && brand === currentBrand.toLowerCase()) {
          score += 0.2; // brand relevance booster
        }

        return { product, score };
      });

    // 6. Sort and Limit Recommendations
    scoredCandidates.sort((a, b) => b.score - a.score);
    const recommendedProducts = scoredCandidates.slice(0, limit).map((c) => c.product);

    // If result size is empty or small, fill up using global popular items (Cold Start/Fallback)
    if (recommendedProducts.length < limit) {
      const addedIds = new Set(recommendedProducts.map((p) => p._id.toString()));
      const remainingPopular = allActiveProducts
        .filter((p) => !excludedIds.has(p._id.toString()) && !addedIds.has(p._id.toString()))
        .map((p) => ({
          product: p,
          popScore: popularityScores.get(p._id.toString()) || 0
        }))
        .sort((a, b) => b.popScore - a.popScore);

      for (let i = 0; i < remainingPopular.length && recommendedProducts.length < limit; i++) {
        recommendedProducts.push(remainingPopular[i].product);
      }
    }

    // Cache the recommendations
    recommendationCache.set(cacheKey, {
      products: recommendedProducts,
      expiresAt: Date.now() + config.cacheDurationMs
    });

    logMetrics("fetch_recommendations", Date.now() - startTime, "miss");
    return recommendedProducts;
  } catch (error) {
    console.error("[Recommendation Engine] Error generating recommendations:", error);
    monitoringStats.errorsCount++;
    // Fallback: return popular active products
    try {
      const activeProducts = await Product.find({ isActive: true }).limit(limit);
      return activeProducts;
    } catch (_) {
      return [];
    }
  }
}

module.exports = {
  generateRecommendations,
  clearUserCache,
  monitoringStats
};
