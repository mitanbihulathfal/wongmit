# WONG MIT v2 - ROADMAP

## Selesai — Migrasi dan rilis

- Migrasi dari Apps Script + Spreadsheet v1 ke Firebase Auth, Cloud Firestore (`wongmit-app`), dan [link produksi GitHub Pages](https://mitanbihulathfal.github.io/wongmit/) selesai.
- Modul inti sudah dirilis, termasuk Dashboard, Absensi, Rekap, master data, Ekstrakurikuler, Pustaka Digital, Perangkat Ajar dan nilai harian, PR, serta Pengaturan dan Akun. Ekspor, kartu CR80, tema gelap, watermark, dan backup/restore JSON tersedia sesuai cakupan masing-masing.
- Sprint 3.2 dan hotfix Pustaka serta Dashboard selesai pada baseline `f042bbb`. Pengguna mengonfirmasi hasil UAT produksi untuk fitur yang telah diuji. Rincian rilis ada di [Project Status](PROJECT_STATUS.md).
- Sprint 3.3 mengintegrasikan kurikulum Seni dan Budaya pada TP/CP, Tahapan, perangkat ajar, dan Pustaka Digital. Rilis frontend disetujui setelah UAT lokal. Rincian ada di [Project Status](PROJECT_STATUS.md).
- Sprint 3.4 selesai setelah rilis `781f0f7`, hotfix tautan Absensi `64c76d2`, dan konfirmasi UAT produksi oleh pengguna, termasuk push saat aplikasi ditutup.

## Fase aktif — Penggunaan, evaluasi, dan pemantauan

- Lanjutkan pemakaian WONG MIT dan evaluasi alur kerja bersama guru pada HP dan desktop. Prioritaskan stabilitas, keterbacaan, dan perbaikan gangguan yang ditemukan.
- Pantau kuota Firebase melalui Firestore Usage selama 3–7 hari sekolah normal dan bandingkan hasil aktual dengan estimasi audit. Gunakan catatan pemantauan GAS yang terjadwal sebagai konteks penggunaan pemberitahuan. [Pemberitahuan dan aktivitas akun](NOTIFICATIONS.md#perkiraan-kuota-tambahan)
- Rapikan sampul yang gagal dimuat serta file sumber katalog Drive bila diperlukan.
- Jaga dokumentasi, pengujian permanen, dan catatan rilis tetap sesuai dengan perubahan yang disetujui.

## Sprint 3.5 — Kalender Akademik & Hari Libur · Selesai

- Kalender akademik, template SKB 2027, impor CSV, popup Dashboard dan integrasi pengingat telah dirilis. Pengguna mengonfirmasi UAT produksi berhasil, termasuk hotfix `05115eb`. [Status rilis dan verifikasi](PROJECT_STATUS.md)

## Sprint 3.6 — Panduan Penyiapan dan Kesiapan Operasional WONG MIT · Selesai

- Panduan dirilis di Pengaturan untuk Admin dan Kepala Madrasah pada `bde9c92`. Operator mengonfirmasi UAT lokal dan produksi berhasil. Evaluasi konfigurasi operasional dan pemutakhiran panduan menjadi bagian dari persiapan rilis fitur berikutnya. [Status rilis](PROJECT_STATUS.md) · [Pedoman kerja dan rilis](AI_RULES.md#pedoman-kerja-dan-rilis)

## Backlog yang dipertahankan

- Tinjau filter tahun ajaran/semester dan paginasi untuk PR serta katalog buku ketika volume data membutuhkannya.
- Evaluasi UI `activityLogs` bila audit aktivitas dibutuhkan.
