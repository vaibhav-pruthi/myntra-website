import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import {
  User,
  Package,
  Heart,
  CreditCard,
  MapPin,
  Settings,
  LogOut,
  ChevronRight,
  Sun,
  Moon,
  Compass,
  Monitor,
  Bell,
} from "lucide-react-native";
import React from "react";
import { useAuth } from "@/context/AuthContext";
import { useRecentlyViewed } from "@/context/RecentlyViewedContext";
import { useTheme, ThemeMode } from "@/context/ThemeContext";
import { useNotifications } from "@/context/NotificationContext";

const menuItems = [
  { icon: Package, label: "Orders", route: "/orders" },
  { icon: Heart, label: "Wishlist", route: "/wishlist" },
  { icon: Bell, label: "Notification History", route: "/notifications" },
  { icon: CreditCard, label: "My Transactions", route: "/transactions" },
  { icon: MapPin, label: "Addresses", route: "/addresses" },
  { icon: Settings, label: "Settings", route: "/settings" },
];

export default function Profile() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { recentlyViewed } = useRecentlyViewed();
  const { colors, themeMode, setThemeMode } = useTheme();

  const styles = getStyles(colors);
  const { token, permissionStatus, triggerTestNotification } = useNotifications();

  const handleLogout = () => {
    logout();
    router.replace("/");
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.contentWrapper}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Profile</Text>
          </View>
          <View style={styles.emptyState}>
            <User size={64} color={colors.primary} />
            <Text style={styles.emptyTitle}>
              Please login to view your profile
            </Text>
            <TouchableOpacity
              style={styles.loginButton}
              onPress={() => router.push("/login")}
            >
              <Text style={styles.loginButtonText}>LOGIN</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.contentWrapper}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
        </View>

        <ScrollView style={styles.content}>
          <View style={styles.userInfo}>
            <View style={styles.avatar}>
              <User size={40} color="#fff" />
            </View>
            <View style={styles.userDetails}>
              <Text style={styles.userName}>{user.name}</Text>
              <Text style={styles.userEmail}>{user.email}</Text>
            </View>
          </View>

          {/* Theme Selector Section */}
          <View style={styles.themeSection}>
            <Text style={styles.sectionTitle}>App Theme</Text>
            <View style={styles.themeGrid}>
              {[
                { id: "light", label: "Light", icon: Sun },
                { id: "dark", label: "Dark", icon: Moon },
                { id: "ocean", label: "Ocean", icon: Compass },
                { id: "system", label: "System", icon: Monitor },
              ].map((themeOption) => {
                const IconComponent = themeOption.icon;
                const isSelected = themeMode === themeOption.id;
                return (
                  <TouchableOpacity
                    key={themeOption.id}
                    style={[
                      styles.themeButton,
                      isSelected && styles.themeButtonSelected,
                    ]}
                    onPress={() => setThemeMode(themeOption.id as ThemeMode)}
                  >
                    <IconComponent
                      size={20}
                      color={isSelected ? colors.primary : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.themeButtonText,
                        isSelected && styles.themeButtonTextSelected,
                      ]}
                    >
                      {themeOption.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Push Notification Section */}
          <View style={styles.notificationSection}>
            <Text style={styles.sectionTitle}>Push Notifications</Text>
            <View style={styles.notificationCard}>
              <View style={styles.notificationRow}>
                <Bell size={20} color={colors.primary} />
                <View style={styles.notificationDetails}>
                  <Text style={styles.notificationLabel}>Status</Text>
                  <Text style={styles.notificationValue}>
                    {permissionStatus ? permissionStatus.toUpperCase() : "LOADING..."}
                  </Text>
                </View>
              </View>

              {token ? (
                <View style={styles.tokenContainer}>
                  <Text style={styles.tokenLabel}>Device Token</Text>
                  <Text style={styles.tokenValue} numberOfLines={1} ellipsizeMode="middle">
                    {token}
                  </Text>
                </View>
              ) : null}

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={styles.testBtn}
                  onPress={() => triggerTestNotification("Order Confirmed! 🎉", "Thank you for shopping with us! Your order #ORD890123 has been placed.")}
                >
                  <Text style={styles.testBtnText}>Real-Time Test</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.testBtn, styles.testBtnScheduled]}
                  onPress={() => triggerTestNotification("Special Sale! 🏷️", "Items in your wishlist are now 30% off! Grab them before they sell out.", 15000)}
                >
                  <Text style={[styles.testBtnText, styles.testBtnTextScheduled]}>Scheduled Test (15s)</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.menuSection}>
            {menuItems.map((item, index) => (
              <TouchableOpacity
                key={index}
                style={styles.menuItem}
                onPress={() => router.push(item.route as any)}
              >
                <View style={styles.menuItemLeft}>
                  <item.icon size={24} color={colors.text} />
                  <Text style={styles.menuItemLabel}>{item.label}</Text>
                </View>
                <ChevronRight size={24} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>

          {recentlyViewed && recentlyViewed.length > 0 && (
            <View style={styles.recentlyViewedSection}>
              <Text style={styles.sectionTitle}>Recently Viewed</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentlyViewedScroll}
              >
                {recentlyViewed.map((item: any) => {
                  const prod = item.productId;
                  if (!prod) return null;
                  return (
                    <TouchableOpacity
                      key={item._id || prod._id}
                      style={styles.recentProductCard}
                      onPress={() => router.push(`/product/${prod._id}`)}
                    >
                      <Image
                        source={{ uri: prod.images?.[0] }}
                        style={styles.recentProductImage}
                      />
                      <Text style={styles.recentBrandName} numberOfLines={1}>
                        {prod.brand}
                      </Text>
                      <Text style={styles.recentProductName} numberOfLines={1}>
                        {prod.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <LogOut size={24} color={colors.primary} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </ScrollView>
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
    userInfo: {
      flexDirection: "row",
      alignItems: "center",
      padding: 20,
      backgroundColor: colors.surface,
    },
    avatar: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },
    userDetails: {
      marginLeft: 15,
    },
    userName: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 5,
    },
    userEmail: {
      fontSize: 14,
      color: colors.textMuted,
    },
    themeSection: {
      marginTop: 20,
      paddingHorizontal: 15,
    },
    themeGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      marginTop: 10,
      gap: 10,
    },
    themeButton: {
      flex: 1,
      minWidth: "45%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      gap: 8,
    },
    themeButtonSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.accent,
    },
    themeButtonText: {
      fontSize: 14,
      color: colors.textMuted,
      fontWeight: "500",
    },
    themeButtonTextSelected: {
      color: colors.primary,
      fontWeight: "600",
    },
    menuSection: {
      marginTop: 20,
    },
    menuItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 15,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    menuItemLeft: {
      flexDirection: "row",
      alignItems: "center",
    },
    menuItemLabel: {
      fontSize: 16,
      color: colors.text,
      marginLeft: 15,
    },
    logoutButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 15,
      marginTop: 20,
      marginHorizontal: 15,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primary,
      marginBottom: 20,
    },
    logoutText: {
      marginLeft: 10,
      fontSize: 16,
      color: colors.primary,
      fontWeight: "bold",
    },
    recentlyViewedSection: {
      marginTop: 25,
      paddingHorizontal: 15,
      marginBottom: 10,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    notificationSection: {
      marginTop: 20,
      paddingHorizontal: 15,
    },
    notificationCard: {
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      marginTop: 10,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 3.84,
      elevation: 3,
    },
    notificationRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 12,
      gap: 12,
    },
    notificationDetails: {
      flex: 1,
    },
    notificationLabel: {
      fontSize: 12,
      color: colors.textMuted,
    },
    notificationValue: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.text,
    },
    tokenContainer: {
      backgroundColor: colors.inputBg,
      padding: 10,
      borderRadius: 6,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tokenLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 2,
    },
    tokenValue: {
      fontSize: 12,
      fontFamily: "SpaceMono",
      color: colors.text,
    },
    btnRow: {
      flexDirection: "row",
      gap: 10,
    },
    testBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
    },
    testBtnScheduled: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    testBtnText: {
      color: "#fff",
      fontSize: 13,
      fontWeight: "bold",
    },
    testBtnTextScheduled: {
      color: colors.primary,
    },
    recentlyViewedScroll: {
      paddingVertical: 5,
    },
    recentProductCard: {
      width: 110,
      marginRight: 12,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 6,
      alignItems: "center",
    },
    recentProductImage: {
      width: 90,
      height: 90,
      borderRadius: 6,
      resizeMode: "cover",
      marginBottom: 6,
    },
    recentBrandName: {
      fontSize: 11,
      fontWeight: "bold",
      color: colors.textMuted,
      width: "100%",
      textAlign: "left",
    },
    recentProductName: {
      fontSize: 12,
      color: colors.text,
      width: "100%",
      textAlign: "left",
    },
    contentWrapper: {
      width: "100%",
      maxWidth: 800,
      alignSelf: "center",
      flex: 1,
    },
  });
