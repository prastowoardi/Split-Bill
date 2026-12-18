import { BillRecord } from '../types/bill';

export function formatRupiah(amount: number, withPrefix = true): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = rounded < 0 ? '-' : '';
  return withPrefix ? `${sign}Rp ${formatted}` : `${sign}${formatted}`;
}

export function formatCompactInput(amount: number): string {
  if (!amount || Number.isNaN(amount)) return '';
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseCurrencyInput(text: string): number {
  const cleaned = text.replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  const parsed = parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function parseDecimalInput(text: string): number {
  const normalized = text.replace(',', '.').replace(/[^\d.]/g, '');
  const parts = normalized.split('.');
  const clean = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
  const parsed = parseFloat(clean);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export const AVATAR_COLORS = [
  '#27272A',
  '#1E40AF',
  '#0F766E',
  '#9A3412',
  '#6D28D9',
  '#15803D',
  '#BE185D',
  '#374151',
  '#B45309',
  '#0369A1',
];

export function pickAvatarColor(index: number): string {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const words = trimmed.split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function createDefaultCharges(): BillRecord['charges'] {
  return {
    taxMode: 'percent',
    taxPercent: 0,
    taxNominal: 0,
    serviceMode: 'percent',
    servicePercent: 0,
    serviceNominal: 0,
    discountMode: 'nominal',
    discountPercent: 0,
    discountNominal: 0,
    extraFee: 0,
    allocationMode: 'proportional',
    discountAllocationMode: 'proportional',
  };
}
