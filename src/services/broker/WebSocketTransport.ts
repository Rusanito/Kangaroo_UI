import type { TelemetryConnectionStatus, TelemetryPacket } from '@/types/telemetry';
import type { ITelemetryTransport, PacketListener, StatusListener } from './ITelemetryTransport';

const WATCHDOG_STALE_MS = 3500;
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 6000, 8000];

function asFiniteNumber(val: unknown, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Normalizes canonical TelemetryPacket payloads as well as flat/abbreviated ESP32 JSON frames
 * so the UI remains decoupled from firmware payload evolutions.
 */
function normalizeEspPayload(raw: unknown, fallbackSeq: number): TelemetryPacket | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const v = (obj.vitals && typeof obj.vitals === 'object' ? obj.vitals : obj) as Record<string, unknown>;
  const ds = (
    obj.deviceStatus && typeof obj.deviceStatus === 'object' ? obj.deviceStatus : obj
  ) as Record<string, unknown>;

  const ecgRaw = (v.ecg && typeof v.ecg === 'object' ? v.ecg : {}) as Record<string, unknown>;
  const rawSamples = Array.isArray(ecgRaw.samplesMv)
    ? ecgRaw.samplesMv
    : Array.isArray(v.ecgSamples)
      ? v.ecgSamples
      : Array.isArray(v.ecg)
        ? v.ecg
        : [];

  const samplesMv = rawSamples.map((n) => asFiniteNumber(n, 0));
  let peakMv = asFiniteNumber(ecgRaw.peakMv, 0);
  if (peakMv === 0 && samplesMv.length > 0) {
    peakMv = samplesMv.reduce((acc, cur) => Math.max(acc, Math.abs(cur)), 0);
  }

  const plethRaw = asFiniteNumber(v.plethIntensity ?? v.pleth ?? 0.65, 0.65);
  const plethNormalized = plethRaw > 1 ? Math.min(1, plethRaw / 100) : Math.max(0, Math.min(1, plethRaw));

  const spo2 = asFiniteNumber(v.spo2 ?? v.spo2Preductal ?? v.oxygenSaturation, 98);
  const spo2Postductal = asFiniteNumber(
    v.spo2Postductal ?? v.spo2_postductal ?? v.postductalSpo2,
    spo2
  );

  return {
    deviceId: typeof obj.deviceId === 'string' && obj.deviceId.length > 0 ? obj.deviceId : 'ESP32-SOFTAP',
    sequenceNumber: asFiniteNumber(obj.sequenceNumber ?? obj.seq, fallbackSeq),
    timestamp: asFiniteNumber(obj.timestamp, Date.now()),
    vitals: {
      ecg: {
        samplesMv,
        sampleRateHz: asFiniteNumber(ecgRaw.sampleRateHz ?? v.sampleRateHz, Math.max(30, samplesMv.length || 60)),
        leadOff: Boolean(ecgRaw.leadOff ?? v.leadOff ?? false),
        peakMv: Math.round(peakMv * 100) / 100,
      },
      temperatureC: asFiniteNumber(v.temperatureC ?? v.temperature ?? v.tempC, 36.5),
      ambientTempC: asFiniteNumber(v.ambientTempC ?? v.ambientTemp, 24.0),
      spo2,
      spo2Postductal,
      heartRateBpm: asFiniteNumber(v.heartRateBpm ?? v.heartRate ?? v.bpm, 75),
      plethIntensity: plethNormalized,
      perfusionIndex: asFiniteNumber(v.perfusionIndex, Math.round(plethNormalized * 45) / 10),
      fingerDetected: v.fingerDetected === undefined ? true : Boolean(v.fingerDetected),
    },
    deviceStatus: {
      wifiRssi: asFiniteNumber(ds.wifiRssi ?? ds.rssi, -52),
      batteryLevel: asFiniteNumber(ds.batteryLevel ?? ds.battery, 100),
      isOnline: ds.isOnline === undefined ? true : Boolean(ds.isOnline),
    },
  };
}

