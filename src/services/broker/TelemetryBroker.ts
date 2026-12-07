import { DEFAULT_WS_URL } from '@/constants/clinicalProfiles';
import type {
  SimulationScenario,
  TelemetryConnectionStatus,
  TelemetryMode,
} from '@/types/telemetry';
import { EcgRingBuffer } from './EcgRingBuffer';
import type { ITelemetryTransport, PacketListener, StatusListener } from './ITelemetryTransport';
import { SimulationTransport } from './SimulationTransport';
import { WebSocketTransport } from './WebSocketTransport';

/**
 * Component 1: Telemetry Broker
 * Decouples incoming ESP32 WebSocket / Simulation streams from Storage, Alerting, and UI consumers.
 */
class TelemetryBrokerImpl {
  private mode: TelemetryMode = 'SIMULATION';
  private simTransport = new SimulationTransport();
  private wsTransport = new WebSocketTransport(DEFAULT_WS_URL);
  private activeTransport: ITelemetryTransport;

  private packetListeners = new Set<PacketListener>();
  private statusListeners = new Set<StatusListener>();
  private unsubTransportPacket: (() => void) | null = null;
  private unsubTransportStatus: (() => void) | null = null;
  private started = false;

  readonly ecgBuffer = new EcgRingBuffer();

  constructor() {
    this.activeTransport = this.simTransport;
  }

  start(initialMode: TelemetryMode, wsUrl: string): void {
    this.wsTransport.setUrl(wsUrl);
    if (this.started && this.mode === initialMode) {
      return;
    }
    this.started = true;
    this.switchMode(initialMode);
  }

  stop(): void {
    this.started = false;
    this.detachActiveTransport();
    this.activeTransport.stop();
    this.ecgBuffer.clear();
  }

  switchMode(nextMode: TelemetryMode): void {
    this.detachActiveTransport();
    this.activeTransport.stop();
    this.ecgBuffer.clear();

    this.mode = nextMode;
    this.activeTransport = nextMode === 'SIMULATION' ? this.simTransport : this.wsTransport;

    this.unsubTransportPacket = this.activeTransport.onPacket((packet) => {
      this.ecgBuffer.pushBatch(
        packet.vitals.ecg.samplesMv,
        packet.vitals.ecg.sampleRateHz,
        packet.vitals.ecg.leadOff
      );
      this.packetListeners.forEach((cb) => cb(packet));
    });

    this.unsubTransportStatus = this.activeTransport.onStatus((status) => {
      this.statusListeners.forEach((cb) => cb(status));
    });

    if (this.started) {
      this.activeTransport.start();
    }
  }

  setWsUrl(url: string): void {
    this.wsTransport.setUrl(url);
  }

  setSimulationScenario(scenario: SimulationScenario): void {
    this.simTransport.setScenario(scenario);
  }

  getSimulationScenario(): SimulationScenario {
    return this.simTransport.getScenario();
  }

  setSimulationBaselines(hrBpm: number, tempC: number): void {
    this.simTransport.setNormalBaselines(hrBpm, tempC);
  }

  getMode(): TelemetryMode {
    return this.mode;
  }

  getStatus(): TelemetryConnectionStatus {
    return this.activeTransport.getStatus();
  }

  subscribePackets(listener: PacketListener): () => void {
    this.packetListeners.add(listener);
    return () => this.packetListeners.delete(listener);
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.activeTransport.getStatus());
    return () => this.statusListeners.delete(listener);
  }

  private detachActiveTransport(): void {
    if (this.unsubTransportPacket) {
      this.unsubTransportPacket();
      this.unsubTransportPacket = null;
    }
    if (this.unsubTransportStatus) {
      this.unsubTransportStatus();
      this.unsubTransportStatus = null;
    }
  }
}

export const TelemetryBroker = new TelemetryBrokerImpl();
