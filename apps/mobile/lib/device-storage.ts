import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Read a non-sensitive device preference or cache entry. */
export async function getDeviceItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  return SecureStore.getItemAsync(key);
}

/** Store a non-sensitive device preference or cache entry. */
export async function setDeviceItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Browser storage can be disabled; the in-memory setting still applies.
    }
    return;
  }

  await SecureStore.setItemAsync(key, value);
}

/** Remove a non-sensitive device preference or cache entry. */
export async function deleteDeviceItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // A missing browser store is already equivalent to an empty value.
    }
    return;
  }

  await SecureStore.deleteItemAsync(key);
}
