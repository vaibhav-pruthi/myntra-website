import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
  TextInput,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft, Bell, Shield, User, Trash2, Check } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import * as SecureStore from "expo-secure-store";

const PREFS_KEY = "user_app_settings_preferences";

export default function Settings() {
  const router = useRouter();
  const { user, updateProfile } = useAuth();
  const { colors } = useTheme();
  const styles = getStyles(colors);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Settings Toggles
  const [orderAlerts, setOrderAlerts] = useState(true);
  const [promoAlerts, setPromoAlerts] = useState(false);
  const [biometricLogin, setBiometricLogin] = useState(false);
  const [twoFactorAuth, setTwoFactorAuth] = useState(false);

  // Profile forms
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const isWeb = Platform.OS === "web";
      let data = "";
      if (isWeb) {
        data = localStorage.getItem(PREFS_KEY) || "";
      } else {
        data = (await SecureStore.getItemAsync(PREFS_KEY)) || "";
      }

      if (data) {
        const parsed = JSON.parse(data);
        setOrderAlerts(parsed.orderAlerts ?? true);
        setPromoAlerts(parsed.promoAlerts ?? false);
        setBiometricLogin(parsed.biometricLogin ?? false);
        setTwoFactorAuth(parsed.twoFactorAuth ?? false);
      }
    } catch (err) {
      console.log("Error loading app settings:", err);
    }
  };

  const saveSettings = async (updates: any) => {
    try {
      const isWeb = Platform.OS === "web";
      const config = {
        orderAlerts,
        promoAlerts,
        biometricLogin,
        twoFactorAuth,
        ...updates,
      };
      const stringified = JSON.stringify(config);
      if (isWeb) {
        localStorage.setItem(PREFS_KEY, stringified);
      } else {
        await SecureStore.setItemAsync(PREFS_KEY, stringified);
      }
    } catch (err) {
      console.log("Error saving settings:", err);
    }
  };

  const handleToggle = (setting: string, value: boolean) => {
    if (setting === "orderAlerts") {
      setOrderAlerts(value);
      saveSettings({ orderAlerts: value });
    } else if (setting === "promoAlerts") {
      setPromoAlerts(value);
      saveSettings({ promoAlerts: value });
    } else if (setting === "biometric") {
      setBiometricLogin(value);
      saveSettings({ biometricLogin: value });
    } else if (setting === "twoFactor") {
      setTwoFactorAuth(value);
      saveSettings({ twoFactorAuth: value });
    }
  };

  const handleUpdateProfile = async () => {
    if (!name.trim() || !email.trim()) {
      alert("Please fill in both name and email.");
      return;
    }
    setIsSaving(true);
    try {
      await updateProfile(name.trim(), email.trim());
      alert("🎉 Profile information updated successfully!");
    } catch (err: any) {
      console.error("Error updating profile:", err);
      alert(err.response?.data?.message || err.message || "Failed to update profile.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearCache = () => {
    const performClear = async () => {
      setIsLoading(true);
      try {
        const isWeb = Platform.OS === "web";
        if (isWeb) {
          localStorage.removeItem("unlocked_coupon_DEAL599");
          localStorage.removeItem("unlocked_coupon_OFF70");
          localStorage.removeItem("applied_coupon_code");
        } else {
          await SecureStore.deleteItemAsync("unlocked_coupon_DEAL599");
          await SecureStore.deleteItemAsync("unlocked_coupon_OFF70");
          await SecureStore.deleteItemAsync("applied_coupon_code");
        }
        setTimeout(() => {
          setIsLoading(false);
          alert("🎉 App data and unlock coupon cache cleared successfully!");
        }, 1000);
      } catch (err) {
        console.log(err);
        setIsLoading(false);
      }
    };

    if (Platform.OS === "web") {
      if (confirm("Are you sure you want to clear unlocked coupons and app caches? This resets coupon states.")) {
        performClear();
      }
    } else {
      performClear();
    }
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Please login to view settings.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {isLoading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Clearing Cache...</Text>
          </View>
        )}

        {/* Section 1: Edit Profile details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <User size={20} color={colors.primary} />
            <Text style={styles.sectionTitle}>Profile Details</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Your Name"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.inputLabel}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Your Email"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <TouchableOpacity style={styles.saveBtn} onPress={handleUpdateProfile} disabled={isSaving}>
              {isSaving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.saveBtnText}>Update Profile</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Section 2: Push Notifications preferences */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Bell size={20} color={colors.primary} />
            <Text style={styles.sectionTitle}>Notification Settings</Text>
          </View>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowLabel}>Order Status Alerts</Text>
                <Text style={styles.rowDesc}>Receive push alerts for delivery status updates.</Text>
              </View>
              <Switch
                value={orderAlerts}
                onValueChange={(val) => handleToggle("orderAlerts", val)}
                trackColor={{ false: colors.border, true: colors.primary + "66" }}
                thumbColor={orderAlerts ? colors.primary : colors.textMuted}
              />
            </View>
            <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 12 }]}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowLabel}>Promotional Campaigns</Text>
                <Text style={styles.rowDesc}>Get notified about deals, discounts, and custom coupons.</Text>
              </View>
              <Switch
                value={promoAlerts}
                onValueChange={(val) => handleToggle("promoAlerts", val)}
                trackColor={{ false: colors.border, true: colors.primary + "66" }}
                thumbColor={promoAlerts ? colors.primary : colors.textMuted}
              />
            </View>
          </View>
        </View>

        {/* Section 3: App Security */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Shield size={20} color={colors.primary} />
            <Text style={styles.sectionTitle}>App Security</Text>
          </View>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowLabel}>Biometric Sign-In</Text>
                <Text style={styles.rowDesc}>Enable TouchID / FaceID authentication on app startup.</Text>
              </View>
              <Switch
                value={biometricLogin}
                onValueChange={(val) => handleToggle("biometric", val)}
                trackColor={{ false: colors.border, true: colors.primary + "66" }}
                thumbColor={biometricLogin ? colors.primary : colors.textMuted}
              />
            </View>
            <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 12 }]}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowLabel}>Two-Factor Authentication</Text>
                <Text style={styles.rowDesc}>Secure checkout with an additional OTP code confirmation.</Text>
              </View>
              <Switch
                value={twoFactorAuth}
                onValueChange={(val) => handleToggle("twoFactor", val)}
                trackColor={{ false: colors.border, true: colors.primary + "66" }}
                thumbColor={twoFactorAuth ? colors.primary : colors.textMuted}
              />
            </View>
          </View>
        </View>

        {/* Section 4: Cache clear */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Trash2 size={20} color={colors.primary} />
            <Text style={styles.sectionTitle}>Cache & Storage</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.rowDesc}>
              Clear local cached coupon configurations, saved coupons, and active items status indicators.
            </Text>
            <TouchableOpacity style={styles.clearBtn} onPress={handleClearCache}>
              <Trash2 size={16} color="#fff" />
              <Text style={styles.clearBtnText}>CLEAR CACHE & DATA</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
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
      flexDirection: "row",
      alignItems: "center",
      padding: 15,
      paddingTop: 50,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      padding: 5,
      marginRight: 10,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    scrollContent: {
      padding: 15,
      paddingBottom: 40,
    },
    section: {
      marginBottom: 25,
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 10,
      gap: 8,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 15,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: "bold",
      color: colors.textMuted,
      marginBottom: 5,
    },
    input: {
      backgroundColor: colors.inputBg,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      marginBottom: 15,
    },
    saveBtn: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      padding: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    saveBtnText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 14,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    rowInfo: {
      flex: 1,
      paddingRight: 15,
    },
    rowLabel: {
      fontSize: 15,
      fontWeight: "bold",
      color: colors.text,
    },
    rowDesc: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
      lineHeight: 16,
    },
    clearBtn: {
      flexDirection: "row",
      backgroundColor: colors.primary,
      borderRadius: 8,
      padding: 12,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginTop: 15,
    },
    clearBtnText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 14,
    },
    emptyState: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 16,
    },
    loadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.4)",
      zIndex: 9999,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 10,
    },
    loadingText: {
      color: "#fff",
      fontWeight: "bold",
      marginTop: 10,
    },
  });
