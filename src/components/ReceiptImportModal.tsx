import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { COLORS } from '../theme/colors';
import { ParsedReceiptResult, parseReceiptText } from '../utils/receiptParser';
import { BottomSheetModal } from './BottomSheetModal';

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

  const handlePaste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip && clip.trim()) {
      setText(clip.trim());
    }
  };

  const handleExtract = () => {
    const parsed = parseReceiptText(text);
    onImport(parsed);
    setText('');
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={initialText ? 'Periksa Hasil Scan Struk' : 'Tempel Teks Struk'}
      subtitle={
        initialText
          ? 'Cek apakah nama menu & harganya sudah sejajar, rapikan jika ada yang meleset, lalu tap Ekstrak Item.'
          : 'Salin teks nota dari aplikasi ojol atau catatan, lalu tempel di sini.'
      }
      onClose={onClose}
    >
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
        <TouchableOpacity style={styles.pasteBtn} onPress={handlePaste}>
          <Ionicons name="clipboard-outline" size={16} color={COLORS.text} />
          <Text style={styles.pasteBtnText}>Tempel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.extractBtn, !text.trim() && styles.extractBtnDisabled]}
          onPress={handleExtract}
          disabled={!text.trim()}
        >
          <Ionicons name="checkmark" size={18} color="#FFFFFF" />
          <Text style={styles.extractBtnText}>Ekstrak Item</Text>
        </TouchableOpacity>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  textArea: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 140,
    maxHeight: 200,
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 11,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  pasteBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  extractBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 11,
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
