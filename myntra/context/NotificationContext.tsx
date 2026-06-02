import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import { Platform, View, Text, StyleSheet, Animated, TouchableOpacity } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";
import { Bell, X } from "lucide-react-native";
import { useRouter } from "expo-router";
import axios from "axios";
import { API_URL } from "@/utils/api";

type NotificationContextType = {
  token: string | null;
  permissionStatus: string | null;
  notifications: any[];
  registerToken: () => Promise<void>;
  triggerTestNotification: (title: string, body: string, delayMs?: number) => Promise<void>;
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

// Set foreground notification handler for native mobile OS
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  } as any),
});

export const NotificationProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const { colors } = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [activeAlert, setActiveAlert] = useState<{ title: string; body: string; screen?: string } | null>(null);
  const shownIds = useRef<Set<string>>(new Set());

  const notificationListener = useRef<any>();
  const responseListener = useRef<any>();

  // Animation values for toast
  const slideAnim = useRef(new Animated.Value(-120)).current;
  const dismissTimer = useRef<NodeJS.Timeout | null>(null);

  const styles = getToastStyles(colors);

  // Trigger Slide down animation when activeAlert is set
  useEffect(() => {
    if (activeAlert) {
      if (dismissTimer.current) {
        clearTimeout(dismissTimer.current);
      }

      Animated.spring(slideAnim, {
        toValue: 20,
        friction: 5,
        tension: 40,
        useNativeDriver: true,
      }).start();

      // Auto dismiss after 5 seconds
      dismissTimer.current = setTimeout(() => {
        dismissToast();
      }, 5000);
    }
  }, [activeAlert]);

  const dismissToast = () => {
    Animated.timing(slideAnim, {
      toValue: -120,
      duration: 350,
      useNativeDriver: true,
    }).start(() => {
      setActiveAlert(null);
    });
  };

  const registerToken = async () => {
    if (!user) return;
    
    try {
      let finalStatus = "undetermined";
      let pushToken = "";

      if (Platform.OS === "web") {
        if (typeof window !== "undefined" && "Notification" in window) {
          const perm = await window.Notification.requestPermission();
          finalStatus = perm;
          setPermissionStatus(perm);

          if (perm === "granted") {
            let savedToken = sessionStorage.getItem("myntra_web_push_token");
            if (!savedToken) {
              savedToken = `ExponentPushToken[web-mock-${user._id}-${Math.random().toString(36).substring(7)}]`;
              sessionStorage.setItem("myntra_web_push_token", savedToken);
            }
            pushToken = savedToken;
          }
        }
      } else {
        const permissionInfo = (await Notifications.getPermissionsAsync()) as any;
        const existingStatus = permissionInfo.status;
        let status = existingStatus;
        if (existingStatus !== "granted") {
          const askPermissionInfo = (await Notifications.requestPermissionsAsync()) as any;
          status = askPermissionInfo.status;
        }
        finalStatus = status;
        setPermissionStatus(status);

        if (status === "granted") {
          try {
            const projectId =
              Constants.expoConfig?.extra?.eas?.projectId ||
              Constants.easConfig?.projectId;
            
            pushToken = (
              await Notifications.getExpoPushTokenAsync({
                projectId,
              })
            ).data;
          } catch (tokenErr) {
            console.log("Could not get EAS token, using fallback native token:", tokenErr);
            pushToken = `ExponentPushToken[native-mock-${user._id}-${Platform.OS}]`;
          }
        }
      }

      if (pushToken) {
        setToken(pushToken);
        await axios.post(`${API_URL}/notification/register`, {
          userId: user._id,
          token: pushToken,
          platform: Platform.OS,
        });
        console.log("Registered token successfully on backend:", pushToken);
      }
    } catch (err) {
      console.error("Error during token registration:", err);
    }
  };

  // Poll for notifications on Web to simulate push notifications in real time
  useEffect(() => {
    if (Platform.OS !== "web" || !user) return;

    let isFirstLoad = true;

    const fetchLatest = async () => {
      try {
        const response = await axios.get(`${API_URL}/notification/history/${user._id}`);
        const history = response.data;
        
        for (const notif of history) {
          if (notif.status === "completed") {
            if (!shownIds.current.has(notif._id)) {
              shownIds.current.add(notif._id);
              
              // Only trigger visual banners for new notifications arriving after load
              if (!isFirstLoad) {
                setNotifications(prev => [notif, ...prev]);

                // Set activeAlert to show in-app Toast banner
                setActiveAlert({ 
                  title: notif.title, 
                  body: notif.body, 
                  screen: notif.data?.screen || notif.data?.screenRoute 
                });

                if (typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "granted") {
                  const notificationInstance = new window.Notification(notif.title, {
                    body: notif.body,
                    data: notif.data,
                  });

                  notificationInstance.onclick = () => {
                    const targetScreen = notif.data?.screen || notif.data?.screenRoute;
                    if (targetScreen) {
                      router.push(targetScreen as any);
                    }
                  };
                }
              }
            }
          }
        }

        if (isFirstLoad) {
          // Pre-populate notifications array on first load without triggering visual alerts
          setNotifications(history.filter((n: any) => n.status === "completed"));
          isFirstLoad = false;
        }
      } catch (err) {
        console.error("Error polling web notifications:", err);
      }
    };

    fetchLatest();
    const interval = setInterval(fetchLatest, 4000);

    return () => clearInterval(interval);
  }, [user]);

  // Set up listeners for native notifications
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS === "web") return;

    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      const content = notification.request.content;
      setNotifications(prev => [content, ...prev]);
      setActiveAlert({ 
        title: content.title || "", 
        body: content.body || "", 
        screen: (content.data?.screen || content.data?.screenRoute) as string | undefined
      });
    });

    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      console.log("User tapped on notification:", response);
      const data = response.notification.request.content.data;
      const targetScreen = (data?.screen || data?.screenRoute) as string | undefined;
      if (targetScreen) {
        router.push(targetScreen as any);
      }
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  useEffect(() => {
    if (user) {
      registerToken();
    } else {
      setToken(null);
      setPermissionStatus(null);
    }
  }, [user]);

  const triggerTestNotification = async (title: string, body: string, delayMs = 0) => {
    if (!user) return;
    try {
      // Ensure the device token is registered on the backend
      await registerToken();
      
      await axios.post(`${API_URL}/notification/test-trigger`, {
        userId: user._id,
        title,
        body,
        delayMs,
      });
    } catch (err) {
      console.error("Failed to trigger test notification:", err);
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        token,
        permissionStatus,
        notifications,
        registerToken,
        triggerTestNotification,
      }}
    >
      {children}

      {/* Floating In-App Toast Banner */}
      {activeAlert && (
        <Animated.View style={[styles.toastContainer, { transform: [{ translateY: slideAnim }] }]}>
          <TouchableOpacity
            style={styles.toastCard}
            activeOpacity={0.95}
            onPress={() => {
              if (activeAlert.screen) {
                router.push(activeAlert.screen as any);
              }
              dismissToast();
            }}
          >
            <Bell size={24} color={colors.primary} />
            <View style={styles.toastContent}>
              <Text style={styles.toastTitle}>{activeAlert.title}</Text>
              <Text style={styles.toastBody}>{activeAlert.body}</Text>
            </View>
            <TouchableOpacity 
              style={styles.closeBtn} 
              onPress={(e) => {
                e.stopPropagation();
                dismissToast();
              }}
            >
              <X size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </TouchableOpacity>
        </Animated.View>
      )}
    </NotificationContext.Provider>
  );
};

const getToastStyles = (colors: any) =>
  StyleSheet.create({
    toastContainer: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      alignItems: "center",
      zIndex: 99999,
    },
    toastCard: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      width: "90%",
      maxWidth: 480,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 10,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    toastContent: {
      flex: 1,
    },
    toastTitle: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 3,
    },
    toastBody: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 18,
    },
    closeBtn: {
      padding: 4,
    },
  });

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return context;
};
