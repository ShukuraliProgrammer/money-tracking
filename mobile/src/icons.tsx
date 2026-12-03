import React from 'react';
import { SvgXml } from 'react-native-svg';

const D = ' fill="currentColor" fill-opacity=".2"';
const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  logo: '<path d="M7.5 4v16"/><path d="M7.5 13l9-8.5"/><path d="M12 4.5h4.5V9"/><path d="M11 10l6 9.5"/><path d="M17 15v4.5h-4.5"/>',
  msg: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  pie: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15.5 3.6A9 9 0 0 1 20.4 8.5H15.5z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/><path d="M4.5 3.5l15 17"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: `<path d="M12 15V3.5"/><path d="M8 7l4-4 4 4"/><path d="M6 11v7.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V11"/>`,
  inc: '<path d="M17 7L7 17"/><path d="M15.5 17H7V8.5"/>',
  outc: '<path d="M7 17L17 7"/><path d="M8.5 7H17v8.5"/>',
  wallet: `<path d="M5 8V6.5A1.5 1.5 0 0 1 6.5 5H16"/><rect x="3.5" y="8" width="17" height="11.5" rx="2.5"${D}/><path d="M16 13.75h.01"/>`,
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  peak: '<path d="M4 18l5.500-6 3.500 3L20 7"/><path d="M15 7h5v5"/>',
  me: `<circle cx="12" cy="8.5" r="3.5"${D}/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.400 7 6"/>`,
  mic: `<rect x="9" y="3" width="6" height="11" rx="3"${D}/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>`,
  cam: `<path d="M4 8.500A1.500 1.500 0 0 1 5.500 7H8l1.500-2h5L16 7h2.500A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500z"${D}/><circle cx="12" cy="13" r="3.2"/>`,
  img: `<rect x="3.5" y="4.5" width="17" height="15" rx="3"${D}/><circle cx="9" cy="10" r="1.6"/><path d="M4.500 17l4.500-4 3.500 3 2.500-2 4.500 4"/>`,
  send: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
  crown: `<path d="M4 17.500l-1.200-9 5.200 3.500 4-6 4 6 5.200-3.500-1.200 9z"${D}/><path d="M5 20.500h14"/>`,
  globe: `<circle cx="12" cy="12" r="8.5"${D}/><path d="M3.500 12h17M12 3.500c2.600 2.400 3.800 5.200 3.800 8.500s-1.200 6.100-3.800 8.500c-2.600-2.400-3.800-5.200-3.800-8.500s1.200-6.100 3.800-8.500z"/>`,
  moon: `<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"${D}/>`,
  bell: `<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15z"${D}/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/>`,
  dl: '<path d="M12 4v10.500"/><path d="M8 11l4 4 4-4"/><path d="M5 19.500h14"/>',
  trash: `<path d="M5 7h14M10 7V4.500h4V7"/><path d="M6.500 7l.8 11.500A1.500 1.500 0 0 0 8.800 20h6.400a1.500 1.500 0 0 0 1.500-1.500L17.500 7"${D}/>`,
  shield: `<path d="M12 3.500l7 2.500v5.500c0 4.300-2.900 7.400-7 9-4.100-1.600-7-4.700-7-9V6z"${D}/><path d="M9 12l2.200 2.200L15 10.500"/>`,
  out: '<path d="M10 4.500H6.500A1.500 1.500 0 0 0 5 6v12a1.500 1.500 0 0 0 1.500 1.500H10"/><path d="M14 8l4 4-4 4M18 12H9.500"/>',
  book: `<rect x="5" y="3.5" width="14" height="17" rx="2.5"${D}/><circle cx="12" cy="10" r="2.3"/><path d="M8.500 16.500c.6-1.700 1.900-2.500 3.500-2.500s2.900.8 3.500 2.500"/>`,
  home: `<path d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.500h-13A1.500 1.500 0 0 1 4 19z"${D}/><path d="M9.500 20.500V14h5v6.500"/>`,
  ppl: `<circle cx="9" cy="8" r="3.2"${D}/><path d="M3 20c0-3.300 2.700-6 6-6s6 2.700 6 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17.500 14c2.300 0 3.500 1.800 3.500 4"/>`,
  mount: `<path d="M3 19.500l6-10.500 3.500 5.500 2-3 6.500 8z"${D}/><circle cx="17.5" cy="6" r="1.5"/>`,
  p2p: '<path d="M4 8.500h14"/><path d="M14.500 5L18 8.500 14.500 12"/><path d="M20 15.500H6"/><path d="M9.500 12L6 15.500 9.500 19"/>',
  ovq: `<path d="M7 3v18"/><path d="M4.500 3v4.500a2.500 2.500 0 0 0 5 0V3"/><path d="M17 21v-7h-2.500V8.500C14.500 6 15.500 4 17 3z"${D}/>`,
  nar: `<path d="M5.500 8h13l-.9 11.200a2 2 0 0 1-2 1.800H8.400a2 2 0 0 1-2-1.800z"${D}/><path d="M9 11V7a3 3 0 0 1 6 0v4"/>`,
  qber: `<circle cx="9" cy="15" r="5.5"${D}/><path d="M13.500 10.500l6-6"/><path d="M14.500 4.500h5v5"/>`,
  qol: `<circle cx="15" cy="15" r="5.5"${D}/><path d="M4.500 4.500l6 6"/><path d="M10.500 5.500v5h-5"/>`,
  inv: '<path d="M4 20h16"/><path d="M4 15.500l5-5 3.500 3.500 7-7.500"/><path d="M15 6.500h4.500V11"/>',
  uy: `<path d="M4 10.500L12 4l8 6.500V19a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19z"${D}/><path d="M9.500 20.500V14h5v6.500"/>`,
  maosh: `<rect x="3" y="6.5" width="18" height="11" rx="2.5"${D}/><circle cx="12" cy="12" r="2.5"/><path d="M6.500 10v.01M17.500 14v.01"/>`,
  bosh: `<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"${D}/><rect x="13.500" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.500" width="6.5" height="6.5" rx="1.5"/><circle cx="16.750" cy="16.750" r="3.250"${D}/>`,
  tg: `<path d="M20.500 4.500L3.500 11l5.500 2 2 6 3-4 4.500 3.500z"${D}/><path d="M9 13l6-4.500"/>`,
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  phone: `<rect x="7" y="3" width="10" height="18" rx="2.5"${D}/><path d="M11 17.500h2"/>`,
  ish: `<rect x="3.500" y="7.500" width="17" height="12" rx="2.500"${D}/><path d="M9 7.500V5.500h6v2M3.500 13h17"/>`,
  cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  filter: '<path d="M4 7h9M18.500 7H20M4 17h1.500M11 17h9"/><circle cx="15.75" cy="7" r="2.25"/><circle cx="8.25" cy="17" r="2.25"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  sum: `<path d="M6.500 3.500h11v17l-2.750-1.750L12 20.500l-2.750-1.750L6.500 20.500z"${D}/><path d="M9.500 8.500h5M9.500 12h5"/>`,
  refresh: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300"/><path d="M19.500 4.500v4h-4"/>',
} as const;

