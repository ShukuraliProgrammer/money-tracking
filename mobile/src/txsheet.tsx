import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api, Category, Tx } from './api';
import { dateLabel } from './format';
import { useApp, useTheme } from './state';
import { categoryHue } from './theme';
import { Amount, Btn, CatTile, Chip, Field, Sheet, T } from './ui';

/** Amal tafsiloti: izoh va toifani o‘zgartirish, o‘chirish. */
export function TxSheet({ tx, categories, onClose }: { tx: Tx | null; categories: Category[]; onClose: () => void }) {
  const theme = useTheme();
  const { bump, ask, toast } = useApp();
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote(tx?.note ?? '');
    setCategoryId(tx?.category?.id ?? null);
    setError(null);
  }, [tx]);
  if (!tx) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;

  const income = tx.type === 'income';
  const changed = note.trim() !== (tx.note ?? '') || categoryId !== (tx.category?.id ?? null);
  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/transactions/${tx.id}`, { note: note.trim(), ...(categoryId ? { category_id: categoryId } : { clear_category: true }) });
      bump();
      onClose();
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    onClose();
    if (!(await ask({ title: 'Amal o‘chirilsinmi?', message: 'O‘chirilgan amalni qaytarib bo‘lmaydi.', ok: 'O‘chirish', danger: true }))) return;
    try {
      await api.del(`/transactions/${tx.id}`);
      bump();
      toast('Amal o‘chirildi.');
    } catch (caught) {
      toast((caught as Error).message);
    }
  };

  return (
    <Sheet open onClose={onClose} title={income ? 'Kirim' : 'Chiqim'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <CatTile category={tx.category} type={tx.type} size={52} />
        <View style={{ flex: 1 }}>
          <Amount value={tx.amount} currency={tx.currency} sign={income ? '+' : '−'} size={26} color={income ? theme.pos : theme.fg} />
          <T v="small" color={theme.fg2} lines={2}>
            {[tx.merchant, tx.card ? `${tx.card.network} •• ${tx.card.last4}` : null, dateLabel(tx.occurred_at)].filter(Boolean).join(' · ')}
          </T>
        </View>
      </View>
      <Field label="IZOH" value={note} onChangeText={setNote} placeholder="Bu nima uchun edi?" maxLength={300} multiline />
      <View style={{ gap: 8 }}>
        <T v="cap" color={theme.fg2}>TOIFA</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {categories.map((category) => (
            <Chip
              key={category.id} label={category.name} on={category.id === categoryId} hue={theme.hue[categoryHue(category.name)]}
              onPress={() => setCategoryId(category.id === categoryId ? null : category.id)}
            />
          ))}
        </View>
      </View>
      {error && <T color={theme.neg}>{error}</T>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn kind="danger" icon="trash" title="O‘chirish" onPress={remove} style={{ flex: 1 }} />
        <Btn title="Saqlash" busy={busy} disabled={!changed} onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
