import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
  TextInput,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { ShoppingBag, Minus, Plus, Trash2, Bookmark, ArrowRight, RefreshCw, AlertTriangle, Ticket, Tag, Percent, Check, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import axios from "axios";
import { API_URL } from "@/utils/api";
import * as SecureStore from "expo-secure-store";

export default function Bag() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();
  const [bag, setbag] = useState<any>(null);
  const [validation, setValidation] = useState<any>(null);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const { width } = useWindowDimensions();
  const { colors } = useTheme();

  const [unlockedCoupons, setUnlockedCoupons] = useState<string[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<string>("");
  const [couponInput, setCouponInput] = useState<string>("");
  const [couponMessage, setCouponMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const validateCouponEligibility = (code: string) => {
    if (!bag) return false;
    const activeItems = bag.filter((item: any) => !item.isSavedForLater);
    if (activeItems.length === 0) return false;

    if (code === "DEAL599") {
      return activeItems.some(
        (item: any) => item.productId && item.productId.price < 599
      );
    }
    if (code === "OFF70") {
      return activeItems.some((item: any) => {
        if (!item.productId || !item.productId.discount) return false;
        const discountVal = parseInt(item.productId.discount.replace(/\D/g, ""), 10);
        return !isNaN(discountVal) && discountVal >= 40 && discountVal <= 70;
      });
    }
    return false;
  };

  useEffect(() => {
    const fetchUnlockedAndApplied = async () => {
      try {
        const isWeb = Platform.OS === "web";
        const unlocked: string[] = [];
        
        let has599 = false;
        let has70 = false;
        let savedApplied = "";

        if (isWeb) {
          has599 = localStorage.getItem("unlocked_coupon_DEAL599") === "true";
          has70 = localStorage.getItem("unlocked_coupon_OFF70") === "true";
          savedApplied = localStorage.getItem("applied_coupon_code") || "";
        } else {
          has599 = (await SecureStore.getItemAsync("unlocked_coupon_DEAL599")) === "true";
          has70 = (await SecureStore.getItemAsync("unlocked_coupon_OFF70")) === "true";
          savedApplied = (await SecureStore.getItemAsync("applied_coupon_code")) || "";
        }

        if (has599) unlocked.push("DEAL599");
        if (has70) unlocked.push("OFF70");
        
        setUnlockedCoupons(unlocked);

        // Auto apply coupon if it was set
        if (savedApplied) {
          const isEligible = validateCouponEligibility(savedApplied);
          if (isEligible) {
            setAppliedCoupon(savedApplied);
            setCouponMessage({ text: `Coupon ${savedApplied} auto-applied!`, type: "success" });
          } else {
            if (isWeb) {
              localStorage.removeItem("applied_coupon_code");
            } else {
              await SecureStore.deleteItemAsync("applied_coupon_code");
            }
          }
        }
      } catch (err) {
        console.log("Error fetching coupon data in bag:", err);
      }
    };
    if (user && bag) {
      fetchUnlockedAndApplied();
    }
  }, [user, bag]);

  const handleApplyCoupon = async (code: string) => {
    const cleanedCode = code.trim().toUpperCase();
    if (!cleanedCode) return;

    if (cleanedCode !== "DEAL599" && cleanedCode !== "OFF70") {
      setCouponMessage({ text: "Invalid coupon code.", type: "error" });
      return;
    }

    const isEligible = validateCouponEligibility(cleanedCode);
    if (!isEligible) {
      const msg = cleanedCode === "DEAL599"
        ? "DEAL599 requires at least one active item priced under ₹599 in your bag."
        : "OFF70 requires at least one active item with 40-70% discount in your bag.";
      setCouponMessage({ text: msg, type: "error" });
      return;
    }

    setAppliedCoupon(cleanedCode);
    setCouponInput("");
    setCouponMessage({ text: `Coupon ${cleanedCode} applied successfully!`, type: "success" });

    try {
      const isWeb = Platform.OS === "web";
      if (isWeb) {
        localStorage.setItem("applied_coupon_code", cleanedCode);
      } else {
        await SecureStore.setItemAsync("applied_coupon_code", cleanedCode);
      }
    } catch (err) {
      console.log(err);
    }
  };

  const handleRemoveCoupon = async () => {
    setAppliedCoupon("");
    setCouponMessage(null);
    try {
      const isWeb = Platform.OS === "web";
      if (isWeb) {
        localStorage.removeItem("applied_coupon_code");
      } else {
        await SecureStore.deleteItemAsync("applied_coupon_code");
      }
    } catch (err) {
      console.log(err);
    }
  };

  const styles = getStyles(colors);
  const isLargeScreen = width >= 768;

  useEffect(() => {
    fetchproduct();
  }, [user]);

  const fetchproduct = async () => {
    if (user) {
      try {
        setIsLoading(true);
        const res = await axios.get(`${API_URL}/bag/${user._id}`);
        setbag(res.data);
        
        // Fetch cart validation status
        const valRes = await axios.post(`${API_URL}/bag/${user._id}/validate`);
        setValidation(valRes.data);

        // Fetch recommendations
        const recRes = await axios.get(`${API_URL}/recommendations`, {
          params: { userId: user._id, limit: 6 }
        });
        setRecommendations(recRes.data);
      } catch (error) {
        console.error("Error fetching bag data:", error);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handledelete = async (itemid: any) => {
    try {
      setIsLoading(true);
      await axios.delete(`${API_URL}/bag/${itemid}`);
      await fetchproduct();
    } catch (error) {
      console.log(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateQuantity = async (itemId: string, currentQuantity: number, diff: number, version: number) => {
    const newQuantity = currentQuantity + diff;
    if (newQuantity <= 0) {
      await handledelete(itemId);
      return;
    }
    try {
      setIsLoading(true);
      await axios.put(`${API_URL}/bag/${itemId}`, { 
        quantity: newQuantity,
        version: version // pass the version key for optimistic locking
      });
      await fetchproduct();
    } catch (error: any) {
      console.error("Error updating quantity:", error);
      alert(error.response?.data?.message || "Quantity update conflict. Please try again.");
      await fetchproduct(); // Refresh to get current state
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveForLater = async (itemId: string) => {
    try {
      setIsLoading(true);
      await axios.post(`${API_URL}/bag/${itemId}/save-for-later`);
      await fetchproduct();
    } catch (error: any) {
      alert(error.response?.data?.message || "Failed to save item for later");
    } finally {
      setIsLoading(false);
    }
  };

  const handleMoveToCart = async (itemId: string) => {
    try {
      setIsLoading(true);
      await axios.post(`${API_URL}/bag/${itemId}/move-to-cart`);
      await fetchproduct();
    } catch (error: any) {
      alert(error.response?.data?.message || "Failed to move item to active cart");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshPricing = async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      await axios.post(`${API_URL}/bag/${user._id}/refresh-pricing`);
      await fetchproduct();
    } catch (error: any) {
      alert(error.response?.data?.message || "Failed to refresh pricing");
    } finally {
      setIsLoading(false);
    }
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Shopping Bag</Text>
        </View>
        <View style={styles.emptyState}>
          <ShoppingBag size={64} color={colors.primary} />
          <Text style={styles.emptyTitle}>Please login to view your bag</Text>
          <TouchableOpacity
            style={styles.loginButton}
            onPress={() => router.push("/login")}
          >
            <Text style={styles.loginButtonText}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Filter bag items
  const activeItems = bag ? bag.filter((item: any) => !item.isSavedForLater) : [];
  const savedItems = bag ? bag.filter((item: any) => item.isSavedForLater) : [];

  // Active items calculations
  const subtotal = activeItems.reduce(
    (sum: number, item: any) => sum + (item.productId?.price || 0) * item.quantity,
    0
  );

  let discountAmount = 0;
  if (appliedCoupon === "DEAL599" && validateCouponEligibility("DEAL599")) {
    discountAmount = 50;
  } else if (appliedCoupon === "OFF70" && validateCouponEligibility("OFF70")) {
    discountAmount = Math.round(subtotal * 0.10);
  }

  const tax = Math.round(subtotal * 0.05);
  const total = Math.max(0, subtotal + tax - discountAmount);

  // Determine if checkout is blocked
  const hasErrors = validation && validation.errors && validation.errors.length > 0;
  const hasPriceChanges = validation && validation.notifications && validation.notifications.length > 0;
  const isCheckoutDisabled = activeItems.length === 0 || hasErrors || hasPriceChanges;

  const renderValidationBanner = () => {
    if (!validation) return null;
    const { errors = [], notifications = [] } = validation;
    if (errors.length === 0 && notifications.length === 0) return null;

    return (
      <View style={styles.validationBanner}>
        {errors.map((err: string, idx: number) => (
          <View key={`err-${idx}`} style={styles.bannerRow}>
            <AlertTriangle size={18} color="#FF4444" style={styles.bannerIcon} />
            <Text style={styles.bannerErrorText}>{err}</Text>
          </View>
        ))}
        {notifications.map((notif: string, idx: number) => (
          <View key={`notif-${idx}`} style={styles.bannerRow}>
            <RefreshCw size={18} color="#FFAA00" style={styles.bannerIcon} />
            <Text style={styles.bannerWarningText}>{notif}</Text>
          </View>
        ))}
        {notifications.length > 0 && (
          <TouchableOpacity
            style={styles.updatePricingButton}
            onPress={handleRefreshPricing}
          >
            <Text style={styles.updatePricingText}>UPDATE CART PRICING</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderActiveItem = (item: any) => {
    const isOutofStock = item.productId && item.productId.countInStock < item.quantity;
    const isInactive = item.productId && !item.productId.isActive;
    const isPriceChanged = item.productId && item.productId.price !== item.priceAtAdding;

    return (
      <View key={item._id} style={[styles.bagItem, (isOutofStock || isInactive) && styles.bagItemDisabled]}>
        <Image
          source={{ uri: item.productId?.images?.[0] }}
          style={styles.itemImage}
        />
        <View style={styles.itemInfo}>
          <View style={styles.itemHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandName}>{item.productId?.brand || "Brand"}</Text>
              <Text style={styles.itemName}>{item.productId?.name || "Product Name"}</Text>
            </View>
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => handledelete(item._id)}
            >
              <Trash2 size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          
          <Text style={styles.itemSize}>Size: {item.size}</Text>
          
          <View style={styles.priceRow}>
            <Text style={styles.itemPrice}>₹{item.productId?.price || 0}</Text>
            {isPriceChanged && (
              <Text style={styles.originalPrice}>was ₹{item.priceAtAdding}</Text>
            )}
          </View>

          {/* Individual Item Warnings */}
          {isInactive && (
            <Text style={styles.itemWarningText}>⚠️ This product is currently unavailable.</Text>
          )}
          {isOutofStock && (
            <Text style={styles.itemWarningText}>
              ⚠️ Insufficient stock. Only {item.productId?.countInStock || 0} left.
            </Text>
          )}

          <View style={styles.actionRow}>
            <View style={styles.quantityContainer}>
              <TouchableOpacity
                style={styles.quantityButton}
                onPress={() => handleUpdateQuantity(item._id, item.quantity, -1, item.__v || 0)}
              >
                <Minus size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.quantity}>{item.quantity}</Text>
              <TouchableOpacity
                style={styles.quantityButton}
                onPress={() => handleUpdateQuantity(item._id, item.quantity, 1, item.__v || 0)}
              >
                <Plus size={16} color={colors.text} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.saveLaterButton}
              onPress={() => handleSaveForLater(item._id)}
            >
              <Bookmark size={16} color={colors.primary} />
              <Text style={styles.saveLaterText}>Save for Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const renderSavedItem = (item: any) => {
    const isOutofStock = item.productId && item.productId.countInStock <= 0;
    const isInactive = item.productId && !item.productId.isActive;

    return (
      <View key={item._id} style={styles.savedItemCard}>
        <Image
          source={{ uri: item.productId?.images?.[0] }}
          style={styles.savedItemImage}
        />
        <View style={styles.savedItemInfo}>
          <View style={styles.itemHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandName}>{item.productId?.brand}</Text>
              <Text style={styles.itemName}>{item.productId?.name}</Text>
            </View>
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => handledelete(item._id)}
            >
              <Trash2 size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          <Text style={styles.itemSize}>Size: {item.size} | Qty: {item.quantity}</Text>
          <Text style={styles.itemPrice}>₹{item.productId?.price}</Text>

          {isInactive ? (
            <Text style={styles.savedWarningText}>Discontinued/Unavailable</Text>
          ) : isOutofStock ? (
            <Text style={styles.savedWarningText}>Out of stock</Text>
          ) : null}

          <TouchableOpacity
            style={[styles.moveToCartButton, (isInactive || isOutofStock) && styles.moveToCartButtonDisabled]}
            disabled={isInactive || isOutofStock}
            onPress={() => handleMoveToCart(item._id)}
          >
            <ArrowRight size={16} color="#fff" />
            <Text style={styles.moveToCartText}>MOVE TO BAG</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderCouponBlock = () => {
    return (
      <View style={styles.couponSection}>
        <Text style={styles.couponSectionTitle}>Coupons & Offers</Text>
        
        {appliedCoupon ? (
          <View style={styles.appliedCouponContainer}>
            <View style={styles.appliedCouponInfo}>
              <Ticket size={20} color={colors.success || "#4CAF50"} />
              <View style={{ marginLeft: 10 }}>
                <Text style={styles.appliedCouponCode}>{appliedCoupon} Applied</Text>
                <Text style={styles.appliedCouponSave}>
                  You saved ₹{discountAmount} with this coupon!
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleRemoveCoupon} style={styles.removeCouponButton}>
              <Text style={styles.removeCouponText}>Remove</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <View style={styles.couponInputRow}>
              <TextInput
                style={styles.couponTextInput}
                placeholder="Enter Coupon Code"
                placeholderTextColor={colors.textMuted}
                value={couponInput}
                onChangeText={setCouponInput}
                autoCapitalize="characters"
              />
              <TouchableOpacity
                style={styles.applyCouponButton}
                onPress={() => handleApplyCoupon(couponInput)}
              >
                <Text style={styles.applyCouponText}>APPLY</Text>
              </TouchableOpacity>
            </View>

            {couponMessage && (
              <Text
                style={[
                  styles.couponMessageText,
                  { color: couponMessage.type === "success" ? (colors.success || "#4CAF50") : "#FF4444" },
                ]}
              >
                {couponMessage.text}
              </Text>
            )}

            {unlockedCoupons.length > 0 && (
              <View style={styles.suggestionsContainer}>
                <Text style={styles.suggestionsTitle}>Available Coupons:</Text>
                <View style={styles.couponSuggestionsList}>
                  {unlockedCoupons.map((code) => {
                    const desc = code === "DEAL599" ? "Flat ₹50 OFF (Under ₹599)" : "Extra 10% OFF (40-70% OFF)";
                    const eligible = validateCouponEligibility(code);
                    return (
                      <TouchableOpacity
                        key={code}
                        disabled={!eligible}
                        style={[styles.suggestionCard, !eligible && styles.suggestionCardDisabled]}
                        onPress={() => handleApplyCoupon(code)}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                          <Text style={[styles.suggestionCode, !eligible && { color: colors.textMuted }]}>{code}</Text>
                          <Percent size={14} color={eligible ? colors.primary : colors.textMuted} />
                        </View>
                        <Text style={styles.suggestionDesc}>{desc}</Text>
                        {!eligible && (
                          <Text style={styles.suggestionIneligible}>Not applicable</Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderCartContent = () => (
    <View style={{ flex: 1 }}>
      {renderValidationBanner()}
      
      {/* Active Items Section */}
      <Text style={styles.sectionHeaderTitle}>
        Shopping Bag ({activeItems.length} {activeItems.length === 1 ? "item" : "items"})
      </Text>
      
      {activeItems.length > 0 ? (
        activeItems.map((item: any) => renderActiveItem(item))
      ) : (
        <View style={styles.emptyCartSection}>
          <ShoppingBag size={48} color={colors.textMuted} />
          <Text style={styles.emptyCartSectionText}>Your active shopping bag is empty</Text>
        </View>
      )}

      {/* Coupon Section */}
      {activeItems.length > 0 && renderCouponBlock()}

      {/* Save For Later Section */}
      {savedItems.length > 0 && (
        <View style={styles.savedSectionWrapper}>
          <Text style={styles.sectionHeaderTitle}>
            Saved For Later ({savedItems.length} {savedItems.length === 1 ? "item" : "items"})
          </Text>
          {savedItems.map((item: any) => renderSavedItem(item))}
        </View>
      )}

      {/* You May Also Like Section */}
      {recommendations && recommendations.length > 0 && (
        <View style={styles.recommendationsContainer}>
          <Text style={styles.recommendationsTitle}>You May Also Like</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recommendationsScroll}
          >
            {recommendations.map((item: any) => (
              <TouchableOpacity
                key={item._id}
                style={styles.recommendationCard}
                onPress={() => router.push(`/product/${item._id}`)}
              >
                <Image
                  source={{ uri: item.images?.[0] }}
                  style={styles.recommendationImage}
                />
                <View style={styles.recommendationInfo}>
                  <Text style={styles.recommendationBrand} numberOfLines={1}>
                    {item.brand}
                  </Text>
                  <Text style={styles.recommendationName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <View style={styles.recommendationPriceRow}>
                    <Text style={styles.recommendationPrice}>₹{item.price}</Text>
                    {item.discount && (
                      <Text style={styles.recommendationDiscount}>
                        {item.discount}
                      </Text>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {isLoading && (
        <View style={styles.loadingSpinnerOverlay}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}

      <View
        style={[
          styles.contentWrapper,
          isLargeScreen && styles.largeContentWrapper,
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Shopping Bag</Text>
        </View>

        {isLargeScreen ? (
          <View style={styles.splitLayout}>
            <ScrollView style={[styles.content, { flex: 2, paddingRight: 10 }]}>
              {renderCartContent()}
            </ScrollView>

            <View style={styles.largeSummaryContainer}>
              <Text style={styles.summaryTitle}>PRICE DETAILS</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Bag Total ({activeItems.length} items)</Text>
                <Text style={styles.summaryValue}>₹{subtotal}</Text>
              </View>
              {discountAmount > 0 && (
                <View style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: colors.success || "#4CAF50", fontWeight: "bold" }]}>
                    Coupon Discount ({appliedCoupon})
                  </Text>
                  <Text style={[styles.summaryValue, { color: colors.success || "#4CAF50", fontWeight: "bold" }]}>
                    -₹{discountAmount}
                  </Text>
                </View>
              )}
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Delivery Charges</Text>
                <Text
                  style={[
                    styles.summaryValue,
                    { color: colors.success, fontWeight: "bold" },
                  ]}
                >
                  FREE
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Estimated Tax (5%)</Text>
                <Text style={styles.summaryValue}>₹{tax}</Text>
              </View>
              <View style={[styles.summaryRow, styles.largeTotalRow]}>
                <Text style={styles.largeTotalLabel}>Total Amount</Text>
                <Text style={styles.largeTotalValue}>₹{total}</Text>
              </View>

              {hasPriceChanges && (
                <Text style={styles.priceWarningCheckoutText}>
                  🔔 Pricing has changed. Please click 'Update Cart Pricing' above to proceed.
                </Text>
              )}

              {hasErrors && (
                <Text style={styles.priceWarningCheckoutText}>
                  ⚠️ Correct stock or availability issues in your cart to proceed.
                </Text>
              )}

              <TouchableOpacity
                style={[styles.checkoutButton, isCheckoutDisabled && styles.checkoutButtonDisabled]}
                disabled={isCheckoutDisabled}
                onPress={() => router.push("/checkout")}
              >
                <Text style={styles.checkoutButtonText}>PLACE ORDER</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <ScrollView style={styles.content}>
              {renderCartContent()}
            </ScrollView>

            <View style={styles.footer}>
              {hasPriceChanges && (
                <Text style={styles.mobileWarningBanner}>
                  Pricing has changed. Update cart pricing to proceed.
                </Text>
              )}
              {hasErrors && (
                <Text style={styles.mobileWarningBanner}>
                  Correct errors in your cart to proceed.
                </Text>
              )}
              <View style={styles.totalContainer}>
                <View>
                  <Text style={styles.totalLabel}>Total (inc. tax)</Text>
                  {discountAmount > 0 && (
                    <Text style={{ fontSize: 11, color: colors.success || "#4CAF50", fontWeight: "bold" }}>
                      ₹{discountAmount} Coupon Saved
                    </Text>
                  )}
                  <Text style={styles.totalAmount}>₹{total}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.checkoutButton, { paddingHorizontal: 30 }, isCheckoutDisabled && styles.checkoutButtonDisabled]}
                  disabled={isCheckoutDisabled}
                  onPress={() => router.push("/checkout")}
                >
                  <Text style={styles.checkoutButtonText}>PLACE ORDER</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const getStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    loadingSpinnerOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.3)",
      zIndex: 9999,
      justifyContent: "center",
      alignItems: "center",
    },
    header: {
      padding: 15,
      paddingTop: 50,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitle: {
      fontSize: 24,
      fontWeight: "bold",
      color: colors.text,
    },
    content: {
      flex: 1,
      padding: 15,
    },
    emptyState: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    emptyTitle: {
      fontSize: 18,
      color: colors.text,
      marginTop: 20,
      marginBottom: 20,
    },
    loginButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 40,
      paddingVertical: 15,
      borderRadius: 10,
    },
    loginButtonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    sectionHeaderTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
      marginVertical: 15,
    },
    emptyCartSection: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 30,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
    },
    emptyCartSectionText: {
      fontSize: 15,
      color: colors.textMuted,
      marginTop: 10,
    },
    validationBanner: {
      backgroundColor: colors.inputBg,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      marginBottom: 15,
    },
    bannerRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 10,
    },
    bannerIcon: {
      marginRight: 10,
    },
    bannerErrorText: {
      flex: 1,
      color: "#FF4444",
      fontSize: 14,
      fontWeight: "bold",
    },
    bannerWarningText: {
      flex: 1,
      color: colors.text,
      fontSize: 14,
    },
    updatePricingButton: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
      marginTop: 5,
    },
    updatePricingText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 13,
    },
    bagItem: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: 10,
      marginBottom: 15,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 3.84,
      elevation: 5,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.border,
    },
    bagItemDisabled: {
      opacity: 0.7,
      borderColor: "#FF4444",
    },
    itemImage: {
      width: 110,
      height: 140,
    },
    itemInfo: {
      flex: 1,
      padding: 12,
      justifyContent: "space-between",
    },
    itemHeaderRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
    },
    brandName: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.textMuted,
      textTransform: "uppercase",
    },
    itemName: {
      fontSize: 15,
      color: colors.text,
      marginTop: 2,
    },
    itemSize: {
      fontSize: 13,
      color: colors.textMuted,
      marginVertical: 4,
    },
    priceRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 6,
    },
    itemPrice: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
    },
    originalPrice: {
      fontSize: 12,
      textDecorationLine: "line-through",
      color: "#FF4444",
      marginLeft: 8,
    },
    itemWarningText: {
      color: "#FF4444",
      fontSize: 12,
      fontWeight: "bold",
      marginBottom: 6,
    },
    actionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 5,
    },
    quantityContainer: {
      flexDirection: "row",
      alignItems: "center",
    },
    quantityButton: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.inputBg,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    quantity: {
      marginHorizontal: 12,
      fontSize: 15,
      fontWeight: "bold",
      color: colors.text,
    },
    saveLaterButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.inputBg,
    },
    saveLaterText: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: "bold",
      marginLeft: 5,
    },
    removeButton: {
      padding: 4,
    },
    savedSectionWrapper: {
      marginTop: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10,
    },
    savedItemCard: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: 10,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    savedItemImage: {
      width: 100,
      height: 120,
    },
    savedItemInfo: {
      flex: 1,
      padding: 12,
      justifyContent: "space-between",
    },
    savedWarningText: {
      color: "#FF8800",
      fontSize: 12,
      fontWeight: "bold",
      marginVertical: 4,
    },
    moveToCartButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primary,
      paddingVertical: 8,
      borderRadius: 6,
      marginTop: 8,
    },
    moveToCartButtonDisabled: {
      backgroundColor: colors.border,
    },
    moveToCartText: {
      color: "#fff",
      fontSize: 12,
      fontWeight: "bold",
      marginLeft: 5,
    },
    footer: {
      padding: 15,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    totalContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    totalLabel: {
      fontSize: 13,
      color: colors.textMuted,
    },
    totalAmount: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    checkoutButton: {
      backgroundColor: colors.primary,
      padding: 15,
      borderRadius: 10,
      alignItems: "center",
    },
    checkoutButtonDisabled: {
      backgroundColor: colors.border,
    },
    checkoutButtonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    priceWarningCheckoutText: {
      color: colors.primary,
      fontSize: 13,
      textAlign: "center",
      marginBottom: 15,
      fontWeight: "bold",
    },
    mobileWarningBanner: {
      color: "#FF4444",
      fontSize: 12,
      fontWeight: "bold",
      textAlign: "center",
      marginBottom: 10,
    },
    contentWrapper: {
      width: "100%",
      maxWidth: 800,
      alignSelf: "center",
      flex: 1,
    },
    largeContentWrapper: {
      maxWidth: 1100,
    },
    splitLayout: {
      flexDirection: "row",
      flex: 1,
      paddingHorizontal: 15,
    },
    largeSummaryContainer: {
      flex: 1,
      marginLeft: 30,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      alignSelf: "flex-start",
      width: "100%",
      marginTop: 45,
    },
    summaryTitle: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.textMuted,
      marginBottom: 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: 10,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 15,
    },
    summaryLabel: {
      fontSize: 14,
      color: colors.text,
    },
    summaryValue: {
      fontSize: 14,
      color: colors.text,
    },
    largeTotalRow: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 15,
      marginTop: 15,
      marginBottom: 25,
    },
    largeTotalLabel: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
    },
    largeTotalValue: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.primary,
    },
    recommendationsContainer: {
      marginTop: 35,
      paddingHorizontal: 0,
      marginBottom: 40,
    },
    recommendationsTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 15,
    },
    recommendationsScroll: {
      paddingBottom: 10,
    },
    recommendationCard: {
      width: 140,
      marginRight: 15,
      backgroundColor: colors.surface,
      borderRadius: 8,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    recommendationImage: {
      width: "100%",
      height: 150,
    },
    recommendationInfo: {
      padding: 8,
    },
    recommendationBrand: {
      fontSize: 11,
      fontWeight: "bold",
      color: colors.textMuted,
      textTransform: "uppercase",
    },
    recommendationName: {
      fontSize: 13,
      color: colors.text,
      marginTop: 2,
    },
    recommendationPriceRow: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 4,
    },
    recommendationPrice: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.text,
    },
    recommendationDiscount: {
      fontSize: 10,
      color: colors.primary,
      marginLeft: 5,
    },
    couponSection: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      marginTop: 20,
      marginBottom: 20,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    couponSectionTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 12,
    },
    appliedCouponContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.inputBg,
      padding: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.success || "#4CAF50",
    },
    appliedCouponInfo: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    appliedCouponCode: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.text,
    },
    appliedCouponSave: {
      fontSize: 12,
      color: colors.success || "#4CAF50",
      marginTop: 2,
    },
    removeCouponButton: {
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    removeCouponText: {
      color: "#FF4444",
      fontSize: 13,
      fontWeight: "bold",
    },
    couponInputRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    couponTextInput: {
      flex: 1,
      backgroundColor: colors.inputBg,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      marginRight: 10,
    },
    applyCouponButton: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 16,
      paddingVertical: 12,
      justifyContent: "center",
      alignItems: "center",
    },
    applyCouponText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 13,
    },
    couponMessageText: {
      fontSize: 12,
      marginTop: 8,
      fontWeight: "500",
    },
    suggestionsContainer: {
      marginTop: 15,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 12,
    },
    suggestionsTitle: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.textMuted,
      marginBottom: 10,
    },
    couponSuggestionsList: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    suggestionCard: {
      width: "48%",
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 10,
    },
    suggestionCardDisabled: {
      opacity: 0.5,
    },
    suggestionCode: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.primary,
    },
    suggestionDesc: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 4,
    },
    suggestionIneligible: {
      fontSize: 10,
      color: "#FF4444",
      fontWeight: "bold",
      marginTop: 4,
    },
  });
