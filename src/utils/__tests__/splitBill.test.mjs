import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  allocateIntegersProportionally,
  buildWhatsAppShareText,
  calculateSplit,
} = require('../../../.test-dist/utils/splitCalculator.js');
const { parseReceiptText, parseOcrBlocks } = require('../../../.test-dist/utils/receiptParser.js');
const { parseGeminiReceiptJson } = require('../../../.test-dist/utils/geminiReceiptScanner.js');
const { createDefaultCharges } = require('../../../.test-dist/utils/formatters.js');

function makeBaseBill(overrides = {}) {
  return {
    id: 'bill_1',
    title: 'Makan Malam',
    dateISO: '2026-12-13T12:00:00.000Z',
    mode: 'itemized',
    equalTotalAmount: 0,
    participants: [
      { id: 'p1', name: 'Aku', color: '#0D9488', paid: true },
      { id: 'p2', name: 'Budi', color: '#2563EB', paid: false },
      { id: 'p3', name: 'Siti', color: '#D97706', paid: false },
    ],
    items: [],
    charges: createDefaultCharges(),
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

test('allocateIntegersProportionally sums exactly to totalAmount', () => {
  const shares = allocateIntegersProportionally(100000, [1, 1, 1]);
  assert.equal(shares.reduce((a, b) => a + b, 0), 100000);
  assert.deepEqual(shares, [33334, 33333, 33333]);
});

test('equal mode divides grand total with tax/discount exactly', () => {
  const bill = makeBaseBill({
    mode: 'equal',
    equalTotalAmount: 200000,
    charges: {
      ...createDefaultCharges(),
      taxMode: 'percent',
      taxPercent: 10,
      discountMode: 'nominal',
      discountNominal: 20000,
    },
  });

  const summary = calculateSplit(bill);
  assert.equal(summary.grandTotal, 200000);
  const sumPerPerson = summary.breakdowns.reduce((s, b) => s + b.totalDue, 0);
  assert.equal(sumPerPerson, summary.grandTotal);
  assert.equal(summary.paidCount, 1);
  assert.equal(summary.totalCollected, summary.breakdowns[0].totalDue);
});

test('itemized mode handles shared items, proportional tax, service, and discount cleanly', () => {
  const bill = makeBaseBill({
    items: [
      { id: 'i1', name: 'Ramen', unitPrice: 60000, qty: 1, participantIds: ['p1'] },
      { id: 'i2', name: 'Sushi', unitPrice: 40000, qty: 1, participantIds: ['p2'] },
      { id: 'i3', name: 'Gyoza', unitPrice: 30000, qty: 1, participantIds: ['p1', 'p2', 'p3'] },
    ],
    charges: {
      ...createDefaultCharges(),
      taxMode: 'percent',
      taxPercent: 10,
      serviceMode: 'percent',
      servicePercent: 5,
      discountMode: 'nominal',
      discountNominal: 13000,
      allocationMode: 'proportional',
    },
  });

  const summary = calculateSplit(bill);
  assert.equal(summary.itemsSubtotal, 130000);
  assert.equal(summary.taxAmount, 13000);
  assert.equal(summary.serviceAmount, 6500);
  assert.equal(summary.discountAmount, 13000);
  assert.equal(summary.grandTotal, 136500);

  const sumPeople = summary.breakdowns.reduce((s, b) => s + b.totalDue, 0);
  assert.equal(sumPeople, summary.grandTotal);
  assert.ok(summary.breakdowns[0].totalDue > summary.breakdowns[1].totalDue);
  assert.ok(summary.breakdowns[1].totalDue > summary.breakdowns[2].totalDue);
});

test('itemized mode tracks unassigned items without breaking total', () => {
  const bill = makeBaseBill({
    items: [
      { id: 'i1', name: 'Kopi', unitPrice: 25000, qty: 2, participantIds: ['p1'] },
      { id: 'i2', name: 'Croissant', unitPrice: 30000, qty: 1, participantIds: [] },
    ],
  });

  const summary = calculateSplit(bill);
  assert.equal(summary.itemsSubtotal, 80000);
  assert.equal(summary.assignedSubtotal, 50000);
  assert.equal(summary.unassignedSubtotal, 30000);
  assert.equal(summary.unassignedItemsCount, 1);
});

test('parseReceiptText extracts items, qty, tax, service, delivery fee, and discount', () => {
  const raw = `
    2x Ramen Shoyu 96.000
    Es Ocha x3 Rp 36.000
    Subtotal 132.000
    PB1 10% 13.200
    Service 5% 6.600
    Ongkir 10.000
    Diskon Promo -15.000
    Grand Total 146.800
  `;
  const parsed = parseReceiptText(raw);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].name, 'Ramen Shoyu');
  assert.equal(parsed.items[0].qty, 2);
  assert.equal(parsed.items[0].unitPrice, 48000);
  assert.equal(parsed.items[1].name, 'Es Ocha');
  assert.equal(parsed.items[1].qty, 3);
  assert.equal(parsed.items[1].unitPrice, 12000);
  assert.equal(parsed.taxNominal, 13200);
  assert.equal(parsed.serviceNominal, 6600);
  assert.equal(parsed.extraFee, 10000);
  assert.equal(parsed.discountNominal, 15000);
});

