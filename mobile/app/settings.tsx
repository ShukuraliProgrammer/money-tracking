import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { api, ApiError, User } from '@/api';
import { exportCsv } from '@/export';
import { longDate } from '@/format';
import { Icon } from '@/icons';
import { ThemePref, useApp, useTheme } from '@/state';
import { tint } from '@/theme';
import { Avatar, Btn, Card, Divider, Field, Header, Row, Screen, Seg, Sheet, T, Toggle } from '@/ui';

const PLAN_NAME = { free: 'Bepul tarif', month: 'Premium · oylik', year: 'Premium · yillik' };

export default function Settings() {
  const theme = useTheme();
  const router = useRouter();
  const { user, setUser, themePref, setThemePref, hide, setHide, signOut, ask, toast } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  const patch = async (body: Record<string, unknown>) => setUser(await api.patch<User>('/me', body));
  const saveName = async () => {
    setBusy('name');
    setError(null);
    try {
      await patch({ name: name.trim() });
      setEditing(false);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const download = async () => {
    if (!user.premium) return router.push('/premium');
    setBusy('export');
    try {
      await exportCsv();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) router.push('/premium');
      else toast(caught instanceof ApiError ? caught.message : 'Faylni tayyorlab bo‘lmadi.');
    } finally {
      setBusy(null);
    }
  };
  const logout = async () => {
    if (await ask({ title: 'Hisobdan chiqasizmi?', message: 'Ma’lumotlaringiz serverda saqlanib qoladi. Qayta kirsangiz, hammasi joyida bo‘ladi.', ok: 'Chiqish' })) await signOut(true);
  };
  const wipe = async () => {
    const sure = await ask({
      title: 'Hamma ma’lumot o‘chirilsinmi?', danger: true, ok: 'Butunlay o‘chirish',
      message: 'Hisobingiz, kartalar, amallar va izohlar butunlay o‘chadi. Umumiy guruhlarda ismingiz «O‘chirilgan foydalanuvchi» bo‘lib qoladi. Buni qaytarib bo‘lmaydi.',
    });
    if (!sure) return;
    try {
      await api.del('/me');
      await signOut();
    } catch (caught) {
      toast((caught as Error).message);
    }
  };
  const ai = Math.min(user.usage.ai, user.limits.ai_monthly);

  return (
    <Screen>
      <Header title="Sozlamalar" />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={user.name || 'Men'} me size={56} />
        <View style={{ flex: 1 }}>
          <T v="h3" lines={1}>{user.name || 'Ism kiritilmagan'}</T>
          <T v="small" color={theme.fg2} lines={1}>
            {[user.telegram ? (user.username ? `Telegram: @${user.username}` : 'Telegram') : null, user.apple ? 'Apple' : null].filter(Boolean).join(' · ')}
          </T>
        </View>
        <Btn small kind="soft" title="Tahrirlash" onPress={() => { setName(user.name); setError(null); setEditing(true); }} />
      </Card>

      <Card hue={theme.accent} onPress={() => router.push('/premium')} style={{ gap: 12 }} label="Premium">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint(theme.accent, 0.2), alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="crown" size={24} color={theme.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="h3">{PLAN_NAME[user.plan]}</T>
            <T v="small" color={theme.fg2}>{user.premium ? (user.until ? `${longDate(user.until)} gacha faol` : 'Faol') : 'Ovoz, rasm, guruh va kartalar cheksiz'}</T>
          </View>
          <Icon name="chev" size={18} color={theme.accent} width={2} />
        </View>
        {!user.premium && (
          <View style={{ gap: 6 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: tint(theme.accent, 0.18), overflow: 'hidden' }}>
              <View style={{ width: `${(ai / Math.max(1, user.limits.ai_monthly)) * 100}%`, height: '100%', backgroundColor: theme.accent, borderRadius: 3 }} />
            </View>
            <T v="small" color={theme.fg2}>Ovoz va rasm: bu oy {ai}/{user.limits.ai_monthly} ishlatildi</T>
          </View>
        )}
      </Card>

      <Card pad={14} style={{ gap: 4 }}>
        <Row icon="globe" title="Til" sub="O‘zbekcha" hue={theme.hue.inv} />
        <Divider />
        <View style={{ gap: 10, paddingVertical: 8 }}>
          <Row icon="moon" title="Ko‘rinish" hue={theme.hue.p2p} />
          <Seg<ThemePref> value={themePref} onChange={setThemePref} options={[{ key: 'system', label: 'Tizim' }, { key: 'light', label: 'Yorug‘' }, { key: 'dark', label: 'Tungi' }]} />
        </View>
        <Divider />
        <Row icon="eyeoff" title="Summalarni yashirish" hue={theme.hue.bosh} right={<Toggle label="Summalarni yashirish" value={hide} onChange={setHide} />} />
        {user.telegram && (
          <>
            <Divider />
            <Row icon="bell" title="Hisobot eslatmalari" sub="Telegram bot orqali yuboriladi" hue={theme.hue.uy}
              right={<Toggle label="Hisobot eslatmalari" value={user.notifications} onChange={(value) => void patch({ notifications: value }).catch((caught) => toast((caught as Error).message))} />} />
          </>
        )}
      </Card>

      <Card pad={14} style={{ gap: 4 }}>
        <Row icon="wallet" title="Kartalarim" sub={`${user.usage.cards} ta karta`} hue={theme.hue.ovq} onPress={() => router.push('/cards')} />
        <Divider />
        <Row icon="dl" title="Hisobotni yuklab olish" sub={busy === 'export' ? 'Tayyorlanmoqda…' : 'Hamma amallar CSV faylda'} hue={theme.hue.maosh} onPress={download}
          right={user.premium ? undefined : <View style={{ backgroundColor: theme.accentSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}><T v="cap" color={theme.accent}>PREMIUM</T></View>} />
        <Divider />
        <Row icon="shield" title="Maxfiylik" sub="Qanday ma’lumot saqlanadi" hue={theme.hue.qol} onPress={() => router.push('/privacy')} />
      </Card>

      <Card pad={14} style={{ gap: 4 }}>
        <Row icon="out" title="Hisobdan chiqish" hue={theme.fg2} onPress={logout} />
        <Divider />
        <Row icon="trash" title="Ma’lumotlarimni o‘chirish" sub="Hisob va hamma yozuvlar butunlay o‘chadi" danger onPress={wipe} />
      </Card>
      <T v="small" center color={theme.fg3}>Karta nazoratchi · {Constants.expoConfig?.version ?? '1.0.0'}</T>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Profil">
        <Field label="ISM" value={name} onChangeText={setName} maxLength={64} autoFocus placeholder="Ismingiz" />
        {error && <T color={theme.neg}>{error}</T>}
        <Btn title="Saqlash" busy={busy === 'name'} disabled={!name.trim()} onPress={saveName} />
      </Sheet>
    </Screen>
  );
}
