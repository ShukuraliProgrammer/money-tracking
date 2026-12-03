import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';

import { api, Card as CardT, Category, Tx } from '@/api';
import { dayKey, dayLabel } from '@/format';
import { useSheets } from '@/sheets';
import { useLoad, useTheme } from '@/state';
import { categoryHue } from '@/theme';
import { B, Btn, Btns, Chip, Chips, Form, GBtn, HeadMain, Lbl, mask, Panel, Screen, Search, Seg, Sheet, Stack, Status, T, TxRow, useM } from '@/ui';

const PAGE = 60;
type Kind = 'all' | 'expense' | 'income';
type Page = { items: Tx[]; total: number };

export default function Transactions() {
  const theme = useTheme();
  const m = useM();
  const { show } = useSheets();
  const params = useLocalSearchParams<{ card?: string; category?: string; q?: string; pending?: string; focus?: string }>();
  const [kind, setKind] = useState<Kind>('all');
  const [cardId, setCardId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState<Tx[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Boshqa ekrandan filtr bilan kelinganda (karta, tur, joy) o‘sha filtr qo‘yiladi.
  useEffect(() => {
    if (params.card !== undefined) setCardId(Number(params.card) || null);
    if (params.category !== undefined) setCategoryId(Number(params.category) || null);
    if (params.pending !== undefined) setPending(params.pending === '1');
    if (params.q !== undefined) { setText(params.q); setQ(params.q); }
    if (params.focus) input.current?.focus();
  }, [params.card, params.category, params.pending, params.q, params.focus]);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const filters = useMemo(() => {
    const out: Record<string, string | number> = {};
    if (kind !== 'all') out.type = kind;
    if (cardId) out.card_id = cardId;
    if (categoryId) out.category_id = categoryId;
    if (pending) out.pending = 1;
    if (q) out.q = q;
    return out;
  }, [kind, cardId, categoryId, pending, q]);
  const meta = useLoad(() => Promise.all([api.get<{ cards: CardT[] }>('/cards'), api.get<{ categories: Category[] }>('/categories')]));
  const cards = meta.data?.[0].cards ?? [];
  const categories = meta.data?.[1].categories ?? [];
  const list = useLoad(async () => {
    const [page, waiting] = await Promise.all([api.get<Page>('/transactions', { ...filters, limit: PAGE }), api.get<Page>('/transactions', { pending: 1, limit: 1 })]);
    setMore([]);
    return { page, waiting: waiting.total };
  }, [filters]);
  const items = useMemo(() => [...(list.data?.page.items ?? []), ...more], [list.data, more]);
  const total = list.data?.page.total ?? 0;
  const loadMore = async () => {
    setBusy(true);
    try {
      const next = await api.get<Page>('/transactions', { ...filters, limit: PAGE, offset: items.length });
      setMore([...more, ...next.items]);
    } finally {
      setBusy(false);
    }
  };

  const days = useMemo(() => {
    const map = new Map<string, Tx[]>();
    for (const tx of items) map.set(dayKey(tx.occurred_at), [...(map.get(dayKey(tx.occurred_at)) ?? []), tx]);
    return [...map.values()];
  }, [items]);
  const card = cards.find((item) => item.id === cardId);
  const category = categories.find((item) => item.id === categoryId);
  const filtered = !!(cardId || categoryId || pending);
  const clear = () => { setCardId(null); setCategoryId(null); setPending(false); };

  return (
    <Screen tabs onRefresh={list.reload} refreshing={list.loading && !!list.data}
      header={
        <HeadMain title="Amallar" right={<GBtn icon="filter" label="Filtrlar" badge={filtered} onPress={() => setOpen(true)} />}
          sub={list.data ? <>{total} ta amal · <B>{list.data.waiting} tasi</B> izoh kutmoqda</> : undefined} />
      }>
      <Stack gap={14}>
        <Search ref={input} value={text} onChangeText={setText} placeholder="Qidirish: joy yoki izoh" />
        <Seg<Kind> wide value={kind} onChange={setKind} options={[{ key: 'all', label: 'Hammasi' }, { key: 'expense', label: 'Chiqim' }, { key: 'income', label: 'Kirim' }]} />
        {filtered && (
          <Chips>
            {card && <Chip x label={mask(card)} a11y="Karta filtrini olib tashlash" onPress={() => setCardId(null)} />}
            {category && <Chip x label={category.name} a11y="Tur filtrini olib tashlash" onPress={() => setCategoryId(null)} />}
            {pending && <Chip x label="Izoh kutmoqda" a11y="Filtrni olib tashlash" onPress={() => setPending(false)} />}
          </Chips>
        )}
        {!list.data ? <Status loading={list.loading} error={list.error} onRetry={list.reload} /> : days.length === 0 ? (
          <Panel><T v="hint" center>{filtered || q || kind !== 'all' ? 'Bu filtr bo‘yicha amal topilmadi.' : 'Hali amal yo‘q. Pastdagi «+» bilan birinchisini qo‘shing.'}</T></Panel>
        ) : days.map((rows) => {
          const spent = rows.filter((tx) => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);
          const earned = rows.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
          return (
            <Panel list key={dayKey(rows[0].occurred_at)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 10, paddingBottom: 4 }}>
                <T v="h2" style={{ fontSize: 15.5 }}>{dayLabel(rows[0].occurred_at)}</T>
                <T v="hint">{[spent ? m(spent, '−') : null, earned ? m(earned, '+') : null].filter(Boolean).join(' · ')}</T>
              </View>
              {rows.map((tx) => <TxRow key={tx.id} tx={tx} onPress={() => show({ kind: 'tx', tx })} />)}
            </Panel>
          );
        })}
        {items.length < total && <Btn kind="soft" size="md" title="Yana ko‘rsatish" busy={busy} onPress={() => void loadMore()} />}
      </Stack>

      <Sheet open={open} onClose={() => setOpen(false)} title="Filtrlar" onOk={() => setOpen(false)}>
        <Form>
          <View>
            <Lbl>Karta</Lbl>
            <Chips>
              <Chip label="Barchasi" on={!cardId} onPress={() => setCardId(null)} />
              {cards.map((item) => <Chip key={item.id} label={mask(item)} on={cardId === item.id} onPress={() => setCardId(item.id)} />)}
            </Chips>
          </View>
          <View>
            <Lbl>Tur</Lbl>
            <Chips>
              <Chip label="Izoh kutmoqda" on={pending} hue={theme.warn} onPress={() => setPending(!pending)} />
              {categories.map((item) => (
                <Chip key={item.id} label={item.name} on={categoryId === item.id} hue={theme.hue[categoryHue(item.name)]} onPress={() => setCategoryId(categoryId === item.id ? null : item.id)} />
              ))}
            </Chips>
          </View>
          <Btns>
            <Btn title="Ko‘rsatish" onPress={() => setOpen(false)} />
            <Btn kind="soft" title="Filtrlarni tozalash" onPress={() => { clear(); setOpen(false); }} />
          </Btns>
        </Form>
      </Sheet>
    </Screen>
  );
}
