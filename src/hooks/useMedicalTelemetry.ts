import { useTelemetryContext, type MedicalTelemetryContextValue } from '@/contexts/TelemetryContext';

/**
 * Decoupled clinical telemetry hook (Component 4 interface to Broker, Storage, and Alerts).
 */
export function useMedicalTelemetry(): MedicalTelemetryContextValue {
  return useTelemetryContext();
}
