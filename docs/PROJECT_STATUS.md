# WONG MIT v2 - PROJECT STATUS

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
