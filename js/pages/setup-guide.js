import { canManageCalendar } from "../academic-calendar.js";

export function canAccessSetupGuide(profile) {
  return profile?.isActive === true && canManageCalendar(profile);
}

function guideStages(isAdmin) {
  return [
    {
      title: "Identitas madrasah dan profil",
      hint: isAdmin
        ? "Lengkapi identitas resmi di Sekolah. Setiap pengguna dapat memperbarui foto dan biodatanya di Pengaturan Akun."
        : "Tinjau identitas resmi di Sekolah dan sampaikan koreksi kepada Admin. Foto dan biodata pribadi dapat diperbarui di Pengaturan Akun.",
      indicator: "school",
      links: [["#pengaturan?tab=school", isAdmin ? "Pengaturan Sekolah" : "Lihat identitas madrasah"], ["#akun", "Pengaturan Akun"]],
      checks: [["school", "Nama, alamat, identitas Kepala Madrasah, dan logo sudah diperiksa pada pratinjau atau dokumen keluaran."]]
    },
    {
      title: "Periode dan Kalender Akademik",
      hint: `${isAdmin ? "Tetapkan" : "Tinjau bersama Admin"} tahun ajaran, semester, dan libur mingguan sebelum menyiapkan data siswa dan jadwal. Tinjau tanggal, status aktif, dan opsi pengingat setiap agenda kalender yang relevan.`,
      indicator: "academic",
      links: [["#pengaturan?tab=academic", "Pengaturan Akademik dan Kalender"]],
      checks: [
        ["period", "Tahun ajaran, semester, dan libur mingguan sesuai ketetapan madrasah."],
        ["calendar", "Agenda kalender yang relevan sudah ditinjau, termasuk tanggal, status aktif, dan dampaknya pada pengingat."]
      ]
    },
    {
      title: "Master data guru, kelas, mapel, dan siswa",
      hint: `${isAdmin ? "Siapkan" : "Tinjau bersama Admin"} data guru, kelas, dan mata pelajaran sebelum menempatkan siswa ke kelas dan tahun ajaran yang sesuai. Periksa status aktif dan data ganda.${isAdmin ? " Untuk guru baru, Tambah Guru juga menyiapkan akun login." : ""}`,
      links: [["#guru", "Data Guru"], ["#kelas", "Data Kelas"], ["#mapel", "Mata Pelajaran"], ["#siswa", "Data Siswa"]],
      checks: [["masters", "Sampel data guru, kelas, mapel, dan penempatan siswa sudah dicocokkan dengan data madrasah."]]
    },
    {
      title: "Penugasan dan jadwal mengajar",
      hint: `${isAdmin ? "Atur" : "Tinjau bersama Admin"} pasangan guru, kelas, mapel, dan hari di Guru Mengajar. Jadwal aktif menjadi dasar sesi baru di Absensi Harian dan pengingat mengajar.`,
      links: [["#gurumengajar", isAdmin ? "Guru Mengajar" : "Lihat jadwal guru"]],
      checks: [["schedule", "Sampel jadwal aktif sudah dicocokkan dengan guru pengampu, kelas, mapel, hari, dan kalender."]]
    },
    {
      title: "Akun pengguna dan hak akses",
      hint: isAdmin
        ? "Periksa tautan akun ke data guru, peran, dan status aktif di menu Guru. Untuk penyiapan akun di luar menu Guru, koordinasikan Firebase Authentication dan profil Firestore dengan administrator proyek."
        : "Koordinasikan akun, tautan ke data guru, peran, dan status aktif dengan Admin. Tinjau peran dan penugasan akun sendiri di Pengaturan Akun.",
      links: [...(isAdmin ? [["#guru", "Kelola data dan akun guru"]] : []), ["#akun", "Periksa profil akun sendiri"]],
      checks: [["accounts", "Login dan hak akses Admin, Kepala Madrasah, dan Guru sudah diuji dengan akun uji, termasuk akses Guru ke kelas dan mapel penugasannya."]]
    },
    {
      title: "Pustaka Digital, kurikulum, dan Generate AI",
      hint: "Periksa buku dan akses PDF Drive. Di Perangkat Ajar, pilih kelas, mapel, periode, dan sumber yang cocok. Untuk Tanpa Buku, cocokkan kurasi yang tersedia dengan referensi kurikulum dan tinjau draf sebelum dipakai.",
      links: [["#pustaka", "Pustaka Digital"], ["#penilaian", "Perangkat Ajar"]],
      checks: [
        ["references", "Sampel buku atau referensi kurikulum telah ditinjau dan sesuai dengan kelas, mapel, serta semester."],
        ["ai", "Generate TP/CP dan Tahapan sudah diuji dengan konteks yang sesuai. Hasil AI sudah ditinjau dan dapat dibedakan dari draf tahapan lokal."]
      ]
    },
    {
      title: "Uji kesiapan operasional",
      hint: "Gunakan akun dan data uji sebelum operasional. Libatkan Guru untuk mencoba alur dengan penugasannya serta Kepala Madrasah untuk meninjau hasil sesuai hak akses.",
      links: [["#absensi", "Absensi Harian"], ["#rekap", "Rekap"], ["#penilaian", "Perangkat Ajar dan Penilaian"], ["#pemberitahuan", "Pemberitahuan &amp; Aktivitas"], ["#akun", "Push perangkat"]],
      checks: [
        ["attendance", "Guru menguji Absensi Harian pada hari terjadwal dan membuka kembali sesi dari Absensi Tersimpan."],
        ["recap", "Filter Rekap dan sampel ekspor cocok dengan sesi tersimpan, termasuk sesi gabungan saat memfilter salah satu mapel."],
        ["assessment", "Sampel bab, input nilai harian, dan hasil Rekap Siap RDM sudah diverifikasi."],
        ["notifications", "Pemberitahuan terjadwal dan tautannya sudah diuji. Push juga sudah diuji pada perangkat yang mengaktifkannya bila digunakan."]
      ]
    },
    {
      title: "Backup dan pemeliharaan berkala",
      hint: `${isAdmin ? "Ekspor" : "Konfirmasikan kepada Admin bahwa ia telah mengekspor"} snapshot JSON dari Sistem → Backup &amp; Restore dan simpan di lokasi terbatas. Siapkan arsip terpisah untuk Kalender Akademik, Perangkat Ajar, akun Firebase Authentication, dan file Drive di luar cakupan snapshot.`,
      links: isAdmin ? [["#pengaturan?tab=system", "Sistem dan Backup &amp; Restore"]] : [],
      checks: [
        ["backup", "Export Backup JSON dan pemeriksaan isinya sudah dilakukan. Cakupan arsip terpisah dan lokasi penyimpanannya sudah ditetapkan."],
        ["maintenance", "Penanggung jawab dan jadwal peninjauan backup, periode akademik, akses akun, serta kuota layanan sudah disepakati."]
      ]
    }
  ];
}

