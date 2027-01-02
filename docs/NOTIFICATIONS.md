# Pemberitahuan dan aktivitas akun

## Jadwal dan perilaku

- Seluruh jadwal memakai Asia/Jakarta. Trigger GAS berjalan setiap 15 menit. Slot pengiriman mulai pukul 18.00, 08.15, 10.00, dan 12.00 WIB. Eksekusi dapat bergeser satu siklus atau lebih saat GAS terlambat. Jika beberapa slot absensi terlewat, penjadwal mengambil taraf terakhir yang berlaku.
- Jadwal mengajar memakai penugasan yang tersedia dan master aktif. Satu dokumen dipakai untuk satu akun dan tanggal mengajar. Saat tanggal berganti, panel menampilkan **Hari Ini**. Jika eksekusi malam terlewat, GAS dapat membuat pemberitahuan internal sebelum slot pagi secara senyap.
- Pengingat absensi memakai satu dokumen per akun dan tanggal. Taraf baru memperbarui dokumen serta status belum dibaca. GAS memeriksa sesi tunggal, gabungan, dan pengganti dengan agregasi Firestore yang menghitung ID siswa aktif yang memiliki status valid. Potongan agregasi untuk satu sesi memakai `readTime` yang sama. Slot berikutnya mengecek Firestore lagi. Bila indeks agregasi belum siap, GAS memakai pembacaan catatan langsung untuk sisa eksekusi. Kegagalan pembacaan menggagalkan slot dan dapat dicoba ulang. Penyimpanan absensi memperbarui pemberitahuan terkait pada siklus antrean berikutnya.
- PR mengikuti jendela mulai pukul 18.00 WIB sehari sebelum tenggat hingga pukul 12.30 WIB pada tanggal tenggat. Satu dokumen per PR mencatat pengingat akun pembuat. Daftar PR Dashboard menyediakan tindakan penyetoran dan akses nilai. Tinjauan Pustaka dicatat untuk pemilik pengajuan, termasuk ketika perangkat ajar direvisi.
- Penjadwal memeriksa antrean antara pukul 06.00 dan 22.00 WIB. Event di luar jendela itu diproses pada jendela berikutnya. Sampai lima percobaan digunakan untuk pekerjaan Firestore yang gagal. Retry push dibatasi satu kali untuk respons kuota FCM yang eksplisit dan dicek ulang terhadap kondisi pemberitahuan. Pengiriman dengan hasil ambigu dilewati. Push absensi yang tertunda lebih dari satu jam sejak slot digantikan pemberitahuan internal.
- Retensi tampilan 30 hari. GAS mulai menghapus entri yang berusia 29 hari saat pembersihan harian, sehingga ada satu hari untuk menyelesaikan backlog sebelum batas 30 hari. Pembersihan dibatasi 350 entri per batch. Ketika absensi lengkap, entri pengingat absensi dihapus.
- Push bersifat generik. Browser harus mendukung Web Push, HTTPS, izin notifikasi, dan service worker. Saat logout, aplikasi menghapus ikatan lokal, meminta penghapusan dokumen perangkat sebagai pemilik, serta menutup notifikasi dan mencabut langganan browser. Jika koneksi putus atau sesi sudah berganti, dokumen perangkat lama bisa tersisa sampai FCM melaporkan token invalid. Service worker menolak kiriman dengan ikatan lama. Akun berikutnya harus mengaktifkan push kembali pada browser bersama. Browser lain milik akun yang sama tetap dapat menerima push.

## Kalender Akademik Sprint 3.5

