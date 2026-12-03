import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { api, Card as CardT, Category, Tx } from '@/api';
import { dayKey, dayLabel } from '@/format';
import { useLoad, useTheme } from '@/state';
import { TxSheet } from '@/txsheet';
import { Btn, Card, Chip, Field, Screen, Seg, Status, T, TxRow } from '@/ui';

const PAGE = 40;
type Kind = 'all' | 'expense' | 'income';

export default function Transactions() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ pending?: string }>();
  const [kind, setKind] = useState<Kind>('all');
  const [cardId, setCardId] = useState<number | null>(null);
  const [pending, setPending] = useState(params.pending === '1');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [more, setMore] = useState<Tx[]>([]);
  const [moreBusy, setMoreBusy] = useState(false);
  const [open, setOpen] = useState<Tx | null>(null);

  useEffect(() => { if (params.pending === '1') setPending(true); }, [params.pending]);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  const filters = { type: kind === 'all' ? null : kind, card_id: cardId, pending: pending || null, q: query };
  const meta = useLoad(() => Promise.all([api.get<{ cards: CardT[] }>('/cards'), api.get<{ categories: Category[] }>('/categories')]));
  const list = useLoad(
    () => api.get<{ items: Tx[]; total: number }>('/transactions', { ...filters, limit: PAGE }),
    [kind, cardId, pending, query],
  );
  // Birinchi sahifa qayta yuklanganda keyingi sahifalar tashlab yuboriladi.
  useEffect(() => setMore([]), [list.data]);
  const items = useMemo(() => [...(list.data?.items ?? []), ...more], [list.data, more]);
  const loadMore = async () => {
    setMoreBusy(true);
    try {
      const next = await api.get<{ items: Tx[] }>('/transactions', { ...filters, limit: PAGE, offset: items.length });
      setMore([...more, ...next.items]);
    } catch {
      // Tugma joyida qoladi, foydalanuvchi qayta bosadi.
    } finally {
      setMoreBusy(false);
    }
  };
  const days = useMemo(() => {
    const groups: { key: string; label: string; items: Tx[] }[] = [];
    for (const tx of items) {
      const key = dayKey(tx.occurred_at);
      if (groups[groups.length - 1]?.key !== key) groups.push({ key, label: dayLabel(tx.occurred_at), items: [] });
      groups[groups.length - 1].items.push(tx);
    }
    return groups;
  }, [items]);
  const cards = meta.data?.[0].cards ?? [];

  return (
    <Screen onRefresh={list.reload} refreshing={list.loading && !!list.data} bottom={120}>
      <T v="h1">Amallar</T>
      <Field value={text} onChangeText={setText} placeholder="Joy yoki izoh bo‘yicha qidirish" returnKeyType="search" autoCorrect={false} />
      <Seg value={kind} onChange={setKind} options={[{ key: 'all', label: 'Hammasi' }, { key: 'expense', label: 'Chiqim' }, { key: 'income', label: 'Kirim' }]} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
        <Chip label="Izohsiz" icon="pen" on={pending} hue={theme.warn} onPress={() => setPending(!pending)} />
        {cards.map((card) => <Chip key={card.id} label={`•• ${card.last4}`} on={cardId === card.id} onPress={() => setCardId(cardId === card.id ? null : card.id)} />)}
      </ScrollView>

      {!list.data ? <Status loading={list.loading} error={list.error} onRetry={list.reload} /> : days.length === 0 ? (
        <Status empty={query || pending || cardId || kind !== 'all' ? 'Bu shartlarga mos amal topilmadi.' : 'Hali amal yo‘q. Pastdagi «+» tugmasi bilan qo‘shing.'} />
      ) : (
        <>
          {days.map((day) => (
            <View key={day.key} style={{ gap: 6 }}>
              <T v="cap" color={theme.fg2} style={{ marginLeft: 4 }}>{day.label.toUpperCase()}</T>
              <Card pad={14} style={{ paddingVertical: 6 }}>
                {day.items.map((tx) => <TxRow key={tx.id} tx={tx} onPress={() => setOpen(tx)} />)}
              </Card>
            </View>
          ))}
          {list.data.total > items.length && (
            <Btn kind="ghost" title={`Yana ko‘rsatish (${list.data.total - items.length})`} busy={moreBusy} onPress={loadMore} />
          )}
        </>
      )}
      <TxSheet tx={open} categories={meta.data?.[1].categories ?? []} onClose={() => setOpen(null)} />
    </Screen>
  );
}
