import type { Store } from './iap';

/** Brauzerda xarid yo‘q: tariflar faqat ko‘rsatiladi. */
export function useStore(): Store {
  return { available: false, prices: {}, busy: false, error: null, buy: async () => {}, restore: async () => 0 };
}
