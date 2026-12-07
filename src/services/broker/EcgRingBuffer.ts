/**
 * Lock-free style high-throughput ring buffer that smooths 1000ms telemetry bursts
 * (e.g., 60 ECG samples per packet) into steady 60 FPS oscilloscope sweep frames.
 */
export class EcgRingBuffer {
  private queue: number[] = [];
  private sampleRateHz = 60;
  private lastSample = 0;
  private leadOff = false;

  pushBatch(samples: number[], sampleRateHz: number, leadOff: boolean): void {
    this.leadOff = leadOff;
    if (sampleRateHz > 0) {
      this.sampleRateHz = sampleRateHz;
    }
    if (leadOff || samples.length === 0) {
      // Push low-amplitude lead-off flatline noise
      for (let i = 0; i < 60; i++) {
        this.queue.push((Math.random() - 0.5) * 0.04);
      }
    } else {
      for (let i = 0; i < samples.length; i++) {
        this.queue.push(samples[i]);
      }
    }

    // Prevent unbounded latency drift if app was backgrounded
    const maxQueued = Math.max(180, this.sampleRateHz * 3);
    if (this.queue.length > maxQueued) {
      this.queue.splice(0, this.queue.length - this.sampleRateHz);
    }
  }

  /**
   * Pops the exact number of samples corresponding to elapsed frame ms (16.6ms @ 60fps).
   */
  consumeForFrame(elapsedMs: number): number[] {
    const safeElapsed = Math.min(80, Math.max(4, elapsedMs));
    const desiredCount = Math.max(1, Math.round((this.sampleRateHz * safeElapsed) / 1000));
    const available = this.queue.length;

    if (available === 0) {
      return [];
    }

    const take = Math.min(available, desiredCount);
    const out = this.queue.splice(0, take);
    if (out.length > 0) {
      this.lastSample = out[out.length - 1];
    }
    return out;
  }

  getLastSample(): number {
    return this.lastSample;
  }

  isLeadOff(): boolean {
    return this.leadOff;
  }

  clear(): void {
    this.queue = [];
    this.lastSample = 0;
    this.leadOff = false;
  }
}
