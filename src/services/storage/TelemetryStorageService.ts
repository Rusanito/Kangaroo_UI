import { getDatabaseAsync } from '@/db/database';
import type { AlertLogRecord, AlertParameter, AlertSeverity } from '@/types/alerts';
import type { TelemetryPacket } from '@/types/telemetry';

export interface TelemetryHistoryRow {
  id: number;
  device_id: string;
  sequence_number: number;
  timestamp: number;
  temperature_c: number;
  ambient_temp_c: number | null;
  spo2: number;
  spo2_postductal: number | null;
  heart_rate_bpm: number;
  pleth_intensity: number;
  perfusion_index: number | null;
  ecg_peak_mv: number;
  ecg_lead_off: number;
  finger_detected: number;
  wifi_rssi: number;
  battery_level: number;
}

export interface TelemetrySummaryStats {
  count: number;
  tempMin: number | null;
  tempAvg: number | null;
  tempMax: number | null;
  spo2Min: number | null;
  spo2Avg: number | null;
  spo2Max: number | null;
  hrMin: number | null;
  hrAvg: number | null;
  hrMax: number | null;
}

export interface StorageOverviewStats {
  telemetryCount: number;
  alertCount: number;
  oldestTelemetryAt: number | null;
  newestTelemetryAt: number | null;
}

/** Ventanas de consulta permitidas: última hora, o todo el historial. */
export type TelemetryHistoryWindow = 60 | 0;

export interface NewAlertLogEntry {
  alertUid: string;
  timestamp: number;
  deviceId: string;
  sequenceNumber: number;
  parameter: AlertParameter;
  severity: AlertSeverity;
  measuredValue: number | null;
  thresholdRule: string;
  message: string;
}

const BATCH_FLUSH_SIZE = 3;

class TelemetryStorageServiceImpl {
  private pendingQueue: TelemetryPacket[] = [];
  private isFlushing = false;
  private txChain: Promise<void> = Promise.resolve();
  private totalPersisted = 0;
  private lastFlushMs = 0;
  private lastFlushAt: number | null = null;
  private flushListeners = new Set<() => void>();

