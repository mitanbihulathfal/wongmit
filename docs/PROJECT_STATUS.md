# WONG MIT v2 - PROJECT STATUS

## Checkpoint aktif 1 Januari 2027 — Sprint 3.2 · Rilis produksi

- Hotfix Dashboard menyempurnakan rilis `ef5c674`. Akses Cepat memakai kartu horizontal dua kolom di HP dan tata letak desktop tiga kolom dengan keterangan. Perangkat Ajar tetap tersedia di dropdown sapaan dan bagian bawah Dashboard.

- Target rilis frontend `mitanbihulathfal/wongmit` pada branch `main`. Acuan rollback frontend adalah `6baef1948513a37f76b0ea63d08da647d72cebe4`.
- Pengguna mengonfirmasi Firestore Rules Sprint 3.2 sudah aktif pada proyek produksi `wongmit-app` dan menyetujui hasil pengujian lokal. Rilis Git menyertakan salinan Rules yang sudah diuji.
- Hotfix Pustaka mencakup logo cadangan untuk kedua tata letak katalog serta cover dan kop unduhan, identitas guru pengaju asli dan tanda tangan Kepala Madrasah pada DOCX/PDF, serta footer modal yang ringkas di HP.

- Finalisasi visual Tab 1 merangkum Acuan TP/CP dan memindahkan pemilih acuan tiap semester ke panel Lihat / Edit TP/CP. Kelas dan Mapel sejajar pada HP. Tambah Bab Manual, Unduh, dan Ajukan tetap tersedia dalam satu baris.
- Cover vertikal Pustaka memakai identitas sekolah dan kelompok pada master Mapel. Ekspor pribadi dan Pustaka menempatkan cover A4 landscape sebelum kop dan isi akademik. Pustaka memakai `assets/logo-sekolah.png` ketika logo pengaturan kosong atau gagal dimuat.
- Pengujian finalisasi mencakup 10 kombinasi viewport/tema di Chrome dengan data contoh, 280 tes regresi Node, serta empat kombinasi ekspor pribadi/Pustaka dengan dan tanpa logo. PDF diperiksa dengan PDF.js dan DOCX melalui XML. Rendering Microsoft Word dan UAT produksi belum diperiksa.

- Basis produksi `6baef194`. Koleksi menampilkan buku dan salinan `tp_library_` yang disetujui, dengan pencarian dan filter bersama. Preferensi Square/List disimpan per pengguna di browser.
- Edit TP/CP dari Pustaka hanya menulis salinan revisi. Satu versi terbit memiliki satu slot revisi `<id>_rev`. Setelah penolakan, slot dapat dipakai kembali. `revisionOf` dan `previousVersion` menunjuk versi asal. `editedByUid` mencatat editor, sedangkan kepemilikan tetap pada pengaju. Peninjau menyetujui revisi dan menghapus versi asal dalam satu transaksi.
- Regresi Node 280/280. Firestore Emulator 1.23.0, JDK 25, proyek `demo-wongmit` lulus 10/10 skenario termasuk penolakan transaksi salah sasaran dan pemeriksaan nilai 0 serta tahapan pribadi. Chrome headless dengan data contoh lulus 10 kombinasi lebar layar dan tema (320, 360, 768, 1024, 1280 piksel). Sentuhan disimulasikan.
- Sampel PDF pribadi 15 halaman dan publikasi 14 halaman diperiksa dengan PDF.js. Struktur DOCX diperiksa melalui XML. Tampilan cetak fisik dan UAT produksi belum diverifikasi.

