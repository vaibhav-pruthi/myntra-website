import React, { createContext, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "./AuthContext";
import axios from "axios";
import { API_URL } from "@/utils/api";

type RecentlyViewedItem = {
  productId: any; // Populated product object
  viewedAt: string;
};

type RecentlyViewedContextType = {
  recentlyViewed: RecentlyViewedItem[];
  addToRecentlyViewed: (product: any) => Promise<void>;
  syncRecentlyViewed: () => Promise<void>;
  isLoading: boolean;
};

const RecentlyViewedContext = createContext<RecentlyViewedContextType | undefined>(undefined);

const isWeb = Platform.OS === "web";
const ANON_KEY = "recentlyViewed_anonymous";

// Safe local storage helpers that support both Web (localStorage) and Native (SecureStore)
async function getStoredHistory(key: string): Promise<RecentlyViewedItem[]> {
  try {
    if (isWeb) {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : [];
    } else {
      const data = await SecureStore.getItemAsync(key);
      return data ? JSON.parse(data) : [];
    }
  } catch (err) {
    console.error(`Error reading storage key ${key}:`, err);
    return [];
  }
}

async function setStoredHistory(key: string, history: RecentlyViewedItem[]): Promise<void> {
  try {
    const stringified = JSON.stringify(history);
    if (isWeb) {
      localStorage.setItem(key, stringified);
    } else {
      // SecureStore has a 2048-byte limit on mobile.
      // If the stringified history is too large, we store just the minimal fields:
      // productId, viewedAt, name, brand, price, discount, images[0]
      let dataToStore = history;
      if (stringified.length > 2000) {
        dataToStore = history.map((item) => ({
          viewedAt: item.viewedAt,
          productId: {
            _id: item.productId._id,
            name: item.productId.name,
            brand: item.productId.brand,
            price: item.productId.price,
            discount: item.productId.discount,
            images: [item.productId.images?.[0] || ""],
          },
        }));
      }
      await SecureStore.setItemAsync(key, JSON.stringify(dataToStore));
    }
  } catch (err) {
    console.error(`Error writing storage key ${key}:`, err);
  }
}

async function clearStoredHistory(key: string): Promise<void> {
  try {
    if (isWeb) {
      localStorage.removeItem(key);
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  } catch (err) {
    console.error(`Error clearing storage key ${key}:`, err);
  }
}

export const RecentlyViewedProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [prevUserId, setPrevUserId] = useState<string | null>(null);

  const getStorageKey = () => (user ? `recentlyViewed_${user._id}` : ANON_KEY);

  // 1. Initial load and merge logic on auth transitions
  useEffect(() => {
    const handleAuthChange = async () => {
      setIsLoading(true);
      const currentUserId = user?._id || null;

      if (currentUserId !== prevUserId) {
        // User logged in: merge local anonymous history to server
        if (currentUserId && !prevUserId) {
          const anonHistory = await getStoredHistory(ANON_KEY);
          if (anonHistory.length > 0) {
            try {
              // Send merge request
              const payload = anonHistory.map((item) => ({
                productId: item.productId._id || item.productId,
                viewedAt: item.viewedAt,
              }));

              const res = await axios.post(`${API_URL}/recently-viewed/merge/${currentUserId}`, {
                localHistory: payload,
              });

              // Set merged state and save to user-specific storage
              setRecentlyViewed(res.data);
              await setStoredHistory(`recentlyViewed_${currentUserId}`, res.data);
              await clearStoredHistory(ANON_KEY);
            } catch (err) {
              console.error("Failed to merge recently viewed history:", err);
              // Fallback to fetching server list
              await fetchServerHistory(currentUserId);
            }
          } else {
            // No anon history, just fetch server history
            await fetchServerHistory(currentUserId);
          }
        }
        // User logged out: load anonymous history
        else if (!currentUserId && prevUserId) {
          const anonHistory = await getStoredHistory(ANON_KEY);
          setRecentlyViewed(anonHistory);
        }
        // App started or refreshed: load whatever is appropriate
        else {
          const storageKey = currentUserId ? `recentlyViewed_${currentUserId}` : ANON_KEY;
          const cached = await getStoredHistory(storageKey);
          setRecentlyViewed(cached);

          if (currentUserId) {
            // Async fetch from server to sync (handles multi-device sync)
            fetchServerHistory(currentUserId);
          }
        }

        setPrevUserId(currentUserId);
      } else {
        // Just general mount load (if prevUserId wasn't set)
        const storageKey = getStorageKey();
        const cached = await getStoredHistory(storageKey);
        setRecentlyViewed(cached);
      }
      setIsLoading(false);
    };

    handleAuthChange();
  }, [user, prevUserId]);

  const fetchServerHistory = async (userId: string) => {
    try {
      const res = await axios.get(`${API_URL}/recently-viewed/${userId}`);
      setRecentlyViewed(res.data);
      await setStoredHistory(`recentlyViewed_${userId}`, res.data);
    } catch (err) {
      console.error("Failed to fetch recently viewed from server:", err);
    }
  };

  // 2. Add product to recently viewed
  const addToRecentlyViewed = async (product: any) => {
    if (!product || !product._id) return;

    const viewTime = new Date().toISOString();
    const storageKey = getStorageKey();

    // Optimistic local update (avoid duplication, sort, keep max 50)
    setRecentlyViewed((prev) => {
      const filtered = prev.filter((item) => item.productId._id !== product._id);
      const updated = [{ productId: product, viewedAt: viewTime }, ...filtered].slice(0, 50);
      
      // Save updated to storage in background
      setStoredHistory(storageKey, updated);
      return updated;
    });

    // Server update if user is logged in
    if (user) {
      try {
        const res = await axios.post(`${API_URL}/recently-viewed`, {
          userId: user._id,
          productId: product._id,
          viewedAt: viewTime,
        });
        // Sync with official server response
        setRecentlyViewed(res.data);
        await setStoredHistory(storageKey, res.data);
      } catch (err) {
        console.error("Failed to save recently viewed to server:", err);
      }
    }
  };

  // 3. Manual sync / refresh
  const syncRecentlyViewed = async () => {
    if (user) {
      await fetchServerHistory(user._id);
    } else {
      const cached = await getStoredHistory(ANON_KEY);
      setRecentlyViewed(cached);
    }
  };

  return (
    <RecentlyViewedContext.Provider
      value={{ recentlyViewed, addToRecentlyViewed, syncRecentlyViewed, isLoading }}
    >
      {children}
    </RecentlyViewedContext.Provider>
  );
};

export const useRecentlyViewed = () => {
  const context = useContext(RecentlyViewedContext);
  if (context === undefined) {
    throw new Error("useRecentlyViewed must be used within a RecentlyViewedProvider");
  }
  return context;
};
