import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CriticalAlertBanner } from '@/components/monitor/CriticalAlertBanner';
import { SimulationScenarioBar } from '@/components/monitor/SimulationScenarioBar';
import { StatusTopBar } from '@/components/monitor/StatusTopBar';
import { EcgOscilloscopeCard } from '@/components/vitals/EcgOscilloscopeCard';
import { PulseCard } from '@/components/vitals/PulseCard';
import { Spo2Card } from '@/components/vitals/Spo2Card';
import { TemperatureCard } from '@/components/vitals/TemperatureCard';
import { Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import { useMedicalTelemetry } from '@/hooks/useMedicalTelemetry';
import type { AlertParameter, AlertSeverity } from '@/types/alerts';

export default function LiveMonitorScreen() {
  const { colors } = useClinicalTheme();
  const {
    settings,
    connectionStatus,
    latestPacket,
    temperatureReadings,
    activeAlerts,
    scenario,
    ecgBuffer,
    setMode,
    setScenario,
    setAudioEnabled,
    reconnectNow,
  } = useMedicalTelemetry();

  const getHighestSeverity = (param: AlertParameter): AlertSeverity | undefined => {
    const matches = activeAlerts.filter((a) => a.parameter === param);
    if (matches.some((a) => a.severity === 'CRITICAL')) return 'CRITICAL';
    if (matches.length > 0) return 'WARNING';
    return undefined;
  };

  const vitals = latestPacket?.vitals;
  const isOnline =
    settings.mode === 'SIMULATION'
      ? connectionStatus.state === 'SIMULATING'
      : Boolean(latestPacket?.deviceStatus.isOnline && connectionStatus.state === 'CONNECTED');

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.bgCanvas }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <StatusTopBar
          mode={settings.mode}
          connectionStatus={connectionStatus}
          deviceStatus={latestPacket?.deviceStatus}
          deviceId={latestPacket?.deviceId}
          sequenceNumber={latestPacket?.sequenceNumber}
          audioEnabled={settings.audioEnabled}
          onToggleMode={setMode}
          onToggleAudio={() => setAudioEnabled(!settings.audioEnabled)}
          onReconnect={reconnectNow}
        />

        <CriticalAlertBanner alerts={activeAlerts} />

        {/* ECG AD8232 — Gráfica de datos en tiempo real a 60 FPS */}
        <EcgOscilloscopeCard
          ecgBuffer={ecgBuffer}
          leadOff={vitals?.ecg.leadOff ?? false}
          peakMv={vitals?.ecg.peakMv ?? 0}
          isOnline={isOnline}
        />

{/* Pulso & Temperatura uno al lado del otro */}
        <View style={styles.dualVitalsRow}>
          <View style={styles.halfCard}>
            <PulseCard
              heartRateBpm={vitals?.heartRateBpm ?? 0}
              plethIntensity={vitals?.plethIntensity ?? 0}
              fingerDetected={vitals?.fingerDetected ?? false}
              alertSeverity={getHighestSeverity('HEART_RATE')}
            />
          </View>

          <View style={styles.halfCard}>
            <TemperatureCard
              readings={temperatureReadings}
              alertSeverity={getHighestSeverity('TEMPERATURE')}
            />
          </View>
        </View>

        {/* MAX30102 SpO₂ Preductal & Postductal — ancho completo con 2 barras */}
        <Spo2Card
          spo2={vitals?.spo2 ?? 0}
          spo2Postductal={vitals?.spo2Postductal ?? vitals?.spo2 ?? 0}
          plethIntensity={vitals?.plethIntensity ?? 0}
          perfusionIndex={vitals?.perfusionIndex ?? 0}
          heartRateBpm={vitals?.heartRateBpm ?? 72}
          fingerDetected={vitals?.fingerDetected ?? false}
          alertSeverity={getHighestSeverity('SPO2')}
        />

        {settings.mode === 'SIMULATION' && (
          <SimulationScenarioBar activeScenario={scenario} onSelectScenario={setScenario} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
dualVitalsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: Spacing.sm, // Espaciado más compacto (8px) para pantallas estrechas
    alignItems: 'stretch',
  },
  halfCard: {
    flex: 1,
    flexBasis: 0, // Obliga a que ambos midan exactamente 50% sin importar su contenido
    minWidth: 0,
  },
});
