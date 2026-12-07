import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_SETTINGS } from '@/constants/clinicalProfiles';
import type { AppSettings } from '@/types/settings';

const SETTINGS_STORAGE_KEY = '@kangaroo_monitor/settings_v1';

export const SettingsRepository = {
  async load(): Promise<AppSettings> {
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) {
        return DEFAULT_SETTINGS;
      }
      const parsed = JSON.parse(raw) as Partial<AppSettings> & {
        clinicalProfile?: string;
      };
      const storedProfile = parsed.clinicalProfile;
      const clinicalProfile =
        storedProfile === 'CUSTOM' || storedProfile === 'KANGAROO_NEONATAL'
          ? storedProfile
          : 'KANGAROO_NEONATAL';
      const keepStoredThresholds =
        storedProfile === 'CUSTOM' || storedProfile === 'KANGAROO_NEONATAL';

      const settings: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        clinicalProfile,
        thresholds: keepStoredThresholds
          ? {
              temperature: {
                ...DEFAULT_SETTINGS.thresholds.temperature,
                ...parsed.thresholds?.temperature,
              },
              spo2: {
                ...DEFAULT_SETTINGS.thresholds.spo2,
                ...parsed.thresholds?.spo2,
              },
              heartRate: {
                ...DEFAULT_SETTINGS.thresholds.heartRate,
                ...parsed.thresholds?.heartRate,
              },
            }
          : DEFAULT_SETTINGS.thresholds,
      };

      if (!keepStoredThresholds) {
        await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      }

      return settings;
    } catch {
      return DEFAULT_SETTINGS;
    }
  },

  async save(settings: AppSettings): Promise<void> {
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  },

  async reset(): Promise<AppSettings> {
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
    return DEFAULT_SETTINGS;
  },
};
