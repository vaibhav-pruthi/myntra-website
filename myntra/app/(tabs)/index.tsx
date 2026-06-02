import {
  ScrollView,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
  Modal,
  Animated,
  Clipboard,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Search, ChevronRight, X, Gift, Copy, Check } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRecentlyViewed } from "@/context/RecentlyViewedContext";
import { useTheme } from "@/context/ThemeContext";
import axios from "axios";
import { API_URL } from "@/utils/api";
import * as SecureStore from "expo-secure-store";

const deals = [
  {
    id: 1,
    title: "Under ₹599",
    image:
      "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?w=500&auto=format&fit=crop",
  },
  {
    id: 2,
    title: "40-70% Off",
    image:
      "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=500&auto=format&fit=crop",
  },
];

export default function Home() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [isLoading, setIsLoading] = useState(false);
  const [product, setproduct] = useState<any>(null);
  const [categories, setcategories] = useState<any>(null);
  const { user } = useAuth();
  const { recentlyViewed } = useRecentlyViewed();
  const { colors } = useTheme();

  const [activeDeal, setActiveDeal] = useState<any>(null);
  const [isDealModalVisible, setIsDealModalVisible] = useState(false);

  const [scratchedCoupons, setScratchedCoupons] = useState<Record<string, boolean>>({
    DEAL599: false,
    OFF70: false,
  });
  const [isCopied, setIsCopied] = useState(false);
  const [scratching, setScratching] = useState(false);
  const [particles, setParticles] = useState<any[]>([]);

  const animValue = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loadUnlockedCoupons = async () => {
      try {
        const isWeb = Platform.OS === "web";
        let unlocked599 = false;
        let unlocked70 = false;
        if (isWeb) {
          unlocked599 = localStorage.getItem("unlocked_coupon_DEAL599") === "true";
          unlocked70 = localStorage.getItem("unlocked_coupon_OFF70") === "true";
        } else {
          unlocked599 = (await SecureStore.getItemAsync("unlocked_coupon_DEAL599")) === "true";
          unlocked70 = (await SecureStore.getItemAsync("unlocked_coupon_OFF70")) === "true";
        }
        setScratchedCoupons({
          DEAL599: unlocked599,
          OFF70: unlocked70,
        });
      } catch (err) {
        console.log("Error loading unlocked coupons:", err);
      }
    };
    if (isDealModalVisible) {
      loadUnlockedCoupons();
      setIsCopied(false);
    }
  }, [isDealModalVisible]);

  const handleScratch = () => {
    if (scratching || !activeDeal) return;
    setScratching(true);
    setIsCopied(false);

    const numParticles = 20;
    const tempParticles = [];
    for (let i = 0; i < numParticles; i++) {
      const angle = (i * 2 * Math.PI) / numParticles + (Math.random() - 0.5) * 0.5;
      const distance = 100 + Math.random() * 80;
      const animX = new Animated.Value(0);
      const animY = new Animated.Value(0);
      const animOpacity = new Animated.Value(1);
      tempParticles.push({
        id: i,
        color: ["#FF5252", "#FFEB3B", "#4CAF50", "#2196F3", "#9C27B0", "#FF9800"][i % 6],
        size: 8 + Math.random() * 8,
        animX,
        animY,
        animOpacity,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
      });
    }
    setParticles(tempParticles);

    const particleAnimations = tempParticles.map((p) => {
      return Animated.parallel([
        Animated.timing(p.animX, {
          toValue: p.x,
          duration: 800,
          useNativeDriver: false,
        }),
        Animated.timing(p.animY, {
          toValue: p.y,
          duration: 800,
          useNativeDriver: false,
        }),
        Animated.timing(p.animOpacity, {
          toValue: 0,
          duration: 800,
          useNativeDriver: false,
        }),
      ]);
    });

    Animated.sequence([
      // Shake
      Animated.timing(animValue, { toValue: 1, duration: 75, useNativeDriver: false }),
      Animated.timing(animValue, { toValue: -1, duration: 75, useNativeDriver: false }),
      Animated.timing(animValue, { toValue: 1, duration: 75, useNativeDriver: false }),
      Animated.timing(animValue, { toValue: -1, duration: 75, useNativeDriver: false }),
      Animated.timing(animValue, { toValue: 0, duration: 75, useNativeDriver: false }),
      // Flip / Burst
      Animated.parallel([
        Animated.timing(animValue, { toValue: 2, duration: 300, useNativeDriver: false }),
        ...particleAnimations,
      ]),
    ]).start(async () => {
      const couponCode = activeDeal.title === "Under ₹599" ? "DEAL599" : "OFF70";
      try {
        const isWeb = Platform.OS === "web";
        if (isWeb) {
          localStorage.setItem(`unlocked_coupon_${couponCode}`, "true");
        } else {
          await SecureStore.setItemAsync(`unlocked_coupon_${couponCode}`, "true");
        }
      } catch (err) {
        console.log("Error saving unlocked coupon:", err);
      }
      setScratchedCoupons((prev) => ({ ...prev, [couponCode]: true }));
      setParticles([]);
      setScratching(false);
      animValue.setValue(0);
    });
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      Clipboard.setString(code);
    } catch (err) {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(code);
      }
    }

    try {
      const isWeb = Platform.OS === "web";
      if (isWeb) {
        localStorage.setItem("applied_coupon_code", code);
      } else {
        await SecureStore.setItemAsync("applied_coupon_code", code);
      }
    } catch (err) {
      console.log("Error setting applied coupon:", err);
    }

    setIsCopied(true);
    alert(`🎉 Coupon "${code}" copied & activated! It will be automatically applied in your Shopping Bag.`);
  };

  const handleDealPress = (deal: any) => {
    if (!product) return;
    let filteredProducts = [];
    if (deal.title === "Under ₹599") {
      filteredProducts = product.filter((p: any) => p.price < 599);
    } else if (deal.title === "40-70% Off") {
      filteredProducts = product.filter((p: any) => {
        if (!p.discount) return false;
        const discountVal = parseInt(p.discount.replace(/\D/g, ""), 10);
        return !isNaN(discountVal) && discountVal >= 40 && discountVal <= 70;
      });
    }
    setActiveDeal({
      title: deal.title,
      products: filteredProducts
    });
    setIsDealModalVisible(true);
  };

  const renderCouponSection = () => {
    if (!activeDeal) return null;
    const couponCode = activeDeal.title === "Under ₹599" ? "DEAL599" : "OFF70";
    const isScratched = scratchedCoupons[couponCode];

    if (!isScratched) {
      const shakeRotate = animValue.interpolate({
        inputRange: [-1, 0, 1, 2],
        outputRange: ["-5deg", "0deg", "5deg", "0deg"],
      });
      const cardScale = animValue.interpolate({
        inputRange: [0, 2],
        outputRange: [1, 0.95],
        extrapolate: "clamp",
      });

      return (
        <Animated.View style={[styles.scratchCardContainer, { transform: [{ rotate: shakeRotate }, { scale: cardScale }] }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleScratch}
            disabled={scratching}
            style={styles.scratchCardPressable}
          >
            <View style={styles.scratchCardIconWrapper}>
              <Gift size={32} color="#fff" />
            </View>
            <Text style={styles.scratchCardTitle}>MYSTERY DEALS COUPON</Text>
            <Text style={styles.scratchCardSubtitle}>Tap to scratch & unlock secret offer!</Text>
          </TouchableOpacity>

          {particles.map((p) => (
            <Animated.View
              key={p.id}
              style={[
                styles.particle,
                {
                  backgroundColor: p.color,
                  width: p.size,
                  height: p.size,
                  borderRadius: p.size / 2,
                  transform: [
                    { translateX: p.animX },
                    { translateY: p.animY },
                  ],
                  opacity: p.animOpacity,
                },
              ]}
            />
          ))}
        </Animated.View>
      );
    }

    return (
      <View style={styles.unlockedCardContainer}>
        <View style={styles.unlockedBadge}>
          <Text style={styles.unlockedBadgeText}>UNLOCKED COUPON</Text>
        </View>
        <View style={styles.couponCardBody}>
          <View style={{ flex: 1 }}>
            <Text style={styles.couponCodeText}>{couponCode}</Text>
            <Text style={styles.couponDescText}>
              {couponCode === "DEAL599"
                ? "Flat ₹50 OFF on any product under ₹599"
                : "Extra 10% OFF on 40-70% off products"}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.copyButton, isCopied && styles.copyButtonActive]}
            onPress={() => handleCopyCoupon(couponCode)}
          >
            {isCopied ? (
              <>
                <Check size={16} color="#fff" />
                <Text style={styles.copyButtonText}>Applied</Text>
              </>
            ) : (
              <>
                <Copy size={16} color={colors.primary} />
                <Text style={[styles.copyButtonText, { color: colors.primary }]}>Copy & Apply</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const styles = getStyles(colors);
  
  const numColumns = width < 600 ? 2 : width < 960 ? 3 : width < 1200 ? 4 : 5;
  const cardWidth = `${100 / numColumns - 2}%` as any;
  const handleProductPress = (productId: number) => {
    if (!user) {
      router.push("/login");
    } else {
      router.push(`/product/${productId}`);
    }
  };
  useEffect(() => {
    const fetchproduct = async () => {
      try {
        setIsLoading(true);
        const cat = await axios.get(`${API_URL}/category`);
        const product = await axios.get(`${API_URL}/product`);
        setcategories(cat.data);
        setproduct(product.data);
      } catch (error) {
        console.log(error);
        setIsLoading(false);
      } finally {
        setIsLoading(false);
      }
    };
    fetchproduct();
  }, []);
  return (
    <ScrollView style={styles.container}>
      <View style={styles.contentWrapper}>
        <View style={styles.header}>
          <Text style={styles.logo}>MYNTRA</Text>
          <TouchableOpacity style={styles.searchButton}>
            <Search size={24} color={colors.text} />
          </TouchableOpacity>
        </View>

        <Image
          source={{
            uri: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&auto=format&fit=crop",
          }}
          style={styles.banner}
        />

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>SHOP BY CATEGORY</Text>
            <TouchableOpacity 
              style={styles.viewAll}
              onPress={() => router.push("/(tabs)/categories")}
            >
              <Text style={styles.viewAllText}>View All</Text>
              <ChevronRight size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.categoriesScroll}
          >
            {isLoading ? (
              <ActivityIndicator
                size="large"
                color={colors.primary}
                style={styles.loader}
              />
            ) : !categories || categories.length === 0 ? (
              <Text style={styles.emptyText}>No categories available</Text>
            ) : (
              categories.map((category: any) => (
                <TouchableOpacity 
                  key={category._id} 
                  style={styles.categoryCard}
                  onPress={() =>
                    router.push({
                      pathname: "/(tabs)/categories",
                      params: { categoryId: category._id },
                    })
                  }
                >
                  <Image
                    source={{ uri: category.image }}
                    style={styles.categoryImage}
                  />
                  <Text style={styles.categoryName}>{category.name}</Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>DEALS OF THE DAY</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.dealsScroll}
          >
            {deals.map((deal) => (
              <TouchableOpacity 
                key={deal.id} 
                style={styles.dealCard}
                onPress={() => handleDealPress(deal)}
              >
                <Image source={{ uri: deal.image }} style={styles.dealImage} />
                <View style={styles.dealOverlay}>
                  <Text style={styles.dealTitle}>{deal.title}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {recentlyViewed && recentlyViewed.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>RECENTLY VIEWED</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.dealsScroll}
            >
              {recentlyViewed.map((item: any) => {
                const prod = item.productId;
                if (!prod) return null;
                return (
                  <TouchableOpacity
                    key={item._id || prod._id}
                    style={styles.recentlyViewedCard}
                    onPress={() => handleProductPress(prod._id)}
                  >
                    <Image
                      source={{ uri: prod.images?.[0] }}
                      style={styles.recentlyViewedImage}
                    />
                    <View style={styles.recentlyViewedInfo}>
                      <Text style={styles.recentlyViewedBrand} numberOfLines={1}>
                        {prod.brand}
                      </Text>
                      <Text style={styles.recentlyViewedName} numberOfLines={1}>
                        {prod.name}
                      </Text>
                      <View style={styles.priceRow}>
                        <Text style={styles.productPrice}>₹{prod.price}</Text>
                        <Text style={styles.discount}>{prod.discount}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>TRENDING NOW</Text>
          </View>
          <View style={styles.productsGrid}>
            {isLoading ? (
              <ActivityIndicator
                size="large"
                color={colors.primary}
                style={styles.loader}
              />
            ) : !product || product.length === 0 ? (
              <Text style={styles.emptyText}>No Product available</Text>
            ) : ( 
              <View style={styles.productsGrid}>
                {product.map((product: any) => (
                  <TouchableOpacity
                    key={product._id}
                    style={[styles.productCard, { width: cardWidth, marginHorizontal: "1%" }]}
                    onPress={() => handleProductPress(product._id)}
                  >
                    <Image
                      source={{ uri: product.images[0] }}
                      style={styles.productImage}
                    />
                    <View style={styles.productInfo}>
                      <Text style={styles.brandName}>{product.brand}</Text>
                      <Text style={styles.productName}>{product.name}</Text>
                      <View style={styles.priceRow}>
                        <Text style={styles.productPrice}>{product.price}</Text>
                        <Text style={styles.discount}>{product.discount}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Deals Bottom Sheet Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isDealModalVisible}
        onRequestClose={() => setIsDealModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🔥 {activeDeal?.title} Deals</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setIsDealModalVisible(false)}
              >
                <X size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {renderCouponSection()}
              <View style={styles.modalProductGrid}>
                {activeDeal?.products && activeDeal.products.length > 0 ? (
                  activeDeal.products.map((p: any) => (
                    <TouchableOpacity
                      key={p._id}
                      style={styles.modalProductCard}
                      onPress={() => {
                        setIsDealModalVisible(false);
                        handleProductPress(p._id);
                      }}
                    >
                      <Image
                        source={{ uri: p.images[0] }}
                        style={styles.modalProductImage}
                      />
                      <View style={styles.modalProductInfo}>
                        <Text style={styles.modalProductBrand} numberOfLines={1}>
                          {p.brand}
                        </Text>
                        <Text style={styles.modalProductName} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <View style={styles.priceRow}>
                          <Text style={styles.productPrice}>₹{p.price}</Text>
                          <Text style={styles.discount}>{p.discount}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))
                ) : (
                  <Text style={styles.emptyText}>No deals available right now.</Text>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const getStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 15,
      paddingTop: 50,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    emptyText: {
      textAlign: "center",
      marginTop: 20,
      fontSize: 16,
      color: colors.textMuted,
    },
    logo: {
      fontSize: 24,
      fontWeight: "bold",
      color: colors.primary,
    },
    searchButton: {
      padding: 8,
    },
    banner: {
      width: "100%",
      height: 200,
      resizeMode: "cover",
    },
    section: {
      padding: 15,
    },
    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 15,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    viewAll: {
      flexDirection: "row",
      alignItems: "center",
    },
    viewAllText: {
      color: colors.primary,
      marginRight: 5,
    },
    categoriesScroll: {
      marginHorizontal: -15,
    },
    categoryCard: {
      width: 100,
      marginHorizontal: 8,
    },
    categoryImage: {
      width: 100,
      height: 100,
      borderRadius: 50,
    },
    categoryName: {
      textAlign: "center",
      marginTop: 8,
      fontSize: 14,
      color: colors.text,
    },
    dealsScroll: {
      marginHorizontal: -15,
    },
    dealCard: {
      width: 280,
      height: 150,
      marginHorizontal: 8,
      borderRadius: 10,
      overflow: "hidden",
    },
    dealImage: {
      width: "100%",
      height: "100%",
    },
    dealOverlay: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: "rgba(0,0,0,0.4)",
      padding: 15,
    },
    dealTitle: {
      color: "#fff",
      fontSize: 18,
      fontWeight: "bold",
    },
    productsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginHorizontal: -8,
    },
    productCard: {
      width: "48%",
      marginHorizontal: "1%",
      marginBottom: 15,
      backgroundColor: colors.surface,
      borderRadius: 10,
      shadowColor: colors.cardShadow,
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.1,
      shadowRadius: 3.84,
      elevation: 5,
      borderWidth: 1,
      borderColor: colors.border,
    },
    productImage: {
      width: "100%",
      height: 200,
      borderTopLeftRadius: 10,
      borderTopRightRadius: 10,
    },
    productInfo: {
      padding: 10,
    },
    brandName: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 2,
    },
    productName: {
      fontSize: 16,
      color: colors.text,
      marginBottom: 5,
    },
    priceRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    productPrice: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
      marginRight: 8,
    },
    discount: {
      fontSize: 14,
      color: colors.primary,
      fontWeight: "500",
    },
    loader: {
      marginTop: 50,
    },
    recentlyViewedCard: {
      width: 140,
      marginHorizontal: 8,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 2,
      marginBottom: 5,
    },
    recentlyViewedImage: {
      width: "100%",
      height: 120,
      resizeMode: "cover",
    },
    recentlyViewedInfo: {
      padding: 8,
    },
    recentlyViewedBrand: {
      fontSize: 12,
      fontWeight: "bold",
      color: colors.textMuted,
      marginBottom: 2,
    },
    recentlyViewedName: {
      fontSize: 13,
      color: colors.text,
      marginBottom: 4,
    },
    recentProductName: {
      fontSize: 12,
      color: colors.text,
      width: "100%",
      textAlign: "left",
    },
    contentWrapper: {
      width: "100%",
      maxWidth: 1200,
      alignSelf: "center",
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.6)",
      justifyContent: "flex-end",
      alignItems: "center",
    },
    modalContent: {
      width: "100%",
      maxWidth: 600,
      height: "75%",
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.1,
      shadowRadius: 10,
      elevation: 10,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 20,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: 10,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    closeButton: {
      padding: 5,
    },
    modalProductGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      paddingBottom: 20,
    },
    modalProductCard: {
      width: "48%",
      backgroundColor: colors.inputBg,
      borderRadius: 10,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    modalProductImage: {
      width: "100%",
      height: 160,
    },
    modalProductInfo: {
      padding: 10,
    },
    modalProductBrand: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.textMuted,
      textTransform: "uppercase",
      marginBottom: 2,
    },
    modalProductName: {
      fontSize: 14,
      color: colors.text,
      marginBottom: 5,
    },
    scratchCardContainer: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      padding: 20,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 6,
      position: "relative",
      overflow: "visible",
    },
    scratchCardPressable: {
      alignItems: "center",
      justifyContent: "center",
      width: "100%",
    },
    scratchCardIconWrapper: {
      backgroundColor: "rgba(255, 255, 255, 0.2)",
      padding: 15,
      borderRadius: 40,
      marginBottom: 10,
    },
    scratchCardTitle: {
      color: "#fff",
      fontSize: 18,
      fontWeight: "bold",
      letterSpacing: 1.5,
    },
    scratchCardSubtitle: {
      color: "rgba(255,255,255,0.85)",
      fontSize: 13,
      marginTop: 5,
      textAlign: "center",
    },
    particle: {
      position: "absolute",
      alignSelf: "center",
      top: "50%",
      zIndex: 99,
    },
    unlockedCardContainer: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.primary,
      borderStyle: "dashed",
      padding: 15,
      marginBottom: 20,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
      elevation: 3,
    },
    unlockedBadge: {
      alignSelf: "flex-start",
      backgroundColor: colors.primary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 4,
      marginBottom: 10,
    },
    unlockedBadgeText: {
      color: "#fff",
      fontSize: 10,
      fontWeight: "bold",
      letterSpacing: 1,
    },
    couponCardBody: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    couponCodeText: {
      fontSize: 22,
      fontWeight: "900",
      color: colors.text,
      letterSpacing: 1,
    },
    couponDescText: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 4,
      maxWidth: "85%",
    },
    copyButton: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 6,
      paddingVertical: 8,
      paddingHorizontal: 12,
      backgroundColor: colors.inputBg,
    },
    copyButtonActive: {
      backgroundColor: colors.success || "#4CAF50",
      borderColor: colors.success || "#4CAF50",
    },
    copyButtonText: {
      fontSize: 12,
      fontWeight: "bold",
      marginLeft: 4,
      color: "#fff",
    },
  });
