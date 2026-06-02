export type ThemeColors = {
  primary: string;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  success: string;
  loader: string;
  cardShadow: string;
  inputBg: string;
};

export type ThemeType = 'light' | 'dark' | 'ocean';

export const Themes: Record<ThemeType, ThemeColors> = {
  light: {
    primary: '#ff3f6c',
    background: '#ffffff',
    surface: '#ffffff',
    text: '#3e3e3e',
    textMuted: '#666666',
    border: '#f0f0f0',
    accent: '#fff4f4',
    success: '#00b852',
    loader: '#ff3f6c',
    cardShadow: 'rgba(0,0,0,0.08)',
    inputBg: '#f5f5f5',
  },
  dark: {
    primary: '#ff3f6c',
    background: '#121212',
    surface: '#1e1e1e',
    text: '#e0e0e0',
    textMuted: '#a0a0a0',
    border: '#2c2c2c',
    accent: '#2d1a1e',
    success: '#00c853',
    loader: '#ff3f6c',
    cardShadow: 'rgba(0,0,0,0.3)',
    inputBg: '#2c2c2c',
  },
  ocean: {
    primary: '#00acc1',
    background: '#0d253f',
    surface: '#16385a',
    text: '#e6effa',
    textMuted: '#8ba2bb',
    border: '#1a4975',
    accent: '#0d3257',
    success: '#00e676',
    loader: '#00acc1',
    cardShadow: 'rgba(0,0,0,0.25)',
    inputBg: '#1a4975',
  },
};
