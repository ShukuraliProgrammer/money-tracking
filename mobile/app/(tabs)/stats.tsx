import React, { useState } from 'react';
import { View } from 'react-native';

import { api, Stats, TxType } from '@/api';
import { longDate, short } from '@/format';
import { useApp, useLoad, useTheme } from '@/state';
import { categoryHue } from '@/theme';
import { Amount, Card, CatTile, Screen, Seg, Status, T } from '@/ui';

type Period = 'w' | 'm' | 'pm' | '30';
const PERIODS: { key: Period; label: string }[] = [
  { key: 'w', label: 'Hafta' }, { key: 'm', label: 'Oy' }, { key: 'pm', label: 'O‘tgan oy' }, { key: '30', label: '30 kun' },
];

function Bars({ days, peak }: { days: Stats['days']; peak: string | undefined }) {
  const theme = useTheme();
  const { hide } = useApp();
  const max = Math.max(...days.map((day) => day.amount), 1);
  return (
    <View style={{ gap: 6 }}>
      <View accessibilityLabel="Kunlar bo‘yicha diagramma" style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 120, gap: days.length > 14 ? 3 : 6 }}>
        {days.map((day) => (
          <View key={day.date} style={{ flex: 1, maxWidth: 34, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{
              height: `${day.amount ? Math.max(4, (day.amount / max) * 100) : 2}%`, borderRadius: 6,
              backgroundColor: day.amount ? (day.date === peak ? theme.barA : theme.barB) : theme.line,
            }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="small" color={theme.fg3}>{Number(days[0].date.slice(8))}-kun</T>
        {!hide && <T v="small" color={theme.fg3}>eng ko‘pi {short(max)}</T>}
        <T v="small" color={theme.fg3}>{Number(days[days.length - 1].date.slice(8))}-kun</T>
      </View>
    </View>
  );
}

function ShareBar({ share, hue }: { share: number; hue: string }) {
  const theme = useTheme();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.seg, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(2, share)}%`, height: '100%', borderRadius: 3, backgroundColor: hue }} />
    </View>
  );
}

export default function Statistics() {
  const theme = useTheme();
  const [period, setPeriod] = useState<Period>('m');
  const [type, setType] = useState<TxType>('expense');
  const { data, error, loading, reload } = useLoad(() => api.get<Stats>('/stats', { period, type }), [period, type]);

  return (
    <Screen onRefresh={reload} refreshing={loading && !!data} bottom={120}>
      <T v="h1">Statistika</T>
      <Seg value={period} onChange={setPeriod} options={PERIODS} />
      <Seg value={type} onChange={setType} options={[{ key: 'expense', label: 'Chiqim' }, { key: 'income', label: 'Kirim' }]} />

      {!data ? <Status loading={loading} error={error} onRetry={reload} /> : (
        <>
          <Card style={{ gap: 16 }}>
            <View>
              <T v="small" color={theme.fg2}>{data.period.label} · {type === 'expense' ? 'jami chiqim' : 'jami kirim'}</T>
              <Amount value={data.total} size={32} color={type === 'income' ? theme.pos : theme.fg} />
            </View>
            {data.days.length > 1 && data.total > 0 && <Bars days={data.days} peak={data.peak_day?.date} />}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1, backgroundColor: theme.card2, borderRadius: 16, padding: 12, gap: 2 }}>
                <T v="small" color={theme.fg2}>Kuniga o‘rtacha</T>
                <Amount value={data.average_per_day} size={16} />
              </View>
              <View style={{ flex: 1, backgroundColor: theme.card2, borderRadius: 16, padding: 12, gap: 2 }}>
                <T v="small" color={theme.fg2}>{data.peak_day ? `Eng ko‘p: ${longDate(data.peak_day.date).split(' ')[0]}` : 'Amallar soni'}</T>
                {data.peak_day ? <Amount value={data.peak_day.amount} size={16} /> : <T v="h3">{data.count}</T>}
              </View>
            </View>
          </Card>

          {data.count === 0 ? <Status icon="pie" empty="Bu davrda amal yo‘q." /> : (
            <>
              <T v="h3" style={{ marginTop: 4 }}>Toifalar</T>
              <Card style={{ gap: 14 }}>
                {data.by_category.map((row) => {
                  const hue = theme.hue[categoryHue(row.category?.name)];
                  return (
                    <View key={row.category?.id ?? 0} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <CatTile category={row.category} type={type} size={40} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <T v="med" lines={1} style={{ flex: 1 }}>{row.category?.name ?? 'Toifasiz'}</T>
                          <Amount value={row.amount} size={15} />
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={{ flex: 1 }}><ShareBar share={row.share} hue={hue} /></View>
                          <T v="small" color={theme.fg2} style={{ width: 44, textAlign: 'right' }}>{Math.round(row.share)}%</T>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </Card>

              {data.by_merchant.length > 0 && (
                <>
                  <T v="h3" style={{ marginTop: 4 }}>{type === 'expense' ? 'Eng ko‘p sarflangan joylar' : 'Kirim manbalari'}</T>
                  <Card style={{ gap: 12 }}>
                    {data.by_merchant.slice(0, 6).map((row, index) => (
                      <View key={row.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <T v="med" color={theme.fg3} style={{ width: 18 }}>{index + 1}</T>
                        <View style={{ flex: 1 }}>
                          <T v="med" lines={1}>{row.name}</T>
                          <T v="small" color={theme.fg2}>{row.count} ta amal</T>
                        </View>
                        <Amount value={row.amount} size={15} />
                      </View>
                    ))}
                  </Card>
                </>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