export function renderSetupGuide(profile) {
  if (!canAccessSetupGuide(profile)) return "";
  const stages = guideStages(profile.role === "admin");
  return `<section class="settings-panel setup-guide" data-settings-panel="guide" aria-labelledby="settingsDetailTitle" hidden>
    <div class="settings-card setup-guide-overview">
      <p>Ikuti tahapan sesuai urutan dan centang setelah pemeriksaan. Tinjau ulang checklist saat periode, data, atau konfigurasi berubah.</p>
      <strong data-guide-progress-text role="status"></strong>
      <progress data-guide-progress value="0" max="${stages.reduce((total, stage) => total + stage.checks.length, 0)}" aria-label="Progres checklist penyiapan"></progress>
      <p>Checklist disimpan per akun di browser ini. Progres merangkum konfirmasi Anda dan bisa hilang jika data situs dihapus.</p>
      <p data-guide-storage-status role="status" hidden></p>
    </div>
    <ol class="setup-guide-stages">
      ${stages.map((stage, index) => `<li>
        <details class="settings-card setup-guide-stage">
          <summary><span>${index + 1}. ${stage.title}</span><small data-guide-stage-status></small></summary>
          <div class="setup-guide-stage-body">
            <p>${stage.hint}</p>
            ${stage.indicator ? `<p class="setup-guide-indicator" data-guide-indicator="${stage.indicator}">Indikator otomatis · Menunggu data Pengaturan.</p>` : ""}
            ${stage.links.length ? `<div class="setup-guide-links">${stage.links.map(([href, label]) => `<a class="master-secondary-button" href="${href}">${label}</a>`).join("")}</div>` : ""}
            <div class="setup-guide-checks">${stage.checks.map(([id, label]) => `<label><input type="checkbox" data-guide-check="${id}"><span>${label}</span></label>`).join("")}</div>
          </div>
        </details>
      </li>`).join("")}
    </ol>
  </section>`;
}