## Riwayat 1 Januari 2027 — Sprint 3.1 · Rilis produksi
- Target frontend `mitanbihulathfal/wongmit` pada branch `main`. Untuk rollback frontend, enam aset Pages diperiksa dan cocok dengan commit produksi sebelumnya `3c51c5218382a8ae57df0cd2df0feab60ddcec8b`.
- Publikasi Rules produksi `wongmit-app` melalui Firebase Console masih diperlukan karena Firebase CLI belum terautentikasi. Sebelum memilih **Publish**, catat versi atau waktu publikasi aktif dan simpan salinan Rules yang sedang berlaku untuk rollback. Gunakan isi `firestore.rules` dari commit rilis pada database `(default)`. UAT produksi menunggu publikasi Rules dan verifikasi bahwa Pages menyajikan aset rilis.
- Pemilik dapat mengedit acuan pribadi lama berstatus `approved` dengan mempertahankan status atau mengembalikannya ke `pending`. Hanya salinan `tp_library_` yang dapat ditinjau Admin/Kepala Madrasah. Guru pemilik tetap tidak dapat mengubah atau menghapus salinan yang disetujui.
- Firestore Emulator 1.23.0 dengan JDK 25 dan `firestore.rules` lokal lulus 9/9 skenario (45 pemeriksaan). Untuk mengulang, jalankan emulator di `127.0.0.1:8080` dengan proyek `demo-wongmit`, lalu jalankan `node tests/firestore_emulator_test.cjs`. Skrip mengosongkan data emulator proyek demo sebelum pengujian.
- Pengujian sebelumnya mencatat Node.js 280/280 dan Chrome mock 140/140. Hasil finalisasi dan rilis Sprint 3.1 telah disetujui.
- **Housekeeping:** Pembersihan file `.bak`, `.new`, dan duplikat root selesai. Prosedur housekeeping ditambahkan ke `docs/AI_RULES.md`.

## Riwayat 31 Desember 2026 — Sprint 3.1
- **Implementasi selesai, siap uji Guru Uji. GAS STAGING v9** terkonfirmasi CLASP dan endpoint HTTP tetap sama dengan v8, berbeda dari produksi. Pascadeploy `generate_tp_cp` dan `generate_stages` tanpa token mengembalikan `AUTH_REQUIRED`. Tidak ada perubahan produksi, rules, skema, billing, commit/push Git atau penulisan Firestore live.
- **New Task:** baca `D:\PROJECT\WONG_MIT_v2_STAGING\SPRINT-2.3-VERIFICATION.md`. Jangan mengulang kurasi maupun deployment. Sesi Guru Uji masih diperlukan untuk keluaran provider dan timing live, identitas riil saat ekspor, serta verifikasi simpan/reload Input Nilai dan Rekap khusus data uji. PDF Pustaka tanpa label semester masih membutuhkan bukti pembagian yang memadai.
- Working tree `c9416c7` + perubahan lokal, bukan checkout baru. Generate Matematika IV sudah lulus uji akademik pengguna pada baseline v8. Kurasi `mi-2025.3` tidak berubah (86 pasangan, 506 unit).
- Source utama → frontend staging tersinkron; 10 respons HTTP 200 identik dengan berkas staging. Banner `STAGING · DATA UJI` di http://localhost:5500/. Firebase dan endpoint khusus staging dipertahankan. Cadangan `D:\PROJECT\WONG_MIT_v2_STAGING\backup-sprint23-before\v8`. Hanya CLASP `D:\PROJECT\WONG_MIT_v2_STAGING\gas`. Jangan commit/push Git.
- Implementasi: kartu semester/tema dan dropdown pindah bab di Preview/Edit, editor tahapan, urutan numerik per semester, prompt dan draf pedagogis, ID lama dipertahankan jika jumlah dan jenis sama. Pengubahan struktur bab bernilai ditolak saat simpan (termasuk 0); Input Nilai menolak kolom kedaluwarsa. Pemeriksaan tautan PR memakai daftar yang sudah dimuat.
- Ekspor dari daftar aktif dan manual, bukan acuan cadangan atau draf di dialog. `D:\PROJECT\WONG_MIT_v2\js\teaching-export.js` memproyeksikan hanya isi pengajaran, tidak mengisi tahapan yang belum ada dari default nilai. Word dan PDF langsung menggunakan halaman A4, nomor halaman, logo, identitas dan blok tanda tangan kosong. Tidak ada panggilan AI untuk ekspor. Baris PDF dengan karakter di luar font bawaan dirender sebagai gambar agar Arab dan simbol matematika tetap tampil.
- **277/277 Node** (`node --test D:\PROJECT\WONG_MIT_v2\gas-ai-bridge\tests\bridge.test.cjs`), 10/10 kombinasi Chrome data tiruan pada 320/360/768/1024/1280 px × terang/gelap. Uji prompt dan draf: Bahasa Indonesia I, Matematika IV, SKI V dan PJOK III, jumlah otomatis dan manual. DOCX dibuka Microsoft Word dan dicetak ke PDF; PDF langsung serta cetakan Word dirender PDF.js (8 halaman A4 masing-masing). Arsip lokal sementara: `%TEMP%\wongmit-sprint23`.

