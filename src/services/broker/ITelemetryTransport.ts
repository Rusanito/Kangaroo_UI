import type { TelemetryConnectionStatus, TelemetryPacket } from '@/types/telemetry';

export type PacketListener = (packet: TelemetryPacket) => void;
export type StatusListener = (status: TelemetryConnectionStatus) => void;

export interface ITelemetryTransport {
  start(): void;
  stop(): void;
  onPacket(listener: PacketListener): () => void;
  onStatus(listener: StatusListener): () => void;
  getStatus(): TelemetryConnectionStatus;
}
