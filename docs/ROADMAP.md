# WONG MIT v2 - ROADMAP

Versi : 2.0 (Firebase & GitHub Pages)
Status : ACTIVE
Last Update : Desember 2026

---

## FASE 1 — Stabilisasi & Migrasi v2 (SELESAI)
- Migrasi dari Google Apps Script + Spreadsheet (v1) ke Firebase Auth + Cloud Firestore (`wongmit-app`) + GitHub Pages.
- Modul inti: Dashboard, Absensi Harian, Rekap, Guru, Siswa, Kelas, Mapel, Guru Mengajar, Ekstrakurikuler, Nilai Harian (AI Gemini bridge), Pustaka Digital (146 buku), PR (`homeworks`), Pengaturan, dan Pengaturan Akun.
- UI/UX modern: Mode Gelap (iOS glassmorphism), watermark global, ekspor Excel/PDF (`jsPDF`), kartu identitas CR80, sticky slim topbar + auto-hide back-to-top, aksi bawah Absensi ramping, dan sticky header tabel Rekap.
- Pengamanan: API Key Restriction di Google Cloud Console & audit `firestore.rules` selesai.

---

## FASE 2 — Uji Coba Lapangan & Sinkronisasi Docs (BERJALAN)
- Uji coba 2–3 guru langsung di HP masing-masing (login, absensi, upload foto profil di `#akun`, Pustaka Digital, PR Hari Ini, Mode Gelap).
- Perbaikan manual 1–2 thumbnail cover Pustaka Digital yang gagal dimuat dari Google Drive.
- Sinkronisasi dokumentasi aktif di folder `docs/` (`AI_RULES.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `FIRESTORE_SCHEMA.md`, `CHANGELOG.md`, `ROADMAP.md`).

---

## FASE 3 — Migrasi E-Book & Rilis Link Utama (SELANJUTNYA)
- Merampungkan migrasi folder **BUKU PELAJARAN PDF** ke Google Drive sekolah dan merapikan file non-PDF.
- Migrasi hosting dari link uji sementara (`https://mitanbihulathfal.github.io/wongmit-v2/`) ke link produksi permanen (`https://mitanbihulathfal.github.io/wongmit/`):
  - Backup versi v1 ke branch `legacy-v1`.
  - Pasang cache-busting (`?v=2.0.0`) pada CSS/JS.
  - Bersihkan/cek Service Worker lama agar HP guru tidak terjebak cache v1.

---

## FASE 4 — Peningkatan Jangka Panjang (DITUNDA / BACKLOG)
- **Filter tahun ajaran/semester & paginasi** untuk koleksi `homeworks` dan `digitalBooks` (dikerjakan tahun ajaran berikutnya saat volume data sudah menumpuk).
- **Perluasan cakupan Backup JSON** di `pengaturan.js` agar ikut mencakup `assessmentChapters`, `assessmentScores`, `homeworks`, `digitalBooks`, dan `activityLogs`.
- Evaluasi integrasi UI untuk `activityLogs` jika audit aktivitas lanjutan dibutuhkan.
