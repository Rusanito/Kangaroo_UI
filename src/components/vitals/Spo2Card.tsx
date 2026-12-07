import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { AlertSeverity } from '@/types/alerts';
import { BouncingBar } from './BouncingBar';

interface Spo2CardProps {
  spo2: number;
  spo2Postductal: number;
  plethIntensity: number;
  perfusionIndex: number;
  heartRateBpm: number;
  fingerDetected: boolean;
  alertSeverity?: AlertSeverity;
}

export const Spo2Card = React.memo(function Spo2Card({
  spo2,
  spo2Postductal,
  plethIntensity,
  perfusionIndex,
  heartRateBpm,
  fingerDetected,
  alertSeverity,
}: Spo2CardProps) {
  const { colors } = useClinicalTheme();

  const ductalDiff = Math.round(Math.abs(spo2 - spo2Postductal) * 10) / 10;
  const isDiffAlert = fingerDetected && ductalDiff > 3;

  const effectiveSeverity: AlertSeverity | undefined =
    alertSeverity === 'CRITICAL' || isDiffAlert
      ? 'CRITICAL'
      : alertSeverity === 'WARNING'
        ? 'WARNING'
        : undefined;

  const accentColor =
    effectiveSeverity === 'CRITICAL'
      ? colors.critical
      : effectiveSeverity === 'WARNING'
        ? colors.warning
        : colors.spo2;

  const borderColor =
    effectiveSeverity === 'CRITICAL'
      ? colors.critical
      : effectiveSeverity === 'WARNING'
        ? colors.warning
        : colors.border;

  const displayPre = fingerDetected ? Math.round(spo2).toString() : '--';
  const displayPost = fingerDetected ? Math.round(spo2Postductal).toString() : '--';
  const displayDiff = fingerDetected ? `${ductalDiff.toFixed(1)}%` : '--';

  const postIntensity =
    spo2 > 0
      ? Math.min(1, Math.max(0.15, plethIntensity * (spo2Postductal / spo2)))
      : plethIntensity;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bgCard,
          borderColor,
          borderWidth: effectiveSeverity ? 1.5 : 1,
        },
      ]}>
      {/* Encabezado */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <MaterialCommunityIcons name="water-percent" size={16} color={accentColor} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>SpO₂</Text>
        </View>

        <View style={styles.headerBadges}>

          <View
            style={[
              styles.contactPill,
              {
                backgroundColor: fingerDetected ? colors.spo2Muted : colors.warningBg,
              },
            ]}>
            <Text
              style={[
                styles.contactText,
                { color: fingerDetected ? colors.spo2 : colors.warning },
              ]}>
              {fingerDetected ? `PI ${perfusionIndex.toFixed(1)}%` : 'SIN CONTACTO'}
            </Text>
          </View>
        </View>
        
      </View>
      <View
        style={[
          styles.diffPill,
          {
            backgroundColor: isDiffAlert ? colors.criticalBg : colors.bgCardElevated,
            borderColor: isDiffAlert ? colors.critical : colors.border,
            width: '50%',
            height: '10%',
          },
        ]}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.3}
          style={[
            styles.diffText,
            { color: isDiffAlert ? colors.critical : colors.textSecondary },
          ]}>
          DIFERENCIA: {displayDiff}
        </Text>
      </View>

      {/* Fila 1: Texto PREDUCTAL + Barra PRE */}
      <View style={[styles.metricBand, { borderBottomColor: colors.border }]}>
        <View style={styles.metricTextCol}>
          <Text style={[styles.ductalTag, { color: colors.textMuted }]}>PREDUCTAL</Text>
          <View style={styles.valueRow}>
            <Text style={[styles.bigValue, { color: accentColor }]}>{displayPre}</Text>
            <Text style={[styles.unit, { color: colors.textSecondary }]}>%</Text>
          </View>
          <Text style={[styles.subMeta, { color: colors.textSecondary }]}>
            {fingerDetected ? `PLETH ${(plethIntensity * 100).toFixed(0)}%` : 'Esperando señal'}
          </Text>
        </View>

        <BouncingBar
          intensity={plethIntensity}
          bpm={heartRateBpm}
          active={fingerDetected}
          accentColor={accentColor}
          peakColor={colors.textPrimary}
          label="PRE"
          height={64}
          width={24}
        />
      </View>

      {/* Fila 2: Texto POSTDUCTAL + Barra POST */}
      <View style={[styles.metricBand, styles.metricBandLast]}>
        <View style={styles.metricTextCol}>
          <Text style={[styles.ductalTag, { color: colors.textMuted }]}>POSTDUCTAL</Text>
          <View style={styles.valueRow}>
            <Text style={[styles.bigValue, { color: isDiffAlert ? colors.critical : colors.spo2 }]}>
              {displayPost}
            </Text>
            <Text style={[styles.unit, { color: colors.textSecondary }]}>%</Text>
          </View>
          <Text style={[styles.subMeta, { color: colors.textSecondary }]}>
            {fingerDetected ? `PLETH ${(postIntensity * 100).toFixed(0)}%` : 'Esperando señal'}
          </Text>
        </View>

        <BouncingBar
          intensity={postIntensity}
          bpm={heartRateBpm}
          active={fingerDetected}
          accentColor={isDiffAlert ? colors.critical : colors.spo2}
          peakColor={colors.textPrimary}
          label="POST"
          height={64}
          width={24}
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
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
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
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  diffPill: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
  diffText: {
    fontSize: 28,
    fontWeight: '800',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false, // Evita margen vertical extra en Android
    textAlign: 'center',
  },
  contactPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  contactText: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: Fonts?.mono,
  },
  metricBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    gap: 12,
  },
  metricBandLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  metricTextCol: {
    flex: 1,
    gap: 2,
  },
  ductalTag: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  bigValue: {
    fontSize: 32,
    fontWeight: '900',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
    lineHeight: 35,
    letterSpacing: -0.5,
  },
  unit: {
    fontSize: 14,
    fontWeight: '800',
  },
  subMeta: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
});