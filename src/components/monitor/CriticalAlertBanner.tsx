import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { ActiveAlert } from '@/types/alerts';

interface CriticalAlertBannerProps {
  alerts: ActiveAlert[];
}

export const CriticalAlertBanner = React.memo(function CriticalAlertBanner({
  alerts,
}: CriticalAlertBannerProps) {
  const { colors } = useClinicalTheme();
  const pulse = useSharedValue(1);

  const hasCritical = alerts.some((a) => a.severity === 'CRITICAL');

  useEffect(() => {
    if (hasCritical) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(0.52, { duration: 420 }),
          withTiming(1.0, { duration: 420 })
        ),
        -1,
        false
      );
    } else {
      pulse.value = withTiming(1, { duration: 200 });
    }
  }, [hasCritical, pulse]);

  const animatedBorder = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  if (alerts.length === 0) return null;

  const sorted = [...alerts].sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'CRITICAL' ? -1 : 1;
  });

  const primary = sorted[0];
  const accent = hasCritical ? colors.critical : colors.warning;
  const bg = hasCritical ? colors.criticalBg : colors.warningBg;

  return (
    <Animated.View
      style={[
        styles.banner,
        {
          backgroundColor: bg,
          borderColor: accent,
        },
        hasCritical ? animatedBorder : undefined,
      ]}>
      <View style={styles.leftContent}>
        <MaterialCommunityIcons
          name={hasCritical ? 'alert-octagon' : 'alert'}
          size={22}
          color={accent}
        />
        <View style={styles.textGroup}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: accent }]} numberOfLines={1}>
              {primary.title.toUpperCase()}
            </Text>
            {alerts.length > 1 && (
              <View style={[styles.extraPill, { backgroundColor: accent }]}>
                <Text style={[styles.extraText, { color: colors.badgeTextOnAccent }]}>
                  +{alerts.length - 1}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.message, { color: colors.textPrimary }]} numberOfLines={2}>
            {primary.message}
          </Text>
        </View>
      </View>

    </Animated.View>
  );
});

const styles = StyleSheet.create({
  banner: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  leftContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textGroup: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  extraPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  extraText: {
    fontSize: 10,
    fontWeight: '900',
    fontFamily: Fonts?.mono,
  },
  message: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },
});
