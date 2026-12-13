import { Platform } from 'react-native';
import { extractTextFromImage, isSupported } from 'expo-text-extractor';
import { ParsedReceiptResult, parseOcrBlocks } from './receiptParser';

export interface ReceiptOcrResult {
  supported: boolean;
  rawText: string;
  parsed: ParsedReceiptResult;
  error?: string;
}

export function isReceiptOcrSupported(): boolean {
  return Platform.OS !== 'web' && Boolean(isSupported);
}

export async function scanReceiptImage(uri: string): Promise<ReceiptOcrResult> {
  if (!isReceiptOcrSupported()) {
    return {
      supported: false,
      rawText: '',
      parsed: {
        items: [],
        taxNominal: 0,
        serviceNominal: 0,
        extraFee: 0,
        discountNominal: 0,
        ignoredLines: 0,
      },
    };
  }

  try {
    const blocks = await extractTextFromImage(uri);
    const { rawText, parsed } = parseOcrBlocks(blocks || []);
    return {
      supported: true,
      rawText,
      parsed,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Gagal membaca teks struk';
    const friendlyMsg = /optional module|waiting for the text/i.test(rawMsg)
      ? 'Komponen OCR sedang disiapkan oleh Google Play Services. Pastikan internet aktif sebentar lalu tekan Scan lagi.'
      : rawMsg;
    return {
      supported: true,
      rawText: '',
      parsed: {
        items: [],
        taxNominal: 0,
        serviceNominal: 0,
        extraFee: 0,
        discountNominal: 0,
        ignoredLines: 0,
      },
      error: friendlyMsg,
    };
  }
}
