import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView,
  StyleProp, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { ApiError, Card as CardT, Category, Tx } from './api';
import { num } from './format';
import { hasIcon, Icon, IconName } from './icons';
import { useApp, useTheme } from './state';
import { categoryHue, F, isStandardCategory, mix, R, Theme, tint } from './theme';

/* ---------- matn ---------- */
const VARIANTS = {
  h1: { fontFamily: F.d7, fontSize: 28, lineHeight: 32, letterSpacing: -0.3 },
  wm: { fontFamily: F.d6, fontSize: 21, lineHeight: 26 },
  h2: { fontFamily: F.d6, fontSize: 17, lineHeight: 22 },
  dh: { fontFamily: F.d6, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: F.b4, fontSize: 15, lineHeight: 22 },
  med: { fontFamily: F.b5, fontSize: 15, lineHeight: 21 },
  sub: { fontFamily: F.b4, fontSize: 14.5, lineHeight: 20 },
  hint: { fontFamily: F.b4, fontSize: 13, lineHeight: 18 },
  s: { fontFamily: F.b4, fontSize: 12.5, lineHeight: 17 },
  lbl: { fontFamily: F.d6, fontSize: 14.5, lineHeight: 20 },
} satisfies Record<string, TextStyle>;
type TProps = { v?: keyof typeof VARIANTS; color?: string; style?: StyleProp<TextStyle>; lines?: number; children: React.ReactNode; center?: boolean };
export function T({ v = 'body', color, style, lines, children, center }: TProps) {
  const theme = useTheme();
  const fallback = v === 'hint' || v === 's' || v === 'sub' ? theme.fg2 : theme.fg;
  return <Text numberOfLines={lines} style={[VARIANTS[v], { color: color ?? fallback }, center && { textAlign: 'center' }, style]}>{children}</Text>;
}
/** Sarlavha ostidagi matn ichidagi ajratilgan son. */
export const B = ({ children }: { children: React.ReactNode }) => {
  const theme = useTheme();
  return <Text style={{ fontFamily: F.d6, color: theme.fg }}>{children}</Text>;
};

/** Summalarni yozish: «Summalarni yashirish» yoqilgan bo‘lsa nuqtalar chiqadi. */
export function useM() {
  const { hide } = useApp();
  return (value: number, sign?: boolean | '+' | '−') => {
    if (hide) return '•••';
    const prefix = sign === true ? (value > 0 ? '+' : value < 0 ? '−' : '') : sign || '';
    return prefix + num(Math.abs(value));
  };
}

/* ---------- harakat ---------- */
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((value) => { reduceMotion = value; }).catch(() => null);
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

/** Bloklar ekranga navbat bilan pastdan ko‘tarilib kiradi. */
function Rise({ index, children }: { index: number; children: React.ReactNode }) {
  const value = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(value, { toValue: 1, duration: 550, delay: 40 + Math.min(index, 7) * 70, easing: EASE, useNativeDriver: true }).start();
  }, [value, index]);
  return (
    <Animated.View style={{ opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
export function Stack({ children, gap = 22 }: { children: React.ReactNode; gap?: number }) {
  return (
    <View style={{ gap }}>
      {React.Children.toArray(children).filter(Boolean).map((child, index) => <Rise key={(child as React.ReactElement).key ?? index} index={index}>{child}</Rise>)}
    </View>
  );
}
/** Brauzerda maydon atrofidagi standart chiziq chiqmasin: fokus rangini maydonning o‘zi ko‘rsatadi. */
export const noRing = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;
const pressed = (state: { pressed: boolean }) => ({ transform: [{ scale: state.pressed ? 0.97 : 1 }] });

/* ---------- ekran ---------- */
function Glow() {
  const theme = useTheme();
  const [color, alpha] = [theme.glow.replace(/,[^,]+\)$/, ',1)'), Number(theme.glow.match(/,([\d.]+)\)$/)?.[1] ?? 0.3)];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 440 }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="glow" cx="50" cy="0" rx="120" ry="100" fx="50" fy="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={alpha} />
            <Stop offset="0.72" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#glow)" />
      </Svg>
    </View>
  );
}

