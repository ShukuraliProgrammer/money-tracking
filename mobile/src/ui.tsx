import { useRouter } from 'expo-router';
import React from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleProp, Text,
  TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, Category, Tx } from './api';
import { dateLabel, initials, num, unit } from './format';
import { hasIcon, Icon, IconName } from './icons';
import { useApp, useTheme } from './state';
import { categoryHue, F, isStandardCategory, R, tint } from './theme';

const VARIANTS = {
  h1: { fontFamily: F.d7, fontSize: 28, lineHeight: 34 },
  h2: { fontFamily: F.d6, fontSize: 21, lineHeight: 27 },
  h3: { fontFamily: F.d6, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: F.b4, fontSize: 15, lineHeight: 21 },
  med: { fontFamily: F.b5, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: F.b4, fontSize: 13, lineHeight: 18 },
  cap: { fontFamily: F.b6, fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
} satisfies Record<string, TextStyle>;

type TProps = { v?: keyof typeof VARIANTS; color?: string; style?: StyleProp<TextStyle>; lines?: number; children: React.ReactNode; center?: boolean };
export function T({ v = 'body', color, style, lines, children, center }: TProps) {
  const theme = useTheme();
  return (
    <Text numberOfLines={lines} style={[VARIANTS[v], { color: color ?? theme.fg }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

type ScreenProps = { children: React.ReactNode; scroll?: boolean; onRefresh?: () => void; refreshing?: boolean; pad?: number; bottom?: number; top?: boolean };
export function Screen({ children, scroll = true, onRefresh, refreshing = false, pad = 18, bottom = 32, top = true }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const style = { paddingHorizontal: pad, paddingTop: (top ? insets.top : 0) + 10, paddingBottom: insets.bottom + bottom, gap: 14 };
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[style, { maxWidth: 560, width: '100%', alignSelf: 'center' }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[style, { flex: 1, maxWidth: 560, width: '100%', alignSelf: 'center' }]}>{children}</View>
      )}
    </View>
  );
}

export function Header({ title, right, back = true }: { title: string; right?: React.ReactNode; back?: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
      {back && (
        <IconBtn name="back" label="Orqaga" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      )}
      <T v="h2" style={{ flex: 1 }} lines={1}>{title}</T>
      {right}
      {!right && back && <View style={{ width: 0 }} />}
      <View style={{ position: 'absolute', width: 0, height: 0, backgroundColor: theme.bg }} />
    </View>
  );
}

type CardProps = { children: React.ReactNode; style?: StyleProp<ViewStyle>; hue?: string; onPress?: () => void; pad?: number; label?: string };
export function Card({ children, style, hue, onPress, pad = 18, label }: CardProps) {
  const theme = useTheme();
  const base: ViewStyle = {
    backgroundColor: hue ? tint(hue, theme.dark ? 0.14 : 0.1) : theme.card,
    borderRadius: R.card, padding: pad, borderWidth: 1, borderColor: hue ? tint(hue, 0.22) : theme.dark ? theme.line : 'transparent',
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.8 }, style]}>
      {children}
    </Pressable>
  );
}

type BtnProps = {
  title: string; onPress: () => void; kind?: 'primary' | 'soft' | 'ghost' | 'danger'; icon?: IconName; busy?: boolean;
  disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; testID?: string;
};
export function Btn({ title, onPress, kind = 'primary', icon, busy, disabled, small, style, testID }: BtnProps) {
  const theme = useTheme();
  const colors = {
    primary: [theme.accent, theme.accentFg],
    soft: [theme.accentSoft, theme.accent],
    ghost: [theme.card2, theme.fg],
    danger: [tint(theme.neg, 0.14), theme.neg],
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [{
        backgroundColor: colors[0], minHeight: small ? 40 : 52, borderRadius: small ? 14 : 18, paddingHorizontal: small ? 14 : 20,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: off ? 0.5 : pressed ? 0.82 : 1,
      }, style]}
    >
      {busy ? <ActivityIndicator color={colors[1]} /> : icon && <Icon name={icon} size={small ? 18 : 20} color={colors[1]} />}
      <Text style={{ fontFamily: F.b6, fontSize: small ? 14 : 16, color: colors[1] }}>{title}</Text>
    </Pressable>
  );
}