test('buildWhatsAppShareText includes payment info and per-person breakdown', () => {
  const bill = makeBaseBill({
    mode: 'equal',
    equalTotalAmount: 90000,
    paymentInfo: {
      id: 'pay1',
      label: 'BCA',
      accountNumber: '1234567890',
      accountName: 'Budi',
    },
  });
  const summary = calculateSplit(bill);
  const text = buildWhatsAppShareText(bill, summary);
  assert.match(text, /Order: Makan Malam/);
  assert.match(text, /Rp 90\.000/);
  assert.match(text, /BCA: \*1234567890\* a\.n Budi/);
  assert.match(text, /Aku.*Rp 30\.000\* ✅ Lunas/);
});

test('parseOcrBlocks pairs split lines and two-column receipt OCR blocks', () => {
  const blocks = [
    '2x Kopi Susu\nRoti Bakar\nPB1 10%',
    '44.000\n22.000\n6.600',
    'Diskon Promo\n-10.000',
  ];
  const { parsed } = parseOcrBlocks(blocks);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].name, 'Kopi Susu');
  assert.equal(parsed.items[0].qty, 2);
  assert.equal(parsed.items[0].unitPrice, 22000);
  assert.equal(parsed.items[1].name, 'Roti Bakar');
  assert.equal(parsed.items[1].unitPrice, 22000);
  assert.equal(parsed.taxNominal, 6600);
  assert.equal(parsed.discountNominal, 10000);
});

test('parseReceiptText handles OCR O-as-zero, spaced thousands, and qty x unitPrice before total', () => {
  const raw = `
    Nasi Goreng Spesial 2 x 25.000 50 00O
    Es Teh Manis 8.000,-
    Total 58.000
  `;
  const parsed = parseReceiptText(raw);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].name, 'Nasi Goreng Spesial');
  assert.equal(parsed.items[0].qty, 2);
  assert.equal(parsed.items[0].unitPrice, 25000);
  assert.equal(parsed.items[1].name, 'Es Teh Manis');
  assert.equal(parsed.items[1].unitPrice, 8000);
});

test('parseGeminiReceiptJson parses JSON wrapped in markdown fences and validates fields', () => {
  const rawJson = `\`\`\`json
  {
    "title": "Kopi Kenangan",
    "items": [
      { "name": "Kopi Susu", "qty": 2, "unitPrice": 18000 },
      { "name": "Roti", "qty": 1, "unitPrice": "12.000" },
      { "name": "", "qty": 1, "unitPrice": 5000 }
    ],
    "taxNominal": 4800,
    "serviceNominal": 0,
    "extraFee": 2000,
    "discountNominal": 5000
  }
  \`\`\``;
  const res = parseGeminiReceiptJson(rawJson);
  assert.equal(res.title, 'Kopi Kenangan');
  assert.equal(res.parsed.items.length, 2);
  assert.equal(res.parsed.items[0].qty, 2);
  assert.equal(res.parsed.items[0].unitPrice, 18000);
  assert.equal(res.parsed.items[1].unitPrice, 12000);
  assert.equal(res.parsed.taxNominal, 4800);
  assert.equal(res.parsed.extraFee, 2000);
  assert.equal(res.parsed.discountNominal, 5000);
});

test('buildWhatsAppShareText filters to selected participant(s) when marked', () => {
  const bill = makeBaseBill({
    items: [
      { id: 'i1', name: 'Ramen', unitPrice: 60000, qty: 1, participantIds: ['p1'] },
      { id: 'i2', name: 'Sushi', unitPrice: 40000, qty: 1, participantIds: ['p2'] },
    ],
    charges: {
      ...createDefaultCharges(),
      taxMode: 'percent',
      taxPercent: 10,
    },
    paymentInfo: {
      id: 'pay1',
      label: 'BCA',
      accountNumber: '123456',
      accountName: 'Aku',
    },
  });
  const summary = calculateSplit(bill);

  // Single selected participant -> personal breakdown only
  const singleText = buildWhatsAppShareText(bill, summary, ['p2']);
  assert.match(singleText, /Tagihan: Makan Malam/);
  assert.match(singleText, /Budi/);
  assert.match(singleText, /Sushi/);
  assert.doesNotMatch(singleText, /Ramen/);
  assert.doesNotMatch(singleText, /Siti/);

  // Subset of 2 participants -> includes only marked members
  const subsetText = buildWhatsAppShareText(bill, summary, ['p1', 'p2']);
  assert.match(subsetText, /Total \(2 orang\)/);
  assert.match(subsetText, /Aku/);
  assert.match(subsetText, /Budi/);
  assert.doesNotMatch(subsetText, /Siti/);
});