type ScreenProps = { children: React.ReactNode; deep?: boolean; scroll?: boolean; onRefresh?: () => void; refreshing?: boolean; tabs?: boolean; header?: React.ReactNode };
/** Bitta telefon kengligidagi ustun; yuqorida zumrad nur (ichki sahifalarda nur yo‘q). */
export function Screen({ children, deep, scroll = true, onRefresh, refreshing = false, tabs, header }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const inner: ViewStyle = { paddingHorizontal: 16, paddingBottom: insets.bottom + (tabs ? 132 : 36), maxWidth: 440, width: '100%', alignSelf: 'center' };
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!deep && <Glow />}
      <View style={{ height: insets.top }} />
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} /> : undefined}
        >
          {header}
          {children}
        </ScrollView>
      ) : <View style={[inner, { flex: 1 }]}>{header}{children}</View>}
    </View>
  );
}

export function Glass({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <BlurView intensity={36} tint={theme.dark ? 'dark' : 'light'} style={[{ backgroundColor: theme.glass, borderWidth: 1, borderColor: theme.glassLine, overflow: 'hidden' }, style]}>
      {children}
    </BlurView>
  );
}

export function GBtn({ icon, onPress, label, acc, badge }: { icon: IconName; onPress: () => void; label: string; acc?: boolean; badge?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={pressed}>
      <Glass style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={22} color={acc ? theme.accent : theme.fg} width={icon === 'back' ? 2.2 : 1.8} />
        {badge && <View style={{ position: 'absolute', top: 10, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: theme.accent }} />}
      </Glass>
    </Pressable>
  );
}

/** Asosiy bo‘lim sarlavhasi: katta nom, o‘ngda tugmalar, ostida bir qatorli xulosa. */
export function HeadMain({ title, sub, right, brand }: { title: string; sub?: React.ReactNode; right?: React.ReactNode; brand?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 4, paddingTop: 22, marginBottom: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 }}>
        {brand && (
          <LinearGradient colors={[theme.logoA, theme.logoB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="logo" size={20} color="#FFFFFF" width={2.2} />
          </LinearGradient>
        )}
        <T v={brand ? 'wm' : 'h1'} lines={1} style={{ flex: 1 }}>{title}</T>
        {right}
      </View>
      {sub ? <T v="sub" style={{ marginHorizontal: 2 }}>{sub}</T> : null}
    </View>
  );
}
/** Ichki sahifa sarlavhasi: orqaga tugmasi, o‘rtada nom. */
export function HeadDetail({ title, right, onBack }: { title: string; right?: React.ReactNode; onBack?: () => void }) {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, paddingBottom: 16, marginBottom: 4 }}>
      <GBtn icon="back" label="Orqaga" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      <T v="dh" center lines={1} style={{ flex: 1 }}>{title}</T>
      {right ?? <View style={{ width: 46 }} />}
    </View>
  );
}
export function SecH({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginHorizontal: 4, marginBottom: 10 }}>
      <T v="h2">{title}</T>
      {typeof right === 'string' ? <T v="hint">{right}</T> : right}
    </View>
  );
}
export function LinkBtn({ title, onPress }: { title: string; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress}><Text style={{ fontFamily: F.b6, fontSize: 13.5, color: theme.accent }}>{title}</Text></Pressable>;
}

/* ---------- kartalar ---------- */
const shadowOf = (theme: Theme): ViewStyle => ({ boxShadow: theme.cardShadow } as ViewStyle);

