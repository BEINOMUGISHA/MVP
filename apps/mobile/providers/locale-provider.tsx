'use client';

import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { getMessage, isReadyAppLocale } from '@webinfo-net/shared';
import type { AppLocale, MessageKey } from '@webinfo-net/shared';
import { convexMutation } from '@/lib/session';

const STORAGE_KEY = 'webinfo.locale';

interface LocaleContextValue {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  t: (key: MessageKey) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>('en');

  useEffect(() => {
    void SecureStore.getItemAsync(STORAGE_KEY).then((stored) => {
      if (isReadyAppLocale(stored)) setLocaleState(stored);
    });
  }, []);

  const setLocale = useCallback((next: AppLocale) => {
    if (!isReadyAppLocale(next)) return;
    setLocaleState(next);
    void SecureStore.setItemAsync(STORAGE_KEY, next);
    void convexMutation('users:updateProfile', { input: { preferredLanguage: next } }).catch(() => {
      // Keep a guest's choice locally; it can sync after sign-in.
    });
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, t: (key) => getMessage(locale, key) }),
    [locale, setLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside LocaleProvider');
  return value;
}
