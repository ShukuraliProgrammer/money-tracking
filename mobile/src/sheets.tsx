import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Clipboard from 'expo-clipboard';
import { Contact, ContactField, requestPermissionsAsync } from 'expo-contacts';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, Share, Text, TextInput, View } from 'react-native';

import { api, ApiError, Card as CardT, Category, Draft, GroupDetail, GroupPreview, Groups, Member, Tx, TxType, User } from './api';
import { dayLabel, num, parseAmount } from './format';
import { GROUP_ICONS, Icon, IconName } from './icons';
import { useApp, useTheme } from './state';
import { categoryHue, F, GROUP_HUES, Theme } from './theme';
import { Av, Btn, Btns, CatIc, Chip, Chips, Ck, Field, Form, Ic, Lbl, LinkBtn, mask, Note, Row, Search, Seg, Select, noRing, SheetBody, SheetModal, T, Tile } from './ui';

export type Req =
  | { kind: 'add' } | { kind: 'tx'; tx: Tx } | { kind: 'pick'; tx: Tx } | { kind: 'expense'; groupId: number; tx?: Tx }
  | { kind: 'settle'; groupId: number; from: Member; to: Member; amount: number; people: Member[] }
  | { kind: 'newGroup' } | { kind: 'join' } | { kind: 'manage'; group: GroupDetail } | { kind: 'paywall'; message: string }
  | { kind: 'cards' } | { kind: 'privacy' } | { kind: 'profile' } | { kind: 'lang' } | { kind: 'wipe' } | { kind: 'done'; title: string; hint?: string };
type Api = { show: (req: Req) => void; close: () => void };
const Ctx = createContext<Api>({ show: () => null, close: () => null });
export const useSheets = () => useContext(Ctx);

export const groupHue = (theme: Theme, id: number) => theme.hue[GROUP_HUES[id % GROUP_HUES.length]];
export const groupIcon = (icon: string): IconName => GROUP_ICONS[icon] ?? 'ppl';
const message = (caught: unknown, fallback = 'Xato yuz berdi. Qayta urinib ko‘ring.') => (caught instanceof ApiError ? caught.message : fallback);
const Err = ({ text }: { text: string | null }) => {
  const theme = useTheme();
  return text ? <T v="hint" color={theme.neg}>{text}</T> : null;
};

/** Barcha pastdan chiqadigan oynalar bitta joyda ochiladi: biri ikkinchisiga almashganda oyna yopilmaydi. */
export function SheetHost({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ req: Req | null; n: number }>({ req: null, n: 0 });
  const value = useMemo<Api>(() => ({
    show: (req) => setState((old) => ({ req, n: old.n + 1 })),
    close: () => setState((old) => ({ req: null, n: old.n })),
  }), []);
  const { req } = state;
  return (
    <Ctx.Provider value={value}>
      {children}
      <SheetModal open={!!req} onClose={value.close}>
        {req && <Content key={state.n} req={req} />}
      </SheetModal>
    </Ctx.Provider>
  );
}
function Content({ req }: { req: Req }) {
  switch (req.kind) {
    case 'add': return <Add />;
    case 'tx': return <TxEdit tx={req.tx} />;
    case 'pick': return <PickGroup tx={req.tx} />;
    case 'expense': return <Expense groupId={req.groupId} tx={req.tx} />;
    case 'settle': return <Settle {...req} />;
    case 'newGroup': return <NewGroup />;
    case 'join': return <Join />;
    case 'manage': return <Manage group={req.group} />;
    case 'paywall': return <Paywall text={req.message} />;
    case 'cards': return <Cards />;
    case 'privacy': return <Privacy />;
    case 'profile': return <Profile />;
    case 'lang': return <Lang />;
    case 'wipe': return <Wipe />;
    case 'done': return <Done title={req.title} hint={req.hint} />;
  }
}

function useFetch<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((result) => alive && setData(result)).catch((caught) => alive && setError(message(caught)));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error, setData };
}
const Loading = ({ error }: { error: string | null }) => {
  const theme = useTheme();
  return error ? <Err text={error} /> : <View style={{ padding: 28, alignItems: 'center' }}><ActivityIndicator color={theme.accent} /></View>;
};

/* ---------- muvaffaqiyat va Premium ---------- */
function Done({ title, hint }: { title: string; hint?: string }) {
  const theme = useTheme();
  const { close } = useSheets();
  const pop = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    const timer = setTimeout(close, 1500);
    return () => clearTimeout(timer);
  }, [close, pop]);
  return (
    <SheetBody onClose={close}>
      <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 8, paddingTop: 6, paddingBottom: 26 }}>
        <Animated.View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 6, transform: [{ scale: pop }] }}>
          <Icon name="check" size={38} color={theme.accentFg} width={2.6} />
        </Animated.View>
        <Text style={{ fontFamily: F.d6, fontSize: 21, color: theme.fg }}>{title}</Text>
        {hint ? <T v="hint" center>{hint}</T> : null}
      </View>
    </SheetBody>
  );
}
function Paywall({ text }: { text: string }) {
  const theme = useTheme();
  const router = useRouter();
  const { close } = useSheets();
  return (
    <SheetBody onClose={close} title="Premium kerak">
      <Form>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Tile icon="crown" hue={theme.warn} lg />
          <T v="h2" center>{text}</T>
          <T v="hint" center>Premium bilan ovoz, rasm, guruh va kartalar cheksiz bo‘ladi.</T>
        </View>
        <Btns>
          <Btn title="Premiumni ko‘rish" onPress={() => { close(); router.push('/premium'); }} />
          <Btn kind="soft" title="Keyinroq" onPress={close} />
        </Btns>
      </Form>
    </SheetBody>
  );
}

