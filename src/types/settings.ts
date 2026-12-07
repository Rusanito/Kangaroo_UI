import type { TelemetryMode } from './telemetry';

export type ThemeMode = 'dark' | 'light';

export type ClinicalProfile = 'KANGAROO_NEONATAL' | 'CUSTOM';

export interface RangeThresholds {
  criticalLow: number;
  warningLow: number;
  warningHigh: number;
  criticalHigh: number;
}

export interface MinThresholds {
  criticalLow: number;
  warningLow: number;
}

export interface VitalThresholds {
  temperature: RangeThresholds;
  spo2: MinThresholds;
  heartRate: RangeThresholds;
}

export interface AppSettings {
  mode: TelemetryMode;
  wsUrl: string;
  themeMode: ThemeMode;
  clinicalProfile: ClinicalProfile;
  hapticsEnabled: boolean;
  audioEnabled: boolean;
  thresholds: VitalThresholds;
}