export function initSetupGuide(panel, uid) {
  const storageKey = `wongmit.setup-guide.v1.${uid}`;
  const progress = panel.querySelector("[data-guide-progress]");
  const progressText = panel.querySelector("[data-guide-progress-text]");
  const storageStatus = panel.querySelector("[data-guide-storage-status]");
  const checks = [...panel.querySelectorAll("[data-guide-check]")];
  const stages = [...panel.querySelectorAll(".setup-guide-stage")].map((stage) => ({
    checks: [...stage.querySelectorAll("[data-guide-check]")],
    status: stage.querySelector("[data-guide-stage-status]")
  }));

  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey));
    if (Array.isArray(saved)) checks.forEach((check) => { check.checked = saved.includes(check.dataset.guideCheck); });
  } catch {
    storageStatus.hidden = false;
    storageStatus.textContent = "Checklist tersimpan tidak dapat dimuat. Periksa penyimpanan browser sebelum mengandalkan progres ini.";
  }

  function updateProgress() {
    const complete = checks.filter((check) => check.checked).length;
    progress.value = complete;
    progressText.textContent = `${complete} dari ${checks.length} konfirmasi selesai`;
    stages.forEach(({ checks: stageChecks, status }) => {
      const count = stageChecks.filter((check) => check.checked).length;
      status.textContent = count === stageChecks.length ? "Dikonfirmasi" : `${count}/${stageChecks.length} dikonfirmasi`;
      status.classList.toggle("is-complete", count === stageChecks.length);
    });
  }

  panel.addEventListener("change", (event) => {
    if (!checks.includes(event.target)) return;
    updateProgress();
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(checks.filter((check) => check.checked).map((check) => check.dataset.guideCheck)));
      storageStatus.hidden = true;
    } catch {
      storageStatus.hidden = false;
      storageStatus.textContent = "Checklist gagal disimpan di browser. Perubahan dapat hilang saat halaman ini ditutup.";
    }
  });
  updateProgress();

  return (indicator, message) => {
    panel.querySelector(`[data-guide-indicator="${indicator}"]`).textContent = `Indikator otomatis · ${message}`;
  };
}

export function schoolGuideIndicator(school) {
  const hasText = (value) => typeof value === "string" && Boolean(value.trim());
  return hasText(school.name) && (hasText(school.headmasterName) || hasText(school.principalName))
    ? "Nama madrasah dan Kepala Madrasah tercatat."
    : "Nama madrasah atau Kepala Madrasah belum tercatat.";
}

export function academicGuideIndicator(academic) {
  const year = typeof academic.academicYear === "string" ? academic.academicYear.trim() : "";
  const match = /^([1-9]\d{3})\s*[/\-]\s*([1-9]\d{3})$/.exec(year);
  return match && Number(match[2]) === Number(match[1]) + 1 && ["Ganjil", "Genap"].includes(academic.semester)
    ? "Format tahun ajaran dan semester sesuai."
    : "Tahun ajaran atau semester tersimpan perlu diperiksa.";
}
