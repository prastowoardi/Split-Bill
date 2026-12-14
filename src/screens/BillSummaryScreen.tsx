import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BillRecord, PaymentInfo } from '../types/bill';
import { COLORS } from '../theme/colors';
import {
  buildWhatsAppShareText,
  calculateSplit,
} from '../utils/splitCalculator';
import { formatDateShort, formatRupiah, getInitials } from '../utils/formatters';
import { showAlert } from '../utils/platformAlert';

interface Props {
  bill: BillRecord;
  paymentMethods: PaymentInfo[];
  onBack: () => void;
  onEdit: () => void;
  onUpdateBill: (updated: BillRecord) => void;
  onOpenPaymentsModal: () => void;
}

export function BillSummaryScreen({
  bill,
  paymentMethods,
  onBack,
  onEdit,
  onUpdateBill,
  onOpenPaymentsModal,
}: Props) {
  const insets = useSafeAreaInsets();
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [selectedShareIds, setSelectedShareIds] = useState<string[]>(() =>
    bill.participants.map((p) => p.id)
  );

  useEffect(() => {
    const validIds = new Set(bill.participants.map((p) => p.id));
    setSelectedShareIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length === 0 && bill.participants.length > 0 && prev.length === 0) {
        return bill.participants.map((p) => p.id);
      }
      return kept;
    });
  }, [bill.participants]);

  const summary = useMemo(() => calculateSplit(bill), [bill]);
  const shareText = useMemo(
    () => buildWhatsAppShareText(bill, summary, selectedShareIds),
    [bill, summary, selectedShareIds]
  );

  const togglePaid = (participantId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const updated: BillRecord = {
      ...bill,
      participants: bill.participants.map((p) =>
        p.id === participantId ? { ...p, paid: !p.paid } : p
      ),
    };
    onUpdateBill(updated);
  };

  const markAllPaid = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const allAlreadyPaid =
      bill.participants.length > 0 && bill.participants.every((p) => p.paid);
    const updated: BillRecord = {
      ...bill,
      participants: bill.participants.map((p) => ({
        ...p,
        paid: !allAlreadyPaid,
      })),
    };
    onUpdateBill(updated);
  };

  const selectPaymentMethod = (method?: PaymentInfo) => {
    Haptics.selectionAsync().catch(() => {});
    onUpdateBill({
      ...bill,
      paymentInfo: method,
    });
  };

  const toggleExpand = (participantId: string) => {
    setExpandedMap((prev) => ({
      ...prev,
      [participantId]: !prev[participantId],
    }));
  };

  const toggleShareSelect = (participantId: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedShareIds((prev) =>
      prev.includes(participantId)
        ? prev.filter((id) => id !== participantId)
        : [...prev, participantId]
    );
  };

  const selectAllForShare = () => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedShareIds(bill.participants.map((p) => p.id));
  };

  const selectUnpaidForShare = () => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedShareIds(
      bill.participants.filter((p) => !p.paid).map((p) => p.id)
    );
  };

  const clearShareSelection = () => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedShareIds([]);
  };

  const handleCopyAll = async () => {
    if (selectedShareIds.length === 0) {
      showAlert('Belum ada yang ditandai', 'Tandai minimal 1 peserta untuk disalin.');
      return;
    }
    await Clipboard.setStringAsync(shareText);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopiedJustNow(true);
    setTimeout(() => setCopiedJustNow(false), 2000);
  };

  const handleCopyPerson = async (participantId: string, name: string) => {
    const msg = buildWhatsAppShareText(bill, summary, [participantId]);
    await Clipboard.setStringAsync(msg);
    Haptics.selectionAsync().catch(() => {});
    showAlert('Tersalin', `Tagihan ${name} disalin ke clipboard.`);
  };

  const handleShare = async () => {
    if (selectedShareIds.length === 0) {
      showAlert('Belum ada yang ditandai', 'Tandai minimal 1 peserta untuk dikirim ke WhatsApp.');
      return;
    }
    try {
      await Share.share({
        message: shareText,
        title: bill.title || 'Rincian Patungan',
      });
    } catch {
      showAlert('Gagal membagikan', 'Salin teks terlebih dahulu.');
    }
  };

  const progressPercent =
    summary.grandTotal > 0
      ? Math.min(100, Math.round((summary.totalCollected / summary.grandTotal) * 100))
      : 0;
  const allPaid =
    bill.participants.length > 0 && summary.paidCount === bill.participants.length;

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={onBack} style={styles.iconBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {bill.title || 'Rincian Patungan'}
          </Text>
          <Text style={styles.headerSub}>{formatDateShort(bill.dateISO)}</Text>
        </View>
        <TouchableOpacity onPress={onEdit} style={styles.editBtn}>
          <Text style={styles.editBtnText}>Ubah</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Crisp Receipt Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryLabel}>Total Tagihan</Text>
              <Text style={styles.summaryAmount}>{formatRupiah(summary.grandTotal)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.markAllBtn, allPaid && styles.markAllBtnDone]}
              onPress={markAllPaid}
            >
              <Ionicons
                name={allPaid ? 'checkmark-done' : 'checkmark'}
                size={15}
                color={allPaid ? '#FFFFFF' : COLORS.text}
              />
              <Text style={[styles.markAllText, allPaid && styles.markAllTextDone]}>
                {allPaid ? 'Lunas semua' : 'Tandai lunas'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
          </View>

          <View style={styles.statsRow}>
            <Text style={styles.statText}>
              Terkumpul <Text style={styles.statBold}>{formatRupiah(summary.totalCollected)}</Text>
            </Text>
            <Text style={styles.statText}>
              Sisa <Text style={styles.statBold}>{formatRupiah(summary.totalRemaining)}</Text>
            </Text>
          </View>

          {bill.mode === 'itemized' && (
            <View style={styles.metaStrip}>
              <Text style={styles.metaText}>Subtotal {formatRupiah(summary.itemsSubtotal)}</Text>
              {summary.taxAmount > 0 && (
                <Text style={styles.metaText}>· Pajak {formatRupiah(summary.taxAmount)}</Text>
              )}
              {summary.serviceAmount > 0 && (
                <Text style={styles.metaText}>· Service {formatRupiah(summary.serviceAmount)}</Text>
              )}
              {summary.extraFeeAmount > 0 && (
                <Text style={styles.metaText}>· Lainnya {formatRupiah(summary.extraFeeAmount)}</Text>
              )}
              {summary.discountAmount > 0 && (
                <Text style={[styles.metaText, { color: COLORS.success }]}>
                  · Diskon -{formatRupiah(summary.discountAmount)}
                </Text>
              )}
            </View>
          )}
        </View>

        {summary.unassignedItemsCount > 0 && (
          <TouchableOpacity style={styles.warningRow} onPress={onEdit}>
            <Ionicons name="alert-circle-outline" size={18} color={COLORS.warning} />
            <Text style={styles.warningText}>
              {summary.unassignedItemsCount} item ({formatRupiah(summary.unassignedSubtotal)})
              belum dipilih pesertanya. Tap untuk lengkapi.
            </Text>
          </TouchableOpacity>
        )}

        {/* Payment Destination Selector */}
        <View style={styles.card}>
          <View style={styles.cardRowBetween}>
            <Text style={styles.cardTitle}>Rekening Tujuan</Text>
            <TouchableOpacity onPress={onOpenPaymentsModal}>
              <Text style={styles.manageLink}>Atur</Text>
            </TouchableOpacity>
          </View>

          {paymentMethods.length === 0 ? (
            <TouchableOpacity style={styles.addPayPrompt} onPress={onOpenPaymentsModal}>
              <Ionicons name="add" size={16} color={COLORS.textSecondary} />
              <Text style={styles.addPayPromptText}>
                Tambah nomor rekening atau e-wallet untuk info transfer
              </Text>
            </TouchableOpacity>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.payChip, !bill.paymentInfo && styles.payChipActive]}
                onPress={() => selectPaymentMethod(undefined)}
              >
                <Text style={[styles.payChipText, !bill.paymentInfo && styles.payChipTextActive]}>
                  Tidak dicantumkan
                </Text>
              </TouchableOpacity>
              {paymentMethods.map((m) => {
                const selected = bill.paymentInfo?.id === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.payChip, selected && styles.payChipActive]}
                    onPress={() => selectPaymentMethod(m)}
                  >
                    <Text style={[styles.payChipText, selected && styles.payChipTextActive]}>
                      {m.label} · {m.accountNumber}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Per Person Breakdown */}
        <View style={styles.listHeaderRow}>
          <Text style={styles.sectionTitle}>Rincian Peserta</Text>
          <Text style={styles.paidCounter}>
            {summary.paidCount}/{bill.participants.length} lunas
          </Text>
        </View>

        <View style={styles.shareFilterRow}>
          <Text style={styles.shareFilterLabel}>
            Kirim WA ({selectedShareIds.length}/{bill.participants.length}):
          </Text>
          <View style={styles.shareFilterChips}>
            <TouchableOpacity
              style={[
                styles.filterChip,
                selectedShareIds.length === bill.participants.length &&
                  bill.participants.length > 0 &&
                  styles.filterChipActive,
              ]}
              onPress={selectAllForShare}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selectedShareIds.length === bill.participants.length &&
                    bill.participants.length > 0 &&
                    styles.filterChipTextActive,
                ]}
              >
                Semua
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.filterChip}
              onPress={selectUnpaidForShare}
            >
              <Text style={styles.filterChipText}>Belum Lunas</Text>
            </TouchableOpacity>
            {selectedShareIds.length > 0 && (
              <TouchableOpacity
                style={styles.filterChip}
                onPress={clearShareSelection}
              >
                <Text style={styles.filterChipText}>Kosongkan</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.peopleGroup}>
          {summary.breakdowns.map((b, idx) => {
            const isExpanded = Boolean(expandedMap[b.participant.id]);
            const isSelectedForShare = selectedShareIds.includes(b.participant.id);
            const isLast = idx === summary.breakdowns.length - 1;
            const hasDetails =
              bill.mode === 'itemized' &&
              (b.items.length > 0 ||
                b.taxShare > 0 ||
                b.serviceShare > 0 ||
                b.extraFeeShare > 0 ||
                b.discountShare > 0);

            return (
              <View
                key={b.participant.id}
                style={[styles.personRow, !isLast && styles.personRowDivider]}
              >
                <View style={styles.personTop}>
                  <TouchableOpacity
                    onPress={() => toggleShareSelect(b.participant.id)}
                    style={styles.shareCheckbox}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={isSelectedForShare ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={isSelectedForShare ? COLORS.primary : COLORS.textMuted}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.personMainPress}
                    onPress={() => hasDetails && toggleExpand(b.participant.id)}
                    activeOpacity={hasDetails ? 0.7 : 1}
                  >
                    <View style={[styles.avatar, { backgroundColor: b.participant.color }]}>
                      <Text style={styles.avatarText}>
                        {getInitials(b.participant.name)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.personName}>{b.participant.name}</Text>
                        {hasDetails && (
                          <Ionicons
                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                            size={15}
                            color={COLORS.textMuted}
                          />
                        )}
                      </View>
                      <Text style={styles.personAmount}>{formatRupiah(b.totalDue)}</Text>
                    </View>
                  </TouchableOpacity>

                  <View style={styles.personActions}>
                    <TouchableOpacity
                      style={styles.copyMiniBtn}
                      onPress={() => handleCopyPerson(b.participant.id, b.participant.name)}
                      hitSlop={6}
                    >
                      <Ionicons name="copy-outline" size={15} color={COLORS.textSecondary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.paidToggleBtn,
                        b.participant.paid && styles.paidToggleBtnActive,
                      ]}
                      onPress={() => togglePaid(b.participant.id)}
                    >
                      <Text
                        style={[
                          styles.paidToggleText,
                          b.participant.paid && styles.paidToggleTextActive,
                        ]}
                      >
                        {b.participant.paid ? '✓ Lunas' : 'Belum'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {isExpanded && hasDetails && (
                  <View style={styles.detailBox}>
                    {b.items.map((item) => (
                      <View key={item.itemId} style={styles.detailRow}>
                        <Text style={styles.detailItemText}>
                          {item.qty}x {item.itemName}
                          {item.sharedWithCount > 1 ? ` (÷${item.sharedWithCount})` : ''}
                        </Text>
                        <Text style={styles.detailPriceText}>{formatRupiah(item.amount)}</Text>
                      </View>
                    ))}
                    {b.taxShare > 0 && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailExtraText}>Pajak</Text>
                        <Text style={styles.detailExtraText}>{formatRupiah(b.taxShare)}</Text>
                      </View>
                    )}
                    {b.serviceShare > 0 && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailExtraText}>Service</Text>
                        <Text style={styles.detailExtraText}>{formatRupiah(b.serviceShare)}</Text>
                      </View>
                    )}
                    {b.extraFeeShare > 0 && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailExtraText}>Lainnya</Text>
                        <Text style={styles.detailExtraText}>{formatRupiah(b.extraFeeShare)}</Text>
                      </View>
                    )}
                    {b.discountShare > 0 && (
                      <View style={styles.detailRow}>
                        <Text style={[styles.detailExtraText, { color: COLORS.success }]}>
                          Diskon
                        </Text>
                        <Text style={[styles.detailExtraText, { color: COLORS.success }]}>
                          -{formatRupiah(b.discountShare)}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Bottom Share Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TouchableOpacity
          style={[styles.copyBtn, selectedShareIds.length === 0 && styles.btnDisabled]}
          onPress={handleCopyAll}
        >
          <Ionicons
            name={copiedJustNow ? 'checkmark' : 'copy-outline'}
            size={17}
            color={COLORS.text}
          />
          <Text style={styles.copyBtnText}>
            {copiedJustNow ? 'Tersalin' : `Salin (${selectedShareIds.length})`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.shareBtn, selectedShareIds.length === 0 && styles.btnDisabled]}
          onPress={handleShare}
        >
          <Ionicons name="share-outline" size={18} color="#FFFFFF" />
          <Text style={styles.shareBtnText}>
            {selectedShareIds.length === 1
              ? `Kirim WA (${
                  bill.participants.find((p) => p.id === selectedShareIds[0])?.name || '1 org'
                })`
              : selectedShareIds.length === bill.participants.length
                ? 'Bagikan ke WhatsApp'
                : `Kirim WA (${selectedShareIds.length} org)`}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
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
  iconBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  headerSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  editBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  summaryAmount: {
    fontSize: 27,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  markAllBtnDone: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  markAllText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  markAllTextDone: {
    color: '#FFFFFF',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
    marginTop: 14,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.success,
    borderRadius: 999,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  statText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  statBold: {
    fontWeight: '700',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  manageLink: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  addPayPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  addPayPromptText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  payChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  payChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  payChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  payChipTextActive: {
    color: '#FFFFFF',
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  paidCounter: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  shareFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  shareFilterLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  shareFilterChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  shareCheckbox: {
    paddingRight: 2,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  peopleGroup: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  personRow: {
    padding: 14,
  },
  personRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  personTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  personMainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  personName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  personAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  personActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  copyMiniBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  paidToggleBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  paidToggleBtnActive: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  paidToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  paidToggleTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  detailBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 5,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailItemText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
  },
  detailPriceText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  detailExtraText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 11,
  },
  copyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 11,
  },
  shareBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