export class WebSocketTransport implements ITelemetryTransport {
  private ws: WebSocket | null = null;
  private url: string;
  private stopped = true;
  private reconnectAttempt = 0;
  private localSeq = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;

  private packetListeners = new Set<PacketListener>();
  private statusListeners = new Set<StatusListener>();

  private status: TelemetryConnectionStatus;

  constructor(url: string) {
    this.url = url;
    this.status = {
      mode: 'LIVE_WS',
      state: 'DISCONNECTED',
      endpoint: url,
      lastPacketAt: null,
      reconnectAttempt: 0,
      errorMessage: null,
    };
  }

  setUrl(url: string): void {
    if (this.url === url) return;
    this.url = url;
    this.updateStatus({ endpoint: url });
    if (!this.stopped) {
      this.stop();
      this.start();
    }
  }

  start(): void {
    this.stopped = false;
    this.reconnectAttempt = 0;
    this.clearTimers();
    this.connectSocket();
    this.startWatchdog();
  }

  stop(): void {
    this.stopped = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.updateStatus({
      state: 'DISCONNECTED',
      reconnectAttempt: 0,
      errorMessage: null,
    });
  }

  onPacket(listener: PacketListener): () => void {
    this.packetListeners.add(listener);
    return () => this.packetListeners.delete(listener);
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => this.statusListeners.delete(listener);
  }

  getStatus(): TelemetryConnectionStatus {
    return this.status;
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private startWatchdog(): void {
    this.watchdogTimer = setInterval(() => {
      if (this.stopped) return;
      const last = this.status.lastPacketAt;
      if (last && Date.now() - last > WATCHDOG_STALE_MS && this.status.state === 'CONNECTED') {
        this.updateStatus({
          state: 'RECONNECTING',
          errorMessage: 'Sin paquetes de la ESP32 SoftAP (> 3.5s)',
        });
      }
    }, 1000);
  }

  private connectSocket(): void {
    if (this.stopped) return;
    this.updateStatus({
      state: this.reconnectAttempt > 0 ? 'RECONNECTING' : 'CONNECTING',
      endpoint: this.url,
      errorMessage: null,
    });

    try {
      const socket = new WebSocket(this.url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.stopped) return;
        this.reconnectAttempt = 0;
        this.updateStatus({
          state: 'CONNECTED',
          reconnectAttempt: 0,
          errorMessage: null,
        });
      };

      socket.onmessage = (event) => {
        if (this.stopped) return;
        try {
          const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : null;
          this.localSeq += 1;
          const packet = normalizeEspPayload(parsed, this.localSeq);
          if (!packet) return;

          this.updateStatus({
            state: 'CONNECTED',
            lastPacketAt: Date.now(),
            errorMessage: null,
          });
          this.packetListeners.forEach((cb) => cb(packet));
        } catch {
          // Malformed JSON frame ignored safely without breaking telemetry stream
        }
      };

      socket.onerror = () => {
        if (this.stopped) return;
        this.updateStatus({
          state: 'ERROR',
          errorMessage: `No se pudo conectar a ${this.url} (verifique Wi-Fi SoftAP de la ESP)`,
        });
      };

      socket.onclose = () => {
        if (this.stopped) return;
        this.ws = null;
        this.scheduleReconnect();
      };
    } catch {
      this.updateStatus({
        state: 'ERROR',
        errorMessage: `URL WebSocket inválida: ${this.url}`,
      });
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) return;
    const delayMs =
      RECONNECT_DELAYS_MS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
    this.reconnectAttempt += 1;
    this.updateStatus({
      state: 'RECONNECTING',
      reconnectAttempt: this.reconnectAttempt,
    });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectSocket();
    }, delayMs);
  }

  private updateStatus(patch: Partial<TelemetryConnectionStatus>): void {
    this.status = { ...this.status, ...patch };
    this.statusListeners.forEach((cb) => cb(this.status));
  }
}
