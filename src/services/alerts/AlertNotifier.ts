import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import type { AlertSeverity } from '@/types/alerts';

const HAPTIC_CRITICAL_THROTTLE_MS = 2800;
const HAPTIC_WARNING_THROTTLE_MS = 6000;
const AUDIO_CRITICAL_THROTTLE_MS = 3200;

/**
 * Generates a crisp 260ms dual-tone clinical alarm WAV (880Hz + 1320Hz) in memory
 * so the app needs zero external sound assets and runs 100% offline in Expo Go.
 */
function buildClinicalChimeWavBytes(): Uint8Array {
  const sampleRate = 22050;
  const durationSec = 0.26;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.015);
    const release = Math.min(1, (durationSec - t) / 0.06);
    const env = attack * release;
    const tone = i < numSamples * 0.45 ? 880 : 1174.66;
    const sample = Math.sin(2 * Math.PI * tone * t) * 0.42 * env;
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), true);
  }

  return new Uint8Array(buffer);
}

class AlertNotifierImpl {
  private lastHapticAt = 0;
  private lastAudioAt = 0;
  private player: AudioPlayer | null = null;
  private audioInitPromise: Promise<void> | null = null;

  private async ensureAudioReady(): Promise<void> {
    if (Platform.OS === 'web') return;
    if (this.player) return;
    if (!this.audioInitPromise) {
      this.audioInitPromise = (async () => {
        try {
          await setAudioModeAsync({
            playsInSilentMode: true,
            interruptionMode: 'mixWithOthers',
          });
          const wavFile = new File(Paths.cache, 'kangaroo_clinical_alarm.wav');
          if (!wavFile.exists) {
            wavFile.create({ overwrite: true });
            await wavFile.write(buildClinicalChimeWavBytes());
          }
          this.player = createAudioPlayer({ uri: wavFile.uri });
          this.player.volume = 0.85;
        } catch {
          this.player = null;
        }
      })();
    }
    await this.audioInitPromise;
  }

  async notify(
    highestSeverity: AlertSeverity,
    options: { hapticsEnabled: boolean; audioEnabled: boolean }
  ): Promise<void> {
    const now = Date.now();

    if (options.hapticsEnabled && Platform.OS !== 'web') {
      const throttle =
        highestSeverity === 'CRITICAL' ? HAPTIC_CRITICAL_THROTTLE_MS : HAPTIC_WARNING_THROTTLE_MS;
      if (now - this.lastHapticAt >= throttle) {
        this.lastHapticAt = now;
        try {
          if (highestSeverity === 'CRITICAL') {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            setTimeout(() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            }, 170);
          } else {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          }
        } catch {
          // Ignore unsupported haptic engines
        }
      }
    }

    if (options.audioEnabled && highestSeverity === 'CRITICAL' && Platform.OS !== 'web') {
      if (now - this.lastAudioAt >= AUDIO_CRITICAL_THROTTLE_MS) {
        this.lastAudioAt = now;
        try {
          await this.ensureAudioReady();
          if (this.player) {
            await this.player.seekTo(0);
            this.player.play();
          }
        } catch {
          // Non-fatal audio playback fallback
        }
      }
    }
  }

  async triggerTestFeedback(): Promise<void> {
    await this.notify('CRITICAL', { hapticsEnabled: true, audioEnabled: true });
  }
}

export const AlertNotifier = new AlertNotifierImpl();
