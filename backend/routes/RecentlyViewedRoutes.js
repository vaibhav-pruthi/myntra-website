const express = require("express");
const RecentlyViewed = require("../models/RecentlyViewed");
const Product = require("../models/Product");
const router = express.Router();

// Helper to sort and slice list to max 50 items
function formatHistory(productsList) {
  return productsList
    .sort((a, b) => new Date(b.viewedAt) - new Date(a.viewedAt))
    .slice(0, 50);
}

// 1. Add/Update recently viewed product
router.post("/", async (req, res) => {
  const { userId, productId, viewedAt } = req.body;

  if (!userId || !productId) {
    return res.status(400).json({ message: "userId and productId are required" });
  }

  try {
    // Verify product exists first
    const productExists = await Product.findById(productId);
    if (!productExists) {
      return res.status(404).json({ message: "Product not found" });
    }

    let history = await RecentlyViewed.findOne({ userId });

    const viewTime = viewedAt ? new Date(viewedAt) : new Date();

    if (!history) {
      history = new RecentlyViewed({
        userId,
        products: [{ productId, viewedAt: viewTime }]
      });
    } else {
      // Check if product is already in history
      const existingIndex = history.products.findIndex(
        (p) => p.productId.toString() === productId.toString()
      );

      if (existingIndex !== -1) {
        // Update viewedAt and prioritize it (will be sorted to the top)
        history.products[existingIndex].viewedAt = viewTime;
      } else {
        history.products.push({ productId, viewedAt: viewTime });
      }

      // Keep max 20, sorted by most recent
      history.products = formatHistory(history.products);
    }

    await history.save();

    // Populate and return
    const populated = await RecentlyViewed.findOne({ userId }).populate("products.productId");
    res.status(200).json(populated.products);
  } catch (error) {
    console.error("Error in add recently viewed:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

// 2. Get recently viewed products
router.get("/:userId", async (req, res) => {
  const { userId } = req.params;

  try {
    const history = await RecentlyViewed.findOne({ userId }).populate("products.productId");
    if (!history) {
      return res.status(200).json([]);
    }

    // Filter out entries where product was deleted/not found in DB
    const validProducts = history.products.filter(p => p.productId !== null);
    
    // Sort just in case
    const sorted = formatHistory(validProducts);
    res.status(200).json(sorted);
  } catch (error) {
    console.error("Error in get recently viewed:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

// 3. Merge local anonymous history with server history
router.post("/merge/:userId", async (req, res) => {
  const { userId } = req.params;
  const { localHistory } = req.body; // Array of { productId, viewedAt }

  try {
    let history = await RecentlyViewed.findOne({ userId });

    if (!history) {
      history = new RecentlyViewed({ userId, products: [] });
    }

    // Map to keep track of unique products and their latest view time
    const mergedMap = new Map();

    // 1. Add existing server products
    history.products.forEach((p) => {
      if (p.productId) {
        mergedMap.set(p.productId.toString(), new Date(p.viewedAt));
      }
    });

    // 2. Merge local items, resolving duplicates with the newer timestamp
    if (Array.isArray(localHistory)) {
      // Validate that product IDs exist
      for (const localItem of localHistory) {
        if (!localItem.productId) continue;
        const prodIdStr = localItem.productId.toString();
        const localTime = new Date(localItem.viewedAt || Date.now());

        if (mergedMap.has(prodIdStr)) {
          const serverTime = mergedMap.get(prodIdStr);
          if (localTime > serverTime) {
            mergedMap.set(prodIdStr, localTime);
          }
        } else {
          // Double check if product exists in DB before adding to avoid bad references
          const productExists = await Product.findById(localItem.productId);
          if (productExists) {
            mergedMap.set(prodIdStr, localTime);
          }
        }
      }
    }

    // 3. Convert back to array structure
    const mergedList = [];
    mergedMap.forEach((viewedAt, productId) => {
      mergedList.push({ productId, viewedAt });
    });

    // 4. Sort and trim to 20 items
    history.products = formatHistory(mergedList);
    await history.save();

    // 5. Populate and return
    const populated = await RecentlyViewed.findOne({ userId }).populate("products.productId");
    res.status(200).json(populated.products);
  } catch (error) {
    console.error("Error in merge recently viewed:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

module.exports = router;
