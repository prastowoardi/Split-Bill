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

const GEMINI_PROMPT = `Ekstrak semua data dari foto struk / nota belanja Indonesia ini menjadi JSON valid.
Aturan ketat:
1. "title": nama restoran/toko jika terlihat jelas, atau string kosong "".
2. "items": array objek {"name": string, "qty": number, "unitPrice": number}.
   - "unitPrice" adalah HARGA SATUAN per 1 item dalam bilangan bulat Rupiah (contoh: jika "2x Kopi 50.000", maka qty=2, unitPrice=25000).
   - JANGAN masukkan baris Subtotal, Total, Grand Total, Tunai, Cash, QRIS, Debit, atau Kembalian ke dalam "items".
3. "taxNominal": total pajak (PB1 / PPN / Tax) dalam Rupiah bulat (0 jika tidak ada).
4. "serviceNominal": biaya layanan / service charge dalam Rupiah bulat (0 jika tidak ada).
5. "extraFee": ongkir, biaya aplikasi, biaya bungkus/takeaway dalam Rupiah bulat (0 jika tidak ada).
6. "discountNominal": total diskon / promo / voucher sebagai bilangan bulat POSITIF (0 jika tidak ada).

Balas HANYA dengan objek JSON sesuai skema di atas tanpa teks tambahan.`;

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
  apiKey: string
): Promise<Response> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  return fetch(url, {
    method: 'POST',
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
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });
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

  const candidateModels = ['gemini-flash-latest', 'gemini-2.5-flash'];
  let lastError = 'Gagal menghubungi Gemini API.';

  for (const model of candidateModels) {
    try {
      const response = await callGeminiModel(model, base64, mimeType, apiKey.trim());
      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        error?: { message?: string; code?: number };
      };

      if (!response.ok) {
        const apiErr = payload.error?.message || `HTTP ${response.status}`;
        lastError = apiErr;
        // Try fallback model only on 404/model-not-found
        if (response.status === 404) continue;
        return { title: '', parsed: emptyResult, error: apiErr };
      }

      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText.trim()) {
        lastError = 'Gemini tidak mengembalikan hasil teks struk.';
        continue;
      }

      const result = parseGeminiReceiptJson(rawText);
      return result;
    } catch (err) {
      lastError =
        err instanceof Error ? err.message : 'Gagal memproses respons Gemini.';
    }
  }

  return {
    title: '',
    parsed: emptyResult,
    error: lastError,
  };
}