### Verifikasi akhir Sprint 2.3 setelah listrik padam — 30 Desember 2026
- **Lulus verifikasi lokal dan sinkronisasi staging; penerimaan terautentikasi belum selesai.** Acuan audit: ringkasan tugas, checkpoint, `D:\PROJECT\WONG_MIT_v2\docs\CHANGELOG.md` dan `D:\PROJECT\WONG_MIT_v2_STAGING\SPRINT-2.3-VERIFICATION.md`. Tidak ditemukan bukti perbaikan hilang atau kode aplikasi perlu diubah saat Resume Task.
- **Git dan integritas:** HEAD `c9416c7`, 7 berkas terlacak berubah, 9 belum terlacak, indeks kosong. `git fsck`, pemeriksaan diff working tree dan indeks, sintaks JS/CJS dan GAS gabungan lulus. Tidak ditemukan potongan kode, byte NUL, konflik merge atau deklarasi fungsi ganda pada source yang diperiksa. Peringatan LF/CRLF modul penilaian bukan kegagalan. Karakter pengganti pada entri lama changelog sudah ada di HEAD. Pertahankan seluruh working tree, termasuk berkas belum terlacak.
- **Regresi:** semua 266 nama tes lama masih ada + 11 tes Sprint 2.3; 277 lulus, 0 gagal/dilewati. Sama dengan log akhir sebelum jeda. Subset 13/13 termasuk dua kasus autentikasi editor. Chrome 10/10 dan tombol DOCX/PDF staging lulus dengan data tiruan, termasuk kondisi kosong, tanpa permintaan AI atau penulisan data saat unduh.
- **Staging:** dari 31 berkas frontend, 25 identik dengan source, 3 berbeda untuk banner/inisialisasi Firebase/import endpoint dan 3 konfigurasi khusus staging. Konfigurasi tetap seperti v8. Sepuluh aset HTTP 200 identik. Salinan terpisah dari GAS remote @9 (kode, kurikulum, manifest) identik dengan ketiga berkas GAS staging lokal. Kedua aksi tanpa token tetap `AUTH_REQUIRED`. Tidak ada deploy ulang atau kurasi ulang.
- **Ekspor:** paket DOCX uji lolos CRC 24 entri, 18 XML/relasi dan 41 penanda isi. Word membuka ulang dokumen baca-saja (8 halaman, 8 tabel, 1 logo). PDF langsung dan cetakan Word: masing-masing 8 halaman A4, kedua acuan, bab manual, Arab dan simbol matematika terlihat, 159/159 kalimat panduan utuh setelah normalisasi, tanpa penanda nilai siswa. Cetakan baru sama dengan cetakan sebelumnya setelah normalisasi spasi. Skrip sementara Word berisi byte nol; salinan asli dicadangkan dan pengganti diuji di luar repo. Bukti: `C:\Users\Abradt\AppData\Local\Temp\wongmit-sprint23` (log `resume-*`, hasil `verify-eec7e0`).
- **Berikutnya, hanya dengan Guru Uji dan data khusus staging:** bedakan provider dari draf lokal untuk empat mapel (otomatis, 2 dan 4 pertemuan); uji acuan aktif, bab manual, Simpan/Cancel, nilai 0, PR terkait, Input Nilai dan Rekap setelah reload, serta identitas pada kedua unduhan. Uji Tanpa Buku, Upload PDF dan Pustaka Digital; ukur ekstraksi terpisah dari Generate/Generate Ulang. Uji lokal tidak menggantikan tahap ini.

