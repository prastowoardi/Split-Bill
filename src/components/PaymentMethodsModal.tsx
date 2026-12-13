import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PaymentInfo } from '../types/bill';
import { COLORS } from '../theme/colors';
import { generateId } from '../utils/formatters';

const QUICK_LABELS = ['BCA', 'Mandiri', 'BRI', 'BNI', 'SeaBank', 'GoPay', 'DANA', 'OVO', 'ShopeePay'];

interface Props {
  visible: boolean;
  methods: PaymentInfo[];
  onClose: () => void;
  onSaveMethods: (methods: PaymentInfo[]) => void;
  onSelectMethod?: (method: PaymentInfo) => void;
}

export function PaymentMethodsModal({
  visible,
  methods,
  onClose,
  onSaveMethods,
  onSelectMethod,
}: Props) {
  const [label, setLabel] = useState('BCA');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');

  const handleAdd = () => {
    const cleanLabel = label.trim() || 'Transfer';
    const cleanNumber = accountNumber.trim();
    if (!cleanNumber) return;

    const newMethod: PaymentInfo = {
      id: generateId('pay'),
      label: cleanLabel,
      accountNumber: cleanNumber,
      accountName: accountName.trim(),
    };
    const next = [newMethod, ...methods];
    onSaveMethods(next);
    setAccountNumber('');
    setAccountName('');
    if (onSelectMethod) {
      onSelectMethod(newMethod);
    }
  };

  const handleDelete = (id: string) => {
    onSaveMethods(methods.filter((m) => m.id !== id));
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Rekening & E-Wallet Saya</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <Ionicons name="close" size={22} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.subtitle}>
            Simpan nomor rekening atau e-wallet biar otomatis ikut saat kirim tagihan ke WhatsApp.
          </Text>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
            <Text style={styles.sectionLabel}>Pilih Bank / E-Wallet</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {QUICK_LABELS.map((item) => {
                const active = label.toLowerCase() === item.toLowerCase();
                return (
                  <TouchableOpacity
                    key={item}
                    onPress={() => setLabel(item)}
                    style={[styles.quickChip, active && styles.quickChipActive]}
                  >
                    <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.formCard}>
              <TextInput
                style={styles.input}
                placeholder="Nama Bank / E-Wallet (misal: BCA)"
                placeholderTextColor={COLORS.textMuted}
                value={label}
                onChangeText={setLabel}
              />
              <TextInput
                style={styles.input}
                placeholder="Nomor Rekening / No. HP E-Wallet"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="number-pad"
                value={accountNumber}
                onChangeText={setAccountNumber}
              />
              <TextInput
                style={styles.input}
                placeholder="Atas Nama (opsional)"
                placeholderTextColor={COLORS.textMuted}
                value={accountName}
                onChangeText={setAccountName}
              />
              <TouchableOpacity
                style={[styles.addBtn, !accountNumber.trim() && styles.addBtnDisabled]}
                onPress={handleAdd}
                disabled={!accountNumber.trim()}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.addBtnText}>Simpan Rekening</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionLabel, { marginTop: 16 }]}>
              Tersimpan ({methods.length})
            </Text>
            {methods.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>Belum ada rekening tersimpan.</Text>
              </View>
            ) : (
              methods.map((method) => (
                <View key={method.id} style={styles.savedRow}>
                  <TouchableOpacity
                    style={styles.savedInfo}
                    onPress={() => {
                      if (onSelectMethod) {
                        onSelectMethod(method);
                        onClose();
                      }
                    }}
                    disabled={!onSelectMethod}
                  >
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{method.label}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.accNumber}>{method.accountNumber}</Text>
                      {!!method.accountName && (
                        <Text style={styles.accName}>a.n {method.accountName}</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDelete(method.id)}
                    style={styles.deleteBtn}
                    hitSlop={10}
                  >
                    <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  closeBtn: {
    padding: 4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 14,
  },
  scroll: {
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
  chipRow: {
    marginBottom: 12,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  quickChipTextActive: {
    color: COLORS.primaryDark,
  },
  formCard: {
    backgroundColor: COLORS.bg,
    borderRadius: 16,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  addBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addBtnDisabled: {
    opacity: 0.45,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  emptyBox: {
    padding: 20,
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 14,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  savedInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  accNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  accName: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  deleteBtn: {
    padding: 6,
  },
});
