import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { TelemetryStorageService } from './TelemetryStorageService';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatFilenameStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function writeAndShareCsv(filename: string, csvBody: string, dialogTitle: string): Promise<{ rowCount: number; uri: string }> {
  const bomContent = `\uFEFF${csvBody}`;
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(bomContent);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('La hoja de compartir archivos no está disponible en este dispositivo.');
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle,
    UTI: 'public.comma-separated-values-text',
  });

  const lines = csvBody.trim().split('\n');
  return { rowCount: Math.max(0, lines.length - 1), uri: file.uri };
}

export async function exportTelemetryCsv(): Promise<{ rowCount: number; uri: string }> {
  await TelemetryStorageService.flushPending();
  const rows = await TelemetryStorageService.getAllTelemetryForExport(5000);

  const header = [
    'id',
    'timestamp_iso',
    'timestamp_ms',
    'device_id',
    'sequence_number',
    'temperature_c_mlx90614',
    'ambient_temp_c',
    'spo2_preductal_pct_max30102',
    'spo2_postductal_pct_max30102',
    'spo2_ductal_diff_pct',
    'heart_rate_bpm_max30102',
    'pleth_intensity',
    'perfusion_index_pct',
    'ecg_peak_mv_ad8232',
    'ecg_lead_off',
    'finger_detected',
    'wifi_rssi_dbm',
    'battery_level_pct',
  ].join(',');

  const lines = rows.map((r) =>
    [
      r.id,
      new Date(r.timestamp).toISOString(),
      r.timestamp,
      r.device_id,
      r.sequence_number,
      r.temperature_c.toFixed(2),
      r.ambient_temp_c !== null ? r.ambient_temp_c.toFixed(2) : '',
      r.spo2.toFixed(1),
      (r.spo2_postductal ?? r.spo2).toFixed(1),
      Math.abs(r.spo2 - (r.spo2_postductal ?? r.spo2)).toFixed(1),
      r.heart_rate_bpm.toFixed(0),
      r.pleth_intensity.toFixed(3),
      r.perfusion_index !== null ? r.perfusion_index.toFixed(2) : '',
      r.ecg_peak_mv.toFixed(3),
      r.ecg_lead_off,
      r.finger_detected,
      r.wifi_rssi,
      r.battery_level,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [header, ...lines].join('\n');
  return writeAndShareCsv(
    `kangaroo_telemetria_${formatFilenameStamp()}.csv`,
    csv,
    'Exportar historial clínico de telemetría (CSV)'
  );
}

export async function exportAlertsCsv(): Promise<{ rowCount: number; uri: string }> {
  const alerts = await TelemetryStorageService.getAlertLogs({ limit: 5000 });

  const header = [
    'id',
    'alert_uid',
    'timestamp_iso',
    'device_id',
    'sequence_number',
    'parameter',
    'severity',
    'measured_value',
    'threshold_rule',
    'message',
  ].join(',');

  const lines = alerts.map((a) =>
    [
      a.id,
      a.alert_uid,
      new Date(a.timestamp).toISOString(),
      a.device_id,
      a.sequence_number,
      a.parameter,
      a.severity,
      a.measured_value ?? '',
      a.threshold_rule,
      a.message,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [header, ...lines].join('\n');
  return writeAndShareCsv(
    `kangaroo_alertas_audit_${formatFilenameStamp()}.csv`,
    csv,
    'Exportar registro inmutable de alertas (CSV)'
  );
}
