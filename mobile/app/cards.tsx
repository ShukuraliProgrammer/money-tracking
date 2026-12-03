import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { api, ApiError, Card as CardT } from '@/api';
import { useApp, useLoad, useTheme } from '@/state';
import { F } from '@/theme';
import { Btn, Card, Chip, Divider, Field, Header, IconBtn, Screen, Sheet, Status, T, Tile } from '@/ui';

const NETWORKS = ['Humo', 'Uzcard', 'Visa', 'Mastercard'];

export default function Cards() {
  const theme = useTheme();
  const router = useRouter();
  const { bump, ask, toast } = useApp();
  const { data, error, loading, reload } = useLoad(() => api.get<{ cards: CardT[] }>('/cards'));
  const [adding, setAdding] = useState(false);
  const [last4, setLast4] = useState('');
  const [network, setNetwork] = useState('Humo');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const open = () => { setLast4(''); setNetwork('Humo'); setFormError(null); setAdding(true); };
  const save = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await api.post('/cards', { last4, network });
      setAdding(false);
      bump();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) {
        setAdding(false);
        if (await ask({ title: 'Premium kerak', message: caught.message, ok: 'Tariflarni ko‘rish', cancel: 'Keyinroq' })) router.push('/premium');
      } else setFormError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (card: CardT) => {
    if (!(await ask({ title: `•• ${card.last4} karta olib tashlansinmi?`, message: 'Shu karta bilan kiritilgan amallar saqlanib qoladi.', ok: 'Olib tashlash', danger: true }))) return;
    try {
      await api.del(`/cards/${card.id}`);
      bump();
    } catch (caught) {
      toast((caught as Error).message);
    }
  };

  return (
    <Screen onRefresh={reload} refreshing={loading && !!data}>
      <Header title="Kartalarim" right={<IconBtn name="plus" label="Karta qo‘shish" onPress={open} bg={theme.accent} color={theme.accentFg} />} />
      {!data ? <Status loading={loading} error={error} onRetry={reload} /> : data.cards.length === 0 ? (
        <Status icon="wallet" empty="Karta qo‘shilmagan. Bank xabaridagi karta avtomatik taniladi yoki oxirgi 4 raqamini o‘zingiz kiriting." />
      ) : (
        <Card pad={14} style={{ gap: 10 }}>
          {data.cards.map((card, row) => (
            <View key={card.id} style={{ gap: 10 }}>
              {row > 0 && <Divider />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Tile icon="wallet" hue={theme.hue.inv} size={42} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: F.d6, fontSize: 17 }}>•• {card.last4}</T>
                  <T v="small" color={theme.fg2}>{card.network === 'Unknown' ? 'Karta' : card.network}{card.bank ? ` · ${card.bank}` : ''}</T>
                </View>
                <IconBtn name="trash" label={`${card.last4} kartani olib tashlash`} onPress={() => void remove(card)} size={38} bg={theme.card2} color={theme.neg} />
              </View>
            </View>
          ))}
        </Card>
      )}
      <T v="small" center color={theme.fg3}>Ilova kartaning faqat oxirgi 4 raqamini saqlaydi. To‘liq raqam, amal qilish muddati va CVV hech qachon so‘ralmaydi.</T>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Karta qo‘shish">
        <Field label="OXIRGI 4 RAQAM" value={last4} onChangeText={(value) => setLast4(value.replace(/\D/g, '').slice(0, 4))} placeholder="1234" keyboardType="number-pad" maxLength={4} autoFocus
          style={{ fontFamily: F.d6, fontSize: 24, letterSpacing: 4 }} testID="card-last4" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {NETWORKS.map((item) => <Chip key={item} label={item} on={network === item} onPress={() => setNetwork(item)} />)}
        </View>
        {formError && <T color={theme.neg}>{formError}</T>}
        <Btn title="Qo‘shish" busy={busy} disabled={last4.length !== 4} onPress={save} testID="card-save" />
      </Sheet>
    </Screen>
  );
}