export function SPill({ icon, hue, value, label, onPress }: { icon: IconName; hue: string; value: string; label: string; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress}
      style={(state) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 8, paddingLeft: 14, paddingRight: 16, borderRadius: 999, backgroundColor: theme.card }, shadowOf(theme), pressed(state)]}>
      <Icon name={icon} size={24} color={mix(hue, 0.86, theme.fg)} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: F.d7, fontSize: 17, lineHeight: 21, color: theme.fg }}>{value}</Text>
        <Text numberOfLines={1} style={{ fontFamily: F.b4, fontSize: 12, lineHeight: 15, color: theme.fg2 }}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Panel({ children, list, style }: { children: React.ReactNode; list?: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme.card, borderRadius: R.card, paddingHorizontal: 18, paddingVertical: list ? 6 : 16 }, shadowOf(theme), style]}>{children}</View>;
}
/** O‘z rangida bo‘yalgan karta: harakat talab qiladigan bloklar uchun. */
export function TCard({ children, hue }: { children: React.ReactNode; hue?: string }) {
  const theme = useTheme();
  const color = hue ?? theme.accent;
  return (
    <View style={[{ backgroundColor: mix(color, theme.tintPct, theme.card), borderRadius: R.card, padding: 16, gap: 14, borderWidth: 1, borderColor: tint(color, theme.ringMix) }, shadowOf(theme)]}>
      {children}
    </View>
  );
}
export function Tile({ icon, hue, lg }: { icon: IconName; hue?: string; lg?: boolean }) {
  const theme = useTheme();
  const color = hue ?? theme.accent;
  const size = lg ? 54 : 44;
  return (
    <View style={{ width: size, height: size, borderRadius: lg ? 17 : 14, alignItems: 'center', justifyContent: 'center', backgroundColor: mix(color, 0.22, theme.card) }}>
      <Icon name={icon} size={lg ? 28 : 24} color={mix(color, 0.84, theme.fg)} />
    </View>
  );
}
type TcHeadProps = { icon: IconName; hue?: string; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void };
export function TcHead({ icon, hue, title, sub, right, onPress }: TcHeadProps) {
  const theme = useTheme();
  return (
    <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={(state) => [{ flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed(state)]}>
      <Tile icon={icon} hue={hue} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: F.d6, fontSize: 16.5, lineHeight: 21.5, color: theme.fg }}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontFamily: F.b4, fontSize: 13, lineHeight: 18, color: theme.fg2 }}>{sub}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}
export function TcNum({ value, color, small }: { value: string; color?: string; small?: string }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Text style={{ fontFamily: F.d7, fontSize: 20, lineHeight: 23, color: color ?? theme.fg }}>{value}</Text>
      {small ? <Text style={{ fontFamily: F.b4, fontSize: 12, lineHeight: 16, color: theme.fg2, marginTop: 2 }}>{small}</Text> : null}
    </View>
  );
}
export function Big({ value, color, size = 38 }: { value: string; color?: string; size?: number }) {
  const theme = useTheme();
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.d7, fontSize: size, lineHeight: size * 1.08, letterSpacing: -0.4, color: color ?? theme.fg }}>
      {value} <Text style={{ fontFamily: F.d6, fontSize: 17, letterSpacing: 0, color: theme.fg2 }}>so‘m</Text>
    </Text>
  );
}
export function Track({ pct, hue, onCard }: { pct: number; hue?: string; onCard?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: onCard ? tint(theme.fg, 0.12) : theme.line }}>
      <View style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height: '100%', borderRadius: 3, backgroundColor: hue ?? theme.accent }} />
    </View>
  );
}
export function TcFoot({ left, right }: { left: string; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
      <T v="hint" lines={1} style={{ flexShrink: 1 }}>{left}</T>
      {right ? <T v="hint" lines={1}>{right}</T> : null}
    </View>
  );
}

