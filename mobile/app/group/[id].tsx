import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';

import { api, GroupDetail, Member, Transfer } from '@/api';
import { dayLabel, money, num, parseAmount } from '@/format';
import { GROUP_ICONS, Icon } from '@/icons';
import { useApp, useLoad, useTheme } from '@/state';
import { F } from '@/theme';
import { Amount, Avatar, Btn, Card, Chip, Divider, Field, Header, IconBtn, Screen, Seg, Sheet, Status, T, Tile } from '@/ui';

type SheetProps = { group: GroupDetail; open: boolean; onClose: () => void; onDone: (group: GroupDetail) => void };

function ExpenseSheet({ group, open, onClose, onDone }: SheetProps) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(group.me);
  const [among, setAmong] = useState<number[]>(group.members.map((member) => member.id));
  const [mode, setMode] = useState<'equal' | 'exact'>('equal');
  const [parts, setParts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(''); setAmount(''); setPaidBy(group.me); setAmong(group.members.map((member) => member.id)); setMode('equal'); setParts({}); setError(null);
  }, [open, group]);

  const total = parseAmount(amount) ?? 0;
  const exactSum = among.reduce((sum, id) => sum + (parseAmount(parts[id] ?? '') ?? 0), 0);
  const save = async () => {
    if (!title.trim()) return setError('Xarajat nomini yozing.');
    if (!total) return setError('Summani kiriting.');
    if (among.length === 0) return setError('Kamida bir kishini tanlang.');
    if (mode === 'exact' && Math.abs(exactSum - total) > 0.009) return setError(`Ulushlar yig‘indisi ${num(exactSum)}, xarajat esa ${num(total)}. Ular teng bo‘lishi kerak.`);
    setBusy(true);
    setError(null);
    try {
      const body = mode === 'equal'
        ? { split: 'equal', member_ids: among }
        : { split: 'exact', shares: Object.fromEntries(among.map((id) => [String(id), parseAmount(parts[id] ?? '') ?? 0]).filter(([, value]) => value)) };
      onDone(await api.post<GroupDetail>(`/groups/${group.id}/expenses`, { title: title.trim(), amount: total, paid_by: paidBy, ...body }));
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Xarajat qo‘shish">
      <Field label="NIMA UCHUN" value={title} onChangeText={setTitle} placeholder="Masalan: Ijara" maxLength={128} testID="expense-title" />
      <Field label="SUMMA (SO‘M)" value={amount} onChangeText={setAmount} placeholder="300 000" keyboardType="decimal-pad" style={{ fontFamily: F.d6, fontSize: 22 }} testID="expense-amount" />
      <View style={{ gap: 8 }}>
        <T v="cap" color={theme.fg2}>KIM TO‘LADI</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {group.members.map((member) => <Chip key={member.id} label={member.is_me ? 'Men' : member.name} on={paidBy === member.id} onPress={() => setPaidBy(member.id)} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <T v="cap" color={theme.fg2}>KIMLAR O‘RTASIDA</T>
        <Seg value={mode} onChange={setMode} options={[{ key: 'equal', label: 'Teng bo‘lish' }, { key: 'exact', label: 'Aniq summa' }]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {group.members.map((member) => {
            const on = among.includes(member.id);
            return <Chip key={member.id} label={member.is_me ? 'Men' : member.name} on={on} onPress={() => setAmong(on ? among.filter((id) => id !== member.id) : [...among, member.id])} />;
          })}
        </View>
        {mode === 'equal' && total > 0 && among.length > 0 && <T v="small" color={theme.fg2}>Har biriga taxminan {money(Math.round((total / among.length) * 100) / 100)}</T>}
        {mode === 'exact' && group.members.filter((member) => among.includes(member.id)).map((member) => (
          <View key={member.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T style={{ flex: 1 }} lines={1}>{member.is_me ? 'Men' : member.name}</T>
            <View style={{ width: 150 }}>
              <Field value={parts[member.id] ?? ''} onChangeText={(value) => setParts({ ...parts, [member.id]: value })} placeholder="0" keyboardType="decimal-pad" />
            </View>
          </View>
        ))}
        {mode === 'exact' && total > 0 && <T v="small" color={Math.abs(exactSum - total) > 0.009 ? theme.warn : theme.pos}>Kiritildi: {num(exactSum)} / {num(total)}</T>}
      </View>
      {error && <T color={theme.neg}>{error}</T>}
      <Btn title="Saqlash" icon="check" busy={busy} onPress={save} testID="expense-save" />
    </Sheet>
  );
}

function MemberSheet({ group, open, onClose, onDone }: SheetProps) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (open) { setName(''); setError(null); } }, [open]);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await api.post<GroupDetail>(`/groups/${group.id}/members`, { name: name.trim() }));
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="A’zo qo‘shish">
      <Field label="ISM" value={name} onChangeText={setName} placeholder="Masalan: Aziz" maxLength={64} autoFocus />
      <T v="small" color={theme.fg2}>Ilovasi bor do‘stingizga taklif kodini yuboring: u qo‘shilganda shu ismni o‘ziga biriktiradi.</T>
      {error && <T color={theme.neg}>{error}</T>}
      <Btn title="Qo‘shish" busy={busy} disabled={!name.trim()} onPress={save} />
    </Sheet>
  );
}

