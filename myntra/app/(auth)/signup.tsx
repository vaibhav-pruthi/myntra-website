import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Eye, EyeOff } from "lucide-react-native";
import React from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export default function Signup() {
  const { Signup: SignupAuth } = useAuth();
  const router = useRouter();
  const [isloading, setisloading] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const { colors, activeTheme } = useTheme();
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;

  const styles = getStyles(colors, activeTheme, isLargeScreen);

  const validateForm = () => {
    let isValid = true;
    const newErrors = {
      fullName: "",
      email: "",
      password: "",
    };

    if (!formData.fullName.trim()) {
      newErrors.fullName = "Full name is required";
      isValid = false;
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
      isValid = false;
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = "Please enter a valid email";
      isValid = false;
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
      isValid = false;
    } else if (formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSignup = async () => {
    if (validateForm()) {
      try {
        setisloading(true);
        await SignupAuth(formData.fullName, formData.email, formData.password);
        alert("Account created successfully! Please login with your email and password.");
        router.replace("/login");
      } catch (error: any) {
        console.error(error);
        alert(error.response?.data?.message || error.message || "Signup failed");
      } finally {
        setisloading(false);
      }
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
          uri: "https://images.pexels.com/photos/5632402/pexels-photo-5632402.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2",
        }}
        style={styles.backgroundImage}
      />

      <View style={styles.formContainer}>
        <Text style={styles.title}>Create Account</Text>
        <Text style={styles.subtitle}>
          Join Myntra and discover amazing fashion
        </Text>

        <View style={styles.inputGroup}>
          <TextInput
            style={[styles.input, errors.fullName && styles.inputError]}
            placeholder="Full Name"
            placeholderTextColor={colors.textMuted}
            value={formData.fullName}
            onChangeText={(text) =>
              setFormData({ ...formData, fullName: text })
            }
          />
          {errors.fullName ? (
            <Text style={styles.errorText}>{errors.fullName}</Text>
          ) : null}
        </View>

        <View style={styles.inputGroup}>
          <TextInput
            style={[styles.input, errors.email && styles.inputError]}
            placeholder="Email"
            placeholderTextColor={colors.textMuted}
            value={formData.email}
            onChangeText={(text) => setFormData({ ...formData, email: text })}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          {errors.email ? (
            <Text style={styles.errorText}>{errors.email}</Text>
          ) : null}
        </View>

        <View style={styles.inputGroup}>
          <View
            style={[
              styles.passwordContainer,
              errors.password && styles.inputError,
            ]}
          >
            <TextInput
              style={styles.passwordInput}
              placeholder="Password"
              placeholderTextColor={colors.textMuted}
              value={formData.password}
              onChangeText={(text) =>
                setFormData({ ...formData, password: text })
              }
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
          {errors.password ? (
            <Text style={styles.errorText}>{errors.password}</Text>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.button}
          onPress={handleSignup}
          disabled={isloading}
        >
          {isloading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>SIGN UP</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.loginLink}
          onPress={() => router.push("/login")}
        >
          <Text style={styles.loginText}>Already have an account? Login</Text>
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
      height: isLargeScreen ? "100%" : 300,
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
      padding: isLargeScreen ? 40 : 20,
      backgroundColor:
        activeTheme === "light"
          ? "rgba(255, 255, 255, 0.9)"
          : activeTheme === "dark"
          ? "rgba(18, 18, 18, 0.9)"
          : "rgba(10, 25, 41, 0.9)",
      marginTop: isLargeScreen ? 0 : 250,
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
    inputGroup: {
      marginBottom: 15,
    },
    input: {
      backgroundColor: colors.inputBg,
      padding: 15,
      borderRadius: 10,
      fontSize: 16,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
    },
    inputError: {
      borderWidth: 1,
      borderColor: colors.primary,
    },
    errorText: {
      color: colors.primary,
      fontSize: 12,
      marginTop: 5,
      marginLeft: 5,
      fontWeight: "500",
    },
    passwordContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBg,
      borderRadius: 10,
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
      marginTop: 20,
    },
    buttonText: {
      color: "#fff",
      fontSize: 16,
      fontWeight: "bold",
    },
    loginLink: {
      marginTop: 20,
      alignItems: "center",
    },
    loginText: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: "600",
    },
  });