/* ---------- tugmalar ---------- */
type BtnProps = {
  title: string; onPress: () => void; kind?: 'primary' | 'soft' | 'hue' | 'huesoft'; hue?: string; size?: 'lg' | 'md' | 'sm'; icon?: IconName;
  busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; testID?: string;
};
export function Btn({ title, onPress, kind = 'primary', hue, size = 'lg', icon, busy, disabled, style, testID }: BtnProps) {
  const theme = useTheme();
  const h = hue ?? theme.accent;
  const [bg, fg] = {
    primary: [theme.accent, theme.accentFg],
    soft: [theme.accentSoft, theme.accent],
    hue: [mix(h, theme.btnMix, '#000000'), theme.onHue],
    huesoft: [mix(h, 0.2, theme.card), mix(h, 0.82, theme.fg)],
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={(state) => [{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, backgroundColor: bg,
        minHeight: size === 'lg' ? 52 : size === 'md' ? 46 : 38, paddingHorizontal: size === 'sm' ? 15 : 20, opacity: off ? 0.5 : 1,
      }, pressed(state), style]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text numberOfLines={1} style={{ fontFamily: F.d6, fontSize: size === 'lg' ? 16 : size === 'md' ? 15 : 14, color: fg }}>{title}</Text>
    </Pressable>
  );
}
export const Btns = ({ children }: { children: React.ReactNode }) => <View style={{ gap: 10 }}>{children}</View>;

/* ---------- qatorlar ---------- */
export function Ic({ icon, letter, hue, size = 42, none }: { icon?: IconName; letter?: string; hue?: string; size?: number; none?: boolean }) {
  const theme = useTheme();
  const bg = none ? theme.seg : hue ? mix(hue, theme.icTint, theme.card) : theme.accentSoft;
  const fg = none ? theme.fg2 : hue ? mix(hue, 0.82, theme.fg) : theme.accent;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      {icon ? <Icon name={icon} size={size * 0.52} color={fg} /> : <Text style={{ fontFamily: F.d6, fontSize: size * 0.38, color: fg }}>{letter ?? '?'}</Text>}
    </View>
  );
}
export function CatIc({ category, size }: { category: Category | null | undefined; size?: number }) {
  const theme = useTheme();
  if (!category) return <Ic none letter="?" size={size} />;
  const key = categoryHue(category.name);
  return isStandardCategory(category.name) && hasIcon(key)
    ? <Ic icon={key} hue={theme.hue[key]} size={size} />
    : <Ic letter={category.emoji || category.name.charAt(0)} hue={theme.hue[key]} size={size} />;
}
export function Tag({ children, warn, quiet }: { children: string; warn?: boolean; quiet?: boolean }) {
  const theme = useTheme();
  const bg = quiet ? theme.seg : warn ? mix(theme.warn, 0.16, theme.card) : theme.accentSoft;
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, backgroundColor: bg }}>
      <Text style={{ fontFamily: F.b6, fontSize: 11, lineHeight: 16, color: quiet ? theme.fg2 : warn ? theme.warn : theme.accent }}>{children}</Text>
    </View>
  );
}
type RowProps = { left: React.ReactNode; title: string; sub?: React.ReactNode; right?: React.ReactNode; onPress?: () => void; chev?: boolean; testID?: string; role?: 'switch'; checked?: boolean };
export function Row({ left, title, sub, right, onPress, chev, testID, role, checked }: RowProps) {
  const theme = useTheme();
  return (
    <Pressable testID={testID} disabled={!onPress} accessibilityRole={onPress ? role ?? 'button' : undefined} accessibilityState={role ? { checked } : undefined} onPress={onPress}
      style={({ pressed: down }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: down ? 0.7 : 1 })}>
      {left}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: F.b5, fontSize: 15, lineHeight: 21, color: theme.fg }}>{title}</Text>
        {typeof sub === 'string' ? <T v="s" lines={1}>{sub}</T> : sub}
      </View>
      {right}
      {chev && <Icon name="chev" size={20} color={theme.fg3} width={1.8} />}
    </Pressable>
  );
}
export const mask = (card: Pick<CardT, 'network' | 'last4'>) => `${card.network === 'Unknown' ? 'Karta' : card.network} ****${card.last4}`;

export function TxRow({ tx, onPress }: { tx: Tx; onPress?: () => void }) {
  const theme = useTheme();
  const m = useM();
  const income = tx.type === 'income';
  return (
    <Row
      onPress={onPress}
      left={<CatIc category={tx.category} />}
      title={tx.merchant || tx.category?.name || (income ? 'Kirim' : 'Chiqim')}
      sub={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {tx.note ? <T v="s" lines={1} style={{ flexShrink: 1 }}>{tx.note}</T> : <Tag warn>Izoh kutilmoqda</Tag>}
          {tx.split_group ? <Tag>{tx.split_group}</Tag> : null}
        </View>
      }
      right={
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: F.d6, fontSize: 16, lineHeight: 21, color: income ? theme.pos : theme.fg }}>{m(tx.amount, income ? '+' : '−')}</Text>
          {tx.card ? <Text style={{ fontFamily: F.b4, fontSize: 12, lineHeight: 16, color: theme.fg2 }}>{mask(tx.card)}</Text> : null}
        </View>
      }
    />
  );
}

