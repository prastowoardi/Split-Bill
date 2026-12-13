import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { showAlert } from './platformAlert';

export interface PickedReceiptImage {
  uri: string;
  base64: string;
  mimeType: string;
}

export async function pickReceiptFromCamera(): Promise<PickedReceiptImage | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    showAlert('Izin diperlukan', 'Aktifkan izin kamera untuk memotret struk.');
    return null;
  }

  const result = await ImagePicker.launchCameraAsync({
    quality: 0.45,
    base64: true,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    base64: asset.base64 || '',
    mimeType: asset.mimeType || 'image/jpeg',
  };
}

export async function pickReceiptFromGallery(): Promise<PickedReceiptImage | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert('Izin diperlukan', 'Aktifkan izin galeri untuk memilih foto struk.');
      return null;
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    quality: 0.45,
    base64: true,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    base64: asset.base64 || '',
    mimeType: asset.mimeType || 'image/jpeg',
  };
}
