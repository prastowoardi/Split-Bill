import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BillRecord, PaymentInfo, SplitMode } from '../types/bill';
import { COLORS } from '../theme/colors';
import { calculateSplit } from '../utils/splitCalculator';
import { formatDateShort, formatRupiah } from '../utils/formatters';
import { showConfirm } from '../utils/platformAlert';
import { OtaStatusInfo } from '../utils/otaUpdates';
import {
  pickReceiptFromCamera,
  pickReceiptFromGallery,
  PickedReceiptImage,
} from '../utils/receiptPicker';
import { BottomSheetModal } from '../components/BottomSheetModal';

interface Props {
  bills: BillRecord[];
  paymentMethods: PaymentInfo[];
  otaUpdateReady?: boolean;
  otaInfo: OtaStatusInfo;
  otaStatusMsg?: string | null;
  checkingOta?: boolean;
  onCheckOtaUpdate: () => void;
  onApplyOtaUpdate?: () => void;
  onCreateBill: (mode: SplitMode) => void;
  onStartFromReceipt: (picked: PickedReceiptImage) => void;
  onOpenBill: (bill: BillRecord) => void;
  onEditBill: (bill: BillRecord) => void;
  onDeleteBill: (id: string) => void;
  onOpenPayments: () => void;
  onOpenGeminiKey: () => void;
  hasGeminiKey: boolean;
}

