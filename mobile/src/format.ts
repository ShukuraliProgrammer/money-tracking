const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const CURRENCY: Record<string, string> = { UZS: 'so‘m', USD: '$', EUR: '€', RUB: '₽' };

export function num(value: number): string {
  const fixed = Math.abs(value) % 1 ? Math.abs(value).toFixed(2) : String(Math.round(Math.abs(value)));
  const [whole, frac] = fixed.split('.');
  return (value < 0 ? '−' : '') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (frac ? ',' + frac : '');
}
export const unit = (currency = 'UZS') => CURRENCY[currency] ?? currency;
export const money = (value: number, currency = 'UZS') => `${num(value)} ${unit(currency)}`;

/** Katta sonlarni qisqartiradi: 1 250 000 → 1,3 mln. */
export function short(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return (value / 1e9).toFixed(1).replace('.', ',').replace(',0', '') + ' mlrd';
  if (abs >= 1e6) return (value / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' mln';
  if (abs >= 1e3) return Math.round(value / 1e3) + ' ming';
  return String(Math.round(value));
}

const pad = (n: number) => String(n).padStart(2, '0');
export const time = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  if (diff === 0) return 'Bugun';
  if (diff === 1) return 'Kecha';
  return `${d.getDate()}-${MONTHS[d.getMonth()]}${d.getFullYear() === today.getFullYear() ? '' : ' ' + d.getFullYear()}`;
}
export const dateLabel = (iso: string) => `${dayLabel(iso)}, ${time(iso)}`;
export const longDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}-${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** «87 000», «87 ming», «9,5 mln» kabi yozuvni songa aylantiradi. */
export function parseAmount(text: string): number | null {
  const clean = text.toLowerCase().replace(/\s+/g, '').replace(',', '.');
  const match = clean.match(/^(\d+(?:\.\d+)?)(ming|k|mln|m)?/);
  if (!match) return null;
  const value = parseFloat(match[1]) * (match[2] === 'ming' || match[2] === 'k' ? 1e3 : match[2] ? 1e6 : 1);
  return value > 0 ? Math.round(value * 100) / 100 : null;
}
export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
