import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BillItem,
  BillRecord,
  Participant,
  SplitMode,
  ValueMode,
} from '../types/bill';
import { COLORS } from '../theme/colors';
import {
  formatCompactInput,
  formatRupiah,
  generateId,
  getInitials,
  parseCurrencyInput,
  parseDecimalInput,
  pickAvatarColor,
} from '../utils/formatters';
import { calculateSplit } from '../utils/splitCalculator';
import { ParsedReceiptResult } from '../utils/receiptParser';
import { ReceiptImportModal } from '../components/ReceiptImportModal';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { BottomSheetModal } from '../components/BottomSheetModal';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { showAlert, showConfirm } from '../utils/platformAlert';
import { scanReceiptWithGemini } from '../utils/geminiReceiptScanner';
import {
  pickReceiptFromCamera,
  pickReceiptFromGallery,
  PickedReceiptImage,
} from '../utils/receiptPicker';

interface Props {
  initialBill: BillRecord;
  initialReceiptAsset?: PickedReceiptImage;
  savedFriends: string[];
  geminiApiKey: string;
  onOpenGeminiKey: () => void;
  onRemoveSavedFriend: (name: string) => void;
  onClearSavedFriends: () => void;
  onBack: () => void;
  onSaveAndContinue: (bill: BillRecord) => void;
}

