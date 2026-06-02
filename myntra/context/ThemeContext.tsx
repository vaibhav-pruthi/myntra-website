import React, { createContext, useContext, useEffect, useState } from "react";
import { Appearance, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Themes, ThemeColors, ThemeType } from "@/constants/Theme";

export type ThemeMode = ThemeType | "system";

type ThemeContextType = {
  themeMode: ThemeMode;
  activeTheme: ThemeType;
  colors: ThemeColors;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const isWeb = Platform.OS === "web";
const THEME_KEY = "myntra_theme_mode";

export const CustomThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [activeTheme, setActiveTheme] = useState<ThemeType>("light");

  // 1. Load persisted theme on startup
  useEffect(() => {
    const loadTheme = async () => {
      try {
        let savedMode: string | null = null;
        if (isWeb) {
          savedMode = localStorage.getItem(THEME_KEY);
        } else {
          savedMode = await SecureStore.getItemAsync(THEME_KEY);
        }

        if (savedMode) {
          setThemeModeState(savedMode as ThemeMode);
        } else {
          setThemeModeState("system");
        }
      } catch (err) {
        console.error("Failed to load theme setting:", err);
      }
    };
    loadTheme();
  }, []);

  // 2. React to themeMode changes and system updates
  useEffect(() => {
    if (themeMode === "system") {
      const getSystemScheme = () => {
        const systemScheme = Appearance.getColorScheme();
        return systemScheme === "dark" ? "dark" : "light";
      };

      setActiveTheme(getSystemScheme());

      // Listen for runtime system theme changes
      const subscription = Appearance.addChangeListener(({ colorScheme }) => {
        setActiveTheme(colorScheme === "dark" ? "dark" : "light");
      });

      return () => subscription.remove();
    } else {
      setActiveTheme(themeMode);
    }
  }, [themeMode]);

  // 3. Setter function to persist changes
  const setThemeMode = async (mode: ThemeMode) => {
    try {
      setThemeModeState(mode);
      if (isWeb) {
        localStorage.setItem(THEME_KEY, mode);
      } else {
        await SecureStore.setItemAsync(THEME_KEY, mode);
      }
    } catch (err) {
      console.error("Failed to save theme setting:", err);
    }
  };

  const colors = Themes[activeTheme];

  return (
    <ThemeContext.Provider value={{ themeMode, activeTheme, colors, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a CustomThemeProvider");
  }
  return context;
};