## Riwayat 30 Desember 2026 — Sprint 2.2 E
- **Baseline sekarang GAS STAGING v8**, deployment dan endpoint lama, frontend http://localhost:5500/ tersinkron. Hanya CLASP `D:\PROJECT\WONG_MIT_v2_STAGING\gas` untuk staging. Jangan gunakan CLASP repo utama. HTTP 200 untuk HTML, modul penilaian, helper identitas, CSS dan endpoint; dua aksi tanpa token AUTH_REQUIRED. Tidak ada perubahan produksi, billing, rules, commit/push Git atau penulisan Firestore live.
- Kurasi `mi-2025.3` di `D:\PROJECT\WONG_MIT_v2\gas-ai-bridge\Curriculum.gs`: 43 ringkasan CP/16 jalur; **86/86 pasangan sesuai fase, 506 unit**, termasuk panduan guru seni dan pemetaan KKA VI, bukan semua buku siswa. Matematika IV Hobri 2022 3+3 (hlm. v–vi). Muatan lokal perlu acuan sekolah/daerah, Seni generik harus memilih cabang. PDF pilihan guru tidak dicampur dengan kurasi. Untuk daftar isi unggahan tanpa semester, pengenalan otomatis mensyaratkan urutan bab lengkap berhalaman dan penanda akhir; PDF pustaka masih mensyaratkan bukti semester untuk cakupan dua semester.
- **New Task berikutnya:** gunakan working tree lokal, baca `D:\PROJECT\WONG_MIT_v2_STAGING\SPRINT-2.2-VERIFICATION.md`. Dengan sesi Guru Uji: uji Generate Tanpa Buku MTK IV dua semester, preview PDF Pustaka, lalu Simpan/Cancel pada data uji khusus dan cek Input Nilai + Rekap sesudah reload. Ulangi timing live dengan input identik; log provider belum tersedia. Jalankan `node --test D:\PROJECT\WONG_MIT_v2\gas-ai-bridge\tests\bridge.test.cjs`. Jangan mengulang kurasi atau sinkronisasi v8.
- Verifikasi lokal akhir: **266 tes Node**, Chrome data tiruan 360/1280 terang/gelap lulus. Mode Lihat terkunci, Preview/Edit punya seret, naik/turun, pindah semester, nomor otomatis; Cancel membuang salinan, Simpan memeriksa lagi tautan lama dan nilai termasuk 0 dalam transaksi. Untuk mengatur ulang acuan yang sudah tersimpan pilih semua bab. Pengajuan diblokir selama urutan belum disimpan.
- Optimasi: indeks mapel; ekstraksi PDF Matematika IV lokal 703–769 ms pada dua sampel. Generate Ulang file dan cakupan identik menggunakan kembali teks sementara di dialog, tidak menyimpan PDF ke Firestore. Waktu provider belum diukur ulang.
### Riwayat checkpoint sebelum v8 (bukan instruksi aktif)
- Mulai dari working tree c9416c7 + diff lokal, **bukan** checkout baru. GAS staging v7, 260 tes sebelumnya; PDF guru, pilihan bab, Lihat/Edit, identitas lama dan perlindungan hapus sudah ada.
- mi-2025.2: 43 CP untuk 16 jalur (86 pasangan kelas sesuai fase), **materi baru 3**: QH V–VI dan BI I. SKI/IPAS/Inggris mulai fase B, Koding/KA fase C. Mulok perlu sumber lokal; Seni pilih cabang.
- Berikutnya: kurasi daftar isi per edisi termasuk Hobri IV, pemetaan setahun lengkap saja (ceil/floor), urutan draf Preview/Edit + Simpan/Cancel, proteksi nilai, ukur dan regresi, sinkronkan hanya staging. Baseline live 4,8 dtk tanpa buku vs 57,7 dtk PDF berbeda cakupan, tidak sebanding. Belum ada sesi Guru Uji pada cek terakhir.
- Cek ulang: GAS staging @7, source sama kecuali import endpoint. 260/260 Node lulus sebelum perubahan. Cache riset `%TEMP%\wongmit-sprint22` (PDF lama tanpa prefiks terpotong; `edu-*.pdf`, `toc.mjs`, `*.toc.json`, `jobs.json`, `catalogue.json` untuk verifikasi). Hobri dkk. IV ISBN 9786022449089, repositori Kemendikdasmen 35863, hlm. v–vi, awal bab 1/55/85/103/139/177.
- WIP mi-2025.3: `annualMapping` + `registerAnnual`, MTK IV dan panduan resmi KKA kelas VI hlm. PDF 28–30 di Curriculum.gs. `%TEMP%\wongmit-sprint22\topics.txt` = transkripsi kerja; `all.json` = 696 entri SIBI. Cadangan lokal staging `backup-sprint22-before\v7-before-E`. Helper urutan dalam pengerjaan; jangan sinkron sebelum uji.
- Checkpoint E: kompilasi awal 69/86 (412 unit); sisa sedang diverifikasi. `node build.cjs` dari cache riset membangun blok annual references berdasarkan topics.txt dan metadata PDF. Kontrol gerak, salinan draf dan transaksi link penilaian terpasang di source lokal, tes preview perlu diperbarui. Staging tetap v7 sampai regresi lulus.
- Checkpoint E lanjutan: **86/86, 506 unit** terkompilasi di Curriculum.gs, termasuk ringkasan topik dari panduan guru seni dan pemetaan KKA VI (bukan buku siswa). KKA V buku siswa; Tari III/VI diperiksa visual. Gunakan source repo sebagai acuan, bukan cache. Baseline lokal Node 8×5.000 lookup median 45,9 ms sebelum indeks. Regresi integrasi dan staging menyusul.
- Hasil lokal awal: 265/265 tes, indeks 6,2 ms median per 5.000 lookup (bukan latensi AI). Chrome mock lulus 500/1264 terang/gelap; ulangi viewport eksak. `completePdfYear` hanya menerima daftar isi unggahan utuh dengan nomor bab dan penanda akhir, tanpa bukti semester lain. GAS belum disinkronkan.

