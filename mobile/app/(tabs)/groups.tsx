import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { api, GroupDetail, GroupPreview, Groups } from '@/api';
import { GROUP_ICONS } from '@/icons';
import { useApp, useLoad, useTheme } from '@/state';
import { Amount, Avatar, Btn, Card, Chip, Field, IconBtn, Screen, Sheet, Status, T, Tile } from '@/ui';

/** Taklif kodi bilan guruhga qo‘shilish: avval guruh ko‘rsatiladi, keyin foydalanuvchi o‘z o‘rnini tanlaydi. */
function JoinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const { bump } = useApp();
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<GroupPreview | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => { setCode(''); setPreview(null); setSlot(null); setError(null); onClose(); };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await action(); } catch (caught) { setError((caught as Error).message); } finally { setBusy(false); }
  };
  const find = () => run(async () => setPreview(await api.get<GroupPreview>('/groups/preview', { code: code.trim() })));
  const join = () => run(async () => {
    const group = await api.post<GroupDetail>('/groups/join', { code: code.trim(), member_id: slot });
    bump();
    close();
    router.push(`/group/${group.id}`);
  });
  const guests = preview?.members.filter((member) => !member.registered) ?? [];

  return (
    <Sheet open={open} onClose={close} title="Guruhga qo‘shilish">
      {!preview ? (
        <>
          <T color={theme.fg2}>Guruh egasi yuborgan taklif kodini kiriting.</T>
          <Field value={code} onChangeText={setCode} placeholder="Taklif kodi" autoCapitalize="none" autoCorrect={false} />
          {error && <T color={theme.neg}>{error}</T>}
          <Btn title="Guruhni topish" busy={busy} disabled={code.trim().length < 4} onPress={find} />
        </>
      ) : preview.joined ? (
        <>
          <T>Siz «{preview.name}» guruhiga allaqachon qo‘shilgansiz.</T>
          <Btn title="Guruhni ochish" onPress={() => { close(); router.push(`/group/${preview.id}`); }} />
        </>
      ) : (
        <>
          <T v="h3">{preview.name}</T>
          {guests.length > 0 && (
            <>
              <T color={theme.fg2}>Sizni bu ro‘yxatga ism bilan qo‘shishgan bo‘lsa, o‘zingizni tanlang. Shunda hisob-kitobingiz saqlanib qoladi.</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {guests.map((member) => <Chip key={member.id} label={member.name} on={slot === member.id} onPress={() => setSlot(slot === member.id ? null : member.id)} />)}
              </View>
            </>
          )}
          {error && <T color={theme.neg}>{error}</T>}
          <Btn title={slot ? 'Bu men, qo‘shilaman' : 'Yangi a’zo sifatida qo‘shilish'} busy={busy} onPress={join} />
        </>
      )}
    </Sheet>
  );
}

export default function GroupsTab() {
  const theme = useTheme();
  const router = useRouter();
  const { user, ask } = useApp();
  const { data, error, loading, reload } = useLoad(() => api.get<Groups>('/groups'));
  const [join, setJoin] = useState(false);

  const create = async () => {
    // Chegara serverda ham tekshiriladi; bu yerda foydalanuvchi shaklni to‘ldirmasdan oldin ogohlantiriladi.
    if (user && !user.premium && user.usage.groups >= user.limits.groups) {
      const message = `Bepul tarifda ${user.limits.groups} ta guruh ochish mumkin. Premiumda guruhlar cheksiz.`;
      if (await ask({ title: 'Premium kerak', message, ok: 'Tariflarni ko‘rish', cancel: 'Keyinroq' })) router.push('/premium');
      return;
    }
    router.push('/group/new');
  };

  return (
    <Screen onRefresh={reload} refreshing={loading && !!data} bottom={120}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T v="h1" style={{ flex: 1 }}>Guruhlar</T>
        <IconBtn name="link" label="Kod bilan qo‘shilish" onPress={() => setJoin(true)} />
        <IconBtn name="plus" label="Yangi guruh" onPress={create} bg={theme.accent} color={theme.accentFg} />
      </View>

      {!data ? <Status loading={loading} error={error} onRetry={reload} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Card hue={theme.pos} pad={14} style={{ flex: 1, gap: 2 }}>
              <T v="small" color={theme.fg2}>Sizga qaytadi</T>
              <Amount value={data.owed} size={19} color={theme.pos} />
            </Card>
            <Card hue={theme.neg} pad={14} style={{ flex: 1, gap: 2 }}>
              <T v="small" color={theme.fg2}>Siz berasiz</T>
              <Amount value={data.owe} size={19} color={theme.neg} />
            </Card>
          </View>

          {data.groups.length === 0 ? (
            <Card style={{ alignItems: 'center', gap: 12 }}>
              <Tile icon="ppl" hue={theme.accent} size={56} />
              <T center color={theme.fg2}>Ijara, safar yoki ziyofat xarajatlarini do‘stlar bilan bo‘ling. Kim kimga qancha berishini ilova hisoblaydi.</T>
              <Btn small icon="plus" title="Guruh ochish" onPress={create} testID="new-group" />
            </Card>
          ) : data.groups.map((group) => (
            <Card key={group.id} onPress={() => router.push(`/group/${group.id}`)} style={{ gap: 14 }} label={group.name}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Tile icon={GROUP_ICONS[group.icon] ?? 'ppl'} hue={theme.accent} size={48} />
                <View style={{ flex: 1 }}>
                  <T v="h3" lines={1}>{group.name}</T>
                  <T v="small" color={theme.fg2}>{group.member_count} kishi · {group.expense_count} ta xarajat</T>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {group.members.slice(0, 4).map((member, index) => (
                    <View key={member.id} style={{ marginLeft: index ? -10 : 0, borderRadius: 16, borderWidth: 2, borderColor: theme.card }}>
                      <Avatar name={member.name} index={index} me={member.is_me} size={28} />
                    </View>
                  ))}
                </View>
              </View>
              <View style={{ backgroundColor: theme.card2, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T v="small" color={theme.fg2} style={{ flex: 1 }}>
                  {group.my_balance > 0 ? 'Sizga qaytadi' : group.my_balance < 0
                    ? `${group.members.find((member) => member.id === group.my_transfer?.to)?.name ?? 'A’zolar'}ga berasiz`
                    : 'Hisob-kitob teng'}
                </T>
                {group.my_balance !== 0 && <Amount value={group.my_balance} size={16} color={group.my_balance > 0 ? theme.pos : theme.neg} />}
              </View>
            </Card>
          ))}
        </>
      )}
      <JoinSheet open={join} onClose={() => setJoin(false)} />
    </Screen>
  );
}
