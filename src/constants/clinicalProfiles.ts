import type { AppSettings, ClinicalProfile, VitalThresholds } from '@/types/settings';
import type { SimulationScenario } from '@/types/telemetry';

export const DEFAULT_WS_URL = 'ws://192.168.4.1/ws';

export const CLINICAL_PRESETS: Record<
  Exclude<ClinicalProfile, 'CUSTOM'>,
  { label: string; subtitle: string; thresholds: VitalThresholds; baselineHr: number }
> = {
  KANGAROO_NEONATAL: {
    label: 'Neonatal (Método Canguro)',
    subtitle: 'Temp 36.5–37.5 °C · SpO₂ ≥ 92% · Pulso 115–165 BPM',
    baselineHr: 138,
    thresholds: {
      temperature: {
        criticalLow: 36.0,
        warningLow: 36.5,
        warningHigh: 37.5,
        criticalHigh: 38.0,
      },
      spo2: {
        criticalLow: 88,
        warningLow: 92,
      },
      heartRate: {
        criticalLow: 100,
        warningLow: 115,
        warningHigh: 165,
        criticalHigh: 180,
      },
    },
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  mode: 'SIMULATION',
  wsUrl: DEFAULT_WS_URL,
  themeMode: 'dark',
  clinicalProfile: 'KANGAROO_NEONATAL',
  hapticsEnabled: true,
  audioEnabled: true,
  thresholds: CLINICAL_PRESETS.KANGAROO_NEONATAL.thresholds,
};

export const SCENARIO_OPTIONS: {
  id: SimulationScenario;
  label: string;
  shortLabel: string;
  isCritical: boolean;
}[] = [
  { id: 'NORMAL', label: 'Ritmo Sinusal Normal', shortLabel: 'Normal', isCritical: false },
  { id: 'TACHYCARDIA', label: 'Taquicardia (Pulso Alto)', shortLabel: 'Taquicardia', isCritical: true },
  { id: 'BRADYCARDIA', label: 'Bradicardia (Pulso Bajo)', shortLabel: 'Bradicardia', isCritical: true },
  { id: 'HYPOXIA', label: 'Hipoxemia (SpO₂ Crítico)', shortLabel: 'Hipoxia', isCritical: true },
  { id: 'DUCTAL_DIFF', label: 'Diferencia Pre/Postductal (>3%)', shortLabel: 'Dif. SpO₂', isCritical: true },
  { id: 'FEVER', label: 'Hipertermia / Fiebre', shortLabel: 'Fiebre', isCritical: true },
  { id: 'HYPOTHERMIA', label: 'Hipotermia', shortLabel: 'Hipotermia', isCritical: true },
  { id: 'LEAD_OFF', label: 'Electrodo AD8232 Desconectado', shortLabel: 'Lead Off', isCritical: true },
];
