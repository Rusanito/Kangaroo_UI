import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { Tabs } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TelemetryProvider, useTelemetryContext } from '@/contexts/TelemetryContext';
import { useClinicalTheme } from '@/contexts/ThemeContext';

void SplashScreen.preventAutoHideAsync();

function ClinicalTabsShell() {
  useKeepAwake();
  const { colors } = useClinicalTheme();
  const { isReady, activeAlerts } = useTelemetryContext();

  useEffect(() => {
    if (isReady) {
      void SplashScreen.hideAsync();
    }
  }, [isReady]);

  const badgeCount = activeAlerts.length;

  return (
    <>
      <StatusBar style={colors.isDark ? 'light' : 'dark'} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: colors.tabBarBg,
            borderTopColor: colors.tabBarBorder,
            borderTopWidth: 1,
            height: 64,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarActiveTintColor: colors.ecg,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Monitor',
            tabBarIcon: ({ focused, size }) => (
              <MaterialCommunityIcons
                name="pulse"
                size={size}
                color={focused ? colors.ecg : colors.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'Historial',
            tabBarIcon: ({ focused, size }) => (
              <MaterialCommunityIcons
                name="chart-line"
                size={size}
                color={focused ? colors.ecg : colors.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="alerts"
          options={{
            title: 'Alertas',
            tabBarBadge: badgeCount > 0 ? (badgeCount > 99 ? '99+' : badgeCount) : undefined,
            tabBarBadgeStyle: {
              backgroundColor: colors.critical,
              color: '#FFFFFF',
              fontSize: 10,
              fontWeight: '800',
            },
            tabBarIcon: ({ focused, size }) => (
              <MaterialCommunityIcons
                name="bell-alert-outline"
                size={size}
                color={focused ? colors.ecg : colors.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Ajustes',
            tabBarIcon: ({ focused, size }) => (
              <MaterialCommunityIcons
                name="tune-variant"
                size={size}
                color={focused ? colors.ecg : colors.textMuted}
              />
            ),
          }}
        />
      </Tabs>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <TelemetryProvider>
        <ClinicalTabsShell />
      </TelemetryProvider>
    </SafeAreaProvider>
  );
}
