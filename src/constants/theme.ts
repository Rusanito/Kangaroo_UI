import { Platform } from 'react-native';

export interface ClinicalThemePalette {
  isDark: boolean;
  bgCanvas: string;
  bgSurface: string;
  bgCard: string;
  bgCardElevated: string;
  bgOscilloscope: string;
  gridMinor: string;
  gridMajor: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  /** Vital Modality Accents */
  ecg: string;
  ecgGlow: string;
  spo2: string;
  spo2Muted: string;
  pulse: string;
  pulseMuted: string;
  temperature: string;
  temperatureMuted: string;
  /** Semantic Clinical States */
  normal: string;
  normalBg: string;
  warning: string;
  warningBg: string;
  critical: string;
  criticalBg: string;
  info: string;
  infoBg: string;
  /** Navigation / Chrome */
  tabBarBg: string;
  tabBarBorder: string;
  badgeTextOnAccent: string;
}

export const ClinicalThemes: Record<'dark' | 'light', ClinicalThemePalette> = {
  dark: {
    isDark: true,
    bgCanvas: '#060A11',
    bgSurface: '#0B111C',
    bgCard: '#101826',
    bgCardElevated: '#172235',
    bgOscilloscope: '#04080E',
    gridMinor: 'rgba(16, 232, 138, 0.07)',
    gridMajor: 'rgba(16, 232, 138, 0.16)',
    border: '#1D293E',
    borderStrong: '#2E405E',
    textPrimary: '#F3F7FC',
    textSecondary: '#A8B7CC',
    textMuted: '#697B96',
    ecg: '#10E88A',
    ecgGlow: 'rgba(16, 232, 138, 0.25)',
    spo2: '#00D4FF',
    spo2Muted: 'rgba(0, 212, 255, 0.14)',
    pulse: '#FF5C77',
    pulseMuted: 'rgba(255, 92, 119, 0.14)',
    temperature: '#FBBF24',
    temperatureMuted: 'rgba(251, 191, 36, 0.14)',
    normal: '#10E88A',
    normalBg: 'rgba(16, 232, 138, 0.12)',
    warning: '#FFB020',
    warningBg: 'rgba(255, 176, 32, 0.16)',
    critical: '#FF3355',
    criticalBg: 'rgba(255, 51, 85, 0.20)',
    info: '#38BDF8',
    infoBg: 'rgba(56, 189, 248, 0.14)',
    tabBarBg: '#090E18',
    tabBarBorder: '#1A2538',
    badgeTextOnAccent: '#04070D',
  },
  light: {
    isDark: false,
    bgCanvas: '#EEF3F9',
    bgSurface: '#F8FAFD',
    bgCard: '#FFFFFF',
    bgCardElevated: '#E5ECF5',
    bgOscilloscope: '#F4FBF7',
    gridMinor: 'rgba(0, 143, 83, 0.08)',
    gridMajor: 'rgba(0, 143, 83, 0.19)',
    border: '#D0DCEB',
    borderStrong: '#B2C3D9',
    textPrimary: '#0B1526',
    textSecondary: '#3E506B',
    textMuted: '#6E809B',
    ecg: '#008A4E',
    ecgGlow: 'rgba(0, 138, 78, 0.20)',
    spo2: '#0077B6',
    spo2Muted: 'rgba(0, 119, 182, 0.12)',
    pulse: '#D9264B',
    pulseMuted: 'rgba(217, 38, 75, 0.11)',
    temperature: '#C27803',
    temperatureMuted: 'rgba(194, 120, 3, 0.12)',
    normal: '#008A4E',
    normalBg: 'rgba(0, 138, 78, 0.11)',
    warning: '#C97A00',
    warningBg: 'rgba(201, 122, 0, 0.13)',
    critical: '#D61F3C',
    criticalBg: 'rgba(214, 31, 60, 0.13)',
    info: '#0284C7',
    infoBg: 'rgba(2, 132, 199, 0.11)',
    tabBarBg: '#FFFFFF',
    tabBarBorder: '#D0DCEB',
    badgeTextOnAccent: '#FFFFFF',
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'System',
    mono: 'Menlo',
  },
  android: {
    sans: 'sans-serif',
    mono: 'monospace',
  },
  default: {
    sans: 'System',
    mono: 'monospace',
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;
