import React, { createContext, useContext } from 'react';

import { ClinicalThemes, type ClinicalThemePalette } from '@/constants/theme';
import type { ThemeMode } from '@/types/settings';

interface ThemeContextValue {
  mode: ThemeMode;
  colors: ClinicalThemePalette;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'dark',
  colors: ClinicalThemes.dark,
  toggleTheme: () => {},
  setThemeMode: () => {},
});

export function ClinicalThemeProvider({
  mode,
  onChangeMode,
  children,
}: {
  mode: ThemeMode;
  onChangeMode: (next: ThemeMode) => void;
  children: React.ReactNode;
}) {
  const colors = ClinicalThemes[mode];
  const toggleTheme = () => onChangeMode(mode === 'dark' ? 'light' : 'dark');

  return (
    <ThemeContext.Provider
      value={{
        mode,
        colors,
        toggleTheme,
        setThemeMode: onChangeMode,
      }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useClinicalTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