export function HomeScreen({
  bills,
  paymentMethods,
  otaUpdateReady,
  otaInfo,
  otaStatusMsg,
  checkingOta,
  onCheckOtaUpdate,
  onApplyOtaUpdate,
  onCreateBill,
  onStartFromReceipt,
  onOpenBill,
  onEditBill,
  onDeleteBill,
  onOpenPayments,
  onOpenGeminiKey,
  hasGeminiKey,
}: Props) {
  const insets = useSafeAreaInsets();
  const [photoModalVisible, setPhotoModalVisible] = useState(false);

  const handleOpenReceiptPicker = async () => {
    if (Platform.OS === 'web') {
      const picked = await pickReceiptFromGallery();
      if (picked) onStartFromReceipt(picked);
      return;
    }
    setPhotoModalVisible(true);
  };

  const handlePickCamera = async () => {
    setPhotoModalVisible(false);
    const picked = await pickReceiptFromCamera();
    if (picked) onStartFromReceipt(picked);
  };

  const handlePickGallery = async () => {
    setPhotoModalVisible(false);
    const picked = await pickReceiptFromGallery();
    if (picked) onStartFromReceipt(picked);
  };

  const confirmDelete = (bill: BillRecord) => {
    showConfirm(
      'Hapus catatan ini?',
      `"${bill.title || 'Tanpa judul'}" akan dihapus dari perangkat.`,
      'Hapus',
      () => onDeleteBill(bill.id),
      true
    );
  };

  const renderHeader = () => (
    <View>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.brand}>Patungin</Text>
          <Text style={styles.subtitle}>Catat & bagi tagihan</Text>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity style={styles.accountBtn} onPress={onOpenGeminiKey}>
            <Ionicons
              name={hasGeminiKey ? 'sparkles' : 'key-outline'}
              size={15}
              color={hasGeminiKey ? COLORS.success : COLORS.text}
            />
            <Text style={styles.accountBtnText}>AI Key</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.accountBtn} onPress={onOpenPayments}>
            <Ionicons name="wallet-outline" size={16} color={COLORS.text} />
            <Text style={styles.accountBtnText}>
              Rekening{paymentMethods.length > 0 ? ` (${paymentMethods.length})` : ''}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {otaUpdateReady && onApplyOtaUpdate && (
        <TouchableOpacity style={styles.otaBanner} onPress={onApplyOtaUpdate}>
          <Ionicons name="cloud-download-outline" size={17} color={COLORS.primary} />
          <Text style={styles.otaBannerText}>
            Pembaruan tersedia. Tap untuk muat ulang aplikasi.
          </Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textSecondary} />
        </TouchableOpacity>
      )}

      {/* Primary Receipt Scan CTA + Manual Modes */}
      <TouchableOpacity
        style={styles.scanCtaBtn}
        activeOpacity={0.86}
        onPress={handleOpenReceiptPicker}
      >
        <View style={styles.scanIconWrap}>
          <Ionicons name="camera-outline" size={20} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.scanCtaTitle}>Scan Foto Struk</Text>
          <Text style={styles.scanCtaSub}>
            Ambil dari kamera atau galeri, otomatis isi item
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
      </TouchableOpacity>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.secondaryActionBtn}
          activeOpacity={0.86}
          onPress={() => onCreateBill('itemized')}
        >
          <Ionicons name="receipt-outline" size={17} color={COLORS.text} />
          <Text style={styles.secondaryActionText}>Bagi Per Item</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryActionBtn}
          activeOpacity={0.86}
          onPress={() => onCreateBill('equal')}
        >
          <Ionicons name="calculator-outline" size={17} color={COLORS.text} />
          <Text style={styles.secondaryActionText}>Bagi Rata</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.listHeaderRow}>
        <Text style={styles.sectionLabel}>Riwayat</Text>
        {bills.length > 0 && (
          <Text style={styles.countLabel}>{bills.length} catatan</Text>
        )}
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.emptyBox}>
      <Ionicons name="receipt-outline" size={28} color={COLORS.textMuted} />
      <Text style={styles.emptyTitle}>Belum ada catatan patungan</Text>
      <Text style={styles.emptyDesc}>
        Pilih Bagi Per Item untuk rincian struk, atau Bagi Rata untuk hitung cepat.
      </Text>
    </View>
  );

  const renderBillItem = ({ item, index }: { item: BillRecord; index: number }) => {
    const summary = calculateSplit(item);
    const totalPeople = item.participants.length;
    const allPaid = totalPeople > 0 && summary.paidCount === totalPeople;
    const isFirst = index === 0;
    const isLast = index === bills.length - 1;

    return (
      <TouchableOpacity
        style={[
          styles.billRow,
          isFirst && styles.billRowFirst,
          isLast && styles.billRowLast,
          !isLast && styles.billRowDivider,
        ]}
        activeOpacity={0.75}
        onPress={() => onOpenBill(item)}
      >
        <View style={styles.billRowMain}>
          <View style={{ flex: 1 }}>
            <Text style={styles.billTitle} numberOfLines={1}>
              {item.title || 'Patungan Tanpa Judul'}
            </Text>
            <Text style={styles.billMeta}>
              {formatDateShort(item.dateISO)} ·{' '}
              {item.mode === 'itemized' ? `${item.items.length} item` : 'Bagi rata'} ·{' '}
              {totalPeople} org
            </Text>
          </View>

          <View style={styles.billRight}>
            <Text style={styles.billTotal}>{formatRupiah(summary.grandTotal)}</Text>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: allPaid ? COLORS.success : COLORS.warning },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: allPaid ? COLORS.success : COLORS.textSecondary },
                ]}
              >
                {totalPeople === 0
                  ? 'Draft'
                  : allPaid
                    ? 'Lunas'
                    : `${summary.paidCount}/${totalPeople} lunas`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.billRowFooter}>
          <TouchableOpacity
            onPress={() => onEditBill(item)}
            style={styles.textAction}
            hitSlop={8}
          >
            <Ionicons name="pencil-outline" size={14} color={COLORS.textSecondary} />
            <Text style={styles.textActionLabel}>Ubah</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => confirmDelete(item)}
            style={styles.textAction}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
            <Text style={[styles.textActionLabel, { color: COLORS.danger }]}>Hapus</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const renderFooter = () => (
    <View style={styles.footerBox}>
      <View style={styles.footerTop}>
        <Text style={styles.versionText}>
          Patungin v{otaInfo.appVersion}
          {otaInfo.updateIdShort ? ` · OTA ${otaInfo.updateIdShort}` : ''}
          {otaInfo.channel ? ` (${otaInfo.channel})` : ''}
        </Text>
        <TouchableOpacity
          onPress={onCheckOtaUpdate}
          disabled={checkingOta}
          hitSlop={8}
        >
          <Text style={styles.checkUpdateText}>
            {checkingOta ? 'Mengecek...' : 'Cek pembaruan'}
          </Text>
        </TouchableOpacity>
      </View>
      {!!otaStatusMsg && (
        <Text style={styles.otaStatusText}>{otaStatusMsg}</Text>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <FlatList
        data={bills}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderFooter}
        renderItem={renderBillItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 16 },
        ]}
        showsVerticalScrollIndicator={false}
      />

      <BottomSheetModal
        visible={photoModalVisible}
        title="Ambil Foto Struk"
        subtitle="Pilih foto dari kamera atau galeri untuk langsung dibaca otomatis."
        onClose={() => setPhotoModalVisible(false)}
      >
        <View style={{ gap: 10 }}>
          <TouchableOpacity style={styles.photoOptionBtn} onPress={handlePickCamera}>
            <Ionicons name="camera-outline" size={20} color={COLORS.text} />
            <Text style={styles.photoOptionText}>Ambil Foto dari Kamera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.photoOptionBtn} onPress={handlePickGallery}>
            <Ionicons name="images-outline" size={20} color={COLORS.text} />
            <Text style={styles.photoOptionText}>Pilih dari Galeri</Text>
          </TouchableOpacity>
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  listContent: {
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 18,
  },
  brand: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  accountBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  otaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  otaBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  scanCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  scanIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCtaTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  scanCtaSub: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    marginTop: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 22,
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
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingVertical: 14,
    borderRadius: 12,
  },
  secondaryActionText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  countLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 34,
    paddingHorizontal: 22,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 10,
    marginBottom: 4,
  },
  emptyDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  billRow: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 15,
    paddingVertical: 14,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: COLORS.border,
  },
  billRowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  billRowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  billRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  billRowMain: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  billTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  billMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  billRight: {
    alignItems: 'flex-end',
  },
  billTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  billRowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 10,
  },
  textAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textActionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  footerBox: {
    marginTop: 22,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  footerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  versionText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  checkUpdateText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  otaStatusText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
});