export function IconBtn({ name, onPress, label, color, bg, size = 44 }: { name: IconName; onPress: () => void; label: string; color?: string; bg?: string; size?: number }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({
        width: size, height: size, borderRadius: size / 2, backgroundColor: bg ?? theme.card, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: theme.dark ? theme.line : 'transparent', opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={name} size={size * 0.46} color={color ?? theme.fg} width={2} />
    </Pressable>
  );
}

export function Chip({ label, on, onPress, hue, icon }: { label: string; on?: boolean; onPress?: () => void; hue?: string; icon?: IconName }) {
  const theme = useTheme();
  const color = hue ?? theme.accent;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, minHeight: 38, borderRadius: R.chip,
        backgroundColor: on ? tint(color, theme.dark ? 0.22 : 0.14) : theme.card2, borderWidth: 1.5, borderColor: on ? color : 'transparent',
      }}
    >
      {icon && <Icon name={icon} size={16} color={on ? color : theme.fg2} />}
      <Text style={{ fontFamily: F.b5, fontSize: 14, color: on ? color : theme.fg2 }}>{label}</Text>
    </Pressable>
  );
}

export function Seg<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: theme.seg, borderRadius: 16, padding: 4 }}>
      {options.map((option) => {
        const on = option.key === value;
        return (
          <Pressable
            key={option.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(option.key)}
            style={{ flex: 1, minHeight: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? theme.segOn : 'transparent' }}
          >
            <Text numberOfLines={1} style={{ fontFamily: on ? F.b6 : F.b5, fontSize: 14, color: on ? theme.fg : theme.fg2 }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, style, ...rest }: TextInputProps & { label?: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label && <T v="cap" color={theme.fg2}>{label}</T>}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.fg3}
        selectionColor={theme.accent}
        {...rest}
        style={[{
          backgroundColor: theme.input, borderRadius: R.input, borderWidth: 1, borderColor: theme.line, color: theme.fg,
          paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, fontFamily: F.b4, fontSize: 16,
        }, style]}
      />
    </View>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Yopish" onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
        <View style={{
          backgroundColor: theme.sheet, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingBottom: insets.bottom + 18, maxHeight: '90%',
          width: '100%', maxWidth: 560, alignSelf: 'center', borderWidth: 1, borderBottomWidth: 0, borderColor: theme.line,
        }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.line, marginTop: 10 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6, gap: 10 }}>
            <T v="h2" style={{ flex: 1 }} lines={1}>{title ?? ''}</T>
            <IconBtn name="close" label="Yopish" onPress={onClose} bg={theme.card2} size={36} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 14 }} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Tile({ icon, hue, size = 44, emoji }: { icon?: IconName; hue: string; size?: number; emoji?: string }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: tint(hue, theme.dark ? 0.2 : 0.13), alignItems: 'center', justifyContent: 'center' }}>
      {icon ? <Icon name={icon} size={size * 0.5} color={hue} /> : <Text style={{ fontSize: size * 0.42 }}>{emoji}</Text>}
    </View>
  );
}

export function CatTile({ category, type, size }: { category: Category | null; type?: Tx['type']; size?: number }) {
  const theme = useTheme();
  if (!category) return <Tile icon={type === 'income' ? 'inc' : 'outc'} hue={type === 'income' ? theme.pos : theme.hue.bosh} size={size} />;
  const key = categoryHue(category.name);
  return isStandardCategory(category.name) && hasIcon(key)
    ? <Tile icon={key} hue={theme.hue[key]} size={size} />
    : <Tile emoji={category.emoji || '📦'} hue={theme.hue[key]} size={size} />;
}

export function Avatar({ name, index = 0, size = 40, me }: { name: string; index?: number; size?: number; me?: boolean }) {
  const theme = useTheme();
  const hue = me ? theme.accent : theme.people[index % theme.people.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint(hue, theme.dark ? 0.24 : 0.16), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.d6, fontSize: size * 0.38, color: hue }}>{initials(name)}</Text>
    </View>
  );
}

/** Summa: «Summalarni yashirish» yoqilgan bo‘lsa nuqtalar bilan almashtiriladi. */
export function Amount({ value, currency = 'UZS', sign, size = 16, color, bold = true }: { value: number; currency?: string; sign?: '+' | '−' | ''; size?: number; color?: string; bold?: boolean }) {
  const { hide, theme } = useApp();
  return (
    <Text numberOfLines={1} style={{ fontFamily: bold ? F.d6 : F.d5, fontSize: size, color: color ?? theme.fg }}>
      {hide ? '•••••' : `${sign ?? ''}${num(Math.abs(value))}`}
      <Text style={{ fontFamily: F.b5, fontSize: Math.max(12, size * 0.55), color: color ?? theme.fg2 }}> {unit(currency)}</Text>
    </Text>
  );
}

