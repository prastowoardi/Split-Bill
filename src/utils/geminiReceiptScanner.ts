import { BillItem } from '../types/bill';
import { generateId } from './formatters';
import { ParsedReceiptResult } from './receiptParser';

export interface GeminiScanResult {
  title: string;
  parsed: ParsedReceiptResult;
  error?: string;
}

interface RawGeminiJson {
  title?: unknown;
  items?: Array<{
    name?: unknown;
    qty?: unknown;
    unitPrice?: unknown;
  }>;
  taxNominal?: unknown;
  serviceNominal?: unknown;
  extraFee?: unknown;
  discountNominal?: unknown;
}

const GEMINI_PROMPT = `Baca foto struk belanja Indonesia ini dan kembalikan JSON valid:
{"title":"","items":[{"name":"","qty":1,"unitPrice":0}],"taxNominal":0,"serviceNominal":0,"extraFee":0,"discountNominal":0}
Aturan:
- unitPrice = harga satuan per 1 item (Rupiah bulat). Jika "2x Kopi 50.000" -> qty:2, unitPrice:25000.
- Jangan masukkan Subtotal, Total, Grand Total, Tunai, Cash, QRIS, Kembalian ke items.
- taxNominal = PB1/PPN/Pajak yang ditambahkan ke tagihan; jika struk minimarket/retail (Indomaret/Alfamart) hanya mencantumkan info "DPP/PPN" atau "Sudah termasuk pajak" karena harga item sudah termasuk PPN, isi taxNominal: 0.
- serviceNominal = Service charge/Biaya layanan; extraFee = Ongkir/Bungkus/Aplikasi/Lainnya; discountNominal = total diskon/promo positif.`;

function toPositiveInt(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^\d]/g, '');
    const parsed = parseInt(cleaned, 10);
    return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
  }
  return 0;
}

export function parseGeminiReceiptJson(rawText: string): {
  title: string;
  parsed: ParsedReceiptResult;
} {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  const jsonSlice =
    jsonStart >= 0 && jsonEnd > jsonStart
      ? cleaned.slice(jsonStart, jsonEnd + 1)
      : cleaned;

  const data = JSON.parse(jsonSlice) as RawGeminiJson;
  const title = typeof data.title === 'string' ? data.title.trim() : '';

  const items: BillItem[] = [];
  if (Array.isArray(data.items)) {
    for (const rawItem of data.items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const name = typeof rawItem.name === 'string' ? rawItem.name.trim() : '';
      const qty = Math.max(1, toPositiveInt(rawItem.qty) || 1);
      const unitPrice = toPositiveInt(rawItem.unitPrice);
      if (!name || unitPrice <= 0) continue;

      items.push({
        id: generateId('item'),
        name,
        qty,
        unitPrice,
        participantIds: [],
      });
    }
  }

  return {
    title,
    parsed: {
      items,
      taxNominal: toPositiveInt(data.taxNominal),
      serviceNominal: toPositiveInt(data.serviceNominal),
      extraFee: toPositiveInt(data.extraFee),
      discountNominal: toPositiveInt(data.discountNominal),
      ignoredLines: 0,
    },
  };
}

async function callGeminiModel(
  model: string,
  base64: string,
  mimeType: string,
  apiKey: string,
  disableThinking: boolean
): Promise<Response> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  const generationConfig: Record<string, unknown> = {
    temperature: 0.1,
    maxOutputTokens: 1024,
    responseMimeType: 'application/json',
  };
  if (disableThinking) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  try {
    return await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: GEMINI_PROMPT },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig,
      }),
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function scanReceiptWithGemini(
  base64: string,
  mimeType: string,
  apiKey: string
): Promise<GeminiScanResult> {
  const emptyResult: ParsedReceiptResult = {
    items: [],
    taxNominal: 0,
    serviceNominal: 0,
    extraFee: 0,
    discountNominal: 0,
    ignoredLines: 0,
  };

  if (!apiKey.trim()) {
    return {
      title: '',
      parsed: emptyResult,
      error: 'Gemini API Key belum diisi.',
    };
  }

  if (!base64) {
    return {
      title: '',
      parsed: emptyResult,
      error: 'Data gambar tidak ditemukan. Pilih ulang foto struknya.',
    };
  }

  const attempts: Array<{ model: string; disableThinking: boolean }> = [
    { model: 'gemini-2.5-flash-lite', disableThinking: true },
    { model: 'gemini-flash-lite-latest', disableThinking: false },
    { model: 'gemini-flash-latest', disableThinking: false },
  ];

  let lastError = 'Gagal menghubungi Gemini API.';

  for (const attempt of attempts) {
    try {
      const response = await callGeminiModel(
        attempt.model,
        base64,
        mimeType,
        apiKey.trim(),
        attempt.disableThinking
      );
      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        error?: { message?: string; code?: number };
      };

      if (!response.ok) {
        const apiErr = payload.error?.message || `HTTP ${response.status}`;
        lastError = apiErr;
        if (response.status === 404 || response.status === 400) continue;
        return { title: '', parsed: emptyResult, error: apiErr };
      }

      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText.trim()) {
        lastError = 'Gemini tidak mengembalikan hasil teks struk.';
        continue;
      }

      return parseGeminiReceiptJson(rawText);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        lastError = 'Waktu koneksi habis (timeout). Cek jaringan atau foto ulang lebih ringan.';
      } else {
        lastError =
          err instanceof Error ? err.message : 'Gagal memproses respons Gemini.';
      }
    }
  }

  return {
    title: '',
    parsed: emptyResult,
    error: lastError,
  };
}
