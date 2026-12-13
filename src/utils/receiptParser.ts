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
  'total qty',
  'tunai',
  'cash',
  'kembalian',
  'kembali',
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
  'no nota',
  'order id',
  'meja',
  'table',
];

function extractTrailingPrice(
  line: string
): { textWithoutPrice: string; amount: number; isNegative: boolean } | null {
  const match = line.match(
    /(?:(-)\s*)?(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:\s*(rb|ribu|k))?\s*$/i
  );
  if (!match) return null;

  const isNegative = Boolean(match[1]);
  const rawDigits = match[2].replace(/[.,]/g, '');
  let amount = parseInt(rawDigits, 10);
  if (Number.isNaN(amount) || amount <= 0) return null;

  const suffix = match[3]?.toLowerCase();
  if (suffix === 'rb' || suffix === 'ribu' || suffix === 'k') {
    amount *= 1000;
  }

  // Filter out tiny trailing numbers like "1" or "2" unless suffixed with rb/k or formatted with separator
  if (amount < 100 && !suffix && !/[.,]/.test(match[2])) {
    return null;
  }

  const textWithoutPrice = line
    .slice(0, match.index)
    .replace(/[-–:]+$/, '')
    .trim();
  return { textWithoutPrice, amount, isNegative };
}

function isPurePriceLine(line: string): boolean {
  return /^(?:-\s*)?(?:rp\.?\s*)?(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:\s*(?:rb|ribu|k))?\s*$/i.test(
    line.trim()
  );
}

function isNoiseLine(line: string): boolean {
  if (/^[-=*_.]+$/.test(line)) return true;
  if (/\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(line)) return true;
  if (/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/.test(line)) return true;
  if (/^(telp|hp|wa|jl\.|jalan|npwp|ig:|@)/i.test(line)) return true;
  return false;
}

function extractQtyAndName(rawName: string): { qty: number; name: string } {
  const leading = rawName.match(/^(\d{1,2})\s*[x×*]?\s+(.+)$/i);
  if (leading) {
    const qty = parseInt(leading[1], 10);
    if (qty >= 1 && qty <= 99) {
      return { qty, name: leading[2].trim() };
    }
  }

  const trailing = rawName.match(
    /^(.+?)\s*(?:\(?[x×*]\s*(\d{1,2})\)?|\(?(\d{1,2})\s*[x×*]\)?)$/i
  );
  if (trailing) {
    const qty = parseInt(trailing[2] || trailing[3], 10);
    if (qty >= 1 && qty <= 99) {
      return { qty, name: trailing[1].trim() };
    }
  }

  return { qty: 1, name: rawName.trim() };
}

/**
 * Normalizes raw lines where an item name on one line is followed by a pure price on the next line.
 */
function pairSplitLines(lines: string[]): string[] {
  const normalized: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const current = lines[i];
    const next = i + 1 < lines.length ? lines[i + 1] : null;

    if (
      !isPurePriceLine(current) &&
      !extractTrailingPrice(current) &&
      next &&
      isPurePriceLine(next)
    ) {
      normalized.push(`${current} ${next}`);
      i += 2;
      continue;
    }

    normalized.push(current);
    i += 1;
  }
  return normalized;
}

/**
 * Converts ML Kit / Vision OCR text blocks into clean combined receipt lines,
 * including pairing two-column blocks (labels block + prices block).
 */
export function buildReceiptTextFromOcrBlocks(blocks: string[]): string {
  const blockLinesList = blocks
    .map((b) =>
      b
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !isNoiseLine(l))
    )
    .filter((lines) => lines.length > 0);

  const outputLines: string[] = [];
  let i = 0;

  while (i < blockLinesList.length) {
    const currentLines = blockLinesList[i];
    const nextLines = i + 1 < blockLinesList.length ? blockLinesList[i + 1] : null;

    const currentAllLabels =
      currentLines.length >= 2 &&
      currentLines.every((l) => !isPurePriceLine(l) && !extractTrailingPrice(l));
    const nextAllPrices =
      nextLines !== null &&
      nextLines.length === currentLines.length &&
      nextLines.every((l) => isPurePriceLine(l));

    if (currentAllLabels && nextAllPrices && nextLines) {
      for (let j = 0; j < currentLines.length; j++) {
        outputLines.push(`${currentLines[j]} ${nextLines[j]}`);
      }
      i += 2;
      continue;
    }

    outputLines.push(...currentLines);
    i += 1;
  }

  return pairSplitLines(outputLines).join('\n');
}

export function parseOcrBlocks(blocks: string[]): {
  rawText: string;
  parsed: ParsedReceiptResult;
} {
  const rawText = buildReceiptTextFromOcrBlocks(blocks);
  return {
    rawText,
    parsed: parseReceiptText(rawText),
  };
}

export function parseReceiptText(rawText: string): ParsedReceiptResult {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2);

  const lines = pairSplitLines(rawLines);

  const items: BillItem[] = [];
  let taxNominal = 0;
  let serviceNominal = 0;
  let extraFee = 0;
  let discountNominal = 0;
  let ignoredLines = 0;

  for (const line of lines) {
    if (isNoiseLine(line)) {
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

    if (
      /\b(ongkir|pengiriman|delivery|biaya kirim|aplikasi|platform|bungkus|takeaway|parkir)\b/.test(
        labelLower
      )
    ) {
      extraFee += extracted.amount;
      continue;
    }

    if (
      IGNORE_KEYWORDS.some(
        (kw) =>
          labelLower === kw ||
          labelLower.startsWith(`${kw} `) ||
          labelLower.includes('total')
      )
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