export default function GroupScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bump, ask, toast } = useApp();
  const { data: group, error, loading, reload, setData } = useLoad(() => api.get<GroupDetail>(`/groups/${id}`), [id]);
  const [sheet, setSheet] = useState<'expense' | 'member' | null>(null);

  const person = (memberId: number): Member => group?.members.find((member) => member.id === memberId) ?? { id: memberId, name: '—' };
  const label = (memberId: number) => (person(memberId).is_me ? 'Siz' : person(memberId).name);
  const index = (memberId: number) => group?.members.findIndex((member) => member.id === memberId) ?? 0;
  const done = (next: GroupDetail) => { setData(next); setSheet(null); bump(); };
  const act = async (question: Parameters<typeof ask>[0], action: () => Promise<GroupDetail | null>, message: string) => {
    if (!(await ask(question))) return;
    try {
      const next = await action();
      bump();
      toast(message);
      if (next) setData(next); else router.back();
    } catch (caught) {
      toast((caught as Error).message);
    }
  };
  const settle = (transfer: Transfer) => act(
    { title: 'To‘lov belgilansinmi?', message: `${label(transfer.from)} → ${label(transfer.to)}: ${money(transfer.amount)}. Pul ilovadan tashqarida berilgan bo‘lishi kerak.`, ok: 'Ha, to‘landi' },
    () => api.post<GroupDetail>(`/groups/${group!.id}/payments`, { from_member: transfer.from, to_member: transfer.to, amount: transfer.amount }),
    'To‘lov yozib qo‘yildi.',
  );
  const invite = async () => {
    if (!group) return;
    const message = `«${group.name}» guruhiga qo‘shiling. Karta nazoratchi ilovasida: Guruhlar → kod bilan qo‘shilish. Kod: ${group.invite_code}`;
    try {
      if (Platform.OS === 'web') throw new Error('no share sheet');
      await Share.share({ message });
    } catch {
      await Clipboard.setStringAsync(group.invite_code);
      toast('Taklif kodi nusxalandi.');
    }
  };

  if (!group) {
    return <Screen><Header title="Guruh" /><Status loading={loading} error={error} onRetry={reload} /></Screen>;
  }
  const balance = group.my_balance;
  return (
    <Screen onRefresh={reload} refreshing={loading}>
      <Header title={group.name} right={<IconBtn name="share" label="Taklif qilish" onPress={invite} />} />

      <Card hue={balance > 0 ? theme.pos : balance < 0 ? theme.neg : theme.accent} style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Tile icon={GROUP_ICONS[group.icon] ?? 'ppl'} hue={theme.accent} size={48} />
          <View style={{ flex: 1 }}>
            <T v="small" color={theme.fg2}>{balance > 0 ? 'Sizga qaytadi' : balance < 0 ? 'Siz berasiz' : 'Hisob-kitob teng'}</T>
            <Amount value={balance} size={28} color={balance > 0 ? theme.pos : balance < 0 ? theme.neg : theme.fg} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {([['Jami xarajat', group.total], ['Mening ulushim', group.my_share]] as const).map(([name, value]) => (
            <View key={name} style={{ flex: 1, backgroundColor: theme.card, borderRadius: 16, padding: 12, gap: 2 }}>
              <T v="small" color={theme.fg2}>{name}</T>
              <Amount value={value} size={16} />
            </View>
          ))}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn title="Xarajat qo‘shish" icon="plus" onPress={() => setSheet('expense')} style={{ flex: 1 }} testID="add-expense" />
        <Btn kind="soft" title="A’zo" icon="me" onPress={() => setSheet('member')} />
      </View>

      {group.transfers.length > 0 && (
        <>
          <T v="h3" style={{ marginTop: 4 }}>Kim kimga beradi</T>
          <Card pad={14} style={{ gap: 12 }}>
            {group.transfers.map((transfer, row) => (
              <View key={`${transfer.from}-${transfer.to}`} style={{ gap: 10 }}>
                {row > 0 && <Divider />}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Avatar name={person(transfer.from).name} index={index(transfer.from)} me={person(transfer.from).is_me} size={32} />
                  <Icon name="arrow" size={16} color={theme.fg3} width={2} />
                  <Avatar name={person(transfer.to).name} index={index(transfer.to)} me={person(transfer.to).is_me} size={32} />
                  <View style={{ flex: 1 }}>
                    <T v="small" color={theme.fg2} lines={1}>{label(transfer.from)} → {label(transfer.to)}</T>
                    <Amount value={transfer.amount} size={16} />
                  </View>
                  <Btn small kind="soft" title="To‘landi" onPress={() => void settle(transfer)} />
                </View>
              </View>
            ))}
          </Card>
        </>
      )}

      <T v="h3" style={{ marginTop: 4 }}>Xarajatlar</T>
      {group.expenses.length === 0 ? <Status icon="wallet" empty="Hali xarajat yo‘q. Birinchi umumiy xarajatni qo‘shing." /> : (
        <Card pad={14} style={{ gap: 12 }}>
          {group.expenses.map((expense, row) => (
            <View key={expense.id} style={{ gap: 12 }}>
              {row > 0 && <Divider />}
              <Pressable
                accessibilityRole="button" disabled={!expense.can_delete}
                onPress={() => void act(
                  { title: `«${expense.title}» o‘chirilsinmi?`, message: 'Hisob-kitob qayta hisoblanadi.', ok: 'O‘chirish', danger: true },
                  () => api.del<GroupDetail>(`/groups/${group.id}/expenses/${expense.id}`), 'Xarajat o‘chirildi.',
                )}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <Tile icon={expense.from_card ? 'wallet' : 'list'} hue={theme.hue.inv} size={40} />
                <View style={{ flex: 1 }}>
                  <T v="med" lines={1}>{expense.title}</T>
                  <T v="small" color={theme.fg2} lines={1}>{label(expense.paid_by)} to‘ladi · {dayLabel(expense.occurred_at)}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Amount value={expense.amount} size={15} />
                  {expense.shares[String(group.me)] !== undefined && <T v="small" color={theme.fg2}>ulushim {num(expense.shares[String(group.me)])}</T>}
                </View>
              </Pressable>
            </View>
          ))}
        </Card>
      )}

      {group.payments.length > 0 && (
        <>
          <T v="h3" style={{ marginTop: 4 }}>To‘lovlar</T>
          <Card pad={14} style={{ gap: 10 }}>
            {group.payments.map((payment) => (
              <View key={payment.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name="check" size={18} color={theme.pos} width={2.4} />
                <T style={{ flex: 1 }} lines={1}>{label(payment.from)} → {label(payment.to)}</T>
                <Amount value={payment.amount} size={15} />
              </View>
            ))}
          </Card>
        </>
      )}

      <T v="h3" style={{ marginTop: 4 }}>A’zolar</T>
      <Card pad={14} style={{ gap: 12 }}>
        {group.members.map((member, row) => (
          <View key={member.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={member.name} index={row} me={member.is_me} size={38} />
            <View style={{ flex: 1 }}>
              <T v="med" lines={1}>{member.name}{member.is_me ? ' (siz)' : ''}</T>
              <T v="small" color={theme.fg2}>{member.registered ? 'Ilovada' : 'Hali qo‘shilmagan'}</T>
            </View>
            {member.balance ? <Amount value={member.balance} sign={member.balance > 0 ? '+' : '−'} size={15} color={member.balance > 0 ? theme.pos : theme.neg} /> : <T v="small" color={theme.fg3}>teng</T>}
          </View>
        ))}
      </Card>

      <Card hue={theme.accent} style={{ gap: 10 }}>
        <T v="cap" color={theme.fg2}>TAKLIF KODI</T>
        <T style={{ fontFamily: F.d6, fontSize: 22, letterSpacing: 1 }}>{group.invite_code}</T>
        <T v="small" color={theme.fg2}>Kodni do‘stlaringizga yuboring. Ular ilovada «Guruhlar → kod bilan qo‘shilish» orqali kirib, o‘z ismini tanlaydi.</T>
        <Btn small kind="soft" icon="share" title="Kodni ulashish" onPress={invite} />
      </Card>

      <Btn
        kind="danger" icon={group.is_owner ? 'trash' : 'out'} title={group.is_owner ? 'Guruhni o‘chirish' : 'Guruhdan chiqish'}
        onPress={() => void act(
          group.is_owner
            ? { title: 'Guruh o‘chirilsinmi?', message: 'Hamma a’zolar uchun xarajatlar va hisob-kitob butunlay o‘chadi.', ok: 'O‘chirish', danger: true }
            : { title: 'Guruhdan chiqasizmi?', message: 'Ismingiz va hisob-kitobingiz guruhda qoladi, lekin siz uni ko‘rmaysiz.', ok: 'Chiqish', danger: true },
          async () => { await api.del(`/groups/${group.id}`); return null; },
          group.is_owner ? 'Guruh o‘chirildi.' : 'Guruhdan chiqdingiz.',
        )}
      />
      <ExpenseSheet group={group} open={sheet === 'expense'} onClose={() => setSheet(null)} onDone={done} />
      <MemberSheet group={group} open={sheet === 'member'} onClose={() => setSheet(null)} onDone={done} />
    </Screen>
  );
}
