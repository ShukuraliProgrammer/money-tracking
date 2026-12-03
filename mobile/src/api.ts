import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const KEY = 'session-token';
const web = Platform.OS === 'web';
/** Sessiya kaliti telefonda Keychain’da turadi (brauzerda sinov uchun localStorage). */
export const tokenStore = {
  get: async () => (web ? globalThis.localStorage?.getItem(KEY) ?? null : SecureStore.getItemAsync(KEY)),
  set: async (value: string) => (web ? globalThis.localStorage?.setItem(KEY, value) : SecureStore.setItemAsync(KEY, value)),
  clear: async () => (web ? globalThis.localStorage?.removeItem(KEY) : SecureStore.deleteItemAsync(KEY)),
};

let token: string | null = null;
let onUnauthorized = () => {};
export const setToken = (value: string | null) => { token = value; };
export const setUnauthorizedHandler = (handler: () => void) => { onUnauthorized = handler; };

type Query = Record<string, string | number | boolean | null | undefined>;

async function send<T>(method: string, path: string, init: RequestInit, query?: Query): Promise<T> {
  const params = Object.entries(query ?? {})
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
  let response: Response;
  try {
    response = await fetch(`${API_URL}/v1${path}${params ? '?' + params : ''}`, {
      ...init,
      method,
      headers: { ...(init.headers as Record<string, string>), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new ApiError(0, 'network', 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urining.');
  }
  if (response.ok) return (response.headers.get('content-type') ?? '').includes('json') ? response.json() : (response.text() as Promise<T>);
  const body = await response.json().catch(() => null);
  const error = new ApiError(
    response.status,
    body?.error?.code ?? 'error',
    body?.error?.message ?? 'Kutilmagan xato yuz berdi. Birozdan keyin qayta urining.',
  );
  if (response.status === 401 && token) onUnauthorized();
  throw error;
}

export const api = {
  get: <T>(path: string, query?: Query) => send<T>('GET', path, {}, query),
  post: <T>(path: string, body?: unknown) => send<T>('POST', path, json(body)),
  patch: <T>(path: string, body?: unknown) => send<T>('PATCH', path, json(body)),
  del: <T>(path: string) => send<T>('DELETE', path, {}),
  /** Rasm yoki ovoz faylini yuboradi. */
  async upload<T>(path: string, file: { uri: string; name: string; type: string }): Promise<T> {
    const form = new FormData();
    if (web) form.append('file', await (await fetch(file.uri)).blob(), file.name);
    else form.append('file', file as unknown as Blob);
    return send<T>('POST', path, { body: form });
  },
};
const json = (body: unknown): RequestInit =>
  body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } };

export type Plan = {
  plan: 'free' | 'month' | 'year'; premium: boolean; until: string | null;
  limits: { ai_monthly: number; groups: number; cards: number };
  usage: { ai: number; groups: number; cards: number };
  products: { id: string; period: 'month' | 'year' }[];
};
export type User = Plan & {
  id: number; name: string; username: string | null; telegram: boolean; apple: boolean;
  language: string; timezone: string; currency: string; notifications: boolean;
};
export type Card = { id: number; name: string; last4: string; network: string; bank: string | null; currency: string; active: boolean };
export type Category = { id: number; name: string; emoji: string };
export type TxType = 'income' | 'expense';
export type Tx = {
  id: number; type: TxType; amount: number; currency: string; merchant: string | null; note: string | null;
  category: Category | null; card: Card | null; occurred_at: string; source: string;
  split_group: string | null;
};
export type Draft = {
  type: TxType; amount: number | null; currency: string; merchant: string | null; card_id: number | null;
  card_last4: string | null; card_network: string; category_id: number | null; occurred_at: string | null;
  note: string | null; source: string; raw_text: string | null; confidence: number; missing: string[];
  duplicate_id: number | null; transcript?: string;
};
export type Stats = {
  period: { code: string; label: string }; type: TxType; income: number; expense: number; total: number; count: number;
  average_per_day: number; peak_day: { date: string; amount: number } | null; days: { date: string; amount: number }[];
  by_category: { category: Category | null; amount: number; count: number; share: number }[];
  by_merchant: { name: string; amount: number; count: number; share: number }[];
};
export type Summary = {
  month: { label: string; income: number; expense: number; expense_count: number };
  pending: { count: number; items: Tx[] };
  cards: (Card & { income: number; expense: number })[];
  recent: Tx[];
  groups: { owed: number; owe: number };
};
export type Member = { id: number; name: string; registered?: boolean; is_me?: boolean; balance?: number };
export type GroupBrief = {
  id: number; name: string; icon: string; member_count: number; expense_count: number; members: Member[];
  my_balance: number; my_transfer: { to: number; amount: number } | null;
};
export type Groups = { groups: GroupBrief[]; owed: number; owe: number };
export type Transfer = { from: number; to: number; amount: number };
export type GroupExpense = {
  id: number; title: string; amount: number; paid_by: number; shares: Record<string, number>;
  occurred_at: string; from_card: boolean; can_delete: boolean;
};
export type GroupDetail = {
  id: number; name: string; icon: string; invite_code: string; is_owner: boolean; me: number; members: Member[];
  my_balance: number; total: number; my_share: number; transfers: Transfer[]; expenses: GroupExpense[];
  payments: { id: number; from: number; to: number; amount: number; created_at: string }[];
};
export type GroupPreview = { id: number; name: string; joined: boolean; members: Member[] };
export type Session = { token: string; user: User };
