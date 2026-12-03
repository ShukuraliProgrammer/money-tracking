import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { api, GroupDetail, GroupExpense, Member, Transfer } from '@/api';
import { dayLabel } from '@/format';
import { Icon } from '@/icons';
import { groupHue, groupIcon, useSheets } from '@/sheets';
import { useApp, useLoad, useTheme } from '@/state';
import { F } from '@/theme';
import { Av, Avs, Big, Btn, Btns, GBtn, HeadDetail, Panel, Row, Screen, SecH, Stack, Status, STile, T, Tag, Tile, useM } from '@/ui';

export default function Group() {
  const theme = useTheme();
  const m = useM();
  const { show } = useSheets();
  const { ask, bump, toast } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: group, error, loading, reload } = useLoad(() => api.get<GroupDetail>(`/groups/${id}`), [id]);
  const header = (
    <HeadDetail title={group?.name ?? 'Guruh'}
      right={<View testID="group-share"><GBtn icon="share" acc label="Guruhga taklif qilish" onPress={() => group && show({ kind: 'manage', group })} /></View>} />
  );
  if (!group) return <Screen deep header={header}><Status loading={loading} error={error} onRetry={reload} /></Screen>;

  const hue = groupHue(theme, group.id);
  const index = (memberId: number) => group.members.findIndex((member) => member.id === memberId);
  const member = (memberId: number): Member => group.members[index(memberId)] ?? { id: memberId, name: '?' };
  const name = (memberId: number) => (memberId === group.me ? 'Siz' : member(memberId).name);
  const avatar = (memberId: number, size = 30) => <Av name={member(memberId).name} index={index(memberId)} me={memberId === group.me} size={size} />;
  const settle = (transfer: Transfer) => show({ kind: 'settle', groupId: group.id, from: member(transfer.from), to: member(transfer.to), amount: transfer.amount, people: group.members });
  const mine = group.transfers.find((transfer) => transfer.from === group.me);
  const incoming = group.transfers.find((transfer) => transfer.to === group.me);
  const balance = group.my_balance;
  const widest = Math.max(1, ...group.members.map((item) => Math.abs(item.balance ?? 0)));
  const remove = async (expense: GroupExpense) => {
    if (!expense.can_delete) return;
    if (!(await ask({ title: 'Xarajat o‘chirilsinmi?', message: `«${expense.title}» guruh hisobidan olib tashlanadi.`, ok: 'O‘chirish', danger: true }))) return;
    try {
      await api.del(`/groups/${group.id}/expenses/${expense.id}`);
      bump();
      toast('Xarajat o‘chirildi.');
    } catch (caught) {
      toast((caught as Error).message);
    }
  };

  return (
    <Screen deep header={header} onRefresh={reload} refreshing={loading}>
      <Stack gap={16}>
        <Panel style={{ alignItems: 'center', gap: 8, paddingVertical: 20 }}>
          <Tile icon={groupIcon(group.icon)} hue={hue} lg />
          <Big value={m(balance, true)} color={balance > 0 ? theme.pos : balance < 0 ? theme.neg : undefined} />
          <T v="hint">{balance > 0 ? 'Guruh sizga qarzdor' : balance < 0 ? 'Siz guruhga qarzdorsiz' : 'Hisob toza'} · {group.members.length} kishi</T>
          <Avs ring={theme.card} people={group.members.map((item, position) => ({ name: item.name, index: position, me: item.id === group.me }))} />
        </Panel>

        <Btns>
          <Btn kind="hue" hue={hue} icon="plus" title="Xarajat qo‘shish" onPress={() => show({ kind: 'expense', groupId: group.id })} testID="add-expense" />
          {mine ? <Btn kind="huesoft" hue={hue} title={`Qarzni to‘lash · ${m(mine.amount)}`} onPress={() => settle(mine)} />
            : incoming ? <Btn kind="huesoft" hue={hue} title={`To‘lovni belgilash · ${m(incoming.amount)}`} onPress={() => settle(incoming)} /> : null}
        </Btns>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <STile icon="sum" hue={hue} value={m(group.total)} label="Jami xarajat" />
          <STile icon="me" value={m(group.my_share)} label="Sizning ulushingiz" />
        </View>

        <View>
          <SecH title="Kim kimga to‘laydi" />
          <Panel list={group.transfers.length > 0}>
            {group.transfers.length === 0 && <T v="hint" center>Hamma hisob-kitob qilingan.</T>}
            {group.transfers.map((transfer) => (
              <View key={`${transfer.from}-${transfer.to}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  {avatar(transfer.from)}<Icon name="arrow" size={16} color={theme.fg3} />{avatar(transfer.to)}
                </View>
                <View style={{ flex: 1 }}>
                  <T v="med" lines={1}>{name(transfer.from)} → {name(transfer.to)}</T>
                  <T v="s">{m(transfer.amount)} so‘m</T>
                </View>
                <Btn size="sm" kind={transfer.from === group.me || transfer.to === group.me ? 'primary' : 'soft'} onPress={() => settle(transfer)}
                  title={transfer.from === group.me ? 'To‘lash' : transfer.to === group.me ? 'Oldim' : 'Belgilash'} />
              </View>
            ))}
          </Panel>
        </View>

        <View>
          <SecH title="A’zolar" right="qarzdor ← 0 → haqdor" />
          <Panel list>
            {group.members.map((item, position) => {
              const value = item.balance ?? 0;
              return (
                <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                  <Av name={item.name} index={position} me={item.id === group.me} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <T v="med" lines={1} style={{ flexShrink: 1 }}>{item.id === group.me ? 'Siz' : item.name}</T>
                      <Text style={{ fontFamily: F.d6, fontSize: 15, color: value > 0 ? theme.pos : value < 0 ? theme.neg : theme.fg2 }}>{m(value, true)}</Text>
                    </View>
                    <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.line, justifyContent: 'center' }}>
                      <View style={{
                        position: 'absolute', top: 0, bottom: 0, borderRadius: 4, width: `${(Math.abs(value) / widest) * 50}%`,
                        backgroundColor: value > 0 ? theme.pos : theme.neg, ...(value > 0 ? { left: '50%' } : { right: '50%' }),
                      }} />
                      <View style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: theme.fg3 }} />
                    </View>
                  </View>
                </View>
              );
            })}
          </Panel>
        </View>

        <View>
          <SecH title="Xarajatlar" right="rang: kim to‘lagan" />
          <Panel list={group.expenses.length > 0}>
            {group.expenses.length === 0 && <T v="hint" center>Hali xarajat yo‘q. Birinchisini qo‘shing.</T>}
            {group.expenses.map((expense) => {
              const share = expense.shares[String(group.me)] ?? 0;
              const paid = expense.paid_by === group.me;
              const back = expense.amount - share;
              return (
                <Row key={expense.id} left={avatar(expense.paid_by, 40)} title={expense.title} onPress={expense.can_delete ? () => void remove(expense) : undefined}
                  sub={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <T v="s" lines={1} style={{ flexShrink: 1 }}>{dayLabel(expense.occurred_at)} · {paid ? 'Siz to‘ladingiz' : `${member(expense.paid_by).name} to‘ladi`} · {m(expense.amount)} so‘m</T>
                      {expense.from_card && <Tag>kartadan</Tag>}
                    </View>
                  }
                  right={
                    <View style={{ alignItems: 'flex-end' }}>
                      {(paid ? back > 0 : share > 0) && (
                        <Text style={{ fontFamily: F.d6, fontSize: 16, lineHeight: 21, color: paid ? theme.pos : theme.fg }}>{paid ? m(back, '+') : m(share, '−')}</Text>
                      )}
                      <Text style={{ fontFamily: F.b4, fontSize: 12, lineHeight: 16, color: theme.fg2 }}>{paid ? (back > 0 ? 'sizga qaytadi' : 'o‘zingiz uchun') : share > 0 ? 'sizning ulush' : 'sizsiz'}</Text>
                    </View>
                  } />
              );
            })}
          </Panel>
          {group.payments.length > 0 && <T v="hint" center style={{ marginTop: 10 }}>{group.payments.length} ta hisob-kitob yozilgan.</T>}
        </View>
      </Stack>
    </Screen>
  );
}
