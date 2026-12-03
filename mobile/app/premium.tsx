import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { longDate } from '@/format';
import { Icon, IconName } from '@/icons';
import { useStore } from '@/iap';
import { useApp, useTheme } from '@/state';
import { F, tint } from '@/theme';
import { Btn, Card, Header, Screen, T, Tile } from '@/ui';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'mic', title: 'Ovoz va rasm cheksiz', text: 'Xarajatni aytib yoki chekni suratga olib kiriting' },
  { icon: 'ppl', title: 'Cheksiz guruhlar', text: 'Istagancha umumiy xarajat guruhlari' },
  { icon: 'dl', title: 'Hisobot va eksport', text: 'Hamma amallarni CSV faylda yuklab oling' },
  { icon: 'wallet', title: 'Cheksiz kartalar', text: 'Barcha kartalaringizni bitta joyda kuzating' },
];
// App Store narxni o‘zi ko‘rsatadi; bu qiymatlar do‘kon ulanmagan holat uchun.
const PLANS = [
  { sku: 'premium_yearly', title: 'Yillik', fallback: '159 000 so‘m', per: 'yiliga', badge: '30% arzon' },
  { sku: 'premium_monthly', title: 'Oylik', fallback: '19 000 so‘m', per: 'oyiga', badge: null },
];
const EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export default function Premium() {
  const theme = useTheme();
  const router = useRouter();
  const { user, bump, toast } = useApp();
  const [sku, setSku] = useState('premium_yearly');
  const store = useStore(() => { bump(); toast('Premium yoqildi. Rahmat!'); });
  if (!user) return null;

  const restore = async () => {
    const count = await store.restore();
    if (!count && !store.error) toast('Faol obuna topilmadi.');
  };

  return (
    <Screen>
      <Header title="Premium" />
      <LinearGradient colors={[theme.logoA, theme.logoB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 22, gap: 8, alignItems: 'center' }}>
        <Icon name="crown" size={44} color="#FFFFFF" />
        <T v="h1" center color="#FFFFFF">{user.premium ? 'Premium faol' : 'Cheklovsiz foydalaning'}</T>
        <T center color="rgba(255,255,255,0.8)">
          {user.premium ? (user.until ? `Obuna ${longDate(user.until)} gacha amal qiladi.` : 'Obunangiz faol.') : 'Ovoz, rasm, guruhlar va kartalar chegarasiz.'}
        </T>
      </LinearGradient>

      <Card style={{ gap: 14 }}>
        {FEATURES.map((feature) => (
          <View key={feature.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Tile icon={feature.icon} hue={theme.accent} size={42} />
            <View style={{ flex: 1 }}>
              <T v="med">{feature.title}</T>
              <T v="small" color={theme.fg2}>{feature.text}</T>
            </View>
          </View>
        ))}
      </Card>

      {user.premium ? (
        <Btn kind="soft" title="Obunani boshqarish" onPress={() => void Linking.openURL('https://apps.apple.com/account/subscriptions')} />
      ) : (
        <>
          <View style={{ gap: 10 }}>
            {PLANS.map((plan) => {
              const on = plan.sku === sku;
              return (
                <Pressable key={plan.sku} testID={`plan-${plan.sku}`} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setSku(plan.sku)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, backgroundColor: on ? tint(theme.accent, theme.dark ? 0.14 : 0.1) : theme.card, borderWidth: 2, borderColor: on ? theme.accent : theme.dark ? theme.line : 'transparent' }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? theme.accent : theme.fg3, alignItems: 'center', justifyContent: 'center' }}>
                    {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.accent }} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <T v="h3">{plan.title}</T>
                      {plan.badge && <View style={{ backgroundColor: theme.accent, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}><T v="cap" color={theme.accentFg}>{plan.badge}</T></View>}
                    </View>
                    <T v="small" color={theme.fg2}>Avtomatik yangilanadi</T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T style={{ fontFamily: F.d6, fontSize: 17 }}>{store.prices[plan.sku] ?? plan.fallback}</T>
                    <T v="small" color={theme.fg2}>{plan.per}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Btn title="Premiumga o‘tish" icon="crown" busy={store.busy} disabled={!store.available} onPress={() => void store.buy(sku)} testID="buy" />
          {!store.available && <T v="small" center color={theme.fg3}>Xarid App Store’dan o‘rnatilgan ilovada ishlaydi.</T>}
          {store.error && <T center color={theme.neg}>{store.error}</T>}
          <Btn kind="ghost" small title="Xaridlarni tiklash" disabled={!store.available || store.busy} onPress={restore} />
        </>
      )}

      <T v="small" center color={theme.fg3}>
        To‘lov Apple ID hisobingizdan olinadi. Obuna joriy davr tugashidan kamida 24 soat oldin bekor qilinmasa, o‘sha narxda avtomatik yangilanadi. Uni App Store sozlamalaridan istalgan payt bekor qilish mumkin.
      </T>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(EULA)}><T v="small" color={theme.accent}>Foydalanish shartlari</T></Pressable>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/privacy')}><T v="small" color={theme.accent}>Maxfiylik siyosati</T></Pressable>
      </View>
    </Screen>
  );
}
