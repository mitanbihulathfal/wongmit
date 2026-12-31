# WONG MIT v2 - AI DEVELOPMENT RULES

Version : 2.0 (Firebase & GitHub Pages)
Status  : ACTIVE
Last Update : Desember 2026

---

# IDENTITAS PROJECT

Nama aplikasi/branding saat ini: **WONG MIT**
- **WONG** = Website ONline Guru
- **MIT** = MI/MIS Tanbihul Athfal (Desa Tegalgubug Lor, Arjawinangun, Cirebon)

Identitas aplikasi dan identitas sekolah tetap dipisahkan:
- **Identitas aplikasi:** nama aplikasi, logo aplikasi, favicon, versi aplikasi.
- **Identitas sekolah:** nama sekolah, kepala sekolah, logo sekolah.

**Platform Aktif (v2):**
- Frontend: HTML, CSS, JavaScript Vanilla (SPA berbasis hash routing)
- Hosting: GitHub Pages (`https://mitanbihulathfal.github.io/wongmit-v2/` — **sementara** selama pengujian v2; target produksi permanen dimigrasi ke link v1 saat ini: `https://mitanbihulathfal.github.io/wongmit/`)
- Database & Auth: Firebase Authentication & Cloud Firestore (project: `wongmit-app`)
- Aset/E-Book PDF: Google Drive (via link & thumbnail)
- Version Control: Git & GitHub

---

# PRINSIP WAJIB AI

1. **Jangan mengubah fitur yang sudah berjalan stabil** (Absensi, Rekap, Ekstrakurikuler, Nilai Harian, Pustaka Digital, Pengaturan).
2. **Jangan melakukan refactor besar** atau mengganti arsitektur/framework tanpa persetujuan pengguna.
3. **Jangan mengubah `firestore.rules`** tanpa audit dan izin eksplisit dari pengguna.
4. **Jangan pernah meng-commit kredensial/rahasia lokal** (`FirebaseConfig.txt` dan folder `_ref/` harus tetap berada di `.gitignore`).
5. **Selalu jaga konsistensi Mode Terang & Mode Gelap (`[data-theme="dark"]`):**
   - Pastikan semua dropdown, popover, dan modal memiliki `z-index` yang benar (tidak tertutup kartu lain).
   - Pastikan latar dropdown/modal solid dan kontras teks selalu terbaca jelas di Mode Gelap.
6. **Jaga kenyamanan UI Mobile:**
   - Pertahankan **sticky slim topbar** beserta tombol **Back to Top** (*auto-hide*).
   - Jangan menambah tombol mengambang (*floating button*) di pojok bawah yang berisiko menutupi tombol aksi utama (seperti **Simpan Absensi**).
   - Pertahankan ukuran ringkas kontainer tombol aksi bawah di halaman Absensi.
   - Pertahankan **sticky header (`thead`)** pada tabel Rekap di desktop maupun HP.
7. **Uji perubahan sebelum commit:**
   - Jalankan `node --check` pada file JS yang diubah.
   - Jalankan `git diff --check`.
   - Verifikasi tampilan Desktop, Mobile (≤ 640px), Mode Terang/Gelap, dan mode cetak (`@media print`).
8. **Jika menemukan bug di luar tugas:** jangan langsung diperbaiki—catat dan laporkan ke pengguna.
9. **Jangan pernah menyimpan file PDF/base64 ke Firestore** untuk fitur AI TP/CP; gunakan ekstraksi teks di browser (pdf.js).

---

# FILOSOFI DEVELOPMENT

- Satu perubahan = satu fokus kecil dan jelas.
- Utamakan perubahan lokal sekecil mungkin dibanding refactor besar.
- Gunakan kembali fungsi/utility/CSS yang sudah ada; hindari duplikasi.
- Seluruh keputusan akhir berada pada pengguna.

## Prosedur Housekeeping Sprint & Pembersihan File
- Bersihkan file .bak, .new, atau file duplikat di root sebelum menyelesaikan sprint.
- Pindahkan direktori tes penting atau artefak verifikasi ke luar direktori proyek utama (misal ke _BACKUP) jika tidak diperlukan dalam Git working tree.
- Pastikan `node_modules` dan file sementara tidak masuk ke Git (`git status --short`).
