import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { api, ApiError, Session } from '@/api';
import { Icon } from '@/icons';
import { useApp, useTheme } from '@/state';
import { Btn, Card, Screen, T } from '@/ui';
import { F } from '@/theme';

type TelegramLogin = { nonce: string; code: string; url: string };
const DEV = process.env.EXPO_PUBLIC_DEV_LOGIN === '1';

export default function Login() {
  const theme = useTheme();
  const { signIn } = useApp();
  const [busy, setBusy] = useState<'apple' | 'tg' | 'dev' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [telegram, setTelegram] = useState<TelegramLogin | null>(null);
  const [appleReady, setAppleReady] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleReady).catch(() => null);
    return () => { alive.current = false; };
  }, []);

  // Botda tasdiqlanguncha har 2 soniyada so‘raladi.
  useEffect(() => {
    if (!telegram) return;
    const timer = setInterval(async () => {
      try {
        const answer = await api.post<{ status: string } & Partial<Session>>('/auth/telegram/poll', { nonce: telegram.nonce, device: Platform.OS });
        if (!alive.current || answer.status === 'pending') return;
        clearInterval(timer);
        setTelegram(null);
        if (answer.status === 'ok' && answer.token && answer.user) await signIn({ token: answer.token, user: answer.user });
        else setError(answer.status === 'rejected' ? 'Kirish botda rad etildi.' : 'Kod eskirdi. Qayta urinib ko‘ring.');
      } catch {
        // Aloqa uzilsa keyingi urinishda qayta so‘raladi.
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [telegram, signIn]);

  const run = async (kind: 'apple' | 'tg' | 'dev', action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (caught) {
      const cancelled = (caught as { code?: string })?.code === 'ERR_REQUEST_CANCELED';
      if (!cancelled) setError(caught instanceof ApiError ? caught.message : 'Kirib bo‘lmadi. Qayta urinib ko‘ring.');
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const withApple = () => run('apple', async () => {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME] });
    if (!credential.identityToken) throw new Error('no token');
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ') || null;
    await signIn(await api.post<Session>('/auth/apple', { identity_token: credential.identityToken, name, device: Platform.OS }));
  });
  const withTelegram = () => run('tg', async () => {
    const started = await api.post<TelegramLogin>('/auth/telegram/start');
    setTelegram(started);
  });
  const withDev = () => run('dev', async () => signIn(await api.post<Session>('/auth/dev', {})));

  return (
    <Screen bottom={24}>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 44, paddingBottom: 10 }}>
        <LinearGradient colors={[theme.logoA, theme.logoB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 92, height: 92, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="logo" size={56} color="#FFFFFF" width={2.2} />
        </LinearGradient>
        <T v="h1" center>Karta nazoratchi</T>
        <T center color={theme.fg2} style={{ maxWidth: 300 }}>Kartadagi kirim va chiqimlar, statistika va do‘stlar bilan umumiy xarajatlar bir joyda.</T>
      </View>

      {telegram ? (
        <Card style={{ gap: 14, alignItems: 'center' }}>
          <T v="cap" color={theme.fg2}>TASDIQLASH KODI</T>
          <T style={{ fontFamily: F.d7, fontSize: 44, lineHeight: 52, letterSpacing: 8 }} color={theme.accent}>{telegram.code}</T>
          <T center color={theme.fg2}>Telegram botni oching. Bot xuddi shu kodni ko‘rsatsa, «Ha, bu men» tugmasini bosing.</T>
          <Btn title="Telegramni ochish" icon="tg" onPress={() => void Linking.openURL(telegram.url)} style={{ alignSelf: 'stretch' }} />
          <Btn kind="ghost" small title="Bekor qilish" onPress={() => setTelegram(null)} />
        </Card>
      ) : (
        <View style={{ gap: 12, marginTop: 8 }}>
          {appleReady && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={theme.dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={18}
              style={{ height: 52 }}
              onPress={withApple}
            />
          )}
          <Btn kind={appleReady ? 'soft' : 'primary'} icon="tg" title="Telegram orqali kirish" busy={busy === 'tg'} onPress={withTelegram} />
          {DEV && <Btn kind="ghost" title="Sinov rejimida kirish" busy={busy === 'dev'} onPress={withDev} testID="dev-login" />}
        </View>
      )}

      {error && <T center color={theme.neg}>{error}</T>}

      <Card hue={theme.accent} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 6 }}>
        <Icon name="shield" size={22} color={theme.accent} />
        <T v="small" color={theme.fg2} style={{ flex: 1 }}>Ilova karta raqami, CVV, PIN yoki SMS kodni hech qachon so‘ramaydi. Kartaning faqat oxirgi 4 raqami saqlanadi.</T>
      </Card>
    </Screen>
  );
}