  /**
   * Serializes all SQLite write transactions on the shared connection so
   * concurrent calls (e.g. flushPending + insertAlertLogs) never overlap
   * and trigger "cannot start a transaction within a transaction".
   */
  private runSerializedTransaction<T>(task: () => Promise<T>): Promise<T> {
    const next = this.txChain.then(task, task);
    this.txChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  enqueueTelemetry(packet: TelemetryPacket): void {
    this.pendingQueue.push(packet);
    if (this.pendingQueue.length >= BATCH_FLUSH_SIZE) {
      void this.flushPending();
    }
  }

  getQueueMetrics(): { pending: number; persisted: number; lastFlushMs: number; lastFlushAt: number | null } {
    return {
      pending: this.pendingQueue.length,
      persisted: this.totalPersisted,
      lastFlushMs: this.lastFlushMs,
      lastFlushAt: this.lastFlushAt,
    };
  }

  onFlush(listener: () => void): () => void {
    this.flushListeners.add(listener);
    return () => this.flushListeners.delete(listener);
  }

  async flushPending(): Promise<void> {
    if (this.isFlushing || this.pendingQueue.length === 0) {
      return;
    }

    this.isFlushing = true;
    const batch = this.pendingQueue.splice(0, this.pendingQueue.length);
    const startMs = Date.now();

    try {
      await this.runSerializedTransaction(async () => {
        const db = await getDatabaseAsync();
        await db.withTransactionAsync(async () => {
          const stmt = await db.prepareAsync(`
            INSERT INTO telemetry_records (
              device_id, sequence_number, timestamp,
              temperature_c, ambient_temp_c, spo2, spo2_postductal, heart_rate_bpm,
              pleth_intensity, perfusion_index, ecg_peak_mv,
              ecg_lead_off, finger_detected, wifi_rssi, battery_level, ecg_samples_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          try {
            for (const pkt of batch) {
              const compactSamples = pkt.vitals.ecg.samplesMv.map((v) => Math.round(v * 1000) / 1000);
              await stmt.executeAsync([
                pkt.deviceId,
                pkt.sequenceNumber,
                pkt.timestamp,
                pkt.vitals.temperatureC,
                pkt.vitals.ambientTempC,
                pkt.vitals.spo2,
                pkt.vitals.spo2Postductal,
                pkt.vitals.heartRateBpm,
                pkt.vitals.plethIntensity,
                pkt.vitals.perfusionIndex,
                pkt.vitals.ecg.peakMv,
                pkt.vitals.ecg.leadOff ? 1 : 0,
                pkt.vitals.fingerDetected ? 1 : 0,
                pkt.deviceStatus.wifiRssi,
                pkt.deviceStatus.batteryLevel,
                JSON.stringify(compactSamples),
              ]);
            }
          } finally {
            await stmt.finalizeAsync();
          }
        });
      });

      this.totalPersisted += batch.length;
      this.lastFlushMs = Math.max(1, Date.now() - startMs);
      this.lastFlushAt = Date.now();
      this.flushListeners.forEach((cb) => cb());
    } catch {
      // Requeue only if queue hasn't grown excessively offline
      if (this.pendingQueue.length < 120) {
        this.pendingQueue.unshift(...batch);
      }
    } finally {
      this.isFlushing = false;
    }
  }

  async insertAlertLogs(entries: NewAlertLogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.runSerializedTransaction(async () => {
      const db = await getDatabaseAsync();
      await db.withTransactionAsync(async () => {
        const stmt = await db.prepareAsync(`
          INSERT OR IGNORE INTO alert_logs (
            alert_uid, timestamp, device_id, sequence_number,
            parameter, severity, measured_value, threshold_rule, message
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        try {
          for (const entry of entries) {
            await stmt.executeAsync([
              entry.alertUid,
              entry.timestamp,
              entry.deviceId,
              entry.sequenceNumber,
              entry.parameter,
              entry.severity,
              entry.measuredValue,
              entry.thresholdRule,
              entry.message,
            ]);
          }
        } finally {
          await stmt.finalizeAsync();
        }
      });
    });
  }

  async getRecentTelemetry(
    window: TelemetryHistoryWindow,
    maxPoints = 120
  ): Promise<TelemetryHistoryRow[]> {
    const db = await getDatabaseAsync();
    const cutoff = window === 60 ? Date.now() - 60 * 60 * 1000 : 0;
    const rows = await db.getAllAsync<TelemetryHistoryRow>(
      `
      SELECT
        id, device_id, sequence_number, timestamp,
        temperature_c, ambient_temp_c, spo2, spo2_postductal, heart_rate_bpm,
        pleth_intensity, perfusion_index, ecg_peak_mv,
        ecg_lead_off, finger_detected, wifi_rssi, battery_level
      FROM telemetry_records
      WHERE timestamp >= ?
      ORDER BY timestamp DESC
      LIMIT 1800
      `,
      [cutoff]
    );

    const chronological = rows.reverse();
    if (chronological.length <= maxPoints) {
      return chronological;
    }

    const step = chronological.length / maxPoints;
    const sampled: TelemetryHistoryRow[] = [];
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.min(chronological.length - 1, Math.floor(i * step));
      sampled.push(chronological[idx]);
    }
    return sampled;
  }

  async getAllTelemetryForExport(limit = 5000): Promise<(TelemetryHistoryRow & { ecg_samples_json: string })[]> {
    const db = await getDatabaseAsync();
    return db.getAllAsync<TelemetryHistoryRow & { ecg_samples_json: string }>(
      `
      SELECT
        id, device_id, sequence_number, timestamp,
        temperature_c, ambient_temp_c, spo2, spo2_postductal, heart_rate_bpm,
        pleth_intensity, perfusion_index, ecg_peak_mv,
        ecg_lead_off, finger_detected, wifi_rssi, battery_level, ecg_samples_json
      FROM telemetry_records
      ORDER BY timestamp DESC
      LIMIT ?
      `,
      [limit]
    );
  }

  async getSummaryStats(window: TelemetryHistoryWindow): Promise<TelemetrySummaryStats> {
    const db = await getDatabaseAsync();
    const cutoff = window === 60 ? Date.now() - 60 * 60 * 1000 : 0;
    const row = await db.getFirstAsync<TelemetrySummaryStats>(
      `
      SELECT
        COUNT(*) AS count,
        MIN(temperature_c) AS tempMin,
        AVG(temperature_c) AS tempAvg,
        MAX(temperature_c) AS tempMax,
        MIN(spo2) AS spo2Min,
        AVG(spo2) AS spo2Avg,
        MAX(spo2) AS spo2Max,
        MIN(heart_rate_bpm) AS hrMin,
        AVG(heart_rate_bpm) AS hrAvg,
        MAX(heart_rate_bpm) AS hrMax
      FROM telemetry_records
      WHERE timestamp >= ?
      `,
      [cutoff]
    );

    return (
      row ?? {
        count: 0,
        tempMin: null,
        tempAvg: null,
        tempMax: null,
        spo2Min: null,
        spo2Avg: null,
        spo2Max: null,
        hrMin: null,
        hrAvg: null,
        hrMax: null,
      }
    );
  }

  async getAlertLogs(options?: {
    severity?: 'ALL' | AlertSeverity;
    parameter?: 'ALL' | AlertParameter;
    limit?: number;
  }): Promise<AlertLogRecord[]> {
    const db = await getDatabaseAsync();
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (options?.severity && options.severity !== 'ALL') {
      conditions.push('severity = ?');
      params.push(options.severity);
    }
    if (options?.parameter && options.parameter !== 'ALL') {
      conditions.push('parameter = ?');
      params.push(options.parameter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = options?.limit ?? 300;
    params.push(limit);

    return db.getAllAsync<AlertLogRecord>(
      `
      SELECT
        id, alert_uid, timestamp, device_id, sequence_number,
        parameter, severity, measured_value, threshold_rule,
        message
      FROM alert_logs
      ${whereClause}
      ORDER BY timestamp DESC
      LIMIT ?
      `,
      params
    );
  }

  async getStorageOverview(): Promise<StorageOverviewStats> {
    const db = await getDatabaseAsync();
    const telemetryRow = await db.getFirstAsync<{
      cnt: number;
      minTs: number | null;
      maxTs: number | null;
    }>(`SELECT COUNT(*) AS cnt, MIN(timestamp) AS minTs, MAX(timestamp) AS maxTs FROM telemetry_records`);

    const alertRow = await db.getFirstAsync<{
      total: number;
    }>(`SELECT COUNT(*) AS total FROM alert_logs`);

    return {
      telemetryCount: telemetryRow?.cnt ?? 0,
      alertCount: alertRow?.total ?? 0,
      oldestTelemetryAt: telemetryRow?.minTs ?? null,
      newestTelemetryAt: telemetryRow?.maxTs ?? null,
    };
  }

  async pruneTelemetryHistory(keepLastRows = 500): Promise<number> {
    await this.flushPending();
    const db = await getDatabaseAsync();
    const before = await db.getFirstAsync<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM telemetry_records`);
    if (!before || before.cnt <= keepLastRows) {
      return 0;
    }

    if (keepLastRows <= 0) {
      await db.runAsync(`DELETE FROM telemetry_records`);
      return before.cnt;
    }

    await db.runAsync(
      `
      DELETE FROM telemetry_records
      WHERE id NOT IN (
        SELECT id FROM telemetry_records ORDER BY timestamp DESC LIMIT ?
      )
      `,
      [keepLastRows]
    );
    const after = await db.getFirstAsync<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM telemetry_records`);
    return Math.max(0, before.cnt - (after?.cnt ?? 0));
  }
}

export const TelemetryStorageService = new TelemetryStorageServiceImpl();
