import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

export interface OtaCheckResult {
  supported: boolean;
  updateReady: boolean;
  error?: string;
}

export async function checkAndFetchOtaUpdate(): Promise<OtaCheckResult> {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
    return { supported: false, updateReady: false };
  }

  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      return { supported: true, updateReady: false };
    }

    const fetched = await Updates.fetchUpdateAsync();
    return {
      supported: true,
      updateReady: Boolean(fetched.isNew),
    };
  } catch (err) {
    return {
      supported: true,
      updateReady: false,
      error: err instanceof Error ? err.message : 'Gagal memeriksa pembaruan',
    };
  }
}

export async function applyOtaUpdate(): Promise<void> {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
  await Updates.reloadAsync();
}
