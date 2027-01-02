# WONG MIT v2 - PROJECT STATUS

## Sprint 3.6 · Panduan Penyiapan dan Kesiapan Operasional · Selesai

- Frontend `bde9c92` dirilis dari `main`. Workflow GitHub Pages berhasil dan lima aset publik dicocokkan dengan commit rilis. Operator mengonfirmasi UAT produksi pada rilis tersebut berhasil.
- Baseline `6acb3a1` mencakup hotfix Absensi Harian dan Rekap Sprint 3.5. Pengaturan kini memiliki Panduan Penyiapan untuk Admin dan Kepala Madrasah, dengan checklist lokal per akun dan indikator dari pembacaan Pengaturan yang sudah tersedia.
- Verifikasi lokal mencakup 336 tes Node dan Chrome dengan SDK Firebase tiruan pada lebar 320, 390, dan 1280 px dalam tema terang dan gelap. Uji browser mencakup hak akses, navigasi, checklist, indikator, alur Kalender Akademik, sesi gabungan Absensi dan Rekap, tab Penilaian, serta halaman Pemberitahuan.
- Operator mengonfirmasi seluruh UAT lokal berhasil dan menyetujui rilis frontend setelah penyempurnaan banner Panduan Penyiapan lulus verifikasi visual. [Cakupan dan dampak kuota](ARCHITECTURE.md#panduan-penyiapan-sprint-36)
- Verifikasi akhir di Chrome dengan data tiruan mencakup banner pada 320, 390, dan 1280 px dalam dua tema, grid empat kartu, hak akses, navigasi kembali, dan progres checklist.

## Hotfix Absensi Harian · Rilis frontend

- Pengguna mengonfirmasi UAT lokal hotfix Absensi dan menyetujui rilis frontend. Pengujian sebelum rilis mencakup Chrome dengan data sintetis pada lebar 320 dan 1280 px serta 17 tes regresi terkait kalender dan pemberitahuan.
- Hotfix Rekap `6acb3a1` mencocokkan mapel dari `subjectId` atau `subjectIds` sehingga sesi gabungan muncul pada filter mapel komponennya. Filter guru mengikuti `teacherId` tersimpan.

## Sprint 3.5 · Selesai

- Kalender tersedia melalui Pengaturan → Akademik dan kartu Dashboard. CRUD dan impor tersedia bagi Admin dan Kepala Madrasah. Akun aktif lainnya mempunyai akses baca.
- Pengguna menyetujui rilis frontend dari `main` dan mengonfirmasi bahwa Firestore Rules diterbitkan, indeks collection group `accountFeed.date` aktif, dan `Notifications.gs` disimpan di GAS tanpa error sintaks. Trigger `runNotificationScheduler` dihentikan sementara.
- Rilis awal `6cd1fdb` dan hotfix UI `05115eb` terbit dari `main`. Delapan aset rilis awal dan tiga aset hotfix dicocokkan dengan GitHub Pages. Hotfix membuka popup kalender baca-saja pada Dashboard dan meringkas form Akademik dalam panel lipat.
- Verifikasi sebelum rilis mencakup 334 tes Node, 18 skenario Firestore Emulator, uji REST emulator, dan delapan kombinasi Chrome dengan data tiruan. Hotfix diuji terpisah di Chrome pada lebar 320 dan 1280 px dalam tema terang dan gelap menggunakan data sintetis. Tes backend tidak diulang untuk hotfix UI.
- Pengguna mengonfirmasi UAT produksi Sprint 3.5 berhasil, termasuk hotfix `05115eb`, dan trigger `runNotificationScheduler` telah diaktifkan kembali setelah penghentian sementara saat rilis.
- Detail template dan CSV ada di [Skema Firestore](FIRESTORE_SCHEMA.md#kalender-akademik). Perilaku penjadwal, kuota, dan aktivasi ada di [Pemberitahuan](NOTIFICATIONS.md#kalender-akademik-sprint-35).

## Sprint 3.4 · Selesai

- Panel lonceng, badge, riwayat berhalaman, dan pengaturan notifikasi per browser tersedia di source utama. Riwayat menggabungkan pemberitahuan sistem dan aktivitas bermakna akun.
- GAS menjadwalkan pemberitahuan mengajar, absensi, PR, dan hasil tinjauan Pustaka. Service worker melayani push FCM di path aplikasi GitHub Pages.
- Audit akhir memakai hitungan Firestore untuk cakupan absensi, berbagi listener badge dengan panel Belum Dibaca, dan menutup listener global ketika sesi akun berubah. Perkiraan tambahan turun menjadi 3.500–8.000 read per hari pada asumsi sekolah yang sama.
- Frontend dirilis dari `main` di GitHub Pages. Pengguna mengonfirmasi API FCM, VAPID, akun layanan dan Script Properties sudah dikonfigurasi, `Notifications.gs` sudah disimpan di GAS, Firestore Rules sudah terbit, dan kedua indeks komposit `accountFeed` sudah berstatus Enabled.
- Frontend Sprint 3.4 dirilis melalui `781f0f7`. Hotfix `64c76d2` menyediakan satu tautan Absensi per kelas dan menyerahkan penentuan mapel gabungan ke Mapel Otomatis. Aset kedua rilis telah dicocokkan dengan GitHub Pages.
- Pengguna mengonfirmasi UAT produksi berhasil untuk pemberitahuan dan aktivitas akun, pengingat absensi individual, hotfix tautan absensi gabungan, dan push saat aplikasi ditutup.
- Pemantauan kuota produksi selama 3–7 hari kegiatan sekolah normal masih terjadwal. [Pemberitahuan dan aktivitas akun](NOTIFICATIONS.md) · [Roadmap](ROADMAP.md)

## Checkpoint sebelumnya — Sprint 3.3 · 2 Januari 2027

- **Sprint 3.3 · Integrasi Kurikulum Seni dan Budaya.** Pengguna menyetujui seluruh koreksi setelah UAT lokal. Frontend dirilis dari `main` di [GitHub Pages WONG MIT](https://mitanbihulathfal.github.io/wongmit/).
- Guru dapat memilih beberapa jenis seni. Bab ditentukan otomatis dari kurasi, dengan pratinjau, penyimpanan, acuan aktif, bab manual, dan publikasi yang terpisah per jenis. Persetujuan Pustaka memuat ulang Koleksi. Dropdown jenis seni dan aksi Daftar Bab disesuaikan untuk desktop dan HP.
- Verifikasi sebelumnya mencatat 317 tes Node dan 11 skenario Firestore Emulator lulus. Chrome lokal dengan data tiruan mencakup desktop 1264 px dan HP 320, 390, serta 430 px. Pemeriksaan ekspor sebelumnya mencakup dua DOCX dan dua PDF. Catatan ini merujuk pada pengujian lokal sebelum rilis.
- Frontend memakai [endpoint GAS produksi](../gas-ai-bridge/README.md#endpoint-produksi). Rilis frontend ini tidak memerlukan perubahan konfigurasi atau deployment GAS dan Firestore Rules.

## Checkpoint sebelumnya — 1 Januari 2027

- Baseline produksi `f042bbb` pada `main` di `mitanbihulathfal/wongmit`. Migrasi dari v1 ke Firebase Auth, Cloud Firestore (`wongmit-app`), dan [GitHub Pages di link utama](https://mitanbihulathfal.github.io/wongmit/) selesai.
- **Sprint 3.2 · `1b5cd2c`.** Acuan TP/CP per semester dipilih melalui Lihat / Edit TP/CP. Tampilan HP diringkas dan Input Nilai menampilkan P1, P2, dan seterusnya dengan keterangan serta pemilih pertemuan untuk pengisian massal. Pustaka menyatukan buku dengan perangkat ajar terbit, mendukung Square/List dan revisi dengan penggantian versi atomik.
- **Hotfix Pustaka · `1b5cd2c`.** Logo bawaan tersedia saat logo sekolah kosong atau gagal dimuat. Ekspor DOCX/PDF menggunakan cover A4 landscape, mencantumkan pengaju asli dan identitas Kepala Madrasah, serta menampilkan NIP dan tanda tangan bila tersedia. Footer HP merapikan tombol unduh, Edit, dan Hapus sesuai hak akses.
- **Hotfix Dashboard · `ef5c674` → `f042bbb`.** Perangkat Ajar (`#penilaian`) ditambahkan di dropdown sapaan dan bagian bawah Dashboard. Layout kartu persegi awal diganti kartu horizontal dua kolom di HP dan tiga kolom dengan keterangan di desktop. Aset Dashboard dan CSS pada GitHub Pages diverifikasi cocok dengan `f042bbb`.
- Pengguna mengonfirmasi Firestore Rules Sprint 3.2 sudah aktif pada proyek produksi. Pengguna juga menyatakan UAT pada link produksi berhasil untuk fitur yang telah diuji. Daftar skenario, role, dan perangkat UAT tidak dirinci.

## Fase aktif — Penggunaan, evaluasi, dan pemantauan

- Lanjutkan penggunaan dan evaluasi bersama guru. Tindak lanjuti masalah yang ditemukan, termasuk perapian sampul atau file katalog Drive bila diperlukan.
- Pantau kuota Firebase melalui Firestore Usage selama 3–7 hari sekolah normal. Catat pemakaian aktual untuk dibandingkan dengan estimasi audit. [Roadmap](ROADMAP.md#fase-aktif--penggunaan-evaluasi-dan-pemantauan)
- Lihat [Roadmap](ROADMAP.md) untuk backlog. Bukti historis staging, emulator, dan ekspor di bawah memiliki cakupan masing-masing.

## Riwayat checkpoint

| Checkpoint | Hasil yang tercatat |
|---|---|
| Sprint 3.2 · `1b5cd2c` | 280 tes Node, 10 skenario Firestore Emulator, 10 kombinasi Chrome dengan data contoh. PDF diperiksa dengan PDF.js, struktur DOCX melalui XML. |
| Sprint 3.1 · `6baef19` | Pemilik dapat mengedit acuan pribadi lama. Peninjauan terpisah menggunakan salinan `tp_library_`. Verifikasi historis mencakup 9 skenario emulator. Acuan rollback frontend saat itu `3c51c52`. Aktivasi Rules kemudian dikonfirmasi pada Sprint 3.2. |
| Sprint 3 · `3c51c52` | Rilis produksi v14 dan finalisasi kesiapan UAT. |
| Sprint 2.3 · 30–31 Desember 2026 | GAS staging v9, 277 tes Node, dan 10 kombinasi Chrome dengan data tiruan. Sampel dokumen dua semester dibuka di Word dan PDF.js. Tahapan mempertahankan ID kompatibel, dan tampilan membedakan draf lokal dari hasil provider. |
| Sprint 2.2 E · 30 Desember 2026 | GAS staging v8, 266 tes Node, dan kurasi `mi-2025.3` dengan 86 pasangan kelas/mapel dan 506 unit. Preview dapat diurutkan per semester. Simpan memeriksa tautan bab dan nilai, termasuk 0. |

Riwayat perubahan selengkapnya ada di [Changelog](CHANGELOG.md).
