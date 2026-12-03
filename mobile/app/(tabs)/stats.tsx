import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { api, Card as CardT, Stats, TxType } from '@/api';
import { dayLabel, short } from '@/format';
import { hasIcon, Icon } from '@/icons';
import { useApp, useLoad, useTheme } from '@/state';
import { categoryHue, F, isStandardCategory } from '@/theme';
import { B, Dd, HeadMain, Ic, mask, Panel, Screen, Seg, Stack, Status, STile, T, Track, useM } from '@/ui';

const W = 332, H = 138, PLOT = 290, TOP = 8, BASE = 112;
/** O‘q uchun chiroyli yuqori chegara: 1, 2 yoki 5 ning karralisi. */
const ceiling = (value: number) => {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * power).find((step) => step >= value) ?? value;
};

function Chart({ days }: { days: Stats['days'] }) {
  const theme = useTheme();
  const { hide } = useApp();
  const top = ceiling(Math.max(...days.map((day) => day.amount), 0));
  const slot = PLOT / Math.max(days.length, 1);
  const width = Math.max(2, slot * 0.62);
  const radius = Math.min(width / 2, 4);
  const labels = days.length ? [0, Math.floor((days.length - 1) / 2), days.length - 1] : [];
  return (
    <Svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ aspectRatio: W / H }} accessibilityRole="image" accessibilityLabel="Kunma-kun summalar diagrammasi">
      <Defs>
        <LinearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={theme.barA} /><Stop offset="1" stopColor={theme.barB} />
        </LinearGradient>
      </Defs>
      {[1, 0.5, 0].map((part) => {
        const y = BASE - (BASE - TOP) * part;
        return (
          <React.Fragment key={part}>
            <Line x1={0} x2={PLOT} y1={y} y2={y} stroke={theme.line} strokeWidth={1} strokeDasharray={part ? '3 4' : undefined} />
            <SvgText x={W} y={y + 3.5} textAnchor="end" fontSize={10} fontFamily={F.b4} fill={theme.fg3}>{hide ? '•••' : part ? short(top * part) : '0'}</SvgText>
          </React.Fragment>
        );
      })}
      {days.map((day, index) => {
        const x = index * slot + (slot - width) / 2;
        if (day.amount <= 0) return <Rect key={day.date} x={x} y={BASE - 3} width={width} height={3} rx={1.5} fill={theme.line} />;
        const y = BASE - Math.max(4, (BASE - TOP) * (day.amount / top));
        return <Path key={day.date} fill="url(#bar)" d={`M${x},${BASE}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + width - radius}Q${x + width},${y} ${x + width},${y + radius}V${BASE}Z`} />;
      })}
      {labels.map((index, position) => (
        <SvgText key={index} x={position === 0 ? 0 : position === 1 ? PLOT / 2 : PLOT} y={H - 6} textAnchor={position === 0 ? 'start' : position === 1 ? 'middle' : 'end'}
          fontSize={10} fontFamily={F.b4} fill={theme.fg3}>{dayLabel(days[index].date)}</SvgText>
      ))}
    </Svg>
  );
}