/* ---------- yangi amal ---------- */
const EXAMPLES = ['Evosda tushlik 87 ming', 'Maosh 9,5 mln Uzcardga', 'Taksi 32 000 Humodan'];
const MAX_SECONDS = 60;
type AddForm = {
  type: TxType; amount: string; cardId: number; newCard: { last4: string; network: string } | null; merchant: string;
  note: string; categoryId: number | null; occurredAt: string | null; source: string; rawText: string | null; heard: boolean;
};
const EMPTY: AddForm = { type: 'expense', amount: '', cardId: 0, newCard: null, merchant: '', note: '', categoryId: null, occurredAt: null, source: 'manual', rawText: null, heard: false };
const NEW_CARD = -1;

function Wave() {
  const theme = useTheme();
  const bars = useRef(Array.from({ length: 18 }, () => new Animated.Value(0.25))).current;
  useEffect(() => {
    const loops = bars.map((bar, index) => Animated.loop(Animated.sequence([
      Animated.delay((index * 67) % 500),
      Animated.timing(bar, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(bar, { toValue: 0.25, duration: 420, useNativeDriver: true }),
    ])));
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [bars]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 70 }}>
      {bars.map((bar, index) => <Animated.View key={index} style={{ width: 5, height: 70, borderRadius: 3, backgroundColor: theme.accent, transform: [{ scaleY: bar }] }} />)}
    </View>
  );
}
function CBtn({ icon, label, onPress, acc, disabled, testID }: { icon: IconName; label: string; onPress: () => void; acc?: boolean; disabled?: boolean; testID?: string }) {
  const theme = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: acc ? theme.accent : theme.seg, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <Icon name={icon} size={22} color={acc ? theme.accentFg : theme.fg} />
    </Pressable>
  );
}

