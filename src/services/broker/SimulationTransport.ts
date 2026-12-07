import type {
  SimulationScenario,
  TelemetryConnectionStatus,
  TelemetryPacket,
} from '@/types/telemetry';
import type { ITelemetryTransport, PacketListener, StatusListener } from './ITelemetryTransport';

const SAMPLE_RATE_HZ = 60;
const PACKET_INTERVAL_MS = 1000;

function gaussian(x: number, center: number, width: number, amplitude: number): number {
  const diff = (x - center) / width;
  return amplitude * Math.exp(-0.5 * diff * diff);
}

/**
 * Generates one realistic AD8232 Lead-II PQRST waveform value (in mV) for normalized cycle phase [0, 1).
 */
function samplePqrstWave(phase: number, timeSec: number): number {
  const p = gaussian(phase, 0.16, 0.028, 0.15);
  const q = gaussian(phase, 0.355, 0.011, -0.18);
  const r = gaussian(phase, 0.395, 0.010, 1.28);
  const s = gaussian(phase, 0.435, 0.013, -0.34);
  const t = gaussian(phase, 0.64, 0.048, 0.31);
  const baselineWander = Math.sin(2 * Math.PI * 0.22 * timeSec) * 0.03;
  const microNoise = (Math.random() - 0.5) * 0.025;
  return p + q + r + s + t + baselineWander + microNoise;
}

export class SimulationTransport implements ITelemetryTransport {
  private timer: ReturnType<typeof setInterval> | null = null;
  private packetListeners = new Set<PacketListener>();
  private statusListeners = new Set<StatusListener>();

  private sequenceNumber = 0;
  private cyclePhase = 0;
  private elapsedSec = 0;

  private scenario: SimulationScenario = 'NORMAL';
  private normalBaselineHr = 74;
  private normalBaselineTemp = 36.6;

  // Smooth state variables
  private currentHr = 74;
  private currentSpo2 = 98;
  private currentSpo2Postductal = 97;
  private currentTemp = 36.6;
  private currentBattery = 94;

  private status: TelemetryConnectionStatus = {
    mode: 'SIMULATION',
    state: 'DISCONNECTED',
    endpoint: 'SIMULATOR://KANGAROO-DUMMY-ESP32',
    lastPacketAt: null,
    reconnectAttempt: 0,
    errorMessage: null,
  };

  setScenario(scenario: SimulationScenario): void {
    this.scenario = scenario;
  }

  getScenario(): SimulationScenario {
    return this.scenario;
  }

  setNormalBaselines(hrBpm: number, tempC: number): void {
    this.normalBaselineHr = hrBpm;
    this.normalBaselineTemp = tempC;
    if (this.scenario === 'NORMAL') {
      this.currentHr = hrBpm;
      this.currentTemp = tempC;
    }
  }