export function TxRow({ tx, onPress }: { tx: Tx; onPress?: () => void }) {
  const theme = useTheme();
  const income = tx.type === 'income';
  const title = tx.merchant || tx.note || tx.category?.name || (income ? 'Kirim' : 'Chiqim');
  const sub = [tx.category?.name, tx.card ? `•• ${tx.card.last4}` : null, dateLabel(tx.occurred_at)].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
      <CatTile category={tx.category} type={tx.type} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="med" lines={1}>{title}</T>
        <T v="small" color={theme.fg2} lines={1}>{sub}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Amount value={tx.amount} currency={tx.currency} sign={income ? '+' : '−'} color={income ? theme.pos : theme.fg} />
        {tx.split_group && <T v="small" color={theme.accent} lines={1}>{tx.split_group}</T>}
      </View>
    </Pressable>
  );
}

type RowProps = { icon: IconName; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; danger?: boolean; hue?: string };
export function Row({ icon, title, sub, right, onPress, danger, hue }: RowProps) {
  const theme = useTheme();
  const color = danger ? theme.neg : hue ?? theme.accent;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6, opacity: pressed ? 0.7 : 1 })}>
      <Tile icon={icon} hue={color} size={38} />
      <View style={{ flex: 1 }}>
        <T v="med" color={danger ? theme.neg : theme.fg}>{title}</T>
        {sub && <T v="small" color={theme.fg2}>{sub}</T>}
      </View>
      {right ?? (onPress && !danger && <Icon name="chev" size={18} color={theme.fg3} width={2} />)}
    </Pressable>
  );
}

export const Divider = () => {
  const theme = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.line, opacity: 0.7 }} />;
};

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (value: boolean) => void; label: string }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} hitSlop={8}
      style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: value ? theme.accent : theme.seg, padding: 3, alignItems: value ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: value ? theme.accentFg : theme.fg3 }} />
    </Pressable>
  );
}

/** Yuklanish, xato va bo‘sh holatlar. */
export function Status({ loading, error, onRetry, empty, icon = 'list' }: { loading?: boolean; error?: ApiError | null; onRetry?: () => void; empty?: string; icon?: IconName }) {
  const theme = useTheme();
  if (error) {
    return (
      <Card style={{ alignItems: 'center', gap: 12 }}>
        <T center color={theme.fg2}>{error.message}</T>
        {onRetry && <Btn small kind="soft" icon="refresh" title="Qayta urinish" onPress={onRetry} />}
      </Card>
    );
  }
  if (loading) return <View style={{ padding: 30, alignItems: 'center' }}><ActivityIndicator color={theme.accent} /></View>;
  if (empty) {
    return (
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
        <Tile icon={icon} hue={theme.fg3} size={52} />
        <T center color={theme.fg2} style={{ maxWidth: 280 }}>{empty}</T>
      </View>
    );
  }
  return null;
}

/** Tasdiqlash oynasi va qisqa xabar: ilovaning hamma joyidan `ask()` va `toast()` orqali chaqiriladi. */
export function Overlays() {
  const { dialog, toastText, theme } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <>
      <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => dialog?.resolve(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          <View accessibilityRole="alert" style={{ backgroundColor: theme.sheet, borderRadius: 26, padding: 22, gap: 10, width: '100%', maxWidth: 380, borderWidth: 1, borderColor: theme.line }}>
            <T v="h3">{dialog?.title ?? ''}</T>
            {dialog?.message && <T color={theme.fg2}>{dialog.message}</T>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              {dialog?.cancel !== null && <Btn small kind="ghost" title={dialog?.cancel ?? 'Bekor qilish'} onPress={() => dialog?.resolve(false)} style={{ flex: 1 }} />}
              <Btn small kind={dialog?.danger ? 'danger' : 'primary'} title={dialog?.ok ?? 'Ha'} onPress={() => dialog?.resolve(true)} style={{ flex: 1 }} testID="dialog-ok" />
            </View>
          </View>
        </View>
      </Modal>
      {toastText && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 96, alignItems: 'center', paddingHorizontal: 24 }}>
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: theme.fg, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 420 }}>
            <Text style={{ fontFamily: F.b5, fontSize: 14, color: theme.bg, textAlign: 'center' }}>{toastText}</Text>
          </View>
        </View>
      )}
    </>
  );
}