export function BillEditorScreen({
  initialBill,
  initialReceiptAsset,
  savedFriends,
  geminiApiKey,
  onOpenGeminiKey,
  onRemoveSavedFriend,
  onClearSavedFriends,
  onBack,
  onSaveAndContinue,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { keyboardHeight, keyboardVisible } = useKeyboardHeight();
  const [rootHeight, setRootHeight] = useState(0);
  const [bill, setBill] = useState<BillRecord>(initialBill);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [friendNameInput, setFriendNameInput] = useState('');
  const [manageSavedFriends, setManageSavedFriends] = useState(false);

  // Quick add item state
  const [itemName, setItemName] = useState('');
  const [itemPriceText, setItemPriceText] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [assignAllOnAdd, setAssignAllOnAdd] = useState(false);

  // Inline edit item state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemPriceText, setEditItemPriceText] = useState('');
  const [editItemQty, setEditItemQty] = useState(1);

  const [showCharges, setShowCharges] = useState(
    initialBill.charges.taxPercent > 0 ||
      initialBill.charges.taxNominal > 0 ||
      initialBill.charges.servicePercent > 0 ||
      initialBill.charges.serviceNominal > 0 ||
      initialBill.charges.discountNominal > 0 ||
      initialBill.charges.discountPercent > 0 ||
      initialBill.charges.extraFee > 0
  );

  const [importModalVisible, setImportModalVisible] = useState(false);
  const [previewModalVisible, setPreviewModalVisible] = useState(false);
  const [photoSourceModalVisible, setPhotoSourceModalVisible] = useState(false);
  const [scanningOcr, setScanningOcr] = useState(false);
  const [receiptBase64Data, setReceiptBase64Data] = useState<{
    base64: string;
    mimeType: string;
  } | null>(
    initialReceiptAsset?.base64
      ? { base64: initialReceiptAsset.base64, mimeType: initialReceiptAsset.mimeType }
      : null
  );
  const initialScanTriggeredRef = useRef(false);

  const summary = useMemo(() => calculateSplit(bill), [bill]);

  const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3000);
  };

  const hapticTap = () => {
    Haptics.selectionAsync().catch(() => {});
  };

  const setMode = (mode: SplitMode) => {
    hapticTap();
    setBill((prev) => ({ ...prev, mode }));
  };

  const addParticipant = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    const exists = bill.participants.some(
      (p) => p.name.toLowerCase() === clean.toLowerCase()
    );
    if (exists) {
      showToast(`"${clean}" sudah ada di daftar peserta.`, 'error');
      return;
    }
    hapticTap();
    const newPerson: Participant = {
      id: generateId('p'),
      name: clean,
      color: pickAvatarColor(bill.participants.length),
      paid: false,
    };
    setBill((prev) => ({
      ...prev,
      participants: [...prev.participants, newPerson],
    }));
    setFriendNameInput('');
  };

  const toggleSavedFriend = (name: string) => {
    hapticTap();
    const existing = bill.participants.find(
      (p) => p.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      removeParticipant(existing.id);
    } else {
      addParticipant(name);
    }
  };

  const removeParticipant = (participantId: string) => {
    hapticTap();
    setBill((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== participantId),
      items: prev.items.map((item) => ({
        ...item,
        participantIds: item.participantIds.filter((id) => id !== participantId),
      })),
    }));
  };

  const handleAddItem = () => {
    const cleanName = itemName.trim();
    const unitPrice = parseCurrencyInput(itemPriceText);
    if (!cleanName) {
      showToast('Isi nama menu terlebih dahulu.', 'error');
      return;
    }
    if (unitPrice <= 0) {
      showToast('Masukkan harga satuan lebih dari 0.', 'error');
      return;
    }

    hapticTap();
    const newItem: BillItem = {
      id: generateId('item'),
      name: cleanName,
      unitPrice,
      qty: Math.max(1, itemQty),
      participantIds: assignAllOnAdd ? bill.participants.map((p) => p.id) : [],
    };
    setBill((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));
    setItemName('');
    setItemPriceText('');
    setItemQty(1);
  };

  const startEditItem = (item: BillItem) => {
    setEditingItemId(item.id);
    setEditItemName(item.name);
    setEditItemPriceText(formatCompactInput(item.unitPrice));
    setEditItemQty(item.qty);
  };

  const saveEditItem = (itemId: string) => {
    const cleanName = editItemName.trim();
    const unitPrice = parseCurrencyInput(editItemPriceText);
    if (!cleanName || unitPrice <= 0) {
      showAlert('Data belum lengkap', 'Nama item dan harga harus diisi.');
      return;
    }
    hapticTap();
    setBill((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              name: cleanName,
              unitPrice,
              qty: Math.max(1, editItemQty),
            }
          : item
      ),
    }));
    setEditingItemId(null);
  };

  const toggleItemParticipant = (itemId: string, participantId: string) => {
    hapticTap();
    setBill((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.participantIds.includes(participantId);
        return {
          ...item,
          participantIds: exists
            ? item.participantIds.filter((id) => id !== participantId)
            : [...item.participantIds, participantId],
        };
      }),
    }));
  };

  const toggleAllParticipantsForItem = (itemId: string) => {
    if (bill.participants.length === 0) {
      showAlert('Belum ada peserta', 'Tambahkan minimal 1 peserta di atas terlebih dahulu.');
      return;
    }
    hapticTap();
    setBill((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const allSelected =
          prev.participants.length > 0 &&
          prev.participants.every((p) => item.participantIds.includes(p.id));
        return {
          ...item,
          participantIds: allSelected ? [] : prev.participants.map((p) => p.id),
        };
      }),
    }));
  };

  const deleteItem = (itemId: string) => {
    hapticTap();
    if (editingItemId === itemId) setEditingItemId(null);
    setBill((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== itemId),
    }));
  };

  const handleImportReceipt = (parsed: ParsedReceiptResult) => {
    if (parsed.items.length === 0 && parsed.taxNominal === 0 && parsed.discountNominal === 0) {
      showAlert(
        'Belum terbaca',
        'Pastikan tiap baris berisi nama item dan harga di akhir baris.'
      );
      return;
    }
    hapticTap();
    setBill((prev) => {
      const nextCharges = { ...prev.charges };
      if (parsed.taxNominal > 0) {
        nextCharges.taxMode = 'nominal';
        nextCharges.taxNominal = parsed.taxNominal;
      }
      if (parsed.serviceNominal > 0) {
        nextCharges.serviceMode = 'nominal';
        nextCharges.serviceNominal = parsed.serviceNominal;
      }
      if (parsed.extraFee > 0) {
        nextCharges.extraFee = parsed.extraFee;
      }
      if (parsed.discountNominal > 0) {
        nextCharges.discountMode = 'nominal';
        nextCharges.discountNominal = parsed.discountNominal;
      }
      return {
        ...prev,
        items: [...prev.items, ...parsed.items],
        charges: nextCharges,
      };
    });
    if (
      parsed.taxNominal > 0 ||
      parsed.serviceNominal > 0 ||
      parsed.extraFee > 0 ||
      parsed.discountNominal > 0
    ) {
      setShowCharges(true);
    }
    showToast(`${parsed.items.length} item berhasil ditambahkan.`, 'success');
  };

  const runGeminiScan = async (
    base64: string | null | undefined,
    mimeType: string,
    notifyMissingKey = true
  ) => {
    if (!geminiApiKey.trim()) {
      if (notifyMissingKey) {
        showConfirm(
          'Gemini API Key Belum Diisi',
          'Isi Gemini API Key gratis dari Google AI Studio untuk scan foto struk otomatis.',
          'Atur AI Key',
          onOpenGeminiKey
        );
      }
      return;
    }

    if (!base64) {
      showAlert(
        'Pilih Ulang Foto',
        'Tekan Foto Struk untuk memilih atau memotret ulang gambar agar bisa dipindai Gemini.'
      );
      return;
    }

    setScanningOcr(true);
    try {
      const res = await scanReceiptWithGemini(base64, mimeType, geminiApiKey);
      if (res.error) {
        showAlert('Gagal scan Gemini', res.error);
        return;
      }

      if (res.title) {
        setBill((prev) => (prev.title.trim() ? prev : { ...prev, title: res.title }));
      }

      if (
        res.parsed.items.length > 0 ||
        res.parsed.taxNominal > 0 ||
        res.parsed.serviceNominal > 0 ||
        res.parsed.extraFee > 0 ||
        res.parsed.discountNominal > 0
      ) {
        handleImportReceipt(res.parsed);
      } else {
        showAlert(
          'Struk tidak terbaca',
          'Gemini tidak menemukan daftar item pada foto tersebut. Coba foto lebih jelas.'
        );
      }
    } finally {
      setScanningOcr(false);
    }
  };

  const launchCameraReceipt = async () => {
    setPhotoSourceModalVisible(false);
    const picked = await pickReceiptFromCamera();
    if (!picked) return;
    setBill((prev) => ({ ...prev, receiptImageUri: picked.uri }));
    if (picked.base64) {
      setReceiptBase64Data({ base64: picked.base64, mimeType: picked.mimeType });
      await runGeminiScan(picked.base64, picked.mimeType, true);
    }
  };

  const launchGalleryReceipt = async () => {
    setPhotoSourceModalVisible(false);
    const picked = await pickReceiptFromGallery();
    if (!picked) return;
    setBill((prev) => ({ ...prev, receiptImageUri: picked.uri }));
    if (picked.base64) {
      setReceiptBase64Data({ base64: picked.base64, mimeType: picked.mimeType });
      await runGeminiScan(picked.base64, picked.mimeType, true);
    }
  };

  useEffect(() => {
    if (initialScanTriggeredRef.current) return;
    if (initialReceiptAsset?.base64) {
      initialScanTriggeredRef.current = true;
      runGeminiScan(initialReceiptAsset.base64, initialReceiptAsset.mimeType, true);
    }
  }, [initialReceiptAsset]);

  const pickReceiptImage = () => {
    if (Platform.OS === 'web') {
      launchGalleryReceipt();
      return;
    }
    setPhotoSourceModalVisible(true);
  };

  const updateChargeField = <K extends keyof BillRecord['charges']>(
    key: K,
    value: BillRecord['charges'][K]
  ) => {
    setBill((prev) => ({
      ...prev,
      charges: {
        ...prev.charges,
        [key]: value,
        ...(key === 'allocationMode' && prev.charges.discountAllocationMode === undefined
          ? { discountAllocationMode: prev.charges.allocationMode }
          : {}),
      },
    }));
  };

  const applyPresetTax = (percent: number) => {
    hapticTap();
    setBill((prev) => ({
      ...prev,
      charges: {
        ...prev.charges,
        taxMode: 'percent',
        taxPercent:
          prev.charges.taxMode === 'percent' && prev.charges.taxPercent === percent
            ? 0
            : percent,
      },
    }));
  };

  const applyPresetService = (percent: number) => {
    hapticTap();
    setBill((prev) => ({
      ...prev,
      charges: {
        ...prev.charges,
        serviceMode: 'percent',
        servicePercent:
          prev.charges.serviceMode === 'percent' && prev.charges.servicePercent === percent
            ? 0
            : percent,
      },
    }));
  };

  const handleContinue = () => {
    if (bill.participants.length === 0) {
      showAlert('Peserta kosong', 'Tambahkan minimal 1 peserta patungan.');
      return;
    }
    if (bill.mode === 'equal' && bill.equalTotalAmount <= 0) {
      showAlert('Total kosong', 'Masukkan total tagihan lebih dari Rp 0.');
      return;
    }
    if (bill.mode === 'itemized' && bill.items.length === 0) {
      showAlert('Item kosong', 'Tambahkan minimal 1 item menu.');
      return;
    }
    if (bill.mode === 'itemized' && summary.unassignedItemsCount > 0) {
      showConfirm(
        'Item belum dipilih orangnya',
        `Masih ada ${summary.unassignedItemsCount} item tanpa peserta. Tetap lanjut?`,
        'Lanjut',
        () => onSaveAndContinue(bill)
      );
      return;
    }
    onSaveAndContinue(bill);
  };

  const renderModeToggle = (
    current: ValueMode,
    onChange: (next: ValueMode) => void
  ) => (
    <View style={styles.unitToggle}>
      {(['percent', 'nominal'] as ValueMode[]).map((m) => (
        <TouchableOpacity
          key={m}
          onPress={() => onChange(m)}
          style={[styles.unitBtn, current === m && styles.unitBtnActive]}
        >
          <Text style={[styles.unitBtnText, current === m && styles.unitBtnTextActive]}>
            {m === 'percent' ? '%' : 'Rp'}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const perPersonEqual =
    bill.participants.length > 0
      ? Math.round(summary.grandTotal / bill.participants.length)
      : 0;

  const osResizedRoot =
    Platform.OS === 'android' &&
    keyboardVisible &&
    rootHeight > 0 &&
    windowHeight - rootHeight > 80;
  const androidExtraKeyboardPad =
    Platform.OS === 'android' && keyboardVisible && !osResizedRoot
      ? keyboardHeight
      : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingBottom: androidExtraKeyboardPad }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      onLayout={(e) => setRootHeight(e.nativeEvent.layout.height)}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={styles.modeSwitch}>
          <TouchableOpacity
            onPress={() => setMode('itemized')}
            style={[styles.modeTab, bill.mode === 'itemized' && styles.modeTabActive]}
          >
            <Text style={[styles.modeTabText, bill.mode === 'itemized' && styles.modeTabTextActive]}>
              Per Item
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setMode('equal')}
            style={[styles.modeTab, bill.mode === 'equal' && styles.modeTabActive]}
          >
            <Text style={[styles.modeTabText, bill.mode === 'equal' && styles.modeTabTextActive]}>
              Bagi Rata
            </Text>
          </TouchableOpacity>
        </View>
        <View style={{ width: 30 }} />
      </View>

      {/* Toast Banner */}
      {toast && (
        <View
          style={[
            styles.toastBanner,
            toast.tone === 'error' ? styles.toastError : styles.toastSuccess,
          ]}
        >
          <Ionicons
            name={toast.tone === 'error' ? 'alert-circle' : 'checkmark-circle'}
            size={16}
            color={toast.tone === 'error' ? COLORS.danger : COLORS.success}
          />
          <Text
            style={[
              styles.toastText,
              { color: toast.tone === 'error' ? COLORS.danger : COLORS.success },
            ]}
          >
            {toast.text}
          </Text>
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {/* Judul Acara */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Judul</Text>
          <TextInput
            style={styles.titleInput}
            placeholder="Contoh: Makan siang, Kopi sore"
            placeholderTextColor={COLORS.textMuted}
            value={bill.title}
            onChangeText={(title) => setBill((prev) => ({ ...prev, title }))}
          />
        </View>

        {/* Peserta */}
        <View style={styles.section}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionLabel}>Peserta</Text>
            <Text style={styles.countMeta}>{bill.participants.length} orang</Text>
          </View>

          <View style={styles.inlineInputRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Tambah nama peserta..."
              placeholderTextColor={COLORS.textMuted}
              value={friendNameInput}
              onChangeText={setFriendNameInput}
              returnKeyType="done"
              onSubmitEditing={() => addParticipant(friendNameInput)}
            />
            <TouchableOpacity
              style={[styles.plusBtn, !friendNameInput.trim() && styles.plusBtnDisabled]}
              onPress={() => addParticipant(friendNameInput)}
              disabled={!friendNameInput.trim()}
            >
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {savedFriends.length > 0 && (
            <View style={styles.savedFriendsWrap}>
              <View style={styles.savedHeaderRow}>
                <Text style={styles.microLabel}>Pernah ditambahkan:</Text>
                <View style={styles.savedHeaderActions}>
                  {manageSavedFriends && (
                    <TouchableOpacity
                      onPress={() => {
                        showConfirm(
                          'Hapus semua nama tersimpan?',
                          'Daftar nama teman yang pernah ditambahkan akan dikosongkan.',
                          'Hapus Semua',
                          () => {
                            onClearSavedFriends();
                            setManageSavedFriends(false);
                          },
                          true
                        );
                      }}
                      hitSlop={8}
                    >
                      <Text style={[styles.manageLink, { color: COLORS.danger }]}>
                        Hapus semua
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => setManageSavedFriends((v) => !v)}
                    hitSlop={8}
                  >
                    <Text style={styles.manageLink}>
                      {manageSavedFriends ? 'Selesai' : 'Hapus'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {savedFriends.map((name) => {
                  const selected = bill.participants.some(
                    (p) => p.name.toLowerCase() === name.toLowerCase()
                  );
                  return (
                    <TouchableOpacity
                      key={name}
                      onPress={() => {
                        if (manageSavedFriends) {
                          hapticTap();
                          onRemoveSavedFriend(name);
                        } else {
                          toggleSavedFriend(name);
                        }
                      }}
                      onLongPress={() => {
                        showConfirm(
                          `Hapus "${name}"?`,
                          'Nama ini akan dihapus dari daftar pernah ditambahkan.',
                          'Hapus',
                          () => onRemoveSavedFriend(name),
                          true
                        );
                      }}
                      style={[
                        styles.quickFriendChip,
                        selected && !manageSavedFriends && styles.quickFriendChipActive,
                        manageSavedFriends && styles.quickFriendChipDelete,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quickFriendText,
                          selected && !manageSavedFriends && styles.quickFriendTextActive,
                          manageSavedFriends && { color: COLORS.danger },
                        ]}
                      >
                        {manageSavedFriends
                          ? `× ${name}`
                          : selected
                            ? `✓ ${name}`
                            : `+ ${name}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {bill.participants.length > 0 && (
            <View style={styles.activePeopleWrap}>
              {bill.participants.map((p) => (
                <View key={p.id} style={styles.personChip}>
                  <View style={[styles.miniAvatar, { backgroundColor: p.color }]}>
                    <Text style={styles.miniAvatarText}>{getInitials(p.name)}</Text>
                  </View>
                  <Text style={styles.personChipName}>{p.name}</Text>
                  <TouchableOpacity onPress={() => removeParticipant(p.id)} hitSlop={8}>
                    <Ionicons name="close" size={15} color={COLORS.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Equal Mode Section */}
        {bill.mode === 'equal' ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Total Tagihan</Text>
            <View style={styles.bigMoneyWrap}>
              <Text style={styles.rpPrefix}>Rp</Text>
              <TextInput
                style={styles.bigMoneyInput}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={COLORS.textMuted}
                value={formatCompactInput(bill.equalTotalAmount)}
                onChangeText={(txt) =>
                  setBill((prev) => ({
                    ...prev,
                    equalTotalAmount: parseCurrencyInput(txt),
                  }))
                }
              />
            </View>

            <View style={styles.quickAmountsRow}>
              {[50000, 100000, 250000].map((val) => (
                <TouchableOpacity
                  key={val}
                  style={styles.quickAmountBtn}
                  onPress={() => {
                    hapticTap();
                    setBill((prev) => ({
                      ...prev,
                      equalTotalAmount: prev.equalTotalAmount + val,
                    }));
                  }}
                >
                  <Text style={styles.quickAmountText}>+{val / 1000}rb</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={styles.quickAmountReset}
                onPress={() => setBill((prev) => ({ ...prev, equalTotalAmount: 0 }))}
              >
                <Text style={styles.quickAmountResetText}>Reset</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.equalPreviewBox}>
              <Text style={styles.equalPreviewLabel}>
                Per orang ({bill.participants.length || 0} orang)
              </Text>
              <Text style={styles.equalPreviewAmount}>{formatRupiah(perPersonEqual)}</Text>
            </View>
          </View>
        ) : (
          /* Itemized Mode Section */
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>Daftar Item</Text>
              <View style={styles.inlineTools}>
                <TouchableOpacity style={styles.toolLink} onPress={pickReceiptImage}>
                  <Ionicons name="camera-outline" size={15} color={COLORS.text} />
                  <Text style={styles.toolLinkText}>
                    {bill.receiptImageUri ? 'Ganti Foto' : 'Foto Struk'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.toolLink}
                  onPress={() => setImportModalVisible(true)}
                >
                  <Ionicons name="document-text-outline" size={15} color={COLORS.text} />
                  <Text style={styles.toolLinkText}>Tempel Nota</Text>
                </TouchableOpacity>
              </View>
            </View>

            {scanningOcr && (
              <View style={styles.ocrLoadingBar}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.ocrLoadingText}>Membaca struk dengan Gemini AI...</Text>
              </View>
            )}

            {bill.receiptImageUri && (
              <View style={styles.receiptThumbBar}>
                <TouchableOpacity
                  style={styles.receiptThumbMain}
                  onPress={() => setPreviewModalVisible(true)}
                >
                  <Image source={{ uri: bill.receiptImageUri }} style={styles.receiptThumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.receiptThumbTitle}>Foto struk terlampir</Text>
                    <Text style={styles.receiptThumbSub}>Tap foto untuk perbesar</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.rescanBtn}
                  onPress={() =>
                    runGeminiScan(
                      receiptBase64Data?.base64,
                      receiptBase64Data?.mimeType || 'image/jpeg',
                      true
                    )
                  }
                  disabled={scanningOcr}
                >
                  <Ionicons name="sparkles-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.rescanBtnText}>Scan AI</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Add Item Form */}
            <View style={styles.addItemBox}>
              <TextInput
                style={styles.input}
                placeholder="Nama item"
                placeholderTextColor={COLORS.textMuted}
                value={itemName}
                onChangeText={setItemName}
              />
              <View style={styles.priceQtyRow}>
                <View style={[styles.input, styles.priceInputWrap]}>
                  <Text style={styles.priceRp}>Rp</Text>
                  <TextInput
                    style={styles.priceInput}
                    placeholder="Harga satuan"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="number-pad"
                    value={itemPriceText}
                    onChangeText={(txt) =>
                      setItemPriceText(formatCompactInput(parseCurrencyInput(txt)))
                    }
                  />
                </View>

                <View style={styles.qtyStepper}>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() => setItemQty((q) => Math.max(1, q - 1))}
                  >
                    <Ionicons name="remove" size={16} color={COLORS.text} />
                  </TouchableOpacity>
                  <Text style={styles.qtyText}>{itemQty}x</Text>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() => setItemQty((q) => q + 1)}
                  >
                    <Ionicons name="add" size={16} color={COLORS.text} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.addItemFooter}>
                <TouchableOpacity
                  style={styles.assignAllToggle}
                  onPress={() => setAssignAllOnAdd((v) => !v)}
                >
                  <Ionicons
                    name={assignAllOnAdd ? 'checkbox' : 'square-outline'}
                    size={17}
                    color={assignAllOnAdd ? COLORS.primary : COLORS.textSecondary}
                  />
                  <Text style={styles.assignAllText}>Pilih semua peserta</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.addItemBtn} onPress={handleAddItem}>
                  <Text style={styles.addItemBtnText}>+ Tambah</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Items List */}
            {bill.items.length === 0 ? (
              <Text style={styles.emptyItemsText}>
                Belum ada item ditambahkan.
              </Text>
            ) : (
              bill.items.map((item) => {
                const lineTotal = item.unitPrice * item.qty;
                const unassigned = item.participantIds.length === 0;
                const allSelected =
                  bill.participants.length > 0 &&
                  bill.participants.every((p) => item.participantIds.includes(p.id));
                const isEditing = editingItemId === item.id;

                return (
                  <View
                    key={item.id}
                    style={[styles.itemCard, unassigned && styles.itemCardWarning]}
                  >
                    {isEditing ? (
                      <View style={styles.editItemWrap}>
                        <TextInput
                          style={styles.input}
                          value={editItemName}
                          onChangeText={setEditItemName}
                          placeholder="Nama item"
                          placeholderTextColor={COLORS.textMuted}
                        />
                        <View style={styles.priceQtyRow}>
                          <View style={[styles.input, styles.priceInputWrap]}>
                            <Text style={styles.priceRp}>Rp</Text>
                            <TextInput
                              style={styles.priceInput}
                              keyboardType="number-pad"
                              value={editItemPriceText}
                              onChangeText={(txt) =>
                                setEditItemPriceText(formatCompactInput(parseCurrencyInput(txt)))
                              }
                            />
                          </View>
                          <View style={styles.qtyStepper}>
                            <TouchableOpacity
                              style={styles.qtyBtn}
                              onPress={() => setEditItemQty((q) => Math.max(1, q - 1))}
                            >
                              <Ionicons name="remove" size={16} color={COLORS.text} />
                            </TouchableOpacity>
                            <Text style={styles.qtyText}>{editItemQty}x</Text>
                            <TouchableOpacity
                              style={styles.qtyBtn}
                              onPress={() => setEditItemQty((q) => q + 1)}
                            >
                              <Ionicons name="add" size={16} color={COLORS.text} />
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={styles.editActionsRow}>
                          <TouchableOpacity
                            style={styles.cancelEditBtn}
                            onPress={() => setEditingItemId(null)}
                          >
                            <Text style={styles.cancelEditText}>Batal</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.saveEditBtn}
                            onPress={() => saveEditItem(item.id)}
                          >
                            <Text style={styles.saveEditText}>Simpan</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.itemTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>{item.name}</Text>
                          <Text style={styles.itemPriceDetail}>
                            {item.qty}x {formatRupiah(item.unitPrice)} ·{' '}
                            <Text style={styles.itemLineTotal}>{formatRupiah(lineTotal)}</Text>
                          </Text>
                        </View>

                        <View style={styles.itemActions}>
                          <TouchableOpacity
                            onPress={() => startEditItem(item)}
                            style={styles.miniIconBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="pencil-outline" size={15} color={COLORS.textSecondary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => deleteItem(item.id)}
                            style={styles.miniIconBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="trash-outline" size={15} color={COLORS.danger} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    <Text style={[styles.assignPrompt, unassigned && { color: COLORS.warning }]}>
                      {unassigned
                        ? 'Pilih peserta untuk item ini:'
                        : `${item.participantIds.length} peserta (${formatRupiah(
                            Math.round(lineTotal / item.participantIds.length)
                          )}/org)`}
                    </Text>

                    <View style={styles.itemPeopleRow}>
                      <TouchableOpacity
                        style={[styles.allChip, allSelected && styles.allChipActive]}
                        onPress={() => toggleAllParticipantsForItem(item.id)}
                      >
                        <Text
                          style={[styles.allChipText, allSelected && styles.allChipTextActive]}
                        >
                          Semua
                        </Text>
                      </TouchableOpacity>

                      {bill.participants.map((p) => {
                        const active = item.participantIds.includes(p.id);
                        return (
                          <TouchableOpacity
                            key={p.id}
                            onPress={() => toggleItemParticipant(item.id, p.id)}
                            style={[
                              styles.assignChip,
                              active && {
                                backgroundColor: p.color,
                                borderColor: p.color,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.assignChipText,
                                active && { color: '#FFFFFF', fontWeight: '700' },
                              ]}
                            >
                              {p.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* Pajak, Service, Ongkir & Diskon */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.collapseHeader}
            onPress={() => {
              const next = !showCharges;
              setShowCharges(next);
              if (next) {
                setTimeout(() => {
                  scrollViewRef.current?.scrollToEnd({ animated: true });
                }, 120);
              }
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Pajak, Service, Ongkir & Diskon</Text>
              <Text style={styles.collapseSub}>
                {summary.taxAmount +
                  summary.serviceAmount +
                  summary.extraFeeAmount +
                  summary.discountAmount ===
                0
                  ? 'Opsional'
                  : `Pajak ${formatRupiah(summary.taxAmount)} · Service ${formatRupiah(
                      summary.serviceAmount
                    )} · Diskon -${formatRupiah(summary.discountAmount)}`}
              </Text>
            </View>
            <Ionicons
              name={showCharges ? 'chevron-up' : 'chevron-down'}
              size={19}
              color={COLORS.textSecondary}
            />
          </TouchableOpacity>

          {showCharges && (
            <View style={styles.chargesBody}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {[
                  { label: 'PB1 10%', type: 'tax' as const, val: 10 },
                  { label: 'PPN 11%', type: 'tax' as const, val: 11 },
                  { label: 'Service 5%', type: 'service' as const, val: 5 },
                  { label: 'Service 10%', type: 'service' as const, val: 10 },
                ].map((preset) => {
                  const active =
                    preset.type === 'tax'
                      ? bill.charges.taxMode === 'percent' && bill.charges.taxPercent === preset.val
                      : bill.charges.serviceMode === 'percent' &&
                        bill.charges.servicePercent === preset.val;
                  return (
                    <TouchableOpacity
                      key={preset.label}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                      onPress={() =>
                        preset.type === 'tax'
                          ? applyPresetTax(preset.val)
                          : applyPresetService(preset.val)
                      }
                    >
                      <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.chargeRow}>
                <Text style={styles.chargeLabel}>Pajak / PB1</Text>
                <View style={styles.chargeControls}>
                  {renderModeToggle(bill.charges.taxMode, (m) =>
                    updateChargeField('taxMode', m)
                  )}
                  <TextInput
                    style={styles.chargeInput}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={COLORS.textMuted}
                    value={
                      bill.charges.taxMode === 'percent'
                        ? bill.charges.taxPercent
                          ? String(bill.charges.taxPercent)
                          : ''
                        : formatCompactInput(bill.charges.taxNominal)
                    }
                    onChangeText={(txt) => {
                      if (bill.charges.taxMode === 'percent') {
                        updateChargeField('taxPercent', parseDecimalInput(txt));
                      } else {
                        updateChargeField('taxNominal', parseCurrencyInput(txt));
                      }
                    }}
                  />
                </View>
              </View>

              <View style={styles.chargeRow}>
                <Text style={styles.chargeLabel}>Service Charge</Text>
                <View style={styles.chargeControls}>
                  {renderModeToggle(bill.charges.serviceMode, (m) =>
                    updateChargeField('serviceMode', m)
                  )}
                  <TextInput
                    style={styles.chargeInput}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={COLORS.textMuted}
                    value={
                      bill.charges.serviceMode === 'percent'
                        ? bill.charges.servicePercent
                          ? String(bill.charges.servicePercent)
                          : ''
                        : formatCompactInput(bill.charges.serviceNominal)
                    }
                    onChangeText={(txt) => {
                      if (bill.charges.serviceMode === 'percent') {
                        updateChargeField('servicePercent', parseDecimalInput(txt));
                      } else {
                        updateChargeField('serviceNominal', parseCurrencyInput(txt));
                      }
                    }}
                  />
                </View>
              </View>

              <View style={styles.chargeRow}>
                <Text style={styles.chargeLabel}>Ongkir / Lainnya (Rp)</Text>
                <View style={styles.chargeControls}>
                  <TextInput
                    style={styles.chargeInput}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor={COLORS.textMuted}
                    value={formatCompactInput(bill.charges.extraFee)}
                    onChangeText={(txt) =>
                      updateChargeField('extraFee', parseCurrencyInput(txt))
                    }
                  />
                </View>
              </View>

              <View style={styles.chargeRow}>
                <Text style={styles.chargeLabel}>Diskon / Promo</Text>
                <View style={styles.chargeControls}>
                  {renderModeToggle(bill.charges.discountMode, (m) =>
                    updateChargeField('discountMode', m)
                  )}
                  <TextInput
                    style={styles.chargeInput}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={COLORS.textMuted}
                    value={
                      bill.charges.discountMode === 'percent'
                        ? bill.charges.discountPercent
                          ? String(bill.charges.discountPercent)
                          : ''
                        : formatCompactInput(bill.charges.discountNominal)
                    }
                    onChangeText={(txt) => {
                      if (bill.charges.discountMode === 'percent') {
                        updateChargeField('discountPercent', parseDecimalInput(txt));
                      } else {
                        updateChargeField('discountNominal', parseCurrencyInput(txt));
                      }
                    }}
                  />
                </View>
              </View>

              {bill.mode === 'itemized' && (
                <View style={styles.allocationBox}>
                  {[
                    {
                      key: 'allocationMode' as const,
                      title: 'Pembagian biaya (pajak, service, ongkir):',
                      value: bill.charges.allocationMode,
                    },
                    {
                      key: 'discountAllocationMode' as const,
                      title: 'Pembagian diskon / promo:',
                      value:
                        bill.charges.discountAllocationMode ??
                        bill.charges.allocationMode,
                    },
                  ].map((group, idx) => (
                    <View
                      key={group.key}
                      style={idx > 0 ? styles.allocationGroupSpacing : undefined}
                    >
                      <Text style={styles.allocationTitle}>{group.title}</Text>
                      <View style={styles.allocationRow}>
                        {(
                          [
                            { mode: 'proportional', label: 'Proporsional' },
                            { mode: 'equal', label: 'Bagi Rata' },
                          ] as const
                        ).map((opt) => {
                          const active = group.value === opt.mode;
                          return (
                            <TouchableOpacity
                              key={opt.mode}
                              style={[styles.allocBtn, active && styles.allocBtnActive]}
                              onPress={() => updateChargeField(group.key, opt.mode)}
                            >
                              <Text
                                style={[
                                  styles.allocBtnText,
                                  active && styles.allocBtnTextActive,
                                ]}
                              >
                                {opt.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom Bar (hidden while typing so keyboard never squeezes forms) */}
      {!keyboardVisible && (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bottomLabel}>Total</Text>
            <Text style={styles.bottomTotal}>{formatRupiah(summary.grandTotal)}</Text>
            {bill.mode === 'itemized' && summary.unassignedItemsCount > 0 && (
              <Text style={styles.bottomWarning}>
                {summary.unassignedItemsCount} item belum dipilih pesertanya
              </Text>
            )}
          </View>
          <TouchableOpacity style={styles.continueBtn} onPress={handleContinue}>
            <Text style={styles.continueBtnText}>Hitung Hasil</Text>
            <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      <ReceiptImportModal
        visible={importModalVisible}
        onClose={() => setImportModalVisible(false)}
        onImport={handleImportReceipt}
      />
      <ReceiptPreviewModal
        visible={previewModalVisible}
        imageUri={bill.receiptImageUri}
        onClose={() => setPreviewModalVisible(false)}
        onRemoveImage={() => setBill((prev) => ({ ...prev, receiptImageUri: undefined }))}
      />

      <BottomSheetModal
        visible={photoSourceModalVisible}
        title="Pilih Foto Struk"
        subtitle="Foto akan otomatis dibaca oleh Gemini AI."
        onClose={() => setPhotoSourceModalVisible(false)}
      >
        <View style={{ gap: 10 }}>
          <TouchableOpacity style={styles.photoOptionBtn} onPress={launchCameraReceipt}>
            <Ionicons name="camera-outline" size={20} color={COLORS.text} />
            <Text style={styles.photoOptionText}>Ambil Foto dari Kamera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.photoOptionBtn} onPress={launchGalleryReceipt}>
            <Ionicons name="images-outline" size={20} color={COLORS.text} />
            <Text style={styles.photoOptionText}>Pilih dari Galeri</Text>
          </TouchableOpacity>
        </View>
      </BottomSheetModal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    padding: 4,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modeTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 7,
  },
  modeTabActive: {
    backgroundColor: COLORS.surface,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  modeTabTextActive: {
    color: COLORS.text,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  section: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  countMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  titleInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  inlineInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  plusBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnDisabled: {
    opacity: 0.4,
  },
  savedFriendsWrap: {
    marginTop: 12,
  },
  savedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  savedHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  manageLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  microLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  quickFriendChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  quickFriendChipDelete: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
  },
  quickFriendChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  quickFriendText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  quickFriendTextActive: {
    color: '#FFFFFF',
  },
  activePeopleWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  personChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingLeft: 5,
    paddingRight: 8,
    paddingVertical: 4,
  },
  miniAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  personChipName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  bigMoneyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rpPrefix: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginRight: 8,
  },
  bigMoneyInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  quickAmountsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  quickAmountBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickAmountText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  quickAmountReset: {
    paddingHorizontal: 14,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickAmountResetText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  equalPreviewBox: {
    marginTop: 12,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  equalPreviewLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  equalPreviewAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  inlineTools: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  toolLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  toolLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  receiptThumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  receiptThumbMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ocrLoadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  ocrLoadingText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  rescanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 8,
  },
  rescanBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  receiptThumb: {
    width: 38,
    height: 38,
    borderRadius: 6,
  },
  receiptThumbTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  receiptThumbSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  addItemBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
    marginBottom: 12,
  },
  priceQtyRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  priceInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 0,
    backgroundColor: COLORS.surface,
  },
  priceRp: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginRight: 6,
  },
  priceInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 9,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 4,
    height: 40,
  },
  qtyBtn: {
    padding: 6,
  },
  qtyText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    minWidth: 26,
    textAlign: 'center',
  },
  addItemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assignAllToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  assignAllText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  addItemBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  addItemBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyItemsText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
  itemCard: {
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  itemCardWarning: {
    borderColor: '#D97706',
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  itemPriceDetail: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  itemLineTotal: {
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniIconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editItemWrap: {
    gap: 8,
    marginBottom: 6,
  },
  editActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cancelEditBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cancelEditText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  saveEditBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  saveEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  assignPrompt: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 9,
    marginBottom: 6,
    fontWeight: '500',
  },
  itemPeopleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  allChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  allChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  allChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  allChipTextActive: {
    color: '#FFFFFF',
  },
  assignChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  assignChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  collapseSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: -4,
  },
  chargesBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  presetChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  chargeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  chargeLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    flex: 1,
  },
  chargeControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unitToggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 7,
    padding: 2,
  },
  unitBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 5,
  },
  unitBtnActive: {
    backgroundColor: COLORS.surface,
  },
  unitBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  unitBtnTextActive: {
    color: COLORS.text,
    fontWeight: '700',
  },
  chargeInput: {
    width: 96,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
    textAlign: 'right',
    color: COLORS.text,
  },
  allocationBox: {
    marginTop: 6,
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 10,
  },
  allocationGroupSpacing: {
    marginTop: 10,
  },
  allocationTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  allocationRow: {
    flexDirection: 'row',
    gap: 8,
  },
  allocBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  allocBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  allocBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  allocBtnTextActive: {
    color: '#FFFFFF',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  bottomLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  bottomTotal: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  bottomWarning: {
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '600',
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 11,
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  toastSuccess: {
    backgroundColor: COLORS.accentSoft,
    borderColor: '#BBF7D0',
  },
  toastError: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECACA',
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  photoOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  photoOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
});
