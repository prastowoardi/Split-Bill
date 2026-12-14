import React, { useEffect, useState } from 'react';
import { BackHandler, View, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BillRecord, PaymentInfo, SplitMode } from './src/types/bill';
import {
  clearSavedFriends,
  deleteBill,
  loadBills,
  loadGeminiApiKey,
  loadPaymentMethods,
  loadSavedFriends,
  removeSavedFriend,
  saveBill,
  saveGeminiApiKey,
  savePaymentMethods,
} from './src/storage/billStorage';
import {
  createDefaultCharges,
  generateId,
} from './src/utils/formatters';
import { HomeScreen } from './src/screens/HomeScreen';
import { BillEditorScreen } from './src/screens/BillEditorScreen';
import { BillSummaryScreen } from './src/screens/BillSummaryScreen';
import { PaymentMethodsModal } from './src/components/PaymentMethodsModal';
import { GeminiKeyModal } from './src/components/GeminiKeyModal';
import { COLORS } from './src/theme/colors';
import { PickedReceiptImage } from './src/utils/receiptPicker';
import {
  applyOtaUpdate,
  checkAndFetchOtaUpdate,
  getOtaStatusInfo,
} from './src/utils/otaUpdates';

type ScreenRoute =
  | { name: 'home' }
  | { name: 'editor'; bill: BillRecord; initialReceiptAsset?: PickedReceiptImage }
  | { name: 'summary'; billId: string };

