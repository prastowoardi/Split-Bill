import { BillItem } from '../types/bill';
import { generateId } from './formatters';

export interface ParsedReceiptResult {
  items: BillItem[];
  taxNominal: number;
  serviceNominal: number;
  extraFee: number;
  discountNominal: number;
  ignoredLines: number;
}

const IGNORE_KEYWORDS = [
  'subtotal',
  'sub total',
  'grand total',
  'total bayar',
  'total belanja',
  'total tagihan',
  'total item',
  'tunai',
  'cash',
  'kembalian',
  'change',
  'qris',
  'debit',
  'kredit',
  'bca',
  'mandiri',
  'gopay',
  'ovo',
  'dana',
  'shopeepay',
  'kasir',
  'terima kasih',
  'thank you',
];

function extractTrailingPrice(line: string): { textWithoutPrice: string; amount: number; isNegative: boolean } | null {
  // Matches formats like: "Rp 35.000", "-15.000", "35,000", "35000", "35rb", "35k"
  const match = line.match(/(?:(-)\s*)?(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:\s*(rb|ribu|k))?\s*$/i);
  if (!match) return null;

  const isNegative = Boolean(match[1]);
  const rawDigits = match[2].replace(/[.,]/g, '');
  let amount = parseInt(rawDigits, 10);
  if (Number.isNaN(amount) || amount <= 0) return null;

  const suffix = match[3]?.toLowerCase();
  if (suffix === 'rb' || suffix === 'ribu' || suffix === 'k') {
    amount *= 1000;
  }

  const textWithoutPrice = line.slice(0, match.index).replace(/[-–:]+$/, '').trim();
  return { textWithoutPrice, amount, isNegative };
}

function extractQtyAndName(rawName: string): { qty: number; name: string } {
  // Leading qty: "2x Nasi Goreng" or "2 x Nasi Goreng" or "2 Nasi Goreng"
  const leading = rawName.match(/^(\d{1,2})\s*[x×*]?\s+(.+)$/i);
  if (leading) {
    const qty = parseInt(leading[1], 10);
    if (qty >= 1 && qty <= 99) {
      return { qty, name: leading[2].trim() };
    }
  }

  // Trailing qty: "Nasi Goreng x2" or "Nasi Goreng (2x)"
  const trailing = rawName.match(/^(.+?)\s*(?:\(?[x×*]\s*(\d{1,2})\)?|\(?(\d{1,2})\s*[x×*]\)?)$/i);
  if (trailing) {
    const qty = parseInt(trailing[2] || trailing[3], 10);
    if (qty >= 1 && qty <= 99) {
      return { qty, name: trailing[1].trim() };
    }
  }

  return { qty: 1, name: rawName.trim() };
}

export function parseReceiptText(rawText: string): ParsedReceiptResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 3);

  const items: BillItem[] = [];
  let taxNominal = 0;
  let serviceNominal = 0;
  let extraFee = 0;
  let discountNominal = 0;
  let ignoredLines = 0;

  for (const line of lines) {
    const lower = line.toLowerCase();

    // Skip date/phone/time lines or pure separator lines
    if (/^[-=*_.]+$/.test(line) || /\d{2}[:/]\d{2}/.test(line)) {
      ignoredLines += 1;
      continue;
    }

    const extracted = extractTrailingPrice(line);
    if (!extracted || !extracted.textWithoutPrice) {
      ignoredLines += 1;
      continue;
    }

    const labelLower = extracted.textWithoutPrice.toLowerCase();

    if (
      extracted.isNegative ||
      /\b(diskon|discount|promo|voucher|potongan|cashback|hemat)\b/.test(labelLower)
    ) {
      discountNominal += extracted.amount;
      continue;
    }

    if (/\b(pajak|pb1|ppn|tax|vat)\b/.test(labelLower)) {
      taxNominal += extracted.amount;
      continue;
    }

    if (/\b(service|servis|layanan|biaya layanan)\b/.test(labelLower)) {
      serviceNominal += extracted.amount;
      continue;
    }

    if (/\b(ongkir|pengiriman|delivery|biaya kirim|aplikasi|platform|bungkus|takeaway|parkir)\b/.test(labelLower)) {
      extraFee += extracted.amount;
      continue;
    }

    if (
      IGNORE_KEYWORDS.some((kw) => labelLower === kw || labelLower.startsWith(`${kw} `) || labelLower.includes(`total`))
    ) {
      ignoredLines += 1;
      continue;
    }

    const { qty, name } = extractQtyAndName(extracted.textWithoutPrice);
    if (!name || name.length < 2) {
      ignoredLines += 1;
      continue;
    }

    const unitPrice = Math.round(extracted.amount / qty);
    items.push({
      id: generateId('item'),
      name,
      qty,
      unitPrice,
      participantIds: [],
    });
  }

  return {
    items,
    taxNominal,
    serviceNominal,
    extraFee,
    discountNominal,
    ignoredLines,
  };
}
