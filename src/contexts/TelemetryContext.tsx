import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { CLINICAL_PRESETS, DEFAULT_SETTINGS } from '@/constants/clinicalProfiles';
import { getDatabaseAsync } from '@/db/database';
import { AlertEvaluator } from '@/services/alerts/AlertEvaluator';
import { AlertNotifier } from '@/services/alerts/AlertNotifier';
import { TelemetryBroker } from '@/services/broker/TelemetryBroker';
import { SettingsRepository } from '@/services/settings/SettingsRepository';
import { TelemetryStorageService } from '@/services/storage/TelemetryStorageService';
import type { ActiveAlert } from '@/types/alerts';
import type { AppSettings, ClinicalProfile, ThemeMode, VitalThresholds } from '@/types/settings';
import type {
  PipelineMetrics,
  SimulationScenario,
  TelemetryConnectionStatus,
  TelemetryMode,
  TelemetryPacket,
  TemperatureReading,
} from '@/types/telemetry';
import { ClinicalThemeProvider } from './ThemeContext';

export interface MedicalTelemetryContextValue {
  isReady: boolean;
  settings: AppSettings;
  connectionStatus: TelemetryConnectionStatus;
  latestPacket: TelemetryPacket | null;
  /** Strictly [actual, anterior_1, anterior_2] */
  temperatureReadings: TemperatureReading[];
  activeAlerts: ActiveAlert[];
  scenario: SimulationScenario;
  pipelineMetrics: PipelineMetrics;
  ecgBuffer: typeof TelemetryBroker.ecgBuffer;
  setMode: (mode: TelemetryMode) => void;
  setScenario: (scenario: SimulationScenario) => void;
  setWsUrl: (url: string) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setAudioEnabled: (enabled: boolean) => void;
  applyClinicalProfile: (profile: Exclude<ClinicalProfile, 'CUSTOM'>) => void;
  updateThresholds: (thresholds: VitalThresholds) => void;
  resetSettings: () => Promise<void>;
  reconnectNow: () => void;
}

const TelemetryContext = createContext<MedicalTelemetryContextValue | null>(null);

