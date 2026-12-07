import type { ActiveAlert, AlertParameter, AlertSeverity } from '@/types/alerts';
import type { VitalThresholds } from '@/types/settings';
import type { TelemetryPacket } from '@/types/telemetry';
import type { NewAlertLogEntry } from '@/services/storage/TelemetryStorageService';

const ALERT_PERSIST_COOLDOWN_MS = 8000;

export interface EvaluationResult {
  activeAlerts: ActiveAlert[];
  newLogsToPersist: NewAlertLogEntry[];
  hasCritical: boolean;
  evaluateDurationMs: number;
}

export class AlertEvaluator {
  private lastLoggedByKey = new Map<string, number>();

  evaluate(packet: TelemetryPacket, thresholds: VitalThresholds): EvaluationResult {
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const now = packet.timestamp || Date.now();
    const activeAlerts: ActiveAlert[] = [];
    const newLogsToPersist: NewAlertLogEntry[] = [];

    const pushAlert = (
      parameter: AlertParameter,
      severity: AlertSeverity,
      title: string,
      message: string,
      measuredValue: number | null,
      unit: string,
      thresholdRule: string,
      subKey?: string
    ) => {
      const keySuffix = subKey ? `_${subKey}` : '';
      const uid = `${parameter}${keySuffix}_${severity}_${packet.sequenceNumber}_${now}`;
      activeAlerts.push({
        id: `${parameter}${keySuffix}_${severity}`,
        parameter,
        severity,
        title,
        message,
        measuredValue,
        unit,
        thresholdRule,
        triggeredAt: now,
      });

      const cooldownKey = `${parameter}${keySuffix}:${severity}`;
      const lastPersistedAt = this.lastLoggedByKey.get(cooldownKey) ?? 0;
      if (now - lastPersistedAt >= ALERT_PERSIST_COOLDOWN_MS) {
        this.lastLoggedByKey.set(cooldownKey, now);
        newLogsToPersist.push({
          alertUid: uid,
          timestamp: now,
          deviceId: packet.deviceId,
          sequenceNumber: packet.sequenceNumber,
          parameter,
          severity,
          measuredValue,
          thresholdRule,
          message,
        });
      }
    };

    const { vitals } = packet;

    // 1. AD8232 ECG Lead-Off
    if (vitals.ecg.leadOff) {
      pushAlert(
        'ECG',
        'CRITICAL',
        'Electrodo ECG Desconectado',
        'El sensor AD8232 reporta pérdida de contacto (LO+/LO-). Verifique los electrodos.',
        null,
        'mV',
        'AD8232 Lead-Off == true'
      );
    }

    // 2. MLX90614 Temperatura Corporal
    const temp = vitals.temperatureC;
    const tLim = thresholds.temperature;
    if (temp <= tLim.criticalLow) {
      pushAlert(
        'TEMPERATURE',
        'CRITICAL',
        'Hipotermia Crítica',
        `Temperatura corporal ${temp.toFixed(1)} °C por debajo del límite crítico (${tLim.criticalLow.toFixed(1)} °C).`,
        temp,
        '°C',
        `<= ${tLim.criticalLow.toFixed(1)} °C`
      );
    } else if (temp >= tLim.criticalHigh) {
      pushAlert(
        'TEMPERATURE',
        'CRITICAL',
        'Hipertermia Crítica',
        `Temperatura corporal ${temp.toFixed(1)} °C supera el límite crítico (${tLim.criticalHigh.toFixed(1)} °C).`,
        temp,
        '°C',
        `>= ${tLim.criticalHigh.toFixed(1)} °C`
      );
    } else if (temp <= tLim.warningLow) {
      pushAlert(
        'TEMPERATURE',
        'WARNING',
        'Temperatura Baja',
        `Temperatura ${temp.toFixed(1)} °C en rango preventivo bajo (≤ ${tLim.warningLow.toFixed(1)} °C).`,
        temp,
        '°C',
        `<= ${tLim.warningLow.toFixed(1)} °C`
      );
    } else if (temp >= tLim.warningHigh) {
      pushAlert(
        'TEMPERATURE',
        'WARNING',
        'Febrícula / Temperatura Alta',
        `Temperatura ${temp.toFixed(1)} °C supera el umbral de advertencia (${tLim.warningHigh.toFixed(1)} °C).`,
        temp,
        '°C',
        `>= ${tLim.warningHigh.toFixed(1)} °C`
      );
    }

    // 3. MAX30102 Saturación de Oxígeno (SpO2 Preductal y Postductal)
    const spo2 = vitals.spo2;
    const spo2Post = vitals.spo2Postductal ?? spo2;
    const minSpo2 = Math.min(spo2, spo2Post);
    const ductalDiff = Math.round(Math.abs(spo2 - spo2Post) * 10) / 10;
    const sLim = thresholds.spo2;

    if (!vitals.fingerDetected) {
      pushAlert(
        'SPO2',
        'WARNING',
        'Sonda MAX30102 sin contacto',
        'No se detecta pulso/dedo en el sensor óptico MAX30102.',
        spo2,
        '%',
        'fingerDetected == false'
      );
    } else {
      if (minSpo2 <= sLim.criticalLow) {
        const origen = spo2 <= spo2Post ? 'Preductal' : 'Postductal';
        pushAlert(
          'SPO2',
          'CRITICAL',
          `Hipoxemia Crítica (SpO₂ ${origen})`,
          `Saturación ${origen} en ${minSpo2.toFixed(0)}% (crítico ≤ ${sLim.criticalLow}%).`,
          minSpo2,
          '%',
          `<= ${sLim.criticalLow}%`
        );
      } else if (minSpo2 <= sLim.warningLow) {
        const origen = spo2 <= spo2Post ? 'Preductal' : 'Postductal';
        pushAlert(
          'SPO2',
          'WARNING',
          `Desaturación Preventiva (${origen})`,
          `Saturación ${origen} descendió a ${minSpo2.toFixed(0)}% (umbral ≤ ${sLim.warningLow}%).`,
          minSpo2,
          '%',
          `<= ${sLim.warningLow}%`
        );
      }

      if (ductalDiff > 3) {
        pushAlert(
          'SPO2',
          'CRITICAL',
          'Diferencia SpO₂ Pre/Postductal (> 3%)',
          `Diferencia entre Preductal (${spo2.toFixed(0)}%) y Postductal (${spo2Post.toFixed(0)}%) es de ${ductalDiff.toFixed(1)}% (> 3%).`,
          ductalDiff,
          '%',
          '|Pre - Post| > 3%',
          'DUCTAL_DIFF'
        );
      }
    }

    // 4. MAX30102 Frecuencia Cardíaca (BPM)
    const hr = vitals.heartRateBpm;
    const hLim = thresholds.heartRate;
    if (vitals.fingerDetected) {
      if (hr <= hLim.criticalLow) {
        pushAlert(
          'HEART_RATE',
          'CRITICAL',
          'Bradicardia Crítica',
          `Frecuencia cardíaca en ${hr.toFixed(0)} BPM (crítico ≤ ${hLim.criticalLow} BPM).`,
          hr,
          'BPM',
          `<= ${hLim.criticalLow} BPM`
        );
      } else if (hr >= hLim.criticalHigh) {
        pushAlert(
          'HEART_RATE',
          'CRITICAL',
          'Taquicardia Crítica',
          `Frecuencia cardíaca en ${hr.toFixed(0)} BPM (crítico ≥ ${hLim.criticalHigh} BPM).`,
          hr,
          'BPM',
          `>= ${hLim.criticalHigh} BPM`
        );
      } else if (hr <= hLim.warningLow) {
        pushAlert(
          'HEART_RATE',
          'WARNING',
          'Pulso Bajo (Bradicardia Leve)',
          `Frecuencia cardíaca en ${hr.toFixed(0)} BPM (≤ ${hLim.warningLow} BPM).`,
          hr,
          'BPM',
          `<= ${hLim.warningLow} BPM`
        );
      } else if (hr >= hLim.warningHigh) {
        pushAlert(
          'HEART_RATE',
          'WARNING',
          'Pulso Elevado (Taquicardia Leve)',
          `Frecuencia cardíaca en ${hr.toFixed(0)} BPM (≥ ${hLim.warningHigh} BPM).`,
          hr,
          'BPM',
          `>= ${hLim.warningHigh} BPM`
        );
      }
    }

    const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const hasCritical = activeAlerts.some((a) => a.severity === 'CRITICAL');

    return {
      activeAlerts,
      newLogsToPersist,
      hasCritical,
      evaluateDurationMs: Math.max(0.01, Math.round((endMs - startMs) * 100) / 100),
    };
  }

  resetCooldowns(): void {
    this.lastLoggedByKey.clear();
  }
}
