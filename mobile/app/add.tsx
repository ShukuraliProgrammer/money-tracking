import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, View } from 'react-native';

import { api, ApiError, Card as CardT, Category, Draft, TxType } from '@/api';
import { dateLabel, num, parseAmount } from '@/format';
import { Icon, IconName } from '@/icons';
import { useApp, useLoad, useTheme } from '@/state';
import { categoryHue, F, tint } from '@/theme';
import { Btn, Card, Chip, Field, Header, IconBtn, Screen, Seg, T } from '@/ui';

const EXAMPLES = ['Korzinkada 87 ming, Humo', 'Taksi 24 000', 'Oylik tushdi 9,5 mln'];
const MAX_SECONDS = 60;
type Form = {
  type: TxType; amount: string; cardId: number | null; newCard: { last4: string; network: string } | null; merchant: string;
  note: string; categoryId: number | null; occurredAt: string | null; source: string; rawText: string | null; heard: string | null;
};
const EMPTY: Form = { type: 'expense', amount: '', cardId: null, newCard: null, merchant: '', note: '', categoryId: null, occurredAt: null, source: 'manual', rawText: null, heard: null };

function Source({ icon, label, onPress, busy }: { icon: IconName; label: string; onPress: () => void; busy?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, backgroundColor: theme.card, borderRadius: 20, paddingVertical: 14, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: theme.dark ? theme.line : 'transparent', opacity: pressed || busy ? 0.6 : 1 })}>
      <Icon name={icon} size={24} color={theme.accent} />
      <T v="small" color={theme.fg2}>{label}</T>
    </Pressable>
  );
}

