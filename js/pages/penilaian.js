import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "../firebase-init.js";
import { centeredHeaderLogoPlacement } from "../export-layout.js";
import { downloadReportPdf } from "../pdf-export.js";
import { setExportButtonLoading } from "../export-ui.js";

const AI_ENDPOINT = "https://script.google.com/macros/s/AKfycbwn9Kn_WJx2g_mSKvRBNEjXMeFeAaSXfBxGT74mvoLHDXPPB_yfrrSXaLRlPwd3gk-6QQ/exec";
const clean = (value) => String(value ?? "").trim();
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const idForScore = (classId, subjectId, chapterId) => `${classId}_${subjectId}_${chapterId}`;
const semesterValueForExport = (value) => String(value || "-").replace(/^semester\s+/i, "").toLocaleUpperCase("id");
const semesterLabels = ["Semester 1", "Semester 2"];
const semesterNumber = (value) => {
  const name = clean(value).toLowerCase().replace(/^semester\s+/, "");
  if (["2", "ii", "dua", "genap"].includes(name)) return 2;
  if (["1", "i", "satu", "ganjil"].includes(name)) return 1;
  return 0;
};
const chapterTitleKey = (title) => clean(title).toLocaleLowerCase("id").replace(/\s+/g, " ");
const bookIcon = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 39c-4-4-9-5-17-5V12c8 0 13 1 17 5m0 22c4-4 9-5 17-5V24M24 39V17c2-2 4-3 7-4M12 20c3 0 6 1 8 2m-8 4c3 0 6 1 8 2m8 1c2-1 5-2 8-2"/><path class="assessment-book-spark" d="M38 5c.5 4.5 2.5 6.5 7 7-4.5.5-6.5 2.5-7 7-.5-4.5-2.5-6.5-7-7 4.5-.5 6.5-2.5 7-7Z"/></svg>`;

function profileRoles(profile) {
  return [profile.role, ...(Array.isArray(profile.roles) ? profile.roles : [])].filter(Boolean).map((role) => clean(role).toLowerCase().replace(/[ _-]+/g, ""));
}

function hasHeadAccess(profile) {
  return profileRoles(profile).some((role) => ["admin", "kepsek", "kepalasekolah"].includes(role));
}

function average(values) {
  const numbers = values.map((value) => value === "" || value === null || value === undefined ? null : Number(value)).filter((value) => Number.isFinite(value));
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
}

function scoreLabel(value) {
  return value === null || !Number.isFinite(value) ? "-" : Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

function downloadAssessmentBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function assessmentLogoBuffer(url) {
  try {
    const response = await fetch(new URL(url || "./assets/logo-sekolah.png", document.baseURI));
    if (!response.ok) return null;
    const blob = await response.blob();
    const bytes = await blob.arrayBuffer();
    const signature = new Uint8Array(bytes);
    const isPng = blob.type.includes("png") || (signature[0] === 0x89 && signature[1] === 0x50 && signature[2] === 0x4e && signature[3] === 0x47);
    const isJpeg = blob.type.includes("jpeg") || blob.type.includes("jpg") || (signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff);
    return isPng || isJpeg ? { buffer: bytes, extension: isJpeg ? "jpeg" : "png" } : null;
  } catch {
    return null;
  }
}

function selectedOption(value, selected) {
  return value === selected ? " selected" : "";
}

function homeworkDueDateLabel(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(value));
  if (!match) return "";
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), 12);
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return "";
  return new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(date);
}

function defaultStages() {
  return [
    { id: "f1", label: "F1: Formatif 1", type: "Formatif", guide: "Nilai proses belajar atau latihan pertama." },
    { id: "f2", label: "F2: Formatif 2", type: "Formatif", guide: "Nilai tugas atau praktik lanjutan." },
    { id: "sumatif", label: "Sumatif: Ulangan Bab", type: "Sumatif", guide: "Nilai pemahaman siswa di akhir bab." }
  ];
}

function stagesForChapter(chapter) {
  if (!Array.isArray(chapter?.stages) || !chapter.stages.length) return defaultStages();
  return chapter.stages.map((stage, index) => ({
    id: clean(stage.id) || `stage_${index + 1}`,
    label: clean(stage.label) || `Pertemuan ${index + 1}`,
    type: stage.type === "Sumatif" ? "Sumatif" : "Formatif",
    guide: clean(stage.guide)
  }));
}

function legacyStageValue(score, stage, index) {
  if (Object.hasOwn(score || {}, stage.id)) return score[stage.id];
  if (index === 0 && Object.hasOwn(score || {}, "f1")) return score.f1;
  if (index === 1 && Object.hasOwn(score || {}, "f2")) return score.f2;
  if (stage.type === "Sumatif" && Object.hasOwn(score || {}, "sumatif")) return score.sumatif;
  return null;
}

function averageForChapterScore(score, chapter) {
  const stages = stagesForChapter(chapter);
  const calculated = average(stages.map((stage, index) => legacyStageValue(score, stage, index)));
  return calculated ?? (Number.isFinite(Number(score?.avg)) ? Number(score.avg) : null);
}

async function generateStagesWithAI(context) {
  if (AI_ENDPOINT) {
    try {
      const response = await fetch(AI_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(context)
      });
      if (!response.ok) throw new Error("Layanan AI belum dapat dihubungi.");
      const result = await response.json();
      if (result.ok === true && Array.isArray(result.stages) && result.stages.length) {
        return { stages: result.stages, fromAI: true };
      }
      throw new Error("Layanan AI belum memberikan daftar tahapan.");
    } catch (error) {
      console.warn("Draf AI tidak tersedia, memakai draf bawaan.", error);
    }
  }
  return { stages: [
    { id: "p1-awal", label: "P1: Penguasaan Awal", type: "Formatif", guide: "Ajak siswa mengingat materi sebelumnya dan cek pemahaman awal." },
    { id: "p2-latihan", label: "P2: Latihan / Praktik", type: "Formatif", guide: `Gunakan latihan sederhana untuk materi ${context.chapterTitle || "bab ini"}.` },
    { id: "p3-tugas", label: "P3: Tugas Bab", type: "Formatif", guide: "Nilai ketekunan, ketepatan, dan kemandirian siswa." },
    { id: "sumatif-akhir", label: "Sumatif: Ulangan Akhir Bab", type: "Sumatif", guide: "Nilai pemahaman seluruh tujuan pembelajaran pada bab ini." }
  ], fromAI: false };
}

export function renderPenilaian() {
  return `
    <section class="assessment-page" aria-labelledby="assessmentTitle">
      <header class="assessment-heading"><div><p class="page-eyebrow">AKADEMIK &amp; KEGIATAN</p><h1 id="assessmentTitle" class="page-title">Perangkat Ajar</h1><p class="page-description">Siapkan materi, catat nilai, lalu lihat rekap untuk RDM.</p></div></header>
      <div id="assessmentNotice" class="assessment-notice" role="status" aria-live="polite"></div>
      <div id="assessmentContent"></div>
      <section id="assessmentChapterEditor" class="assessment-full-editor" aria-labelledby="assessmentEditorTitle" hidden>
        <button class="assessment-back-button" type="button" data-assessment-action="cancel-editor">&larr; Kembali ke Daftar Bab</button>
        <form id="assessmentChapterForm" class="master-dialog-form assessment-editor-form">
          <div class="master-dialog-header assessment-editor-heading"><div><p class="page-eyebrow">PERSIAPAN MATERI</p><h2 id="assessmentEditorTitle">Siapkan Bab &amp; Penilaian</h2><p>Lengkapi identitas bab dan susun tahapan yang akan dinilai.</p></div></div>
          <div class="master-dialog-body">
            <h3 class="assessment-identity-title">Identitas Bab</h3>
            <input id="assessmentChapterId" type="hidden">
            <label class="master-field"><span>Kelas</span><select id="assessmentChapterClass" required></select></label>
            <label class="master-field"><span>Mapel</span><select id="assessmentChapterSubject" required></select></label>
            <label class="master-field"><span>Kode / No Urut Bab</span><input id="assessmentChapterOrder" type="text" maxlength="20" placeholder="1" required></label>
            <label class="master-field"><span>Semester</span><select id="assessmentChapterSemester"><option>Semester 1</option><option>Semester 2</option></select></label>
            <label id="assessmentChapterSourceField" class="master-field" hidden><span>Ambil identitas bab dari Acuan TP/CP (opsional)</span><select id="assessmentChapterTitlePlan"></select></label>
            <label class="master-field assessment-wide-field"><span>Judul Bab</span><input id="assessmentChapterTitle" type="text" maxlength="120" placeholder="Bab I - Al-Qur'an" required></label>
            <label class="master-field"><span>Tujuan Pembelajaran Global (TP)</span><textarea id="assessmentChapterTp" rows="3" placeholder="Tuliskan tujuan pembelajaran bab ini..." required></textarea></label>
            <label class="master-field"><span>Indikator Ketercapaian (IKTP)</span><textarea id="assessmentChapterIktp" rows="3" placeholder="Tuliskan indikator ketercapaian bab ini..."></textarea></label>
            <div class="tp-plan-quick"><label>Ambil TP dari rencana tersimpan<select id="assessmentSavedPlan"><option value="">Pilih rencana ajar</option></select></label><button class="master-secondary-button" type="button" data-assessment-action="use-saved-tp">Gunakan TP</button></div>
            <section class="assessment-stage-editor" aria-labelledby="assessmentStagesTitle">
              <div class="assessment-stage-editor-heading"><div><h3 id="assessmentStagesTitle">Panduan Mengajar &amp; Penilaian Harian</h3><p>Atur kegiatan dan penilaian per pertemuan, lalu tinjau sebelum menyimpan.</p></div><button class="assessment-ai-button" type="button" data-assessment-action="generate-stages">Susun Otomatis dengan AI</button></div>
              <p id="assessmentEditorNotice" class="assessment-editor-notice" role="status" aria-live="polite"></p>
              <div id="assessmentStageRows" class="assessment-stage-rows"></div>
              <button class="assessment-add-stage" type="button" data-assessment-action="add-stage">＋ Tambah Pertemuan</button>
            </section>
          </div>
          <div class="master-dialog-footer assessment-sticky-actions"><button class="master-secondary-button" type="button" data-assessment-action="cancel-editor">Batal</button><button class="assessment-primary-button" type="submit">Simpan Panduan &amp; Penilaian</button></div>
        </form>
      </section>
      <section id="assessmentPrintArea" class="assessment-print-area" aria-label="Rekap nilai"></section>
      <dialog id="assessmentPlanDrawer" class="assessment-plan-drawer" aria-labelledby="assessmentPlanDrawerTitle">
        <header><div><p class="page-eyebrow">ACUAN KURIKULUM</p><h2 id="assessmentPlanDrawerTitle"></h2><span class="assessment-year" id="assessmentPlanDrawerYear"></span></div><button type="button" class="assessment-drawer-close" data-drawer-action="close" aria-label="Tutup acuan" autofocus>×</button></header>
        <div class="assessment-drawer-body" id="assessmentPlanDrawerBody"></div>
        <footer><button type="button" class="assessment-ai-button" data-drawer-action="regenerate">Generate Ulang (AI)</button><button type="button" class="assessment-primary-button" data-drawer-action="edit">Edit TP/CP</button></footer>
      </dialog>
      <div id="tpGeneratorModal" class="tp-generator-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="tpGeneratorTitle"><section class="tp-generator-dialog"><header><div><p class="page-eyebrow">PERANGKAT AJAR</p><h2 id="tpGeneratorTitle">Buat TP/CP (AI)</h2><p id="tpGeneratorContext"></p></div><button type="button" data-tp-action="close" aria-label="Tutup">×</button></header><div class="tp-generator-body"><label>Kelas &amp; Mapel<input id="tpGeneratorIdentity" readonly></label><label>Cakupan<select id="tpSemester"><option value="Semester 1">Semester 1</option><option value="Semester 2">Semester 2</option><option value="2 Semester" selected>Semua Semester</option></select></label><label>Sumber<select id="tpSource"><option value="none">Tanpa Buku</option><option value="library">Pustaka Digital</option><option value="upload_pdf">Upload PDF Lokal</option></select></label><p id="tpNoBookWarning" class="tp-no-book-warning" hidden>Perhatian: Tanpa file buku (PDF), hasil AI berpotensi tidak akurat atau melenceng dari buku pegangan Anda. Wajib periksa kembali sebelum disimpan.</p><div id="tpBookWrap" class="tp-book-wrap" hidden><label for="tpBookSearch">Pilih buku dari Pustaka Digital</label><input id="tpBookSearch" type="search" autocomplete="off" placeholder="Cari judul, kelas, mapel, atau jenis buku"><div id="tpBookOptions" class="tp-book-options" role="listbox" hidden></div><input id="tpBook" type="hidden"></div><label id="tpPdfWrap" hidden>File PDF<input id="tpPdf" type="file" accept="application/pdf,.pdf"></label><p id="tpPdfStatus" class="tp-generator-status"></p><label>Catatan / Prompt Tambahan Guru<textarea id="tpExtraPrompt" rows="3" placeholder="Opsional"></textarea></label><div class="tp-generator-status-row"><p id="tpGeneratorStatus" class="tp-generator-status" role="status"></p><button type="button" class="tp-regenerate-button" data-tp-action="regenerate" hidden>Generate Ulang</button></div><div id="tpGeneratorResult"></div></div><footer id="tpGeneratorActions"><button type="button" class="master-secondary-button" data-tp-action="close">Cancel</button><button type="button" class="master-secondary-button" data-tp-action="download" hidden>Download Saja (.docx)</button><button type="button" class="master-secondary-button" data-tp-action="save" hidden>Simpan</button><button type="button" class="assessment-primary-button" data-tp-action="submit">Hasilkan TP &amp; CP</button><button type="button" class="assessment-primary-button" data-tp-action="submit-pending" hidden>Simpan &amp; Ajukan ke Pustaka Digital</button></footer></section></div>
      <div id="tpConfirmModal" class="tp-confirm-backdrop" hidden role="alertdialog" aria-modal="true"><section class="tp-confirm-dialog"><h2 id="tpConfirmTitle"></h2><p id="tpConfirmMessage"></p><footer><button type="button" class="master-secondary-button" data-confirm-action="cancel">Batal</button><button type="button" class="assessment-primary-button" data-confirm-action="accept">Lanjutkan</button></footer></section></div>
      <div id="tpToast" class="tp-toast" role="status" aria-live="polite" hidden></div>
    </section>`;
}

