import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import { exportAlertsCsv } from '@/services/storage/CsvExporter';
import { TelemetryStorageService } from '@/services/storage/TelemetryStorageService';
import type { AlertLogRecord, AlertParameter, AlertSeverity } from '@/types/alerts';

function formatFullDateTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export default function AlertsAuditScreen() {
  const { colors } = useClinicalTheme();

  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');
  const [paramFilter, setParamFilter] = useState<'ALL' | AlertParameter>('ALL');
  const [records, setRecords] = useState<AlertLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await TelemetryStorageService.getAlertLogs({
        severity: severityFilter,
        parameter: paramFilter,
        limit: 250,
      });
      setRecords(list);
    } finally {
      setLoading(false);
    }
  }, [paramFilter, severityFilter]);

  useFocusEffect(
    useCallback(() => {
      void loadAlerts();
    }, [loadAlerts])
  );

  const handleExportAlerts = async () => {
    setExporting(true);
    try {
      const res = await exportAlertsCsv();
      Alert.alert(
        'Auditoría de Alertas Exportada',
        `Se exportaron ${res.rowCount} eventos clínicos a CSV.`
      );
    } catch (err) {
      Alert.alert(
        'Error al exportar alertas',
        err instanceof Error ? err.message : 'No se pudo exportar.'
      );
    } finally {
      setExporting(false);
    }
  };

  const renderItem = ({ item }: { item: AlertLogRecord }) => {
    const isCritical = item.severity === 'CRITICAL';
    const accent = isCritical ? colors.critical : colors.warning;
    const bg = isCritical ? colors.criticalBg : colors.warningBg;

    return (
      <View
        style={[
          styles.logCard,
          {
            backgroundColor: colors.bgCard,
            borderColor: accent,
            borderLeftWidth: 4,
            borderLeftColor: accent,
          },
        ]}>
        <View style={styles.logHeader}>
          <View style={styles.logBadges}>
            <View style={[styles.sevBadge, { backgroundColor: bg }]}>
              <Text style={[styles.sevText, { color: accent }]}>{item.severity}</Text>
            </View>
            <View style={[styles.paramBadge, { backgroundColor: colors.bgCardElevated }]}>
              <Text style={[styles.paramText, { color: colors.textSecondary }]}>
                {item.parameter}
              </Text>
            </View>
          </View>

          <Text style={[styles.timeText, { color: colors.textMuted }]}>
            {formatFullDateTime(item.timestamp)}
          </Text>
        </View>

        <Text style={[styles.logMessage, { color: colors.textPrimary }]}>{item.message}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.bgCanvas }]}>
      <View style={styles.topContainer}>
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>
              Registro de Alertas
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => void loadAlerts()}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.bgCard, borderColor: colors.border },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                Actualizar
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleExportAlerts()}
              disabled={exporting}
              style={[styles.exportBtn, { backgroundColor: colors.ecg }]}>
              {exporting ? (
                <ActivityIndicator size="small" color={colors.badgeTextOnAccent} />
              ) : (
                <Text style={[styles.exportText, { color: colors.badgeTextOnAccent }]}>CSV</Text>
              )}
            </Pressable>
          </View>
        </View>

        {/* Severity + Parameter filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(
            [
              { id: 'ALL', label: 'Todas' },
              { id: 'CRITICAL', label: 'Críticas' },
              { id: 'WARNING', label: 'Advertencias' },
            ] as const
          ).map((f) => {
            const active = severityFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setSeverityFilter(f.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.criticalBg : colors.bgCard,
                    borderColor: active ? colors.critical : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? colors.critical : colors.textSecondary },
                  ]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}

          {(
            [
              { id: 'ALL', label: 'Todos Sensores' },
              { id: 'SPO2', label: 'SpO₂' },
              { id: 'HEART_RATE', label: 'Pulso' },
              { id: 'TEMPERATURE', label: 'Temp' },
              { id: 'ECG', label: 'ECG' },
            ] as const
          ).map((p) => {
            const active = paramFilter === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => setParamFilter(p.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.infoBg : colors.bgCard,
                    borderColor: active ? colors.info : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? colors.info : colors.textSecondary },
                  ]}>
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={records}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        refreshing={loading}
        onRefresh={() => void loadAlerts()}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons name="shield-check-outline" size={38} color={colors.normal} />
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              Sin alertas registradas
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Los datos en los rangos de alerta configurados se mostraran aqui.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  immutableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  immutableText: {
    fontSize: 11,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  exportBtn: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  exportText: {
    fontSize: 11,
    fontWeight: '900',
  },
  filterRow: {
    gap: 8,
    paddingBottom: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  listContent: {
    padding: Spacing.md,
    gap: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  logCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 8,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  logBadges: {
    flexDirection: 'row',
    gap: 6,
  },
  sevBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sevText: {
    fontSize: 10,
    fontWeight: '900',
  },
  paramBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  paramText: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
    fontWeight: '700',
  },
  timeText: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
  logMessage: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  logFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  ruleText: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
  },
  emptyBox: {
    paddingVertical: 64,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
