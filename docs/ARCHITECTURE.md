# WONG MIT v2 - ARCHITECTURE

Versi : 2.0 (Firebase & GitHub Pages)
Status : ACTIVE
Last Update : Desember 2026
HEAD Baseline : `01ca4c4` (86 commit)

---

# TUJUAN

Dokumen ini menjelaskan arsitektur aktual aplikasi **WONG MIT v2** setelah migrasi dari Google Apps Script + Spreadsheet (v1) ke **Firebase Authentication, Cloud Firestore, dan GitHub Pages**.

---

# ARSITEKTUR UMUM

```text
Browser Pengguna (Desktop / HP)
        ↓
GitHub Pages (Hosting Statis — HTML, CSS, JS Vanilla)
  - Sementara (uji): https://mitanbihulathfal.github.io/wongmit-v2/
  - Target produksi: https://mitanbihulathfal.github.io/wongmit/
        ↓
Firebase JS SDK 11.10.0 (Auth & Cloud Firestore — project: wongmit-app)
        ↓
Google Drive (Tautan & Thumbnail PDF Pustaka Digital)
        +
Google Apps Script Bridge (Khusus endpoint generator tahapan AI di Nilai Harian)
```

---

# LIBRARY & DEPENDENSI (CDN di `index.html`)

- **Firebase JS SDK 11.10.0** (`gstatic`): App, Auth, Firestore.
- **Tailwind CSS CDN** + stylesheet kustom `assets/styles.css`.
- **SheetJS / XLSX 0.20.3** & **ExcelJS 4.4.0** (impor/ekspor Excel).
- **jsPDF 2.5.2** & **jsPDF AutoTable 3.8.4** (ekspor PDF bersih dengan footer & nomor halaman).
- **Google Fonts:** Plus Jakarta Sans.
- Tidak ada `package.json`, build tool, maupun `storage.rules` — berjalan murni di browser.

---

# STRUKTUR FILE AKTIF REPO

```text
.gitignore
README.md
firestore.rules
index.html
assets/
├── favicon.png
├── logo-aplikasi.png
├── logo-sekolah.png
└── styles.css
docs/
├── AI_RULES.md
├── ARCHITECTURE.md
├── CHANGELOG.md
├── FIRESTORE_SCHEMA.md
├── PROJECT_STATUS.md
├── ROADMAP.md
└── (arsip v1: DATABASE.md, AUDIT_SPRINT3_TO_4.md, Analisis_WONG_MIT.md,
     MIGRATION_PLAN.md, REF_INVENTORY.md, SPRINT.md)
js/
├── app.js            (orchestrator SPA, hash routing, tema, sticky topbar, back-to-top)
├── auth.js           (Firebase Auth login/logout/session)
├── export-layout.js  (layout ekspor bersama / kop Cambria)
├── export-ui.js      (loading state & validasi tabel kosong saat ekspor)
├── firebase-init.js  (inisialisasi Firebase App, Auth, Firestore)
├── pdf-export.js     (engine PDF jsPDF + footer + nomor halaman)
├── print-utils.js    (utilitas cetak & WONG MIT CARD CR80)
├── role-label.js     (resolusi label peran spesifik dari teachers)
└── pages/
    ├── absensi.js        (Absensi Harian, mode guru pengganti, action bar ramping)
    ├── akun.js           (Pengaturan Akun & kompresi foto profil)
    ├── dashboard.js      (Dashboard, cache memori 5 menit, Akses Cepat, Buat PR, PR Hari Ini)
    ├── ekskul.js         (Master Ekskul, anggota, multi-pembina, absensi & rekap ekskul)
    ├── guru.js           (CRUD, impor massal, kartu identitas CR80 guru)
    ├── gurumengajar.js   (Jadwal guru mengajar & impor massal)
    ├── kelas.js          (CRUD kelas)
    ├── mapel.js          (CRUD mata pelajaran & impor massal)
    ├── pengaturan.js     (4 kartu pengaturan, watermark global, backup/restore JSON)
    ├── penilaian.js      (Nilai Harian, tahapan AI Gemini, catatan PR per tahap)
    ├── pustaka.js        (Pustaka Digital, thumbnail Drive, impor JSON massal)
    ├── rekap.js          (Rekap absensi, cascading filter, sticky header tabel, ekspor)
    └── siswa.js          (CRUD, impor massal, ekspor Excel/PDF siswa)
```

*(File lokal ignored di `.gitignore`: `FirebaseConfig.txt` dan `_ref/`.)*

---

# POLA SPA, STORAGE BROWSER & CACHE

- **Routing:** SPA berbasis hash (`#dashboard`, `#absensi`, `#rekap`, `#ekskul`, `#penilaian`, `#pustaka`, `#akun`, dll.) dengan history routing.
- **`localStorage`:**
  - `wongmit.theme` — preferensi Mode Terang/Gelap per pengguna.
  - `wongmit.watermark-settings` — cache lokal `watermarkEnabled` & `watermarkSource`.
- **`sessionStorage`:**
  - `assessment.initialTab`, `assessment.initialClassId`, `assessment.initialSubjectId`, `assessment.initialChapterId` — konteks navigasi dari pengingat PR ke halaman Nilai Harian (dibaca lalu dihapus saat inisialisasi).
- **Cache Memori & Realtime Listener:**
  - `dashboard.js`: cache data master di memori selama **5 menit** (berbagi *promise* pemuatan yang sedang berlangsung).
  - `app.js`: state settings di memori + listener realtime `onSnapshot` untuk `settings/system` dan `settings/school`.
  - Tidak menggunakan `enableIndexedDbPersistence` atau `persistentLocalCache`.

---

# STANDAR UI/UX & KEAMANAN

1. **Sticky Slim Topbar & Back to Top:** Topbar `position: sticky; top: 0; z-index: 950` (`48px` di mobile `≤ 640px`, tombol sidebar `32×32px`). Tombol Back to Top terintegrasi di dalam topbar (muncul `scrollY > 300`, *auto-hide* setelah 2,8 detik idle, tersembunyi saat cetak).
2. **Absensi & Rekap Mobile:** Kontainer & tombol aksi bawah Absensi (*Hadir Semua* & *Simpan Absensi*) dirampingkan; header tabel (`thead`) Rekap di-freeze (`sticky`) saat scroll vertikal.
3. **Mode Gelap (`[data-theme="dark"]`):** Gaya iOS dark glassmorphism. Dropdown (**Akses Cepat**, **Profil Topbar**) dan modal (**Buat PR**, form bab, tahapan pertemuan) wajib memiliki `z-index` yang benar dan kontras teks tinggi.
4. **Keamanan:** API Key dibatasi di Google Cloud Console (`mitanbihulathfal.github.io` + port uji lokal) dan seluruh akses Firestore dikontrol oleh `firestore.rules` (default-deny).
