# WONG MIT v2 - ROADMAP

## Selesai — Migrasi dan rilis

- Migrasi dari Apps Script + Spreadsheet v1 ke Firebase Auth, Cloud Firestore (`wongmit-app`), dan [link produksi GitHub Pages](https://mitanbihulathfal.github.io/wongmit/) selesai.
- Modul inti sudah dirilis, termasuk Dashboard, Absensi, Rekap, master data, Ekstrakurikuler, Pustaka Digital, Perangkat Ajar dan nilai harian, PR, serta Pengaturan dan Akun. Ekspor, kartu CR80, tema gelap, watermark, dan backup/restore JSON tersedia sesuai cakupan masing-masing.
- Sprint 3.2 dan hotfix Pustaka serta Dashboard selesai pada baseline `f042bbb`. Pengguna mengonfirmasi hasil UAT produksi untuk fitur yang telah diuji. Rincian rilis ada di [Project Status](PROJECT_STATUS.md).
- Sprint 3.3 mengintegrasikan kurikulum Seni dan Budaya pada TP/CP, Tahapan, perangkat ajar, dan Pustaka Digital. Rilis frontend disetujui setelah UAT lokal. Rincian ada di [Project Status](PROJECT_STATUS.md).
- Sprint 3.4 selesai setelah rilis `781f0f7`, hotfix tautan Absensi `64c76d2`, dan konfirmasi UAT produksi oleh pengguna, termasuk push saat aplikasi ditutup.

## Fase aktif — Penggunaan dan pemeliharaan

- Pemantauan kuota Firestore dan GAS Sprint 3.4 terjadwal selama 3–7 hari kegiatan sekolah normal. Hasil aktual akan dibandingkan dengan estimasi audit. [Pemberitahuan dan aktivitas akun](NOTIFICATIONS.md#perkiraan-kuota-tambahan)

- Evaluasi alur kerja guru pada HP dan desktop berdasarkan pemakaian nyata. Prioritaskan stabilitas, keterbacaan, dan perbaikan gangguan yang ditemukan.
- Rapikan sampul yang gagal dimuat serta file sumber katalog Drive bila diperlukan.
- Jaga dokumentasi, pengujian permanen, dan catatan rilis tetap sesuai dengan perubahan yang disetujui.

## Sprint 3.5 — Kalender Akademik & Hari Libur

- Rencanakan pengelolaan kalender akademik dan hari libur, termasuk pengaruhnya pada jadwal dan pengingat absensi.

## Backlog yang dipertahankan

- Tinjau filter tahun ajaran/semester dan paginasi untuk PR serta katalog buku ketika volume data membutuhkannya.
- Evaluasi UI `activityLogs` bila audit aktivitas dibutuhkan.
