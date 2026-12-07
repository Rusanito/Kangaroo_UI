export type TelemetryMode = 'SIMULATION' | 'LIVE_WS';

export type ConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'SIMULATING'
  | 'ERROR';

export type SimulationScenario =
  | 'NORMAL'
  | 'TACHYCARDIA'
  | 'BRADYCARDIA'
  | 'HYPOXIA'
  | 'DUCTAL_DIFF'
  | 'FEVER'
  | 'HYPOTHERMIA'
  | 'LEAD_OFF';

export interface EcgVitalData {
  /** Batch of AD8232 samples in mV captured over the 1000 ms packet window (60 Hz) */
  samplesMv: number[];
  /** Sampling frequency in Hz */
  sampleRateHz: number;
  /** AD8232 LO+ / LO- electrode disconnection indicator */
  leadOff: boolean;
  /** Maximum R-wave deflection in mV for this window */
  peakMv: number;
}

export interface TelemetryVitals {
  /** AD8232 Electrocardiogram sensor payload */
  ecg: EcgVitalData;
  /** MLX90614 infrared body/skin temperature (°C) */
  temperatureC: number;
  /** MLX90614 ambient temperature (°C) */
  ambientTempC: number;
  /** MAX30102 oxygen saturation - Preductal (%) */
  spo2: number;
  /** MAX30102 oxygen saturation - Postductal (%) */
  spo2Postductal: number;
  /** MAX30102 pulse rate (BPM) */
  heartRateBpm: number;
  /** MAX30102 normalized plethysmographic pulse amplitude [0..1] */
  plethIntensity: number;
  /** MAX30102 perfusion index (%) */
  perfusionIndex: number;
  /** MAX30102 probe/finger contact status */
  fingerDetected: boolean;
}

export interface DeviceStatus {
  /** ESP SoftAP / Wi-Fi RSSI in dBm */
  wifiRssi: number;
  /** ESP battery percentage [0..100] */
  batteryLevel: number;
  /** Live device availability flag */
  isOnline: boolean;
}

/**
 * Standard incoming telemetry packet emitted every 1000 ms (ESP32 SoftAP or Simulator).
 */
export interface TelemetryPacket {
  deviceId: string;
  sequenceNumber: number;
  timestamp: number; // Unix timestamp in milliseconds
  vitals: TelemetryVitals;
  deviceStatus: DeviceStatus;
}

export interface TemperatureReading {
  valueC: number;
  timestamp: number;
  sequenceNumber: number;
}

export interface PipelineMetrics {
  packetsReceived: number;
  packetsPersisted: number;
  pendingDbQueue: number;
  lastEvaluateMs: number;
  lastDbFlushMs: number;
  lastFlushAt: number | null;
}

export interface TelemetryConnectionStatus {
  mode: TelemetryMode;
  state: ConnectionState;
  endpoint: string;
  lastPacketAt: number | null;
  reconnectAttempt: number;
  errorMessage: string | null;
}
