import * as SecureStore from 'expo-secure-store';

const PREFIX = 'webinfo.cache.';

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const value = await SecureStore.getItemAsync(PREFIX + key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
}

export async function writeCache<T>(key: string, value: T): Promise<void> {
  try {
    await SecureStore.setItemAsync(PREFIX + key, JSON.stringify(value));
  } catch {
    // The live application remains usable if secure storage is unavailable.
  }
}