  start(): void {
    if (this.timer) return;
    this.updateStatus({
      state: 'SIMULATING',
      errorMessage: null,
    });

    // Emit initial packet immediately for instant UI responsiveness
    this.emitSimulatedPacket();

    this.timer = setInterval(() => {
      this.emitSimulatedPacket();
    }, PACKET_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.updateStatus({ state: 'DISCONNECTED' });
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

  private updateStatus(patch: Partial<TelemetryConnectionStatus>): void {
    this.status = { ...this.status, ...patch };
    this.statusListeners.forEach((cb) => cb(this.status));
  }

  private getTargets(): {
    hr: number;
    spo2: number;
    spo2Postductal: number;
    temp: number;
    pleth: number;
    leadOff: boolean;
  } {
    switch (this.scenario) {
      case 'TACHYCARDIA':
        return {
          hr: Math.max(152, this.normalBaselineHr + 75),
          spo2: 96,
          spo2Postductal: 95,
          temp: 37.1,
          pleth: 0.88,
          leadOff: false,
        };
      case 'BRADYCARDIA':
        return {
          hr: Math.min(41, Math.max(36, this.normalBaselineHr - 40)),
          spo2: 95,
          spo2Postductal: 94,
          temp: 36.2,
          pleth: 0.44,
          leadOff: false,
        };
      case 'HYPOXIA':
        return {
          hr: this.normalBaselineHr + 18,
          spo2: 85,
          spo2Postductal: 83,
          temp: 36.5,
          pleth: 0.36,
          leadOff: false,
        };
      case 'DUCTAL_DIFF':
        return {
          hr: this.normalBaselineHr + 10,
          spo2: 97,
          spo2Postductal: 91,
          temp: 36.7,
          pleth: 0.72,
          leadOff: false,
        };
      case 'FEVER':
        return {
          hr: this.normalBaselineHr + 22,
          spo2: 96,
          spo2Postductal: 95,
          temp: 39.1,
          pleth: 0.82,
          leadOff: false,
        };
      case 'HYPOTHERMIA':
        return {
          hr: Math.max(48, this.normalBaselineHr - 18),
          spo2: 95,
          spo2Postductal: 94,
          temp: 34.4,
          pleth: 0.34,
          leadOff: false,
        };
      case 'LEAD_OFF':
        return {
          hr: this.normalBaselineHr,
          spo2: 97,
          spo2Postductal: 96,
          temp: 36.6,
          pleth: 0.65,
          leadOff: true,
        };
      case 'NORMAL':
      default:
        return {
          hr: this.normalBaselineHr,
          spo2: 98,
          spo2Postductal: 97,
          temp: this.normalBaselineTemp,
          pleth: 0.76,
          leadOff: false,
        };
    }
  }

  private emitSimulatedPacket(): void {
    const now = Date.now();
    this.sequenceNumber += 1;

    const target = this.getTargets();
    const respiratoryWave = Math.sin(this.sequenceNumber * 0.42);

    // Smooth physiological convergence toward target state
    this.currentHr = this.currentHr * 0.45 + (target.hr + respiratoryWave * 2.5) * 0.55;
    this.currentSpo2 = Math.min(
      100,
      Math.max(70, this.currentSpo2 * 0.4 + (target.spo2 + (Math.random() - 0.5) * 0.8) * 0.6)
    );
    this.currentSpo2Postductal = Math.min(
      100,
      Math.max(
        70,
        this.currentSpo2Postductal * 0.4 + (target.spo2Postductal + (Math.random() - 0.5) * 0.8) * 0.6
      )
    );
    this.currentTemp = this.currentTemp * 0.4 + (target.temp + (Math.random() - 0.5) * 0.06) * 0.6;

    if (this.sequenceNumber % 45 === 0 && this.currentBattery > 18) {
      this.currentBattery -= 1;
    }

    const clampedHr = Math.round(this.currentHr);
    const clampedSpo2 = Math.round(this.currentSpo2 * 10) / 10;
    const clampedSpo2Postductal = Math.round(this.currentSpo2Postductal * 10) / 10;
    const roundedTemp = Math.round(this.currentTemp * 100) / 100;
    const plethIntensity = Math.min(
      1,
      Math.max(0.15, target.pleth + Math.sin(this.sequenceNumber * 0.8) * 0.1 + (Math.random() - 0.5) * 0.06)
    );

    // Synthesize 60 phase-continuous ECG samples for this 1000ms window
    const samplesMv: number[] = new Array(SAMPLE_RATE_HZ);
    const dt = 1 / SAMPLE_RATE_HZ;
    const beatsPerSecond = clampedHr / 60;
    let peakMv = 0;

    for (let i = 0; i < SAMPLE_RATE_HZ; i++) {
      this.elapsedSec += dt;
      this.cyclePhase = (this.cyclePhase + beatsPerSecond * dt) % 1;
      const val = target.leadOff
        ? Math.sin(this.elapsedSec * 12) * 0.03 + (Math.random() - 0.5) * 0.04
        : samplePqrstWave(this.cyclePhase, this.elapsedSec);
      const rounded = Math.round(val * 1000) / 1000;
      samplesMv[i] = rounded;
      if (Math.abs(rounded) > peakMv) {
        peakMv = Math.abs(rounded);
      }
    }

    const packet: TelemetryPacket = {
      deviceId: 'ESP32-KANGAROO-SIM01',
      sequenceNumber: this.sequenceNumber,
      timestamp: now,
      vitals: {
        ecg: {
          samplesMv,
          sampleRateHz: SAMPLE_RATE_HZ,
          leadOff: target.leadOff,
          peakMv: Math.round(peakMv * 100) / 100,
        },
        temperatureC: roundedTemp,
        ambientTempC: Math.round((24.2 + Math.sin(this.sequenceNumber * 0.05) * 0.2) * 10) / 10,
        spo2: clampedSpo2,
        spo2Postductal: clampedSpo2Postductal,
        heartRateBpm: clampedHr,
        plethIntensity: Math.round(plethIntensity * 1000) / 1000,
        perfusionIndex: Math.round((plethIntensity * 4.8) * 100) / 100,
        fingerDetected: true,
      },
      deviceStatus: {
        wifiRssi: Math.round(-44 + Math.sin(this.sequenceNumber * 0.2) * 4),
        batteryLevel: this.currentBattery,
        isOnline: true,
      },
    };

    this.updateStatus({ lastPacketAt: now, state: 'SIMULATING' });
    this.packetListeners.forEach((cb) => cb(packet));
  }
}
