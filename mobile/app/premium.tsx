import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { useStore } from '@/iap';
import { IconName, Icon } from '@/icons';
import { useApp, useTheme } from '@/state';
import { F, HueKey, mix } from '@/theme';
import { Btn, Btns, HeadDetail, Ic, LinkBtn, Panel, Row, Screen, SecH, Stack, T, Tag, Tile } from '@/ui';

const FEATURES: { icon: IconName; hue: HueKey; title: string; text: string }[] = [
  { icon: 'mic', hue: 'ovq', title: 'Ovoz va rasm cheksiz', text: 'Bepul tarifda oyiga 10 ta' },
  { icon: 'ppl', hue: 'inv', title: 'Cheksiz guruhlar', text: 'Bepul tarifda 3 ta guruh' },
  { icon: 'pie', hue: 'p2p', title: 'Hisobot va eksport', text: 'Kengaytirilgan statistika va Excel jadvali' },
  { icon: 'wallet', hue: 'maosh', title: 'Cheksiz kartalar', text: 'Bepul tarifda 3 ta karta' },
];
const PLANS = [
  { sku: 'premium_yearly', title: 'Yillik', tag: '30% arzon', sub: 'Oyiga 13 250 so‘mdan tushadi', price: '159 000', per: 'so‘m / yil', store: 'yiliga' },
  { sku: 'premium_monthly', title: 'Oylik', tag: null, sub: 'Har oy to‘lanadi', price: '19 000', per: 'so‘m / oy', store: 'oyiga' },
];
const EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export default function Premium() {
  const theme = useTheme();
  const router = useRouter();
  const { user, bump, toast } = useApp();
  const [sku, setSku] = useState('premium_yearly');
  const store = useStore(() => { bump(); toast('Premium yoqildi. Rahmat!'); });
  if (!user) return null;
  const plan = PLANS.find((item) => item.sku === sku) ?? PLANS[0];
  const restore = async () => {
    const count = await store.restore();
    if (!count && !store.error) toast('Faol obuna topilmadi.');
  };

  return (
    <Screen deep header={<HeadDetail title="Premium" />}>
      <Stack gap={16}>
        <Panel style={{ alignItems: 'center', gap: 8, paddingVertical: 20 }}>
          <Tile icon="crown" hue={theme.warn} lg />
          <Text style={{ fontFamily: F.d7, fontSize: 26, lineHeight: 31, color: theme.fg, textAlign: 'center' }}>{user.premium ? 'Premium faol' : 'Cheklovlarsiz hisob'}</Text>
          <T v="hint" center>Ovoz, rasm, guruh va kartalar cheksiz. Hisobotlarni yuklab oling.</T>
        </Panel>

        <Panel list>
          {FEATURES.map((feature) => (
            <Row key={feature.title} left={<Ic icon={feature.icon} hue={theme.hue[feature.hue]} />} title={feature.title} sub={feature.text}
              right={<Icon name="check" size={20} color={theme.pos} width={2.4} />} />
          ))}
        </Panel>

        {user.premium ? (
          <Btn kind="soft" title="Obunani bekor qilish" onPress={() => void Linking.openURL('https://apps.apple.com/account/subscriptions')} />
        ) : (
          <View style={{ gap: 16 }}>
            <View>
              <SecH title="Tarifni tanlang" />
              <View style={{ gap: 10 }}>
                {PLANS.map((item) => {
                  const on = item.sku === sku;
                  const live = store.prices[item.sku];
                  return (
                    <Pressable key={item.sku} testID={`plan-${item.sku}`} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setSku(item.sku)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, borderWidth: 2, borderColor: on ? theme.accent : theme.line, backgroundColor: on ? mix(theme.accent, 0.09, theme.card) : theme.card }}>
                      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 2, borderColor: theme.fg3, backgroundColor: on ? theme.accent : 'transparent' }}>
                        {on && <Icon name="check" size={15} color={theme.accentFg} width={3} />}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontFamily: F.d6, fontSize: 17, color: theme.fg }}>{item.title}</Text>
                          {item.tag && <Tag>{item.tag}</Tag>}
                        </View>
                        <T v="hint">{item.sub}</T>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontFamily: F.d7, fontSize: 18, color: theme.fg }}>{live ?? item.price}</Text>
                        <Text style={{ fontFamily: F.b4, fontSize: 12, color: theme.fg2 }}>{live ? item.store : item.per}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <Btns>
              <Btn title={`${plan.title} tarifga o‘tish · ${store.prices[sku] ?? `${plan.price} so‘m`}`} busy={store.busy} disabled={!store.available} onPress={() => void store.buy(sku)} testID="buy" />
              {store.error ? <T v="hint" center color={theme.neg}>{store.error}</T> : null}
              {!store.available && <T v="hint" center>Xarid App Store’dan o‘rnatilgan ilovada ishlaydi.</T>}
            </Btns>
          </View>
        )}

        <T v="hint" center>Obuna o‘zi yangilanadi. Istalgan payt bekor qilish mumkin.</T>
        <T v="s" center color={theme.fg3}>
          To‘lov Apple ID hisobingizdan olinadi. Joriy davr tugashidan kamida 24 soat oldin bekor qilinmasa, obuna o‘sha narxda yangilanadi. Uni App Store sozlamalaridan boshqarasiz.
        </T>
        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 18 }}>
          {!user.premium && <LinkBtn title="Xaridlarni tiklash" onPress={() => void restore()} />}
          <LinkBtn title="Foydalanish shartlari" onPress={() => void Linking.openURL(EULA)} />
          <LinkBtn title="Maxfiylik siyosati" onPress={() => router.push('/privacy')} />
        </View>
      </Stack>
    </Screen>
  );
}