Versi : 2.0
Status : SIAP UJI COBA GURU & MIGRASI LINK UTAMA
Last Update : Desember 2026

---

# RINGKASAN

**WONG MIT v2** telah berhasil dimigrasikan dari Google Apps Script + Spreadsheet (v1) ke **Firebase Authentication + Cloud Firestore (`wongmit-app`) + GitHub Pages**.

Seluruh fitur inti sudah aktif dan stabil. Fokus saat ini berada pada uji coba lapangan di HP guru, sinkronisasi dokumentasi, dan persiapan migrasi link utama dari `/wongmit-v2/` ke `/wongmit/`.

---

# STATUS TAHAPAN & PRIORITAS

## Prioritas 1 — Uji Coba Real-World & Perapian Konten
- **Katalog Pustaka Digital (146 buku):** SELESAI. Sebagian besar cover PDF sudah tampil rapi menggunakan thumbnail Google Drive. (1–2 cover yang error 404 dari server Drive akan diperbaiki manual sambil jalan dengan upload gambar sampul `.png`/`.jpg`.)
- **Uji coba di HP guru (2–3 guru):** BERJALAN / PARALEL (login, absensi harian, upload foto profil di `#akun`, Pustaka Digital, PR Hari Ini, Mode Gelap).

## Prioritas 2 — Pengamanan & Skalabilitas
- **API Key Restriction di Google Cloud Console (`wongmit-app`):** SELESAI. Dibatasi khusus ke `https://mitanbihulathfal.github.io/*` serta port uji lokal (`http://127.0.0.1:5500/*`, `http://127.0.0.1:8765/*`, `http://localhost:5500/*`).
- **Audit `firestore.rules` (read-only):** SELESAI. Tidak ditemukan celah keamanan pada profil pengguna (`#akun`), `settings/system`, `digitalBooks`, maupun koleksi operasional.
- **Filter tahun ajaran/semester & paginasi untuk `homeworks` & `digitalBooks`:** DITUNDA (Tahun Ajaran Berikutnya).

