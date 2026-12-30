# WONG MIT v2 - PROJECT STATUS

## Checkpoint aktif 30 Desember 2026 — Sprint 2.3.1 · Finalisasi hasil UAT
- **Siap verifikasi staging, bukan produksi.** GAS staging **v9 → v10**, deployment dan endpoint tetap. Frontend di http://localhost:5500/ (Ctrl+F5, pastikan `STAGING · DATA UJI`). Sepuluh aset HTTP 200 identik dengan berkas staging. Cadangan `D:\PROJECT\WONG_MIT_v2_STAGING\backup-sprint231-before\v9`. CLASP staging hanya di `D:\PROJECT\WONG_MIT_v2_STAGING\gas`.
- **Bab & TP/CP:** Semester 1 gelap `#382c50` / `#b6a0de`, Semester 2 hijau dan mode terang dipertahankan. Hasilkan di badan modal; footer Cancel dan Simpan kuning (nonaktif bila tidak ada pilihan). Download DOCX/PDF dan Ajukan ke Pustaka Digital hanya dari beranda, bukan draf Generate.
- **Panduan:** hanya prompt GAS Generate Tahapan baru menargetkan redaksi sekitar 25% lebih ringkas, tanpa batas kaku atau pemotongan. Panduan tersimpan, fallback, autentikasi, Generate TP/CP dan kurikulum `mi-2025.3` tidak diubah. Waktu 4,1–4,9 detik adalah baseline UAT TP/CP dari pengguna, bukan pengukuran baru v10.
- **Pengajuan:** model teks akademik yang sama dengan unduhan, dari acuan aktif dan bab manual tersimpan. Peringatan dan konfirmasi jika panduan belum lengkap. Salinan `teachingPlans` berstatus `pending` dengan referensi dan panduan di `notes`, tanpa berkas, nilai atau identitas siswa. ID `tp_library_…` terpisah dari acuan; transaksi mencegah duplikasi isi yang sama dan tidak menurunkan status approved. Alur persetujuan tidak diubah.
- **Dokumen:** A4 landscape, tabel identitas dengan kolom titik dua, CP/referensi, bab dan TP/IKTP per semester, panduan, header berulang, tanda tangan, kop tanpa alamat rekaan. Sampel dua semester, bab manual dan bab tanpa panduan: Word 10 halaman, 11 tabel, 1 logo; PDF langsung 11 halaman. PDF.js: isi utuh (85 pengulangan TP, 60 IKTP, 159 panduan), Arab dan simbol matematika tampil. Sebagian baris PDF langsung tetap berupa gambar.
- **Verifikasi:** baseline 277/277 sebelum edit; 280/280 setelah penyesuaian tes aksi modal dan 3 tes tambahan. Chrome 10/10 ukuran × tema di source dan staging. Mock unduhan serta pengajuan: peringatan, batal, klik ganda, status tinjauan, muat ulang tanpa menjadikan pengajuan sebagai acuan. Bukti sementara `C:\Users\Abradt\AppData\Local\Temp\wongmit-sprint231`. Tidak membuat data siswa atau menulis Firestore live.
- **Batas dan langkah berikutnya:** verifikasi kualitas dan keringkasan hasil provider v10 dengan Guru Uji; pengajuan dan status persetujuan diuji dengan mock, bukan persetujuan live. Pertahankan working tree `c9416c7` beserta berkas belum terlacak. Tidak ada perubahan rules, skema, billing, commit/push Git atau deployment produksi. Berhenti di staging; produksi menunggu persetujuan terpisah.

## Riwayat 30 Desember 2026 — Sprint 2.3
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
