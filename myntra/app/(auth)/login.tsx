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
import { Eye, EyeOff } from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [isloading, setisloading] = useState(false);
  const { colors, activeTheme } = useTheme();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;

  const styles = getStyles(colors, activeTheme, isLargeScreen);

  const handleLogin = async () => {
    try {
      setisloading(true);
      await login(email, password);
      router.replace("/(tabs)");
    } catch (error: any) {
      console.error(error);
      alert(error.response?.data?.message || error.message || "Login failed");
    } finally {
      setisloading(false);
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
        <Text style={styles.title}>Welcome to Myntra</Text>
        <Text style={styles.subtitle}>Login to continue shopping</Text>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <View style={styles.passwordContainer}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Password"
            placeholderTextColor={colors.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
          />
          <TouchableOpacity
            style={styles.eyeIcon}
            onPress={() => setShowPassword(!showPassword)}
          >
            {showPassword ? (
              <EyeOff size={20} color={colors.textMuted} />
            ) : (
              <Eye size={20} color={colors.textMuted} />
            )}
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={styles.forgotLink}
          onPress={() => router.push("/forgot-password")}
        >
          <Text style={styles.forgotText}>Forgot Password?</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.button}
          onPress={handleLogin}
          disabled={isloading}
        >
          {isloading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>LOGIN</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.signupLink}
          onPress={() => router.push("/signup")}
        >
          <Text style={styles.signupText}>Don't have an account? Sign Up</Text>
        </TouchableOpacity>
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
          ? "rgba(255, 255, 255, 0.9)"
          : activeTheme === "dark"
          ? "rgba(18, 18, 18, 0.9)"
          : "rgba(10, 25, 41, 0.9)",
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
    title: {
      fontSize: 28,
      fontWeight: "bold",
      marginBottom: 10,
      color: colors.text,
    },
    subtitle: {
      fontSize: 16,
      color: colors.textMuted,
      marginBottom: 30,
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
      marginTop: 10,
    },
    buttonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    forgotLink: {
      alignSelf: "flex-end",
      marginBottom: 15,
      marginTop: 5,
    },
    forgotText: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: "600",
    },
    signupLink: {
      marginTop: 20,
      alignItems: "center",
    },
    signupText: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: "600",
    },
  });
