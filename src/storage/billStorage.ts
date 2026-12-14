import AsyncStorage from '@react-native-async-storage/async-storage';
import { BillRecord, PaymentInfo } from '../types/bill';

const BILLS_KEY = '@patungin:bills_v1';
const SAVED_FRIENDS_KEY = '@patungin:friends_v1';
const PAYMENT_METHODS_KEY = '@patungin:payments_v1';
const GEMINI_KEY_STORAGE = '@patungin:gemini_api_key_v1';

export async function loadBills(): Promise<BillRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(BILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BillRecord[];
    return Array.isArray(parsed)
      ? parsed.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      : [];
  } catch {
    return [];
  }
}

export async function saveBill(bill: BillRecord): Promise<BillRecord[]> {
  const existing = await loadBills();
  const nextBill = { ...bill, updatedAt: new Date().toISOString() };
  const idx = existing.findIndex((b) => b.id === nextBill.id);
  const updated =
    idx >= 0
      ? existing.map((b) => (b.id === nextBill.id ? nextBill : b))
      : [nextBill, ...existing];
  await AsyncStorage.setItem(BILLS_KEY, JSON.stringify(updated));

  // Remember participant names for quick 1-tap reuse in future bills
  if (bill.participants.length > 0) {
    await rememberFriends(bill.participants.map((p) => p.name));
  }

  return updated.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export async function deleteBill(id: string): Promise<BillRecord[]> {
  const existing = await loadBills();
  const updated = existing.filter((b) => b.id !== id);
  await AsyncStorage.setItem(BILLS_KEY, JSON.stringify(updated));
  return updated;
}

export async function loadSavedFriends(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_FRIENDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function rememberFriends(names: string[]): Promise<string[]> {
  const existing = await loadSavedFriends();
  const seen = new Set(existing.map((n) => n.toLowerCase()));
  const merged = [...existing];
  for (const name of names) {
    const clean = name.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      merged.push(clean);
    }
  }
  const capped = merged.slice(0, 24);
  await AsyncStorage.setItem(SAVED_FRIENDS_KEY, JSON.stringify(capped));
  return capped;
}

export async function removeSavedFriend(name: string): Promise<string[]> {
  const existing = await loadSavedFriends();
  const target = name.trim().toLowerCase();
  const updated = existing.filter((n) => n.trim().toLowerCase() !== target);
  await AsyncStorage.setItem(SAVED_FRIENDS_KEY, JSON.stringify(updated));
  return updated;
}

export async function clearSavedFriends(): Promise<string[]> {
  await AsyncStorage.removeItem(SAVED_FRIENDS_KEY);
  return [];
}

export async function loadPaymentMethods(): Promise<PaymentInfo[]> {
  try {
    const raw = await AsyncStorage.getItem(PAYMENT_METHODS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PaymentInfo[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePaymentMethods(methods: PaymentInfo[]): Promise<PaymentInfo[]> {
  await AsyncStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(methods));
  return methods;
}

export async function loadGeminiApiKey(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(GEMINI_KEY_STORAGE);
    if (stored && stored.trim()) return stored.trim();
  } catch {
    // ignore storage read error
  }
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim() || '';
}

export async function saveGeminiApiKey(apiKey: string): Promise<string> {
  const clean = apiKey.trim();
  if (!clean) {
    await AsyncStorage.removeItem(GEMINI_KEY_STORAGE);
    return '';
  }
  await AsyncStorage.setItem(GEMINI_KEY_STORAGE, clean);
  return clean;
}