function Add() {
  const theme = useTheme();
  const { bump } = useApp();
  const { show, close } = useSheets();
  const meta = useFetch(() => Promise.all([api.get<{ cards: CardT[] }>('/cards'), api.get<{ categories: Category[] }>('/categories')]));
  const cards = meta.data?.[0].cards ?? [];
  const categories = meta.data?.[1].categories ?? [];

  const [text, setText] = useState('');
  const [form, setForm] = useState<AddForm | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const set = (patch: Partial<AddForm>) => { setDuplicate(false); setForm((current) => (current ? { ...current, ...patch } : current)); };

  const fromDraft = (draft: Draft) => {
    // Matnda karta turi aytilgan bo‘lsa («Humo») va shunday karta bitta bo‘lsa, o‘sha tanlanadi.
    const said = (draft.transcript ?? draft.raw_text ?? '').toLowerCase();
    const byName = cards.filter((card) => card.network !== 'Unknown' && said.includes(card.network.toLowerCase()));
    const known = cards.find((card) => card.id === draft.card_id) ?? (byName.length === 1 && !draft.card_last4 ? byName[0] : undefined);
    const newCard = !known && draft.card_last4 ? { last4: draft.card_last4, network: draft.card_network } : null;
    setForm({
      type: draft.type, amount: draft.amount ? num(draft.amount) : '', cardId: known?.id ?? (newCard ? NEW_CARD : 0), newCard,
      merchant: draft.merchant ?? '', note: draft.note ?? '', categoryId: draft.category_id, occurredAt: draft.occurred_at,
      source: draft.source, rawText: draft.raw_text, heard: !!draft.transcript,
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
      if (caught instanceof ApiError && caught.status === 402) show({ kind: 'paywall', message: caught.message });
      else setError(message(caught, 'O‘qib bo‘lmadi. Qayta urinib ko‘ring.'));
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

  const save = async () => {
    if (!form || busy) return;
    const amount = parseAmount(form.amount);
    if (!amount) return setError('Summani kiriting. Masalan: 87 000');
    setBusy('save');
    setError(null);
    try {
      let cardId: number | null = form.cardId > 0 ? form.cardId : null;
      if (form.cardId === NEW_CARD && form.newCard) cardId = (await api.post<CardT>('/cards', { last4: form.newCard.last4, network: form.newCard.network })).id;
      await api.post('/transactions', {
        type: form.type, amount, merchant: form.merchant.trim() || null, note: form.note.trim() || null, category_id: form.categoryId,
        card_id: cardId, occurred_at: form.occurredAt, source: form.source, raw_text: form.rawText, force: duplicate,
      });
      bump();
      show({ kind: 'done', title: 'Saqlandi', hint: `${form.type === 'income' ? '+' : '−'}${num(amount)} so‘m ro‘yxatga qo‘shildi.` });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) show({ kind: 'paywall', message: caught.message });
      else if (caught instanceof ApiError && caught.code === 'duplicate') setDuplicate(true);
      else setError(message(caught, 'Saqlab bo‘lmadi. Qayta urinib ko‘ring.'));
    } finally {
      setBusy(null);
    }
  };

  if (seconds !== null) {
    return (
      <SheetBody onClose={() => void stopRecording(false)} title="Ovozli kiritish">
        <Form>
          <View style={{ alignItems: 'center', gap: 10 }}>
            <Wave />
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: F.d7, fontSize: 32, color: theme.fg }}>0:{String(seconds).padStart(2, '0')}</Text>
            <T v="hint" center>Tinglayapman. Masalan: «Evosda tushlik, 87 ming, Humodan».</T>
          </View>
          <Btns>
            <Btn title="Tayyor" onPress={() => void stopRecording(true)} />
            <Btn kind="soft" title="Bekor qilish" onPress={() => void stopRecording(false)} />
          </Btns>
        </Form>
      </SheetBody>
    );
  }
  if (busy === 'voice' || busy === 'image') {
    return (
      <SheetBody onClose={close} title={busy === 'image' ? 'Rasm o‘qilyapti' : 'Ovoz o‘qilyapti'}>
        <View style={{ alignItems: 'center', gap: 14, paddingVertical: 26 }}>
          <ActivityIndicator size="large" color={theme.accent} />
          <T v="hint" center>{busy === 'image' ? 'Chekdagi summa, joy va sana ajratilmoqda.' : 'Aytganingiz matnga aylantirilmoqda.'}</T>
        </View>
      </SheetBody>
    );
  }
  if (!form) {
    const send = () => parse('text', () => api.post<Draft>('/parse/text', { text }));
    return (
      <SheetBody onClose={close} title="Yangi amal">
        <Form>
          <T v="hint">Yozing, ayting yoki chek rasmini yuboring. Summa, karta va turni ilova o‘zi ajratadi.</T>
          <View style={{ backgroundColor: theme.input, borderRadius: 24, paddingTop: 6, paddingHorizontal: 8, paddingBottom: 8 }}>
            <TextInput
              testID="add-text" accessibilityLabel="Amal matni" value={text} onChangeText={setText} multiline placeholderTextColor={theme.fg3} selectionColor={theme.accent}
              placeholder="Masalan: Korzinkada 240 ming bozorlik. Bank xabarini ham joylash mumkin."
              style={[{ minHeight: 96, paddingHorizontal: 10, paddingVertical: 10, color: theme.fg, fontFamily: F.b4, fontSize: 15, lineHeight: 21, textAlignVertical: 'top' }, noRing]}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CBtn icon="cam" label="Kamera bilan chek olish" onPress={() => void pick(true)} disabled={!!busy} />
              <CBtn icon="img" label="Galereyadan rasm tanlash" onPress={() => void pick(false)} disabled={!!busy} />
              <View style={{ flex: 1 }} />
              <CBtn icon="mic" label="Ovoz bilan aytish" onPress={() => void startRecording()} disabled={!!busy} />
              <CBtn icon="send" label="Yuborish" acc onPress={() => void send()} disabled={!text.trim() || !!busy} testID="parse-text" />
            </View>
          </View>
          <Chips>{EXAMPLES.map((example) => <Chip key={example} label={example} onPress={() => setText(example)} />)}</Chips>
          <Err text={error} />
          <Btn kind="soft" title="Qo‘lda to‘ldirish" onPress={() => setForm(EMPTY)} testID="manual" />
        </Form>
      </SheetBody>
    );
  }

  const read = form.source !== 'manual' || !!form.rawText;
  const cardOptions = [
    { key: 0, label: 'Kartasiz (naqd)' },
    ...(form.newCard ? [{ key: NEW_CARD, label: `${mask(form.newCard)} · yangi karta` }] : []),
    ...cards.map((card) => ({ key: card.id, label: mask(card) })),
  ];
  return (
    <SheetBody onClose={close} title="Tekshirish" onOk={() => void save()}>
      <Form>
        {read && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.seg, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
            <Ic icon={form.heard ? 'mic' : form.source === 'screenshot' ? 'img' : 'msg'} size={46} />
            <View style={{ flex: 1 }}>
              <T v="med">{form.heard ? 'Ovozdan o‘qildi' : form.source === 'screenshot' ? 'Rasmdan o‘qildi' : 'Matndan o‘qildi'}</T>
              <T v="s">Tekshirib, kerak bo‘lsa tuzating.</T>
            </View>
            <LinkBtn title="Qayta" onPress={() => { setForm(null); setError(null); setDuplicate(false); }} />
          </View>
        )}
        <Field label="Summa, so‘m" value={form.amount} onChangeText={(amount) => set({ amount })} placeholder="87 000" keyboardType="decimal-pad" testID="amount" />
        <Seg wide value={form.type} onChange={(type) => set({ type })} options={[{ key: 'expense', label: 'Chiqim' }, { key: 'income', label: 'Kirim' }]} />
        <Select label="Karta" value={form.cardId} options={cardOptions} onChange={(cardId) => set({ cardId })} />
        <Field label="Qayerga yoki kimdan" value={form.merchant} onChangeText={(merchant) => set({ merchant })} placeholder="Masalan: Korzinka" maxLength={120} />
        <Field label="Nima uchun qilindi?" value={form.note} onChangeText={(note) => set({ note })} placeholder="Qisqa izoh" maxLength={300} />
        <View>
          <Lbl>Tur</Lbl>
          <Chips>
            {categories.map((category) => (
              <Chip key={category.id} label={category.name} on={form.categoryId === category.id} hue={theme.hue[categoryHue(category.name)]}
                onPress={() => set({ categoryId: form.categoryId === category.id ? null : category.id })} />
            ))}
          </Chips>
        </View>
        {duplicate && <Note>Xuddi shunday amal ro‘yxatda bor. Baribir yana saqlash mumkin.</Note>}
        <Err text={error} />
        <Btn title={duplicate ? 'Baribir saqlash' : 'Saqlash'} busy={busy === 'save'} onPress={() => void save()} testID="save-tx" />
      </Form>
    </SheetBody>
  );
}

