import * as Updates from 'expo-updates';

export type OTAStatus = 'idle' | 'checking' | 'downloading' | 'ready' | 'error';

export function canRunOTAUpdates(): boolean {
  return !__DEV__ && Updates.isEnabled;
}

export async function checkAndDownloadUpdate(): Promise<{
  status: 'current' | 'downloaded';
}> {
  if (!canRunOTAUpdates()) return { status: 'current' };

  const result = await Updates.checkForUpdateAsync();
  if (!result.isAvailable) return { status: 'current' };

  const downloaded = await Updates.fetchUpdateAsync();
  if (!downloaded.isNew) return { status: 'current' };

  return { status: 'downloaded' };
}

export async function activateDownloadedUpdate(): Promise<void> {
  if (!canRunOTAUpdates()) return;
  await Updates.reloadAsync();
}
