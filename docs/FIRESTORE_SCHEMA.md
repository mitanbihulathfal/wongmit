# WONG MIT v2 - FIRESTORE SCHEMA & RULES

Versi : 2.0 (Project: `wongmit-app`)
Status : ACTIVE (Tersinkronisasi dengan kode & `firestore.rules`)
Last Update : Desember 2026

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
| `settings/school` | `name`, `address`, `headmasterName`, `principalName`, `principalNip`, `schoolLogoDataUrl`, `headmasterSignatureDataUrl`, `schoolStampDataUrl`, `updatedAt`. |
| `settings/system` | `appName`, `tagline`, `version`, `maintenanceMode`, `appLogoDataUrl`, `faviconDataUrl`, `watermarkEnabled` (boolean), `watermarkSource` (`"aplikasi"` / `"sekolah"`), `updatedAt`. |
| `attendance/{date__classId__subjectId}` | `date`, `classId`, `subjectId`, `teacherId`, `academicYear`, `createdBy`, `updatedBy`, `submittedByUid`, `submittedByName`, `isSubstitute`, timestamp. |
| `attendance/{id}/records/{studentId}` | `studentId`, `status`, `note`, `updatedAt`. |
| `extracurriculars/{id}` | `name`, `description`, `coachUids`, `coachNames`, `coachUid`, `coachName`, `memberIds`, `isActive`, `createdByUid`, `createdByName`, timestamp. |
| `extracurricularAttendance/{sessionId}` | `extracurricularId`, `extracurricularName`, `date`, `records` (map `studentId -> status`), `notes`, `submittedByUid`, `submittedByName`, `isSubstitute`, timestamp. |
| `assessmentChapters/{chapterId}` | `classId`, `subjectId`, `academicYear`, `semester`, `order`, `title`, `tpText`, `stages[]` (`id`, `label`, `type`, `guide`), `createdByUid`, `createdByName`, timestamp. |
| `assessmentScores/{class_subject_chapter}` | `classId`, `subjectId`, `chapterId`, `academicYear`, `semester`, `scores` (data per siswa, nilai per ID tahap, `avg`), `createdByUid`, `updatedByUid`, `updatedByName`, `updatedAt`. |
| `homeworks/{homeworkId}` | `classId`, `subjectId`, `chapterId`, `stageId`, `text`, `dueDate`, `done`, `academicYear`, `semester`, `createdByUid`, `createdByName`, timestamp. |
| `digitalBooks/{bookId}` | `title`, `category`, `grade`, `subject`, `bookType`, `driveUrl`, `driveFileId`, `coverUrl`, `createdByUid`, `createdByName`, timestamp. |

*(Catatan: `activityLogs` tersedia di `firestore.rules`, tetapi belum dipanggil langsung oleh JS aktif.)*

---

### Koleksi Rencana Baru (Perangkat Ajar & AI TP/CP)
- `teachingPlans` — menyimpan hasil generate CP & TP per guru, kelas, mapel, semester, dan tahun ajaran (berisi teks saja, **tanpa** file PDF/base64).
  - Field utama: `teacherId`, `className`, `subjectId`, `subjectName`, `semesterScope`, `academicYear`, `cp`, `items` (array: `semester`, `chapterTitle`, `tp`, `iktp`), `notes`, `sourceType` (`library` | `upload_pdf` | `none`), `sourceTitle`, `libraryStatus` (`none` | `pending` | `approved` | `rejected`), `createdAt`, `updatedAt`.

---

# RINGKASAN `firestore.rules`

Seluruh akses data umum mensyaratkan `activeUser()` (login + `users/{uid}.isActive == true`). Default-deny berlaku untuk `{document=**}`.

| Koleksi | Hak Akses |
|---|---|
| `users/{uid}` | `get`: user sendiri atau Admin. `list`: Admin, atau Kepala Sekolah (khusus akun Guru Ekskul). `create`/`delete`: Admin. `update`: user sendiri (field profil pribadi terbatas) atau Admin. |
| `settings/{settingId}` | `read`: user aktif. `write`: Admin. |
| `teachers/{documentId}` | `read`: user aktif. `create`/`delete`: Admin. `update`: pemilik profil (field pribadi terbatas) atau Admin (tidak mengubah profil Admin aktif lain). |
| `students`, `classes`, `subjects`, `teachingAssignments` | `read`: user aktif. `write`: Admin. |
| `attendance` & `records` | `read`: user aktif. `create`/`update`: Admin atau Guru. `delete`: Admin. |
| `extracurriculars` | `read`: user aktif. `create`: Admin atau Kepala Sekolah. `update`/`delete`: Admin, Kepala Sekolah, atau pembina. |
| `extracurricularAttendance` | `read`: user aktif. `create`/`update`: pengelola atau Guru dengan `isSubstitute == true`. `delete`: pengelola. |
| `assessmentChapters`, `assessmentScores`, `homeworks` | `read`: user aktif. `create`/`update`: Admin, Kepala Sekolah, atau Guru. `delete`: Admin, Kepala Sekolah, atau pembuat/pengubah aktif. |
| `digitalBooks` | `read`: user aktif. `create`/`update`/`delete`: Admin atau Kepala Sekolah. |
| `activityLogs` | `read`/`write`: Admin. |

---

# CATATAN BACKUP & SKALABILITAS

- **Cakupan Backup JSON (`pengaturan.js`):** Saat ini mencakup `settings`, master data, `attendance` + `records`, dan koleksi ekstrakurikuler. **Belum mencakup:** `assessmentChapters`, `assessmentScores`, `homeworks`, `digitalBooks`, dan `activityLogs`.
- **Filter & Paginasi (Ditunda ke Tahun Ajaran Berikutnya):** Koleksi `homeworks` dan `digitalBooks` belum memakai filter tahun ajaran/semester maupun paginasi karena volume data saat ini masih ringan untuk kuota gratis Firestore.