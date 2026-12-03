# Karta nazoratchi — mobil ilova

React Native + Expo (TypeScript). Server tomoni shu repo’ning ildizidagi `app/api/` (qarang: asosiy `README.md` → «Mobil ilova API’si»).

## Ekranlar

- **Kirish:** «Apple bilan kirish» va «Telegram orqali kirish» (ilova kod ko‘rsatadi, bot tasdiq so‘raydi).
- **Asosiy:** oy bo‘yicha kirim-chiqim, kartalar, guruhlardagi qarzlar, so‘nggi amallar.
- **Amallar:** qidiruv, filtrlar, izoh va toifani tahrirlash.
- **Qo‘shish (+):** matn, ovoz, kamera yoki galereya → tekshirish → saqlash.
- **Statistika:** davr, kunlar diagrammasi, toifalar va joylar.
- **Guruhlar:** umumiy xarajatlar, kim kimga qancha berishi, taklif kodi, kontaktlardan a’zo tanlash.
- **Sozlamalar:** profil, ko‘rinish, kartalar, CSV eksport, maxfiylik, hisobni o‘chirish.
- **Premium:** oylik va yillik obuna (App Store In-App Purchase).

## Lokal ishga tushirish

```bash
npm install
```

```bash
cp .env.example .env
```

`.env` da `EXPO_PUBLIC_API_URL` ni yozing. Lokal API uchun repo ildizida `API_DEV_LOGIN=true python -m app.api.main`, ilovada esa `EXPO_PUBLIC_DEV_LOGIN=1`.

```bash
npx expo start
```

Brauzerda ko‘rish uchun `w`. Kamera, mikrofon, kontaktlar, «Apple bilan kirish» va xarid faqat telefonda ishlaydi; xarid va Apple kirish uchun Expo Go emas, development build kerak:

```bash
npx expo run:ios
```

Tekshiruv:

```bash
npm run typecheck
```

## App Store’ga chiqarish

1. **Bundle ID.** `app.json` → `ios.bundleIdentifier` (hozir `uz.kartanazoratchi.app`) ni o‘zingiznikiga almashtiring va [Apple Developer](https://developer.apple.com/account/resources/identifiers/list) da shu ID’ni yarating: *Sign In with Apple* va *In-App Purchase* yoqilgan bo‘lsin.
2. **Server.** Serverdagi `.env` ga `APPLE_BUNDLE_IDS=<bundle id>`, `APPLE_APP_ID=<App Store Connect’dagi Apple ID>`, `APPLE_ENVIRONMENT=Production`, `API_DOMAIN=<domen>` yozing. Apple ildiz sertifikatlarini (`AppleRootCA-G3.cer` va boshqalar, apple.com/certificateauthority) serverdagi `certs/apple/` papkasiga qo‘ying. Keyin `docker compose --profile https up -d --build`.
3. **Obunalar.** App Store Connect → ilova → *Subscriptions*: bitta guruh, ikki mahsulot — `premium_monthly` (1 oy) va `premium_yearly` (1 yil). Narxni Apple narx pog‘onalaridan tanlaysiz (19 000 va 159 000 so‘mga eng yaqini). *App Information → App Store Server Notifications* ga `https://<domen>/v1/webhooks/apple` (Version 2) yozing.
4. **Yig‘ish va yuborish** (EAS, Apple hisobingiz bilan o‘zingiz kirasiz):

```bash
npm install -g eas-cli
```

```bash
eas login
```

```bash
EXPO_PUBLIC_API_URL=https://<domen> eas build --platform ios --profile production
```

```bash
eas submit --platform ios
```

   Xcode bilan yig‘ish ham mumkin: `npx expo prebuild --platform ios`, so‘ng `ios/*.xcworkspace` ni ochib *Product → Archive*.
5. **App Review uchun.** *App Privacy* bo‘limida: ism, moliyaviy ma’lumot (foydalanuvchi kiritgan amallar), audio va rasm (faqat o‘qish uchun), xaridlar; kuzatuv yo‘q. Sharhlovchi uchun sinov hisobi kerak emas — «Apple bilan kirish» ishlaydi. Maxfiylik siyosati sahifasining URL manzili talab qilinadi (matni ilovadagi «Maxfiylik» ekranida bor).

## Tuzilma

```
app/            ekranlar (expo-router): login, (tabs), add, group, settings, premium, cards, privacy
src/api.ts      server bilan aloqa va turlar
src/state.tsx   sessiya, mavzu, tasdiqlash oynasi, ma’lumot yuklash
src/ui.tsx      umumiy komponentlar
src/theme.ts    ranglar va shriftlar
src/iap.ts      App Store xaridi (brauzer uchun iap.web.ts)
```
