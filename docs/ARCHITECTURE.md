# WONG MIT v2 - ARCHITECTURE

Baseline frontend produksi Sprint 3.6 `bde9c92`. WONG MIT berjalan sebagai SPA statis HTML, CSS, dan JavaScript native di [GitHub Pages](https://mitanbihulathfal.github.io/wongmit/). Firebase Authentication dan Cloud Firestore proyek `wongmit-app` menangani sesi dan data. Google Drive menyimpan PDF Pustaka Digital. Google Apps Script menjalankan AI Bridge dengan deployment tersendiri.

## Struktur dan modul

| Lokasi | Tanggung jawab |
|---|---|
| `index.html`, `assets/` | Shell aplikasi, stylesheet, logo, favicon, dan dependensi browser. |
| `js/app.js`, `auth.js`, `firebase-init.js`, `role-label.js` | Hash routing, tema, sesi, inisialisasi Firebase, dan label peran. Login username dinormalisasi menjadi alamat `@wongmit.local`. Profil `users/{uid}` menentukan status aktif dan peran. |
| `js/pages/dashboard.js`, `absensi.js`, `rekap.js`, `ekskul.js` | Dashboard, Akses Cepat, pengingat PR, absensi KBM, rekap, dan ekstrakurikuler. Dashboard memakai cache master dalam memori selama lima menit. |
| `js/pages/guru.js`, `siswa.js`, `kelas.js`, `mapel.js`, `gurumengajar.js` | Master guru, siswa, kelas, mata pelajaran, dan jadwal atau penugasan. |
| `js/pages/penilaian.js`, `pustaka.js` | Perangkat Ajar (`#penilaian`), acuan TP/CP, tahapan, nilai harian dan Rekap Siap RDM, serta katalog buku, publikasi, dan peninjauan. Pilihan acuan semester dan tampilan katalog disimpan di browser. |
| `js/pages/pengaturan.js`, `akun.js` | Pengaturan sekolah, akademik dan sistem, kenaikan/kelulusan, snapshot JSON, serta profil akun. `app.js` mendengarkan perubahan pengaturan sistem dan sekolah. |
| `js/pages/setup-guide.js` | Panduan Penyiapan di Pengaturan, indikator dari pengaturan yang telah dimuat, serta checklist lokal per UID. |
| `js/pages/academic-calendar.js`, `js/academic-calendar.js` | Kalender Akademik, validasi dan impor CSV, template SKB resmi, serta proyeksi kegiatan berlangsung dan terdekat. |
| `js/export-layout.js`, `export-ui.js`, `pdf-export.js`, `print-utils.js` | Layout ekspor, status UI, kop dan footer PDF, serta fungsi cetak termasuk kartu CR80. |
| `js/teaching-export.js`, `teaching-plan-identity.js` | Proyeksi konten ajar tanpa nilai siswa, ekspor DOCX/PDF pribadi dan publikasi, serta pilihan acuan, kunci tautan bab, dan pengurutan item. |
| `firestore.rules`, `docs/` | Kebijakan akses data default-deny dan dokumentasi, termasuk arsip v1. |
| `gas-ai-bridge/` | `Code.gs` untuk generator, `Curriculum.gs` untuk kurasi, serta manifest Apps Script. Detail kontrak dan deployment ada di [dokumentasi bridge](../gas-ai-bridge/README.md). |

## Pemberitahuan dan aktivitas akun

- `js/notifications.js` membaca subkoleksi pribadi melalui satu listener badge per akun, yang juga memasok filter Belum Dibaca pada panel. Filter Semua dan Aktivitas memasang listener sepuluh entri selama panel terbuka. Halaman lengkap memakai cursor Firestore, 20 entri per halaman. Tautan membawa parameter kelas, mapel, bab, atau tanggal di hash aplikasi.
- `js/account-activity.js` menulis aktivitas sesudah login berhasil atau bersama aksi yang disimpan dalam batch/transaksi. Aksi Absensi, PR milik sendiri, dan tinjauan Pustaka menulis antrean tervalidasi Rules pada commit yang sama dengan sumbernya.
- `gas-ai-bridge/Notifications.gs` menggunakan clock trigger `runNotificationScheduler` dengan interval 15 menit, akun layanan, REST Firestore, dan FCM HTTP v1. Modul mempunyai jadwal, antrean, dan Script Properties sendiri. `doPost` AI Bridge tetap memakai jalur yang ada.
- Sejak hotfix `64c76d2`, pengingat absensi menampilkan daftar mapel per kelas dan mengirim kelas serta tanggal melalui tautan. Mapel Otomatis menentukan cakupan sesi berdasarkan penugasan akun.
- `js/device-push.js` mengelola izin dan ikatan perangkat per akun. `firebase-messaging-sw.js` berada di root aplikasi sehingga cakupannya sesuai dengan `/wongmit/` pada GitHub Pages. Data push hanya memuat pengenal ikatan dan pengenal pesan, sedangkan detail tampil setelah pengguna membuka aplikasi.
- Kebijakan retensi, langkah aktivasi, dan estimasi kuota tercatat di [Pemberitahuan dan aktivitas akun](NOTIFICATIONS.md).

## Kalender Akademik Sprint 3.5

- Pengaturan → Akademik memuat kalender saat panel dibuka. Transaksi simpan, hapus, dan impor memakai dokumen revisi yang sama. Transaksi impor membaca entri terbaru untuk melewati duplikat. Perubahan revisi selama pengecekan memicu pengulangan transaksi.
- Dashboard membaca kegiatan yang tanggal selesainya masih relevan. Kueri disimpan dalam cache lima menit menurut akun dan tanggal WIB. Kartu menampilkan kegiatan berlangsung dan terdekat. Klik kartu membuka popup baca-saja bagi semua akun dengan tahun ajaran, semester, libur mingguan, dan daftar kegiatan aktif yang diurutkan berdasarkan tanggal. Popup memakai cache kalender dan data akademik Dashboard yang tersedia.
- Panel pengaturan tahun ajaran, semester, dan libur mingguan tertutup secara bawaan dengan ringkasan yang tetap terlihat. Form yang dibuka mempertahankan aturan simpan Admin. Admin dan Kepala Madrasah mengelola entri kalender pada bagian terpisah.
- GAS memakai aturan kalender untuk pengingat mengajar dan absensi saja. Deteksi versi perubahan memakai pengaturan libur mingguan dan revisi kalender. Alur simpan Absensi Harian tetap mengikuti modul absensi.

## Panduan Penyiapan Sprint 3.6

- **Pengaturan → Panduan Penyiapan** tersedia untuk Admin dan Kepala Madrasah aktif dengan pengenalan peran akun seperti Kalender Akademik. Tautan ke pengelolaan akun guru dan Backup &amp; Restore ditampilkan kepada Admin. Kepala Madrasah mendapat instruksi peninjauan dan koordinasi dengan Admin sesuai hak akses pada halaman tujuan.
- Delapan tahapan mengikuti dependensi operasional dari identitas, periode akademik dan master data hingga jadwal, akses, sumber ajar, UAT, dan pemeliharaan. Progres menghitung konfirmasi manual yang bisa dicentang ulang saat konfigurasi berubah. Checklist disimpan di `localStorage` per UID dan browser, terpisah dari backup Firestore. Menghapus data situs menghapus checklist.
- Indikator otomatis membaca nama madrasah dan Kepala Madrasah serta format tahun ajaran dan semester dari hasil pembacaan Pengaturan yang sudah tersedia. Indikator menjelaskan kondisi field yang diperiksa. Kesesuaian periode, libur, logo, relasi master, jadwal, layanan, UAT, dan backup perlu diperiksa operator.
- Pergantian tab melalui hash di dalam Pengaturan memakai instans halaman yang sama. Panduan menambah nol Firestore read, write, delete, dan listener. Pengaturan tetap memuat tiga dokumen seperti biasa saat halaman dibuka. Tujuan tautan menjalankan pembacaan normal modulnya, misalnya Kalender Akademik saat tab Akademik dibuka.
- Evaluasi fitur baru yang membutuhkan konfigurasi operasional dan pemutakhiran tahapan sebelum rilis mengikuti [Pedoman kerja dan rilis](AI_RULES.md#pedoman-kerja-dan-rilis).

## Validasi jadwal Absensi Harian

- Pemilihan sesi baru mengikuti hari WIB, kelas, dan penugasan guru. Satu pengampu dapat memiliki beberapa mapel dalam satu sesi. ID tetap berbentuk `tanggal__kelas__subjectId` dengan `multi-` diikuti ID mapel terurut untuk sesi gabungan.
- Absensi Tersimpan membuka sesi historis secara eksplisit, termasuk Harian/Reguler. Revisi mempertahankan pengampu, mapel, dan waktu pembuatan, serta memperbarui identitas akun pencatat. Pemeriksaan jadwal frontend dijalankan sebelum simpan baru, dengan transaksi untuk memeriksa perubahan atau benturan pada ID sesi.

## Dependensi

- Browser memakai Firebase JS SDK 11.10.0, Tailwind CSS CDN, Plus Jakarta Sans, SheetJS 0.20.3, ExcelJS 4.4.0, jsPDF 2.5.2, dan AutoTable 3.8.4. DOCX 9.5.1 dan PDF.js 4.10.38 dimuat saat diperlukan.
- `package.json` dan `package-lock.json` menetapkan dependensi Firebase dan Rules Unit Testing untuk pengujian lokal. `tests/` berisi tes Firestore Emulator, sedangkan `gas-ai-bridge/tests/` mencakup tes Node untuk bridge dan kurasi dengan simulasi. Frontend produksi langsung memuat berkas statis tanpa tahap build atau dependensi npm saat runtime.

## AI Bridge dan sumber buku

- Frontend menetapkan URL web app produksi melalui `AI_ENDPOINT` di `js/pages/penilaian.js`. URL terkini tercatat di [dokumentasi endpoint produksi](../gas-ai-bridge/README.md#endpoint-produksi).
- `generate_tp_cp`, `generate_stages`, dan `get_arts_curriculum` menerima Firebase ID token di body POST. GAS memeriksa token, akun dan pencabutan sesi melalui Firebase Auth REST, lalu membaca profil dan katalog terkait memakai token pengguna melalui Firestore REST. Akses memerlukan akun aktif dengan peran yang diizinkan. Konfigurasi provider berada di Script Properties.
- Jalur teks mencoba provider yang dikonfigurasi dalam urutan Groq → OpenRouter → Gemini. Respons generator divalidasi sebelum diterima. Bila AI tahapan gagal, frontend dapat menawarkan draf lokal berlabel khusus dan menjaga suntingan guru. Permintaan TP/CP dari PDF mempertahankan sumber yang dipilih.
- **Tanpa Buku** memakai dataset `mi-2025.4` apabila ada kecocokan. Dataset menyimpan ringkasan CP per fase, edisi dan urutan materi per kelas/semester, serta metadata sumber. CP kurasi adalah ringkasan sumber resmi. Materi di luar kurasi menghasilkan draf yang perlu ditinjau guru.
- **Seni dan Budaya** memakai satu master mapel. Guru dapat memilih beberapa jenis seni dari katalog terautentikasi `get_arts_curriculum`. Setiap jenis memakai satu permintaan Generate TP/CP dan satu sumber sesuai jenis. Bridge memakai seluruh bab yang dipetakan untuk kelas, fase, dan semester. Ringkasan CP tetap mengikuti akhir fase. Hasil ditinjau dan disimpan per jenis.
- Di tab Bab & TP/CP, pemilih jenis seni mengatur bab, acuan aktif per semester, Tahapan, ekspor, dan pengajuan Pustaka untuk jenis yang sedang dibuka. Pilihan acuan disimpan per jenis di browser, dengan pilihan lama dan bab yang sudah tertaut sebagai acuan awal. Input Nilai dan Rekap Siap RDM tetap mencakup seluruh penilaian pada master mapel.
- **Upload PDF Lokal** mengekstrak teks di browser dengan PDF.js. Bridge menerima konteks teks hingga 45.000 karakter. **Pustaka Digital** mengirim ID entri katalog. Bridge mengambil metadata Drive, memvalidasi lokasi PDF dalam folder yang diizinkan, lalu mengirim lampiran hingga 18 MiB ke Gemini. Kedua mode PDF tetap memakai buku pilihan guru tanpa beralih ke mode Tanpa Buku. Firestore menyimpan teks hasil dan metadata, tanpa file PDF atau base64.
