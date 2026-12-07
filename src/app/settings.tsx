import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DEFAULT_WS_URL } from '@/constants/clinicalProfiles';
import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import { useMedicalTelemetry } from '@/hooks/useMedicalTelemetry';
import { AlertNotifier } from '@/services/alerts/AlertNotifier';
import {
  TelemetryStorageService,
  type StorageOverviewStats,
} from '@/services/storage/TelemetryStorageService';

function ThresholdStepper({
  label,
  value,
  unit,
  step,
  decimals,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  step: number;
  decimals: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  const { colors } = useClinicalTheme();

  const update = (delta: number) => {
    const raw = Math.min(max, Math.max(min, value + delta));
    const factor = Math.pow(10, decimals);
    onChange(Math.round(raw * factor) / factor);
  };

  return (
    <View style={styles.stepperRow}>
      <Text style={[styles.stepperLabel, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.stepperControls}>
        <Pressable
          onPress={() => update(-step)}
          style={[
            styles.stepBtn,
            { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
          ]}>
          <MaterialCommunityIcons name="minus" size={16} color={colors.textPrimary} />
        </Pressable>

        <Text style={[styles.stepVal, { color: colors.textPrimary }]}>
          {value.toFixed(decimals)} {unit}
        </Text>

        <Pressable
          onPress={() => update(step)}
          style={[
            styles.stepBtn,
            { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
          ]}>
          <MaterialCommunityIcons name="plus" size={16} color={colors.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { colors } = useClinicalTheme();
  const {
    settings,
    setMode,
    setWsUrl,
    setThemeMode,
    setHapticsEnabled,
    setAudioEnabled,
    applyClinicalProfile,
    updateThresholds,
    resetSettings,
  } = useMedicalTelemetry();

  const [wsDraft, setWsDraft] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState<StorageOverviewStats | null>(null);

  const displayedWsUrl = wsDraft ?? settings.wsUrl;

  const refreshStats = useCallback(async () => {
    const overview = await TelemetryStorageService.getStorageOverview();
    setStorageStats(overview);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshStats();
    }, [refreshStats])
  );

  const handleSaveWsUrl = () => {
    const trimmed = displayedWsUrl.trim();
    if (!trimmed.startsWith('ws://') && !trimmed.startsWith('wss://')) {
      Alert.alert(
        'URL inválida',
        'La dirección WebSocket de la ESP32 debe iniciar con ws:// o wss:// (ej. ws://192.168.4.1/ws).'
      );
      return;
    }
    setWsUrl(trimmed);
    setWsDraft(null);
    Alert.alert('Endpoint Guardado', `WebSocket configurado en ${trimmed}`);
  };

  const handleCompactDb = () => {
    Alert.alert(
      'Compactar Historial de Telemetría',
      'Se conservarán los últimos 500 registros de telemetría. El registro inmutable de alertas clínicas permanecerá intacto.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Compactar',
          onPress: () => {
            void TelemetryStorageService.pruneTelemetryHistory(500).then((removed) => {
              void refreshStats();
              Alert.alert('Base Compactada', `Se eliminaron ${removed} registros antiguos.`);
            });
          },
        },
      ]
    );
  };

  const t = settings.thresholds;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.bgCanvas }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>
          Configuración Clínica
        </Text>

        {/* 1. Conexión ESP32 SoftAP */}
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Conexión Con Sensores
          </Text>
          <Text style={[styles.sectionSub, { color: colors.textSecondary }]}>
            Conéctate al punto de acceso Wi-Fi de la ESP antes de activar
            Live WS.
          </Text>

          <View style={styles.modeRow}>
            {(
              [
                { id: 'SIMULATION', label: 'Modo Simulación (Dummy)' },
                { id: 'LIVE_WS', label: 'Live WebSocket (ESP32)' },
              ] as const
            ).map((opt) => {
              const active = settings.mode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setMode(opt.id)}
                  style={[
                    styles.modeOption,
                    {
                      backgroundColor: active ? colors.infoBg : colors.bgCardElevated,
                      borderColor: active ? colors.info : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.modeOptionText,
                      { color: active ? colors.info : colors.textSecondary },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={displayedWsUrl}
            onChangeText={setWsDraft}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={DEFAULT_WS_URL}
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: colors.bgCanvas,
                borderColor: colors.borderStrong,
                color: colors.textPrimary,
              },
            ]}
          />

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleSaveWsUrl}
              style={[styles.primaryBtn, { backgroundColor: colors.ecg }]}>
              <Text style={[styles.primaryBtnText, { color: colors.badgeTextOnAccent }]}>
                Guardar Endpoint WS
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setWsDraft(null);
                setWsUrl(DEFAULT_WS_URL);
              }}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>
                SoftAP Default
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 2. Rangos neonatales (configuración básica) */}
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Rangos neonatales
          </Text>

          {settings.clinicalProfile === 'CUSTOM' && (
            <Pressable
              onPress={() => applyClinicalProfile('KANGAROO_NEONATAL')}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                Restaurar rangos del neonato
              </Text>
            </Pressable>
          )}

          <Text style={[styles.groupHeader, { color: colors.temperature }]}>
            Temperatura (°C)
          </Text>
          <ThresholdStepper
            label="Crítico Bajo (Hipotermia)"
            value={t.temperature.criticalLow}
            unit="°C"
            step={0.1}
            decimals={1}
            min={30}
            max={t.temperature.warningLow - 0.1}
            onChange={(val) =>
              updateThresholds({ ...t, temperature: { ...t.temperature, criticalLow: val } })
            }
          />
          <ThresholdStepper
            label="Advertencia Bajo"
            value={t.temperature.warningLow}
            unit="°C"
            step={0.1}
            decimals={1}
            min={t.temperature.criticalLow + 0.1}
            max={t.temperature.warningHigh - 0.2}
            onChange={(val) =>
              updateThresholds({ ...t, temperature: { ...t.temperature, warningLow: val } })
            }
          />
          <ThresholdStepper
            label="Advertencia Alto"
            value={t.temperature.warningHigh}
            unit="°C"
            step={0.1}
            decimals={1}
            min={t.temperature.warningLow + 0.2}
            max={t.temperature.criticalHigh - 0.1}
            onChange={(val) =>
              updateThresholds({ ...t, temperature: { ...t.temperature, warningHigh: val } })
            }
          />
          <ThresholdStepper
            label="Crítico Alto (Fiebre)"
            value={t.temperature.criticalHigh}
            unit="°C"
            step={0.1}
            decimals={1}
            min={t.temperature.warningHigh + 0.1}
            max={43}
            onChange={(val) =>
              updateThresholds({ ...t, temperature: { ...t.temperature, criticalHigh: val } })
            }
          />

          <Text style={[styles.groupHeader, { color: colors.spo2 }]}>
            Saturación SpO₂ (%)
          </Text>
          <ThresholdStepper
            label="Hipoxemia Crítica (≤)"
            value={t.spo2.criticalLow}
            unit="%"
            step={1}
            decimals={0}
            min={70}
            max={t.spo2.warningLow - 1}
            onChange={(val) =>
              updateThresholds({ ...t, spo2: { ...t.spo2, criticalLow: val } })
            }
          />
          <ThresholdStepper
            label="Desaturación Preventiva (≤)"
            value={t.spo2.warningLow}
            unit="%"
            step={1}
            decimals={0}
            min={t.spo2.criticalLow + 1}
            max={99}
            onChange={(val) =>
              updateThresholds({ ...t, spo2: { ...t.spo2, warningLow: val } })
            }
          />

          <Text style={[styles.groupHeader, { color: colors.pulse }]}>
            Pulso (BPM)
          </Text>
          <ThresholdStepper
            label="Bradicardia Crítica (≤)"
            value={t.heartRate.criticalLow}
            unit="BPM"
            step={5}
            decimals={0}
            min={25}
            max={t.heartRate.warningLow - 5}
            onChange={(val) =>
              updateThresholds({ ...t, heartRate: { ...t.heartRate, criticalLow: val } })
            }
          />
          <ThresholdStepper
            label="Bradicardia Alerta (≤)"
            value={t.heartRate.warningLow}
            unit="BPM"
            step={5}
            decimals={0}
            min={t.heartRate.criticalLow + 5}
            max={t.heartRate.warningHigh - 10}
            onChange={(val) =>
              updateThresholds({ ...t, heartRate: { ...t.heartRate, warningLow: val } })
            }
          />
          <ThresholdStepper
            label="Taquicardia Alerta (≥)"
            value={t.heartRate.warningHigh}
            unit="BPM"
            step={5}
            decimals={0}
            min={t.heartRate.warningLow + 10}
            max={t.heartRate.criticalHigh - 5}
            onChange={(val) =>
              updateThresholds({ ...t, heartRate: { ...t.heartRate, warningHigh: val } })
            }
          />
          <ThresholdStepper
            label="Taquicardia Crítica (≥)"
            value={t.heartRate.criticalHigh}
            unit="BPM"
            step={5}
            decimals={0}
            min={t.heartRate.warningHigh + 5}
            max={220}
            onChange={(val) =>
              updateThresholds({ ...t, heartRate: { ...t.heartRate, criticalHigh: val } })
            }
          />
        </View>

        {/* 3. Apariencia y Notificaciones */}
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Interfaz y Alertas del Dispositivo
          </Text>

          <View style={styles.switchRow}>
            <View style={styles.switchMeta}>
              <Text style={[styles.switchTitle, { color: colors.textPrimary }]}>
                Modo Oscuro Hospitalario
              </Text>
              <Text style={[styles.switchSub, { color: colors.textMuted }]}>
                Alto contraste clínico para entornos nocturnos
              </Text>
            </View>
            <Switch
              value={settings.themeMode === 'dark'}
              onValueChange={(dark) => setThemeMode(dark ? 'dark' : 'light')}
              trackColor={{ false: colors.borderStrong, true: colors.ecg }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchMeta}>
              <Text style={[styles.switchTitle, { color: colors.textPrimary }]}>
                Vibración Háptica (expo-haptics)
              </Text>
              <Text style={[styles.switchSub, { color: colors.textMuted }]}>
                Pulso háptico de emergencia ante parámetros críticos
              </Text>
            </View>
            <Switch
              value={settings.hapticsEnabled}
              onValueChange={setHapticsEnabled}
              trackColor={{ false: colors.borderStrong, true: colors.ecg }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchMeta}>
              <Text style={[styles.switchTitle, { color: colors.textPrimary }]}>
                Alarma Sonora Clínica
              </Text>
              <Text style={[styles.switchSub, { color: colors.textMuted }]}>
                Tono dual offline cuando hay alertas críticas activas
              </Text>
            </View>
            <Switch
              value={settings.audioEnabled}
              onValueChange={setAudioEnabled}
              trackColor={{ false: colors.borderStrong, true: colors.ecg }}
            />
          </View>

          <Pressable
            onPress={() => void AlertNotifier.triggerTestFeedback()}
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
            ]}>
            <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
              Probar Vibración y Alarma Crítica
            </Text>
          </Pressable>
        </View>

        {/* 4. SQLite Diagnostics */}
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Almacenamiento SQLite Offline
          </Text>
          <Text style={[styles.dbStatsText, { color: colors.textSecondary }]}>
            Telemetría almacenada: {storageStats?.telemetryCount ?? 0} filas · Alertas inmutables:{' '}
            {storageStats?.alertCount ?? 0} eventos
          </Text>

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleCompactDb}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.bgCardElevated, borderColor: colors.border, flex: 1 },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                Compactar Telemetría
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setWsDraft(null);
                void resetSettings();
              }}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.criticalBg, borderColor: colors.critical },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.critical }]}>
                Restaurar Ajustes
              </Text>
            </Pressable>
          </View>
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
  screenTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeOption: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  modeOptionText: {
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts?.mono,
    fontSize: 13,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 12,
    fontWeight: '900',
  },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  profileStack: {
    gap: 8,
  },
  profileCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  profileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  profileName: {
    fontSize: 13,
    fontWeight: '800',
  },
  profileSub: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
  },
  groupHeader: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
    marginTop: 4,
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  stepperLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    minWidth: 74,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '800',
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  switchMeta: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 11,
  },
  dbStatsText: {
    fontSize: 12,
    fontFamily: Fonts?.mono,
  },
});
