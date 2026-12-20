import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

const STORAGE_KEY = 'webinfo.image-data-saver';

interface ImagePreferences {
  dataSaver: boolean;
  loaded: boolean;
  setDataSaver: (enabled: boolean) => void;
}

const ImagePreferencesContext = createContext<ImagePreferences | null>(null);

/** A device-local image preference, available to public and workspace screens. */
export function ImagePreferencesProvider({ children }: { children: ReactNode }) {
  const [dataSaver, setDataSaverState] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const storedPreference =
      Platform.OS === 'web'
        ? Promise.resolve(globalThis.localStorage?.getItem(STORAGE_KEY) ?? null)
        : SecureStore.getItemAsync(STORAGE_KEY);
    void storedPreference
      .then((value) => setDataSaverState(value === 'true'))
      .catch(() => {
        // A missing or unavailable preference store leaves normal quality on.
      })
      .finally(() => {
        setLoaded(true);
      });
  }, []);

  const setDataSaver = useCallback((enabled: boolean) => {
    setDataSaverState(enabled);
    const storedPreference =
      Platform.OS === 'web'
        ? Promise.resolve().then(() =>
            globalThis.localStorage?.setItem(STORAGE_KEY, String(enabled)),
          )
        : SecureStore.setItemAsync(STORAGE_KEY, enabled ? 'true' : 'false');
    void storedPreference.catch(() => {
      // The current session still honors the preference if storage is unavailable.
    });
  }, []);

  const value = useMemo(
    () => ({ dataSaver, loaded, setDataSaver }),
    [dataSaver, loaded, setDataSaver],
  );
  return (
    <ImagePreferencesContext.Provider value={value}>{children}</ImagePreferencesContext.Provider>
  );
}

export function useImagePreferences() {
  const value = useContext(ImagePreferencesContext);
  if (!value) throw new Error('useImagePreferences must be used inside ImagePreferencesProvider');
  return value;
}
