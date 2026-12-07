import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { PipelineMetrics } from '@/types/telemetry';

interface PipelineStatusBarProps {
  metrics: PipelineMetrics;
}

export const PipelineStatusBar = React.memo(function PipelineStatusBar({
  metrics,
}: PipelineStatusBarProps) {
  const { colors } = useClinicalTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.bgCard, borderColor: colors.border },
      ]}>
      <View style={styles.titleRow}>
        <MaterialCommunityIcons name="transit-connection-variant" size={14} color={colors.textMuted} />
        <Text style={[styles.title, { color: colors.textMuted }]}>
          ARQUITECTURA OFFLINE (5 COMPONENTES)
        </Text>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.stat}>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>1. Broker Rx</Text>
          <Text style={[styles.statValue, { color: colors.textPrimary }]}>
            {metrics.packetsReceived} pkt
          </Text>
        </View>

        <View style={styles.stat}>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>2. Buffer Cola</Text>
          <Text style={[styles.statValue, { color: colors.info }]}>
            {metrics.pendingDbQueue} pend
          </Text>
        </View>

        <View style={styles.stat}>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>3. SQLite WAL</Text>
          <Text style={[styles.statValue, { color: colors.normal }]}>
            {metrics.packetsPersisted} ({metrics.lastDbFlushMs}ms)
          </Text>
        </View>

        <View style={styles.stat}>
          <Text style={[styles.statLabel, { color: colors.textMuted }]}>5. Alertas Eval</Text>
          <Text style={[styles.statValue, { color: colors.temperature }]}>
            {metrics.lastEvaluateMs.toFixed(2)}ms
          </Text>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  title: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  stat: {
    gap: 1,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '700',
  },
  statValue: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
});