/* ---------- boshqaruv ---------- */
export const Search = React.forwardRef<React.ComponentRef<typeof TextInput>, TextInputProps>(function Search(props, ref) {
  const theme = useTheme();
  const { style, ...rest } = props;
  return (
    <View style={{ justifyContent: 'center' }}>
      <TextInput ref={ref}
        accessibilityLabel="Qidirish" placeholderTextColor={theme.fg3} selectionColor={theme.accent} returnKeyType="search" autoCorrect={false} {...rest}
        style={[{ height: 50, borderRadius: 999, backgroundColor: theme.card, paddingLeft: 46, paddingRight: 18, color: theme.fg, fontFamily: F.b4, fontSize: 15 }, shadowOf(theme), noRing, style]}
      />
      <View pointerEvents="none" style={{ position: 'absolute', left: 16 }}><Icon name="search" size={22} color={theme.fg2} width={1.8} /></View>
    </View>
  );
});
export function Lbl({ children }: { children: string }) {
  return <T v="lbl" style={{ marginBottom: 8 }}>{children}</T>;
}
export function Field({ label, style, ...rest }: TextInputProps & { label?: string }) {
  const theme = useTheme();
  return (
    <View>
      {label ? <Lbl>{label}</Lbl> : null}
      <TextInput
        accessibilityLabel={label} placeholderTextColor={theme.fg3} selectionColor={theme.accent} {...rest}
        style={[{ backgroundColor: theme.input, borderRadius: R.input, paddingHorizontal: 14, paddingVertical: 13, minHeight: 50, color: theme.fg, fontFamily: F.b4, fontSize: 15 }, noRing, style]}
      />
    </View>
  );
}
/** Ochiladigan ro‘yxat: yopiq holatda oddiy maydon kabi ko‘rinadi. */
export function Select<K extends string | number>({ label, value, options, onChange }: { label?: string; value: K | null; options: { key: K; label: string }[]; onChange: (key: K) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View>
      {label ? <Lbl>{label}</Lbl> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={{ backgroundColor: theme.input, borderRadius: R.input, paddingHorizontal: 14, minHeight: 50, flexDirection: 'row', alignItems: 'center' }}>
        <T lines={1} style={{ flex: 1 }}>{options.find((option) => option.key === value)?.label ?? 'Tanlanmagan'}</T>
        <Icon name="down" size={18} color={theme.fg2} width={2} />
      </Pressable>
      {open && (
        <View style={{ backgroundColor: theme.input, borderRadius: R.input, marginTop: 6, paddingVertical: 4 }}>
          {options.map((option) => (
            <Pressable key={String(option.key)} accessibilityRole="button" onPress={() => { onChange(option.key); setOpen(false); }}
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 44 }}>
              <T lines={1} style={{ flex: 1 }}>{option.label}</T>
              {option.key === value && <Icon name="check" size={18} color={theme.accent} width={2.4} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
/** Kichik ochiladigan tanlov (diagramma ustidagi «30 kun ▾»). */
export function Dd<K extends string | number>({ label, value, options, onChange }: { label: string; value: K; options: { key: K; label: string }[]; onChange: (key: K) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 6, flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: F.b5, fontSize: 13, color: theme.fg2, flexShrink: 1 }}>{options.find((option) => option.key === value)?.label}</Text>
        <Icon name="down" size={14} color={theme.fg2} width={2} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View>
          {options.map((option) => (
            <Row key={String(option.key)} left={null} title={option.label} onPress={() => { onChange(option.key); setOpen(false); }}
              right={option.key === value ? <Icon name="check" size={20} color={theme.accent} width={2.4} /> : undefined} />
          ))}
        </View>
      </Sheet>
    </>
  );
}
export function Seg<K extends string>({ options, value, onChange, wide }: { options: { key: K; label: string }[]; value: K; onChange: (key: K) => void; wide?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: theme.seg, borderRadius: 999, padding: 4, gap: 2, alignSelf: wide ? 'stretch' : 'flex-start' }}>
      {options.map((option) => {
        const on = option.key === value;
        return (
          <Pressable key={option.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(option.key)}
            style={[{ flex: wide ? 1 : undefined, paddingVertical: 8, paddingHorizontal: 15, borderRadius: 999, alignItems: 'center', backgroundColor: on ? theme.segOn : 'transparent' }, on && ({ boxShadow: `0 1px 3px ${theme.shadow}` } as ViewStyle)]}>
            <Text numberOfLines={1} style={{ fontFamily: F.d5, fontSize: 14, lineHeight: 20, color: on ? theme.fg : theme.fg2 }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
type ChipProps = { label: string; on?: boolean; onPress?: () => void; hue?: string; x?: boolean; a11y?: string; testID?: string };
export function Chip({ label, on, onPress, hue, x, a11y, testID }: ChipProps) {
  const theme = useTheme();
  const active = on || x;
  const [bg, fg, ring] = !active ? [theme.seg, theme.fg, 'transparent']
    : hue ? [mix(hue, 0.2, theme.sheet), mix(hue, 0.8, theme.fg), tint(hue, 0.7)] : [theme.accentSoft, theme.accent, theme.accent];
  return (
    <Pressable testID={testID} disabled={!onPress} accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ selected: !!on }} onPress={onPress}
      style={(state) => [{ flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: bg, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 13, borderWidth: 1.5, borderColor: ring, margin: -1.5 + 1.5 }, pressed(state)]}>
      {hue && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: hue }} />}
      <Text numberOfLines={1} style={{ fontFamily: F.b5, fontSize: 13.5, lineHeight: 19, color: fg }}>{label}</Text>
      {x && <Icon name="close" size={14} color={fg} width={2.4} />}
    </Pressable>
  );
}
export const Chips = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
export function Note({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return <View style={{ backgroundColor: theme.seg, borderRadius: R.input, paddingHorizontal: 14, paddingVertical: 10 }}><T v="hint">{children}</T></View>;
}
export function Sw({ on }: { on: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ width: 46, height: 28, borderRadius: 14, padding: 4, backgroundColor: on ? theme.accent : theme.seg, borderWidth: on ? 0 : 1.5, borderColor: theme.fg3, justifyContent: 'center', alignItems: on ? 'flex-end' : 'flex-start', paddingHorizontal: on ? 4 : 2.5 }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? theme.accentFg : theme.fg3 }} />
    </View>
  );
}
export function Ck({ on }: { on: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? theme.accent : 'transparent', borderWidth: on ? 0 : 2, borderColor: theme.fg3 }}>
      {on && <Icon name="check" size={17} color={theme.accentFg} width={3} />}
    </View>
  );
}

/* ---------- statistika va guruhlar ---------- */
export function STile({ icon, hue, value, label }: { icon: IconName; hue?: string; value: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: theme.card, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 12, gap: 2 }, shadowOf(theme)]}>
      <View style={{ marginBottom: 8 }}><Icon name={icon} size={20} color={mix(hue ?? theme.accent, 0.86, theme.fg)} /></View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.d7, fontSize: 19, lineHeight: 23, color: theme.fg }}>{value}</Text>
      <Text numberOfLines={1} style={{ fontFamily: F.b4, fontSize: 12, lineHeight: 16, color: theme.fg2 }}>{label}</Text>
    </View>
  );
}
export function Av({ name, index = 0, me, size = 40, ring }: { name: string; index?: number; me?: boolean; size?: number; ring?: string }) {
  const theme = useTheme();
  const hue = me ? theme.accent : theme.people[index % theme.people.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: hue, alignItems: 'center', justifyContent: 'center', borderWidth: ring ? 2 : 0, borderColor: ring, boxSizing: 'content-box' } as ViewStyle}>
      <Text style={{ fontFamily: F.d6, fontSize: size >= 58 ? 24 : size <= 30 ? 13 : 16, color: theme.onHue }}>{(name.trim().charAt(0) || '?').toUpperCase()}</Text>
    </View>
  );
}
export function Avs({ people, ring }: { people: { name: string; index: number; me?: boolean }[]; ring: string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {people.slice(0, 6).map((person, position) => (
        <View key={person.index} style={{ marginLeft: position ? -10 : 0 }}><Av name={person.name} index={person.index} me={person.me} size={30} ring={ring} /></View>
      ))}
    </View>
  );
}