- Hari libur mingguan dan rentang kalender aktif dengan opsi penonaktifan memblokir pengingat mengajar dan absensi berdasarkan tanggal tujuan di Asia/Jakarta. Pemeriksaan jadwal besok memakai tanggal besok. Penjadwal absensi berhenti sebelum mengambil jadwal, daftar siswa, dan catatan absensi untuk slot 08.15, 10.00, dan 12.00 WIB yang diblokir.
- Saat pengaturan berubah, siklus penjadwal mencari pengingat internal yang salah pada tanggal terkait dalam jendela 30 hari sebelumnya sampai besok. Penjadwal menghapus entri mengajar dan absensi saja. Panel dan lencana memperbarui hasil melalui listener yang sudah ada. Halaman riwayat berhalaman menyediakan **Muat Ulang**. Push yang sudah diterima perangkat tidak dapat ditarik kembali.
- Slot yang sudah dijalankan atau dilewati karena libur tetap tercatat. Perubahan kembali menjadi hari sekolah berlaku pada slot yang belum dijalankan. Percobaan ulang push memeriksa kalender dan kedaluwarsa. Pemeriksaan antrean absen pada hari libur melewati catatan siswa, sementara PR, keputusan Pustaka, dan housekeeping tetap diproses sesuai jendelanya.
- Setiap siklus relevan GAS menambah dua pembacaan dokumen ringan untuk akademik dan revisi, maksimum 192 per hari, sebelum penghematan dari slot yang dilewati. Pembacaan entri baru dibutuhkan saat revisi berubah, tanggal berganti, atau cache GAS kosong dengan TTL 6 jam. Perubahan kalender dapat menambah satu kueri per paket hingga 30 tanggal yang diblokir dan penghapusan sesuai jumlah pengingat lama. Dashboard memakai satu kueri per cache kosong, dengan read sesuai jumlah entri yang tanggal selesainya masih relevan atau minimum satu. Impor menulis sejumlah entri baru ditambah satu revisi. Angka ini merupakan estimasi lokal.
- Pengguna mengonfirmasi Rules Sprint 3.5 sudah terbit, indeks ascending collection group `accountFeed.date` aktif, dan `Notifications.gs` tersimpan di GAS tanpa error sintaks. Status terakhir yang dikonfirmasi untuk trigger `runNotificationScheduler` adalah dihentikan sementara saat rilis awal. Pengguna mengonfirmasi UAT produksi Sprint 3.5 berhasil, termasuk hotfix UI `05115eb`. Konfirmasi tersebut belum merinci pengaktifan kembali trigger, log eksekusi GAS, cakupan push, atau kuota aktual.

## Status produksi

- Pengguna mengonfirmasi FCM HTTP v1 dan FCM Registration API aktif, kunci publik VAPID tersimpan, serta akun layanan dan Script Properties GAS tersedia.
- Pengguna mengonfirmasi `Notifications.gs` sudah disimpan di GAS, Firestore Rules sudah diterbitkan, dan kedua indeks komposit `accountFeed` sudah berstatus Enabled.
- Frontend `781f0f7` dan hotfix `64c76d2` terbit di GitHub Pages. Hotfix menampilkan daftar mapel dan satu tautan per kelas yang membuka kelas serta tanggal lewat Mapel Otomatis.
- Pengguna mengonfirmasi UAT produksi berhasil untuk pemberitahuan dan aktivitas akun, pengingat absensi individual, hotfix tautan absensi gabungan, dan push saat aplikasi ditutup. Rancangan trigger adalah `runNotificationScheduler` setiap 15 menit. Konfirmasi UAT mencakup hasil pengiriman, dengan rincian konfigurasi dan log eksekusi trigger belum ditinjau langsung.
- Pemantauan kuota produksi melalui Firestore Usage dan riwayat eksekusi GAS masih terjadwal untuk 3–7 hari kegiatan sekolah normal.

## Referensi konfigurasi

