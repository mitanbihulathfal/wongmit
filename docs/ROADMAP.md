# WONG MIT v2 - ROADMAP

## Selesai — Migrasi dan rilis

- Migrasi dari Apps Script + Spreadsheet v1 ke Firebase Auth, Cloud Firestore (`wongmit-app`), dan [link produksi GitHub Pages](https://mitanbihulathfal.github.io/wongmit/) selesai.
- Modul inti sudah dirilis, termasuk Dashboard, Absensi, Rekap, master data, Ekstrakurikuler, Pustaka Digital, Perangkat Ajar dan nilai harian, PR, serta Pengaturan dan Akun. Ekspor, kartu CR80, tema gelap, watermark, dan backup/restore JSON tersedia sesuai cakupan masing-masing.
- Sprint 3.2 dan hotfix Pustaka serta Dashboard selesai pada baseline `f042bbb`. Pengguna mengonfirmasi hasil UAT produksi untuk fitur yang telah diuji. Rincian rilis ada di [Project Status](PROJECT_STATUS.md).
- Sprint 3.3 mengintegrasikan kurikulum Seni dan Budaya pada TP/CP, Tahapan, perangkat ajar, dan Pustaka Digital. Rilis frontend disetujui setelah UAT lokal. Rincian ada di [Project Status](PROJECT_STATUS.md#checkpoint-aktif--2-januari-2027).

## Fase aktif — Penggunaan dan pemeliharaan

- Evaluasi alur kerja guru pada HP dan desktop berdasarkan pemakaian nyata. Prioritaskan stabilitas, keterbacaan, dan perbaikan gangguan yang ditemukan.
- Rapikan sampul yang gagal dimuat serta file sumber katalog Drive bila diperlukan.
- Jaga dokumentasi, pengujian permanen, dan catatan rilis tetap sesuai dengan perubahan yang disetujui.

## Backlog yang dipertahankan

- Tinjau filter tahun ajaran/semester dan paginasi untuk PR serta katalog buku ketika volume data membutuhkannya.
- Evaluasi UI `activityLogs` bila audit aktivitas dibutuhkan.