/* ---------- pastdan chiqadigan oyna ---------- */
/** Oynaning tashqi qismi: xira fon va pastdan ko‘tariladigan panel. */
export function SheetModal({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const theme = useTheme();
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!open) { rise.setValue(0); return; }
    if (reduceMotion) { rise.setValue(1); return; }
    Animated.timing(rise, { toValue: 1, duration: 420, easing: EASE, useNativeDriver: true }).start();
  }, [open, rise]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Yopish" onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: theme.scrim }} />
        <Animated.View style={{
          backgroundColor: theme.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 30, maxHeight: '92%', width: '100%', maxWidth: 440, alignSelf: 'center',
          transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }],
        }}>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
type BodyProps = { onClose: () => void; title?: string; onOk?: () => void; children: React.ReactNode };
/** Oynaning ichki qismi: tutqich, yopish tugmasi, o‘rtada nom, o‘ngda tasdiqlash. */
export function SheetBody({ onClose, title, onOk, children }: BodyProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const round = (icon: IconName, label: string, onPress: () => void, ok?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} testID={ok ? 'sheet-ok' : 'sheet-close'}
      style={(state) => [{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? theme.accent : theme.seg }, pressed(state)]}>
      <Icon name={icon} size={ok ? 20 : 18} color={ok ? theme.accentFg : theme.fg} width={ok ? 2.4 : 2.2} />
    </Pressable>
  );
  return (
    <>
      <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: theme.line, marginTop: 9 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14 }}>
        {round('close', 'Yopish', onClose)}
        <T v="dh" center lines={1} style={{ flex: 1 }}>{title ?? ''}</T>
        {onOk ? round('check', 'Tasdiqlash', onOk, true) : <View style={{ width: 44 }} />}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 22 }}>
        {children}
      </ScrollView>
    </>
  );
}
export function Sheet({ open, ...body }: BodyProps & { open: boolean }) {
  return <SheetModal open={open} onClose={body.onClose}><SheetBody {...body} /></SheetModal>;
}
/** Oyna ichidagi shakl: bo‘limlar orasida bir xil oraliq. */
export const Form = ({ children }: { children: React.ReactNode }) => <View style={{ gap: 18 }}>{children}</View>;

