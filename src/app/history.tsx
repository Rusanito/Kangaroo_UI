import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import { useMedicalTelemetry } from '@/hooks/useMedicalTelemetry';
import { exportTelemetryCsv } from '@/services/storage/CsvExporter';
import {
  TelemetryStorageService,
  type TelemetryHistoryRow,
  type TelemetryHistoryWindow,
  type TelemetrySummaryStats,
} from '@/services/storage/TelemetryStorageService';

type HistoryMetric = 'SPO2' | 'SPO2_POSTDUCTAL' | 'HEART_RATE' | 'TEMPERATURE';

const WINDOW_OPTIONS: { label: string; minutes: TelemetryHistoryWindow }[] = [
  { label: '1 hora', minutes: 60 },
  { label: 'Todo', minutes: 0 },
];

function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export default function HistoryScreen() {
  const { colors } = useClinicalTheme();
  const { settings } = useMedicalTelemetry();

  const [windowMinutes, setWindowMinutes] = useState<TelemetryHistoryWindow>(60);
  const [selectedMetric, setSelectedMetric] = useState<HistoryMetric>('SPO2');
  const [rows, setRows] = useState<TelemetryHistoryRow[]>([]);
  const [stats, setStats] = useState<TelemetrySummaryStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      await TelemetryStorageService.flushPending();
      const [series, summary] = await Promise.all([
        TelemetryStorageService.getRecentTelemetry(windowMinutes, 90),
        TelemetryStorageService.getSummaryStats(windowMinutes),
      ]);
      setRows(series);
      setStats(summary);
    } finally {
      setLoading(false);
    }
  }, [windowMinutes]);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory])
  );

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const result = await exportTelemetryCsv();
      Alert.alert(
        'Exportación CSV Lista',
        `Se exportaron ${result.rowCount} registros de telemetría clínica.`
      );
    } catch (err) {
      Alert.alert(
        'Error al exportar CSV',
        err instanceof Error ? err.message : 'No se pudo generar el archivo CSV.'
      );
    } finally {
      setExporting(false);
    }
  };

  const chartMeta = useMemo(() => {
    if (selectedMetric === 'SPO2') {
      return {
        title: 'SpO₂ Preductal',
        unit: '%',
        color: colors.spo2,
        yAxisOffset: 75,
        maxValue: 26, // 75..101
        refValue: settings.thresholds.spo2.warningLow - 75,
        refLabel: `${settings.thresholds.spo2.warningLow}%`,
        min: stats?.spo2Min,
        avg: stats?.spo2Avg,
        max: stats?.spo2Max,
        digits: 1,
      };
    }
    if (selectedMetric === 'SPO2_POSTDUCTAL') {
      const postVals = rows.map((r) => r.spo2_postductal ?? r.spo2);
      const hasPost = postVals.length > 0;
      const postMin = hasPost ? Math.min(...postVals) : null;
      const postMax = hasPost ? Math.max(...postVals) : null;
      const postAvg = hasPost ? postVals.reduce((a, b) => a + b, 0) / postVals.length : null;
      return {
        title: 'SpO₂ Postductal',
        unit: '%',
        color: colors.info,
        yAxisOffset: 75,
        maxValue: 26, // 75..101
        refValue: settings.thresholds.spo2.warningLow - 75,
        refLabel: `${settings.thresholds.spo2.warningLow}%`,
        min: postMin,
        avg: postAvg,
        max: postMax,
        digits: 1,
      };
    }
    if (selectedMetric === 'HEART_RATE') {
      return {
        title: 'Frecuencia Cardíaca (MAX30102)',
        unit: 'BPM',
        color: colors.pulse,
        yAxisOffset: 30,
        maxValue: 160, // 30..190
        refValue: settings.thresholds.heartRate.warningHigh - 30,
        refLabel: `${settings.thresholds.heartRate.warningHigh} BPM`,
        min: stats?.hrMin,
        avg: stats?.hrAvg,
        max: stats?.hrMax,
        digits: 0,
      };
    }
    return {
      title: 'Temperatura Corporal (MLX90614)',
      unit: '°C',
      color: colors.temperature,
      yAxisOffset: 33,
      maxValue: 8, // 33..41
      refValue: settings.thresholds.temperature.warningHigh - 33,
      refLabel: `${settings.thresholds.temperature.warningHigh.toFixed(1)}°C`,
      min: stats?.tempMin,
      avg: stats?.tempAvg,
      max: stats?.tempMax,
      digits: 1,
    };
  }, [colors.info, colors.pulse, colors.spo2, colors.temperature, rows, selectedMetric, settings.thresholds, stats]);

  const chartData = useMemo(() => {
    const labelEvery = Math.max(1, Math.floor(rows.length / 5));
    return rows.map((row, idx) => {
      const rawVal =
        selectedMetric === 'SPO2'
          ? row.spo2
          : selectedMetric === 'SPO2_POSTDUCTAL'
            ? (row.spo2_postductal ?? row.spo2)
            : selectedMetric === 'HEART_RATE'
              ? row.heart_rate_bpm
              : row.temperature_c;

      return {
        value: rawVal,
        rawValue: rawVal,
        timeStr: formatShortTime(row.timestamp),
        label: idx % labelEvery === 0 ? formatShortTime(row.timestamp) : '',
      };
    });
  }, [rows, selectedMetric]);

  const chartWidth = Math.max(240, Dimensions.get('window').width - 96);
  const usableChartWidth = Math.max(180, chartWidth - 16);
  const pointSpacing =
    chartData.length > 1 ? usableChartWidth / (chartData.length - 1) : usableChartWidth;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.bgCanvas }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>
              Historial
            </Text>
          </View>

          <View style={styles.headerButtons}>
            <Pressable
              onPress={() => void loadHistory()}
              style={[
                styles.iconActionBtn,
                { backgroundColor: colors.bgCard, borderColor: colors.border },
              ]}>
              {loading ? (
                <ActivityIndicator size="small" color={colors.ecg} />
              ) : (
                <MaterialCommunityIcons name="refresh" size={19} color={colors.textPrimary} />
              )}
            </Pressable>

            <Pressable
              onPress={() => void handleExportCsv()}
              disabled={exporting}
              style={[styles.exportBtn, { backgroundColor: colors.ecg }]}>
              {exporting ? (
                <ActivityIndicator size="small" color={colors.badgeTextOnAccent} />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name="file-delimited-outline"
                    size={16}
                    color={colors.badgeTextOnAccent}
                  />
                  <Text style={[styles.exportBtnText, { color: colors.badgeTextOnAccent }]}>
                    CSV
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        {/* Window selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
          {WINDOW_OPTIONS.map((w) => {
            const active = w.minutes === windowMinutes;
            return (
              <Pressable
                key={w.label}
                onPress={() => setWindowMinutes(w.minutes)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.infoBg : colors.bgCard,
                    borderColor: active ? colors.info : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.info : colors.textSecondary },
                  ]}>
                  {w.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Metric selector */}
        <View style={[styles.metricTabs, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          {(
            [
              { id: 'SPO2', label: 'SpO₂ Pre', color: colors.spo2 },
              { id: 'SPO2_POSTDUCTAL', label: 'SpO₂ Post', color: colors.info },
              { id: 'HEART_RATE', label: 'Pulso', color: colors.pulse },
              { id: 'TEMPERATURE', label: 'Temp', color: colors.temperature },
            ] as const
          ).map((item) => {
            const active = item.id === selectedMetric;
            return (
              <Pressable
                key={item.id}
                onPress={() => setSelectedMetric(item.id)}
                style={[
                  styles.metricTabBtn,
                  active && { backgroundColor: colors.bgCardElevated, borderColor: item.color, borderWidth: 1 },
                ]}>
                <Text
                  style={[
                    styles.metricTabText,
                    { color: active ? item.color : colors.textSecondary },
                  ]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Chart card (react-native-gifted-charts) */}
        <View style={[styles.chartCard, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <View style={styles.chartHeader}>
            <Text style={[styles.chartTitle, { color: colors.textPrimary }]}>{chartMeta.title}</Text>
            <Text style={[styles.chartRefLabel, { color: colors.warning }]}>
              Umbral: {chartMeta.refLabel}
            </Text>
          </View>

          {chartData.length < 2 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons name="database-clock-outline" size={30} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Recopilando muestras en SQLite... Espera 3–5 segundos y presiona Refrescar.
              </Text>
            </View>
          ) : (
            <View style={styles.chartWrap}>
              <LineChart
                data={chartData}
                width={chartWidth}
                height={164}
                adjustToWidth
                disableScroll
                curved
                hideDataPoints
                thickness={2.5}
                color={chartMeta.color}
                yAxisOffset={chartMeta.yAxisOffset}
                maxValue={chartMeta.maxValue}
                noOfSections={4}
                spacing={pointSpacing}
                initialSpacing={6}
                endSpacing={10}
                rulesColor={colors.border}
                rulesType="dashed"
                yAxisColor={colors.borderStrong}
                xAxisColor={colors.borderStrong}
                yAxisTextStyle={{
                  color: colors.textMuted,
                  fontSize: 10,
                  fontFamily: Fonts?.mono,
                }}
                xAxisLabelTextStyle={{
                  color: colors.textMuted,
                  fontSize: 9,
                  fontFamily: Fonts?.mono,
                }}
                showReferenceLine1
                referenceLine1Position={chartMeta.refValue}
                referenceLine1Config={{
                  color: colors.warning,
                  dashWidth: 5,
                  dashGap: 4,
                  thickness: 1.5,
                }}
                pointerConfig={{
                  pointerStripColor: colors.textMuted,
                  pointerStripWidth: 1,
                  pointerColor: chartMeta.color,
                  radius: 5,
                  pointerLabelWidth: 96,
                  pointerLabelHeight: 42,
                  pointerLabelComponent: (items: { rawValue: number; timeStr: string }[]) => {
                    const pt = items[0];
                    if (!pt) return null;
                    return (
                      <View
                        style={[
                          styles.tooltipBox,
                          { backgroundColor: colors.bgCardElevated, borderColor: chartMeta.color },
                        ]}>
                        <Text style={[styles.tooltipVal, { color: chartMeta.color }]}>
                          {pt.rawValue.toFixed(chartMeta.digits)} {chartMeta.unit}
                        </Text>
                        <Text style={[styles.tooltipTime, { color: colors.textMuted }]}>
                          {pt.timeStr}
                        </Text>
                      </View>
                    );
                  },
                }}
              />
            </View>
          )}
        </View>

        {/* Summary Statistics */}
        <View style={styles.statsGrid}>
          {[
            { label: 'MÍNIMO', val: chartMeta.min },
            { label: 'PROMEDIO', val: chartMeta.avg },
            { label: 'MÁXIMO', val: chartMeta.max },
          ].map((stat) => (
            <View
              key={stat.label}
              style={[styles.statCard, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>{stat.label}</Text>
              <Text style={[styles.statValue, { color: chartMeta.color }]}>
                {stat.val !== null && stat.val !== undefined
                  ? `${stat.val.toFixed(chartMeta.digits)} ${chartMeta.unit}`
                  : '--'}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  screenSub: {
    fontSize: 12,
    fontFamily: Fonts?.mono,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    height: 38,
    borderRadius: 10,
  },
  exportBtnText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricTabs: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  metricTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  metricTabText: {
    fontSize: 12,
    fontWeight: '800',
  },
  chartCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  chartRefLabel: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
    fontWeight: '700',
  },
  chartWrap: {
    paddingTop: 6,
    overflow: 'hidden',
  },
  emptyBox: {
    height: 170,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  tooltipBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  tooltipVal: {
    fontSize: 12,
    fontWeight: '900',
    fontFamily: Fonts?.mono,
  },
  tooltipTime: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 4,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
});
