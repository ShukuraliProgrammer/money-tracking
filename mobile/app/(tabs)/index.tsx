import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api, Category, Summary, Tx } from '@/api';
import { Icon } from '@/icons';
import { useApp, useLoad, useTheme } from '@/state';
import { F, tint } from '@/theme';
import { TxSheet } from '@/txsheet';
import { Amount, Avatar, Btn, Card, IconBtn, Screen, Status, T, TxRow } from '@/ui';

const NETWORK_HUE = { Humo: 'ovq', Uzcard: 'inv', Visa: 'p2p', Mastercard: 'qber', Unknown: 'bosh' } as const;

export default function Home() {
  const theme = useTheme();
  const router = useRouter();
  const { user, hide, setHide } = useApp();
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.get<Summary>('/summary'), api.get<{ categories: Category[] }>('/categories')]));
  const [open, setOpen] = useState<Tx | null>(null);
  const summary = data?.[0];
  const firstName = (user?.name ?? '').split(' ')[0];

  return (
    <Screen onRefresh={reload} refreshing={loading && !!data} bottom={120}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <T v="small" color={theme.fg2}>Assalomu alaykum</T>
          <T v="h2" lines={1}>{firstName || 'Xush kelibsiz'}</T>
        </View>
        <IconBtn name={hide ? 'eyeoff' : 'eye'} label={hide ? 'Summalarni ko‘rsatish' : 'Summalarni yashirish'} onPress={() => setHide(!hide)} />
        <Pressable testID="profile-button" accessibilityRole="button" accessibilityLabel="Sozlamalar" onPress={() => router.push('/settings')}>
          <Avatar name={user?.name || 'Men'} me size={44} />
        </Pressable>
      </View>

      {!summary ? <Status loading={loading} error={error} onRetry={reload} /> : (
        <>
          <LinearGradient colors={[theme.logoA, theme.logoB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 20, gap: 16 }}>
            <View>
              <T v="small" color="rgba(255,255,255,0.75)">{summary.month.label} · chiqim</T>
              <Amount value={summary.month.expense} size={36} color="#FFFFFF" />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {([['Kirim', summary.month.income, 'inc'], ['Chiqim', summary.month.expense, 'outc']] as const).map(([label, value, icon]) => (
                <View key={label} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.13)', borderRadius: 18, padding: 12, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name={icon} size={16} color="#FFFFFF" width={2.2} />
                    <T v="small" color="rgba(255,255,255,0.8)">{label}</T>
                  </View>
                  <Amount value={value} size={17} color="#FFFFFF" />
                </View>
              ))}
            </View>
          </LinearGradient>

          {summary.cards.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 10 }}>
              {summary.cards.map((card) => {
                const hue = theme.hue[NETWORK_HUE[card.network as keyof typeof NETWORK_HUE] ?? 'bosh'];
                return (
                  <Card key={card.id} hue={hue} pad={14} style={{ width: 168, gap: 12 }} onPress={() => router.push('/cards')} label={card.name}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <T v="cap" color={hue}>{card.network === 'Unknown' ? 'KARTA' : card.network.toUpperCase()}</T>
                      <T style={{ fontFamily: F.d6, fontSize: 15 }}>•• {card.last4}</T>
                    </View>
                    <View>
                      <T v="small" color={theme.fg2}>Shu oy chiqim</T>
                      <Amount value={card.expense} size={17} />
                    </View>
                  </Card>
                );
              })}
            </ScrollView>
          )}

          {(summary.groups.owed > 0 || summary.groups.owe > 0) && (
            <Card onPress={() => router.navigate('/groups')} style={{ flexDirection: 'row', gap: 12 }} label="Guruhlar">
              {([['Sizga qaytadi', summary.groups.owed, theme.pos], ['Siz berasiz', summary.groups.owe, theme.neg]] as const).map(([label, value, color]) => (
                <View key={label} style={{ flex: 1, gap: 2 }}>
                  <T v="small" color={theme.fg2}>{label}</T>
                  <Amount value={value} size={18} color={value ? color : theme.fg3} />
                </View>
              ))}
              <Icon name="chev" size={18} color={theme.fg3} width={2} />
            </Card>
          )}

          {summary.pending.count > 0 && (
            <Card hue={theme.warn} pad={14} onPress={() => router.navigate({ pathname: '/tx', params: { pending: '1' } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: tint(theme.warn, 0.2), alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="pen" size={18} color={theme.warn} />
              </View>
              <T style={{ flex: 1 }}>{summary.pending.count} ta amalga izoh yozilmagan</T>
              <Icon name="chev" size={18} color={theme.warn} width={2} />
            </Card>
          )}

          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <T v="h3" style={{ flex: 1 }}>So‘nggi amallar</T>
            {summary.recent.length > 0 && <Pressable accessibilityRole="button" onPress={() => router.navigate('/tx')} hitSlop={10}><T v="med" color={theme.accent}>Hammasi</T></Pressable>}
          </View>
          {summary.recent.length === 0 ? (
            <Card style={{ alignItems: 'center', gap: 12 }}>
              <T center color={theme.fg2}>Hali amal yo‘q. Bank xabarini joylang, ovozli ayting yoki chekni suratga oling.</T>
              <Btn small icon="plus" title="Birinchi amalni qo‘shish" onPress={() => router.push('/add')} />
            </Card>
          ) : (
            <Card pad={14} style={{ paddingVertical: 6 }}>
              {summary.recent.map((tx) => <TxRow key={tx.id} tx={tx} onPress={() => setOpen(tx)} />)}
            </Card>
          )}
        </>
      )}
      <TxSheet tx={open} categories={data?.[1].categories ?? []} onClose={() => setOpen(null)} />
    </Screen>
  );
}
