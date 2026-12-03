import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { api, Summary } from '@/api';
import { dayLabel } from '@/format';
import { Icon } from '@/icons';
import { useSheets } from '@/sheets';
import { useApp, useLoad, useTheme } from '@/state';
import { BANK, categoryHue, F, isStandardCategory } from '@/theme';
import { Av, Big, Btn, Glass, HeadMain, LinkBtn, mask, Panel, Screen, SecH, SPill, Stack, Status, T, TCard, TcFoot, TcHead, TcNum, Track, TxRow, useM } from '@/ui';

export default function Home() {
  const theme = useTheme();
  const router = useRouter();
  const m = useM();
  const { show } = useSheets();
  const { user, hide, setHide } = useApp();
  const { data: summary, error, loading, reload } = useLoad(() => api.get<Summary>('/summary'));
  const month = summary?.month.label.split(' ')[0] ?? '';
  const tool = (icon: 'eye' | 'eyeoff' | 'search', label: string, onPress: () => void, on?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{ width: 40, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? theme.tabOn : 'transparent' }}>
      <Icon name={icon} size={21} color={on ? theme.accent : theme.fg} width={1.8} />
    </Pressable>
  );
  const header = (
    <HeadMain brand title="Karta nazoratchi" right={
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Glass style={{ height: 46, borderRadius: 23, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center' }}>
          {tool(hide ? 'eyeoff' : 'eye', hide ? 'Summalarni ko‘rsatish' : 'Summalarni yashirish', () => setHide(!hide), hide)}
          {tool('search', 'Qidirish', () => router.navigate({ pathname: '/tx', params: { focus: String(Date.now()) } }))}
        </Glass>
        <Pressable testID="profile-button" accessibilityRole="button" accessibilityLabel="Sozlamalar" onPress={() => router.push('/settings')}
          style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: user?.premium ? 2 : 0, borderColor: theme.warn }}>
          <Av name={user?.name ?? '?'} me size={user?.premium ? 34 : 40} />
        </Pressable>
      </View>
    } />
  );

  if (!summary) return <Screen tabs header={header}><Status loading={loading} error={error} onRetry={reload} /></Screen>;
  const { income, expense, expense_count: count } = summary.month;
  const net = summary.groups.owed - summary.groups.owe;
  const pct = income > 0 ? Math.round((expense / income) * 100) : 0;
  const first = summary.pending.items[0];
  const firstHue = first?.category ? theme.hue[categoryHue(first.category.name)] : theme.warn;

  return (
    <Screen tabs header={header} onRefresh={reload} refreshing={loading}>
      <Stack>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SPill icon="inc" hue={theme.pos} value={m(income, '+')} label={`${month} kirimi`} onPress={() => router.navigate({ pathname: '/stats', params: { type: 'income' } })} />
          <SPill icon="ppl" hue={theme.hue.inv} value={m(net, true)} label="Guruhlar hisobi" onPress={() => router.navigate('/groups')} />
        </View>

        <View>
          <SecH title="Bu oy" />
          <TCard>
            <TcHead icon="wallet" title={`${month} chiqimi`} sub={`${count} ta to‘lov`} />
            <View>
              <Big value={m(expense)} />
              <View style={{ marginTop: 12 }}><Track onCard pct={income > 0 ? Math.min(100, pct) : expense > 0 ? 100 : 0} /></View>
              <TcFoot
                left={income <= 0 ? 'Bu oy hali kirim yo‘q' : expense > income ? 'Kirimdan ko‘p sarflandi' : `Kirimning ${pct} foizi sarflandi`}
                right={`${m(income - expense, true)} farq`}
              />
            </View>
            <Btn kind="huesoft" size="md" icon="pie" title="Hisobotni ko‘rish" onPress={() => router.navigate('/stats')} />
          </TCard>
        </View>

        {first && (
          <View>
            <SecH title="Izoh kutmoqda" right={`${summary.pending.count} ta amal`} />
            <TCard hue={theme.warn}>
              <TcHead
                icon={first.category && isStandardCategory(first.category.name) ? categoryHue(first.category.name) : 'pen'} hue={firstHue}
                title={first.merchant || (first.type === 'income' ? 'Kirim' : 'Chiqim')}
                sub={[dayLabel(first.occurred_at), first.card ? mask(first.card) : null].filter(Boolean).join(' · ')}
                right={<TcNum value={m(first.amount, first.type === 'income' ? '+' : '−')} />}
              />
              <Btn kind="hue" hue={theme.warn} size="md" icon="pen" title="Nima uchun? Izoh yozish" onPress={() => show({ kind: 'tx', tx: first })} />
            </TCard>
          </View>
        )}

        {summary.cards.length > 0 && (
          <View>
            <SecH title="Kartalar" right={month} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={248} decelerationRate="fast"
              style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
              {summary.cards.map((card) => {
                const colors = card.network === 'Humo' ? BANK.Humo : card.network === 'Uzcard' ? BANK.Uzcard : BANK.other;
                return (
                  <Pressable key={card.id} accessibilityRole="button" accessibilityLabel={mask(card)}
                    onPress={() => router.navigate({ pathname: '/tx', params: { card: String(card.id) } })} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                    <LinearGradient colors={colors as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                      style={{ width: 236, height: 142, borderRadius: 22, paddingVertical: 15, paddingHorizontal: 17, justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontFamily: F.d7, fontSize: 14, letterSpacing: 1.1, color: BANK.fg }}>{(card.network === 'Unknown' ? 'Karta' : card.network).toUpperCase()}</Text>
                        <View style={{ width: 30, height: 22, borderRadius: 5, backgroundColor: BANK.chip }} />
                      </View>
                      <Text style={{ fontFamily: F.d6, fontSize: 19, letterSpacing: 1.9, color: BANK.fg }}>•••• {card.last4}</Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        {([['Kirim', m(card.income, '+')], ['Chiqim', m(card.expense, '−')]] as const).map(([label, value]) => (
                          <View key={label}>
                            <Text style={{ fontFamily: F.b4, fontSize: 11, color: BANK.fg2 }}>{label}</Text>
                            <Text style={{ fontFamily: F.b6, fontSize: 13, color: BANK.fg }}>{value}</Text>
                          </View>
                        ))}
                      </View>
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View>
          <SecH title="Oxirgi amallar" right={summary.recent.length > 0 ? <LinkBtn title="Hammasi" onPress={() => router.navigate('/tx')} /> : undefined} />
          <Panel list>
            {summary.recent.length === 0
              ? <T v="hint" center style={{ paddingVertical: 18 }}>Hali amal yo‘q. Pastdagi «+» bilan birinchisini qo‘shing.</T>
              : summary.recent.slice(0, 5).map((tx) => <TxRow key={tx.id} tx={tx} onPress={() => show({ kind: 'tx', tx })} />)}
          </Panel>
        </View>
      </Stack>
    </Screen>
  );
}
