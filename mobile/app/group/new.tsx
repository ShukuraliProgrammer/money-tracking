import { Contact, ContactField, requestPermissionsAsync } from 'expo-contacts';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { api, ApiError, GroupDetail } from '@/api';
import { GROUP_ICONS, Icon } from '@/icons';
import { useApp, useTheme } from '@/state';
import { tint } from '@/theme';
import { Avatar, Btn, Card, Field, Header, IconBtn, Screen, T } from '@/ui';

const ICON_LABELS: Record<string, string> = { ppl: 'Do‘stlar', uy: 'Uy', safar: 'Safar', ovq: 'Ovqat', ish: 'Ish' };
const MAX_SHOWN = 30;

export default function NewGroup() {
  const theme = useTheme();
  const router = useRouter();
  const { user, bump, ask } = useApp();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('ppl');
  const [people, setPeople] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [contacts, setContacts] = useState<string[] | null>(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<'contacts' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const has = (person: string) => people.some((item) => item.toLowerCase() === person.toLowerCase());
  const toggle = (person: string) => setPeople(has(person) ? people.filter((item) => item.toLowerCase() !== person.toLowerCase()) : [...people, person]);
  const addCustom = () => {
    const person = custom.trim().replace(/\s+/g, ' ');
    if (!person) return;
    if (!has(person)) setPeople([...people, person]);
    setCustom('');
  };

  /** Kontaktlar faqat telefonda o‘qiladi; serverga tanlangan odamning ismigina yuboriladi. */
  const loadContacts = async () => {
    setBusy('contacts');
    setError(null);
    try {
      const permission = await requestPermissionsAsync();
      if (!permission.granted) return setError('Kontaktlarga ruxsat berilmagan. Ismni qo‘lda yozishingiz mumkin.');
      const rows = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.GIVEN_NAME, ContactField.FAMILY_NAME]);
      const names = rows
        .map((row) => (row.fullName || [row.givenName, row.familyName].filter(Boolean).join(' ')).trim())
        .filter((value) => value.length > 0);
      setContacts([...new Set(names)].sort((a, b) => a.localeCompare(b)));
    } catch {
      setError('Kontaktlarni o‘qib bo‘lmadi. Ismni qo‘lda yozishingiz mumkin.');
    } finally {
      setBusy(null);
    }
  };
  const found = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (contacts ?? []).filter((item) => !query || item.toLowerCase().includes(query));
  }, [contacts, search]);

  const save = async () => {
    setBusy('save');
    setError(null);
    try {
      const group = await api.post<GroupDetail>('/groups', { name: name.trim(), icon, members: people.map((person) => ({ name: person.slice(0, 64) })) });
      bump();
      router.replace(`/group/${group.id}`);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402) {
        if (await ask({ title: 'Premium kerak', message: caught.message, ok: 'Tariflarni ko‘rish', cancel: 'Keyinroq' })) router.replace('/premium');
      } else setError(caught instanceof ApiError ? caught.message : 'Guruh ochilmadi. Qayta urinib ko‘ring.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <Header back={false} title="Yangi guruh" right={<IconBtn name="close" label="Yopish" onPress={() => router.back()} />} />
      <Field label="GURUH NOMI" value={name} onChangeText={setName} placeholder="Masalan: Kvartira" maxLength={64} testID="group-name" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {Object.entries(GROUP_ICONS).map(([key, iconName]) => {
          const on = key === icon;
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={ICON_LABELS[key]} accessibilityState={{ selected: on }} onPress={() => setIcon(key)}
              style={{ flex: 1, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? tint(theme.accent, 0.16) : theme.card, borderWidth: 1.5, borderColor: on ? theme.accent : 'transparent' }}>
              <Icon name={iconName} size={24} color={on ? theme.accent : theme.fg2} />
            </Pressable>
          );
        })}
      </View>

      <T v="h3" style={{ marginTop: 4 }}>A’zolar</T>
      <Card pad={14} style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={user?.name || 'Men'} me size={36} />
          <T v="med" style={{ flex: 1 }}>{user?.name || 'Siz'} (siz)</T>
        </View>
        {people.map((person, index) => (
          <View key={person} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={person} index={index} size={36} />
            <T v="med" style={{ flex: 1 }} lines={1}>{person}</T>
            <IconBtn name="close" label={`${person}ni olib tashlash`} onPress={() => toggle(person)} size={32} bg={theme.card2} />
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Field value={custom} onChangeText={setCustom} placeholder="Ism yozing" maxLength={64} onSubmitEditing={addCustom} returnKeyType="done" testID="person-name" />
          </View>
          <Btn small kind="soft" icon="plus" title="Qo‘shish" disabled={!custom.trim()} onPress={addCustom} style={{ minHeight: 48 }} testID="person-add" />
        </View>
      </Card>

      {Platform.OS !== 'web' && contacts === null && (
        <Btn kind="ghost" icon="book" title="Kontaktlardan tanlash" busy={busy === 'contacts'} onPress={loadContacts} />
      )}
      {contacts !== null && (
        <Card pad={14} style={{ gap: 8 }}>
          <Field value={search} onChangeText={setSearch} placeholder="Kontaktlardan qidirish" autoCorrect={false} />
          {found.length === 0 && <T color={theme.fg2}>Kontakt topilmadi.</T>}
          {found.slice(0, MAX_SHOWN).map((item, index) => {
            const on = has(item);
            return (
              <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                <Avatar name={item} index={index} size={34} />
                <T style={{ flex: 1 }} lines={1}>{item}</T>
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? theme.accent : theme.line, backgroundColor: on ? theme.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {on && <Icon name="check" size={14} color={theme.accentFg} width={3} />}
                </View>
              </Pressable>
            );
          })}
          {found.length > MAX_SHOWN && <T v="small" color={theme.fg3}>Yana {found.length - MAX_SHOWN} ta kontakt bor. Qidiruvdan foydalaning.</T>}
        </Card>
      )}
      <T v="small" color={theme.fg3}>Kontaktlaringiz serverga yuklanmaydi. Guruhga faqat siz tanlagan odamning ismi yoziladi; u keyin taklif kodi bilan qo‘shilib, o‘z o‘rnini egallaydi.</T>
      {error && <T color={theme.neg}>{error}</T>}
      <Btn title="Guruhni ochish" icon="check" busy={busy === 'save'} disabled={!name.trim() || people.length === 0} onPress={save} testID="group-save" />
    </Screen>
  );
}
