import { BlurView } from 'expo-blur';
import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/icons';
import { useTheme } from '@/state';
import { F, tint } from '@/theme';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Asosiy', icon: 'home' },
  { name: 'tx', label: 'Amallar', icon: 'list' },
  { name: 'stats', label: 'Statistika', icon: 'pie' },
  { name: 'groups', label: 'Guruhlar', icon: 'ppl' },
];

/** Shisha kapsula ko‘rinishidagi pastki panel va alohida yumaloq «+» tugmasi. */
function Bar({ state, go }: { state: { index: number; routes: { name: string; key: string }[] }; go: (routeKey: string) => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const current = state.routes[state.index]?.name;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 12) + 4, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, width: '100%', maxWidth: 480 }}>
        <BlurView
          intensity={40} tint={theme.dark ? 'dark' : 'light'}
          style={{ flex: 1, flexDirection: 'row', borderRadius: 30, overflow: 'hidden', padding: 6, backgroundColor: tint(theme.card, theme.dark ? 0.78 : 0.86), borderWidth: 1, borderColor: theme.line }}
        >
          {TABS.map((tab) => {
            const on = tab.name === current;
            return (
              <Pressable
                key={tab.name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tab.label}
                onPress={() => { const route = state.routes.find((item) => item.name === tab.name); if (route) go(route.key); }}
                style={{ flex: 1, height: 52, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? theme.accentSoft : 'transparent' }}
              >
                <Icon name={tab.icon} size={22} color={on ? theme.accent : theme.fg2} />
                <Text numberOfLines={1} style={{ fontFamily: on ? F.b6 : F.b5, fontSize: 10.5, color: on ? theme.accent : theme.fg2 }}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </BlurView>
        <Pressable
          testID="add-button" accessibilityRole="button" accessibilityLabel="Amal qo‘shish" onPress={() => router.push('/add')}
          style={({ pressed }) => ({
            width: 62, height: 62, borderRadius: 31, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center',
            shadowColor: theme.accent, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8, opacity: pressed ? 0.85 : 1,
          })}
        >
          <Icon name="plus" size={28} color={theme.accentFg} width={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <Bar state={props.state} go={props.navigateToTab} />}>
      {TABS.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />)}
    </Tabs>
  );
}
