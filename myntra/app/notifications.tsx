import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Bell, ArrowLeft, Clock, CheckCircle2, XCircle, AlertCircle } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import axios from "axios";
import { API_URL } from "@/utils/api";

export default function NotificationHistory() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [history, setHistory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const styles = getStyles(colors);
  const isLargeScreen = width >= 768;

  useEffect(() => {
    fetchHistory();
  }, [user]);

  const fetchHistory = async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const response = await axios.get(`${API_URL}/notification/history/${user._id}`);
      setHistory(response.data);
    } catch (error) {
      console.error("Error fetching notification history:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <CheckCircle2 size={18} color={colors.success} />;
      case "pending":
      case "processing":
        return <Clock size={18} color="#e6a23c" />;
      case "failed":
        return <XCircle size={18} color="#f56c6c" />;
      default:
        return <AlertCircle size={18} color={colors.textMuted} />;
    }
  };

  const handleNotificationPress = (notif: any) => {
    const targetScreen = notif.data?.screen || notif.data?.screenRoute;
    if (targetScreen) {
      router.push(targetScreen as any);
    }
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifications</Text>
        </View>
        <View style={styles.emptyState}>
          <Bell size={64} color={colors.primary} style={{ marginBottom: 20 }} />
          <Text style={styles.emptyText}>Please login to view notifications</Text>
          <TouchableOpacity style={styles.loginBtn} onPress={() => router.push("/login")}>
            <Text style={styles.loginBtnText}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.contentWrapper, isLargeScreen && styles.largeContentWrapper]}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notification History</Text>
        </View>

        {isLoading ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : history.length === 0 ? (
          <View style={styles.emptyState}>
            <Bell size={64} color={colors.textMuted} style={{ marginBottom: 20 }} />
            <Text style={styles.emptyText}>No notifications yet</Text>
            <Text style={styles.emptySubtext}>We'll notify you when order status updates occur or when promotional campaigns arrive.</Text>
          </View>
        ) : (
          <ScrollView style={styles.scrollContainer} contentContainerStyle={{ paddingBottom: 30 }}>
            {history.map((item) => {
              const dateString = new Date(item.scheduledAt || item.createdAt).toLocaleString();
              const hasAction = !!(item.data?.screen || item.data?.screenRoute);
              return (
                <TouchableOpacity
                  key={item._id}
                  style={styles.notifCard}
                  activeOpacity={hasAction ? 0.9 : 1}
                  onPress={() => handleNotificationPress(item)}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.statusRow}>
                      {getStatusIcon(item.status)}
                      <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
                    </View>
                    <Text style={styles.dateText}>{dateString}</Text>
                  </View>

                  <Text style={styles.titleText}>{item.title}</Text>
                  <Text style={styles.bodyText}>{item.body}</Text>
                  
                  {item.error && (
                    <View style={styles.errorContainer}>
                      <Text style={styles.errorText} numberOfLines={2}>
                        Error: {item.error}
                      </Text>
                    </View>
                  )}

                  {hasAction && (
                    <View style={styles.actionPrompt}>
                      <Text style={styles.actionPromptText}>Tap to view details →</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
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
    contentWrapper: {
      flex: 1,
      width: "100%",
      alignSelf: "center",
      maxWidth: 800,
    },
    largeContentWrapper: {
      maxWidth: 1000,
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
    backBtn: {
      marginRight: 15,
      padding: 4,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    scrollContainer: {
      flex: 1,
      padding: 15,
    },
    loaderContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    emptyState: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 30,
      textAlign: "center",
    },
    emptyText: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 10,
    },
    emptySubtext: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: "center",
      lineHeight: 20,
      maxWidth: 360,
    },
    loginBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 12,
      paddingHorizontal: 40,
      borderRadius: 8,
      marginTop: 20,
    },
    loginBtnText: {
      color: "#fff",
      fontWeight: "bold",
      fontSize: 16,
    },
    notifCard: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      padding: 15,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
      elevation: 3,
    },
    cardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "bold",
      color: colors.textMuted,
    },
    dateText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    titleText: {
      fontSize: 16,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 5,
    },
    bodyText: {
      fontSize: 14,
      color: colors.textMuted,
      lineHeight: 20,
    },
    errorContainer: {
      backgroundColor: "rgba(245, 108, 108, 0.08)",
      borderRadius: 6,
      padding: 8,
      marginTop: 10,
      borderLeftWidth: 3,
      borderLeftColor: "#f56c6c",
    },
    errorText: {
      fontSize: 12,
      color: "#f56c6c",
    },
    actionPrompt: {
      marginTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
      alignItems: "flex-end",
    },
    actionPromptText: {
      fontSize: 12,
      color: colors.primary,
      fontWeight: "600",
    },
  });
