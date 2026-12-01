# GPS Tracker PWA — Chronos

## Isi konfigurasi Firebase
Buka `app.js`, lalu ganti:
- `ISI_API_KEY_DARI_FIREBASE`
- `ISI_MESSAGING_SENDER_ID`
- `ISI_APP_ID_DARI_FIREBASE`

Ambil dari Firebase Console > Project settings > General > Your apps > aplikasi Web.
`databaseURL` sudah diarahkan ke:
`https://gps-tracker-962db-default-rtdb.asia-southeast1.firebasedatabase.app`

Jangan memasukkan email/password ke source code. Login memakai akun Email/Password yang sudah dibuat di Firebase Authentication.

## Deploy gratis dengan GitHub Pages
1. Buat repository GitHub bernama `gps-tracker-pwa` dan pilih **Public** (GitHub Pages gratis untuk repository publik pada paket Free).
2. Upload semua isi folder ini ke root repository.
3. Buka Settings > Pages.
4. Pada Build and deployment pilih Deploy from a branch.
5. Pilih branch `main`, folder `/ (root)`, lalu Save.
6. Tunggu URL `https://USERNAME.github.io/gps-tracker-pwa/`.
7. Buka URL itu di Safari iPhone. HTTPS diperlukan untuk Geolocation dan Service Worker.

## Pasang di Home Screen iPhone
Safari > tombol Share > Add to Home Screen > Add.

## Pakai
1. Buka aplikasi, login dengan akun Firebase.
2. Izinkan Location Access. Untuk uji coba, pilih While Using the App dan aktifkan Precise Location.
3. Tekan Mulai tracking.
4. Biarkan halaman terbuka dan layar aktif ketika menguji pengiriman lokasi.
5. Dashboard peta dan riwayat akan muncul di halaman yang sama.

## Struktur database
trackers/CHRONOS_MIO_01/ownerUid
trackers/CHRONOS_MIO_01/current
trackers/CHRONOS_MIO_01/history/{push-id}

## Security Rules
Import isi `database.rules.json` ke Realtime Database > Rules > Publish.
Aturan ini mengikat tracker CHRONOS_MIO_01 ke UID akun pertama yang mendaftarkannya. Jangan gunakan public read/write.
Jika tracker sudah terdaftar ke UID lain, jangan menghapus ownerUid tanpa memastikan kepemilikan.

## Batasan iOS PWA
- Geolocation perlu HTTPS dan izin lokasi.
- Safari/iOS tidak menyediakan eksekusi web app terus-menerus di background seperti aplikasi native.
- Saat pindah aplikasi, layar terkunci, Safari ditutup, atau sistem menghemat baterai, watchPosition dan upload bisa berhenti/tertunda.
- Service worker di sini hanya cache shell; bukan background GPS uploader.
- PWA tidak cocok untuk pelacakan kendaraan 24 jam. Untuk itu gunakan aplikasi native dengan background location atau perangkat GPS tracker mandiri.

## Catatan
- Interval pengiriman 10 detik. Ubah `SEND_INTERVAL_MS` di app.js jika perlu.
- Riwayat di dashboard dibatasi 500 titik terakhir agar unduhan tidak membesar.
- Riwayat database tetap bertambah; lakukan pembersihan berkala secara manual.
- Firebase Web API key bukan password, tetapi keamanan data tetap ditentukan oleh Authentication dan Database Rules.
