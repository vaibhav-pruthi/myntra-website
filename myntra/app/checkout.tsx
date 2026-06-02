import { useAuth } from "@/context/AuthContext";
import axios from "axios";
import { API_URL } from "@/utils/api";
import { useRouter } from "expo-router";
import { CreditCard, MapPin, Truck, ShoppingBag } from "lucide-react-native";
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useTheme } from "@/context/ThemeContext";
import * as SecureStore from "expo-secure-store";

export default function Checkout() {
  const [loading, setLoading] = useState(false);
  const [bagItems, setBagItems] = useState<any[]>([]);
  const [loadingBag, setLoadingBag] = useState(true);
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();

  const [appliedCoupon, setAppliedCoupon] = useState<string>("");

  // Address Form States
  const [name, setName] = useState("John Doe");
  const [addressLine1, setAddressLine1] = useState("123 Main Street");
  const [addressLine2, setAddressLine2] = useState("Apt 4B");
  const [city, setCity] = useState("New York");
  const [stateVal, setStateVal] = useState("NY");
  const [postalCode, setPostalCode] = useState("10001");
  const [country, setCountry] = useState("United States");

  const styles = getStyles(colors);
  const isLargeScreen = width >= 768;

  useEffect(() => {
    const fetchBagAndCouponAndAddress = async () => {
      if (user) {
        try {
          setLoadingBag(true);
          const res = await axios.get(`${API_URL}/bag/${user._id}`);
          // Filter out items that are saved for later
          const activeOnly = (res.data || []).filter((item: any) => !item.isSavedForLater);
          setBagItems(activeOnly);

          // Load applied coupon code
          const isWeb = Platform.OS === "web";
          let savedApplied = "";
          if (isWeb) {
            savedApplied = localStorage.getItem("applied_coupon_code") || "";
          } else {
            savedApplied = (await SecureStore.getItemAsync("applied_coupon_code")) || "";
          }
          if (savedApplied) {
            setAppliedCoupon(savedApplied);
          }

          // Load default address from storage
          let addressesData = "";
          if (isWeb) {
            addressesData = localStorage.getItem("user_addresses") || "";
          } else {
            addressesData = (await SecureStore.getItemAsync("user_addresses")) || "";
          }
          if (addressesData) {
            const parsed = JSON.parse(addressesData);
            const defaultAddr = parsed.find((a: any) => a.isDefault);
            if (defaultAddr) {
              setName(defaultAddr.name || "");
              setAddressLine1(defaultAddr.addressLine1 || "");
              setAddressLine2(defaultAddr.addressLine2 || "");
              setCity(defaultAddr.city || "");
              setStateVal(defaultAddr.state || "");
              setPostalCode(defaultAddr.postalCode || "");
              setCountry(defaultAddr.country || "");
            }
          }
        } catch (err) {
          console.log("Error fetching checkout details:", err);
        } finally {
          setLoadingBag(false);
        }
      } else {
        setLoadingBag(false);
      }
    };
    fetchBagAndCouponAndAddress();
  }, [user]);

  const validateCouponEligibility = (code: string) => {
    if (bagItems.length === 0) return false;
    if (code === "DEAL599") {
      return bagItems.some((item) => item.productId && item.productId.price < 599);
    }
    if (code === "OFF70") {
      return bagItems.some((item) => {
        if (!item.productId || !item.productId.discount) return false;
        const discountVal = parseInt(item.productId.discount.replace(/\D/g, ""), 10);
        return !isNaN(discountVal) && discountVal >= 40 && discountVal <= 70;
      });
    }
    return false;
  };

  const subtotal = bagItems.reduce(
    (sum: number, item: any) => sum + (item.productId?.price || 0) * item.quantity,
    0
  );

  let discountAmount = 0;
  const isCouponEligible = appliedCoupon && validateCouponEligibility(appliedCoupon);
  if (isCouponEligible) {
    if (appliedCoupon === "DEAL599") {
      discountAmount = 50;
    } else if (appliedCoupon === "OFF70") {
      discountAmount = Math.round(subtotal * 0.10);
    }
  }

  const shipping = subtotal > 0 ? 0 : 0; // free delivery
  const tax = Math.round(subtotal * 0.05); // 5% tax
  const total = Math.max(0, subtotal + shipping + tax - discountAmount);

  const handleplaceorder = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (bagItems.length === 0) {
      alert("Your shopping bag is empty. Please add items to your bag first.");
      return;
    }
    if (!name || !addressLine1 || !city || !stateVal || !postalCode || !country) {
      alert("Please fill in all required shipping address fields.");
      return;
    }
    try {
      setLoading(true);
      
      // Perform pre-checkout validation check
      const valRes = await axios.post(`${API_URL}/bag/${user._id}/validate`);
      if (!valRes.data.isValid) {
        const errors = [...(valRes.data.errors || []), ...(valRes.data.notifications || [])];
        alert(`Validation errors in bag. Redirecting to Bag:\n\n${errors.join("\n")}`);
        router.push("/bag");
        return;
      }

      const fullAddress = `${addressLine1}${addressLine2 ? ", " + addressLine2 : ""}, ${city}, ${stateVal}, ${postalCode}, ${country}`;

      await axios.post(`${API_URL}/order/create/${user._id}`, {
        shippingAddress: fullAddress,
        paymentMethod: "Card",
        couponCode: isCouponEligible ? appliedCoupon : undefined,
      });

      // Clear coupon from storage on successful checkout
      try {
        const isWeb = Platform.OS === "web";
        if (isWeb) {
          localStorage.removeItem("applied_coupon_code");
        } else {
          await SecureStore.deleteItemAsync("applied_coupon_code");
        }
      } catch (err) {
        console.log("Error removing applied coupon:", err);
      }

      router.push("/orders");
    } catch (error: any) {
      console.log(error);
      alert(error.response?.data?.message || "Failed to place order. Please try again.");
    } finally {
      loading && setLoading(false);
    }
  };

  if (loadingBag) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Checkout</Text>
        </View>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          <ShoppingBag size={64} color={colors.primary} style={{ marginBottom: 20 }} />
          <Text style={{ fontSize: 18, color: colors.text, marginBottom: 20 }}>
            Please login to view checkout
          </Text>
          <TouchableOpacity
            style={{ backgroundColor: colors.primary, padding: 15, borderRadius: 10, paddingHorizontal: 40 }}
            onPress={() => router.push("/login")}
          >
            <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 16 }}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (bagItems.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Checkout</Text>
        </View>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          <ShoppingBag size={64} color={colors.primary} style={{ marginBottom: 20 }} />
          <Text style={{ fontSize: 18, color: colors.text, marginBottom: 20, fontWeight: "bold" }}>
            Your shopping bag is empty!
          </Text>
          <Text style={{ fontSize: 14, color: colors.textMuted, marginBottom: 25, textAlign: "center", maxWidth: 300 }}>
            Add some items to your bag before checking out.
          </Text>
          <TouchableOpacity
            style={{ backgroundColor: colors.primary, padding: 15, borderRadius: 10, paddingHorizontal: 40 }}
            onPress={() => router.push("/")}
          >
            <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 16 }}>CONTINUE SHOPPING</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.contentWrapper,
          isLargeScreen && styles.largeContentWrapper,
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Checkout</Text>
        </View>

        {isLargeScreen ? (
          <View style={styles.splitLayout}>
            {/* Left Column: Address and Payment Forms */}
            <ScrollView style={[styles.content, { flex: 2, paddingRight: 10 }]}>
              {/* Shipping Address */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <MapPin size={24} color={colors.primary} />
                  <Text style={styles.sectionTitle}>Shipping Address</Text>
                </View>
                <View style={styles.form}>
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    placeholderTextColor={colors.textMuted}
                    value={name}
                    onChangeText={setName}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Address Line 1"
                    placeholderTextColor={colors.textMuted}
                    value={addressLine1}
                    onChangeText={setAddressLine1}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Address Line 2"
                    placeholderTextColor={colors.textMuted}
                    value={addressLine2}
                    onChangeText={setAddressLine2}
                  />
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="City"
                      placeholderTextColor={colors.textMuted}
                      value={city}
                      onChangeText={setCity}
                    />
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="State"
                      placeholderTextColor={colors.textMuted}
                      value={stateVal}
                      onChangeText={setStateVal}
                    />
                  </View>
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="Postal Code"
                      placeholderTextColor={colors.textMuted}
                      value={postalCode}
                      onChangeText={setPostalCode}
                    />
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="Country"
                      placeholderTextColor={colors.textMuted}
                      value={country}
                      onChangeText={setCountry}
                    />
                  </View>
                </View>
              </View>

              {/* Payment Section */}
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <CreditCard size={24} color={colors.primary} />
                  <Text style={styles.sectionTitle}>Payment Method</Text>
                </View>
                <View style={styles.form}>
                  <TextInput
                    style={styles.input}
                    placeholder="Card Number"
                    placeholderTextColor={colors.textMuted}
                    defaultValue="**** **** **** 4242"
                  />
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="Expiry Date"
                      placeholderTextColor={colors.textMuted}
                      defaultValue="12/25"
                    />
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="CVV"
                      placeholderTextColor={colors.textMuted}
                      defaultValue="***"
                    />
                  </View>
                </View>
              </View>
            </ScrollView>

            {/* Right Column: Order Summary block */}
            <View style={styles.largeSummaryContainer}>
              <View style={styles.sectionHeader}>
                <Truck size={24} color={colors.primary} />
                <Text style={styles.sectionTitle}>Order Summary</Text>
              </View>
              <View style={styles.summary}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Subtotal</Text>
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
                  <Text style={styles.summaryLabel}>Shipping</Text>
                  <Text style={styles.summaryValue}>
                    {shipping === 0 ? "FREE" : `₹${shipping}`}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Tax</Text>
                  <Text style={styles.summaryValue}>₹{tax}</Text>
                </View>
                <View style={[styles.summaryRow, styles.total, { marginBottom: 25 }]}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>₹{total}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.placeOrderButton}
                onPress={handleplaceorder}
                disabled={loading}
              >
                <Text style={styles.placeOrderButtonText}>PLACE ORDER</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <ScrollView style={styles.content}>
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <MapPin size={24} color={colors.primary} />
                  <Text style={styles.sectionTitle}>Shipping Address</Text>
                </View>
                <View style={styles.form}>
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    placeholderTextColor={colors.textMuted}
                    value={name}
                    onChangeText={setName}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Address Line 1"
                    placeholderTextColor={colors.textMuted}
                    value={addressLine1}
                    onChangeText={setAddressLine1}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Address Line 2"
                    placeholderTextColor={colors.textMuted}
                    value={addressLine2}
                    onChangeText={setAddressLine2}
                  />
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="City"
                      placeholderTextColor={colors.textMuted}
                      value={city}
                      onChangeText={setCity}
                    />
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="State"
                      placeholderTextColor={colors.textMuted}
                      value={stateVal}
                      onChangeText={setStateVal}
                    />
                  </View>
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="Postal Code"
                      placeholderTextColor={colors.textMuted}
                      value={postalCode}
                      onChangeText={setPostalCode}
                    />
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="Country"
                      placeholderTextColor={colors.textMuted}
                      value={country}
                      onChangeText={setCountry}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <CreditCard size={24} color={colors.primary} />
                  <Text style={styles.sectionTitle}>Payment Method</Text>
                </View>
                <View style={styles.form}>
                  <TextInput
                    style={styles.input}
                    placeholder="Card Number"
                    placeholderTextColor={colors.textMuted}
                    defaultValue="**** **** **** 4242"
                  />
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="Expiry Date"
                      placeholderTextColor={colors.textMuted}
                      defaultValue="12/25"
                    />
                    <TextInput
                      style={[styles.input, styles.halfInput]}
                      placeholder="CVV"
                      placeholderTextColor={colors.textMuted}
                      defaultValue="***"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Truck size={24} color={colors.primary} />
                  <Text style={styles.sectionTitle}>Order Summary</Text>
                </View>
                <View style={styles.summary}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Subtotal</Text>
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
                    <Text style={styles.summaryLabel}>Shipping</Text>
                    <Text style={styles.summaryValue}>
                      {shipping === 0 ? "FREE" : `₹${shipping}`}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Tax</Text>
                    <Text style={styles.summaryValue}>₹{tax}</Text>
                  </View>
                  <View style={[styles.summaryRow, styles.total]}>
                    <Text style={styles.totalLabel}>Total</Text>
                    <Text style={styles.totalValue}>₹{total}</Text>
                  </View>
                </View>
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.placeOrderButton}
                onPress={handleplaceorder}
                disabled={loading}
              >
                <Text style={styles.placeOrderButtonText}>PLACE ORDER</Text>
              </TouchableOpacity>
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
    section: {
      marginBottom: 20,
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 15,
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
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 15,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
      marginLeft: 10,
    },
    form: {
      gap: 10,
    },
    input: {
      backgroundColor: colors.inputBg,
      padding: 15,
      borderRadius: 10,
      fontSize: 16,
      marginBottom: 10,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    halfInput: {
      width: "48%",
    },
    summary: {
      gap: 10,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 5,
    },
    summaryLabel: {
      fontSize: 16,
      color: colors.textMuted,
    },
    summaryValue: {
      fontSize: 16,
      color: colors.text,
    },
    total: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      marginTop: 10,
      paddingTop: 10,
    },
    totalLabel: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    totalValue: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.primary,
    },
    footer: {
      padding: 15,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    placeOrderButton: {
      backgroundColor: colors.primary,
      padding: 15,
      borderRadius: 10,
      alignItems: "center",
    },
    placeOrderButtonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    contentWrapper: {
      width: "100%",
      maxWidth: 800,
      alignSelf: "center",
      flex: 1,
    },
    largeContentWrapper: {
      maxWidth: 1000,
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
      borderRadius: 10,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      alignSelf: "flex-start",
      width: "100%",
    },
  });
