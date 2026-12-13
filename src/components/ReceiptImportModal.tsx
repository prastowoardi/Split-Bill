import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { ParsedReceiptResult, parseReceiptText } from '../utils/receiptParser';

const FORMAT_HINT = `2x Menu A 50.000
Menu B 25.000
PB1 10% 7.500
Diskon -10.000`;

interface Props {
  visible: boolean;
  initialText?: string;
  onClose: () => void;
  onImport: (result: ParsedReceiptResult) => void;
}

export function ReceiptImportModal({ visible, initialText = '', onClose, onImport }: Props) {
  const [text, setText] = useState(initialText);

  useEffect(() => {
    if (visible) {
      setText(initialText);
    }
  }, [visible, initialText]);

  const handleExtract = () => {
    const parsed = parseReceiptText(text);
    onImport(parsed);
    setText('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {initialText ? 'Periksa Hasil Scan Struk' : 'Tempel Teks Struk'}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.subtitle}>
            {initialText
              ? 'Cek apakah nama menu & harganya sudah sejajar dan benar, rapikan jika ada yang meleset, lalu tap Ekstrak Item.'
              : 'Salin teks nota dari GoFood, GrabFood, ShopeeFood, atau catatan, lalu tempel di sini. Item, pajak, ongkir & diskon otomatis terisi!'}
          </Text>

          <TextInput
            style={styles.textArea}
            multiline
            textAlignVertical="top"
            placeholder={FORMAT_HINT}
            placeholderTextColor={COLORS.textMuted}
            value={text}
            onChangeText={setText}
          />

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.extractBtn, !text.trim() && styles.extractBtnDisabled]}
              onPress={handleExtract}
              disabled={!text.trim()}
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.extractBtnText}>Ekstrak Item</Text>
            </TouchableOpacity>
          </View>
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
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
    marginBottom: 12,
    lineHeight: 19,
  },
  textArea: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 12,
    minHeight: 160,
    maxHeight: 240,
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  sampleBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  extractBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
  },
  extractBtnDisabled: {
    opacity: 0.45,
  },
  extractBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