export default function StatsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const m = useM();
  const params = useLocalSearchParams<{ type?: string }>();
  const [type, setType] = useState<TxType>('expense');
  const [period, setPeriod] = useState('30');
  const [cardId, setCardId] = useState(0);
  const [by, setBy] = useState<'cat' | 'place'>('cat');
  const [table, setTable] = useState(false);
  useEffect(() => { if (params.type === 'income' || params.type === 'expense') setType(params.type); }, [params.type]);
  const { data, error, loading, reload } = useLoad(
    () => Promise.all([api.get<Stats>('/stats', { period, type, ...(cardId ? { card_id: cardId } : {}) }), api.get<{ cards: CardT[] }>('/cards')]),
    [period, type, cardId],
  );
  const stats = data?.[0];
  const cards = data?.[1].cards ?? [];
  const income = type === 'income';
  const header = (
    <HeadMain title="Statistika"
      right={<Seg<TxType> value={type} onChange={setType} options={[{ key: 'expense', label: 'Chiqim' }, { key: 'income', label: 'Kirim' }]} />}
      sub={stats ? <>{period === '30' ? 'Oxirgi 30 kunda' : `${stats.period.label}:`} <B>{m(stats.total)} so‘m</B> {income ? 'kirim keldi.' : 'sarflandi.'}</> : undefined} />
  );
  if (!stats) return <Screen tabs header={header}><Status loading={loading} error={error} onRetry={reload} /></Screen>;

  const rows = by === 'cat'
    ? stats.by_category.map((row) => ({ key: `c${row.category?.id ?? 0}`, name: row.category?.name ?? 'Turi belgilanmagan', category: row.category, amount: row.amount, share: row.share }))
    : stats.by_merchant.map((row) => ({ key: `m${row.name}`, name: row.name, category: null, amount: row.amount, share: row.share }));
  const active = stats.days.filter((day) => day.amount > 0).reverse();
  return (
    <Screen tabs header={header} onRefresh={reload} refreshing={loading}>
      <Stack gap={16}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <STile icon="list" value={`${stats.count} ta`} label="Amallar" />
          <STile icon="cal" hue={theme.hue.inv} value={m(0) === '•••' ? '•••' : short(stats.average_per_day)} label="Kunlik o‘rtacha" />
          <STile icon="peak" hue={theme.hue.ovq} value={m(0) === '•••' ? '•••' : short(stats.peak_day?.amount ?? 0)} label="Eng katta kun" />
        </View>

        <Panel>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
            <T v="h2">Kunma-kun</T>
            <View style={{ flexDirection: 'row', gap: 12, flexShrink: 1 }}>
              <Dd label="Davr" value={period} onChange={setPeriod} options={[{ key: '30', label: '30 kun' }, { key: 'm', label: 'Shu oy' }, { key: 'pm', label: 'O‘tgan oy' }]} />
              <Dd label="Karta" value={cardId} onChange={setCardId} options={[{ key: 0, label: 'Barcha kartalar' }, ...cards.map((card) => ({ key: card.id, label: mask(card) }))]} />
            </View>
          </View>
          <Chart days={stats.days} />
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: table }} onPress={() => setTable(!table)} hitSlop={6}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, alignSelf: 'flex-start' }}>
            <Text style={{ fontFamily: F.b5, fontSize: 13, color: theme.fg2 }}>Jadval ko‘rinishida</Text>
            <View style={{ transform: [{ rotate: table ? '180deg' : '0deg' }] }}><Icon name="down" size={14} color={theme.fg2} width={2} /></View>
          </Pressable>
          {table && (
            <View style={{ marginTop: 6 }}>
              {active.length === 0 && <T v="hint">Bu davrda amal yo‘q.</T>}
              {active.map((day) => (
                <View key={day.date} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.line }}>
                  <T v="hint">{dayLabel(day.date)}</T>
                  <T v="hint" color={theme.fg}>{m(day.amount)} so‘m</T>
                </View>
              ))}
            </View>
          )}
        </Panel>

        <Panel>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
            <Seg value={by} onChange={setBy} options={[{ key: 'cat', label: 'Turlar' }, { key: 'place', label: 'Joylar' }]} />
            <T v="hint">jami ichidagi ulush</T>
          </View>
          {rows.length === 0 && <T v="hint" center style={{ paddingVertical: 14 }}>Bu davrda {income ? 'kirim' : 'chiqim'} yo‘q.</T>}
          {rows.slice(0, 8).map((row) => {
            const key = categoryHue(row.category?.name);
            const hue = by === 'place' ? theme.accent : row.category ? theme.hue[key] : theme.fg3;
            return (
              <Pressable key={row.key} accessibilityRole="button" accessibilityLabel={`${row.name}: amallarni ko‘rish`}
                onPress={() => router.navigate({ pathname: '/tx', params: by === 'cat' ? { category: String(row.category?.id ?? '') } : { q: row.name } })}
                style={({ pressed }) => ({ paddingVertical: 9, gap: 7, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {by === 'place' ? <Ic letter={row.name.charAt(0).toUpperCase()} size={32} />
                    : row.category && isStandardCategory(row.category.name) && hasIcon(key) ? <Ic icon={key} hue={hue} size={32} />
                      : <Ic letter={row.category ? row.category.emoji || row.name.charAt(0) : '?'} hue={row.category ? hue : undefined} none={!row.category} size={32} />}
                  <T v="med" lines={1} style={{ flex: 1 }}>{row.name}</T>
                  <Text style={{ fontFamily: F.d6, fontSize: 15, color: theme.fg }}>{m(row.amount)}</Text>
                  <Text style={{ fontFamily: F.b6, fontSize: 13, color: hue, minWidth: 38, textAlign: 'right' }}>{Math.round(row.share * (row.share <= 1 ? 100 : 1))}%</Text>
                </View>
                <Track pct={row.share * (row.share <= 1 ? 100 : 1)} hue={hue} />
              </Pressable>
            );
          })}
        </Panel>
      </Stack>
    </Screen>
  );
}
