export type AlertParameter =
  | 'ECG'
  | 'TEMPERATURE'
  | 'SPO2'
  | 'HEART_RATE'
  | 'CONNECTION';

export type AlertSeverity = 'WARNING' | 'CRITICAL';

export interface ActiveAlert {
  id: string;
  parameter: AlertParameter;
  severity: AlertSeverity;
  title: string;
  message: string;
  measuredValue: number | null;
  unit: string;
  thresholdRule: string;
  triggeredAt: number;
}

export interface AlertLogRecord {
  id: number;
  alert_uid: string;
  timestamp: number;
  device_id: string;
  sequence_number: number;
  parameter: AlertParameter;
  severity: AlertSeverity;
  measured_value: number | null;
  threshold_rule: string;
  message: string;
}
