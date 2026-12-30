# WONG MIT v2

**WONG MIT** (*Website ONline Guru MI Tanbihul Athfal*) adalah aplikasi web manajemen sekolah dan aktivitas guru untuk **MIS Tanbihul Athfal** (Desa Tegalgubug Lor, Kecamatan Arjawinangun, Kabupaten Cirebon).

Versi 2 ini telah dimigrasikan dari Google Apps Script + Google Spreadsheet (v1) ke **Firebase Authentication, Cloud Firestore (`wongmit-app`), dan GitHub Pages** dengan arsitektur SPA (HTML, CSS, dan JavaScript Vanilla) tanpa memerlukan proses *build*.

**Link Produksi:** `https://mitanbihulathfal.github.io/wongmit/`

---

## Fitur Utama

- **Dashboard & Akses Cepat:** Ringkasan kehadiran harian, jadwal mengajar per kelas, menu *Akses Cepat*, *Buat PR*, dan monitoring *PR Hari Ini* (dengan cache memori 5 menit).
- **Absensi & Rekap:** Absensi harian KBM (termasuk mode guru pengganti dan tombol aksi bawah yang ringkas), rekap absensi dengan filter berjenjang (*cascading filter*), *sticky header* tabel, serta ekspor **Excel & PDF**.
- **Master Data:** Pengelolaan Data Guru (termasuk impor massal & cetak kartu identitas CR80 *WONG MIT CARD*), Data Siswa, Data Kelas, Mata Pelajaran, dan Jadwal Guru Mengajar.
- **Ekstrakurikuler:** Manajemen kegiatan ekstrakurikuler, multi-pembina (peran Guru Ekskul), daftar anggota, absensi, dan rekap ekskul.
- **Perangkat Ajar / Nilai Harian:** Pengelolaan bab & capaian (*assessmentChapters*), nilai per tahap (*assessmentScores*), generator TP/CP dan Tahapan melalui Apps Script, serta catatan PR per tahap. Kontrak source lokal dan status rollout dijelaskan di dokumentasi AI Bridge.
- **Pustaka Digital:** Katalog e-book PDF berbasis Google Drive (thumbnail sampul otomatis, pratinjau, layar penuh, unduh, dan impor JSON massal).
- **Pengaturan & Akun:** Konfigurasi identitas aplikasi/sekolah/akademik/sistem, toggle **watermark global**, **Pengaturan Akun** (kompresi foto profil), **Mode Gelap** (*iOS glassmorphism*), serta **Backup & Restore JSON**.

---

## Menjalankan Aplikasi

1. Buka `index.html` melalui server lokal statis (misalnya *Live Server* di VS Code pada `http://127.0.0.1:5500`) atau akses langsung melalui GitHub Pages.
2. Pada Firebase Authentication, pastikan provider **Email/Password** aktif dan domain GitHub Pages terdaftar di *Authorized domains*.
3. Login menggunakan **username** dan **password**. Aplikasi secara otomatis mengubah username menjadi format `username@wongmit.local` sebelum autentikasi.

---

## Konfigurasi & Keamanan

- Konfigurasi Firebase Web SDK untuk proyek `wongmit-app` berada di `js/firebase-init.js`.
- `FirebaseConfig.txt` dan folder referensi `_ref/` diabaikan oleh Git (`.gitignore`).
- **API Key** dibatasi di Google Cloud Console khusus untuk domain produksi `https://mitanbihulathfal.github.io/*` dan alamat uji lokal.
- Seluruh hak akses baca/tulis database dikendalikan oleh **`firestore.rules`** (default-deny).

---

## Dokumentasi

- [`gas-ai-bridge/README.md`](gas-ai-bridge/README.md) — Kontrak AI Bridge, audit CLASP, dan checklist validasi sebelum deployment. Konfigurasi CLASP menunjuk project GAS yang ada; jangan gunakan sebagai target staging. Simpan salinan remote di luar repo, dan jangan menjalankan `clasp pull` di direktori source lokal.

Dokumentasi teknis aktif berada di folder `docs/`:
- `AI_RULES.md` — Aturan pengembangan proyek
- `ARCHITECTURE.md` — Arsitektur, struktur file, dan dependensi CDN
- `FIRESTORE_SCHEMA.md` — Skema koleksi Firestore & ringkasan `firestore.rules`
- `PROJECT_STATUS.md` — Status progres & catatan teknis
- `ROADMAP.md` — Arah pengembangan jangka panjang
- `CHANGELOG.md` — Riwayat perubahan proyek

*(Dokumentasi historis v1 disimpan terpisah di `docs/archive-v1/`.)*

### Perangkat Ajar — Sprint 2.2

- Pada **Bab & TP/CP**, pilih acuan aktif Semester 1 dan 2. Pilihan tersimpan per akun, kelas, mapel, tahun ajaran, dan semester **di browser ini**; tidak mengubah pilihan guru lain. Acuan nonaktif tetap tersedia dalam **Lihat / Edit TP/CP**. Bab tanpa tautan acuan ditampilkan terpisah. Input Nilai, Rekap, dan ekspornya tidak dibatasi oleh acuan aktif.
- Preview mencentang semua bab secara default. Simpan hanya memproses bab tercentang; bab lama yang tidak dipilih tidak otomatis terhapus. Pengajuan selektif menyimpan daftar yang dipilih saja. Generate ulang pada sumber yang sama menambah bab baru tanpa mengganti TP/IKTP tersimpan; gunakan Edit untuk memperbarui teks yang sudah ada.
- Hapus dari acuan tidak menghapus bab penilaian, tahapan, atau nilai. Penghapusan melalui aplikasi diblokir apabila ditemukan dokumen nilai berisi data siswa. Tidak ada migrasi atau perubahan Rules; proteksi ini berlaku di frontend Sprint 2.2, bukan jaminan bagi client lama.
- Tautan `planItemKey` lama (termasuk judul tanpa spasi) tetap dibaca tanpa migrasi. Jika satu kunci lama cocok dengan beberapa bab, aplikasi tidak memilih tautan secara otomatis dan tetap memeriksa kemungkinan tautan tersebut sebelum menghapus.
- Uji staging: jalankan `node "D:\PROJECT\WONG_MIT_v2_STAGING\serve-local.cjs"`, lalu buka `http://localhost:5500/` dan periksa banner **STAGING · DATA UJI**. Gunakan akun uji dan jangan mengubah Pustaka Digital staging secara manual.