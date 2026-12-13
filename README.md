# Patungin

Aplikasi mobile **Split Bill** yang cepat, adil, dan mudah digunakan untuk menghitung patungan makan, nongkrong, atau pesan antar bersama teman—langsung siap dibagikan ke WhatsApp.

Dibangun dengan **Expo (React Native)** dan **TypeScript** sehingga mendukung **Android** dan **iOS** dari satu codebase.

---

## Fitur Utama

- **Dua Mode Patungan:**
  - **Per Item Struk:** Pilih siapa saja yang memesan tiap menu (mendukung item yang dibagi beramai-ramai).
  - **Bagi Rata Cepat:** Masukkan total tagihan dan jumlah peserta untuk hasil instan.
- **Perhitungan Pajak, Service & Diskon Adil:** Mendukung PB1/PPN, service charge, ongkir, dan diskon (persen atau nominal) dengan pembagian **proporsional** atau **rata**, serta pembulatan presisi tanpa selisih.
- **Scan Foto Struk AI (Gemini) & Tempel Nota:** Foto struk dibaca otomatis oleh Gemini AI (menggunakan Gemini API Key gratis dari Google AI Studio yang disimpan lokal di perangkat) atau salin teks nota untuk mengekstrak item, qty, pajak, ongkir, dan diskon.
- **Pelacak Status Pembayaran:** Tandai peserta yang sudah **Lunas** atau **Belum** lengkap dengan progres dana terkumpul.
- **Rekening & E-Wallet Tersimpan:** Simpan nomor rekening bank atau e-wallet agar otomatis disertakan saat mengirim rincian ke WhatsApp.
- **100% Lokal & Tanpa Login:** Seluruh data disimpan secara lokal di perangkat pengguna (`AsyncStorage`).
- **Dukungan Update OTA:** Pembaruan fitur dan perbaikan bug dapat dikirim langsung melalui EAS Update tanpa harus selalu rilis ulang ke toko aplikasi.

---

## Tech Stack

- **Framework:** React Native + Expo SDK 58
- **Bahasa:** TypeScript
- **Penyimpanan Lokal:** `@react-native-async-storage/async-storage`
- **Media & Utilitas:** `expo-image-picker`, `expo-clipboard`, `expo-haptics`, `@expo/vector-icons`

---

## Cara Menjalankan

### 1. Instalasi
```bash
npm install
```

### 2. Jalankan di Mode Development
```bash
npx expo start
```
Scan QR code menggunakan aplikasi **Expo Go** di Android/iOS, atau tekan `a` untuk emulator Android / `i` untuk simulator iOS.

### 3. Typecheck & Unit Test
```bash
npm run typecheck
npm test
```

### 4. Build Produksi (Android & iOS)
Menggunakan **EAS Build**:
```bash
# Android (.aab untuk Google Play Store)
npm run build:aab

# Android (.apk untuk testing langsung)
npm run build:apk

# iOS (.ipa untuk App Store / TestFlight)
npm run build:ios

# Kirim Update OTA (perubahan UI/logika tanpa build ulang binary)
npm run ota:prod -- --message "Perbaikan dan pembaruan fitur"
```

---

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](LICENSE).
