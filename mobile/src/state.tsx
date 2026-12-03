import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';

import { api, ApiError, Session, setToken, setUnauthorizedHandler, tokenStore, User } from './api';
import { dark, light, Theme } from './theme';

export type ThemePref = 'system' | 'light' | 'dark';
type Dialog = { title: string; message?: string; ok?: string; cancel?: string | null; danger?: boolean };
type AppState = {
  ready: boolean;
  user: User | null;
  theme: Theme;
  themePref: ThemePref;
  hide: boolean;
  version: number;
  dialog: (Dialog & { resolve: (ok: boolean) => void }) | null;
  toastText: string | null;
  signIn: (session: Session) => Promise<void>;
  signOut: (remote?: boolean) => Promise<void>;
  setUser: (user: User) => void;
  reloadUser: () => Promise<void>;
  setThemePref: (pref: ThemePref) => void;
  setHide: (hide: boolean) => void;
  /** Ma’lumot o‘zgarganda chaqiriladi: ochiq ekranlar qayta yuklanadi. */
  bump: () => void;
  ask: (dialog: Dialog) => Promise<boolean>;
  toast: (text: string) => void;
};

const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);
export const useTheme = () => useContext(Ctx).theme;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [themePref, setPref] = useState<ThemePref>('system');
  const [hide, setHideState] = useState(false);
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<AppState['dialog']>(null);
  const [toastText, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const signOut = useCallback(async (remote = false) => {
    if (remote) await api.post('/auth/logout').catch(() => null);
    setToken(null);
    await tokenStore.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    (async () => {
      const [[, pref], [, hidden]] = await AsyncStorage.multiGet(['theme', 'hide']).catch(() => [[, null], [, null]] as const);
      if (pref === 'light' || pref === 'dark') setPref(pref);
      setHideState(hidden === '1');
      const saved = await tokenStore.get().catch(() => null);
      if (saved) {
        setToken(saved);
        try {
          setUser(await api.get<User>('/me'));
        } catch (error) {
          // Aloqa bo‘lmasa sessiya saqlanib qoladi; kalit yaroqsiz bo‘lsagina chiqariladi.
          if (!(error instanceof ApiError && error.status === 0)) await signOut();
        }
      }
      setReady(true);
    })();
  }, [signOut]);

  const value = useMemo<AppState>(() => ({
    ready, user, themePref, hide, version, dialog, toastText,
    theme: (themePref === 'system' ? scheme : themePref) === 'dark' ? dark : light,
    signIn: async (session) => {
      setToken(session.token);
      await tokenStore.set(session.token);
      setUser(session.user);
    },
    signOut,
    setUser,
    reloadUser: async () => setUser(await api.get<User>('/me')),
    setThemePref: (pref) => { setPref(pref); void AsyncStorage.setItem('theme', pref); },
    setHide: (next) => { setHideState(next); void AsyncStorage.setItem('hide', next ? '1' : '0'); },
    bump: () => {
      setVersion((n) => n + 1);
      // Tarif chegaralari (guruh, karta, AI) ham yangilanib turadi.
      void api.get<User>('/me').then(setUser).catch(() => null);
    },
    ask: (next) => new Promise<boolean>((resolve) => setDialog({ ...next, resolve: (ok) => { setDialog(null); resolve(ok); } })),
    toast: (text) => {
      setToast(text);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 2600);
    },
  }), [ready, user, themePref, hide, version, dialog, toastText, scheme, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Serverdan ma’lumot yuklaydi; ekran ochilganda va ma’lumot o‘zgarganda yangilaydi. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const { version } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const run = ++latest.current;
    setLoading(true);
    try {
      const result = await load();
      if (run === latest.current) { setData(result); setError(null); }
    } catch (caught) {
      if (run === latest.current) setError(caught instanceof ApiError ? caught : new ApiError(0, 'error', 'Xato yuz berdi.'));
    } finally {
      if (run === latest.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { data, error, loading, reload, setData };
}

/** Xatoni foydalanuvchiga ko‘rsatadi; Premium chegarasi bo‘lsa tarif sahifasini taklif qiladi. */
export function useFail() {
  const { ask, toast } = useApp();
  return useCallback(async (error: unknown, openPremium?: () => void) => {
    if (error instanceof ApiError && error.status === 402 && openPremium) {
      if (await ask({ title: 'Premium kerak', message: error.message, ok: 'Tariflarni ko‘rish', cancel: 'Keyinroq' })) openPremium();
      return;
    }
    toast(error instanceof ApiError ? error.message : 'Xato yuz berdi. Qayta urining.');
  }, [ask, toast]);
}
