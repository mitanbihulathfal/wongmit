# WONG MIT v2 - AI DEVELOPMENT RULES

Version : 2.0 (Firebase & GitHub Pages)
Status  : ACTIVE
Baseline frontend : Sprint 3.6 · `bde9c92`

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
- Hosting: GitHub Pages produksi di https://mitanbihulathfal.github.io/wongmit/ dari branch `main`.
- Database & Auth: Firebase Authentication & Cloud Firestore (project: `wongmit-app`)
- Aset/E-Book PDF: Google Drive (via link & thumbnail)
- AI: Apps Script AI Bridge untuk TP/CP dan Tahapan Pertemuan pada Perangkat Ajar (`#penilaian`).
- Version Control: Git & GitHub

---

## Pedoman kerja dan rilis

1. Hemat waktu dan token. Baca source, riwayat dan dokumen yang relevan dengan tugas. Hindari audit berulang, refactor yang tidak diminta, dan perluasan lingkup.
2. Kerjakan perubahan kecil langsung di source utama. Sesuaikan pengujian dengan risiko dan jalur yang berubah. Gunakan staging hanya jika perubahan berisiko tinggi memerlukannya dan pengguna menyetujuinya.
3. Pertahankan fitur stabil, terutama Dashboard, Absensi, Rekap, Ekstrakurikuler, Perangkat Ajar, Pustaka Digital, dan Pengaturan. Jaga tema terang/gelap, sticky topbar, Back to Top, aksi Absensi, dan header Rekap sesuai area yang disentuh.
4. Ikuti izin pengguna untuk commit, push, dan deployment. Perubahan Firestore Rules memerlukan audit dan izin eksplisit. Simpan kredensial dan rahasia di luar Git. Pertahankan pengabaian file lokal seperti `FirebaseConfig.txt` dan `_ref/`.
5. Laporkan pengujian berdasarkan bukti. Bedakan simulasi, emulator, staging, dan UAT produksi. Catat bug di luar lingkup tanpa langsung mengubahnya.
6. Lakukan housekeeping setelah pekerjaan. Bersihkan artefak sementara yang dibuat untuk tugas dan periksa `git status` serta `git diff --check`. Pertahankan skrip tes permanen, `package.json`, `package-lock.json`, dan dependensi yang diperlukan. Jaga `node_modules` di luar Git.
7. Perbarui dokumentasi yang relevan setelah pekerjaan. Simpan PDF sumber di Drive atau proses teks unggahan di browser. Simpan hanya hasil teks dan metadata Perangkat Ajar di Firestore.
8. Setiap fitur baru yang membutuhkan konfigurasi operasional wajib dievaluasi untuk dimasukkan ke Panduan Penyiapan di Pengaturan. Jika fitur menambah atau mengubah langkah penyiapan, perbarui petunjuk, tautan, dan checklist terkait sebelum rilis sesuai dependensi dan hak akses yang berlaku. Gunakan data yang sudah dimuat untuk indikator otomatis dan checklist lokal untuk langkah yang memerlukan peninjauan operator.
