import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { AlertSeverity } from '@/types/alerts';
import type { TemperatureReading } from '@/types/telemetry';

interface TemperatureCardProps {
  /** Strictly [actual, anterior_1, anterior_2] */
  readings: TemperatureReading[];
  alertSeverity?: AlertSeverity;
}

export const TemperatureCard = React.memo(function TemperatureCard({
  readings,
  alertSeverity,
}: TemperatureCardProps) {
  const { colors } = useClinicalTheme();

  const current = readings[0] ?? null;

  const accentColor =
    alertSeverity === 'CRITICAL'
      ? colors.critical
      : alertSeverity === 'WARNING'
        ? colors.warning
        : colors.temperature;

  const borderColor =
    alertSeverity === 'CRITICAL'
      ? colors.critical
      : alertSeverity === 'WARNING'
        ? colors.warning
        : colors.border;

  const statusLabel =
    alertSeverity === 'CRITICAL'
      ? 'CRÍTICA'
      : alertSeverity === 'WARNING'
        ? 'ADVERTENCIA'
        : 'ESTABLE';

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
          <MaterialCommunityIcons name="thermometer" size={16} color={accentColor} />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.title, { color: colors.textPrimary }]}>
            TEMPERATURA
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.currentBox}>
          <Text style={[styles.currentLabel, { color: colors.textMuted }]}>ACTUAL</Text>
          <View style={styles.currentValueRow}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.bigTemp, { color: accentColor }]}>
              {current ? current.valueC.toFixed(1) : '--.-'}
            </Text>
            <Text style={[styles.unitTemp, { color: colors.textSecondary }]}>°C</Text>
          </View>

          <View
            style={[
              styles.statusPill,
              {
                backgroundColor:
                  alertSeverity === 'CRITICAL'
                    ? colors.criticalBg
                    : alertSeverity === 'WARNING'
                      ? colors.warningBg
                      : colors.temperatureMuted,
              },
            ]}>
            <Text style={[styles.statusText, { color: accentColor }]}>{statusLabel}</Text>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1, // <-- Iguala el alto vertical exacto con PulseCard
    borderRadius: 16,
    padding: Spacing.md,
    justifyContent: 'space-between', // <-- Mantiene encabezado arriba y valores abajo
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
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  currentBox: {
    flex: 1,
    gap: 4,
  },
  currentLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  currentValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  bigTemp: {
    fontSize: 40,
    fontWeight: '900',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
    lineHeight: 44,
    letterSpacing: -1,
  },
  unitTemp: {
    fontSize: 15,
    fontWeight: '800',
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: Fonts?.mono,
  },
});