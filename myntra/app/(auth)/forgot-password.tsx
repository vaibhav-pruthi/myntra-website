import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import React from "react";
import { Eye, EyeOff, ChevronLeft } from "lucide-react-native";
import { useTheme } from "@/context/ThemeContext";
import axios from "axios";
import { API_URL } from "@/utils/api";

export default function ForgotPassword() {
  const router = useRouter();
  const { colors, activeTheme } = useTheme();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;

  const [step, setStep] = useState(1); // 1: Email Input, 2: New Password Input
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const styles = getStyles(colors, activeTheme, isLargeScreen);

  const handleVerifyEmail = async () => {
    if (!email.trim()) {
      setErrorMessage("Please enter your email address.");
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage("");
      // Perform lookup to see if the user exists
      const response = await axios.post(`${API_URL}/user/login`, {
        email: email,
        password: "check_if_email_exists_marker_dummy", // any password, we just check if it returns 404 user not found or invalid password
      });
      // If it doesn't throw a 404, the email exists
      setStep(2);
    } catch (error: any) {
      if (error.response?.status === 404 && error.response?.data?.message === "User not found") {
        setErrorMessage("No account exists with this email address.");
      } else {
        // If it throws an "Invalid password" or other errors, it means the user DOES exist!
        setStep(2);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!newPassword) {
      setErrorMessage("Password is required.");
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage("");
      await axios.post(`${API_URL}/user/reset-password`, {
        email: email,
        newPassword: newPassword,
      });

      alert("🎉 Password updated successfully! Please login with your new password.");
      router.replace("/login");
    } catch (error: any) {
      console.log(error);
      setErrorMessage(error.response?.data?.message || "Failed to update password. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <Image
        source={{
          uri: "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=2070&auto=format&fit=crop",
        }}
        style={styles.backgroundImage}
      />
      
      <View style={styles.formContainer}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ChevronLeft size={24} color={colors.text} />
          <Text style={styles.backBtnText}>Back to Login</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Reset Password</Text>
        
        {step === 1 ? (
          <View>
            <Text style={styles.subtitle}>Enter your email to search for your account.</Text>
            <TextInput
              style={styles.input}
              placeholder="Email Address"
              placeholderTextColor={colors.textMuted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

            <TouchableOpacity style={styles.button} onPress={handleVerifyEmail} disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>CONTINUE</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <Text style={styles.subtitle}>Enter a new password for {email}</Text>
            
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="New Password (min 8 chars)"
                placeholderTextColor={colors.textMuted}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry={!showNewPassword}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowNewPassword(!showNewPassword)}
              >
                {showNewPassword ? (
                  <EyeOff size={20} color={colors.textMuted} />
                ) : (
                  <Eye size={20} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Confirm New Password"
                placeholderTextColor={colors.textMuted}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? (
                  <EyeOff size={20} color={colors.textMuted} />
                ) : (
                  <Eye size={20} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            </View>

            {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

            <TouchableOpacity style={styles.button} onPress={handleResetPassword} disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>RESET PASSWORD</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const getStyles = (colors: any, activeTheme: string, isLargeScreen: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: isLargeScreen ? "center" : "flex-start",
      alignItems: isLargeScreen ? "center" : "stretch",
      paddingVertical: isLargeScreen ? 40 : 0,
    },
    backgroundImage: {
      width: "100%",
      height: isLargeScreen ? "100%" : "50%",
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: isLargeScreen ? 0 : undefined,
    },
    formContainer: {
      width: isLargeScreen ? "90%" : "100%",
      maxWidth: isLargeScreen ? 450 : undefined,
      alignSelf: isLargeScreen ? "center" : "stretch",
      justifyContent: "center",
      padding: isLargeScreen ? 40 : 20,
      backgroundColor:
        activeTheme === "light"
          ? "rgba(255, 255, 255, 0.95)"
          : activeTheme === "dark"
          ? "rgba(18, 18, 18, 0.95)"
          : "rgba(10, 25, 41, 0.95)",
      marginTop: isLargeScreen ? 0 : "60%",
      borderRadius: isLargeScreen ? 20 : 0,
      borderTopLeftRadius: isLargeScreen ? 20 : 30,
      borderTopRightRadius: isLargeScreen ? 20 : 30,
      borderWidth: activeTheme === "light" && !isLargeScreen ? 0 : 1,
      borderColor: colors.border,
      shadowColor: isLargeScreen ? colors.cardShadow : undefined,
      shadowOffset: isLargeScreen ? { width: 0, height: 4 } : undefined,
      shadowOpacity: isLargeScreen ? 0.2 : undefined,
      shadowRadius: isLargeScreen ? 10 : undefined,
      elevation: isLargeScreen ? 5 : 0,
    },
    backBtn: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 20,
      alignSelf: "flex-start",
      gap: 5,
    },
    backBtnText: {
      fontSize: 14,
      color: colors.text,
      fontWeight: "500",
    },
    title: {
      fontSize: 28,
      fontWeight: "bold",
      marginBottom: 10,
      color: colors.text,
    },
    subtitle: {
      fontSize: 14,
      color: colors.textMuted,
      marginBottom: 25,
      lineHeight: 20,
    },
    input: {
      backgroundColor: colors.inputBg,
      padding: 15,
      borderRadius: 10,
      marginBottom: 15,
      fontSize: 16,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
    },
    passwordContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBg,
      borderRadius: 10,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: colors.border,
    },
    passwordInput: {
      flex: 1,
      padding: 15,
      fontSize: 16,
      color: colors.text,
    },
    eyeIcon: {
      padding: 15,
    },
    button: {
      backgroundColor: colors.primary,
      padding: 15,
      borderRadius: 10,
      alignItems: "center",
      marginTop: 15,
    },
    buttonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    errorText: {
      color: "#FF4444",
      fontSize: 13,
      fontWeight: "500",
      marginBottom: 15,
    },
  });
