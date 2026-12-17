import * as React from 'react';
import { AppState, ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import {
  activateDownloadedUpdate,
  canRunOTAUpdates,
  checkAndDownloadUpdate,
} from '@/lib/ota-updates';
import type { OTAStatus } from '@/lib/ota-updates';
import { OTA_RETRY_COOLDOWN_MS, shouldCheckOTA } from '@/lib/ota-update-policy';

interface UpdateContextValue {
  status: OTAStatus;
  retry: () => void;
}

const UpdateContext = React.createContext<UpdateContextValue | null>(null);

export function useOTAUpdate() {
  const context = React.useContext(UpdateContext);
  return context;
}

export function UpdateProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<OTAStatus>('idle');
  const [dismissed, setDismissed] = React.useState(false);
  const [reloading, setReloading] = React.useState(false);
  const lastCheckAt = React.useRef<number | null>(null);
  const retryAt = React.useRef<number | null>(null);
  const checking = React.useRef(false);

  const checkForUpdate = React.useCallback(async (force = false) => {
    if (!canRunOTAUpdates() || checking.current) return;

    const now = Date.now();
    if (!force && !shouldCheckOTA(lastCheckAt.current, now)) return;
    if (retryAt.current !== null && now - retryAt.current < OTA_RETRY_COOLDOWN_MS) return;

    checking.current = true;
    retryAt.current = null;
    setStatus('checking');

    try {
      lastCheckAt.current = now;
      setStatus('downloading');
      const result = await checkAndDownloadUpdate();

      if (result.status === 'downloaded') {
        setStatus('ready');
        setDismissed(false);
      } else {
        setStatus('idle');
      }
    } catch {
      retryAt.current = Date.now();
      setStatus('error');
    } finally {
      checking.current = false;
    }
  }, []);

  React.useEffect(() => {
    if (!canRunOTAUpdates()) return;

    const timer = setTimeout(() => {
      void checkForUpdate(false);
    }, 5000);

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void checkForUpdate(false);
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [checkForUpdate]);

  const retry = React.useCallback(() => {
    retryAt.current = null;
    setDismissed(false);
    void checkForUpdate(true);
  }, [checkForUpdate]);

  const reload = React.useCallback(async () => {
    if (reloading) return;
    setReloading(true);

    try {
      await activateDownloadedUpdate();
    } catch {
      setStatus('error');
      setReloading(false);
    }
  }, [reloading]);

  const showReady = status === 'ready' && !dismissed;
  const showError = status === 'error' && !dismissed;

  const value = React.useMemo(() => ({ status, retry }), [status, retry]);

  return (
    <UpdateContext.Provider value={value}>
      {children}
      {showReady || showError ? (
        <View className="absolute bottom-6 left-4 right-4 z-50">
          <Card className="rounded-xl">
            <CardContent className="gap-3 p-3">
              {showReady ? (
                <>
                  <View className="flex-row items-center gap-3">
                    <ActivityIndicator color="#123B31" size="small" />
                    <Text className="flex-1 font-medium">
                      A new version of WEB INFO-NET is ready.
                    </Text>
                  </View>
                  <View className="flex-row justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={reloading}
                      onPress={() => setDismissed(true)}
                    >
                      <Text className="text-sm font-medium">Restart Later</Text>
                    </Button>
                    <Button size="sm" disabled={reloading} onPress={() => void reload()}>
                      <Text className="text-sm font-medium text-white">Update Now</Text>
                    </Button>
                  </View>
                </>
              ) : (
                <>
                  <Text className="text-sm font-medium">The update could not be downloaded.</Text>
                  <View className="flex-row justify-end gap-2">
                    <Button variant="ghost" size="sm" onPress={() => setDismissed(true)}>
                      <Text className="text-sm font-medium">Continue</Text>
                    </Button>
                    <Button size="sm" onPress={retry}>
                      <Text className="text-sm font-medium text-white">Retry</Text>
                    </Button>
                  </View>
                </>
              )}
            </CardContent>
          </Card>
        </View>
      ) : null}
    </UpdateContext.Provider>
  );
}
