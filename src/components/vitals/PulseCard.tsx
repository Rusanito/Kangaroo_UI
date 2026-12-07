import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { AlertSeverity } from '@/types/alerts';
import { BouncingBar } from './BouncingBar';

interface PulseCardProps {
  heartRateBpm: number;
  plethIntensity: number;
  fingerDetected: boolean;
  alertSeverity?: AlertSeverity;
}

export const PulseCard = React.memo(function PulseCard({
  heartRateBpm,
  plethIntensity,
  fingerDetected,
  alertSeverity,
}: PulseCardProps) {
  const { colors } = useClinicalTheme();
  const heartScale = useSharedValue(1);

  const accentColor =
    alertSeverity === 'CRITICAL'
      ? colors.critical
      : alertSeverity === 'WARNING'
        ? colors.warning
        : colors.pulse;

  const borderColor =
    alertSeverity === 'CRITICAL'
      ? colors.critical
      : alertSeverity === 'WARNING'
        ? colors.warning
        : colors.border;

  useEffect(() => {
    if (!fingerDetected) {
      heartScale.value = withTiming(1, { duration: 200 });
      return;
    }

    const safeBpm = Math.min(210, Math.max(35, heartRateBpm || 72));
    const beatMs = Math.round(60000 / safeBpm);

    const pulseHeart = () => {
      heartScale.value = withSequence(
        withTiming(1.26, { duration: 95, easing: Easing.out(Easing.cubic) }),
        withTiming(1.0, { duration: 130, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.14, { duration: 85, easing: Easing.out(Easing.cubic) }),
        withTiming(1.0, { duration: 190, easing: Easing.out(Easing.quad) })
      );
    };

    pulseHeart();
    const id = setInterval(pulseHeart, beatMs);
    return () => clearInterval(id);
  }, [fingerDetected, heartRateBpm, heartScale]);

  const heartAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.value }],
  }));

  const displayHr = fingerDetected ? Math.round(heartRateBpm).toString() : '--';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bgCard,
          borderColor,
          borderWidth: alertSeverity ? 1.5 : 1,
        },
      ]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Animated.View style={heartAnimatedStyle}>
            <MaterialCommunityIcons name="heart-pulse" size={16} color={accentColor} />
          </Animated.View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>PULSO</Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.valueColumn}>
          <View style={styles.valueRow}>
            <Text style={[styles.bigValue, { color: accentColor }]}>{displayHr}</Text>
            <Text style={[styles.unit, { color: colors.textSecondary }]}>BPM</Text>
          </View>

          <View
            style={[
              styles.contactPill,
              {
                backgroundColor:
                  alertSeverity === 'CRITICAL'
                    ? colors.criticalBg
                    : alertSeverity === 'WARNING'
                      ? colors.warningBg
                      : colors.pulseMuted,
              },
            ]}>
            <Text style={[styles.contactText, { color: accentColor }]}>
              {alertSeverity === 'CRITICAL'
                ? 'RANGO CRÍTICO'
                : alertSeverity === 'WARNING'
                  ? 'FUERA DE RANGO'
                  : 'RITMO ACTIVO'}
            </Text>
          </View>
        </View>

        <BouncingBar
          intensity={Math.min(1, Math.max(0.3, plethIntensity * 0.95))}
          bpm={heartRateBpm}
          active={fingerDetected}
          accentColor={accentColor}
          peakColor={colors.textPrimary}
          label="PULSO"
          height={94}
          width={22}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    padding: Spacing.md,
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  chip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  chipText: {
    fontSize: 9,
    fontFamily: Fonts?.mono,
    fontWeight: '700',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  valueColumn: {
    flex: 1,
    gap: 4,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  bigValue: {
    fontSize: 40,
    fontWeight: '900',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
    lineHeight: 44,
    letterSpacing: -1,
  },
  unit: {
    fontSize: 13,
    fontWeight: '800',
  },
  metaStack: {
    gap: 1,
  },
  metaLine: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
  contactPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  contactText: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: Fonts?.mono,
  },
});
