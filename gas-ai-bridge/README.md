# WONG MIT AI Bridge

`Code.gs` adalah source lokal Google Apps Script untuk Generate TP/CP dan Tahapan
Pertemuan. Deployment GAS dan GitHub Pages memakai siklus rilis masing-masing.

## Endpoint produksi

Frontend WONG MIT V2 memakai [web app GAS produksi](https://script.google.com/macros/s/AKfycbxLkdZGsZZXDStJnCxuX9wTruZepurZNC1HHRSIzO1HhHhFbJKVtD9PKlOJ3i6JYRys/exec)
melalui konstanta `AI_ENDPOINT` di `js/pages/penilaian.js`. Deployment ini
menggantikan deployment lama `AKfycbwn9Kn…` yang telah terhapus.

## Sprint 3.3 — Seni dan Budaya (`mi-2025.4`)

- Master Seni dan Budaya mengikuti struktur MI pada [KMA 1503/2025, lampiran hlm. 29–31](https://docs.paralegal.id/PERMEN/PERMENAG/KEPMENAG/2025/KEPMENAG-1503-2025.pdf#page=29). Folder Drive sekolah berisi surat pengantar KMA. Pemeriksaan bagian struktur MI memakai salinan lampiran yang ditautkan.
- Ringkasan CP empat jenis seni untuk Fase A–C dicocokkan dengan [Kepka BSKAP 046/H/KR/2025, Lampiran II §XVIII](https://drive.google.com/file/d/1EUwVrW-ZlcRc5mTuuYPM3REZAeGdJQn8/view) dan panduan BSKAP 2025 di Drive sekolah untuk [Seni Rupa](https://drive.google.com/file/d/1sZQ8f_P3GlLwo5wYbu02pBa7clfswIjl/view), [Seni Musik](https://drive.google.com/file/d/1yEKYWTAOxcM0AxU86YAp6c31CfUktZY2/view), [Seni Tari](https://drive.google.com/file/d/1CJw6vhxLloix-GCnq6TjBX8O2WtmYbVK/view), dan [Seni Teater](https://drive.google.com/file/d/1JHJg7xGJbM3KMDHN3KU2FMyMZgp0jX5R/view). Bab memakai urutan dan sumber SIBI yang telah ada untuk kelas I–VI. Pembagian bab ke semester mengikuti pemetaan WONG MIT.
- POST terautentikasi `get_arts_curriculum` menerima `subjectName`, `className`, `grade`, dan `phase`. Bridge mengembalikan empat jenis seni beserta ringkasan CP, referensi, dan tema berlabel semester dari dataset yang sama dengan generator. Permintaan katalog berjalan tanpa provider AI.
- Guru mencentang satu sampai empat jenis seni. Frontend mengirim satu `generate_tp_cp` per jenis dengan `artType` kanonik dan `extraPrompt` opsional. Backend mengambil seluruh bab dari kelas, fase, dan semester yang diminta. Daftar `artThemeIds` dan `artExtraTheme` dari generator lama diabaikan pada aksi ini. Bridge menetapkan CP dan satu pasangan TP/IKTP per bab, lalu menandai elemen CP fase yang belum terpetakan dalam draf. Guru meninjau serta menyimpan hasil per jenis seni.
- Dalam mode Pustaka Digital atau Upload PDF Lokal, guru menentukan sumber untuk setiap jenis yang dicentang. Bridge memeriksa penanda disiplin dan bukti relevansi per bab. Kutipan unggahan lokal dicocokkan dengan teks ekstraksi. Kutipan dari PDF Pustaka diusulkan Gemini dan perlu ditinjau guru. Pemetaan semester tetap memakai kurasi WONG MIT. PDF dengan bukti tidak cukup ditolak untuk jenis terkait.
- `generate_stages` menerima `artType` dengan satu ID bab tertaut dalam `artThemeIds` dan konteks tambahan lama bila tersedia. Bridge mencocokkan metadata itu dengan CP fase dan meminta praktik sesuai jenis seni, umpan balik formatif, dan sumatif berbasis TP/IKTP. Bab lama dan manual tanpa metadata tetap memakai alur lama.
- Rilis frontend 2 Januari 2027 memakai deployment GAS produksi versi 26, **Sprint 3.3 - Koreksi Multi Jenis Seni**. Pengguna menyetujui koreksi setelah UAT lokal dengan endpoint tersebut. `Code.gs` dan `Curriculum.gs` versi `mi-2025.4` di repositori merekam kontrak dan dataset Sprint 3.3. Rilis frontend ini tidak memperbarui deployment GAS.

## Sprint 2 — kurasi MI versi `mi-2025.1`

`Curriculum.gs` memisahkan identitas mapel (ID dan alias), `cpByPhase`, dan
`materialsByGrade → editions → semesters`. Tambahkan sumber resmi yang telah
ditelaah beserta ID, tahun, halaman, dan URL; gunakan ID materi stabil dan
naikkan versi dataset ketika isi kurasi berubah. Jangan menambah mapel atau
edisi berdasarkan tebakan. Daftar upload Sprint 2: `Code.gs`, `Curriculum.gs`,
dan `appsscript.json`; manifest tidak berubah.

- CP pilot: [Kepdirjen Pendis 9941 Tahun 2025](https://min2sbb.sch.id/wp-content/uploads/2025/12/SK-Dirjen-Pendis-9941-2025-CP-PAI-dan-Bahasa-Arab.pdf#page=14),
  lampiran A, Al-Qur’an Hadis §3, hlm. cetak 13–14. Yang ditampilkan adalah
  **ringkasan kurasi**, bukan redaksi hukum lengkap. Ringkasan yang dikirim
  ke UI berasal dari backend, tidak dari model.
- Materi pilot: [BTU Al-Qur’an Hadis MI VI](https://cms2025.kemenag.go.id/storage/files/Alquran%20Hadis%20Kelas%206.pdf),
  Kemenag RI, edisi rujukan 2025, ISBN 9786022933748, daftar isi xvi–xix.
  Pemetaan WONG MIT: Bab I–IV untuk Semester 1, V–VIII untuk Semester 2,
  berdasarkan blok sumatif pada hlm. 59–62 dan 116–121. Buku tidak memberi
  label semester pada daftar isi; jangan menyebut pemetaan ini resmi.
- Tanpa Buku memakai kurasi yang cocok sebelum AI. Backend menentukan CP,
  bab, semester, halaman, dan urutan; model hanya membuat TP/IKTP yang
  ditautkan ke ID materi. Pemeriksaan kata kunci membantu menolak penyimpangan
  tetapi tidak membuktikan kebenaran pedagogis. Guru tetap menelaah hasil.
  Jika belum ada kurasi, draf diberi label yang sesuai.
- Upload dan Pustaka memakai PDF yang dipilih, tanpa mengganti edisinya.
  CP yang tersedia dicantumkan terpisah. Judul/identitas file ditampilkan;
  tahun/halaman PDF pilihan guru tidak ditetapkan oleh model. Metadata kurasi
  dari backend disimpan bersama rencana jika guru memilih menyimpan; tidak
  diperlukan perubahan Firestore Rules.

Uji akademik pertama, di staging: kelas VI, salah satu alias Al-Qur’an Hadis,
**Tanpa Buku, Semester 1**. Harapkan empat bab berurutan: hukum bacaan ra,
Surah Al-‘Alaq, ayat tentang keutamaan memberi, dan hadis tentang keutamaan
memberi, dengan halaman 1–14, 15–29, 30–44, dan 45–58. Periksa khusus bahwa
Bab III memakai Al-Baqarah 261 dan Al-Hadid 18, Bab IV tidak berubah menjadi
daftar ayat, dan setiap IKTP bisa diamati. Tinjau preview tanpa menyimpan.

## Kontrak dan batas akses

- Generator dan katalog seni mengirim JSON melalui POST `text/plain;charset=utf-8`. Firebase
  ID token dari sesi pengguna hanya ikut body HTTP, bukan URL, state rencana ajar,
  Firestore, atau prompt. Body dibatasi 320 KiB UTF-8.
- GAS memverifikasi token dengan Firebase Auth REST `accounts:lookup`, lalu
  memeriksa status akun, UID, project, masa berlaku, dan `auth_time` terhadap
  `validSince`. Jika batas pencabutan tidak tersedia, permintaan ditolak. Tidak ada
  cache autentikasi atau akses anonim, termasuk untuk format tahapan lama.
- GAS membaca `users/{uid}` dan (khusus `library`) `digitalBooks/{bookId}` dengan
  token Firebase pengguna melalui Firestore REST. Firestore Rules tetap berlaku;
  tidak ada service account. Kedua generator memerlukan `isActive: true` dan
  izin setara `create/update` pada `assessmentChapters`: Admin, Guru, atau Kepala
  Sekolah (termasuk peran kepala sekolah dalam `roles`, sesuai rules).
- Mode `library` menerima `bookId`, bukan `driveFileId`/`driveUrl` dari browser.
  Drive ID berasal dari katalog. URL lama `https://drive.google.com/file/d/<id>/…`
  masih didukung jika ID belum ada; bila keduanya diisi harus konsisten. File PDF
  harus berada di folder yang diizinkan atau subfolder fisiknya. Shortcut hanya
  diterima jika lokasi shortcut dan target PDF sama-sama terverifikasi di dalam
  folder tersebut. File dan folder di trash ditolak. Batas PDF tetap 18 MiB;
  PDF terlampir dikirim ke Gemini saja, tanpa fallback tanpa buku.
- Mode `upload_pdf` memakai teks hasil ekstraksi di browser (maksimum 45.000
  karakter untuk prompt). Ekstraksi mempertahankan baris. Bila label semester
  belum ditemukan pada cakupan `2 Semester`, browser mencari jendela teks
  tambahan sampai halaman PDF ke-240; bagian yang dilewati ditandai.
  Mode `none` menolak teks sumber. Kedua mode teks tetap
  memakai fallback Groq → OpenRouter → Gemini.
- Error tetap membawa `ok: false`, `error` dan `message`. `code` tambahan
  membedakan gagal sesi, akses, atau layanan verifikasi. Tahapan menampilkan
  alasan akses dan memakai draf lokal bila tidak mengganti suntingan guru.

## Validasi hasil (Sprint 1B.2)

- TP/CP: `Semester 1` atau `Semester 2` hanya menerima item semester tersebut.
  `2 Semester` wajib memiliki minimal satu item lengkap per semester. Alias
  seperti `Ganjil`/`Genap` dinormalisasi. Respons di luar cakupan ditolak, bukan
  dipangkas atau dilengkapi secara otomatis. Pada jalur teks, respons ditolak
  memicu provider berikutnya dengan sumber dan konteks yang sama.
- PDF dua semester (Sprint 2.1): validator yang sama mengaitkan judul lengkap
  dengan label semester eksplisit dan mempertahankan urutan sumber. Variasi angka,
  Romawi, ganjil/genap, dan gangguan spasi/tanda baca PDF tidak otomatis menolak
  judul. Untuk upload, GAS membaca struktur teks sebelum memanggil AI; untuk
  Pustaka Digital, Gemini mengembalikan cuplikan daftar isi atau bagian yang
  berisi label dan judul. GAS belum dapat memverifikasi cuplikan Gemini secara
  independen terhadap lampiran Drive. PDF pindai tanpa teks, struktur ambigu, atau
  bagian di luar batas ekstraksi bisa ditolak; tidak ada peralihan ke `none`.
- Tahapan: `auto` menerima 2–4 tahap. Pilihan manual UI 2–4 harus menghasilkan
  jumlah tepat (kontrak GAS lama juga menerima manual 5–6). Semua tahap awal
  Formatif; tahap terakhir Sumatif. `id`, `label`, `type`, dan `guide` wajib
  terisi. ID harus unik dan dapat dipakai sebagai field nilai, bukan `avg`.
  Jika AI gagal, draf lokal memakai jumlah manual yang diminta atau 4 untuk
  `auto`, dilabeli bukan hasil AI, serta tidak mengganti tahapan yang sudah
  disunting guru. Respons terlambat tidak diterapkan jika konteks atau isian
  berubah saat menunggu; simpan bab tidak mengubah periode draf secara diam-diam.
- Tahun ajaran mengikuti `settings/academic`: teks nonkosong maksimal 20
  karakter (bukan regex tahun yang dipaksakan). Frontend mengecek penugasan aktif
  dari master kelas/mapel. Kelas MI 1–6 dipetakan ke fase A/B/C. Request TP/CP
  menangkap kelas, fase, mapel, semester, tahun ajaran, dan sumber sebelum PDF
  diekstrak atau AI dipanggil. Preview, unduhan, dan simpan memakai konteks
  hasil tersebut; mengubah pilihan tidak melabeli ulang hasil lama. Fase dan ID
  kelas tidak menambah field baru pada dokumen `teachingPlans`.
- `result.notes` hanya muncul sebagai **Catatan AI** di preview, bukan di
  Firestore dan bukan di DOCX. Field lama `teachingPlans.notes` tetap berisi
  instruksi guru (`extraPrompt`), termasuk suntingan guru sebelum simpan.
- CP adalah draf, belum diverifikasi terhadap dokumen kurikulum resmi. Ini
  dinyatakan oleh aplikasi, terlepas dari `result.notes`. Pada mode PDF, buku
  atau PDF lain hanya menjadi referensi materi; label katalog seperti
  `Dokumen Kurikulum` tidak membuktikan status resmi. Validasi bentuk hasil
  bukan verifikasi redaksi atau kebenaran akademik; guru tetap perlu meninjau.

## Script Properties

| Properti | Kegunaan |
| --- | --- |
| `FIREBASE_PROJECT_ID` | Wajib. Project Firebase yang sama dengan frontend (`wongmit-app`); database `(default)`. |
| `FIREBASE_API_KEY` | Wajib. API key Identity Toolkit untuk project yang sama, yang dapat dipakai dari GAS. |
| `LIBRARY_ROOT_FOLDER_ID` | Wajib untuk `library`. ID folder khusus Pustaka Digital, bukan URL, shortcut, atau root seluruh Drive. |
| `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY` | Minimal satu untuk mode teks; Gemini wajib untuk `library`. |
| `GROQ_MODEL`, `OPENROUTER_MODEL`, `GEMINI_MODEL` | Opsional. Default `openai/gpt-oss-120b`, `openrouter/free`, `gemini-3.1-flash-lite`. Override OpenRouter hanya varian `:free`. |

Key Firebase browser dibatasi referrer. Jangan meniru referrer atau melonggarkan
key browser. Saat rollout, gunakan key tersendiri untuk GAS, batasi ke Identity
Toolkit API dan gunakan pembatasan pemanggil yang kompatibel dengan egress GAS.
Jangan taruh nilai kredensial, body request, respons Auth mentah, atau data PDF
di repo maupun log. Batasi akses editor project GAS.

## Rollout terkoordinasi (setelah persetujuan)

1. Identifikasi GAS yang dirujuk `AI_ENDPOINT` dan semua deployment AI lama yang
   masih publik. Simpan baseline frontend/GAS. Tidak perlu mengubah Firestore
   Rules, skema, atau katalog untuk memasang source ini.
2. Di lingkungan uji, siapkan properti dan izin UrlFetch serta Drive bagi pemilik
   GAS. Pastikan folder khusus hanya berisi file yang boleh digunakan untuk AI.
   Pastikan `accounts:lookup` akun aplikasi mengembalikan `validSince`; jika
   tidak, hentikan rollout, jangan longgarkan verifikasi. File Shared Drive atau
   file yang memerlukan izin/resource key akan ditolak bila parent/target tidak
   dapat dibuktikan lewat `DriveApp`.
3. Uji kedua generator, ketiga mode sumber, cakupan satu/dua semester, PDF yang
   hanya mencakup satu semester, akun aktif/ditolak, login ulang,
   PDF sah di subfolder, shortcut di luar batas dan request tanpa token. Pastikan
   permintaan tanpa token tidak memanggil provider. Jangan gunakan dokumen
   sensitif atau mengaktifkan billing untuk uji coba.
4. Rilis GAS dan frontend bersama. Jika URL tetap, pasang GAS aman lebih dulu
   untuk menutup akses lama; browser yang masih memuat frontend lama harus
   memuat ulang (sementara TP/CP ditolak dan Tahapan memakai draf lokal). Jika
   URL berubah, sinkronkan endpoint frontend dan nonaktifkan deployment lama.
5. Jika bermasalah, hentikan layanan AI atau pulihkan pasangan versi yang
   sama-sama aman. Jangan kembali ke deployment anonim.

Tidak ada rate limit baru per akun. Setiap request sah menambah satu lookup Auth
dan satu pembacaan profil, plus satu pembacaan katalog untuk `library`.
Pantau kuota saat rollout. Mock lokal bukan bukti ketersediaan layanan produksi.

## Sprint 1C.1 — audit CLASP (29 Desember 2026)

- Workspace Windows: Node `24.19.0`, npm `11.17.0`, Git `2.55.0.windows.3`,
  CLASP global `3.3.0` (paket terpasang mensyaratkan Node >=20). Repo tidak
  memiliki `package.json` atau lockfile; tes memakai modul bawaan Node.
- Sesi CLASP yang sudah ada dapat membaca project **WONG-MIT-AI-Bridge**,
  Script ID `1-40t6S2FEgF-i06wBtu7x9qIkoS8dqRL75T1VnQpF7_VSKJfjczLdOxv`.
  Tidak ada instalasi atau login ulang. Jika sesi kedaluwarsa, pemilik
  mengulang `clasp login` sendiri dengan akun yang berhak, sebelum audit dilanjutkan.
- CLASP mencatat 13 versi tersimpan (1–13) dan tiga entri berikut. Inventaris
  ini berdasarkan metadata dan source, bukan panggilan ke web app.

| Deployment ID | Versi | Kaitan |
| --- | --- | --- |
| `AKfycbwSliKXLLQcG38goGCRd75ydt3T4WFXXu0fhmJR_wNl` | HEAD | Entri pengembangan; bukan `AI_ENDPOINT`. |
| `AKfycbwn9Kn_WJx2g_mSKvRBNEjXMeFeAaSXfBxGT74mvoLHDXPPB_yfrrSXaLRlPwd3gk-6QQ` | 13 | Endpoint frontend saat audit. Deployment ini sudah terhapus dan tercatat di sini sebagai riwayat. |
| `AKfycbxvjULJTCetER-1Dngj0Cghs7HYA_a3j33RYmNOuTOSNx_379eMDq_lUm02N_3lebWavQ` | 1 | Deployment lama, Tahapan Gemini saja. |

- HEAD dan versi 13 identik byte-for-byte: `Kode.js` tanpa autentikasi
  Firebase, masih menerima Drive ID klien. Versi 1 juga belum memverifikasi
  token Firebase. Source lokal `Code.gs` berbeda (diff dari versi 13:
  +481/−177 baris), mencakup pengamanan 1B.1 dan validasi 1B.2. **Jangan
  menguji frontend yang mengirim token terhadap deployment lama.**
- Manifest HEAD, versi 13, dan versi 1 identik. Manifest lokal adalah salinan
  byte-for-byte: zona `Asia/Jakarta`, runtime `V8`, log `STACKDRIVER`,
  `dependencies: {}`, tanpa `oauthScopes` eksplisit. Konfigurasi web app
  yang dipertahankan adalah `USER_DEPLOYING` + `ANYONE_ANONYMOUS`.
  Ini mengatur siapa yang dapat mencapai transport; pada source **lokal**,
  `doPost` tetap memverifikasi Firebase dan menolak pengguna tanpa izin.
  Source memakai layanan GAS bawaan (termasuk `DriveApp` dan `UrlFetchApp`);
  tidak ada library atau Advanced Service di manifest. Otorisasi deployer untuk
  layanan tersebut belum diuji. Manifest tidak membuktikan konfigurasi akses
  efektif atau keterjangkauan masing-masing URL deployment.
- Salinan HEAD, v13, dan v1 diambil ke subfolder terpisah dalam direktori audit
  sementara di luar repo. Simpan backup di
  luar repo; jangan menjalankan `clasp pull` di `gas-ai-bridge/`. Tidak ada
  Script Properties atau file kredensial yang dibuka, maupun panggilan web app.

### Konfigurasi lokal dan inspeksi upload

`.clasp.json` menunjuk **project yang ada**, bukan target staging. Gunakan hanya
untuk inspeksi sampai ada izin rollout. Dari root repo, pengecekan daftar file:

```powershell
Push-Location .\gas-ai-bridge
try { clasp --json show-file-status } finally { Pop-Location }
```

`filesToPush` terverifikasi hanya berisi `appsscript.json` dan `Code.gs`.
Daftar itu tidak mencakup `README.md`, `tests/bridge.test.cjs`, file konfigurasi
CLASP, frontend, kredensial, atau backup. Aturan allowlist `.claspignore`
menolak file baru sampai ditambahkan secara sengaja. `.gitignore` menambah
perlindungan untuk berkas autentikasi dan nama direktori backup lokal.

Pada rollout yang disetujui, periksa kembali HEAD dan manifest sebelum mengirim
source. Pembaruan Apps Script mengganti set file HEAD: `Code.gs` akan menggantikan
`Kode.js`, bukan diletakkan sebagai salinan kedua. HEAD bisa dipakai eksekusi
pengembangan dan trigger; konfirmasi tidak ada alur lain yang masih bergantung
pada source HEAD. Deployment berversi tidak ikut berubah hanya dari pembaruan
HEAD. Rujukan: [Apps Script: pengelolaan project](https://developers.google.com/apps-script/api/how-tos/manage-projects)
dan [deployment](https://developers.google.com/apps-script/concepts/deployments).

## Sprint 1C.2 — checklist (belum dijalankan)

**Prasyarat:** persetujuan pemilik, project GAS staging dengan Script ID berbeda,
salinan frontend lokal/host uji dengan `AI_ENDPOINT` dan Firebase config staging,
Firebase Auth + Firestore `(default)` staging dengan Rules yang sama dan data
sintetis, serta root Drive staging berisi PDF non-sensitif. Gunakan akun deployer
staging dengan akses Drive seminimal mungkin. Jangan menyambungkan staging ke
data, token, folder Drive, atau deployment produksi. Tidak ada bypass auth,
layanan berbayar, atau perubahan Rules/schema produksi.

- [ ] **Script Properties staging.** Konfirmasi semua nama pada tabel di atas,
  tanpa menampilkan nilainya. `FIREBASE_PROJECT_ID` harus cocok dengan project
  yang menerbitkan token dan database staging. Untuk menguji semua provider,
  siapkan ketiga key di akun/project uji yang bebas biaya; `GEMINI_API_KEY` wajib
  untuk `library`. Biarkan override model kosong pada uji default.
- [ ] **Key Firebase khusus GAS.** Di Google Cloud Console milik project Firebase
  target, buka **APIs & Services → Credentials**, buat key baru khusus GAS dan
  pilih **Restrict key → Identity Toolkit API** saja. Terapkan pembatasan aplikasi
  yang benar-benar kompatibel dengan egress GAS; `UrlFetchApp` memakai rentang IP
  Google, bukan origin browser atau IP tetap dari komputer pengembang. Uji di
  staging sebelum menyalin prosedur ke produksi. Jika pembatasan server yang
  diwajibkan tidak kompatibel, catat blocker alih-alih mengabaikan kebijakan.
  Jangan memalsukan referrer,
  menggunakan key browser sebagai key GAS, atau mengubah pembatasan key browser.
  Masukkan nilai hanya ke Script Properties staging oleh pemilik, bukan source,
  log, repo, atau laporan. Lihat [Firebase API keys](https://firebase.google.com/docs/projects/api-keys)
  dan [UrlFetchApp](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app).
- [ ] **Firebase Auth.** Uji token sah, hilang, kedaluwarsa, dicabut, akun disabled,
  token project lain, dan login ulang. Konfirmasi `accounts:lookup` sungguhan
  mengembalikan `validSince` sebagai string angka dan bahwa `auth_time` lama
  ditolak. Catat hanya hasil pemeriksaan, bukan token atau respons Auth mentah.
  Jika `validSince` tidak tersedia, **hentikan**; jangan longgarkan validator.
- [ ] **Otorisasi dan Firestore REST.** Uji Guru/Admin/Kepala Sekolah aktif vs akun
  inaktif, tanpa profil atau tanpa peran. Pastikan pembacaan `users/{uid}` dan
  `digitalBooks/{bookId}` memakai Firebase ID token pemanggil, sehingga Rules
  berlaku. Penyimpanan rencana/bab diuji dari frontend staging, bukan GAS admin.
  Permintaan yang gagal Auth tidak boleh mencapai katalog, Drive, atau provider.
- [ ] **Drive.** Uji PDF dari root dan subfolder fisik, entri katalog hilang,
  file di luar root, trash, MIME salah, shortcut valid, serta shortcut/target
  di luar root atau tanpa ancestry yang dapat dibuktikan. Cek resource key jika
  dipakai. Tolak kasus di luar cakupan sebelum membaca blob atau memanggil AI.
- [ ] **Model default dan kuota.** Cek dashboard akun/project staging untuk
  `openai/gpt-oss-120b` (Groq), `openrouter/free` (router model gratis), dan
  `gemini-3.1-flash-lite` (Gemini). Uji masing-masing dengan konfigurasi staging
  satu provider dahulu, lalu cek urutan Groq → OpenRouter → Gemini tanpa
  menghabiskan kuota secara sengaja. Tes gangguan/429 tetap memakai mock jika
  kondisi tidak tersedia secara aman. Verifikasi request dan token per menit/hari,
  batas Apps Script/Firestore, tier dan penggunaan biaya nol sebelum dan sesudah
  pengujian. Jangan menambah kredit, mengaktifkan billing, atau berpindah diam-diam
  ke model berbayar bila kuota kurang. Rujukan: [Groq limits](https://console.groq.com/docs/rate-limits),
  [OpenRouter Free Models Router](https://www.openrouter.ai/docs/guides/routing/routers/free-router),
  [Gemini limits](https://ai.google.dev/gemini-api/docs/rate-limits),
  [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas).
  Google mencantumkan 7 Mei 2027 sebagai tanggal penghentian paling awal untuk
  `gemini-3.1-flash-lite`; cek ulang saat uji, tanpa mengganti default di 1C.1.
  Lihat [jadwal Gemini](https://ai.google.dev/gemini-api/docs/deprecations).
- [ ] **TP/CP.** Uji `none`, `upload_pdf`, dan `library`: Semester 1, Semester 2,
  dua semester lengkap, dan referensi satu semester yang diminta untuk dua.
  Mode PDF tidak boleh berganti ke `none`; `library` hanya Gemini. Periksa
  peringatan CP tidak terverifikasi, Catatan AI terpisah dari instruksi guru,
  dan konteks hasil/simpan tetap benar saat kontrol berubah.
- [ ] **Tahapan.** Uji manual 2/3/4 dan otomatis 2–4, ID unik, urutan Formatif lalu
  Sumatif, fallback lokal dilabeli jelas, serta preservasi suntingan guru ketika
  jaringan atau auth gagal. Format lama juga wajib menolak akses anonim.
- [ ] **Ukuran.** Uji body UTF-8 browser → GAS tepat di bawah/pada/di atas
  320 KiB (327.680 byte), termasuk teks multibyte dan overhead JSON/token.
  `upload_pdf` mengirim teks maksimal 45.000 karakter, bukan blob. Untuk
  `library`, uji PDF kecil lalu bertahap hingga sekitar batas 18 MiB dan di
  atasnya. PDF 18 MiB (18.874.368 byte) menjadi **24 MiB (25.165.824 byte)**
  base64, belum termasuk prompt/envelope JSON. Verifikasi ukuran body total,
  waktu eksekusi, batas `UrlFetchApp`, batas inline model/endpoint,
  jumlah halaman, dan token; batas biner lokal bukan jaminan provider menerima.
  Catat ukuran/status saja; jangan simpan body/base64. Lihat [Gemini file input](https://ai.google.dev/gemini-api/docs/file-input-methods).
- [ ] **Browser dan koneksi GAS.** Uji layar desktop/HP dan tab yang direload,
  sesi valid/berubah, POST `text/plain;charset=utf-8`, redirect Content Service,
  pembacaan JSON/CORS, pesan gagal dan draf Tahapan lokal. Jangan gunakan
  `no-cors` sebagai pengganti respons yang dapat diperiksa. Token hanya berada
  di body request, bukan URL, prompt, penyimpanan browser, atau log. Lihat
  [Apps Script Content Service](https://developers.google.com/apps-script/guides/content).
- [ ] **Gerbang rollout dan rollback.** Minta persetujuan terpisah setelah seluruh
  uji staging lulus. Cocokkan Script ID, manifest, daftar upload, versi dan URL;
  jika mempertahankan URL, pasang GAS aman dahulu lalu frontend dan minta reload.
  Jika URL berubah, rilis pasangan yang cocok dan nonaktifkan endpoint lama.
  Konfirmasi penonaktifan deployment versi 1 dan audit setiap jalur lama yang
  masih dapat dipanggil. Jika perlu rollback, nonaktifkan AI atau pulihkan
  pasangan aman yang telah diuji; **jangan kembali ke versi 1 atau 13**.

## Pengujian lokal

### Dataset MI Sprint 2.2 E (`mi-2025.3`)

- 43 ringkasan sumber per fase untuk 16 mapel/jalur: lima mapel khas madrasah dari Kepdirjen Pendis 9941/2025; Pendidikan Pancasila, Bahasa Indonesia, Matematika, IPAS, Bahasa Inggris, PJOK, empat pilihan Seni, dan Koding/KA dari Kepka BSKAP 046/H/KR/2025. Muatan Lokal dan pemilihan cabang Seni ditangani sebagai draf bila tidak ada CP yang cocok. CP fase bukan daftar bab atau semester.
- Materi Tanpa Buku: **86 pasangan mapel–kelas, 506 unit** (28 BTU Kemenag, 57 buku/panduan SIBI, 1 pemetaan panduan KKA VI). Untuk KKA VI unit merangkum kelompok materi esensial kelas VI, bukan bab buku siswa. Seni harus memilih cabang. Mulok, mapel tak dikenal dan kelas di luar fase tidak mengambil materi kelas lain. PDF guru tetap diutamakan, tidak dicampur dengan buku kurasi.
- `Curriculum.gs` menyimpan URL, tahun, edisi, halaman, ringkasan topik dan urutan. Lokator **PDF … (daftar isi dan urutan topik)** menunjuk halaman rujukan, bukan rentang isi tiap bab. Topik dapat dipadatkan/dialihbahasakan. Untuk Matematika IV, Hobri dkk. 2022 (SIBI 1500, repositori 35863), hlm. v–vi, 6 bab: bilangan cacah sampai 10.000, pecahan, pola gambar dan bilangan; pengukuran luas dan volume, bangun datar, piktogram dan diagram batang.
- `registerAnnual` hanya untuk daftar lengkap yang diperiksa. Simpan jumlah unit dan batas dari sumber (mis. Fikih III setelah bab 3 dari 7). Tanpa batas, `annualMapping` memakai ceil/floor berlabel **Pemetaan WONG MIT**. Pertahankan `source.id` dan ID bab untuk edisi yang sama. Jangan memakai separuh respons model sebagai bukti semester.
- Kepka BSKAP 046 diverifikasi pada salinan portal Kurikulum Kemendikdasmen; tautan BPMP yang diberikan mengembalikan halaman perantara pada saat pengujian. Pembaruan BKPDM 020/2026 terkait mapel Agama dan Budi Pekerti tidak mengganti CP mapel umum di dataset ini.

### Diagnosis Generate (staging)

`AI_TIMINGS=1` pada Script Properties mengaktifkan log `tp_timing` untuk Generate TP/CP yang terautentikasi. Isinya hanya angka: waktu Auth, profil/katalog Firestore, validasi sumber, konstruksi prompt, masing-masing provider, parsing/validasi, jumlah fallback, dan waktu total GAS. Log tidak memuat UID, token, API key, nama buku, prompt, isi PDF, atau pesan provider. Tanpa pengaturan ini log tidak ditulis. Untuk mengukur latensi live, jalankan preview beberapa kali sebagai guru staging pada sumber dan cakupan identik, tanpa menyimpan; bandingkan total browser, total GAS, serta waktu tiap provider/fallback. Pengukuran mocked tidak membuktikan percepatan live.

Dari root repo, tanpa jaringan, API key, atau perubahan deployment:

```powershell
Get-Content -Raw gas-ai-bridge/Code.gs | node --check --input-type=commonjs
node --check js/pages/penilaian.js
node --check gas-ai-bridge/tests/bridge.test.cjs
node --test gas-ai-bridge/tests/bridge.test.cjs
git diff --check
```
