import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { getDeviceItem, setDeviceItem } from '@/lib/device-storage';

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
    void getDeviceItem(STORAGE_KEY)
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
    void setDeviceItem(STORAGE_KEY, enabled ? 'true' : 'false').catch(() => {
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