export async function initPenilaian(profile) {
  const content = document.querySelector("#assessmentContent");
  const notice = document.querySelector("#assessmentNotice");
  const editor = document.querySelector("#assessmentChapterEditor");
  const editorNotice = document.querySelector("#assessmentEditorNotice");
  if (!content || !notice || !editor || !editorNotice) return;

  const userUid = profile.uid || profile.id || "";
  const userName = profile.displayName || profile.name || "Pengguna";
  const canSeeAll = hasHeadAccess(profile);
  const initialTab = sessionStorage.getItem("assessment.initialTab");
  const initialClassId = sessionStorage.getItem("assessment.initialClassId") || "";
  const initialSubjectId = sessionStorage.getItem("assessment.initialSubjectId") || "";
  const initialChapterId = sessionStorage.getItem("assessment.initialChapterId") || "";
  if (initialTab) sessionStorage.removeItem("assessment.initialTab");
  sessionStorage.removeItem("assessment.initialClassId");
  sessionStorage.removeItem("assessment.initialSubjectId");
  sessionStorage.removeItem("assessment.initialChapterId");
  const state = {
    classes: [], subjects: [], students: [], assignments: [], chapters: [], scores: [], homeworks: [], books: [], plans: [], generatedPlan: null,
    academicYear: "-", semester: "-", tab: initialTab === "scores" ? "scores" : "chapters", classId: initialClassId, subjectId: initialSubjectId, chapterId: initialChapterId,
    busy: false, homeworkEditorOpen: false, homeworkId: "", homeworkStageId: "", dialogStageBaseline: [], editorSourceKey: "", editorSession: 0, chapterSaving: false, drawerPlanId: "", editingPlanId: "", selectedBookId: "", generatorBusy: false,
    schoolName: "MIS TANBIHUL ATHFAL", schoolAddress: "", schoolLogo: "./assets/logo-sekolah.png", appName: "WONG MIT"
  };

  function setNotice(message, isError = false) {
    notice.textContent = editor.hidden ? message : "";
    notice.classList.toggle("is-error", isError && editor.hidden);
    editorNotice.textContent = editor.hidden ? "" : message;
    editorNotice.classList.toggle("is-error", isError && !editor.hidden);
  }

  function availableClasses() {
    if (canSeeAll) return state.classes;
    const ids = new Set(state.assignments.filter((item) => item.teacherId === (profile.teacherId || userUid)).map((item) => item.classId));
    return state.classes.filter((item) => ids.has(item.id));
  }

  function availableSubjects(classId = state.classId) {
    if (canSeeAll) return state.subjects;
    const ids = new Set(state.assignments.filter((item) => item.teacherId === (profile.teacherId || userUid) && (!classId || item.classId === classId)).map((item) => item.subjectId));
    return state.subjects.filter((item) => ids.has(item.id));
  }

  function ensureFilters() {
    const classes = availableClasses();
    if (!classes.some((item) => item.id === state.classId)) state.classId = classes[0]?.id || "";
    const subjects = availableSubjects(state.classId);
    if (!subjects.some((item) => item.id === state.subjectId)) state.subjectId = subjects[0]?.id || "";
    const chapters = state.chapters.filter((item) => item.classId === state.classId && item.subjectId === state.subjectId);
    if (!chapters.some((item) => item.id === state.chapterId)) state.chapterId = chapters[0]?.id || "";
  }

  function classOptions() {
    const classes = availableClasses();
    return `<option value="">Pilih kelas</option>${classes.map((item) => `<option value="${escapeHtml(item.id)}"${selectedOption(item.id, state.classId)}>${escapeHtml(item.name)}</option>`).join("")}`;
  }

  function subjectOptions(classId = state.classId) {
    const subjects = availableSubjects(classId);
    return `<option value="">Pilih mapel</option>${subjects.map((item) => `<option value="${escapeHtml(item.id)}"${selectedOption(item.id, state.subjectId)}>${escapeHtml(item.name)}</option>`).join("")}`;
  }

  function chapterOptions() {
    return `<option value="">Pilih bab</option>${state.chapters.filter((item) => item.classId === state.classId && item.subjectId === state.subjectId).sort((a, b) => String(a.order).localeCompare(String(b.order), "id", { numeric: true })).map((item) => `<option value="${escapeHtml(item.id)}"${selectedOption(item.id, state.chapterId)}>${escapeHtml(item.order)}. ${escapeHtml(item.title)}</option>`).join("")}`;
  }

  function renderTabs() {
    ensureFilters();
    content.innerHTML = `
      <div class="assessment-tabs" role="tablist" aria-label="Langkah penilaian">
        <button type="button" role="tab" aria-selected="${state.tab === "chapters"}" class="assessment-tab${state.tab === "chapters" ? " is-active" : ""}" data-assessment-tab="chapters">1. Bab &amp; TP/CP</button>
        <button type="button" role="tab" aria-selected="${state.tab === "scores"}" class="assessment-tab${state.tab === "scores" ? " is-active" : ""}" data-assessment-tab="scores">2. Input Nilai</button>
        <button type="button" role="tab" aria-selected="${state.tab === "recap"}" class="assessment-tab${state.tab === "recap" ? " is-active" : ""}" data-assessment-tab="recap">3. Rekap Siap RDM</button>
      </div>
      ${state.tab === "chapters" ? renderChapterPanel() : state.tab === "scores" ? renderScorePanel() : renderRecapPanel()}`;
  }

  function renderFilter(includeChapter = false) {
    return `<div class="assessment-filters">
      <label><span>Kelas</span><select data-assessment-filter="class">${classOptions()}</select></label>
      <label><span>Mapel</span><select data-assessment-filter="subject">${subjectOptions()}</select></label>
      ${includeChapter ? `<label><span>Bab</span><select data-assessment-filter="chapter">${chapterOptions()}</select></label>` : ""}
    </div>`;
  }

  function semesterForItem(item, scope, index) {
    const number = semesterNumber(item.semester);
    if (number) return semesterLabels[number - 1];
    if (scope === "Semester 2") return "Semester 2";
    if (scope === "2 Semester") return index % 2 ? "Semester 2" : "Semester 1";
    return "Semester 1";
  }

  function plansForSelection(classId = state.classId, subjectId = state.subjectId) {
    const className = state.classes.find((item) => item.id === classId)?.name;
    const timestamp = (plan) => plan.updatedAt?.toMillis?.() || plan.createdAt?.toMillis?.() || 0;
    return state.plans.filter((plan) => plan.className === className && plan.subjectId === subjectId
      && (!plan.academicYear || plan.academicYear === state.academicYear || state.academicYear === "-"))
      .sort((a, b) => timestamp(b) - timestamp(a));
  }

  function chapterEntries() {
    const references = savedPlanItems();
    const linked = new Set();
    const sameYear = (chapter) => !chapter.academicYear || state.academicYear === "-" || chapter.academicYear === state.academicYear;
    const entries = state.chapters.filter((chapter) => chapter.classId === state.classId && chapter.subjectId === state.subjectId
      && (!chapter.academicYear || state.academicYear === "-" || chapter.academicYear === state.academicYear)).map((chapter) => {
      const semester = semesterLabels[(semesterNumber(chapter.semester) || semesterNumber(state.semester) || 1) - 1];
      const reference = sameYear(chapter) ? references.find(({ key }) => key === chapter.planItemKey)
        || references.find((ref) => ref.semester === semester && chapterTitleKey(ref.item.chapterTitle) === chapterTitleKey(chapter.title)) : null;
      if (reference) linked.add(reference.identity);
      return { chapter, reference, semester: reference?.semester || semester, order: chapter.order, title: chapter.title, tp: chapter.tpText || reference?.item.tp };
    });
    references.forEach((reference) => {
      if (linked.has(reference.identity)) return;
      linked.add(reference.identity);
      entries.push({ reference, semester: reference.semester, order: reference.order, title: reference.item.chapterTitle || `Bab ${reference.order}`, tp: reference.item.tp });
    });
    return entries.sort((a, b) => String(a.order).localeCompare(String(b.order), "id", { numeric: true }));
  }

  function renderChapterPanel() {
    const plans = plansForSelection();
    const entries = chapterEntries();
    const available = state.classId && state.subjectId && validClassSubject();
    const aiButton = `<button type="button" class="assessment-ai-button" data-assessment-action="generate-tp-cp">Buat TP/CP (AI)</button>`;
    const manualButton = (style) => `<button type="button" class="${style}" data-assessment-action="add-chapter">+ Tambah Bab Manual</button>`;
    const summary = plans.length ? `<article class="assessment-plan-summary">
      <div class="assessment-plan-copy"><span class="assessment-book-icon">${bookIcon}</span><div><h2>Acuan TP/CP · ${new Set(savedPlanItems().map(({ identity }) => identity)).size} Bab Tersimpan · ${escapeHtml(state.academicYear)}</h2><p>Capaian Pembelajaran (CP) dan Tujuan Pembelajaran (TP) telah dibuat.</p></div></div>
      <div class="assessment-plan-actions"><button type="button" class="assessment-outline-button" data-assessment-action="view-plan" aria-haspopup="dialog">Lihat / Edit TP/CP</button>${aiButton}</div>
    </article>` : !entries.length ? `<article class="assessment-plan-empty"><span class="assessment-book-icon">${bookIcon}</span><h2>Belum Ada Acuan TP/CP</h2><p>Buat draf TP/CP otomatis dari buku Pustaka Digital atau upload PDF, atau langsung tambah bab secara manual.</p><div class="assessment-plan-actions">${aiButton}${manualButton("assessment-outline-button")}</div></article>` : `<article class="assessment-plan-summary"><div class="assessment-plan-copy"><span class="assessment-book-icon">${bookIcon}</span><div><h2>Belum Ada Acuan TP/CP</h2><p>Tambahkan CP dan TP sebagai acuan untuk kelas dan mapel ini.</p></div></div><div class="assessment-plan-actions">${aiButton}</div></article>`;
    return `<section class="assessment-panel assessment-chapters-panel" role="tabpanel" aria-label="Bab &amp; TP/CP">
      <div class="assessment-class-bar">${renderFilter()}<span class="assessment-year">Tahun Ajaran ${escapeHtml(state.academicYear)}</span></div>
      ${available ? summary : '<p class="assessment-tip">Pilih kelas dan mata pelajaran yang memiliki penugasan untuk mulai menyusun TP/CP dan penilaian.</p>'}
      ${available || entries.length ? `<section class="assessment-unified-list" aria-labelledby="assessmentChapterListTitle">
        <header><div><h2 id="assessmentChapterListTitle">Daftar Bab &amp; Penilaian</h2><p>Kelola panduan mengajar dan penilaian per bab untuk diinput ke nilai rapor.</p></div>${available && (plans.length || entries.length) ? manualButton("assessment-link-button") : ""}</header>
        ${semesterLabels.map((semester, index) => {
          const chapters = entries.filter((entry) => entry.semester === semester);
          return chapters.length ? `<section class="assessment-chapter-group"><h3>${semester} (${index ? "Genap" : "Ganjil"})</h3><div class="assessment-chapter-list">${chapters.map(renderChapterCard).join("")}</div></section>` : "";
        }).join("")}
        ${entries.length ? "" : "<p>Daftar bab akan muncul setelah Anda membuat TP/CP atau menambahkan bab manual.</p>"}
      </section>` : ""}
    </section>`;
  }

  function renderChapterCard({ chapter, reference, order, title, tp }) {
    const ready = Array.isArray(chapter?.stages) && chapter.stages.some((stage) => clean(stage.label));
    const id = escapeHtml(chapter?.id || "");
    return `<article class="assessment-chapter-card assessment-unified-card">
      <div class="assessment-chapter-copy"><span class="assessment-chapter-order">${escapeHtml(order)}</span><div><h4>${escapeHtml(title)}</h4><p>${escapeHtml(tp || "TP belum diisi.")}</p></div></div>
      <div class="assessment-chapter-actions"><span class="assessment-chapter-status${ready ? " is-ready" : ""}">${ready ? "✓ Siap dinilai" : "Belum disiapkan"}</span><div>
        <button type="button" class="${ready ? "assessment-outline-button" : "assessment-primary-button"}" data-assessment-action="edit-chapter" data-id="${id}" data-source="${escapeHtml(reference?.key || "")}">${ready ? "Edit" : "Siapkan Penilaian"}</button>
        ${ready ? `<button type="button" class="assessment-outline-button is-danger" data-assessment-action="delete-chapter" data-id="${id}">Hapus</button>` : ""}
      </div></div>
    </article>`;
  }

  function renderPlanGroups(items, scope, planId = "") {
    const groups = { "Semester 1": [], "Semester 2": [] };
    items.forEach((item, index) => groups[semesterForItem(item, scope, index)].push({ item, index }));
    return Object.entries(groups).filter(([semester]) => scope === "2 Semester" || (scope || "").includes(semester)).map(([semester, entries]) => entries.length ? `<section class="tp-semester-group"><h4>${semester}</h4>${entries.map(({ item, index }) => `<article class="tp-item-card"><div class="tp-item-display"><h5>${escapeHtml(item.chapterTitle || `Bab ${index + 1}`)}</h5><p><strong>TP:</strong> ${escapeHtml(item.tp || "")}</p><p><strong>IKTP:</strong> ${escapeHtml(item.iktp || "")}</p></div><div class="tp-item-edit" hidden><label>Judul Bab<input data-plan-field="chapterTitle" data-index="${index}" value="${escapeHtml(item.chapterTitle || "")}"></label><label>TP<textarea data-plan-field="tp" data-index="${index}">${escapeHtml(item.tp || "")}</textarea></label><label>IKTP<textarea data-plan-field="iktp" data-index="${index}">${escapeHtml(item.iktp || "")}</textarea></label></div><div class="tp-item-actions">${planId ? "" : `<button type="button" class="master-secondary-button" data-tp-action="edit-item" data-index="${index}">Edit</button>`}<button type="button" class="master-secondary-button" data-tp-action="copy" data-index="${index}" ${planId ? `data-plan-id="${escapeHtml(planId)}"` : ""}>Salin</button></div></article>`).join("")}</section>` : "").join("");
  }

  function renderScorePanel() {
    const students = state.students.filter((item) => item.classId === state.classId).sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
    const chapter = state.chapters.find((item) => item.id === state.chapterId);
    const stages = stagesForChapter(chapter);
    const homeworks = state.homeworks.filter((item) => item.classId === state.classId
      && item.subjectId === state.subjectId
      && (!item.chapterId || item.chapterId === state.chapterId));
    const selectedHomework = homeworks.find((item) => item.id === state.homeworkId);
    const formChapterId = selectedHomework ? selectedHomework.chapterId || "" : state.chapterId || "";
    const formStages = formChapterId ? stagesForChapter(state.chapters.find((item) => item.id === formChapterId)) : [];
    const scoreDoc = state.scores.find((item) => item.id === idForScore(state.classId, state.subjectId, state.chapterId));
    const savedScores = scoreDoc?.scores || {};
    return `<section class="assessment-panel" role="tabpanel"><p class="assessment-tip">Isi nilai 0–100; kosongkan kolom jika siswa belum mengikuti penilaian.</p>
      ${renderFilter(true)}
      <div class="assessment-formula">Formatif = nilai proses harian (tugas, praktik, atau hafalan). Sumatif = nilai ulangan akhir bab. Rata-rata Bab siap disalin ke kolom Sumatif di RDM; nilainya dihitung dari semua tahapan yang sudah diisi.</div>
      ${chapter ? `<article class="assessment-chapter-info"><div><span class="assessment-info-kicker">BAB YANG DINILAI</span><h2>${escapeHtml(chapter.title)}</h2><p><strong>TP Global:</strong> ${escapeHtml(chapter.tpText || "Belum diisi")}</p></div><div><details class="assessment-guide-details"><summary>Panduan Penilaian per Pertemuan &mdash; Lihat selengkapnya</summary><ul>${stages.map((stage) => `<li><strong>${escapeHtml(stage.label)}</strong> <span class="assessment-stage-type assessment-stage-type--${stage.type === "Sumatif" ? "sumatif" : "formatif"}">${escapeHtml(stage.type)}</span>${stage.guide ? ` <span class="assessment-stage-guide">- ${escapeHtml(stage.guide)}</span>` : ""}</li>`).join("")}</ul></details></div></article>` : ""}
      <section class="assessment-homework-area" aria-label="Pengelolaan PR">
        <div class="assessment-homework-toolbar">${homeworks.length ? `<aside class="assessment-homework-reminder" aria-label="Pengingat PR"><strong>Pengingat PR / Tugas Rumah</strong><ul>${homeworks.map((homework) => {
          const homeworkChapter = state.chapters.find((item) => item.id === homework.chapterId);
          const homeworkStage = stagesForChapter(homeworkChapter).find((stage) => stage.id === homework.stageId);
          const label = homework.chapterId ? (homeworkStage?.label || homeworkChapter?.title || "Bab") : "";
          const dueDate = homeworkDueDateLabel(homework.dueDate);
          return `<li class="${homework.done === true ? "is-done" : ""}"><div><span>${label ? `<strong>${escapeHtml(label)}:</strong>` : '<small class="assessment-homework-general">Umum</small>'} ${escapeHtml(homework.text)}</span><small>Disetorkan: ${escapeHtml(dueDate || homework.dueDate || "-")}</small></div><button type="button" data-assessment-action="toggle-homework-done" data-homework-id="${escapeHtml(homework.id)}" data-homework-done="${homework.done === true}">${homework.done === true ? "Batal Selesai" : "✓ PR Selesai"}</button></li>`;
        }).join("")}</ul></aside>` : ""}
          <button type="button" class="assessment-homework-action" data-assessment-action="toggle-homework">${homeworks.length ? "Kelola PR" : "+ Catat PR"}</button>
        </div>
        ${state.homeworkEditorOpen ? `<form class="assessment-homework-form" data-homework-form>
          ${homeworks.length ? `<label><span>PR yang dikelola</span><select data-homework-record><option value="">+ Catat PR Baru</option>${homeworks.map((homework) => `<option value="${escapeHtml(homework.id)}"${selectedOption(homework.id, selectedHomework?.id)}>${escapeHtml(homework.text)}</option>`).join("")}</select></label>` : ""}
          <label><span>Tahapan (opsional)</span><select data-homework-stage><option value="">Tanpa tahapan</option>${formStages.map((stage) => `<option value="${escapeHtml(stage.id)}"${selectedOption(stage.id, state.homeworkStageId)}>${escapeHtml(stage.label)}</option>`).join("")}</select></label>
          <label><span>Isi PR / Tugas Rumah</span><input type="text" data-homework-value maxlength="500" required placeholder="Tuliskan tugas rumah..." value="${escapeHtml(selectedHomework?.text || "")}"></label>
          <label><span>Tanggal Penyetoran / Dibahas</span><input type="date" data-homework-date required value="${escapeHtml(selectedHomework?.dueDate || "")}"></label>
          <div class="assessment-homework-form-actions"><button type="submit" class="assessment-primary-button">Simpan PR</button><button type="button" class="master-secondary-button" data-assessment-action="cancel-homework">Batal</button></div>
        </form>` : ""}
      </section>
      ${chapter ? `<div class="assessment-table-wrap"><table class="assessment-table"><thead><tr><th>No</th><th class="assessment-sticky-column">Nama Siswa</th>${stages.map((stage) => `<th><span class="assessment-stage-header-label">${escapeHtml(stage.label)}</span><span class="assessment-stage-type assessment-stage-type--${stage.type === "Sumatif" ? "sumatif" : "formatif"}">${escapeHtml(stage.type)}</span></th>`).join("")}<th>Rata-rata Bab</th></tr></thead><tbody>${students.length ? students.map((student, index) => {
        const saved = savedScores[student.id] || {};
        const values = stages.map((stage, stageIndex) => legacyStageValue(saved, stage, stageIndex));
        const avg = average(values);
        const formatInput = (stage, stageIndex) => `<label class="sr-only" for="score-${index}-${escapeHtml(stage.id)}">${escapeHtml(stage.label)} untuk ${escapeHtml(student.name)}</label><input id="score-${index}-${escapeHtml(stage.id)}" class="assessment-score-input" type="number" min="0" max="100" step="0.01" inputmode="decimal" data-score-student="${escapeHtml(student.id)}" data-score-field="${escapeHtml(stage.id)}" data-score-stage-index="${stageIndex}" value="${values[stageIndex] ?? ""}" aria-label="${escapeHtml(stage.label)} untuk ${escapeHtml(student.name)}">`;
        return `<tr data-score-row="${escapeHtml(student.id)}"><td>${index + 1}</td><th scope="row" class="assessment-sticky-column"><strong>${escapeHtml(student.name)}</strong><small>${escapeHtml(student.nisn || "")}</small></th>${stages.map((stage, stageIndex) => `<td>${formatInput(stage, stageIndex)}</td>`).join("")}<td><span class="assessment-average ${avg === null ? "is-empty" : avg >= 75 ? "is-passed" : "is-remedial"}" data-score-average>${scoreLabel(avg)}</span></td></tr>`;
      }).join("") : `<tr><td colspan="${stages.length + 3}" class="assessment-empty">Belum ada siswa aktif di kelas ini.</td></tr>`}</tbody></table></div>
      <div class="assessment-save-row"><button type="button" class="assessment-primary-button" data-assessment-action="save-scores" ${state.busy ? "disabled" : ""}>${state.busy ? "Menyimpan..." : "Simpan Nilai"}</button></div>` : `<div class="assessment-empty">Pilih kelas, mapel, dan bab yang sudah dibuat untuk mengisi nilai.</div>`}
    </section>`;
  }

  function renderRecapPanel() {
    const classChapters = state.chapters.filter((item) => item.classId === state.classId && item.subjectId === state.subjectId).sort((a, b) => String(a.order).localeCompare(String(b.order), "id", { numeric: true }));
    const students = state.students.filter((item) => item.classId === state.classId).sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
    const scoreByChapter = new Map(state.scores.map((item) => [item.chapterId, item.scores || {}]));
    const rows = students.map((student, index) => {
      const chapterValues = classChapters.map((chapter) => {
        const score = scoreByChapter.get(chapter.id)?.[student.id];
        return score ? averageForChapterScore(score, chapter) : null;
      });
      return { student, index, chapterValues, finalAverage: average(chapterValues) };
    });
    return `<section class="assessment-panel" role="tabpanel"><p class="assessment-tip">Pilih kelas dan mapel untuk melihat nilai tiap bab; berkas Excel dapat diunduh untuk disalin ke RDM.</p>
      ${renderFilter()}
      <div class="assessment-toolbar assessment-recap-toolbar"><div><h2>Rekap Siap RDM</h2><p>Nilai akhir adalah rata-rata dari bab yang sudah dinilai.</p></div><div class="assessment-row-actions"><button type="button" class="master-secondary-button" data-assessment-action="export" ${classChapters.length ? "" : "disabled"}>Unduh Excel (.xlsx)</button><button type="button" class="master-secondary-button" data-assessment-action="print" ${classChapters.length ? "" : "disabled"}>Unduh PDF</button></div></div>
      <div class="assessment-table-wrap"><table class="assessment-table assessment-recap-table"><thead><tr><th>No</th><th class="assessment-sticky-column">Nama Siswa</th>${classChapters.map((chapter) => `<th>${escapeHtml(chapter.order)}. ${escapeHtml(chapter.title)}</th>`).join("")}<th>Rata-rata Akhir (RDM)</th></tr></thead><tbody>${rows.length ? rows.map((row) => `<tr><td>${row.index + 1}</td><th scope="row" class="assessment-sticky-column">${escapeHtml(row.student.name)}</th>${row.chapterValues.map((value) => `<td>${scoreLabel(value)}</td>`).join("")}<td><strong>${scoreLabel(row.finalAverage)}</strong></td></tr>`).join("") : `<tr><td colspan="${Math.max(3, classChapters.length + 3)}" class="assessment-empty">Belum ada siswa aktif di kelas ini.</td></tr>`}</tbody></table></div>
    </section>`;
  }

  function newStageId() {
    return `stage_${globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`}`;
  }

  function renderStageEditorRows(stages) {
    const rows = stages.length ? stages : [{ id: newStageId(), label: "", type: "Formatif", guide: "" }];
    document.querySelector("#assessmentStageRows").innerHTML = rows.map((stage, index) => `<article class="assessment-stage-row" data-stage-row>
      <input type="hidden" data-stage-id value="${escapeHtml(stage.id || newStageId())}">
      <div class="assessment-stage-card-top"><span class="assessment-stage-number" aria-label="Tahapan ${index + 1}">${index + 1}</span>
        <label class="assessment-stage-label-field"><span>Label Singkat</span><input type="text" data-stage-label maxlength="60" placeholder="P1: Membaca" value="${escapeHtml(stage.label)}" required></label>
        <label class="assessment-stage-type-field"><span>Jenis</span><select data-stage-type><option value="Formatif"${selectedOption(stage.type, "Formatif")}>Formatif</option><option value="Sumatif"${selectedOption(stage.type, "Sumatif")}>Sumatif</option></select></label>
        <button class="assessment-stage-remove" type="button" data-stage-action="remove" data-stage-index="${index}" aria-label="Hapus tahapan ${index + 1}">Hapus</button>
      </div>
      <label class="assessment-stage-guide-field"><span>Panduan Singkat untuk Guru (opsional)</span><textarea data-stage-guide rows="2" maxlength="300" placeholder="Contoh: siswa membaca bergantian, nilai kelancaran dan tajwid.">${escapeHtml(stage.guide)}</textarea></label>
    </article>`).join("");
  }

  function readStageEditorRows() {
    return [...document.querySelectorAll("#assessmentStageRows [data-stage-row]")].map((row) => ({
      id: row.querySelector("[data-stage-id]").value || newStageId(),
      label: row.querySelector("[data-stage-label]").value.trim(),
      type: row.querySelector("[data-stage-type]").value === "Sumatif" ? "Sumatif" : "Formatif",
      guide: row.querySelector("[data-stage-guide]").value.trim()
    }));
  }

  function closeChapterEditor() {
    if (state.chapterSaving) return;
    state.editorSession += 1;
    editor.hidden = true;
    content.hidden = false;
    renderTabs();
    setNotice("");
  }

  function savedPlanItems(classId = state.classId, subjectId = state.subjectId) {
    return plansForSelection(classId, subjectId).flatMap((plan) => (plan.items || []).map((item, index) => {
      const semester = semesterForItem(item, plan.semesterScope, index);
      const identity = `${semester}:${chapterTitleKey(item.chapterTitle) || index + 1}`;
      return { plan, item, semester, identity, order: index + 1, key: `${plan.id}:${identity}` };
    }));
  }

  function refreshEditorSources(classId, subjectId) {
    const choices = savedPlanItems(classId, subjectId);
    const select = document.querySelector("#assessmentChapterTitlePlan");
    document.querySelector("#assessmentChapterSourceField").hidden = !choices.length;
    select.innerHTML = `<option value="">Isi identitas secara manual</option>${choices.map(({ item, key, semester, order }) => `<option value="${escapeHtml(key)}">${escapeHtml(item.chapterTitle || `Bab ${order}`)} · ${semester}</option>`).join("")}`;
    select.value = choices.some(({ key }) => key === state.editorSourceKey) ? state.editorSourceKey : "";
    const savedPlans = document.querySelector("#assessmentSavedPlan");
    const plans = plansForSelection(classId, subjectId).filter((plan) => plan.items?.length);
    savedPlans.closest(".tp-plan-quick").hidden = !plans.length;
    savedPlans.innerHTML = `<option value="">Pilih rencana ajar</option>${plans.map((plan) => `<option value="${escapeHtml(plan.id)}">${escapeHtml(plan.semesterScope === "2 Semester" ? "Semua Semester" : plan.semesterScope)} · ${escapeHtml(plan.academicYear)} — ${escapeHtml(String(plan.cp || "").slice(0, 65))}</option>`).join("")}`;
  }

  function openChapterEditor(chapter = null, reference = null) {
    if (!state.classId || !state.subjectId) return setNotice("Pilih kelas dan mapel terlebih dahulu.", true);
    state.editorSession += 1;
    state.editorSourceKey = reference?.key || chapter?.planItemKey || "";
    const heading = document.querySelector("#assessmentEditorTitle");
    heading.textContent = chapter?.stages?.length ? "Edit Panduan & Penilaian" : reference || chapter ? "Siapkan Penilaian" : "Tambah Bab Manual";
    document.querySelector("#assessmentChapterId").value = chapter?.id || "";
    const classSelect = document.querySelector("#assessmentChapterClass");
    const subjectSelect = document.querySelector("#assessmentChapterSubject");
    classSelect.innerHTML = classOptions();
    classSelect.value = chapter?.classId || state.classId;
    subjectSelect.innerHTML = subjectOptions(classSelect.value);
    subjectSelect.value = chapter?.subjectId || state.subjectId;
    classSelect.disabled = subjectSelect.disabled = Boolean(chapter || reference);
    document.querySelector("#assessmentChapterSemester").value = reference?.semester || semesterLabels[(semesterNumber(chapter?.semester) || semesterNumber(state.semester) || 1) - 1];
    const usedOrders = chapterEntries().map(({ order }) => Number(order) || 0);
    const order = chapter?.order || reference?.order || Math.max(0, ...usedOrders) + 1;
    document.querySelector("#assessmentChapterOrder").value = order;
    document.querySelector("#assessmentChapterTitle").value = chapter?.title || reference?.item.chapterTitle || (reference ? `Bab ${order}` : "");
    const legacyCombinedTp = reference && [reference.item.tp, reference.item.iktp].filter(Boolean).join("\n");
    document.querySelector("#assessmentChapterTp").value = chapter?.tpText && chapter.tpText !== legacyCombinedTp ? chapter.tpText : reference?.item.tp || chapter?.tpText || "";
    document.querySelector("#assessmentChapterIktp").value = chapter?.iktpText ?? reference?.item.iktp ?? "";
    refreshEditorSources(classSelect.value, subjectSelect.value);
    const stages = chapter ? stagesForChapter(chapter) : [];
    setBusy(editor.querySelector('[data-assessment-action="generate-stages"]'), false);
    renderStageEditorRows(stages);
    state.dialogStageBaseline = readStageEditorRows();
    editor.hidden = false;
    content.hidden = true;
    setNotice("");
    document.querySelector("#assessmentChapterTitle").focus();
  }

  async function loadData() {
    setNotice("Memuat data penilaian...");
    const [classSnap, subjectSnap, studentSnap, assignmentSnap, chapterSnap, scoreSnap, homeworkSnap, academicSnap, schoolSnap, systemSnap] = await Promise.all([
      getDocs(collection(db, "classes")), getDocs(collection(db, "subjects")), getDocs(collection(db, "students")),
      getDocs(collection(db, "teachingAssignments")), getDocs(collection(db, "assessmentChapters")), getDocs(collection(db, "assessmentScores")),
      getDocs(collection(db, "homeworks")), getDoc(doc(db, "settings", "academic")), getDoc(doc(db, "settings", "school")),
      getDoc(doc(db, "settings", "system"))
    ]);
    const active = (snapshot) => (snapshot.data().status || "Aktif") === "Aktif";
    state.classes = classSnap.docs.filter(active).map((snapshot) => ({ id: snapshot.id, name: snapshot.data().name || snapshot.id }));
    state.classes.sort((a, b) => a.name.localeCompare(b.name, "id", { numeric: true, sensitivity: "base" }));
    state.subjects = subjectSnap.docs.filter(active).map((snapshot) => ({ id: snapshot.id, name: snapshot.data().name || snapshot.id }));
    state.subjects.sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
    state.students = studentSnap.docs.filter(active).map((snapshot) => ({ id: snapshot.id, name: snapshot.data().name || "Tanpa Nama", nisn: snapshot.data().nisn || "", classId: snapshot.data().classId || "" }));
    state.assignments = assignmentSnap.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() })).filter((item) => (item.status || "Aktif") === "Aktif");
    state.chapters = chapterSnap.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
    state.scores = scoreSnap.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
    state.homeworks = homeworkSnap.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
    const [bookResult, planResult] = await Promise.allSettled([getDocs(collection(db, "digitalBooks")), getDocs(collection(db, "teachingPlans"))]);
    if (bookResult.status === "fulfilled") state.books = bookResult.value.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
    else console.warn("Pustaka Digital belum dapat dimuat.", bookResult.reason);
    if (planResult.status === "fulfilled") state.plans = planResult.value.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
    else console.warn("Koleksi teachingPlans belum diizinkan oleh Firestore Rules.", planResult.reason);
    const academic = academicSnap.exists() ? academicSnap.data() : {};
    state.academicYear = academic.academicYear || "-";
    state.semester = academic.semester || "-";
    const school = schoolSnap.exists() ? schoolSnap.data() : {};
    state.schoolName = school.name || state.schoolName;
    state.schoolAddress = school.address || "";
    state.schoolLogo = school.schoolLogoDataUrl || state.schoolLogo;
    const system = systemSnap.exists() ? systemSnap.data() : {};
    state.appName = typeof system.appName === "string" && system.appName.trim() ? system.appName.trim() : "WONG MIT";
    renderTabs();
    setNotice("");
  }

  function currentScorePayload() {
    const scores = {};
    const chapter = state.chapters.find((item) => item.id === state.chapterId);
    const stages = stagesForChapter(chapter);
    const inputs = [...content.querySelectorAll("[data-score-student]")];
    for (const input of inputs) {
      const value = input.value.trim();
      if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100)) {
        input.focus();
        throw new Error("Nilai harus di antara 0 sampai 100.");
      }
      const studentId = input.dataset.scoreStudent;
      scores[studentId] ||= { ...Object.fromEntries(stages.map((stage) => [stage.id, null])), avg: null };
      scores[studentId][input.dataset.scoreField] = value === "" ? null : Number(value);
    }
    Object.values(scores).forEach((item) => { item.avg = average(stages.map((stage) => item[stage.id])); });
    return scores;
  }

  const generator = document.querySelector("#tpGeneratorModal");
  const drawer = document.querySelector("#assessmentPlanDrawer");
  const generatorStatus = document.querySelector("#tpGeneratorStatus");
  const generatorResult = document.querySelector("#tpGeneratorResult");
  const sourceSelect = document.querySelector("#tpSource");
  const bookSearch = document.querySelector("#tpBookSearch");
  const bookOptions = document.querySelector("#tpBookOptions");
  const confirmModal = document.querySelector("#tpConfirmModal");
  const toast = document.querySelector("#tpToast");
  const classNameForPlan = () => state.classes.find((item) => item.id === state.classId)?.name || "";
  const subjectNameForPlan = () => state.subjects.find((item) => item.id === state.subjectId)?.name || "";
  const validClassSubject = (classId = state.classId, subjectId = state.subjectId) => state.assignments.some((item) => item.classId === classId && item.subjectId === subjectId && (item.status || "Aktif") === "Aktif");
  const classSubjectWarning = () => `Mapel ${subjectNameForPlan()} tidak ada di kelas ${classNameForPlan()}. Pilih kelas dan mapel yang sesuai.`;
  const notify = (message, isError = false) => { toast.classList.remove("is-error"); toast.textContent = message; toast.hidden = false; if (isError) { void toast.offsetWidth; toast.classList.add("is-error"); } window.clearTimeout(notify.timer); notify.timer = window.setTimeout(() => { toast.hidden = true; }, 3600); };
  const ask = (title, message, accept = "Lanjutkan") => new Promise((resolve) => {
    document.querySelector("#tpConfirmTitle").textContent = title;
    document.querySelector("#tpConfirmMessage").textContent = message;
    confirmModal.querySelector('[data-confirm-action="accept"]').textContent = accept;
    confirmModal.hidden = false;
    const finish = (value) => { confirmModal.hidden = true; confirmModal.removeEventListener("click", click); resolve(value); };
    const click = (event) => { if (event.target === confirmModal || event.target.closest('[data-confirm-action="cancel"]')) finish(false); else if (event.target.closest('[data-confirm-action="accept"]')) finish(true); };
    confirmModal.addEventListener("click", click);
    confirmModal.querySelector('[data-confirm-action="accept"]').focus();
  });
  function drawPlanDrawer() {
    const plans = plansForSelection();
    const plan = plans.find((item) => item.id === state.drawerPlanId) || plans[0];
    if (!plan) return;
    state.drawerPlanId = plan.id;
    document.querySelector("#assessmentPlanDrawerTitle").textContent = `Acuan TP/CP · ${classNameForPlan()} ${subjectNameForPlan()}`;
    document.querySelector("#assessmentPlanDrawerYear").textContent = `Tahun Ajaran ${state.academicYear}`;
    document.querySelector("#assessmentPlanDrawerBody").innerHTML = `${plans.length > 1 ? `<label class="assessment-drawer-select">Pilih acuan<select data-drawer-plan>${plans.map((item, index) => `<option value="${escapeHtml(item.id)}"${selectedOption(item.id, plan.id)}>${escapeHtml(item.semesterScope === "2 Semester" ? "Semua Semester" : item.semesterScope)} · Acuan ${index + 1}</option>`).join("")}</select></label>` : ""}
      <section class="assessment-drawer-cp"><h3>Capaian Pembelajaran (CP)</h3><p>${escapeHtml(plan.cp || "Belum diisi.")}</p></section>
      ${renderPlanGroups(plan.items || [], plan.semesterScope, plan.id)}`;
  }
  drawer.addEventListener("change", (event) => {
    if (event.target.matches("[data-drawer-plan]")) { state.drawerPlanId = event.target.value; drawPlanDrawer(); }
  });
  drawer.addEventListener("click", async (event) => {
    const copy = event.target.closest('[data-tp-action="copy"]');
    if (copy) {
      const plan = state.plans.find((item) => item.id === copy.dataset.planId);
      const item = plan?.items?.[Number(copy.dataset.index)];
      if (!item) return;
      try { await navigator.clipboard.writeText([item.chapterTitle, item.tp, item.iktp].filter(Boolean).join("\n")); notify("Judul bab, TP, dan IKTP berhasil disalin."); }
      catch { notify("Clipboard tidak tersedia pada browser ini.", true); }
      return;
    }
    const action = event.target.closest("[data-drawer-action]")?.dataset.drawerAction;
    if (action === "close" || event.target === drawer) { drawer.close(); return; }
    if (action === "edit" || action === "regenerate") {
      const plan = plansForSelection().find((item) => item.id === state.drawerPlanId);
      if (!plan) return;
      drawer.close();
      if (openGenerator(plan) && action === "regenerate") {
        generatorStatus.textContent = "Memulai penyusunan ulang TP/CP…";
        generator.querySelector('[data-tp-action="regenerate"]').click();
      }
    }
  });
  const setBusy = (button, busy, label = "Memproses…") => {
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent.trim();
    button.disabled = busy;
    button.classList.toggle("is-loading", busy);
    button.textContent = busy ? label : button.dataset.idleLabel;
  };
  const updatePlanField = (field, index, value) => {
    if (!state.generatedPlan) return;
    if (field === "cp") state.generatedPlan.cp = value;
    else if (state.generatedPlan.items[index]) state.generatedPlan.items[index][field] = value;
  };
  const showGeneratedPlan = (plan) => {
    state.generatedPlan = structuredClone(plan);
    generatorResult.innerHTML = `<section class="tp-result"><h3>Capaian Pembelajaran (CP) <button type="button" class="master-secondary-button" data-tp-action="edit-cp">Edit</button></h3><p class="tp-cp-display">${escapeHtml(plan.cp || "")}</p><textarea class="tp-cp-editor" data-plan-field="cp" hidden>${escapeHtml(plan.cp || "")}</textarea><h3>Tujuan Pembelajaran (TP) &amp; IKTP</h3>${renderPlanGroups(plan.items || [], plan.semesterScope)}</section>`;
    generator.querySelectorAll('[data-tp-action="download"], [data-tp-action="save"], [data-tp-action="submit-pending"]').forEach((button) => { button.hidden = false; });
    generator.querySelector('[data-tp-action="submit"]').hidden = true;
    generator.querySelector('[data-tp-action="regenerate"]').hidden = false;
  };
  function positionBookOptions() {
    if (bookOptions.hidden) return;
    const anchor = bookSearch.getBoundingClientRect();
    const modal = generator.querySelector(".tp-generator-dialog").getBoundingClientRect();
    const lowerBound = Math.min(window.innerHeight - 12, modal.bottom - 12);
    const upperBound = Math.max(12, modal.top + 12);
    const below = lowerBound - anchor.bottom;
    const above = anchor.top - upperBound;
    const openUp = below < 180 && above > below;
    bookOptions.style.left = `${anchor.left}px`;
    bookOptions.style.width = `${anchor.width}px`;
    bookOptions.style.maxHeight = `${Math.max(120, Math.min(280, openUp ? above - 8 : below - 8))}px`;
    bookOptions.style.top = openUp ? "auto" : `${anchor.bottom + 4}px`;
    bookOptions.style.bottom = openUp ? `${window.innerHeight - anchor.top + 4}px` : "auto";
  }
  function renderBookOptions() {
    const query = bookSearch.value.trim().toLocaleLowerCase("id");
    const books = state.books.filter((book) => [book.title, book.grade, book.subject, book.bookType, book.category].some((value) => String(value || "").toLocaleLowerCase("id").includes(query)));
    bookOptions.innerHTML = books.length ? books.map((book) => `<button type="button" role="option" aria-selected="${book.id === state.selectedBookId}" data-book-id="${escapeHtml(book.id)}"><strong>${escapeHtml(book.title || "Tanpa Judul")}</strong><small>${escapeHtml([book.grade, book.subject, book.bookType || book.category].filter(Boolean).join(" · "))}</small></button>`).join("") : `<p class="tp-book-empty">Buku tidak ditemukan.</p>`;
    bookOptions.hidden = false;
    positionBookOptions();
  }
  const openGenerator = (plan = null) => {
    if (!state.classId || !state.subjectId) { notify("Pilih kelas dan mapel terlebih dahulu.", true); return false; }
    if (!validClassSubject()) { notify(classSubjectWarning(), true); return false; }
    state.editingPlanId = plan?.id || "";
    state.selectedBookId = "";
    document.querySelector("#tpGeneratorTitle").textContent = plan ? "Edit TP/CP" : "Buat TP/CP (AI)";
    document.querySelector("#tpGeneratorIdentity").value = `${classNameForPlan()} · ${subjectNameForPlan()}`;
    document.querySelector("#tpGeneratorContext").textContent = `Tahun ajaran ${state.academicYear}`;
    document.querySelector("#tpSemester").value = plan?.semesterScope || "2 Semester";
    document.querySelector("#tpExtraPrompt").value = plan?.notes || "";
    bookSearch.value = ""; document.querySelector("#tpBook").value = "";
    generatorResult.innerHTML = ""; generatorStatus.textContent = ""; generatorStatus.classList.remove("is-error"); state.generatedPlan = null;
    generator.querySelectorAll('[data-tp-action="download"], [data-tp-action="save"], [data-tp-action="submit-pending"]').forEach((button) => { button.hidden = true; });
    generator.querySelector('[data-tp-action="regenerate"]').hidden = true;
    generator.hidden = false; sourceSelect.value = plan?.sourceType || "none";
    document.querySelector("#tpBookWrap").hidden = sourceSelect.value !== "library";
    document.querySelector("#tpPdfWrap").hidden = sourceSelect.value !== "upload_pdf";
    document.querySelector("#tpNoBookWarning").hidden = sourceSelect.value !== "none";
    if (plan) showGeneratedPlan(plan);
    else generator.querySelector('[data-tp-action="submit"]').hidden = false;
    return true;
  };
  sourceSelect.addEventListener("change", () => {
    document.querySelector("#tpBookWrap").hidden = sourceSelect.value !== "library";
    document.querySelector("#tpPdfWrap").hidden = sourceSelect.value !== "upload_pdf";
    document.querySelector("#tpNoBookWarning").hidden = sourceSelect.value !== "none";
    document.querySelector("#tpPdfStatus").textContent = "";
  });
  bookSearch.addEventListener("input", renderBookOptions);
  bookSearch.addEventListener("focus", renderBookOptions);
  bookOptions.addEventListener("click", (event) => {
    const option = event.target.closest("[data-book-id]"); if (!option) return;
    const book = state.books.find((item) => item.id === option.dataset.bookId); if (!book) return;
    state.selectedBookId = book.id; document.querySelector("#tpBook").value = book.id; bookSearch.value = `${book.title || "Tanpa Judul"} · ${[book.grade, book.subject, book.bookType || book.category].filter(Boolean).join(" · ")}`; bookOptions.hidden = true;
  });
  window.addEventListener("resize", positionBookOptions);
  generator.querySelector(".tp-generator-body").addEventListener("scroll", positionBookOptions, { passive: true });
  document.addEventListener("click", (event) => { if (!event.target.closest("#tpBookWrap")) bookOptions.hidden = true; });
  async function extractPdfText(file) {
    const pdfjs = await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = "";
    for (let pageNo = 1; pageNo <= pdf.numPages && text.length < 45000; pageNo += 1) { const page = await pdf.getPage(pageNo); const content = await page.getTextContent(); text += `${content.items.map((item) => item.str || "").join(" ")}\n`; }
    return text.slice(0, 45000);
  }
  async function downloadPlanDocx(plan) {
    const { Document, Packer, Paragraph, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType, ShadingType } = await import("https://cdn.jsdelivr.net/npm/docx@9.5.1/+esm");
    const borders = Object.fromEntries(["top", "bottom", "left", "right", "insideHorizontal", "insideVertical"].map((key) => [key, { style: BorderStyle.SINGLE, size: 4, color: "B8C5D4" }]));
    const cell = (text, header = false) => new TableCell({ children: [new Paragraph({ text: String(text || ""), spacing: { before: 60, after: 60 }, alignment: header ? AlignmentType.CENTER : AlignmentType.LEFT })], margins: { top: 120, bottom: 120, left: 130, right: 130 }, shading: header ? { type: ShadingType.CLEAR, fill: "EAF0F6" } : undefined });
    const rows = [new TableRow({ tableHeader: true, children: [cell("No", true), cell("Bab / Materi", true), cell("Tujuan Pembelajaran (TP)", true), cell("IKTP", true)] })];
    for (const semester of ["Semester 1", "Semester 2"]) {
      const entries = (plan.items || []).map((item, index) => ({ item, index })).filter(({ item, index }) => semesterForItem(item, plan.semesterScope, index) === semester);
      if (!entries.length || (plan.semesterScope !== "2 Semester" && plan.semesterScope !== semester)) continue;
      rows.push(new TableRow({ children: [new TableCell({ columnSpan: 4, children: [new Paragraph({ text: semester, heading: HeadingLevel.HEADING_2 })], shading: { type: ShadingType.CLEAR, fill: "F2F5F8" } })] }));
      entries.forEach(({ item, index }) => rows.push(new TableRow({ children: [cell(String(index + 1)), cell(item.chapterTitle), cell(item.tp), cell(item.iktp)] })));
    }
    const table = new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE }, borders });
    const children = [new Paragraph({ text: "PERANGKAT AJAR", heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { after: 80 } }), new Paragraph({ text: "CAPAIAN PEMBELAJARAN & TUJUAN PEMBELAJARAN", alignment: AlignmentType.CENTER, spacing: { after: 240 } }), new Paragraph({ text: `Kelas: ${plan.className}     Mata Pelajaran: ${plan.subjectName}`, spacing: { after: 80 } }), new Paragraph({ text: `Cakupan: ${plan.semesterScope}     Tahun Ajaran: ${plan.academicYear}`, spacing: { after: 240 } }), new Paragraph({ text: "A. Capaian Pembelajaran (CP)", heading: HeadingLevel.HEADING_1, spacing: { before: 180, after: 100 } }), new Paragraph({ text: plan.cp || "", spacing: { after: 240 } }), new Paragraph({ text: "B. Tujuan Pembelajaran (TP) & IKTP", heading: HeadingLevel.HEADING_1, spacing: { before: 160, after: 120 } }), table];
    const blob = await Packer.toBlob(new Document({ styles: { default: { document: { run: { size: 24, font: "Arial" }, paragraph: { spacing: { line: 300 } } } } }, sections: [{ properties: { page: { margin: { top: 900, right: 850, bottom: 900, left: 850 } } }, children }] }));
    const sanitize = (value) => String(value || "").trim().replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_-]/gu, "");
    downloadAssessmentBlob(blob, `TP-CP-${sanitize(plan.subjectName)}-${sanitize(plan.className)}-${sanitize(plan.semesterScope)}.docx`);
  }
  generator.addEventListener("input", (event) => { const field = event.target.closest("[data-plan-field]"); if (field) updatePlanField(field.dataset.planField, Number(field.dataset.index), field.value); });
  generator.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-tp-action]"); if (!button) return;
    const action = button.dataset.tpAction;
    if (state.generatorBusy) return;
    if (action === "edit-cp") { const display = generator.querySelector(".tp-cp-display"); const input = generator.querySelector(".tp-cp-editor"); display.hidden = !display.hidden; input.hidden = !input.hidden; display.textContent = state.generatedPlan.cp; button.textContent = input.hidden ? "Edit" : "Selesai"; if (!input.hidden) input.focus(); return; }
    if (action === "edit-item") { const card = button.closest(".tp-item-card"); const display = card.querySelector(".tp-item-display"); const editorFields = card.querySelector(".tp-item-edit"); display.hidden = !display.hidden; editorFields.hidden = !editorFields.hidden; if (editorFields.hidden) { const item = state.generatedPlan.items[Number(button.dataset.index)]; display.innerHTML = `<h5>${escapeHtml(item.chapterTitle || "")}</h5><p><strong>TP:</strong> ${escapeHtml(item.tp || "")}</p><p><strong>IKTP:</strong> ${escapeHtml(item.iktp || "")}</p>`; } button.textContent = editorFields.hidden ? "Edit" : "Selesai"; return; }
    if (action === "close") { if (await ask("Tutup generator?", "Hasil yang belum disimpan akan hilang.", "Tutup")) generator.hidden = true; return; }
    if (action === "copy") {
      const sourcePlan = button.dataset.planId ? state.plans.find((item) => item.id === button.dataset.planId) : state.generatedPlan;
      const item = sourcePlan?.items?.[Number(button.dataset.index)]; if (!item) return;
      const oldText = button.textContent; setBusy(button, true, "Menyalin…");
      try { await navigator.clipboard.writeText([item.chapterTitle, item.tp, item.iktp].filter(Boolean).join("\n")); notify("Judul bab, TP, dan IKTP berhasil disalin."); } catch { notify("Clipboard tidak tersedia pada browser ini.", true); }
      finally { button.textContent = oldText; button.disabled = false; button.classList.remove("is-loading"); } return;
    }
    if ((action === "submit" || action === "regenerate") && !validClassSubject()) { notify(classSubjectWarning(), true); return; }
    if (["download", "save", "submit-pending"].includes(action)) {
      const title = action === "download" ? "Unduh dokumen?" : action === "save" ? "Simpan TP/CP?" : "Ajukan ke Pustaka Digital?";
      const message = action === "download" ? "Unduh dokumen DOCX ke perangkat tanpa menyimpan ke aplikasi WONG MIT?" : action === "save" ? "Rencana TP/CP ini akan disimpan ke perangkat ajar Anda saja (tanpa diajukan ke daftar Pustaka Digital). Lanjutkan?" : "Simpan dan ajukan rencana ini untuk ditinjau Admin/Kepala Sekolah?";
      if (!await ask(title, message, action === "download" ? "Unduh" : "Simpan")) return;
    }
    state.generatorBusy = true;
    setBusy(button, true, action === "submit" || action === "regenerate" ? "Menghasilkan…" : action === "download" ? "Menyusun DOCX…" : "Menyimpan…");
    try {
    if (action === "submit" || action === "regenerate") {
        const sourceType = sourceSelect.value; let extractedText = ""; let sourceTitle = ""; let driveFileId = "";
        if (sourceType === "library") {
          const book = state.books.find((item) => item.id === document.querySelector("#tpBook").value);
          if (!book) throw new Error("Pilih buku dari Pustaka Digital.");
          sourceTitle = book.title || "";
          extractedText = [book.title, book.grade, book.subject, book.bookType || book.category].filter(Boolean).join(" · ");
          driveFileId = clean(book.driveFileId) || (String(book.driveUrl || "").match(/\/d\/([\w-]+)/)?.[1]) || (String(book.driveUrl || "").match(/[?&]id=([\w-]+)/)?.[1]) || "";
        }
        if (sourceType === "upload_pdf") { const file = document.querySelector("#tpPdf").files[0]; if (!file || (!file.type.includes("pdf") && !file.name.toLowerCase().endsWith(".pdf"))) throw new Error("Pilih file PDF yang valid."); document.querySelector("#tpPdfStatus").textContent = "Mengekstrak teks PDF di browser…"; extractedText = await extractPdfText(file); sourceTitle = file.name; if (!extractedText.trim()) throw new Error("Teks PDF tidak dapat diekstrak."); document.querySelector("#tpPdfStatus").textContent = `${extractedText.length.toLocaleString("id-ID")} karakter diekstrak di browser.`; }
        generatorStatus.textContent = "Menghasilkan TP dan CP…";
        const payload = { action: "generate_tp_cp", className: classNameForPlan(), subjectName: subjectNameForPlan(), semesterScope: document.querySelector("#tpSemester").value, sourceType, sourceTitle, driveFileId, extractedText, extraPrompt: document.querySelector("#tpExtraPrompt").value.trim() };
        const response = await fetch(AI_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
        if (!response.ok) throw new Error("Layanan AI belum dapat dihubungi."); const result = await response.json();
        if (result.ok === false || !result.cp || !Array.isArray(result.items)) throw new Error(result.message || "Format hasil AI tidak lengkap (CP dan items diperlukan).");
        showGeneratedPlan({ ...payload, cp: result.cp, items: result.items }); generatorStatus.textContent = "Hasil siap ditinjau dan diedit.";
      } else if (action === "download") { await downloadPlanDocx(state.generatedPlan); notify("Dokumen DOCX berhasil diunduh."); }
      else if (action === "save" || action === "submit-pending") {
        const plan = state.generatedPlan; if (!plan) throw new Error("Hasil TP/CP belum tersedia.");
        const data = { teacherId: profile.teacherId || userUid, createdByUid: profile.uid || userUid, className: plan.className, subjectId: state.subjectId, subjectName: plan.subjectName, semesterScope: plan.semesterScope, academicYear: state.academicYear, cp: plan.cp, items: plan.items, notes: plan.extraPrompt || "", sourceType: plan.sourceType || "none", sourceTitle: plan.sourceTitle || "", libraryStatus: action === "submit-pending" ? "pending" : (state.plans.find((item) => item.id === state.editingPlanId)?.libraryStatus || "none"), updatedAt: serverTimestamp() };
        if (state.editingPlanId) { await updateDoc(doc(db, "teachingPlans", state.editingPlanId), data); state.plans = state.plans.map((item) => item.id === state.editingPlanId ? { ...item, ...data } : item); }
        else { data.createdAt = serverTimestamp(); const ref = await addDoc(collection(db, "teachingPlans"), data); state.plans.unshift({ id: ref.id, ...data }); }
        generator.hidden = true; renderTabs(); notify(action === "submit-pending" ? "TP/CP tersimpan dan diajukan ke Pustaka Digital." : "TP/CP berhasil disimpan.");
      }
    } catch (error) { generatorStatus.textContent = error.message || "Aksi belum berhasil."; generatorStatus.classList.add("is-error"); }
    finally { state.generatorBusy = false; setBusy(button, false); }
  });

  content.addEventListener("click", async (event) => {
    const savedCopy = event.target.closest('[data-tp-action="copy"][data-plan-id]');
    if (savedCopy) {
      const plan = state.plans.find((item) => item.id === savedCopy.dataset.planId);
      const item = plan?.items?.[Number(savedCopy.dataset.index)];
      if (item) {
        setBusy(savedCopy, true, "Menyalin…");
        try { await navigator.clipboard.writeText([item.chapterTitle, item.tp, item.iktp].filter(Boolean).join("\n")); notify("Judul bab, TP, dan IKTP berhasil disalin."); }
        catch { notify("Clipboard tidak tersedia pada browser ini.", true); }
        finally { setBusy(savedCopy, false); }
      }
      return;
    }
    const tab = event.target.closest("[data-assessment-tab]");
    if (tab) { state.tab = tab.dataset.assessmentTab; state.homeworkEditorOpen = false; renderTabs(); return; }
    const actionButton = event.target.closest("[data-assessment-action]");
    if (!actionButton) return;
    const action = actionButton.dataset.assessmentAction;
    try {
      if (action === "add-chapter") { if (!validClassSubject()) { notify(classSubjectWarning(), true); return; } openChapterEditor(); }
      if (action === "generate-tp-cp") openGenerator();
      if (action === "view-plan") { state.drawerPlanId = ""; drawPlanDrawer(); if (state.drawerPlanId) drawer.showModal(); }
      if (action === "edit-chapter") {
        const chapter = state.chapters.find((item) => item.id === actionButton.dataset.id) || null;
        const reference = savedPlanItems().find((item) => item.key === actionButton.dataset.source) || null;
        if (chapter || reference) openChapterEditor(chapter, reference);
      }
      if (action === "toggle-homework") {
        const homeworks = state.homeworks.filter((item) => item.classId === state.classId
          && item.subjectId === state.subjectId
          && (!item.chapterId || item.chapterId === state.chapterId));
        const selected = homeworks[0];
        state.homeworkId = selected?.id || "";
        state.homeworkStageId = selected?.stageId || "";
        state.homeworkEditorOpen = true;
        renderTabs();
      }
      if (action === "cancel-homework") { state.homeworkEditorOpen = false; renderTabs(); }
      if (action === "toggle-homework-done") {
        const homework = state.homeworks.find((item) => item.id === actionButton.dataset.homeworkId);
        if (!homework) return setNotice("Catatan PR tidak ditemukan.", true);
        const homeworkDone = actionButton.dataset.homeworkDone !== "true";
        await updateDoc(doc(db, "homeworks", homework.id), { done: homeworkDone, updatedAt: serverTimestamp() });
        state.homeworks = state.homeworks.map((item) => item.id === homework.id ? { ...item, done: homeworkDone } : item);
        renderTabs();
        setNotice(homeworkDone ? "PR ditandai selesai." : "Status selesai PR dibatalkan.");
      }
      if (action === "delete-chapter") {
        const chapter = state.chapters.find((item) => item.id === actionButton.dataset.id);
        if (!chapter || !confirm(`Hapus bab “${chapter.title}”? Nilai yang sudah tersimpan untuk bab ini juga akan dihapus.`)) return;
        const relatedScore = state.scores.find((item) => item.id === idForScore(chapter.classId, chapter.subjectId, chapter.id));
        const batch = writeBatch(db);
        if (relatedScore) batch.delete(doc(db, "assessmentScores", relatedScore.id));
        batch.delete(doc(db, "assessmentChapters", chapter.id));
        await batch.commit();
        state.scores = state.scores.filter((item) => item.id !== relatedScore?.id);
        state.chapters = state.chapters.filter((item) => item.id !== chapter.id);
        renderTabs(); setNotice("Bab dan nilainya berhasil dihapus.");
      }
      if (action === "save-scores") {
        if (!state.classId || !state.subjectId || !state.chapterId) return setNotice("Pilih kelas, mapel, dan bab terlebih dahulu.", true);
        const scores = currentScorePayload();
        state.busy = true; renderTabs();
        const scoreId = idForScore(state.classId, state.subjectId, state.chapterId);
        const existingScore = state.scores.find((item) => item.id === scoreId);
        const payload = { classId: state.classId, subjectId: state.subjectId, chapterId: state.chapterId, academicYear: state.academicYear, semester: state.semester, scores, createdByUid: existingScore?.createdByUid || userUid, updatedByUid: userUid, updatedByName: userName, updatedAt: serverTimestamp() };
        await setDoc(doc(db, "assessmentScores", scoreId), payload);
        state.scores = [...state.scores.filter((item) => item.id !== scoreId), { id: scoreId, ...payload, updatedAt: new Date() }];
        state.busy = false; renderTabs(); setNotice("Nilai berhasil disimpan.");
      }
      if (action === "export" || action === "print") {
        setExportButtonLoading(actionButton, true);
        try {
          if (action === "export") await exportRecap();
          else await exportRecapPdf();
        } finally {
          setExportButtonLoading(actionButton, false);
        }
      }
    } catch (error) {
      state.busy = false;
      renderTabs();
      setNotice(error.message || "Belum berhasil. Silakan coba lagi.", true);
      console.error(error);
    }
  });

  content.addEventListener("input", (event) => {
    const input = event.target.closest("[data-score-student]");
    if (!input) return;
    const row = input.closest("tr");
    const values = [...row.querySelectorAll("[data-score-field]")].map((item) => item.value);
    const avg = average(values);
    const output = row.querySelector("[data-score-average]");
    output.textContent = scoreLabel(avg);
    output.className = `assessment-average ${avg === null ? "is-empty" : avg >= 75 ? "is-passed" : "is-remedial"}`;
  });

  content.addEventListener("change", (event) => {
    const homeworkRecord = event.target.closest("[data-homework-record]");
    if (homeworkRecord) {
      state.homeworkId = homeworkRecord.value;
      state.homeworkStageId = state.homeworks.find((item) => item.id === state.homeworkId)?.stageId || "";
      renderTabs();
      return;
    }
    const homeworkStage = event.target.closest("[data-homework-stage]");
    if (homeworkStage) {
      state.homeworkStageId = homeworkStage.value;
      return;
    }
    const filter = event.target.closest("[data-assessment-filter]");
    if (!filter) return;
    state.homeworkEditorOpen = false;
    state.homeworkId = "";
    state.homeworkStageId = "";
    if (filter.dataset.assessmentFilter === "class") { state.classId = filter.value; state.subjectId = ""; state.chapterId = ""; }
    if (filter.dataset.assessmentFilter === "subject") { state.subjectId = filter.value; state.chapterId = ""; }
    if (filter.dataset.assessmentFilter === "chapter") state.chapterId = filter.value;
    renderTabs();
  });

  const chapterForm = document.querySelector("#assessmentChapterForm");
  chapterForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.chapterSaving) return;
    const chapterId = document.querySelector("#assessmentChapterId").value;
    const stages = readStageEditorRows();
    const payload = {
      classId: document.querySelector("#assessmentChapterClass").value,
      subjectId: document.querySelector("#assessmentChapterSubject").value,
      academicYear: state.academicYear,
      semester: document.querySelector("#assessmentChapterSemester").value,
      order: document.querySelector("#assessmentChapterOrder").value.trim(),
      title: document.querySelector("#assessmentChapterTitle").value.trim(),
      tpText: document.querySelector("#assessmentChapterTp").value.trim(),
      iktpText: document.querySelector("#assessmentChapterIktp").value.trim(),
      planItemKey: state.editorSourceKey,
      stages,
      updatedAt: serverTimestamp()
    };
    if (!payload.classId || !payload.subjectId || !payload.order || !payload.title || !payload.tpText || !stages.length || stages.some((stage) => !stage.label)) return setNotice("Lengkapi identitas bab, TP Global, dan sedikitnya satu tahapan dengan label.", true);
    if (new Set(stages.map((stage) => stage.id)).size !== stages.length) return setNotice("Setiap tahapan harus memiliki identitas berbeda. Hapus lalu tambahkan kembali tahapan yang sama.", true);
    if (!validClassSubject(payload.classId, payload.subjectId)) return setNotice("Kelas dan mapel tidak memiliki penugasan aktif.", true);
    const saveButton = chapterForm.querySelector('[type="submit"]');
    state.chapterSaving = true;
    saveButton.disabled = true;
    try {
      if (chapterId) {
        await updateDoc(doc(db, "assessmentChapters", chapterId), payload);
        state.chapters = state.chapters.map((item) => item.id === chapterId ? { ...item, ...payload } : item);
        state.chapterId = chapterId;
      } else {
        const newDoc = doc(collection(db, "assessmentChapters"));
        const newChapter = { ...payload, createdByUid: userUid, createdByName: userName, createdAt: serverTimestamp() };
        await setDoc(newDoc, newChapter);
        state.chapters.push({ id: newDoc.id, ...newChapter });
        state.chapterId = newDoc.id;
      }
      state.classId = payload.classId;
      state.subjectId = payload.subjectId;
      editor.hidden = true; content.hidden = false; state.homeworkEditorOpen = false; renderTabs(); setNotice("Bab berhasil disimpan.");
    } catch (error) { setNotice(error.message || "Bab belum berhasil disimpan.", true); }
    finally { state.chapterSaving = false; saveButton.disabled = false; }
  });

  content.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-homework-form]");
    if (!form) return;
    event.preventDefault();
    const homeworkId = form.querySelector("[data-homework-record]")?.value || "";
    const existingHomework = state.homeworks.find((item) => item.id === homeworkId);
    const text = form.querySelector("[data-homework-value]").value.trim();
    const dueDate = form.querySelector("[data-homework-date]").value;
    const stageId = form.querySelector("[data-homework-stage]").value || "";
    if (!state.classId || !state.subjectId || !text || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return setNotice("Lengkapi kelas, mapel, isi PR, dan tanggal penyetoran.", true);
    }
    const homework = {
      classId: existingHomework?.classId || state.classId,
      subjectId: existingHomework?.subjectId || state.subjectId,
      chapterId: existingHomework ? existingHomework.chapterId || "" : state.chapterId || "",
      stageId,
      text,
      dueDate,
      academicYear: state.academicYear,
      semester: state.semester
    };
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Menyimpan...";
    try {
      if (existingHomework) {
        const done = existingHomework.text === text && existingHomework.dueDate === dueDate ? existingHomework.done === true : false;
        const payload = { ...homework, done, updatedAt: serverTimestamp() };
        await updateDoc(doc(db, "homeworks", existingHomework.id), payload);
        state.homeworks = state.homeworks.map((item) => item.id === existingHomework.id ? { ...item, ...payload } : item);
      } else {
        const newDoc = doc(collection(db, "homeworks"));
        const newHomework = {
          ...homework,
          done: false,
          createdByUid: userUid,
          createdByName: userName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        await setDoc(newDoc, newHomework);
        state.homeworks.push({ id: newDoc.id, ...newHomework });
      }
      state.homeworkEditorOpen = false;
      state.homeworkId = "";
      state.homeworkStageId = "";
      renderTabs();
      setNotice("PR berhasil disimpan.");
    } catch (error) {
      submitButton.disabled = false;
      submitButton.textContent = "Simpan PR";
      setNotice(error.message || "PR belum berhasil disimpan.", true);
      console.error(error);
    }
  });

  editor.addEventListener("click", async (event) => {
    const action = event.target.closest("[data-assessment-action]")?.dataset.assessmentAction;
    const stageActionButton = event.target.closest("[data-stage-action]");
    const stageAction = stageActionButton?.dataset.stageAction;
    if (action === "cancel-editor") closeChapterEditor();
    if (action === "use-saved-tp") {
      const plan = state.plans.find((item) => item.id === document.querySelector("#assessmentSavedPlan").value);
      const firstItem = plan?.items?.[0];
      if (!firstItem) return setNotice("Pilih rencana tersimpan yang memiliki daftar TP.", true);
      if (await ask("Gunakan TP tersimpan?", `Gunakan TP dari bab “${firstItem.chapterTitle || "Bab pertama"}” pada kolom Tujuan Pembelajaran Global?`, "Gunakan")) {
        document.querySelector("#assessmentChapterTp").value = firstItem.tp || "";
        document.querySelector("#assessmentChapterIktp").value = firstItem.iktp || "";
      }
    }
    if (action === "add-stage") {
      renderStageEditorRows([...readStageEditorRows(), { id: newStageId(), label: "", type: "Formatif", guide: "" }]);
    }
    if (stageAction === "remove") {
      const stages = readStageEditorRows();
      stages.splice(Number(stageActionButton.dataset.stageIndex), 1);
      renderStageEditorRows(stages);
    }
    if (action === "generate-stages") {
      const classId = document.querySelector("#assessmentChapterClass").value;
      const subjectId = document.querySelector("#assessmentChapterSubject").value;
      const chapterTitle = document.querySelector("#assessmentChapterTitle").value.trim();
      const tpGlobal = document.querySelector("#assessmentChapterTp").value.trim();
      if (!chapterTitle || !tpGlobal) {
        setNotice("Isi Judul Bab dan TP Global terlebih dahulu.", true);
        document.querySelector(!chapterTitle ? "#assessmentChapterTitle" : "#assessmentChapterTp").focus();
        return;
      }
      const context = {
        action: "generate_stages",
        classId,
        subjectId,
        className: state.classes.find((item) => item.id === classId)?.name || "",
        subjectName: state.subjects.find((item) => item.id === subjectId)?.name || "",
        chapterTitle,
        tpGlobal,
        iktp: document.querySelector("#assessmentChapterIktp").value.trim()
      };
      const currentStages = readStageEditorRows();
      const teacherChangedStages = JSON.stringify(currentStages) !== JSON.stringify(state.dialogStageBaseline);
      const button = editor.querySelector('[data-assessment-action="generate-stages"]');
      const session = state.editorSession;
      button.disabled = true;
      button.textContent = "Menyusun...";
      setNotice("Menyusun tahapan dengan AI...");
      try {
        const result = await generateStagesWithAI(context);
        if (session !== state.editorSession || editor.hidden) return;
        const changedWhileWaiting = JSON.stringify(readStageEditorRows()) !== JSON.stringify(currentStages);
        if (!changedWhileWaiting && (result.fromAI || !teacherChangedStages)) {
          renderStageEditorRows(result.stages.map((stage, index) => ({ ...stage, id: clean(stage.id) || newStageId(), label: clean(stage.label) || `Pertemuan ${index + 1}`, type: stage.type === "Sumatif" ? "Sumatif" : "Formatif", guide: clean(stage.guide) })));
        }
        setNotice(changedWhileWaiting ? "Tahapan yang diubah selama proses AI tetap dipertahankan." : result.fromAI
          ? "Draf tahapan dari AI siap. Silakan periksa dan sesuaikan sebelum menyimpan."
          : teacherChangedStages
            ? "AI belum dapat dihubungi. Tahapan yang sudah Anda ubah tetap aman dan tidak diganti."
            : "AI belum dapat dihubungi. Draf tahapan bawaan sudah disiapkan dan dapat Anda sesuaikan.");
      } finally {
        if (session === state.editorSession) { button.disabled = false; button.textContent = "Susun Otomatis dengan AI"; }
      }
    }
  });

  editor.addEventListener("change", (event) => {
    if (event.target.id === "assessmentChapterTitlePlan") {
      const reference = savedPlanItems(document.querySelector("#assessmentChapterClass").value, document.querySelector("#assessmentChapterSubject").value).find((item) => item.key === event.target.value);
      state.editorSourceKey = reference?.key || "";
      if (!reference) return;
      document.querySelector("#assessmentChapterTitle").value = reference.item.chapterTitle || `Bab ${reference.order}`;
      document.querySelector("#assessmentChapterOrder").value = reference.order;
      document.querySelector("#assessmentChapterSemester").value = reference.semester;
      document.querySelector("#assessmentChapterTp").value = reference.item.tp || "";
      document.querySelector("#assessmentChapterIktp").value = reference.item.iktp || "";
      return;
    }
    if (event.target.id === "assessmentChapterClass") {
      const subjectSelect = document.querySelector("#assessmentChapterSubject");
      subjectSelect.innerHTML = subjectOptions(event.target.value);
      state.editorSourceKey = "";
      refreshEditorSources(event.target.value, subjectSelect.value);
      return;
    }
    if (event.target.id === "assessmentChapterSubject") {
      state.editorSourceKey = "";
      refreshEditorSources(document.querySelector("#assessmentChapterClass").value, event.target.value);
    }
  });

  function recapRows() {
    const chapters = state.chapters.filter((item) => item.classId === state.classId && item.subjectId === state.subjectId).sort((a, b) => String(a.order).localeCompare(String(b.order), "id", { numeric: true }));
    const students = state.students.filter((item) => item.classId === state.classId).sort((a, b) => a.name.localeCompare(b.name, "id", { sensitivity: "base" }));
    const scoreByChapter = new Map(state.scores.map((item) => [item.chapterId, item.scores || {}]));
    return { chapters, rows: students.map((student, index) => {
      const chapterValues = chapters.map((chapter) => {
        const score = scoreByChapter.get(chapter.id)?.[student.id];
        return score ? averageForChapterScore(score, chapter) : null;
      });
      return { student, index, chapterValues, finalAverage: average(chapterValues) };
    }) };
  }

  async function exportRecapPdf() {
    const { chapters, rows } = recapRows();
    const className = state.classes.find((item) => item.id === state.classId)?.name || "-";
    const subjectName = state.subjects.find((item) => item.id === state.subjectId)?.name || "-";
    const exportedAt = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date()) + " WIB";
    const title = "REKAP NILAI SIAP RDM";
    const filenameDate = new Date().toISOString().slice(0, 10);
    await downloadReportPdf({
      filename: `${title.replace(/\s+/g, "_")}_${filenameDate}.pdf`,
      title,
      schoolName: state.schoolName,
      schoolAddress: state.schoolAddress || "-",
      academicLine: `SEMESTER ${semesterValueForExport(state.semester)} TAHUN AJARAN ${state.academicYear.toLocaleUpperCase("id")}`,
      metaRows: [
        [["Kelas", className], ["Periode", "Rekap Nilai"]],
        [["Mapel", subjectName], ["Tanggal Export", exportedAt]]
      ],
      exportedBy: userName,
      headers: [
        "No", "Nama Siswa",
        ...chapters.map((chapter) => `${chapter.order}. ${chapter.title}`),
        "Rata-rata Akhir (RDM)"
      ],
      rows: rows.map((row) => [
        row.index + 1,
        row.student.name,
        ...row.chapterValues.map(scoreLabel),
        scoreLabel(row.finalAverage)
      ]),
      logoUrl: state.schoolLogo,
      documentLabel: `${title} · ${state.schoolName} · SEMESTER ${semesterValueForExport(state.semester)} ${state.academicYear}`
    });
    setNotice("PDF berhasil diunduh.");
  }

  async function exportRecap() {
    if (!window.ExcelJS) return setNotice("Fitur Excel belum siap. Silakan gunakan Cetak / Print.", true);
    const { chapters, rows } = recapRows();
    const className = state.classes.find((item) => item.id === state.classId)?.name || "Semua";
    const subjectName = state.subjects.find((item) => item.id === state.subjectId)?.name || "-";
    const headers = ["No", "Nama Siswa", ...chapters.map((chapter) => `${chapter.order}. ${chapter.title}`), "Rata-rata Akhir (RDM)"];
    const exportedAt = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date()) + " WIB";
    const workbook = new window.ExcelJS.Workbook();
    workbook.creator = state.appName;
    const sheet = workbook.addWorksheet("Rekap RDM", { views: [{ showGridLines: false }] });
    const columnCount = headers.length;
    const layoutColumnCount = Math.max(columnCount, 8);
    sheet.mergeCells("A1:B3");
    [1, 2, 3].forEach((row) => sheet.mergeCells(row, 3, row, layoutColumnCount));
    sheet.mergeCells(4, 1, 4, layoutColumnCount);
    sheet.getCell("C1").value = "REKAP NILAI SIAP RDM";
    sheet.getCell("C2").value = state.schoolName;
    sheet.getCell("C3").value = `SEMESTER ${semesterValueForExport(state.semester)} TAHUN AJARAN ${state.academicYear.toLocaleUpperCase("id")}`;
    sheet.getCell("A4").value = state.schoolAddress || "-";
    [14, 12, 10, 9].forEach((size, index) => {
      const cell = sheet.getCell(index === 3 ? 4 : index + 1, index === 3 ? 1 : 3);
      cell.font = { name: "Cambria", size, bold: true, color: { argb: "FF1E3A5F" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      sheet.getRow(index + 1).height = index === 1 ? 22 : 25;
    });
    sheet.getCell("A4").alignment = { horizontal: "center", vertical: "middle" };
    for (let column = 1; column <= layoutColumnCount; column += 1) sheet.getCell(4, column).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D2B0" } };
    sheet.getRow(4).height = 13;
    sheet.getRow(5).height = 8;
    const logoData = await assessmentLogoBuffer(state.schoolLogo) || await assessmentLogoBuffer("./assets/logo-sekolah.png");
    const metadata = [
      ["A6", "B6", "C6", "D6", "Kelas", className], ["E6", "E6", "F6", layoutColumnCount, "Periode", "Rekap Nilai"],
      ["A7", "B7", "C7", "D7", "Mapel", subjectName], ["E7", "E7", "F7", layoutColumnCount, "Tanggal Export", exportedAt]
    ];
    metadata.forEach(([labelStart, labelEnd, valueStart, valueEnd, label, value]) => {
      if (labelStart !== labelEnd) sheet.mergeCells(`${labelStart}:${labelEnd}`);
      const row = Number(labelStart.match(/\d+/)[0]);
      const valueEndAddress = typeof valueEnd === "number" ? `${sheet.getColumn(valueEnd).letter}${row}` : valueEnd;
      if (valueStart !== valueEndAddress) sheet.mergeCells(`${valueStart}:${valueEndAddress}`);
      sheet.getCell(labelStart).value = label;
      sheet.getCell(labelStart).font = { name: "Cambria", bold: true, color: { argb: "FF0F2942" } };
      sheet.getCell(valueStart).value = `: ${value}`;
      sheet.getCell(valueStart).font = { name: "Cambria", color: { argb: "FF0F2942" } };
      sheet.getCell(labelStart).alignment = { vertical: "middle", horizontal: "left" };
      sheet.getCell(valueStart).alignment = { vertical: "middle", horizontal: "left", shrinkToFit: true };
      sheet.getRow(row).height = 20;
    });
    sheet.mergeCells(8, 1, 8, layoutColumnCount);
    sheet.getCell("A8").value = `Diekspor oleh : ${userName}`;
    sheet.getCell("A8").font = { name: "Cambria", size: 10, italic: true };
    sheet.getCell("A8").alignment = { horizontal: "right", vertical: "middle" };
    headers.forEach((header, index) => {
      const cell = sheet.getCell(9, index + 1);
      cell.value = header;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
      cell.font = { name: "Cambria", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = { top: { style: "thin", color: { argb: "FF94A3B8" } }, left: { style: "thin", color: { argb: "FF94A3B8" } }, bottom: { style: "thin", color: { argb: "FF94A3B8" } }, right: { style: "thin", color: { argb: "FF94A3B8" } } };
    });
    rows.forEach((row, index) => {
      const values = [index + 1, row.student.name, ...row.chapterValues.map((value) => scoreLabel(value)), scoreLabel(row.finalAverage)];
      values.forEach((value, columnIndex) => {
        const cell = sheet.getCell(index + 10, columnIndex + 1);
        cell.value = value;
        cell.font = { name: "Cambria", color: { argb: "FF0F2942" } };
        cell.alignment = { vertical: "middle", horizontal: columnIndex === 0 || columnIndex > 1 ? "center" : "left", shrinkToFit: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: index % 2 ? "FFEEF3FA" : "FFFFFFFF" } };
        cell.border = { top: { style: "thin", color: { argb: "FF94A3B8" } }, left: { style: "thin", color: { argb: "FF94A3B8" } }, bottom: { style: "thin", color: { argb: "FF94A3B8" } }, right: { style: "thin", color: { argb: "FF94A3B8" } } };
      });
    });
    sheet.columns.forEach((column, index) => { column.width = index === 0 ? 6 : index === 1 ? 28 : 20; });
    if (logoData) {
      const imageId = workbook.addImage({ buffer: logoData.buffer, extension: logoData.extension });
      sheet.addImage(imageId, centeredHeaderLogoPlacement(sheet));
    }
    sheet.autoFilter = { from: { row: 9, column: 1 }, to: { row: 9, column: columnCount } };
    sheet.views = [{ state: "frozen", ySplit: 9 }];
    sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    sheet.eachRow((row) => row.eachCell((cell) => { cell.font = { ...(cell.font || {}), name: "Cambria" }; }));
    try {
      const buffer = await workbook.xlsx.writeBuffer();
      downloadAssessmentBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Rekap_RDM_${className}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (error) {
      setNotice(error.message || "Export Excel gagal dibuat.", true);
      console.error(error);
    }
  }

  try { await loadData(); }
  catch (error) { setNotice("Data penilaian belum dapat dimuat. Periksa akses internet atau hubungi admin.", true); console.error(error); }
}
