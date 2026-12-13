import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { COLORS } from '../theme/colors';
import { BottomSheetModal } from './BottomSheetModal';

interface Props {
  visible: boolean;
  currentKey: string;
  onClose: () => void;
  onSaveKey: (key: string) => void;
}

export function GeminiKeyModal({
  visible,
  currentKey,
  onClose,
  onSaveKey,
}: Props) {
  const [value, setValue] = useState(currentKey);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (visible) {
      setValue(currentKey);
    }
  }, [visible, currentKey]);

  const handlePaste = async () => {
    const text = await Clipboard.getStringAsync();
    if (text && text.trim()) {
      setValue(text.trim());
    }
  };

  const handleSave = () => {
    onSaveKey(value.trim());
    onClose();
  };

  const handleClear = () => {
    setValue('');
    onSaveKey('');
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Gemini API Key"
      subtitle="Dipakai untuk membaca foto struk otomatis lewat Gemini AI. Key hanya disimpan lokal di perangkat kamu."
      onClose={onClose}
    >
      <TouchableOpacity
        style={styles.linkBtn}
        onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}
      >
        <Ionicons name="open-outline" size={16} color={COLORS.text} />
        <Text style={styles.linkText}>Buat API Key gratis di Google AI Studio</Text>
      </TouchableOpacity>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Tempel AIza... di sini"
          placeholderTextColor={COLORS.textMuted}
          secureTextEntry={hidden}
          autoCapitalize="none"
          autoCorrect={false}
          value={value}
          onChangeText={setValue}
        />
        <TouchableOpacity onPress={handlePaste} style={styles.pasteChip} hitSlop={6}>
          <Text style={styles.pasteChipText}>Tempel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setHidden((v) => !v)}
          style={styles.eyeBtn}
          hitSlop={8}
        >
          <Ionicons
            name={hidden ? 'eye-outline' : 'eye-off-outline'}
            size={19}
            color={COLORS.textSecondary}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.actionsRow}>
        {!!currentKey && (
          <TouchableOpacity style={styles.clearBtn} onPress={handleClear}>
            <Text style={styles.clearBtnText}>Hapus</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.saveBtn, !value.trim() && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={!value.trim()}
        >
          <Text style={styles.saveBtnText}>Simpan Key</Text>
        </TouchableOpacity>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 12,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingLeft: 12,
    paddingRight: 6,
    marginBottom: 14,
    gap: 4,
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.text,
  },
  pasteChip: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  pasteChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  eyeBtn: {
    padding: 6,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  clearBtn: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 11,
    backgroundColor: COLORS.dangerSoft,
    justifyContent: 'center',
  },
  clearBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.4,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
