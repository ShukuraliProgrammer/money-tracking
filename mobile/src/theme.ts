// Ranglar dizayn maketidan olingan: chuqur fon, zumrad urg‘u, yumaloq kartalar.
export const light = {
  dark: false,
  bg: '#EDF2EE', card: '#FFFFFF', card2: '#EEF3EF', sheet: '#FFFFFF', input: '#EEF3EF', line: '#DCE5DF',
  seg: '#E1E9E4', segOn: '#FFFFFF', fg: '#0F1F19', fg2: '#55665E', fg3: '#8A9891',
  accent: '#0C7A54', accentFg: '#FFFFFF', accentSoft: '#D9EEE4', pos: '#0B7A3B', neg: '#B8431C', warn: '#C26A08',
  barA: '#12A070', barB: '#8AD8BC', logoA: '#14996E', logoB: '#0A3A2C',
  hue: {
    p2p: '#6A4CE2', ovq: '#E0621F', nar: '#D9508A', qber: '#DC3F40', qol: '#00997B',
    inv: '#257DE0', uy: '#C98500', maosh: '#008A17', bosh: '#5B6B86',
  },
  people: ['#257DE0', '#D9508A', '#00997B', '#C98500', '#E0621F', '#6A4CE2', '#008A17', '#DC3F40'],
  glow: 'rgba(22,160,112,0.26)', glass: 'rgba(255,255,255,0.76)', glassLine: 'rgba(15,31,25,0.08)', tabOn: 'rgba(12,122,84,0.14)',
  barHi: '#0A3A2C', scrim: 'rgba(12,20,16,0.42)', shadow: 'rgba(15,31,25,0.14)',
  cardShadow: '0 1px 2px rgba(15,31,25,0.04), 0 10px 28px rgba(15,31,25,0.06)',
  tintPct: 0.13, ringMix: 0.2, icTint: 0.14, btnMix: 0.8, onHue: '#FFFFFF',
};
export type Theme = typeof light;
export const dark: Theme = {
  dark: true,
  bg: '#080C0A', card: '#141917', card2: '#1E2522', sheet: '#151A18', input: '#0A0E0C', line: '#262E2B',
  seg: '#1F2623', segOn: '#37413C', fg: '#F2F6F4', fg2: '#9BA9A2', fg3: '#6B7872',
  accent: '#35D6A1', accentFg: '#03130C', accentSoft: '#19372D', pos: '#5AD79B', neg: '#FF9B7B', warn: '#F5A742',
  barA: '#45E2AD', barB: '#1C8463', logoA: '#14996E', logoB: '#0A3A2C',
  hue: {
    p2p: '#9C88FF', ovq: '#FF8B4E', nar: '#F37DB0', qber: '#FF6F6A', qol: '#2DCFAE',
    inv: '#5CA8FF', uy: '#F2B441', maosh: '#4FCC6C', bosh: '#95A5BE',
  },
  people: ['#5CA8FF', '#F37DB0', '#2DCFAE', '#F2B441', '#FF8B4E', '#9C88FF', '#4FCC6C', '#FF6F6A'],
  glow: 'rgba(26,150,110,0.48)', glass: 'rgba(32,39,36,0.72)', glassLine: 'rgba(255,255,255,0.09)', tabOn: 'rgba(0,0,0,0.42)',
  barHi: '#FFFFFF', scrim: 'rgba(0,0,0,0.64)', shadow: 'rgba(0,0,0,0.55)', cardShadow: '0 0 0 rgba(0,0,0,0)',
  tintPct: 0.17, ringMix: 0.14, icTint: 0.24, btnMix: 1, onHue: '#08100D',
};

export const F = {
  d5: 'Outfit_500Medium', d6: 'Outfit_600SemiBold', d7: 'Outfit_700Bold',
  b4: 'Inter_400Regular', b5: 'Inter_500Medium', b6: 'Inter_600SemiBold',
};
export const R = { card: 26, input: 14, chip: 999 };

/** #RRGGBB rangni shaffof qiladi (rangli fon va chegaralar uchun). */
export function tint(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** CSS color-mix(in srgb, a p, b) bilan bir xil: a rangning p ulushi b rang bilan aralashadi. */
export function mix(a: string, p: number, b: string): string {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((x >> shift) & 255) * p + ((y >> shift) & 255) * (1 - p));
  return '#' + [16, 8, 0].map((shift) => ch(shift).toString(16).padStart(2, '0')).join('');
}

/** Bank kartasi ko‘rinishi: tarmoq bo‘yicha gradient. */
export const BANK = {
  fg: '#FFFFFF', fg2: '#E6EAF7', chip: '#E9D28B',
  Humo: ['#0B4A5E', '#17809A'], Uzcard: ['#1B378F', '#3361D6'], other: ['#171D31', '#3B4568'],
} as const;
export const GROUP_HUES: HueKey[] = ['ovq', 'inv', 'nar', 'qol', 'uy', 'p2p', 'maosh'];

export type HueKey = keyof Theme['hue'];
const CATEGORY_HUE: Record<string, HueKey> = {
  P2P: 'p2p', Ovqatlanish: 'ovq', 'Narsa sotib olish': 'nar', 'Qarz berish': 'qber', 'Qarz olish': 'qol',
  Investitsiya: 'inv', 'Uyga to‘lov': 'uy', Maosh: 'maosh', Boshqa: 'bosh',
};
const HUE_KEYS = Object.keys(light.hue) as HueKey[];

/** Standart toifalar o‘z rangi va belgisiga ega; foydalanuvchi qo‘shgan toifa nomidan rang oladi. */
export function categoryHue(name?: string | null): HueKey {
  if (!name) return 'bosh';
  if (CATEGORY_HUE[name]) return CATEGORY_HUE[name];
  let sum = 0;
  for (const ch of name) sum += ch.charCodeAt(0);
  return HUE_KEYS[sum % HUE_KEYS.length];
}
export const isStandardCategory = (name?: string | null) => !!name && name in CATEGORY_HUE;
