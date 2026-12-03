import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { api } from './api';

export const SKUS = ['premium_monthly', 'premium_yearly'];
export type Store = {
  /** App Store bilan aloqa bor va mahsulotlar yuklangan. */
  available: boolean;
  /** Mahsulot narxi App Store ko‘rsatgan ko‘rinishda. */
  prices: Record<string, string>;
  busy: boolean;
  error: string | null;
  buy: (sku: string) => Promise<void>;
  /** Avvalgi xaridlarni tiklaydi; nechta obuna topilganini qaytaradi. */
  restore: () => Promise<number>;
};

// Xarid moduli faqat App Store uchun yig‘ilgan ilovada bor (Expo Go’da yo‘q).
let iap: typeof import('expo-iap') | null = null;
try {
  if (Platform.OS === 'ios') iap = require('expo-iap');
} catch {
  iap = null;
}

const OFF: Store = { available: false, prices: {}, busy: false, error: null, buy: async () => {}, restore: async () => 0 };

/** Apple imzolagan xaridni serverga yuboradi: tarifni faqat server yoqadi. */
async function confirm(token: string | null | undefined) {
  if (!token) throw new Error('no token');
  await api.post('/premium/apple', { signed_transaction: token });
}

function useAppStore(onActive: () => void): Store {
  const lib = iap!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finish = useRef<(purchase: import('expo-iap').Purchase) => Promise<void>>(async () => {});
  const { connected, subscriptions, fetchProducts, requestPurchase, finishTransaction } = lib.useIAP({
    onPurchaseSuccess: async (purchase) => {
      try {
        await confirm(purchase.purchaseToken);
        await finish.current(purchase);
        onActive();
      } catch (caught) {
        setError(caught instanceof Error && caught.message !== 'no token' ? caught.message : 'Xarid tasdiqlanmadi. «Xaridlarni tiklash» tugmasini bosib ko‘ring.');
      } finally {
        setBusy(false);
      }
    },
    onPurchaseError: (failure) => {
      setBusy(false);
      if (String(failure.code) !== 'user-cancelled') setError('Xarid amalga oshmadi. Birozdan keyin qayta urinib ko‘ring.');
    },
  });
  finish.current = (purchase) => finishTransaction({ purchase, isConsumable: false });

  useEffect(() => {
    if (connected) fetchProducts({ skus: SKUS, type: 'subs' }).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  const prices = Object.fromEntries(subscriptions.map((item) => [item.id, item.displayPrice]));
  return {
    available: connected && subscriptions.length > 0,
    prices,
    busy,
    error,
    buy: async (sku) => {
      setBusy(true);
      setError(null);
      try {
        await requestPurchase({ request: { apple: { sku } }, type: 'subs' });
      } catch {
        setBusy(false);
      }
    },
    restore: async () => {
      setBusy(true);
      setError(null);
      try {
        const purchases = (await lib.getAvailablePurchases()).filter((item) => SKUS.includes(item.productId));
        let restored = 0;
        for (const purchase of purchases) {
          try {
            await confirm(purchase.purchaseToken);
            restored += 1;
          } catch {
            // Muddati o‘tgan yoki boshqa hisobga tegishli xarid o‘tkazib yuboriladi.
          }
        }
        if (restored) onActive();
        return restored;
      } catch {
        setError('Xaridlarni tiklab bo‘lmadi. Qayta urinib ko‘ring.');
        return 0;
      } finally {
        setBusy(false);
      }
    },
  };
}

const useNoStore = (): Store => OFF;
export const useStore: (onActive: () => void) => Store = iap ? useAppStore : useNoStore;