/** Yuklanish, xato va bo‘sh holatlar. */
export function Status({ loading, error, onRetry, empty }: { loading?: boolean; error?: ApiError | null; onRetry?: () => void; empty?: string }) {
  const theme = useTheme();
  if (error) {
    return (
      <Panel style={{ alignItems: 'center', gap: 12 }}>
        <T v="sub" center>{error.message}</T>
        {onRetry && <Btn size="sm" kind="soft" icon="refresh" title="Qayta urinish" onPress={onRetry} />}
      </Panel>
    );
  }
  if (loading) return <View style={{ padding: 30, alignItems: 'center' }}><ActivityIndicator color={theme.accent} /></View>;
  return empty ? <T v="body" center color={theme.fg2} style={{ paddingVertical: 26 }}>{empty}</T> : null;
}

/** Tasdiqlash oynasi va qisqa xabar: ilovaning hamma joyidan `ask()` va `toast()` orqali chaqiriladi. */
export function Overlays() {
  const { dialog, toastText, theme } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <>
      <Sheet open={!!dialog} onClose={() => dialog?.resolve(false)} title={dialog?.title}>
        <Form>
          {dialog?.message ? <T v="sub">{dialog.message}</T> : null}
          <Btns>
            <Btn kind={dialog?.danger ? 'hue' : 'primary'} hue={theme.neg} title={dialog?.ok ?? 'Ha'} onPress={() => dialog?.resolve(true)} testID="dialog-ok" />
            {dialog?.cancel !== null && <Btn kind="soft" title={dialog?.cancel ?? 'Bekor qilish'} onPress={() => dialog?.resolve(false)} />}
          </Btns>
        </Form>
      </Sheet>
      {toastText && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 104, alignItems: 'center', paddingHorizontal: 16 }}>
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: theme.fg, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 }}>
            <Text style={{ fontFamily: F.b5, fontSize: 13.5, color: theme.bg, textAlign: 'center' }}>{toastText}</Text>
          </View>
        </View>
      )}
    </>
  );
}
