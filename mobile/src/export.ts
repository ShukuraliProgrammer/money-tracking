import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { api } from './api';

/** Amallar jadvalini yuklab oladi va «Ulashish» oynasini ochadi (brauzerda fayl sifatida saqlaydi). */
export async function exportCsv(): Promise<void> {
  const { filename, csv } = await api.get<{ filename: string; csv: string }>('/export');
  const content = '﻿' + csv; // Excel kirill va o‘zbek harflarini to‘g‘ri o‘qishi uchun
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    link.download = filename;
    link.click();
    return;
  }
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
}