export default function Add() {
  const theme = useTheme();
  const router = useRouter();
  const { user, bump, ask, toast } = useApp();
  const meta = useLoad(() => Promise.all([api.get<{ cards: CardT[] }>('/cards'), api.get<{ categories: Category[] }>('/categories')]));
  const cards = meta.data?.[0].cards ?? [];
  const categories = meta.data?.[1].categories ?? [];

  const [text, setText] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const pulse = useRef(new Animated.Value(0)).current;
  const set = (patch: Partial<Form>) => setForm((current) => (current ? { ...current, ...patch } : current));
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const fromDraft = (draft: Draft) => {
    // Matnda karta turi aytilgan bo‘lsa («Humo») va shunday karta bitta bo‘lsa, o‘sha tanlanadi.
    const said = (draft.transcript ?? draft.raw_text ?? '').toLowerCase();
    const byName = cards.filter((card) => card.network !== 'Unknown' && said.includes(card.network.toLowerCase()));
    const known = cards.find((card) => card.id === draft.card_id) ?? (byName.length === 1 && !draft.card_last4 ? byName[0] : undefined);
    setForm({
      type: draft.type, amount: draft.amount ? num(draft.amount) : '', cardId: known?.id ?? null,
      newCard: !known && draft.card_last4 ? { last4: draft.card_last4, network: draft.card_network } : null,
      merchant: draft.merchant ?? '', note: draft.note ?? '', categoryId: draft.category_id, occurredAt: draft.occurred_at,
      source: draft.source, rawText: draft.raw_text, heard: draft.transcript ?? null,
    });
  };
  /** Matn, rasm yoki ovozni serverga yuborib, tekshirish uchun qoralama oladi. */
  const parse = async (kind: string, request: () => Promise<Draft>) => {
    setBusy(kind);
    setError(null);
    try {
      fromDraft(await request());
      if (kind !== 'text') bump();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) {
        if (await ask({ title: 'Premium kerak', message: caught.message, ok: 'Tariflarni ko‘rish', cancel: 'Keyinroq' })) router.replace('/premium');
      } else setError(caught instanceof ApiError ? caught.message : 'O‘qib bo‘lmadi. Qayta urinib ko‘ring.');
    } finally {
      setBusy(null);
    }
  };

  const pick = async (camera: boolean) => {
    const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return setError(camera ? 'Kameraga ruxsat berilmagan. Telefon sozlamalaridan yoqing.' : 'Rasmlarga ruxsat berilmagan. Telefon sozlamalaridan yoqing.');
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    await parse('image', () => api.upload<Draft>('/parse/image', { uri: asset.uri, name: asset.fileName ?? 'photo.jpg', type: asset.mimeType ?? 'image/jpeg' }));
  };

  const startRecording = async () => {
    setError(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) return setError('Mikrofonga ruxsat berilmagan. Telefon sozlamalaridan yoqing.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setSeconds(0);
    } catch {
      setError('Ovoz yozishni boshlab bo‘lmadi.');
    }
  };
  const stopRecording = async (send: boolean) => {
    setSeconds(null);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
    } catch {
      // Yozuv allaqachon to‘xtagan bo‘lishi mumkin.
    }
    const uri = recorder.uri;
    if (!send || !uri) return;
    const ext = Platform.OS === 'web' ? 'webm' : uri.split('.').pop() || 'm4a';
    await parse('voice', () => api.upload<Draft>('/parse/voice', { uri, name: `voice.${ext}`, type: ext === 'webm' ? 'audio/webm' : 'audio/m4a' }));
  };
  useEffect(() => {
    if (seconds === null) return;
    if (seconds >= MAX_SECONDS) { void stopRecording(true); return; }
    const timer = setTimeout(() => setSeconds((value) => (value === null ? null : value + 1)), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds]);
  useEffect(() => {
    if (seconds === null) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [seconds === null, pulse]);

  const save = async (force = false) => {
    if (!form) return;
    const amount = parseAmount(form.amount);
    if (!amount) return setError('Summani kiriting. Masalan: 87 000');
    setBusy('save');
    setError(null);
    try {
      let cardId = form.cardId;
      if (!cardId && form.newCard) cardId = (await api.post<CardT>('/cards', { last4: form.newCard.last4, network: form.newCard.network })).id;
      await api.post('/transactions', {
        type: form.type, amount, merchant: form.merchant.trim() || null, note: form.note.trim() || null, category_id: form.categoryId,
        card_id: cardId, occurred_at: form.occurredAt, source: form.source, raw_text: form.rawText, force,
      });
      bump();
      toast('Amal saqlandi.');
      close();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'duplicate') {
        setBusy(null);
        if (await ask({ title: 'Bu amal avval kiritilgan', message: 'Xuddi shunday amal ro‘yxatda bor. Baribir yana saqlansinmi?', ok: 'Saqlash', cancel: 'Yo‘q' })) await save(true);
        return;
      }
      setError(caught instanceof ApiError ? caught.message : 'Saqlab bo‘lmadi. Qayta urinib ko‘ring.');
    } finally {
      setBusy(null);
    }
  };

  const closeButton = <IconBtn name="close" label="Yopish" onPress={close} />;

  if (seconds !== null) {
    return (
      <Screen scroll={false}>
        <Header back={false} title="Gapiring" right={closeButton} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
          <View style={{ alignItems: 'center', justifyContent: 'center', width: 190, height: 190 }}>
            <Animated.View style={{ position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: tint(theme.accent, 0.16), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }] }} />
            <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="mic" size={48} color={theme.accentFg} />
            </View>
          </View>
          <T style={{ fontFamily: F.d6, fontSize: 34, lineHeight: 40 }}>0:{String(seconds).padStart(2, '0')}</T>
          <T center color={theme.fg2} style={{ maxWidth: 290 }}>Masalan: «Bugun Korzinkada sakson yetti ming so‘m sarfladim, Humo kartadan».</T>
        </View>
        <Btn title="Tayyor" icon="check" onPress={() => void stopRecording(true)} />
        <Btn kind="ghost" title="Bekor qilish" onPress={() => void stopRecording(false)} />
      </Screen>
    );
  }

  if (!form) {
    const ai = user && !user.premium ? `Ovoz va rasm: bu oy ${user.usage.ai}/${user.limits.ai_monthly} (bepul tarif)` : null;
    return (
      <Screen>
        <Header back={false} title="Amal qo‘shish" right={closeButton} />
        <Field
          value={text} onChangeText={setText} multiline autoFocus={Platform.OS !== 'web'} testID="add-text"
          placeholder="Bank xabarini joylang yoki o‘zingiz yozing" style={{ minHeight: 120, textAlignVertical: 'top' }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EXAMPLES.map((example) => <Chip key={example} label={example} onPress={() => setText(example)} />)}
        </View>
        <Btn title="Tahlil qilish" icon="send" busy={busy === 'text'} disabled={!text.trim() || !!busy} onPress={() => parse('text', () => api.post<Draft>('/parse/text', { text }))} testID="parse-text" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Source icon="mic" label="Ovoz" onPress={startRecording} busy={!!busy} />
          <Source icon="cam" label="Kamera" onPress={() => void pick(true)} busy={!!busy} />
          <Source icon="img" label="Galereya" onPress={() => void pick(false)} busy={!!busy} />
        </View>
        {(busy === 'voice' || busy === 'image') && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' }}>
            <ActivityIndicator color={theme.accent} />
            <T color={theme.fg2}>{busy === 'voice' ? 'Ovoz matnga aylantirilmoqda…' : 'Rasm o‘qilmoqda…'}</T>
          </View>
        )}
        {error && <T center color={theme.neg}>{error}</T>}
        {ai && <T v="small" center color={theme.fg3}>{ai}</T>}
        <Btn kind="ghost" icon="pen" title="Qo‘lda kiritish" onPress={() => setForm(EMPTY)} testID="manual" />
        <T v="small" center color={theme.fg3}>Karta raqami, CVV yoki SMS kodni yozmang: ilova ularni qabul qilmaydi.</T>
      </Screen>
    );
  }

  const heard = form.heard ?? (form.source !== 'manual' || form.rawText ? form.rawText : null);
  return (
    <Screen>
      <Header back={false} title="Tekshiring" right={closeButton} />
      {heard && (
        <Card pad={14} hue={theme.accent} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Icon name={form.heard ? 'mic' : form.source === 'screenshot' ? 'img' : 'msg'} size={18} color={theme.accent} />
          <T v="small" color={theme.fg2} style={{ flex: 1 }} lines={4}>{heard}</T>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { setForm(null); setError(null); }}><T v="small" color={theme.accent} style={{ fontFamily: F.b6 }}>Qayta</T></Pressable>
        </Card>
      )}
      <Seg value={form.type} onChange={(type) => set({ type })} options={[{ key: 'expense', label: 'Chiqim' }, { key: 'income', label: 'Kirim' }]} />
      <Field label="SUMMA (SO‘M)" value={form.amount} onChangeText={(amount) => set({ amount })} placeholder="87 000" keyboardType="decimal-pad" testID="amount"
        style={{ fontFamily: F.d6, fontSize: 24, minHeight: 60 }} />
      <View style={{ gap: 8 }}>
        <T v="cap" color={theme.fg2}>KARTA</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {form.newCard && (
            <Chip label={`+ ${form.newCard.network === 'Unknown' ? '' : form.newCard.network + ' '}•• ${form.newCard.last4}`} on={!form.cardId} onPress={() => set({ cardId: null })} />
          )}
          {cards.map((card) => <Chip key={card.id} label={`${card.network === 'Unknown' ? '' : card.network + ' '}•• ${card.last4}`} on={form.cardId === card.id} onPress={() => set({ cardId: form.cardId === card.id ? null : card.id })} />)}
          {cards.length === 0 && !form.newCard && <T v="small" color={theme.fg3}>Karta qo‘shilmagan. Naqd amal sifatida saqlanadi.</T>}
        </View>
        {form.newCard && !form.cardId && <T v="small" color={theme.fg3}>Bu karta ro‘yxatingizga oxirgi 4 raqami bilan qo‘shiladi.</T>}
      </View>
      <Field label={form.type === 'income' ? 'KIMDAN / QAYERDAN' : 'JOY'} value={form.merchant} onChangeText={(merchant) => set({ merchant })} placeholder={form.type === 'income' ? 'Masalan: Oylik' : 'Masalan: Korzinka'} maxLength={120} />
      <View style={{ gap: 8 }}>
        <T v="cap" color={theme.fg2}>TOIFA</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {categories.map((category) => (
            <Chip key={category.id} label={category.name} on={form.categoryId === category.id} hue={theme.hue[categoryHue(category.name)]}
              onPress={() => set({ categoryId: form.categoryId === category.id ? null : category.id })} />
          ))}
        </View>
      </View>
      <Field label="IZOH" value={form.note} onChangeText={(note) => set({ note })} placeholder="Bu nima uchun edi?" maxLength={300} multiline />
      {form.occurredAt && <T v="small" color={theme.fg2}>Vaqti: {dateLabel(form.occurredAt)}</T>}
      {error && <T color={theme.neg}>{error}</T>}
      <Btn title="Saqlash" icon="check" busy={busy === 'save'} onPress={() => void save()} testID="save-tx" />
    </Screen>
  );
}
