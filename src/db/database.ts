import * as SQLite from 'expo-sqlite';

const DB_NAME = 'kangaroo_telemetry.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function dropColumnIfPresent(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!columns.some((col) => col.name === column)) return;
  await db.execAsync(`ALTER TABLE ${table} DROP COLUMN ${column}`);
}

async function addColumnIfMissing(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (columns.some((col) => col.name === column)) return;
  await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

async function initializeSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS telemetry_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      timestamp INTEGER NOT NULL,
      temperature_c REAL NOT NULL,
      ambient_temp_c REAL,
      spo2 REAL NOT NULL,
      spo2_postductal REAL,
      heart_rate_bpm REAL NOT NULL,
      pleth_intensity REAL NOT NULL,
      perfusion_index REAL,
      ecg_peak_mv REAL NOT NULL,
      ecg_lead_off INTEGER NOT NULL DEFAULT 0,
      finger_detected INTEGER NOT NULL DEFAULT 1,
      wifi_rssi INTEGER NOT NULL,
      battery_level INTEGER NOT NULL,
      ecg_samples_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_telemetry_timestamp
      ON telemetry_records(timestamp DESC);

    CREATE TABLE IF NOT EXISTS alert_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_uid TEXT NOT NULL UNIQUE,
      timestamp INTEGER NOT NULL,
      device_id TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      parameter TEXT NOT NULL,
      severity TEXT NOT NULL,
      measured_value REAL,
      threshold_rule TEXT NOT NULL,
      message TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_alert_logs_timestamp
      ON alert_logs(timestamp DESC);

    CREATE INDEX IF NOT EXISTS idx_alert_logs_severity
      ON alert_logs(severity, timestamp DESC);
  `);

  await dropColumnIfPresent(db, 'alert_logs', 'acknowledged');
  await dropColumnIfPresent(db, 'alert_logs', 'acknowledged_at');
  await addColumnIfMissing(db, 'telemetry_records', 'spo2_postductal', 'REAL');
}

export function getDatabaseAsync(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await initializeSchema(db);
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}
