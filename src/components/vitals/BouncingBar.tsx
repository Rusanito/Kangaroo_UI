import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Fonts } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';

interface BouncingBarProps {
  /** Normalized signal intensity [0..1] */
  intensity: number;
  /** Heart rate in BPM controlling bounce cadence */
  bpm: number;
  /** Whether sensor has active probe/finger contact */
  active: boolean;
  /** Accent color for the bouncing bar */
  accentColor: string;
  /** Optional secondary color for peak highlight */
  peakColor?: string;
  /** Label shown beneath bar */
  label: string;
  height?: number;
  width?: number;
}

const SEGMENT_COUNT = 8;

/**
 * 60 FPS UI-thread bouncing bar (plethysmographic / systolic pulse meter).
 * Driven by Reanimated shared values so zero JS thread layout occurs between packets.
 */
export const BouncingBar = React.memo(function BouncingBar({
  intensity,
  bpm,
  active,
  accentColor,
  peakColor,
  label,
  height = 88,
  width = 22,
}: BouncingBarProps) {
  const { colors } = useClinicalTheme();
  const level = useSharedValue(0.12);
  const peak = useSharedValue(0.15);

  useEffect(() => {
    if (!active) {
      level.value = withTiming(0.06, { duration: 250 });
      peak.value = withTiming(0.08, { duration: 350 });
      return;
    }

    const clampedIntensity = Math.min(1, Math.max(0.18, intensity));
    const safeBpm = Math.min(210, Math.max(35, bpm || 72));
    const beatMs = Math.round(60000 / safeBpm);
    const riseMs = Math.min(160, Math.max(70, Math.round(beatMs * 0.18)));
    const fallMs = Math.max(180, beatMs - riseMs - 40);

    const triggerPulse = () => {
      const targetPeak = Math.min(1, clampedIntensity * 1.05);
      const diastolicDip = Math.max(0.16, clampedIntensity * 0.28);

      level.value = withSequence(
        withTiming(targetPeak, { duration: riseMs, easing: Easing.out(Easing.cubic) }),
        withTiming(diastolicDip + 0.14, { duration: Math.round(fallMs * 0.35), easing: Easing.inOut(Easing.quad) }),
        withTiming(diastolicDip, { duration: Math.round(fallMs * 0.65), easing: Easing.out(Easing.quad) })
      );

      peak.value = withSequence(
        withTiming(targetPeak, { duration: riseMs, easing: Easing.out(Easing.cubic) }),
        withTiming(Math.max(diastolicDip + 0.08, targetPeak * 0.72), { duration: fallMs })
      );
    };

    triggerPulse();
    const intervalId = setInterval(triggerPulse, beatMs);
    return () => clearInterval(intervalId);
  }, [active, bpm, intensity, level, peak]);

  const fillStyle = useAnimatedStyle(() => ({
    height: `${Math.round(level.value * 100)}%`,
  }));

  const peakIndicatorStyle = useAnimatedStyle(() => ({
    bottom: `${Math.min(96, Math.max(2, Math.round(peak.value * 100)))}%`,
  }));

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.track,
          {
            height,
            width,
            backgroundColor: colors.bgCardElevated,
            borderColor: colors.borderStrong,
          },
        ]}>
        {/* Animated Bar Fill on UI Thread */}
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: active ? accentColor : colors.textMuted },
            fillStyle,
          ]}
        />

        {/* Peak Hold Marker */}
        <Animated.View
          style={[
            styles.peakLine,
            { backgroundColor: peakColor ?? colors.textPrimary },
            peakIndicatorStyle,
          ]}
        />

        {/* Crisp Clinical Meter Segment Dividers */}
        <View pointerEvents="none" style={styles.segmentOverlay}>
          {Array.from({ length: SEGMENT_COUNT - 1 }).map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.divider,
                {
                  top: `${((idx + 1) * 100) / SEGMENT_COUNT}%`,
                  backgroundColor: colors.bgCard,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <Text style={[styles.label, { color: colors.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: 4,
  },
  track: {
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  fill: {
    width: '100%',
    borderRadius: 4,
  },
  peakLine: {
    position: 'absolute',
    left: 1,
    right: 1,
    height: 2.5,
    borderRadius: 2,
    opacity: 0.9,
  },
  segmentOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  divider: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    opacity: 0.85,
  },
  label: {
    fontSize: 9,
    fontFamily: Fonts?.mono,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
