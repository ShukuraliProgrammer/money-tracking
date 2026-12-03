import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { api, Groups } from '@/api';
import { groupHue, groupIcon, useSheets } from '@/sheets';
import { useLoad, useTheme } from '@/state';
import { mix } from '@/theme';
import { Avs, B, Btn, GBtn, HeadMain, Panel, Screen, SPill, Stack, Status, T, TCard, TcHead, TcNum, useM } from '@/ui';

export default function GroupsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const m = useM();
  const { show } = useSheets();
  const { data, error, loading, reload } = useLoad(() => api.get<Groups>('/groups'));
  const header = (
    <HeadMain title="Guruhlar" right={<View testID="new-group"><GBtn icon="plus" acc label="Yangi guruh" onPress={() => show({ kind: 'newGroup' })} /></View>}
      sub={data ? <>{data.groups.length} ta guruh · umumiy hisob <B>{m(data.owed - data.owe, true)} so‘m</B></> : undefined} />
  );
  if (!data) return <Screen tabs header={header}><Status loading={loading} error={error} onRetry={reload} /></Screen>;
  return (
    <Screen tabs header={header} onRefresh={reload} refreshing={loading}>
      <Stack gap={16}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SPill icon="inc" hue={theme.pos} value={m(data.owed)} label="Sizga qarzdor" />
          <SPill icon="outc" hue={theme.neg} value={m(data.owe)} label="Siz qarzdorsiz" />
        </View>
        {data.groups.length === 0 && <Panel><T v="hint" center>Hali guruh yo‘q. Yuqoridagi «+» bilan oching.</T></Panel>}
        {data.groups.map((group) => {
          const hue = groupHue(theme, group.id);
          const balance = group.my_balance;
          const me = group.members.find((member) => member.is_me);
          const to = group.my_transfer ? group.members.find((member) => member.id === group.my_transfer?.to) : undefined;
          return (
            <Pressable key={group.id} accessibilityRole="button" accessibilityLabel={`${group.name} guruhi`} onPress={() => router.push(`/group/${group.id}`)}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}>
              <TCard hue={hue}>
                <TcHead icon={groupIcon(group.icon)} hue={hue} title={group.name} sub={`${group.member_count} kishi · ${group.expense_count} ta xarajat`}
                  right={<TcNum value={m(balance, true)} color={balance > 0 ? theme.pos : balance < 0 ? theme.neg : undefined}
                    small={balance > 0 ? 'sizga qarzdor' : balance < 0 ? 'siz qarzdorsiz' : 'hisob toza'} />} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avs ring={mix(hue, theme.tintPct, theme.card)} people={group.members.map((member, index) => ({ name: member.name, index, me: member.is_me }))} />
                  {group.my_transfer && me && to
                    ? <Btn kind="hue" hue={hue} size="md" style={{ flex: 1 }} title={`To‘lash · ${m(group.my_transfer.amount)}`}
                      onPress={() => show({ kind: 'settle', groupId: group.id, from: me, to, amount: group.my_transfer!.amount, people: group.members })} />
                    : <Btn kind="huesoft" hue={hue} size="md" icon="plus" style={{ flex: 1 }} title="Xarajat qo‘shish" onPress={() => show({ kind: 'expense', groupId: group.id })} />}
                </View>
              </TCard>
            </Pressable>
          );
        })}
      </Stack>
    </Screen>
  );
}