> **Catatan Pengingat (Filter & Paginasi — Untuk Nanti):**
> - **Filter:** membatasi aplikasi agar hanya mengambil data **PR (`homeworks`) pada tahun ajaran & semester aktif saja**, bukan mengambil semua PR dari tahun-tahun sebelumnya.
> - **Paginasi:** memecah daftar panjang (misalnya 146+ buku di `digitalBooks`) menjadi beberapa halaman kecil (mis. 20 buku per halaman) dengan tombol *"Selanjutnya"*.
> - **Kenapa ditunda?** Saat ini jumlah data masih sedikit sehingga sangat aman untuk kuota gratis Firestore (50.000 *read*/hari) dan tetap ringan di HP guru. Baru perlu dikerjakan tahun ajaran depan saat data sudah menumpuk banyak.

> **Catatan Penting (Cakupan Backup JSON — Temuan Audit):**
> - Backup JSON di `pengaturan.js` saat ini mencakup `settings`, master data, `attendance` + `records`, dan koleksi ekstrakurikuler.
> - **Belum mencakup:** `assessmentChapters`, `assessmentScores`, `homeworks`, `digitalBooks`, dan `activityLogs`. Perlu diperluas pada pembaruan berikutnya agar seluruh data v2 ikut ter-backup.

## Prioritas 3 — Sinkronisasi Dokumentasi (`docs/`)
- **Pembaruan dokumen kunci v2:** SELESAI (`AI_RULES.md`, `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `FIRESTORE_SCHEMA.md`, `CHANGELOG.md`, `ROADMAP.md`).

## Prioritas 4 — Migrasi E-Book & Link Utama
- **Migrasi folder E-Book PDF ke Google Drive sekolah:** BERJALAN / TAHAP AKHIR.
- **Migrasi link utama dari `wongmit-v2` ke `wongmit`:** BELUM DIMULAI (backup v1 ke branch `legacy-v1`, pasang *cache-busting*, bersihkan cache Service Worker lama).

---

## Pembaruan Aktif: Perangkat Ajar & AI TP/CP
- Menu **Nilai Harian** sedang diganti labelnya menjadi **Perangkat Ajar** (tab tetap: `1. Bab & TP/CP`, `2. Input Nilai`, `3. Rekap Siap RDM`).
- Backend `WONG-MIT-AI-Bridge` (`Kode.gs`) sudah diperbarui mendukung `action: "generate_tp_cp"` (Gemini) selain `action: "generate_stages"`.
- Ekstraksi PDF lokal besar (100MB+) dilakukan di browser menggunakan `pdf.js` agar tidak membebani Firestore maupun GAS.

# PENYEMPURNAAN UI/UX TERBARU (DESEMBER 2026)
- **Sticky Slim Topbar** (`48px` di mobile, tombol menu sidebar `32×32px`).
- **Tombol Back to Top** terintegrasi di dalam topbar (muncul setelah scroll > 300px, *auto-hide* setelah 2,8 detik idle, berkedip pelan, tersembunyi saat cetak).
- **Kontainer & tombol aksi bawah Absensi** (*Hadir Semua* & *Simpan Absensi*) dirampingkan agar tidak memakan banyak ruang di layar HP.
- **Sticky/Freeze header tabel (`thead`) Rekap** aktif saat scroll vertikal di desktop maupun HP.
- **Perbaikan Mode Gelap** (`z-index` & kontras dropdown Akses Cepat, Profil Topbar, dan modal *Buat PR*).
