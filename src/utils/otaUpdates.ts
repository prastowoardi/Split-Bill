import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import appConfig from '../../app.json';

export interface OtaCheckResult {
  supported: boolean;
  updateReady: boolean;
  error?: string;
}

export interface OtaStatusInfo {
  appVersion: string;
  isOtaEnabled: boolean;
  channel: string | null;
  updateIdShort: string | null;
  isEmbedded: boolean;
}

export function getOtaStatusInfo(): OtaStatusInfo {
  const appVersion = appConfig.expo?.version ?? '1.0.0';
  const isOtaEnabled = Platform.OS !== 'web' && !__DEV__ && Boolean(Updates.isEnabled);
  return {
    appVersion,
    isOtaEnabled,
    channel: Updates.channel ?? null,
    updateIdShort: Updates.updateId ? Updates.updateId.slice(0, 8) : null,
    isEmbedded: Boolean(Updates.isEmbeddedLaunch),
  };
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
