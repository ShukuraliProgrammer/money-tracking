import React from 'react';

import { HeadDetail, Panel, Screen, Stack, T } from '@/ui';

const SECTIONS: [string, string][] = [
  ['Nimalar saqlanadi', 'Ismingiz, kirish usuli (Apple yoki Telegram hisob raqami), siz kiritgan amallar: summa, sana, joy, toifa, izoh va kartaning oxirgi 4 raqami. Guruhlarda: guruh nomi, a’zolar ismi, xarajat va to‘lovlar.'],
  ['Nimalar saqlanmaydi', 'To‘liq karta raqami, amal qilish muddati, CVV, PIN, SMS kod va bank paroli. Ilova ularni so‘ramaydi; matnda uchrasa, qabul qilmaydi.'],
  ['Ovoz va rasm', 'Ovozli xabar va rasm faqat matnga aylantirish uchun sun’iy intellekt xizmatiga yuboriladi. Faylning o‘zi serverda saqlanmaydi, faqat o‘qilgan natija qoladi.'],
  ['Kontaktlar', 'Kontaktlar ro‘yxati faqat telefoningizda o‘qiladi va serverga yuklanmaydi. Guruhga faqat siz tanlagan odamning ismi yoziladi.'],
  ['Himoya', 'Izohlar va xabar matni bazada shifrlangan holda turadi. Har bir foydalanuvchi faqat o‘z ma’lumotini ko‘radi; guruh ma’lumotini faqat a’zolari ko‘radi.'],
  ['O‘chirish', 'Sozlamalar → «Ma’lumotlarimni o‘chirish» hisobingiz va hamma yozuvlarni butunlay o‘chiradi. Umumiy guruhlarda ismingiz o‘rniga «O‘chirilgan foydalanuvchi» qoladi, chunki boshqa a’zolarning hisob-kitobi buzilmasligi kerak.'],
  ['Reklama va kuzatuv', 'Ilovada reklama yo‘q. Ma’lumotlaringiz sotilmaydi va reklama maqsadida kuzatilmaydi.'],
];

export default function Privacy() {
  return (
    <Screen deep header={<HeadDetail title="Maxfiylik siyosati" />}>
      <Stack gap={12}>
        {SECTIONS.map(([title, text]) => (
          <Panel key={title} style={{ gap: 6 }}>
            <T v="h2">{title}</T>
            <T v="sub">{text}</T>
          </Panel>
        ))}
      </Stack>
    </Screen>
  );
}
