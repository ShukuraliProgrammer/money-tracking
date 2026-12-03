import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, TabIcon, TabIconName } from '@/icons';
import { useSheets } from '@/sheets';
import { useTheme } from '@/state';
import { F, tint } from '@/theme';
import { Glass } from '@/ui';

const TABS: { name: string; label: string; icon: TabIconName }[] = [
  { name: 'index', label: 'Asosiy', icon: 'tabHome' },
  { name: 'tx', label: 'Amallar', icon: 'tabList' },
  { name: 'stats', label: 'Statistika', icon: 'tabStats' },
  { name: 'groups', label: 'Guruhlar', icon: 'tabGroups' },
];

/** Shisha kapsula: tanlangan bo‘lim ostida sirpanuvchi belgi; yonida alohida shisha «+». */
function Bar({ state, go }: { state: { index: number; routes: { name: string; key: string }[] }; go: (routeKey: string) => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { show } = useSheets();
  const current = Math.max(0, TABS.findIndex((tab) => tab.name === state.routes[state.index]?.name));
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(current)).current;
  useEffect(() => {
    Animated.spring(slide, { toValue: current, useNativeDriver: true, friction: 9, tension: 90 }).start();
  }, [current, slide]);
  const tab = width / TABS.length;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
      <LinearGradient pointerEvents="none" colors={[tint(theme.bg, 0), theme.bg]} locations={[0, 0.7]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom + 130 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, width: '100%', maxWidth: 440, paddingBottom: Math.max(insets.bottom, 10) + 8 }}>
        <Glass style={{ flex: 1, height: 64, borderRadius: 32, padding: 5 }}>
          <View style={{ flex: 1, flexDirection: 'row' }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
            {width > 0 && (
              <Animated.View style={{
                position: 'absolute', top: 0, bottom: 0, left: 0, width: tab, borderRadius: 27, backgroundColor: theme.tabOn,
                transform: [{ translateX: slide.interpolate({ inputRange: [0, TABS.length - 1], outputRange: [0, tab * (TABS.length - 1)] }) }],
              }} />
            )}
            {TABS.map((item, index) => {
              const on = index === current;
              return (
                <Pressable
                  key={item.name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={item.label}
                  onPress={() => { const route = state.routes.find((entry) => entry.name === item.name); if (route) go(route.key); }}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
                >
                  <TabIcon name={item.icon} color={on ? theme.fg : theme.fg2} />
                  <Text numberOfLines={1} style={{ fontFamily: F.d6, fontSize: 10.5, lineHeight: 13, color: on ? theme.fg : theme.fg2 }}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Glass>
        <Pressable testID="add-button" accessibilityRole="button" accessibilityLabel="Amal qo‘shish" onPress={() => show({ kind: 'add' })}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
          <Glass style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={28} color={theme.accent} width={2.4} />
          </Glass>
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
