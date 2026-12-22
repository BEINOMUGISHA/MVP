import { getDeviceItem, setDeviceItem } from './device-storage';

const PREFIX = 'webinfo.cache.';

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const value = await getDeviceItem(PREFIX + key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
}

export async function writeCache<T>(key: string, value: T): Promise<void> {
  try {
    await setDeviceItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // The live application remains usable if secure storage is unavailable.
  }
}