/* ---------- amal tafsiloti ---------- */
function TxEdit({ tx }: { tx: Tx }) {
  const theme = useTheme();
  const { bump, hide } = useApp();
  const { show, close } = useSheets();
  const categories = useFetch(() => api.get<{ categories: Category[] }>('/categories')).data?.categories ?? [];
  const [note, setNote] = useState(tx.note ?? '');
  const [categoryId, setCategoryId] = useState<number | null>(tx.category?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const income = tx.type === 'income';
  const run = async (action: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      bump();
      show({ kind: 'done', title: done });
    } catch (caught) {
      setError(message(caught));
      setBusy(false);
    }
  };
  const save = () => run(() => api.patch(`/transactions/${tx.id}`, { note: note.trim(), ...(categoryId ? { category_id: categoryId } : { clear_category: true }) }), 'Saqlandi');
  return (
    <SheetBody onClose={close} title={tx.merchant || (income ? 'Kirim' : 'Chiqim')} onOk={() => void save()}>
      <Form>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <CatIc category={categories.find((category) => category.id === categoryId) ?? null} size={56} />
          <Text style={{ fontFamily: F.d7, fontSize: 32, lineHeight: 38, color: income ? theme.pos : theme.fg }}>
            {hide ? '•••' : `${income ? '+' : '−'}${num(tx.amount)}`} <Text style={{ fontFamily: F.d6, fontSize: 16, color: theme.fg2 }}>so‘m</Text>
          </Text>
          <T v="hint">{[dayLabel(tx.occurred_at), tx.card ? mask(tx.card) : null].filter(Boolean).join(' · ')}</T>
        </View>
        <Field label="Nima uchun qilindi?" value={note} onChangeText={setNote} placeholder="Masalan: tushlik, sovg‘a, ijara" maxLength={300} testID="tx-note" />
        <View>
          <Lbl>Qaysi turga kiradi?</Lbl>
          <Chips>
            {categories.map((category) => (
              <Chip key={category.id} label={category.name} on={category.id === categoryId} hue={theme.hue[categoryHue(category.name)]}
                onPress={() => setCategoryId(category.id === categoryId ? null : category.id)} />
            ))}
          </Chips>
        </View>
        <Err text={error} />
        <Btns>
          <Btn title="Saqlash" busy={busy} onPress={() => void save()} testID="tx-save" />
          {!income && !tx.split_group && <Btn kind="soft" icon="ppl" title="Guruhda bo‘lish" onPress={() => show({ kind: 'pick', tx })} />}
        </Btns>
        <Pressable accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}
          onPress={() => (confirm ? void run(() => api.del(`/transactions/${tx.id}`), 'O‘chirildi') : setConfirm(true))}>
          <T v="hint" color={theme.neg}>{confirm ? 'Tasdiqlash: amal butunlay o‘chadi' : 'Amalni o‘chirish'}</T>
        </Pressable>
      </Form>
    </SheetBody>
  );
}
function PickGroup({ tx }: { tx: Tx }) {
  const theme = useTheme();
  const { show, close } = useSheets();
  const { data, error } = useFetch(() => api.get<Groups>('/groups'));
  return (
    <SheetBody onClose={close} title="Qaysi guruhda?">
      {!data ? <Loading error={error} /> : data.groups.length === 0 ? (
        <Form>
          <T v="hint" center>Hali guruh yo‘q. Avval guruh oching.</T>
          <Btn title="Guruh ochish" onPress={() => show({ kind: 'newGroup' })} />
        </Form>
      ) : data.groups.map((group) => (
        <Row key={group.id} chev left={<Ic icon={groupIcon(group.icon)} hue={groupHue(theme, group.id)} />} title={group.name}
          sub={`${group.member_count} kishi`} onPress={() => show({ kind: 'expense', groupId: group.id, tx })} />
      ))}
    </SheetBody>
  );
}

