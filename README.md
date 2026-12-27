# WONG MIT v2

**WONG MIT** (*Website ONline Guru MI Tanbihul Athfal*) adalah aplikasi web manajemen sekolah dan aktivitas guru untuk **MIS Tanbihul Athfal** (Desa Tegalgubug Lor, Kecamatan Arjawinangun, Kabupaten Cirebon).

Versi 2 ini telah dimigrasikan dari Google Apps Script + Google Spreadsheet (v1) ke **Firebase Authentication, Cloud Firestore (`wongmit-app`), dan GitHub Pages** dengan arsitektur SPA (HTML, CSS, dan JavaScript Vanilla) tanpa memerlukan proses *build*.

**Link Produksi:** `https://mitanbihulathfal.github.io/wongmit/`

---

## Fitur Utama

- **Dashboard & Akses Cepat:** Ringkasan kehadiran harian, jadwal mengajar per kelas, menu *Akses Cepat*, *Buat PR*, dan monitoring *PR Hari Ini* (dengan cache memori 5 menit).
- **Absensi & Rekap:** Absensi harian KBM (termasuk mode guru pengganti dan tombol aksi bawah yang ringkas), rekap absensi dengan filter berjenjang (*cascading filter*), *sticky header* tabel, serta ekspor **Excel & PDF**.
- **Master Data:** Pengelolaan Data Guru (termasuk impor massal & cetak kartu identitas CR80 *WONG MIT CARD*), Data Siswa, Data Kelas, Mata Pelajaran, dan Jadwal Guru Mengajar.
- **Ekstrakurikuler:** Manajemen kegiatan ekstrakurikuler, multi-pembina (peran Guru Ekskul), daftar anggota, absensi, dan rekap ekskul.
- **Nilai Harian:** Pengelolaan bab & capaian (*assessmentChapters*), nilai per tahap (*assessmentScores*), generator tahapan berbantuan AI Gemini (via Apps Script bridge), dan catatan PR per tahap.
- **Pustaka Digital:** Katalog e-book PDF berbasis Google Drive (thumbnail sampul otomatis, pratinjau, layar penuh, unduh, dan impor JSON massal).
- **Pengaturan & Akun:** Konfigurasi identitas aplikasi/sekolah/akademik/sistem, toggle **watermark global**, **Pengaturan Akun** (kompresi foto profil), **Mode Gelap** (*iOS glassmorphism*), serta **Backup & Restore JSON**.

---

## Menjalankan Aplikasi

1. Buka `index.html` melalui server lokal statis (misalnya *Live Server* di VS Code pada `http://127.0.0.1:5500`) atau akses langsung melalui GitHub Pages.
2. Pada Firebase Authentication, pastikan provider **Email/Password** aktif dan domain GitHub Pages terdaftar di *Authorized domains*.
3. Login menggunakan **username** dan **password**. Aplikasi secara otomatis mengubah username menjadi format `username@wongmit.local` sebelum autentikasi.

---

## Konfigurasi & Keamanan

- Konfigurasi Firebase Web SDK untuk proyek `wongmit-app` berada di `js/firebase-init.js`.
- `FirebaseConfig.txt` dan folder referensi `_ref/` diabaikan oleh Git (`.gitignore`).
- **API Key** dibatasi di Google Cloud Console khusus untuk domain produksi `https://mitanbihulathfal.github.io/*` dan alamat uji lokal.
- Seluruh hak akses baca/tulis database dikendalikan oleh **`firestore.rules`** (default-deny).

---

## Dokumentasi

Dokumentasi teknis aktif berada di folder `docs/`:
- `AI_RULES.md` — Aturan pengembangan proyek
- `ARCHITECTURE.md` — Arsitektur, struktur file, dan dependensi CDN
- `FIRESTORE_SCHEMA.md` — Skema koleksi Firestore & ringkasan `firestore.rules`
- `PROJECT_STATUS.md` — Status progres & catatan teknis
- `ROADMAP.md` — Arah pengembangan jangka panjang
- `CHANGELOG.md` — Riwayat perubahan proyek

*(Dokumentasi historis v1 disimpan terpisah di `docs/archive-v1/`.)*