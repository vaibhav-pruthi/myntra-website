import { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Heart, ShoppingBag } from "lucide-react-native";
import React from "react";
import { useAuth } from "@/context/AuthContext";
import { useRecentlyViewed } from "@/context/RecentlyViewedContext";
import { useTheme } from "@/context/ThemeContext";
import { API_URL } from "@/utils/api";
import axios from "axios";

export default function ProductDetails() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [selectedSize, setSelectedSize] = useState("");
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const autoScrollTimer = useRef<NodeJS.Timeout>();
  const { user } = useAuth();
  const { addToRecentlyViewed } = useRecentlyViewed();
  const [product, setproduct] = useState<any>(null);
  const [iswishlist, setiswishlist] = useState(false);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const { colors } = useTheme();

  const styles = getStyles(colors, width);

  useEffect(() => {
    const fetchproduct = async () => {
      try {
        setIsLoading(true);
        const productRes = await axios.get(`${API_URL}/product/${id}`);
        setproduct(productRes.data);
        if (productRes.data) {
          addToRecentlyViewed(productRes.data);
        }
      } catch (error) {
        console.log(error);
        setIsLoading(false);
      } finally {
        setIsLoading(false);
      }
    };
    fetchproduct();
  }, [id]);

  useEffect(() => {
    const fetchRecommendations = async () => {
      try {
        const res = await axios.get(`${API_URL}/recommendations`, {
          params: {
            userId: user?._id || "",
            currentProductId: id,
            limit: 6
          }
        });
        setRecommendations(res.data);
      } catch (error) {
        console.error("Error fetching product recommendations:", error);
      }
    };
    fetchRecommendations();
  }, [id, user]);

  useEffect(() => {
    startAutoScroll();
    return () => {
      if (autoScrollTimer.current) {
        clearInterval(autoScrollTimer.current);
      }
    };
  }, []);

  const startAutoScroll = () => {
    autoScrollTimer.current = setInterval(() => {
      if (product && scrollViewRef.current) {
        const nextIndex = (currentImageIndex + 1) % product.images.length;
        scrollViewRef.current.scrollTo({
          x: nextIndex * width,
          animated: true,
        });
        setCurrentImageIndex(nextIndex);
      }
    }, 3000);
  };

  if (!product) {
    return (
      <View style={styles.container}>
        <Text style={styles.name}>Product not found</Text>
      </View>
    );
  }

  const handleAddwishlist = async () => {
    if (!user) {
      router.push("/login");
      return;
    }

    try {
      await axios.post(`${API_URL}/wishlist`, {
        userId: user._id,
        productId: id,
      });
      setiswishlist(true);
      router.push("/wishlist");
    } catch (error) {
      console.log(error);
    }
  };

  const handleAddToBag = async () => {
    if (!user) {
      router.push("/login");
      return;
    }

    if (!selectedSize) {
      alert("Please select a size");
      return;
    }
    try {
      setLoading(true);
      await axios.post(`${API_URL}/bag`, {
        userId: user._id,
        productId: id,
        size: selectedSize,
        quantity: 1,
      });
      router.push("/bag");
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const handleScroll = (event: any) => {
    const contentOffset = event.nativeEvent.contentOffset;
    const imageIndex = Math.round(contentOffset.x / width);
    setCurrentImageIndex(imageIndex);

    if (autoScrollTimer.current) {
      clearInterval(autoScrollTimer.current);
      startAutoScroll();
    }
  };

  const isLargeScreen = width >= 768;
  const imageWidth = isLargeScreen ? 450 : width;

  if (isLoading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, isLargeScreen && styles.largeContainer]}>
      <ScrollView
        contentContainerStyle={isLargeScreen ? styles.largeScrollContent : null}
      >
        <View style={isLargeScreen ? styles.splitLayout : null}>
          {/* Left Column: Image Gallery */}
          <View style={[styles.carouselContainer, { width: imageWidth }]}>
            <ScrollView
              ref={scrollViewRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={handleScroll}
              scrollEventThrottle={16}
            >
              {product.images.map((image: any, index: any) => (
                <Image
                  key={index}
                  source={{ uri: image }}
                  style={[styles.productImage, { width: imageWidth }]}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
            <View style={styles.pagination}>
              {product.images.map((_: any, index: any) => (
                <View
                  key={index}
                  style={[
                    styles.paginationDot,
                    currentImageIndex === index && styles.paginationDotActive,
                  ]}
                />
              ))}
            </View>
          </View>

          {/* Right Column: Details */}
          <View
            style={[styles.content, isLargeScreen && styles.largeDetailsContent]}
          >
            <View style={styles.header}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.brand}>{product.brand}</Text>
                <Text style={styles.name}>{product.name}</Text>
              </View>
              <TouchableOpacity
                style={styles.wishlistButton}
                onPress={handleAddwishlist}
              >
                <Heart
                  size={24}
                  color={iswishlist ? colors.primary : colors.textMuted}
                  fill={iswishlist ? colors.primary : "none"}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.priceContainer}>
              <Text style={styles.price}>₹{product.price}</Text>
              <Text style={styles.discount}>{product.discount}</Text>
            </View>

            <Text style={styles.description}>{product.description}</Text>

            <View style={styles.sizeSection}>
              <Text style={styles.sizeTitle}>Select Size</Text>
              <View style={styles.sizeGrid}>
                {product.sizes.map((size: any) => (
                  <TouchableOpacity
                    key={size}
                    style={[
                      styles.sizeButton,
                      selectedSize === size && styles.selectedSize,
                    ]}
                    onPress={() => setSelectedSize(size)}
                  >
                    <Text
                      style={[
                        styles.sizeText,
                        selectedSize === size && styles.selectedSizeText,
                      ]}
                    >
                      {size}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {isLargeScreen && (
              <View style={styles.largeActionsContainer}>
                <TouchableOpacity
                  style={styles.addToBagButton}
                  onPress={handleAddToBag}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <ShoppingBag size={20} color="#fff" />
                      <Text style={styles.addToBagText}>ADD TO BAG</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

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
                  onPress={() => {
                    router.push(`/product/${item._id}`);
                    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
                  }}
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
      </ScrollView>

      {!isLargeScreen && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.addToBagButton}
            onPress={handleAddToBag}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <ShoppingBag size={20} color="#fff" />
                <Text style={styles.addToBagText}>ADD TO BAG</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const getStyles = (colors: any, width: number) => {
  const isLargeScreen = width >= 768;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    loaderContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
    },
    carouselContainer: {
      position: "relative",
    },
    productImage: {
      height: 400,
    },
    pagination: {
      position: "absolute",
      bottom: 16,
      flexDirection: "row",
      width: "100%",
      justifyContent: "center",
      alignItems: "center",
    },
    paginationDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: "rgba(255, 255, 255, 0.5)",
      marginHorizontal: 4,
    },
    paginationDotActive: {
      backgroundColor: "#fff",
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    content: {
      padding: 20,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
    },
    brand: {
      fontSize: 16,
      color: colors.textMuted,
      marginBottom: 5,
    },
    name: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 10,
    },
    wishlistButton: {
      padding: 10,
    },
    priceContainer: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 15,
    },
    price: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
      marginRight: 10,
    },
    discount: {
      fontSize: 16,
      color: colors.primary,
    },
    description: {
      fontSize: 16,
      color: colors.textMuted,
      lineHeight: 24,
      marginBottom: 20,
    },
    sizeSection: {
      marginBottom: 20,
    },
    sizeTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 10,
    },
    sizeGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    sizeButton: {
      width: 60,
      height: 60,
      borderRadius: 30,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.surface,
    },
    selectedSize: {
      borderColor: colors.primary,
      backgroundColor: colors.accent,
    },
    sizeText: {
      fontSize: 16,
      color: colors.text,
    },
    selectedSizeText: {
      color: colors.primary,
      fontWeight: "bold",
    },
    footer: {
      padding: 15,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    addToBagButton: {
      backgroundColor: colors.primary,
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      padding: 15,
      borderRadius: 10,
      gap: 10,
    },
    addToBagText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    largeContainer: {
      maxWidth: 1000,
      alignSelf: "center",
      width: "100%",
    },
    largeScrollContent: {
      paddingVertical: 20,
    },
    splitLayout: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    largeDetailsContent: {
      flex: 1,
      marginLeft: 30,
      paddingTop: 0,
    },
    largeActionsContainer: {
      marginTop: 30,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 20,
    },
    recommendationsContainer: {
      marginTop: 35,
      paddingHorizontal: isLargeScreen ? 0 : 20,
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
  });
};