/* ---------- guruh xarajati va hisob-kitob ---------- */
type SplitMode = 'equal' | 'exact' | 'percent';
function Expense({ groupId, tx }: { groupId: number; tx?: Tx }) {
  const theme = useTheme();
  const { bump } = useApp();
  const { show, close } = useSheets();
  const { data: group, error: loadError } = useFetch(() => api.get<GroupDetail>(`/groups/${groupId}`));
  const [title, setTitle] = useState(tx ? tx.note || tx.merchant || '' : '');
  const [amount, setAmount] = useState(tx ? num(tx.amount) : '');
  const [paidBy, setPaidBy] = useState<number | null>(null);
  const [mode, setMode] = useState<SplitMode>('equal');
  const [off, setOff] = useState<number[]>([]);
  const [parts, setParts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!group) return <SheetBody onClose={close} title="Xarajat"><Loading error={loadError} /></SheetBody>;

  const total = parseAmount(amount) ?? 0;
  const among = group.members.filter((member) => !off.includes(member.id));
  const typed = (id: number) => parseAmount(parts[id] ?? '') ?? 0;
  const sum = group.members.reduce((acc, member) => acc + typed(member.id), 0);
  const save = async () => {
    if (busy) return;
    if (!title.trim()) return setError('Xarajat nima uchunligini yozing.');
    if (!total) return setError('Summani kiriting.');
    let body: Record<string, unknown>;
    if (mode === 'equal') {
      if (among.length === 0) return setError('Kamida bir kishini tanlang.');
      body = { split: 'equal', member_ids: among.map((member) => member.id) };
    } else {
      const target = mode === 'exact' ? total : 100;
      if (Math.abs(sum - target) > 0.009) return setError(mode === 'exact' ? `Ulushlar yig‘indisi ${num(sum)}, xarajat esa ${num(total)} so‘m. Ular teng bo‘lishi kerak.` : `Foizlar yig‘indisi ${num(sum)}. U 100 bo‘lishi kerak.`);
      const rows = group.members.map((member) => [member.id, mode === 'exact' ? typed(member.id) : Math.round(total * typed(member.id)) / 100] as [number, number]).filter(([, value]) => value > 0);
      // Foizdan qolgan tiyinlar birinchi ulushga qo‘shiladi: yig‘indi aniq chiqishi kerak.
      if (mode === 'percent' && rows.length) rows[0][1] = Math.round((rows[0][1] + total - rows.reduce((acc, [, value]) => acc + value, 0)) * 100) / 100;
      body = { split: 'exact', shares: Object.fromEntries(rows.map(([id, value]) => [String(id), value])) };
    }
    setBusy(true);
    setError(null);
    try {
      await api.post(`/groups/${group.id}/expenses`, { title: title.trim(), amount: total, paid_by: paidBy ?? group.me, transaction_id: tx?.id, ...body });
      bump();
      show({ kind: 'done', title: 'Xarajat qo‘shildi', hint: `${group.name} · ${num(total)} so‘m` });
    } catch (caught) {
      setError(message(caught));
      setBusy(false);
    }
  };
  const label = (member: Member) => (member.id === group.me ? 'Siz' : member.name);
  return (
    <SheetBody onClose={close} title={`Xarajat · ${group.name}`} onOk={() => void save()}>
      <Form>
        <Field label="Nima uchun?" value={title} onChangeText={setTitle} placeholder="Masalan: taksi, bozorlik" maxLength={128} testID="expense-title" />
        <Field label="Summa, so‘m" value={amount} onChangeText={setAmount} placeholder="120 000" keyboardType="decimal-pad" editable={!tx} testID="expense-amount" />
        <Select label="Kim to‘ladi?" value={paidBy ?? group.me} options={group.members.map((member) => ({ key: member.id, label: label(member) }))} onChange={setPaidBy} />
        <View>
          <Lbl>Qanday bo‘linadi?</Lbl>
          <Seg<SplitMode> wide value={mode} onChange={(next) => { setMode(next); setParts({}); setError(null); }}
            options={[{ key: 'equal', label: 'Teng' }, { key: 'exact', label: 'Summa' }, { key: 'percent', label: 'Foiz' }]} />
          <View style={{ marginTop: 8 }}>
            {group.members.map((member, index) => {
              const on = !off.includes(member.id);
              const avatar = <Av name={member.name} index={index} me={member.id === group.me} size={30} />;
              return mode === 'equal' ? (
                <Pressable key={member.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label(member)}
                  onPress={() => setOff(on ? [...off, member.id] : off.filter((id) => id !== member.id))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                  <Ck on={on} />{avatar}
                  <T v="med" lines={1} style={{ flex: 1 }}>{label(member)}</T>
                  <T v="hint">{on && total ? `${num(Math.round(total / among.length))} so‘m` : '—'}</T>
                </Pressable>
              ) : (
                <View key={member.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                  {avatar}
                  <T v="med" lines={1} style={{ flex: 1 }}>{label(member)}</T>
                  <TextInput accessibilityLabel={`${label(member)} ulushi`} value={parts[member.id] ?? ''} onChangeText={(value) => setParts({ ...parts, [member.id]: value })}
                    keyboardType="decimal-pad" placeholder="0" placeholderTextColor={theme.fg3} selectionColor={theme.accent}
                    style={[{ width: 118, minHeight: 44, borderRadius: 14, backgroundColor: theme.input, paddingHorizontal: 12, textAlign: 'right', color: theme.fg, fontFamily: F.b5, fontSize: 15 }, noRing]} />
                  <T v="hint" style={{ width: 34 }}>{mode === 'exact' ? 'so‘m' : '%'}</T>
                </View>
              );
            })}
          </View>
        </View>
        <T v="hint">
          {mode === 'equal' ? `${among.length} kishi orasida teng bo‘linadi.` : mode === 'exact' ? `Kiritildi: ${num(sum)} / ${num(total)} so‘m` : `Kiritildi: ${num(sum)} / 100 foiz`}
        </T>
        <Err text={error} />
        <Btn title="Saqlash" busy={busy} onPress={() => void save()} testID="expense-save" />
      </Form>
    </SheetBody>
  );
}
function Settle({ groupId, from, to, amount, people }: { groupId: number; from: Member; to: Member; amount: number; people: Member[] }) {
  const theme = useTheme();
  const { bump } = useApp();
  const { show, close } = useSheets();
  const [value, setValue] = useState(num(amount));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = (member: Member) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
      <Av name={member.name} index={people.findIndex((person) => person.id === member.id)} me={member.is_me} />
      <Text numberOfLines={1} style={{ fontFamily: F.d6, fontSize: 17, color: theme.fg, flexShrink: 1 }}>{member.is_me ? 'Siz' : member.name}</Text>
    </View>
  );
  const save = async () => {
    const paid = parseAmount(value);
    if (!paid) return setError('Summani kiriting.');
    if (busy) return;
    setBusy(true);
    try {
      await api.post(`/groups/${groupId}/payments`, { from_member: from.id, to_member: to.id, amount: paid });
      bump();
      show({ kind: 'done', title: 'Belgilandi', hint: `${num(paid)} so‘m to‘langan deb yozildi.` });
    } catch (caught) {
      setError(message(caught));
      setBusy(false);
    }
  };
  return (
    <SheetBody onClose={close} title="Hisob-kitob" onOk={() => void save()}>
      <Form>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          {who(from)}<Icon name="arrow" size={22} color={theme.fg2} />{who(to)}
        </View>
        <Field label="Summa, so‘m" value={value} onChangeText={setValue} keyboardType="decimal-pad" testID="settle-amount" />
        <T v="hint">Pul ilovadan tashqarida beriladi: naqd yoki o‘tkazma bilan. Bu yerda faqat to‘langani belgilanadi.</T>
        <Err text={error} />
        <Btn title="To‘landi deb belgilash" busy={busy} onPress={() => void save()} testID="settle-save" />
      </Form>
    </SheetBody>
  );
}

/* ---------- yangi guruh ---------- */
const iconFor = (name: string) => {
  const text = name.toLowerCase();
  if (/safar|sayohat|tog|dam olish|chimyon/.test(text)) return 'safar';
  if (/uy|kvartira|ijara|xonadon/.test(text)) return 'uy';
  if (/ovqat|tushlik|kafe|bozor/.test(text)) return 'ovq';
  if (/ish|ofis|jamoa/.test(text)) return 'ish';
  return 'ppl';
};
function NewGroup() {
  const { bump } = useApp();
  const router = useRouter();
  const { show, close } = useSheets();
  const known = useFetch(() => api.get<Groups>('/groups')).data;
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [contacts, setContacts] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [person, setPerson] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const friends = useMemo(() => [...new Set((known?.groups ?? []).flatMap((group) => group.members.filter((member) => !member.is_me).map((member) => member.name)))], [known]);
  const everyone = [...new Set([...custom, ...friends, ...(contacts ?? [])])];
  const shown = everyone.filter((entry) => entry.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 40);
  const toggle = (entry: string) => setPicked(picked.includes(entry) ? picked.filter((item) => item !== entry) : [...picked, entry]);
  const loadContacts = async () => {
    setBusy('contacts');
    setError(null);
    try {
      const permission = await requestPermissionsAsync();
      if (!permission.granted) return setError('Kontaktlarga ruxsat berilmagan. Ismni qo‘lda yozib qo‘shish mumkin.');
      const rows = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.GIVEN_NAME, ContactField.FAMILY_NAME]);
      const names = rows.map((row) => (row.fullName || [row.givenName, row.familyName].filter(Boolean).join(' ')).trim()).filter(Boolean);
      setContacts([...new Set(names)].sort((a, b) => a.localeCompare(b)));
    } catch {
      setError('Kontaktlarni o‘qib bo‘lmadi. Ismni qo‘lda yozib qo‘shing.');
    } finally {
      setBusy(null);
    }
  };
  const addPerson = () => {
    const value = person.trim().slice(0, 64);
    if (!value) return;
    if (!custom.includes(value)) setCustom([value, ...custom]);
    if (!picked.includes(value)) setPicked([...picked, value]);
    setPerson('');
    setAdding(false);
  };
  const save = async () => {
    if (busy) return;
    if (!name.trim()) return setError('Guruh nomini yozing.');
    setBusy('save');
    setError(null);
    try {
      const group = await api.post<GroupDetail>('/groups', { name: name.trim(), icon: iconFor(name), members: picked.map((entry) => ({ name: entry.slice(0, 64) })) });
      bump();
      close();
      router.push(`/group/${group.id}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) show({ kind: 'paywall', message: caught.message });
      else setError(message(caught));
      setBusy(null);
    }
  };
  return (
    <SheetBody onClose={close} title="Yangi guruh" onOk={() => void save()}>
      <Form>
        <Field label="Guruh nomi" value={name} onChangeText={setName} placeholder="Masalan: Samarqand safari" maxLength={64} testID="group-name" />
        <View>
          <Lbl>{`A’zolar · ${picked.length + 1} kishi`}</Lbl>
          <Chips>
            <Chip label="Siz" on />
            {picked.map((entry) => <Chip key={entry} label={entry} x a11y={`${entry}ni olib tashlash`} onPress={() => toggle(entry)} />)}
          </Chips>
        </View>
        <Search value={query} onChangeText={setQuery} placeholder="Ism yoki raqam bo‘yicha qidirish" />
        <View>
          {shown.map((entry) => (
            <Row key={entry} role="switch" checked={picked.includes(entry)} left={<Av name={entry} index={everyone.indexOf(entry)} size={30} />}
              title={entry} right={<Ck on={picked.includes(entry)} />} onPress={() => toggle(entry)} />
          ))}
          {contacts === null && (
            <Row chev left={<Ic icon="book" size={36} />} title="Telefon kontaktlaridan tanlash" sub="Ruxsat bersangiz, ism va raqamlar chiqadi"
              onPress={() => void loadContacts()} />
          )}
        </View>
        {adding ? (
          <View style={{ gap: 10 }}>
            <Field label="Ism" value={person} onChangeText={setPerson} placeholder="Masalan: Sardor" maxLength={64} autoFocus onSubmitEditing={addPerson} testID="person-name" />
            <Btn kind="soft" size="md" title="Qo‘shish" onPress={addPerson} testID="person-add" />
          </View>
        ) : <Btn kind="soft" icon="plus" title="Yangi odam qo‘shish" onPress={() => setAdding(true)} testID="new-person" />}
        <T v="hint">Siz guruhga o‘zingiz qo‘shilasiz. Ilovasi yo‘q odamni ham qo‘shish mumkin.</T>
        <Err text={error} />
        <Btn title="Guruh ochish" busy={busy === 'save'} onPress={() => void save()} testID="group-save" />
        <View style={{ alignItems: 'center' }}><LinkBtn title="Taklif kodi bormi? Kod bilan qo‘shilish" onPress={() => show({ kind: 'join' })} /></View>
      </Form>
    </SheetBody>
  );
}
function Join() {
  const { bump } = useApp();
  const router = useRouter();
  const { close } = useSheets();
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<GroupPreview | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await action(); } catch (caught) { setError(message(caught)); } finally { setBusy(false); }
  };
  const open = (id: number) => { bump(); close(); router.push(`/group/${id}`); };
  const guests = preview?.members.filter((member) => !member.registered) ?? [];
  return (
    <SheetBody onClose={close} title="Kod bilan qo‘shilish">
      <Form>
        <Field label="Taklif kodi" value={code} onChangeText={(value) => { setCode(value); setPreview(null); }} placeholder="Masalan: K7M2QX" autoCapitalize="characters" autoCorrect={false} testID="join-code" />
        {preview && (
          <View>
            <Lbl>{`«${preview.name}» guruhi`}</Lbl>
            {preview.joined ? <T v="hint">Siz bu guruh a’zosisiz.</T> : guests.length > 0 && (
              <>
                <T v="hint" style={{ marginBottom: 8 }}>Ro‘yxatda ismingiz bormi? Tanlasangiz, o‘sha a’zoning hisobi sizga o‘tadi.</T>
                <Chips>
                  {guests.map((member) => <Chip key={member.id} label={member.name} on={slot === member.id} onPress={() => setSlot(slot === member.id ? null : member.id)} />)}
                </Chips>
              </>
            )}
          </View>
        )}
        <Err text={error} />
        {!preview ? <Btn title="Guruhni topish" busy={busy} disabled={!code.trim()} onPress={() => void run(async () => setPreview(await api.get<GroupPreview>('/groups/preview', { code: code.trim() })))} />
          : preview.joined ? <Btn title="Guruhni ochish" onPress={() => open(preview.id)} />
            : <Btn title={slot ? 'Shu a’zo sifatida qo‘shilish' : 'Yangi a’zo sifatida qo‘shilish'} busy={busy}
              onPress={() => void run(async () => open((await api.post<GroupDetail>('/groups/join', { code: code.trim(), member_id: slot })).id))} />}
      </Form>
    </SheetBody>
  );
}
function Manage({ group }: { group: GroupDetail }) {
  const theme = useTheme();
  const { bump, toast } = useApp();
  const router = useRouter();
  const { show, close } = useSheets();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invite = async () => {
    const text = `«${group.name}» guruhiga qo‘shiling. Karta nazoratchi ilovasida: Guruhlar → «+» → kod bilan qo‘shilish. Kod: ${group.invite_code}`;
    try {
      if (Platform.OS === 'web') throw new Error('no share sheet');
      await Share.share({ message: text });
    } catch {
      await Clipboard.setStringAsync(group.invite_code);
      toast('Taklif kodi nusxalandi.');
      close();
    }
  };
  const run = async (action: () => Promise<unknown>, after: () => void) => {
    if (busy) return;
    setBusy(true);
    try { await action(); bump(); after(); } catch (caught) { setError(message(caught)); setBusy(false); }
  };
  return (
    <SheetBody onClose={close} title="Guruhga taklif">
      <Form>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T v="hint">Taklif kodi</T>
          <Text selectable style={{ fontFamily: F.d7, fontSize: 32, letterSpacing: 3, color: theme.fg }}>{group.invite_code}</Text>
        </View>
        <Btn icon="share" title="Taklifni ulashish" onPress={() => void invite()} />
        <View style={{ gap: 10 }}>
          <Field label="Ilovasi yo‘q a’zo" value={name} onChangeText={setName} placeholder="Ism" maxLength={64} testID="member-name" />
          <Btn kind="soft" size="md" title="A’zo qo‘shish" busy={busy} disabled={!name.trim()} testID="member-add"
            onPress={() => void run(() => api.post(`/groups/${group.id}/members`, { name: name.trim() }), () => show({ kind: 'done', title: 'A’zo qo‘shildi' }))} />
        </View>
        <Err text={error} />
        <Pressable accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}
          onPress={() => (confirm ? void run(() => api.del(`/groups/${group.id}`), () => { close(); router.replace('/groups'); }) : setConfirm(true))}>
          <T v="hint" color={theme.neg}>
            {confirm ? 'Tasdiqlash: bu amalni qaytarib bo‘lmaydi' : group.is_owner ? 'Guruhni o‘chirish' : 'Guruhdan chiqish'}
          </T>
        </Pressable>
      </Form>
    </SheetBody>
  );
}

/* ---------- sozlamalar oynalari ---------- */
const NETWORKS = ['Humo', 'Uzcard', 'Visa', 'Mastercard'];
function Cards() {
  const theme = useTheme();
  const { bump } = useApp();
  const { show, close } = useSheets();
  const { data, error: loadError, setData } = useFetch(() => api.get<{ cards: CardT[] }>('/cards'));
  const [last4, setLast4] = useState('');
  const [network, setNetwork] = useState('Humo');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      setData(await api.get<{ cards: CardT[] }>('/cards'));
      setLast4('');
      setConfirm(null);
      bump();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) show({ kind: 'paywall', message: caught.message });
      else setError(message(caught));
    } finally {
      setBusy(false);
    }
  };
  const hue = (card: CardT) => (card.network === 'Humo' ? theme.hue.qol : card.network === 'Uzcard' ? theme.hue.inv : theme.hue.bosh);
  return (
    <SheetBody onClose={close} title="Kartalarim">
      <Form>
        {!data ? <Loading error={loadError} /> : (
          <View>
            {data.cards.length === 0 && <T v="hint" center style={{ paddingVertical: 10 }}>Hali karta qo‘shilmagan.</T>}
            {data.cards.map((card) => (
              <Row key={card.id} left={<Ic icon="wallet" hue={hue(card)} />} title={mask(card)} sub={confirm === card.id ? 'O‘chirish uchun yana bosing' : card.bank ?? undefined}
                right={
                  <Pressable accessibilityRole="button" accessibilityLabel={`${mask(card)} kartasini o‘chirish`} hitSlop={10}
                    onPress={() => (confirm === card.id ? void run(() => api.del(`/cards/${card.id}`)) : setConfirm(card.id))}>
                    <Icon name="trash" size={20} color={confirm === card.id ? theme.neg : theme.fg3} />
                  </Pressable>
                } />
            ))}
          </View>
        )}
        <Note>Karta raqami to‘liq saqlanmaydi: faqat oxirgi 4 raqam. PIN, CVV va SMS kod hech qachon so‘ralmaydi.</Note>
        <View style={{ gap: 10 }}>
          <Field label="Yangi karta: oxirgi 4 raqam" value={last4} onChangeText={(value) => setLast4(value.replace(/\D/g, '').slice(0, 4))} placeholder="4821" keyboardType="number-pad" maxLength={4} testID="card-last4" />
          <Chips>{NETWORKS.map((item) => <Chip key={item} label={item} on={network === item} onPress={() => setNetwork(item)} />)}</Chips>
          <Err text={error} />
          <Btn kind="soft" size="md" title="Karta qo‘shish" busy={busy} disabled={last4.length !== 4} onPress={() => void run(() => api.post('/cards', { last4, network }))} testID="card-save" />
        </View>
      </Form>
    </SheetBody>
  );
}
const PRIVACY = [
  'Karta raqami to‘liq saqlanmaydi: faqat oxirgi 4 raqam',
  'PIN, CVV, SMS kod va bank paroli so‘ralmaydi',
  'Bank xabarlarini ilova o‘zi o‘qimaydi: faqat siz yuborganini ko‘radi',
  'Izohlar va xabar matni shifrlangan holda saqlanadi',
  'Ma’lumotlaringizni istalgan payt butunlay o‘chirish mumkin',
];
function Privacy() {
  const theme = useTheme();
  const router = useRouter();
  const { close } = useSheets();
  return (
    <SheetBody onClose={close} title="Maxfiylik">
      <Form>
        <View style={{ gap: 12 }}>
          {PRIVACY.map((line) => (
            <View key={line} style={{ flexDirection: 'row', gap: 10 }}>
              <Icon name="check" size={20} color={theme.pos} width={2.4} />
              <T v="sub" color={theme.fg} style={{ flex: 1 }}>{line}</T>
            </View>
          ))}
        </View>
        <Btn kind="soft" title="To‘liq maxfiylik siyosati" onPress={() => { close(); router.push('/privacy'); }} />
      </Form>
    </SheetBody>
  );
}
function Profile() {
  const { user, setUser } = useApp();
  const { show, close } = useSheets();
  const [name, setName] = useState(user?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      setUser(await api.patch<User>('/me', { name: name.trim() }));
      show({ kind: 'done', title: 'Saqlandi' });
    } catch (caught) {
      setError(message(caught));
      setBusy(false);
    }
  };
  return (
    <SheetBody onClose={close} title="Profil" onOk={() => void save()}>
      <Form>
        <Field label="Ism" value={name} onChangeText={setName} maxLength={64} testID="profile-name" />
        <Err text={error} />
        <Btn title="Saqlash" busy={busy} onPress={() => void save()} />
      </Form>
    </SheetBody>
  );
}
function Lang() {
  const theme = useTheme();
  const { close } = useSheets();
  return (
    <SheetBody onClose={close} title="Til">
      <Form>
        <Row left={null} title="O‘zbekcha" right={<Icon name="check" size={20} color={theme.accent} width={2.4} />} />
        <T v="hint">Boshqa tillar keyingi yangilanishlarda qo‘shiladi.</T>
      </Form>
    </SheetBody>
  );
}
function Wipe() {
  const theme = useTheme();
  const { signOut } = useApp();
  const { close } = useSheets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wipe = async () => {
    setBusy(true);
    try {
      await api.del('/me');
      close();
      await signOut();
    } catch (caught) {
      setError(message(caught));
      setBusy(false);
    }
  };
  return (
    <SheetBody onClose={close} title="Ma’lumotlarni o‘chirish">
      <Form>
        <T v="sub">Hisobingiz, barcha amallar, kartalar va izohlar butunlay o‘chadi. Umumiy guruhlarda ismingiz o‘rnida «O‘chirilgan foydalanuvchi» qoladi. Buni qaytarib bo‘lmaydi.</T>
        <Err text={error} />
        <Btns>
          <Btn kind="hue" hue={theme.neg} title="Hammasini o‘chirish" busy={busy} onPress={() => void wipe()} testID="wipe-ok" />
          <Btn kind="soft" title="Bekor qilish" onPress={close} />
        </Btns>
      </Form>
    </SheetBody>
  );
}