export type IconName = keyof typeof PATHS;
export const hasIcon = (name: string): name is IconName => name in PATHS;

const FILLED = {
  tabHome: '<path d="M12 4 4.500 10.300V19.500h4.300v-5.200h6.400v5.200h4.300v-9.200z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  tabList: '<rect x="3.5" y="4.25" width="3.5" height="3.5" rx="1.75"/><rect x="9.5" y="4.5" width="11" height="3" rx="1.5"/><rect x="3.5" y="10.25" width="3.5" height="3.5" rx="1.75"/><rect x="9.5" y="10.5" width="11" height="3" rx="1.5"/><rect x="3.5" y="16.25" width="3.5" height="3.5" rx="1.75"/><rect x="9.5" y="16.5" width="11" height="3" rx="1.5"/>',
  tabStats: '<rect x="3.5" y="11" width="4.6" height="9.5" rx="1.6"/><rect x="9.7" y="3.5" width="4.6" height="17" rx="1.6"/><rect x="15.9" y="7.5" width="4.6" height="13" rx="1.6"/>',
  tabGroups: '<circle cx="9" cy="7.8" r="3.6"/><path d="M2.500 19.200c0-3.300 2.900-5.700 6.500-5.700s6.500 2.400 6.500 5.700c0 .7-.5 1.300-1.300 1.300H3.800c-.8 0-1.300-.6-1.300-1.300z"/><circle cx="17.3" cy="8.8" r="2.7" opacity=".6"/><path d="M17.300 13.500c2.500 0 4.200 1.800 4.200 4.300 0 .7-.5 1.200-1.200 1.200h-3.200c0-2.100-.8-3.900-2.200-5.200.7-.2 1.500-.3 2.400-.3z" opacity=".6"/>',
} as const;
export type TabIconName = keyof typeof FILLED;
/** Pastki paneldagi to‘ldirilgan belgilar. */
export function TabIcon({ name, color }: { name: TabIconName; color: string }) {
  return <SvgXml xml={`<svg viewBox="0 0 24 24" fill="currentColor">${FILLED[name]}</svg>`} width={24} height={24} color={color} />;
}

export function Icon({ name, size = 22, color, width = 1.9 }: { name: IconName; size?: number; color: string; width?: number }) {
  const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} color={color} />;
}
/** Guruh belgisi serverdagi nomdan olinadi. */
export const GROUP_ICONS: Record<string, IconName> = { ppl: 'ppl', uy: 'home', safar: 'mount', ovq: 'ovq', ish: 'ish' };