export default function App() {
  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [savedFriends, setSavedFriends] = useState<string[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentInfo[]>([]);
  const [route, setRoute] = useState<ScreenRoute>({ name: 'home' });
  const [paymentsModalVisible, setPaymentsModalVisible] = useState(false);
  const [geminiModalVisible, setGeminiModalVisible] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [otaUpdateReady, setOtaUpdateReady] = useState(false);
  const [otaStatusMsg, setOtaStatusMsg] = useState<string | null>(null);
  const [checkingOta, setCheckingOta] = useState(false);

  const otaInfo = getOtaStatusInfo();

  const runOtaCheck = async (manual = false) => {
    if (manual) {
      setCheckingOta(true);
      setOtaStatusMsg('Memeriksa pembaruan...');
    }
    const res = await checkAndFetchOtaUpdate();
    if (manual) setCheckingOta(false);

    if (res.updateReady) {
      setOtaUpdateReady(true);
      setOtaStatusMsg('Pembaruan siap diterapkan');
      return;
    }

    if (manual) {
      if (!res.supported) {
        setOtaStatusMsg('OTA belum aktif di build ini');
      } else if (res.error) {
        setOtaStatusMsg(`Gagal cek: ${res.error}`);
      } else {
        setOtaStatusMsg('Aplikasi sudah versi terbaru');
      }
    }
  };

  useEffect(() => {
    (async () => {
      const [loadedBills, loadedFriends, loadedPayments, loadedGeminiKey] = await Promise.all([
        loadBills(),
        loadSavedFriends(),
        loadPaymentMethods(),
        loadGeminiApiKey(),
      ]);
      setBills(loadedBills);
      setSavedFriends(loadedFriends);
      setPaymentMethods(loadedPayments);
      setGeminiApiKey(loadedGeminiKey);
      setLoading(false);
    })();

    runOtaCheck(false);
  }, []);

  // Android hardware back button handling
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route.name === 'editor' || route.name === 'summary') {
        setRoute({ name: 'home' });
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [route.name]);

  const refreshFriends = async () => {
    const friends = await loadSavedFriends();
    setSavedFriends(friends);
  };

  const handleCreateBill = (mode: SplitMode) => {
    const now = new Date().toISOString();
    const newBill: BillRecord = {
      id: generateId('bill'),
      title: '',
      dateISO: now,
      mode,
      equalTotalAmount: 0,
      participants: [],
      items: [],
      charges: createDefaultCharges(),
      paymentInfo: paymentMethods[0],
      updatedAt: now,
    };
    setRoute({ name: 'editor', bill: newBill });
  };

  const handleStartFromReceipt = (picked: PickedReceiptImage) => {
    const now = new Date().toISOString();
    const newBill: BillRecord = {
      id: generateId('bill'),
      title: '',
      dateISO: now,
      mode: 'itemized',
      equalTotalAmount: 0,
      participants: [],
      items: [],
      charges: createDefaultCharges(),
      receiptImageUri: picked.uri,
      paymentInfo: paymentMethods[0],
      updatedAt: now,
    };
    setRoute({ name: 'editor', bill: newBill, initialReceiptAsset: picked });
  };

  const handleSaveAndContinue = async (billToSave: BillRecord) => {
    const nextBills = await saveBill(billToSave);
    setBills(nextBills);
    await refreshFriends();
    setRoute({ name: 'summary', billId: billToSave.id });
  };

  const handleUpdateBill = async (updated: BillRecord) => {
    const nextBills = await saveBill(updated);
    setBills(nextBills);
  };

  const handleDeleteBill = async (id: string) => {
    const nextBills = await deleteBill(id);
    setBills(nextBills);
  };

  const handleSavePaymentMethods = async (methods: PaymentInfo[]) => {
    const saved = await savePaymentMethods(methods);
    setPaymentMethods(saved);
  };

  const handleSaveGeminiKey = async (key: string) => {
    const saved = await saveGeminiApiKey(key);
    setGeminiApiKey(saved);
  };

  const handleRemoveSavedFriend = async (name: string) => {
    const updated = await removeSavedFriend(name);
    setSavedFriends(updated);
  };

  const handleClearSavedFriends = async () => {
    const updated = await clearSavedFriends();
    setSavedFriends(updated);
  };

  const activeSummaryBill =
    route.name === 'summary'
      ? bills.find((b) => b.id === route.billId)
      : undefined;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {loading ? (
        <View style={styles.loadingScreen}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : route.name === 'editor' ? (
        <BillEditorScreen
          initialBill={route.bill}
          initialReceiptAsset={route.initialReceiptAsset}
          savedFriends={savedFriends}
          geminiApiKey={geminiApiKey}
          onOpenGeminiKey={() => setGeminiModalVisible(true)}
          onRemoveSavedFriend={handleRemoveSavedFriend}
          onClearSavedFriends={handleClearSavedFriends}
          onBack={() => setRoute({ name: 'home' })}
          onSaveAndContinue={handleSaveAndContinue}
        />
      ) : route.name === 'summary' && activeSummaryBill ? (
        <BillSummaryScreen
          bill={activeSummaryBill}
          paymentMethods={paymentMethods}
          onBack={() => setRoute({ name: 'home' })}
          onEdit={() => setRoute({ name: 'editor', bill: activeSummaryBill })}
          onUpdateBill={handleUpdateBill}
          onOpenPaymentsModal={() => setPaymentsModalVisible(true)}
        />
      ) : (
        <HomeScreen
          bills={bills}
          paymentMethods={paymentMethods}
          otaUpdateReady={otaUpdateReady}
          otaInfo={otaInfo}
          otaStatusMsg={otaStatusMsg}
          checkingOta={checkingOta}
          onCheckOtaUpdate={() => runOtaCheck(true)}
          onApplyOtaUpdate={applyOtaUpdate}
          onCreateBill={handleCreateBill}
          onStartFromReceipt={handleStartFromReceipt}
          onOpenBill={(b) => setRoute({ name: 'summary', billId: b.id })}
          onEditBill={(b) => setRoute({ name: 'editor', bill: b })}
          onDeleteBill={handleDeleteBill}
          onOpenPayments={() => setPaymentsModalVisible(true)}
          onOpenGeminiKey={() => setGeminiModalVisible(true)}
          hasGeminiKey={Boolean(geminiApiKey)}
        />
      )}

      <GeminiKeyModal
        visible={geminiModalVisible}
        currentKey={geminiApiKey}
        onClose={() => setGeminiModalVisible(false)}
        onSaveKey={handleSaveGeminiKey}
      />

      <PaymentMethodsModal
        visible={paymentsModalVisible}
        methods={paymentMethods}
        onClose={() => setPaymentsModalVisible(false)}
        onSaveMethods={handleSavePaymentMethods}
        onSelectMethod={
          route.name === 'summary' && activeSummaryBill
            ? (method) => {
                handleUpdateBill({ ...activeSummaryBill, paymentInfo: method });
              }
            : undefined
        }
      />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