1. Pada proyek Firebase yang ada, aktifkan **Firebase Cloud Messaging API (HTTP v1)** dan **FCM Registration API** jika diperlukan. Di **Project settings → Cloud Messaging → Web Push certificates**, buat atau pilih pasangan VAPID dan salin **kunci publik** ke `settings/notifications.vapidPublicKey` di Firestore. [Firebase Web Messaging](https://firebase.google.com/docs/cloud-messaging/web/get-started)
2. Siapkan service account khusus penjadwal. Beri **Cloud Datastore User** (`roles/datastore.user`) dan peran terbatas dengan izin `cloudmessaging.messages.create`. Peran bawaan **Firebase Cloud Messaging API Admin** (`roles/firebasecloudmessaging.admin`) juga menyediakan izin pengiriman. Simpan JSON akun layanan sebagai nilai **Script Property** `NOTIFICATIONS_SERVICE_ACCOUNT` dalam GAS yang sudah ada. Gunakan `FIREBASE_PROJECT_ID` yang sudah dipakai AI Bridge. Batasi akses editor GAS karena editor dapat mengakses Script Properties. [FCM HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api), [IAM FCM](https://docs.cloud.google.com/iam/docs/roles-permissions/firebasecloudmessaging)
3. Terbitkan Rules dan indeks dari source Sprint 3.4. `firebase deploy --only firestore:indexes --project wongmit-app` dan `firebase deploy --only firestore:rules --project wongmit-app` memakai berkas konfigurasi proyek. Periksa indeks sudah siap sebelum frontend dan trigger aktif.
4. Muat `Notifications.gs` ke project Apps Script yang sama. Dari editor, jalankan `installNotificationTrigger` satu kali menggunakan akun operator yang ditunjuk. Konfirmasi ada satu trigger `runNotificationScheduler` setiap 15 menit di tab **Triggers**. Modul ini tidak memerlukan deployment web app AI Bridge baru.
5. Setelah frontend terbit, aktifkan push dari **Pengaturan Akun**. Lakukan UAT menggunakan dua akun dan browser atau perangkat terpisah, termasuk pergantian akun di browser bersama, penolakan izin, penggantian guru dan penerimaan saat halaman tertutup. Verifikasi trigger di **Executions** dan konsumsi kuota di **Firestore Usage**.

Konfigurasi ini memakai Firestore Spark dan FCM. Kredensial rahasia tetap di sisi server. Jika kebijakan organisasi memblokir pembuatan kunci akun layanan atau pemasangan trigger, selesaikan kebijakan akses bersama administrator proyek sebelum aktivasi.

## Perkiraan kuota tambahan

Contoh untuk 25 akun aktif, 12 kelas, 50 sesi kelas dan mapel per hari, rata-rata 25 siswa per kelas, serta satu perangkat aktif per akun. Perkiraan mencakup penjadwal, antrean, dan penggunaan panel ringan.

| Sumber | Sebelum audit per hari | Sesudah audit per hari |
|---|---:|---:|
| Unit read Firestore | 6.000–10.000 | 3.500–8.000 |
| Write Firestore | 250–450 | 250–450 |
| Delete Firestore pada penggunaan stabil | 150–300 | 150–300 |
| Panggilan GAS UrlFetch | 400–900 | 800–1.350 |
| Eksekusi trigger GAS | 96 | 96 |

Simulasi penjadwal memakai 15, 35, dan 50 sesi selesai pada tiga slot, serta 64 siklus antrean. Dengan logika pengingat yang sama, jalur dokumen memodelkan 6.309 unit read dan 736 permintaan. Jalur agregasi memodelkan 3.474 unit read dan 1.141 permintaan, atau **2.835 read lebih sedikit** dengan **405 permintaan tambahan**. Sebanyak 3.375 read catatan siswa digantikan oleh 540 agregasi, dengan asumsi tarif minimum satu unit read per kueri kecil. Kedua jalur menghasilkan 75 write, 75 delete, dan 65 percobaan push. Simulasi ini mengecualikan operasi browser, pekerjaan PR dan Pustaka, backlog retensi, serta permintaan OAuth.

Jumlah sesi yang selesai sebelum masing-masing slot, penggunaan panel, dan kesiapan indeks memengaruhi hasil produksi. Saat fallback pembacaan catatan aktif, read dapat mendekati estimasi awal. Firestore Spark menyediakan 50.000 read, 20.000 write, dan 20.000 delete per hari. Kuota harian Firestore direset sekitar tengah malam waktu Pasifik, sehingga berbeda dari grafik bergulir 24 jam. Kuota UrlFetch GAS mulai dari 20.000 panggilan per hari untuk akun konsumen. [Kuota Firestore](https://firebase.google.com/docs/firestore/pricing), [Kuota Apps Script](https://developers.google.com/apps-script/guides/services/quotas)

Panel **Belum Dibaca** memakai hasil listener badge. Panel **Semua** dan **Aktivitas** membuka listener maksimal sepuluh entri selama panel terbuka. Riwayat lengkap memakai kueri berhalaman. Dashboard memakai pembacaan sekali jalan serta cache master lima menit dengan satu permintaan aktif yang dapat dibagi. Listener pengaturan global dilepas ketika sesi akun berubah.

## Verifikasi lokal

- Node menjalankan 317 tes regresi dan 8 tes baru dengan mock scheduler dan service worker. Simulasi mencakup dua akun, tiga taraf absensi, mapel gabungan, guru pengganti, kegagalan baca, PR, deduplikasi, retry FCM, dan retensi.
- Firestore Emulator lulus 11 skenario lama dan 4 skenario Sprint 3.4. Uji REST GAS lokal memakai data sintetis pada emulator dan respons FCM tiruan.
- Chrome lokal memakai data dan SDK Firebase tiruan pada desktop 1280 px serta HP 320 dan 390 px dalam kombinasi terang dan gelap. Pemeriksaan mencakup badge, filter, pagination, tautan Absensi, pergantian tanggal WIB, registrasi token tiruan, penolakan izin, logout, dan pergantian akun.
- Regresi Node untuk rilis frontend mencakup koreksi sintaks `readTime` di modul GAS.
- Audit akhir menjalankan ulang **329 tes Node** dan **15 skenario Rules Emulator**. Uji REST tambahan pada emulator memverifikasi 25 ID siswa, status valid, snapshot konsisten, dan sesi yang masih kurang ketika hanya ada catatan siswa lama. Mock browser API memverifikasi listener badge bersama dan urutan pencabutan perangkat.
