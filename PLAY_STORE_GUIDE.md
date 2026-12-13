# Panduan Upload Patungin ke Google Play Store & App Store

Aplikasi **Patungin** sudah dikonfigurasi untuk Android (Play Store `.aab`), iOS (App Store `.ipa`), dan Web.

## 1. Build File `.aab` untuk Google Play Store

Cara termudah (cloud build, keystore dikelola aman oleh Expo):

```bash
cd SplitBillApp
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile production
```

Setelah selesai, download file `.aab` dari link dashboard EAS yang muncul.

### Opsi Build APK untuk Test di HP Android:
```bash
npx eas-cli@latest build --platform android --profile preview
```

### Opsi Build iOS (App Store) tanpa Xcode Lokal:
```bash
npx eas-cli@latest build --platform ios --profile production
```
*(Membutuhkan Apple Developer Account untuk distribusi ke App Store / TestFlight).*

---

## 1B. Setup & Kirim Update OTA (EAS Update)

Aplikasi sudah dilengkapi `expo-updates` (`runtimeVersion` berbasis `appVersion`) dan pengecekan update otomatis saat dibuka.

1. **Inisialisasi project EAS & konfigurasi URL update (cukup 1x sebelum build pertama):**
   ```bash
   npx eas-cli@latest login
   npm run ota:init
   ```
   Perintah ini otomatis mengisi `extra.eas.projectId` dan `updates.url` di `app.json`. Setelah itu baru jalankan `npm run build:aab` / `npm run build:ios`.

2. **Kirim Update OTA ke user yang sudah install:**
   ```bash
   # Kirim ke user Production (Play Store / App Store)
   npm run ota:prod -- --message "Perbaikan tampilan & perhitungan"

   # Kirim ke user Preview (APK internal)
   npm run ota:preview -- --message "Testing OTA preview"
   ```
   *(Catatan: Update OTA berlaku untuk perubahan JS/TS/aset. Jika menambah package native baru atau mengubah `app.json` native config, naikkan `version` di `app.json` lalu build ulang `.aab`/`.ipa`).*

---

## 2. Checklist Upload ke Google Play Console

1. **App Access & Data Safety:**
   - Aplikasi ini **100% offline / lokal di perangkat** (`AsyncStorage`), tidak mengirim data ke server eksternal, dan tidak memiliki sistem login.
   - Di bagian **Data Safety** Google Play Console: pilih bahwa aplikasi **tidak mengumpulkan atau membagikan data pengguna** ke pihak ketiga.
   - Jika diminta **Privacy Policy URL**, cantumkan halaman statis sederhana (misalnya GitHub Pages / Notion / website Anda) yang menjelaskan bahwa seluruh riwayat patungan, nama teman, dan nomor rekening disimpan hanya secara lokal di perangkat pengguna.

2. **App Details (Saran Metadata Play Store):**
   - **Nama Aplikasi:** `Patungin - Split Bill & Bagi Struk`
   - **Deskripsi Singkat:** `Hitung patungan makan & nongkrong cepat, bagi pajak & diskon adil, siap share ke WA.`
   - **Kategori:** Finance / Productivity
   - **Iklan:** Tidak mengandung iklan (*No, my app does not contain ads*).
   - **Target Audience:** Semua umur / 13+ (non-anak-anak).

3. **Aset Grafis yang Dibutuhkan Google Play Console:**
   - **App Icon (512×512 PNG):** Bisa resize dari `assets/icon.png`.
   - **Feature Graphic (1024×500 PNG):** Banner promo singkat.
   - **Screenshots:** Minimal 2–4 screenshot HP dari Home, Editor (Per Item), dan Hasil & Share WA.

4. **Upload Release:**
   - Di menu **Testing (Internal / Closed Testing)** atau **Production**, upload file `.aab` hasil build `eas build --platform android --profile production`.
   - Catatan akun Google Play Personal baru: Google mewajibkan **Closed Testing minimal 12 tester selama 14 hari** sebelum rilis ke Production.
