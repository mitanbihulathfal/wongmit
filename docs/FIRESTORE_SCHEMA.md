# WONG MIT v2 - FIRESTORE SCHEMA & RULES

Versi : 2.0 (Project: `wongmit-app`)
Status : ACTIVE (Tersinkronisasi dengan kode & `firestore.rules`)
Baseline frontend : Sprint 3.6 · `bde9c92`

Rules Sprint 3.4 sudah diterbitkan dan kedua indeks komposit `accountFeed` berstatus Enabled menurut konfirmasi pengguna. Hotfix `64c76d2` memakai konteks kelas dan tanggal pada tautan dari entri pengingat yang sudah ada.

Checklist Panduan Penyiapan Sprint 3.6 disimpan di `localStorage` per akun dan browser. [Penyimpanan checklist dan pembacaan Pengaturan](ARCHITECTURE.md#panduan-penyiapan-sprint-36)

---

# PRINSIP UTAMA

- **Firebase Authentication** mengelola login & session.
- **Cloud Firestore** menjadi sumber data utama (*Single Source of Truth*).
- File PDF Pustaka Digital disimpan di **Google Drive**; Firestore hanya menyimpan metadata dan tautan/ID Drive.
- Foto profil & aset logo/stempel/tanda tangan disimpan sebagai *data URL* terkompresi (`photoDataUrl` dibatasi maksimum **100.000 karakter** di rules).
- Operasi impor/restore massal dipecah menjadi batch chunk **400–450 dokumen**.

---

# KOLEKSI & DOKUMEN AKTUAL

| Koleksi / Dokumen | Field Utama yang Dipakai Kode |
|---|---|
| `users/{uid}` | `displayName`, `username`, `role`, `roles`, `isActive`, `teacherId`, `photoDataUrl`, `birthPlace`, `birthDate`, `serviceStartYear`, `phone`, `lastEducation`, `updatedAt`. |
| `teachers/{teacherId}` | `name`, `roles`, `status`, `uid`, `username`, `legacy`, timestamp + salinan field profil pribadi dari halaman akun. |
| `students/{studentId}` | `nisn`, `name`, `gender`, `birthPlace`, `birthDate`, `classId`, `academicYear`, `status`, `legacy`, timestamp. |
| `classes/{classId}` | `name`, `homeroomTeacherId`, `status`, `legacy` (saat create), `createdAt`, `updatedAt`. |
| `subjects/{subjectId}` | `name`, `group`, `status`, `legacy` (saat create), `createdAt`, `updatedAt`. |
| `teachingAssignments/{id}` | `teacherId`, `classId`, `subjectId`, `days` (array), `status`, timestamp. |
| `settings/academic` | `academicYear`, `semester`, `holidays`, `updatedAt`. |
| `academicCalendar/{entryId}` | `name`, `type`, `startDate`, `endDate`, `description`, `active`, `suppressReminders`, `source`, `importKey`. |
| `calendarState/revision` | `updatedAt` dengan timestamp server setiap mutasi kalender. |
| `settings/school` | `name`, `address`, `headmasterName`, `principalName`, `principalNip`, `schoolLogoDataUrl`, `headmasterSignatureDataUrl`, `schoolStampDataUrl`, `updatedAt`. |
| `settings/system` | `appName`, `tagline`, `version`, `maintenanceMode`, `appLogoDataUrl`, `faviconDataUrl`, `watermarkEnabled` (boolean), `watermarkSource` (`"aplikasi"` / `"sekolah"`), `updatedAt`. |
| `attendance/{date__classId__subjectId}` | `date`, `classId`, `subjectId`, `teacherId`, `academicYear`, `createdBy`, `updatedBy`, `submittedByUid`, `submittedByName`, `isSubstitute`, timestamp. |
| `attendance/{id}/records/{studentId}` | `studentId`, `status`, `note`, `updatedAt`. |
| `extracurriculars/{id}` | `name`, `description`, `coachUids`, `coachNames`, `coachUid`, `coachName`, `memberIds`, `isActive`, `createdByUid`, `createdByName`, timestamp. |
| `extracurricularAttendance/{sessionId}` | `extracurricularId`, `extracurricularName`, `date`, `records` (map `studentId -> status`), `notes`, `submittedByUid`, `submittedByName`, `isSubstitute`, timestamp. |
| `assessmentChapters/{chapterId}` | `classId`, `subjectId`, `academicYear`, `semester`, `order`, `title`, `tpText`, `stages[]` (`id`, `label`, `type`, `guide`), `createdByUid`, `createdByName`, `planItemKey` opsional, timestamp. |
| `assessmentScores/{class_subject_chapter}` | `classId`, `subjectId`, `chapterId`, `academicYear`, `semester`, `scores` (data per siswa, nilai per ID tahap, `avg`), `createdByUid`, `updatedByUid`, `updatedByName`, `updatedAt`. |
| `homeworks/{homeworkId}` | `classId`, `subjectId`, `chapterId`, `stageId`, `text`, `dueDate`, `done`, `academicYear`, `semester`, `createdByUid`, `createdByName`, timestamp. |
| `digitalBooks/{bookId}` | `title`, `category`, `grade`, `subject`, `bookType`, `driveUrl`, `driveFileId`, `coverUrl`, `createdByUid`, `createdByName`, timestamp. |

`activityLogs` dipakai jalur backup/restore. Riwayat individual Sprint 3.4 memakai `accountFeed`.

## Kalender Akademik

- Tanggal memakai `YYYY-MM-DD` WIB dengan kedua ujung rentang inklusif. `active` menentukan apakah kegiatan tampil di Dashboard dan berlaku untuk penjadwal. `suppressReminders` memengaruhi pengingat mengajar dan absensi ketika kegiatan aktif.
- Akun aktif dapat membaca kalender. Admin dan Kepala Madrasah dapat membuat, mengubah, dan menghapus entri dengan memperbarui dokumen revisi pada transaksi yang sama. Rules mempertahankan hak Admin pada `settings`, termasuk libur mingguan.
- Template tahun 2027 bersumber dari SKB 3 Menteri Nomor 1205 Tahun 2026, Nomor 3 Tahun 2026, dan Nomor 2 Tahun 2026, ditetapkan 15 September 2026. Terdapat 17 entri libur nasional untuk 18 hari, termasuk 10–11 Maret, dan 8 entri cuti bersama untuk 8 hari, termasuk 9, 12, dan 15 Maret. Entri template diawali nonaktif, dengan pilihan mengaktifkan saat konfirmasi. [Lampiran SKB dari JDIH PANRB](https://jdih.menpan.go.id/dokumen-hukum/keputusan-bersama-menteri-agama-menteri-ketenagakerjaan-dan-menteri-pendayagunaan-aparatur-negara-2131) · [Ringkasan Kemensetneg](https://www.setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027/)
- Gunakan tambah manual untuk WHQ (Walimatul Hidaq), kegiatan tahunan Yayasan Islamadina yang melibatkan MITA. Jenis yang sesuai adalah **Kegiatan Yayasan**. Pengelola memilih opsi pengingat sesuai kebutuhan.
- Format CSV mengikuti template di layar. Gunakan tanggal ISO, nilai `true` atau `false` pada kedua kolom pilihan, dan kutip nilai yang memuat koma atau baris baru. Tanggal selesai kosong berarti satu hari. Preview menandai kesalahan dan dapat ditinjau sebelum impor. Maksimal 250 entri atau 256 KB per berkas.
- Deduplikasi impor memakai nama yang dinormalisasi dan tanggal inklusif. `importKey` menyimpan identitas asal entri template atau CSV agar impor ulang tetap melewati entri yang sudah diedit. Entri manual yang cocok dipertahankan. Kalender memiliki penyimpanan tersendiri di luar snapshot Backup & Restore versi 1.

## Pemberitahuan dan aktivitas Sprint 3.4

| Path | Field dan akses |
|---|---|
| `users/{uid}/accountFeed/{id}` | `category`, `kind`, `createdAt`, `unread`. Pemberitahuan juga dapat memiliki `date`, `classes[]`, `tier`, `attendanceKeys[]`, konteks PR atau keputusan dan penanda revisi Pustaka. Rules memberi pemilik akun aktif hak membaca, mencatat jenis aktivitas yang diizinkan dengan timestamp server, dan mengubah `unread` dari pemberitahuan menjadi `false`. Backend membuat pemberitahuan dan membersihkan riwayat. |
| `users/{uid}/pushDevices/{bindingId}` | `token`, `updatedAt`. Pengaturan perangkat hanya dapat dibaca, didaftarkan, dan dicabut oleh pemilik sesuai Rules. Backend membaca token untuk pengiriman dan menghapus token invalid. Setiap browser yang diaktifkan memiliki dokumen sendiri. |
| `notificationEvents/{id}` | `uid`, `type`, `sourceId`, `createdAt`, serta penerima dan keputusan untuk Pustaka. Aplikasi hanya dapat membuat event yang cocok dengan write sumber pada transaksi yang sama. Backend memproses, menyimpan percobaan ulang jika perlu, dan menghapus event selesai. |
| `settings/notifications` | `vapidPublicKey`, kunci publik Web Push dari Firebase. Mengikuti Rules pengaturan yang ada. |

Absensi baru juga menyimpan `subjectIds[]` pada dokumen sesi, sedangkan `subjectId` dan format ID sesi tetap menjadi jalur lookup utama. GAS mengenali ID mapel tunggal dan ID gabungan lama. Status pekerjaan diambil dari cakupan catatan siswa aktif dengan status kehadiran yang valid.

Indeks Sprint 3.4 tercantum di [firestore.indexes.json](../firestore.indexes.json). Query panel memakai urutan `createdAt` dengan filter `unread` atau `category`. Indeks collection group mendukung pembersihan berdasarkan `createdAt` dan pencarian pemberitahuan absensi berdasarkan `attendanceKeys`. Pembersihan riwayat otomatis memakai query serta delete terjadwal.

---

## Perangkat Ajar dan publikasi

| Bentuk dokumen `teachingPlans/{planId}` | Isi dan siklus |
|---|---|
| Acuan pribadi (`tp_…`) | `createdByUid`, `teacherId`, `className`, `subjectId`, `subjectName`, `academicYear`, `semesterScope`, `cp`, `items`, `notes`, `sourceType` (`none`, `upload_pdf`, `library`), `sourceTitle`, `curriculum` opsional, dan timestamp. Item berisi `semester`, `chapterTitle`, `tp`, `iktp`, serta metadata materi opsional. Dokumen baru berstatus `none` atau memakai nilai bawaan tersebut. |
| Salinan pengajuan (`tp_library_…`) | Berawal `pending` dengan identitas pemilik dan `submittedByName`. Aplikasi menyalin teks acuan dan bab tersimpan, termasuk ringkasan panduan pada `notes`. Peta nilai siswa dan objek tahapan tidak disalin. Salinan yang `rejected` dapat diajukan ulang. |
| Salinan revisi (`<id-versi-terbit>_rev`) | Satu slot untuk setiap versi terbit. `revisionOf` menunjuk versi asal, `previousVersion` berisi `reviewedAt` asal atau `createdAt` untuk data lama, dan `editedByUid` mencatat editor. Identitas pemilik dan konteks publikasi dipertahankan. Slot yang ditolak dapat dipakai kembali. |
| Hasil peninjauan | Admin atau Kepala Madrasah mengubah pengajuan `pending` menjadi `approved` atau `rejected`, dengan `reviewedByUid`, `reviewedByName`, `reviewedAt`, dan `updatedAt`. Koleksi Pustaka menampilkan salinan terbit `approved` bersama buku. |

- Acuan Seni dan Budaya disimpan per jenis seni. Field opsional `art` berisi `type`, `name`, `selectionIds` untuk identitas cakupan bab kurasi, `themes[]` dengan `id` dan `title` untuk bab tersimpan, `extra` untuk kompatibilitas dokumen lama, dan `warning`. Setiap bab merujuk materi melalui `materialId`. `curriculum.cp.guide` menyimpan judul dan URL panduan BSKAP. Kunci sumber acuan mencakup jenis seni. Bab penilaian memakai identitas acuan dan item tertaut sehingga judul yang sama di dua jenis seni tetap memiliki dokumen dan nilai terpisah.
- Bab penilaian seni menyimpan `art.type` dan `art.name`. Bab tertaut juga dapat menyimpan `art.theme` dan `art.extra`. Bab manual memakai jenis seni aktif dalam identitasnya, sehingga judul yang sama dapat disimpan di beberapa jenis. Pengajuan Pustaka menyimpan `artTypes[]` sebagai nama jenis seni serta referensi dan panduan dalam teks. Salinan revisi mempertahankan metadata publikasi asal. Field seni opsional untuk dokumen lama.

- Selama revisi diajukan atau ditolak, versi terbit tetap tersedia. Saat revisi disetujui, transaksi membaca dan mencocokkan versi asal, menghapus dokumen asal, dan mengesahkan revisi pada ID revisi yang sama. Rules mencocokkan slot, pemilik, konteks dan versi serta mensyaratkan dokumen asal hilang setelah persetujuan atomik. Versi asal yang sudah berubah atau hilang membatalkan persetujuan.
- Pengaju asli atau reviewer dapat mengusulkan revisi dari versi terbit. Reviewer dapat meninjau salinan `tp_library_` dan menghapus publikasi. Acuan pribadi hanya dapat diperbarui pemilik dengan batas status dan field tinjauan. Acuan lama dapat mempertahankan status atau kembali dari `approved` ke `pending` sesuai Rules. Pemilik hanya boleh menghapus dokumen miliknya yang belum disetujui. Admin dan Kepala Madrasah memiliki hak hapus Rules. Akses baca `teachingPlans` tersedia untuk seluruh akun aktif. Penyaringan acuan pribadi per pemilik di UI tidak memberi kerahasiaan di Rules.
- Bab penilaian memakai `assessmentChapters` dengan `planItemKey` opsional, dan nilai disimpan terpisah di `assessmentScores` dengan ID tahap sebagai kunci per siswa. Ekspor dan pengajuan Perangkat Ajar memproyeksikan isi ajar tanpa nilai. Menghapus item dari acuan tidak ikut menghapus bab, tahapan, atau nilai. UI dan transaksi frontend memeriksa dokumen nilai, termasuk nilai 0, untuk memblokir penghapusan atau perubahan struktur bab bernilai. Struktur mencakup jumlah, urutan, ID, dan jenis tahap. Label serta panduan tetap dapat diedit. Rules mengatur akses berdasarkan role/pemilik dan tidak menerapkan pemeriksaan relasi nilai ini.

# RINGKASAN `firestore.rules`

Akses koleksi operasional mensyaratkan `activeUser()` (login + `users/{uid}.isActive == true`). Default-deny berlaku untuk `{document=**}`.

| Koleksi | Hak Akses |
|---|---|
| `users/{uid}` | `get`: user sendiri atau Admin. `list`: Admin, atau Kepala Sekolah (khusus akun Guru Ekskul). `create`/`delete`: Admin. `update`: user sendiri (field profil pribadi terbatas) atau Admin untuk akun lain. |
| `settings/{settingId}` | `read`: user aktif. `write`: Admin. |
| `teachers/{documentId}` | `read`: user aktif. `create`/`delete`: Admin. `update`: pemilik profil (field pribadi terbatas) atau Admin untuk dokumen yang tidak tertaut ke UID atau teacherId sendiri. |
| `students`, `classes`, `subjects`, `teachingAssignments` | `read`: user aktif. `write`: Admin. |
| `attendance` & `records` | `read`: user aktif. `create`/`update`: Admin atau Guru. `delete`: Admin. |
| `extracurriculars` | `read`: user aktif. `create`: Admin atau Kepala Sekolah. `update`/`delete`: Admin, Kepala Sekolah, atau pembina. |
| `extracurricularAttendance` | `read`: user aktif. `create`/`update`: pengelola atau Guru dengan `isSubstitute == true`. `delete`: pengelola. |
| `assessmentChapters`, `assessmentScores`, `homeworks` | `read`: user aktif. `create`/`update`: Admin, Kepala Sekolah, atau Guru. `delete`: Admin, Kepala Sekolah, atau pembuat aktif. Khusus nilai, pengubah terakhir juga dapat menghapus. |
| `digitalBooks` | `read`: user aktif. `create`/`update`/`delete`: Admin atau Kepala Sekolah. |
| `teachingPlans` | `read`: akun aktif. Akses tulis mengikuti kepemilikan, status, dan hak reviewer seperti di atas. |
| `activityLogs` | `read`/`write`: Admin. |

---

## Backup dan restore JSON

- `pengaturan.js` memakai format `wongmit-v2-firestore-backup` versi 1. Cakupan akun Admin meliputi `settings`, `users`, `teachers`, `classes`, `subjects`, `teachingAssignments`, `students`, `attendance` beserta subkoleksi `records`, `extracurriculars`, `extracurricularAttendance`, `assessmentChapters`, `assessmentScores`, `homeworks`, `digitalBooks`, dan `activityLogs`. Kegagalan baca `activityLogs` dicatat dan koleksi tersebut dilewati.
- `teachingPlans`, akun/password Firebase Authentication, dan file PDF Drive berada di luar snapshot. `users` berisi profil Firestore.
- Restore memvalidasi format dan melindungi status akun Admin yang sedang dipakai. Batch maksimal 400 operasi menimpa dokumen dengan ID sama. Dokumen di luar snapshot tetap ada. Setiap batch mengikuti Rules dan kegagalan dapat terjadi setelah batch sebelumnya berhasil.
