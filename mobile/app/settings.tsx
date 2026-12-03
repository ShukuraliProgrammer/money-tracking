import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { api, ApiError, User } from '@/api';
import { exportCsv } from '@/export';
import { longDate } from '@/format';
import { Icon } from '@/icons';
import { useSheets } from '@/sheets';
import { ThemePref, useApp, useTheme } from '@/state';
import { F } from '@/theme';
import { Av, Btn, HeadDetail, Ic, LinkBtn, Panel, Row, Screen, SecH, Seg, Stack, Sw, T, Tag, TCard, TcFoot, TcHead, Track } from '@/ui';

export default function Settings() {
  const theme = useTheme();
  const router = useRouter();
  const { show } = useSheets();
  const { user, setUser, themePref, setThemePref, hide, setHide, signOut, ask, toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const notify = async () => {
    try {
      setUser(await api.patch<User>('/me', { notifications: !user.notifications }));
    } catch (caught) {
      toast((caught as Error).message);
    }
  };
  const download = async () => {
    if (!user.premium) return router.push('/premium');
    if (busy) return;
    setBusy(true);
    try {
      await exportCsv();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) router.push('/premium');
      else toast(caught instanceof ApiError ? caught.message : 'Faylni tayyorlab bo‘lmadi.');
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    if (await ask({ title: 'Hisobdan chiqasizmi?', message: 'Ma’lumotlaringiz saqlanib qoladi. Qayta kirsangiz, hammasi joyida bo‘ladi.', ok: 'Chiqish' })) await signOut(true);
  };
  const chev = <Icon name="chev" size={20} color={theme.fg3} width={1.8} />;
  const used = user.usage.ai, limit = user.limits.ai_monthly;

  return (
    <Screen deep header={<HeadDetail title="Sozlamalar" />}>
      <Stack gap={16}>
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Av name={user.name} me size={58} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ fontFamily: F.d6, fontSize: 19, color: theme.fg }}>{user.name}</Text>
            <T v="hint" lines={1}>{user.username ? `@${user.username}` : user.apple ? 'Apple orqali kirilgan' : 'Telegram orqali kirilgan'}</T>
            <Tag warn={user.premium} quiet={!user.premium}>{user.premium ? 'Premium' : 'Bepul tarif'}</Tag>
          </View>
          <LinkBtn title="Tahrirlash" onPress={() => show({ kind: 'profile' })} />
        </Panel>

        <TCard hue={theme.warn}>
          <TcHead icon="crown" hue={theme.warn} onPress={() => router.push('/premium')} right={chev}
            title={user.premium ? 'Premium faol' : 'Premium'}
            sub={user.premium ? `${user.plan === 'year' ? 'Yillik' : 'Oylik'} tarif${user.until ? ` · ${longDate(user.until)} gacha` : ''}` : 'Ovoz, rasm, guruh va kartalar cheksiz'} />
          {!user.premium && (
            <>
              <View>
                <Track onCard hue={theme.warn} pct={limit ? (used / limit) * 100 : 0} />
                <TcFoot left="Ovoz va rasm bilan qo‘shish" right={`${used} / ${limit} · bu oy`} />
              </View>
              <Btn kind="hue" hue={theme.warn} size="md" title="Premiumga o‘tish" onPress={() => router.push('/premium')} />
            </>
          )}
        </TCard>

        <View>
          <SecH title="Ilova" />
          <Panel list>
            <Row left={<Ic icon="globe" hue={theme.hue.inv} />} title="Til" onPress={() => show({ kind: 'lang' })} chev right={<T v="sub">O‘zbekcha</T>} />
            <Row left={<Ic icon="moon" hue={theme.hue.uy} />} title="Ko‘rinish" />
            <View style={{ paddingBottom: 10 }}>
              <Seg<ThemePref> wide value={themePref} onChange={setThemePref} options={[{ key: 'system', label: 'Tizim' }, { key: 'light', label: 'Yorug‘' }, { key: 'dark', label: 'Tungi' }]} />
            </View>
            <Row left={<Ic icon="eye" hue={theme.hue.p2p} />} title="Summalarni yashirish" sub="Ekranda summalar xira ko‘rinadi" role="switch" checked={hide}
              onPress={() => setHide(!hide)} right={<Sw on={hide} />} />
            <Row left={<Ic icon="bell" hue={theme.hue.ovq} />} title="Eslatmalar" sub="Izohsiz amallar haqida eslatadi" role="switch" checked={user.notifications}
              onPress={() => void notify()} right={<Sw on={user.notifications} />} />
          </Panel>
        </View>

        <View>
          <SecH title="Ma’lumotlar" />
          <Panel list>
            <Row left={<Ic icon="wallet" />} title="Kartalarim" sub={`${user.usage.cards} ta karta · faqat oxirgi 4 raqam`} chev onPress={() => show({ kind: 'cards' })} testID="cards-row" />
            <Row left={<Ic icon="dl" hue={theme.hue.qol} />} title="Hisobotni yuklab olish" sub="Excel uchun jadval" chev onPress={() => void download()}
              right={user.premium ? undefined : <Tag warn>Premium</Tag>} />
            <Row left={<Ic icon="shield" hue={theme.hue.maosh} />} title="Maxfiylik" sub="Ilova nimani so‘ramaydi" chev onPress={() => show({ kind: 'privacy' })} />
            <Row left={<Ic icon="trash" hue={theme.neg} />} title="Ma’lumotlarimni o‘chirish" sub="Hammasi butunlay o‘chadi" chev onPress={() => show({ kind: 'wipe' })} />
            <Row left={<Ic icon="out" hue={theme.hue.bosh} />} title="Hisobdan chiqish" chev onPress={() => void logout()} />
          </Panel>
        </View>
        <T v="s" center color={theme.fg3}>Karta nazoratchi · 1.0</T>
      </Stack>
    </Screen>
  );
}