export function TelemetryProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [connectionStatus, setConnectionStatus] = useState<TelemetryConnectionStatus>(
    TelemetryBroker.getStatus()
  );
  const [latestPacket, setLatestPacket] = useState<TelemetryPacket | null>(null);
  const [temperatureReadings, setTemperatureReadings] = useState<TemperatureReading[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<ActiveAlert[]>([]);
  const [scenario, setScenarioState] = useState<SimulationScenario>('NORMAL');
  const [pipelineMetrics, setPipelineMetrics] = useState<PipelineMetrics>({
    packetsReceived: 0,
    packetsPersisted: 0,
    pendingDbQueue: 0,
    lastEvaluateMs: 0,
    lastDbFlushMs: 0,
    lastFlushAt: null,
  });

  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const evaluatorRef = useRef(new AlertEvaluator());
  const packetsReceivedRef = useRef(0);

  const persistSettings = useCallback((updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      settingsRef.current = next;
      void SettingsRepository.save(next);
      return next;
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    let unsubPackets: (() => void) | null = null;
    let unsubStatus: (() => void) | null = null;
    let unsubFlush: (() => void) | null = null;

    async function bootstrap() {
      const [loadedSettings] = await Promise.all([
        SettingsRepository.load(),
        getDatabaseAsync().catch(() => null),
      ]);

      if (!mounted) return;
      settingsRef.current = loadedSettings;
      setSettings(loadedSettings);

      TelemetryBroker.setSimulationBaselines(
        CLINICAL_PRESETS.KANGAROO_NEONATAL.baselineHr,
        36.7
      );

      unsubStatus = TelemetryBroker.subscribeStatus((status) => {
        if (mounted) {
          setConnectionStatus(status);
        }
      });

      unsubFlush = TelemetryStorageService.onFlush(() => {
        if (!mounted) return;
        const q = TelemetryStorageService.getQueueMetrics();
        setPipelineMetrics((prev) => ({
          ...prev,
          packetsPersisted: q.persisted,
          pendingDbQueue: q.pending,
          lastDbFlushMs: q.lastFlushMs,
          lastFlushAt: q.lastFlushAt,
        }));
      });

      unsubPackets = TelemetryBroker.subscribePackets((packet) => {
        if (!mounted) return;
        packetsReceivedRef.current += 1;

        const currentSettings = settingsRef.current;

        // 1. Component 5: Evaluate clinical thresholds (<1 ms)
        const evalResult = evaluatorRef.current.evaluate(packet, currentSettings.thresholds);

        TelemetryStorageService.enqueueTelemetry(packet);

        if (evalResult.newLogsToPersist.length > 0) {
          void TelemetryStorageService.insertAlertLogs(evalResult.newLogsToPersist);
          if (evalResult.hasCritical) {
            void TelemetryStorageService.flushPending();
          }
        }

        if (evalResult.activeAlerts.length > 0) {
          const highest = evalResult.hasCritical ? 'CRITICAL' : 'WARNING';
          void AlertNotifier.notify(highest, {
            hapticsEnabled: currentSettings.hapticsEnabled,
            audioEnabled: currentSettings.audioEnabled,
          });
        }

        setLatestPacket(packet);
        setActiveAlerts(evalResult.activeAlerts);
        setTemperatureReadings((prev) => {
          const nextReading: TemperatureReading = {
            valueC: packet.vitals.temperatureC,
            timestamp: packet.timestamp,
            sequenceNumber: packet.sequenceNumber,
          };
          return [nextReading, ...prev].slice(0, 3);
        });

        const q = TelemetryStorageService.getQueueMetrics();
        setPipelineMetrics({
          packetsReceived: packetsReceivedRef.current,
          packetsPersisted: q.persisted,
          pendingDbQueue: q.pending,
          lastEvaluateMs: evalResult.evaluateDurationMs,
          lastDbFlushMs: q.lastFlushMs,
          lastFlushAt: q.lastFlushAt,
        });
      });

      TelemetryBroker.start(loadedSettings.mode, loadedSettings.wsUrl);
      if (mounted) {
        setIsReady(true);
      }
    }

    void bootstrap();

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void TelemetryStorageService.flushPending();
      }
    });

    return () => {
      mounted = false;
      appStateSub.remove();
      unsubPackets?.();
      unsubStatus?.();
      unsubFlush?.();
      void TelemetryStorageService.flushPending();
      TelemetryBroker.stop();
    };
  }, []);

  const setMode = useCallback(
    (mode: TelemetryMode) => {
      evaluatorRef.current.resetCooldowns();
      persistSettings((prev) => ({ ...prev, mode }));
      TelemetryBroker.switchMode(mode);
    },
    [persistSettings]
  );

  const setScenario = useCallback((nextScenario: SimulationScenario) => {
    setScenarioState(nextScenario);
    TelemetryBroker.setSimulationScenario(nextScenario);
  }, []);

  const setWsUrl = useCallback(
    (wsUrl: string) => {
      const cleaned = wsUrl.trim();
      persistSettings((prev) => ({ ...prev, wsUrl: cleaned }));
      TelemetryBroker.setWsUrl(cleaned);
    },
    [persistSettings]
  );

  const setThemeMode = useCallback(
    (themeMode: ThemeMode) => {
      persistSettings((prev) => ({ ...prev, themeMode }));
    },
    [persistSettings]
  );

  const setHapticsEnabled = useCallback(
    (hapticsEnabled: boolean) => {
      persistSettings((prev) => ({ ...prev, hapticsEnabled }));
    },
    [persistSettings]
  );

  const setAudioEnabled = useCallback(
    (audioEnabled: boolean) => {
      persistSettings((prev) => ({ ...prev, audioEnabled }));
    },
    [persistSettings]
  );

  const applyClinicalProfile = useCallback(
    (profile: Exclude<ClinicalProfile, 'CUSTOM'>) => {
      const preset = CLINICAL_PRESETS[profile];
      TelemetryBroker.setSimulationBaselines(preset.baselineHr, 36.8);
      persistSettings((prev) => ({
        ...prev,
        clinicalProfile: profile,
        thresholds: preset.thresholds,
      }));
    },
    [persistSettings]
  );

  const updateThresholds = useCallback(
    (thresholds: VitalThresholds) => {
      persistSettings((prev) => ({
        ...prev,
        clinicalProfile: 'CUSTOM',
        thresholds,
      }));
    },
    [persistSettings]
  );

  const resetSettings = useCallback(async () => {
    const defaults = await SettingsRepository.reset();
    settingsRef.current = defaults;
    setSettings(defaults);
    TelemetryBroker.setSimulationBaselines(
      CLINICAL_PRESETS.KANGAROO_NEONATAL.baselineHr,
      36.7
    );
    TelemetryBroker.setWsUrl(defaults.wsUrl);
    TelemetryBroker.switchMode(defaults.mode);
  }, []);

  const reconnectNow = useCallback(() => {
    TelemetryBroker.switchMode(settingsRef.current.mode);
  }, []);

  return (
    <ClinicalThemeProvider mode={settings.themeMode} onChangeMode={setThemeMode}>
      <TelemetryContext.Provider
        value={{
          isReady,
          settings,
          connectionStatus,
          latestPacket,
          temperatureReadings,
          activeAlerts,
          scenario,
          pipelineMetrics,
          ecgBuffer: TelemetryBroker.ecgBuffer,
          setMode,
          setScenario,
          setWsUrl,
          setThemeMode,
          setHapticsEnabled,
          setAudioEnabled,
          applyClinicalProfile,
          updateThresholds,
          resetSettings,
          reconnectNow,
        }}>
        {children}
      </TelemetryContext.Provider>
    </ClinicalThemeProvider>
  );
}

export function useTelemetryContext(): MedicalTelemetryContextValue {
  const ctx = useContext(TelemetryContext);
  if (!ctx) {
    throw new Error('useTelemetryContext debe usarse dentro de TelemetryProvider');
  }
  return ctx;
}
