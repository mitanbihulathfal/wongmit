import { queueNotification, writeAccountActivity } from "../account-activity.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs, getDoc, runTransaction,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { auth, db } from "../firebase-init.js";

import { publishedSections, createTeachingDocument, teachingClassLine } from "../teaching-export.js";
import { loadLogoData } from "../pdf-export.js";
import { chapterEditor, gradeFromClassName, phaseFromGrade } from "./penilaian.js";

const CATEGORIES = [
  "PAI & B. Arab (Kemenag)",
  "Umum (SIBI Kemendikdasmen)",
  "Mulok",
  "Dokumen Kurikulum",
  "CP / TP / Panduan",
  "Lainnya"
];
const GRADES = ["1", "2", "3", "4", "5", "6", "Semua Kelas"];
const BOOK_TYPES = ["Buku Siswa", "Buku Guru", "Modul / CP / TP", "Lainnya"];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function canManageBooks(profile) {
  return [profile.role, ...(Array.isArray(profile.roles) ? profile.roles : [])]
    .some((role) => ["admin", "kepsek", "kepala sekolah", "kepala_sekolah"].includes(String(role ?? "").trim().toLowerCase()));
}

function extractDriveFileId(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Masukkan URL Google Drive yang valid.");
  }
  const match = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/|$)/);
  if (url.protocol !== "https:" || url.hostname !== "drive.google.com" || !match) {
    throw new Error("Gunakan link Google Drive dengan format drive.google.com/file/d/ID/...");
  }
  return { driveUrl: url.href, driveFileId: match[1] };
}

function validateCoverUrl(value) {
  if (!value) return "";
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("URL cover tidak valid.");
  }
  if (url.protocol !== "https:" || !url.hostname) {
    throw new Error("URL cover harus menggunakan HTTPS.");
  }
  return url.href;
}

function driveThumbnailUrl(fileId) {
  return typeof fileId === "string" && /^[A-Za-z0-9_-]+$/.test(fileId)
    ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w300`
    : "";
}

function validateImportedBook(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Item harus berupa objek JSON.");
  }
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const category = typeof value.category === "string" ? value.category.trim() : "";
  const grade = typeof value.grade === "string" ? value.grade.trim() : "";
  const subject = value.subject === undefined ? "" : value.subject;
  const bookType = typeof value.bookType === "string" ? value.bookType.trim() : "";
  const suppliedId = typeof value.driveFileId === "string" ? value.driveFileId.trim() : "";
  const suppliedUrl = value.driveUrl === undefined ? "" : value.driveUrl;
  if (!title) throw new Error("Judul buku wajib diisi.");
  if (!CATEGORIES.includes(category)) throw new Error("Kategori tidak valid.");
  if (!GRADES.includes(grade)) throw new Error("Kelas tidak valid.");
  if (!BOOK_TYPES.includes(bookType)) throw new Error("Jenis buku tidak valid.");
  if (typeof subject !== "string") throw new Error("Mapel harus berupa teks.");
  if (value.driveFileId !== undefined && typeof value.driveFileId !== "string") {
    throw new Error("driveFileId harus berupa teks.");
  }
  if (typeof suppliedUrl !== "string") throw new Error("driveUrl harus berupa teks.");

  let drive;
  if (suppliedUrl.trim()) {
    drive = extractDriveFileId(suppliedUrl.trim());
    if (suppliedId && suppliedId !== drive.driveFileId) {
      throw new Error("driveFileId tidak sesuai dengan driveUrl.");
    }
  } else if (/^[A-Za-z0-9_-]+$/.test(suppliedId)) {
    drive = {
      driveFileId: suppliedId,
      driveUrl: `https://drive.google.com/file/d/${suppliedId}/view`
    };
  } else {
    throw new Error("Isi driveUrl Google Drive atau driveFileId yang valid.");
  }

  const coverUrl = value.coverUrl === undefined ? "" : value.coverUrl;
  if (typeof coverUrl !== "string") throw new Error("coverUrl harus berupa teks.");
  return {
    title,
    category,
    grade,
    subject: subject.trim(),
    bookType,
    ...drive,
    coverUrl: validateCoverUrl(coverUrl.trim()) || driveThumbnailUrl(drive.driveFileId)
  };
}

function bookIcon() {
  return '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7v14"/><path d="M3 18V5a2 2 0 0 1 2-2h4a3 3 0 0 1 3 3 3 3 0 0 1 3-3h4a2 2 0 0 1 2 2v13"/><path d="M3 18a2 2 0 0 1 2-2h4a3 3 0 0 1 3 3 3 3 0 0 1 3-3h4a2 2 0 0 1 2 2v2H3z"/></svg>';
}

const planArtTypes = plan => Array.isArray(plan.artTypes) ? plan.artTypes.filter(name => typeof name === "string" && name.trim()) : [];

function planSnapshotKey(value) {
  // Firestore map order can differ between a query and a transaction read.
  return JSON.stringify(value, (_, field) => {
    if (!field || typeof field !== "object" || Object.getPrototypeOf(field) !== Object.prototype) return field;
    return Object.fromEntries(Object.keys(field).sort().map(key => [key, field[key]]));
  });
}

function planCard({ id, plan }, school, pending, subjects) {
  const subject = String(plan.subjectName || "Perangkat Ajar");
  const group = subjects.get(plan.subjectId) || subjects.get(subject.trim().toLowerCase());
  const coverGroup = group === "PAI" || (!group && /\b(pai|arab|fikih|fiqih|akidah|akhlak|hadis|hadits|ski)\b|qur.an|sejarah kebudayaan islam/i.test(subject))
    ? "pai" : group === "Mulok" || (!group && /mulok|muatan lokal/i.test(subject)) ? "mulok" : "umum";
  const logo = school.resolvedLogo;
  const classLine = teachingClassLine({ ...plan, phase: plan.phase || phaseFromGrade(gradeFromClassName(plan.className)) });
  return `<article class="digital-book-card">
    <div class="plan-cover plan-cover--${coverGroup}">
      <small class="plan-cover-brand">WONG MIT</small>
      ${logo ? `<img alt="Logo madrasah" src="${escapeHtml(logo)}"><span class="plan-cover-emblem" hidden>WM</span>` : '<span class="plan-cover-emblem" aria-hidden="true">WM</span>'}
      <span class="plan-cover-label">PERANGKAT AJAR</span>
      <strong>${escapeHtml(subject)}</strong>
      ${classLine ? `<span>${escapeHtml(classLine)}</span>` : ""}
      ${school.name ? `<small>${escapeHtml(school.name)}</small>` : ""}
      ${plan.academicYear ? `<small>Tahun Ajaran ${escapeHtml(plan.academicYear)}</small>` : ""}
    </div>
    <div class="digital-book-content"><span class="digital-book-category">CP / TP / Panduan</span>
      <h2>${escapeHtml(subject)} · ${escapeHtml(plan.className)}</h2>
      <p class="digital-book-meta">${escapeHtml([...planArtTypes(plan), plan.semesterScope, plan.academicYear].filter(Boolean).join(" · "))}</p>
      <p class="digital-book-type">Perangkat Ajar${pending && plan.revisionOf ? " · Revisi" : ""}</p>
      <button class="master-primary-button" data-open-plan="${escapeHtml(id)}">${pending ? "Tinjau" : "Lihat"}</button>
    </div></article>`;
}

function detailBlocks(plan) {
  return publishedSections(plan).map(block => {
    if (block.heading) return `<h3 class="${block.term ? (String(block.term).includes("2") ? "term-two" : "term-one") : ""}">${escapeHtml(block.heading)}</h3>`;
    if (block.paragraph) return `<p>${escapeHtml(block.paragraph)}</p>`;
    const [titles, ...rows] = block.rows;
    if (titles.length === 2) return `<div class="plan-objectives">${titles.map((title, i) =>
      `<section><b>${title}</b><p>${escapeHtml(rows[0][i])}</p></section>`).join("")}</div>`;
    return rows.map(([label, type, guide]) => `<section class="plan-guide"><b>${escapeHtml(label)}</b>
      ${type ? `<span class="assessment-stage-type assessment-stage-type--${type.toLowerCase() === "sumatif" ? "sumatif" : "formatif"}">${escapeHtml(type)}</span>` : ""}
      <p>${escapeHtml(guide)}</p></section>`).join("");
  }).join("");
}

function revisionFields(plan) {
  return `<h3>Edit TP/CP · Revisi Pustaka</h3><label>Capaian Pembelajaran<textarea name="cp">${escapeHtml(plan.cp)}</textarea></label>
    ${plan.items.map((item, i) => `<section class="tp-item-card"><h3>${escapeHtml(item.semester)}</h3>
      ${chapterEditor(item, i, true)}</section>`).join("")}
    <label>Referensi dan panduan per pertemuan<textarea rows="12" name="notes">${escapeHtml(plan.notes)}</textarea></label>`;
}

export function renderPustaka(profile) {
  const canManage = canManageBooks(profile);
  const categoryOptions = CATEGORIES.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("");
  const gradeOptions = GRADES.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("");
  const typeOptions = BOOK_TYPES.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("");

  return `
    <section class="master-page digital-library-page" aria-labelledby="digitalLibraryTitle">
      <div class="master-page-header">
        <div><p class="page-eyebrow">AKADEMIK &amp; KEGIATAN</p><h1 id="digitalLibraryTitle" class="page-title">Pustaka Digital</h1><p class="page-description">Temukan buku digital dan perangkat ajar yang telah disetujui.</p></div>
        ${canManage ? '<div class="master-action-group"><button class="master-primary-button" type="button" data-digital-book-action="add">＋ Tambah Buku</button><button class="master-secondary-button" type="button" data-digital-book-action="open-import">Impor Massal</button></div>' : ""}
      </div>
      <nav class="assessment-tabs library-tabs" aria-label="Koleksi pustaka">
        <button type="button" class="assessment-tab is-active" data-library-tab="books" aria-pressed="true">Koleksi</button>
        ${canManage ? '<button type="button" class="assessment-tab" data-library-tab="pending" aria-pressed="false">Pengajuan</button>' : ""}
      </nav>
      <p id="planFeedback" class="master-status" role="status" hidden></p>
      <div id="libraryBooks">
      <div class="master-toolbar digital-library-toolbar">
        <label class="master-search"><span class="sr-only">Cari koleksi</span><input id="digitalBookSearch" type="search" placeholder="Cari judul, mapel, atau kategori..." autocomplete="off"></label>
        <label class="master-filter digital-library-category-filter"><span>Kategori</span><select id="digitalBookCategoryFilter"><option value="">Semua kategori</option>${categoryOptions}</select></label>
        <label class="master-filter"><span>Kelas</span><select id="digitalBookGradeFilter"><option value="">Semua kelas</option>${gradeOptions}</select></label>
        <label class="master-filter"><span>Jenis</span><select id="digitalBookTypeFilter"><option value="">Semua jenis</option>${typeOptions}<option>Perangkat Ajar</option></select></label>
        <details id="libraryLayout"><summary aria-label="Tata letak koleksi">☰</summary><div>
          <button data-view="square">▦ Square Layout</button><button data-view="list">☷ List Layout</button></div></details>
        <span id="digitalBookCount" class="master-count">Memuat buku...</span>
      </div>
      <div id="digitalBookGrid" class="digital-book-grid"><div class="master-empty">Memuat pustaka digital...</div></div>
      <p id="digitalBookStatus" class="master-status" role="status" aria-live="polite"></p>
      </div>
      <p id="planStatus" role="status"></p>
      <dialog id="planDetail"></dialog>
    </section>
    ${canManage ? `<dialog id="digitalBookDialog" class="master-dialog master-dialog-wide">
      <form id="digitalBookForm" class="master-dialog-form">
        <div class="master-dialog-header"><div><p class="page-eyebrow">PUSTAKA DIGITAL</p><h2 id="digitalBookDialogTitle">Tambah Buku</h2></div><button class="master-icon-button" type="button" data-digital-book-action="close" aria-label="Tutup">×</button></div>
        <div class="master-dialog-body digital-book-form-grid">
          <input id="digitalBookId" type="hidden">
          <label class="master-field digital-book-form-wide"><span>Judul Buku</span><input id="digitalBookTitle" type="text" maxlength="180" required></label>
          <label class="master-field"><span>Kategori</span><select id="digitalBookCategory" required>${categoryOptions}</select></label>
          <label class="master-field"><span>Kelas</span><select id="digitalBookGrade" required>${gradeOptions}</select></label>
          <label class="master-field"><span>Mapel (opsional)</span><input id="digitalBookSubject" type="text" maxlength="100"></label>
          <label class="master-field"><span>Jenis Buku</span><select id="digitalBookType" required>${typeOptions}</select></label>
          <label class="master-field digital-book-form-wide"><span>Link Google Drive</span><input id="digitalBookDriveUrl" type="url" required placeholder="https://drive.google.com/file/d/FILE_ID/view"><small>Pastikan akses file Google Drive sudah dibagikan sesuai kebutuhan.</small></label>
          <label class="master-field digital-book-form-wide"><span>URL Cover (opsional)</span><input id="digitalBookCoverUrl" type="url" placeholder="https://..."></label>
          <p id="digitalBookFormStatus" class="digital-book-form-status" role="status" aria-live="polite"></p>
        </div>
        <div class="master-dialog-footer"><button class="master-secondary-button" type="button" data-digital-book-action="close">Batal</button><button id="digitalBookSubmit" class="master-primary-button" type="submit">Simpan Buku</button></div>
      </form>
    </dialog>
    <dialog id="digitalBookImportDialog" class="master-dialog master-dialog-wide">
      <div class="master-dialog-form">
        <div class="master-dialog-header"><div><p class="page-eyebrow">PUSTAKA DIGITAL</p><h2>Impor Buku Massal</h2></div><button class="master-icon-button" type="button" data-digital-book-action="close-import" aria-label="Tutup">×</button></div>
        <div class="master-dialog-body digital-book-import-body">
          <p class="master-form-note">Tempel array JSON atau pilih file .json. Setiap item memerlukan <code>title</code>, <code>category</code>, <code>grade</code>, dan <code>bookType</code>. Isi <code>driveUrl</code> (format drive.google.com/file/d/...) atau <code>driveFileId</code>; <code>subject</code> dan <code>coverUrl</code> opsional. Buku dengan ID Drive yang sudah ada akan dilewati.</p>
          <label class="master-field"><span>Data buku (array JSON)</span><textarea id="digitalBookImportJson" rows="12" spellcheck="false" placeholder='[{"title":"Buku Siswa","category":"PAI & B. Arab (Kemenag)","grade":"1","subject":"PAI","bookType":"Buku Siswa","driveUrl":"https://drive.google.com/file/d/FILE_ID/view"}]'></textarea></label>
          <label class="master-field"><span>Atau unggah file JSON</span><input id="digitalBookImportFile" type="file" accept=".json"></label>
          <p id="digitalBookImportSummary" class="digital-book-import-summary" role="status" aria-live="polite"></p>
        </div>
        <div class="master-dialog-footer"><button class="master-secondary-button" type="button" data-digital-book-action="close-import">Tutup</button><button id="digitalBookImportButton" class="master-primary-button" type="button">Pratinjau &amp; Impor</button></div>
      </div>
    </dialog>` : ""}`;
}

export async function publicationTeacherName(plan) {
  const ownerUid = typeof plan.createdByUid === "string" ? plan.createdByUid.trim() : "";
  const teacherId = typeof plan.teacherId === "string" ? plan.teacherId.trim() : "";
  const originalName = typeof plan.submittedByName === "string" ? plan.submittedByName.trim() : "";
  if (originalName && originalName !== teacherId && originalName !== ownerUid) return originalName;

  if (teacherId && !teacherId.includes("/")) {
    try {
      const teacher = (await getDoc(doc(db, "teachers", teacherId))).data();
      if ((!teacher?.uid || teacher.uid === ownerUid) && typeof teacher?.name === "string" && teacher.name.trim()) {
        return teacher.name.trim();
      }
    } catch { /* Try the owner's UID if a legacy teacher ID cannot be read. */ }
  }
  if (ownerUid) {
    try {
      const { docs } = await getDocs(query(collection(db, "teachers"), where("uid", "==", ownerUid)));
      const names = new Set(docs.map(item => item.data().name?.trim()).filter(Boolean));
      if (names.size === 1) return [...names][0];
    } catch { /* Leave the name blank if ownership cannot be resolved. */ }
  }
  return "";
}

export function initPustaka(profile) {
  const canManage = canManageBooks(profile);
  const grid = document.querySelector("#digitalBookGrid");
  const searchInput = document.querySelector("#digitalBookSearch");
  const categoryFilter = document.querySelector("#digitalBookCategoryFilter");
  const gradeFilter = document.querySelector("#digitalBookGradeFilter");
  const typeFilter = document.querySelector("#digitalBookTypeFilter");
  const countLabel = document.querySelector("#digitalBookCount");
  const statusLabel = document.querySelector("#digitalBookStatus");
  const dialog = canManage ? document.querySelector("#digitalBookDialog") : null;
  const form = canManage ? document.querySelector("#digitalBookForm") : null;
  const formStatus = canManage ? document.querySelector("#digitalBookFormStatus") : null;
  const importDialog = canManage ? document.querySelector("#digitalBookImportDialog") : null;
  const importJsonInput = canManage ? document.querySelector("#digitalBookImportJson") : null;
  const importFileInput = canManage ? document.querySelector("#digitalBookImportFile") : null;
  const importSummary = canManage ? document.querySelector("#digitalBookImportSummary") : null;
  const importButton = canManage ? document.querySelector("#digitalBookImportButton") : null;
  let books = [];

  const page = grid.closest(".digital-library-page");
  const detail = page.querySelector("#planDetail");
  const feedback = page.querySelector("#planFeedback");
  const layout = page.querySelector("#libraryLayout");
  const layoutKey = "wongmit.library." + auth.currentUser.uid;
  let school = {};
  const schoolReady = getDoc(doc(db, "settings", "school"))
    .then(snapshot => snapshot.data() || {})
    .catch(() => ({}))
    .then(async settings => ({ ...settings, resolvedLogo: await loadLogoData(settings.schoolLogoDataUrl) }));
  const subjects = new Map();
  let plans = [];
  let pending = false;
  let request = 0;
  let view = matchMedia("(max-width: 640px)").matches ? "list" : "square";
  try { view = localStorage.getItem(layoutKey) || view; } catch {}
  function setLayout(value) {
    grid.dataset.layout = value === "list" ? "list" : "square";
    for (const button of layout.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", button.dataset.view === grid.dataset.layout);
    }
    layout.open = false;
  }
  setLayout(view);
  layout.onclick = event => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    setLayout(button.dataset.view);
    try { localStorage.setItem(layoutKey, grid.dataset.layout); } catch {}
  };
  layout.onfocusout = event => { if (!layout.contains(event.relatedTarget)) layout.open = false; };
  layout.onkeydown = event => { if (event.key === "Escape") layout.open = false; };

  function planEntry(id, plan) {
    return { id, plan, title: String(plan.subjectName || "Perangkat Ajar"),
      subject: [plan.className, plan.semesterScope, plan.academicYear, plan.submittedByName, ...planArtTypes(plan)].join(" "),
      category: "CP / TP / Panduan", grade: String(gradeFromClassName(plan.className) || "Semua Kelas"), bookType: "Perangkat Ajar" };
  }

  async function loadPlans() {
    const token = ++request;
    const status = pending ? "pending" : "approved";
    plans = [];
    renderBooks();
    const message = page.querySelector("#planStatus");
    message.textContent = "Memuat perangkat ajar…";
    try {
      const result = await getDocs(query(collection(db, "teachingPlans"), where("libraryStatus", "==", status)));
      if (token !== request) return;
      plans = result.docs.filter(item => item.id.startsWith("tp_library_") && item.data().libraryStatus === status)
        .map(item => planEntry(item.id, item.data()));
      message.textContent = "";
      renderBooks();
      return true;
    } catch { if (token === request) message.textContent = "Perangkat ajar gagal dimuat. Coba buka kembali tab ini."; }
    return false;
  }

  const tabs = page.querySelectorAll("[data-library-tab]");
  function selectLibraryTab(name) {
    pending = canManage && name === "pending";
    for (const item of tabs) {
      const active = item.dataset.libraryTab === (pending ? "pending" : "books");
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    }
    for (const item of page.querySelectorAll(".master-page-header .master-action-group, .digital-library-toolbar label")) item.hidden = pending;
    return loadPlans();
  }
  for (const tab of tabs) tab.onclick = () => {
    feedback.hidden = true;
    return selectLibraryTab(tab.dataset.libraryTab);
  };

  function openPlan({ id, plan }, editing = false) {
    const uid = auth.currentUser.uid;
    const canEdit = (canManage || uid === plan.createdByUid) && Array.isArray(plan.items);
    const reviewing = plan.libraryStatus === "pending";
    const artTypes = planArtTypes(plan);
    const action = (name, title) => `<button type="button" class="master-secondary-button" data-plan-action="${name}">${title}</button>`;
    const download = (format) => {
      const label = format.toUpperCase();
      return `<button type="button" class="master-secondary-button" data-plan-action="${format}" aria-label="Download ${label}" title="Download ${label}">
        <span class="plan-download-desktop">Download ${label}</span>
        <span class="plan-download-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" focusable="false"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>${label}</span>
      </button>`;
    };
    detail.innerHTML = `<form><header><div><small>${escapeHtml(plan.academicYear)} · ${escapeHtml(plan.semesterScope)}</small>
      <h2>${escapeHtml(plan.subjectName)} · Kelas ${escapeHtml(plan.className)}</h2>
      ${artTypes.length ? `<p>${escapeHtml(artTypes.join(" · "))}</p>` : ""}
      <p>Pengaju · ${escapeHtml(plan.submittedByName || plan.teacherId || plan.createdByUid)}</p>
      ${plan.editedByUid ? `<p>Editor · ${escapeHtml(plan.editedByUid)}</p>` : ""}</div>${action("close","Tutup")}</header>
      <div class="plan-body">${editing ? revisionFields(plan) : detailBlocks(plan)}</div>
      ${reviewing && canManage ? `<div class="plan-review-confirm" data-plan-review-confirm hidden>
        <p data-plan-review-question></p>${action("cancel-review","Batal")}${action("confirm-review","Konfirmasi")}</div>` : ""}
      <footer${!editing && !reviewing ? ' class="plan-publication-actions"' : ""}><span role="status" aria-live="polite"></span>${editing ? action("submit","Ajukan revisi") : reviewing && canManage ?
        action("approved","Setujui") + action("rejected","Tolak") :
        download("docx") + download("pdf") +
        (canEdit ? action("edit","Edit") : "") + (canManage ? action("delete","Hapus") : "")}</footer></form>`;
    if (!detail.open) detail.showModal();
    const form = detail.querySelector("form");
    const reviewConfirm = form.querySelector("[data-plan-review-confirm]");
    const notice = form.querySelector('[role="status"]');
    let decision = "";
    form.onsubmit = event => event.preventDefault();
    form.onclick = async event => {
      const clicked = event.target.closest("[data-plan-action]")?.dataset.planAction;
      if (!clicked || form.inert) return;
      if (clicked === "close") return detail.close();
      if (clicked === "edit" && canEdit) return openPlan({ id, plan }, true);
      if (reviewConfirm && ["approved", "rejected"].includes(clicked)) {
        decision = clicked;
        notice.textContent = "";
        reviewConfirm.querySelector("[data-plan-review-question]").textContent = decision === "approved" ?
          "Setujui dan tampilkan perangkat ajar ini di Koleksi?" : "Tolak pengajuan perangkat ajar ini?";
        const confirmButton = reviewConfirm.querySelector('[data-plan-action="confirm-review"]');
        confirmButton.textContent = decision === "approved" ? "Setujui dan Terbitkan" : "Tolak Pengajuan";
        reviewConfirm.hidden = false;
        confirmButton.focus();
        return;
      }
      if (clicked === "cancel-review" && reviewConfirm) {
        reviewConfirm.hidden = true;
        form.querySelector(`[data-plan-action="${decision}"]`)?.focus();
        decision = "";
        return;
      }
      const op = clicked === "confirm-review" ? decision : clicked;
      if (!["approved", "rejected", "submit", "delete", "docx", "pdf"].includes(op)) return;
      if (["approved", "rejected"].includes(op) && (clicked !== "confirm-review" || !reviewConfirm)) return;
      if (op === "delete" && !confirm("Hapus salinan publikasi ini dari Pustaka Digital?")) return;
      notice.textContent = op === "approved" ? "Menyetujui pengajuan…" : op === "rejected" ? "Menolak pengajuan…" : "";
      form.inert = true;
      try {
        if (["docx","pdf"].includes(op)) {
          const [settings, teacherName] = await Promise.all([schoolReady, publicationTeacherName(plan)]);
          const identity = { className: plan.className, subjectName: plan.subjectName, academicYear: plan.academicYear, artTypes,
            teacherName, headmasterName: settings.headmasterName?.trim() || settings.principalName?.trim(),
            headmasterNip: settings.principalNip, headmasterSignatureDataUrl: settings.headmasterSignatureDataUrl,
            phase: plan.phase || phaseFromGrade(gradeFromClassName(plan.className)), semesterScope: plan.semesterScope,
            coverSchoolName: settings.name || "", coverLogoUrl: settings.resolvedLogo || "",
            schoolName: settings.name || "Madrasah", schoolAddress: settings.address, logoUrl: settings.resolvedLogo };
          const { blob, filename } = await createTeachingDocument(op, identity, publishedSections(plan));
          const link = document.createElement("a");
          link.href = URL.createObjectURL(blob);
          link.download = filename;
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
          return;
        }
        const ref = doc(db, "teachingPlans", id);
        await runTransaction(db, async tx => {
          const current = (await tx.get(ref)).data();
          if (!current || planSnapshotKey(current) !== planSnapshotKey(plan)) throw Error("Pengajuan sudah berubah. Tutup detail dan buka ulang dari Pustaka Digital.");
          if (op === "delete" && canManage && !reviewing) return tx.delete(ref);
          if (op === "submit" && canEdit && !reviewing) {
            const slot = doc(db, "teachingPlans", id + "_rev");
            const prior = (await tx.get(slot)).data();
            if (prior && prior.libraryStatus !== "rejected") throw Error("Revisi sudah menunggu persetujuan.");
            const { reviewedAt, reviewedByName, reviewedByUid, ...copy } = plan;
            const items = plan.items.map(item => ({ ...item }));
            for (const field of form.querySelectorAll("[data-plan-field]")) {
              if (!field.value.trim() && field.dataset.planField === "chapterTitle") throw Error("Lengkapi judul bab.");
              items[field.dataset.index][field.dataset.planField] = field.value;
            }
            let notes = form.elements.notes.value;
            plan.items.forEach((item, i) => {
              notes = notes.replace(item.semester + " · " + item.chapterTitle + "\n", () => item.semester + " · " + items[i].chapterTitle + "\n");
            });
            tx.set(slot, { ...copy, items, notes, cp: form.elements.cp.value, revisionOf: id, previousVersion: reviewedAt ?? plan.createdAt ?? null,
              editedByUid: uid, libraryStatus: "pending", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
            writeAccountActivity(tx, uid, "plan-submitted");
          } else if (canManage && reviewing && ["approved","rejected"].includes(op)) {
            if (op === "approved" && plan.revisionOf) {
              if (!/^tp_library_[^/]+$/.test(plan.revisionOf) || id !== plan.revisionOf + "_rev")
                throw Error("Hubungan revisi tidak valid.");
              const base = doc(db, "teachingPlans", plan.revisionOf);
              const old = (await tx.get(base)).data();
              if (old?.libraryStatus !== "approved" || old.createdByUid !== plan.createdByUid ||
                  planSnapshotKey(old.reviewedAt ?? old.createdAt ?? null) !== planSnapshotKey(plan.previousVersion))
                throw Error("Revisi kedaluwarsa. Versi asal sudah diganti atau dihapus.");
              tx.delete(base);
            }
            tx.update(ref, { libraryStatus: op, reviewedByUid: uid, reviewedByName: profile.displayName || profile.name || "Peninjau",
              reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
            queueNotification(tx, uid, "review", id, {
              recipient: current.createdByUid, decision: op, revision: Boolean(current.revisionOf),
              className: current.className ?? "", subjectName: current.subjectName ?? ""
            });
          }
        });
        detail.close();
        if (op === "approved") {
          const entry = planEntry(id, plan);
          if (!matchesCollectionFilters(entry)) {
            searchInput.value = categoryFilter.value = gradeFilter.value = typeFilter.value = "";
          }
          feedback.hidden = false;
          feedback.textContent = "Perangkat ajar disetujui dan diterbitkan di Koleksi.";
          await selectLibraryTab("books");
        } else {
          await loadPlans();
          if (op === "rejected") {
            feedback.hidden = false;
            feedback.textContent = "Pengajuan ditolak.";
          } else setStatus(op === "submit" ? "Revisi diajukan. Versi terbit tetap tersedia." : "Pustaka diperbarui.");
        }
      } catch (error) {
        const reason = error.code === "permission-denied" ? "Akun ini tidak memiliki izin untuk tindakan tersebut." :
          error.code === "unavailable" ? "Firestore belum dapat dihubungi. Coba lagi." : error.message || "Coba lagi.";
        const failure = op === "approved" ? "Persetujuan gagal." : op === "rejected" ? "Penolakan gagal." : "Tindakan gagal.";
        notice.textContent = `${failure} ${reason}`;
      }
      finally { form.inert = false; }
    };
  }

  grid.addEventListener("click", event => {
    const selectedId = event.target.closest("[data-open-plan]")?.dataset.openPlan;
    const selected = plans.find(item => item.id === selectedId);
    if (selected) openPlan(selected);
  });
  schoolReady.then(settings => {
    school = settings;
    renderBooks();
  }).catch(() => setStatus("Identitas sekolah gagal dimuat.", true));

  getDocs(collection(db, "subjects")).then(snapshot => {
    for (const item of snapshot.docs) {
      const { name, group } = item.data();
      if (!group) continue;
      subjects.set(item.id, group);
      if (name) subjects.set(name.trim().toLowerCase(), group);
    }
    renderBooks();
  }).catch(() => { /* Covers retain their subject-name or default color. */ });

  function setStatus(message, isError = false) {
    statusLabel.textContent = message;
    statusLabel.classList.toggle("is-error", isError);
  }

  function matchesCollectionFilters(book, keyword = searchInput.value.trim().toLocaleLowerCase("id")) {
    return [book.title, book.subject, book.category, book.bookType, book.grade].join(" ").toLocaleLowerCase("id").includes(keyword)
      && (!categoryFilter.value || book.category === categoryFilter.value)
      && (!gradeFilter.value || book.grade === gradeFilter.value)
      && (!typeFilter.value || book.bookType === typeFilter.value);
  }

  function renderBooks() {
    const keyword = searchInput.value.trim().toLocaleLowerCase("id");
    const filtered = (pending ? [...plans] : [...books, ...plans].filter(book => matchesCollectionFilters(book, keyword)))
      .sort((a, b) => a.title.localeCompare(b.title, "id", { sensitivity: "base" }));

    countLabel.textContent = `${filtered.length} ${pending ? "pengajuan" : "koleksi"}`;
    if (!filtered.length) {
      grid.innerHTML = `<div class="master-empty digital-book-empty">${pending ? "Belum ada pengajuan." : "Tidak ada koleksi yang sesuai."}</div>`;
      return;
    }

    grid.innerHTML = filtered.map((book) => book.plan ? planCard(book, school, pending, subjects) : `<article class="digital-book-card">
      <div class="digital-book-cover">${book.coverUrl
        ? `<img src="${escapeHtml(book.coverUrl)}" alt="Cover ${escapeHtml(book.title)}" loading="lazy" decoding="async"><span class="digital-book-cover-fallback" hidden>${bookIcon()}</span>`
        : bookIcon()}</div>
      <div class="digital-book-content">
        <span class="digital-book-category">${escapeHtml(book.category || "Lainnya")}</span>
        <h2>${escapeHtml(book.title)}</h2>
        <p class="digital-book-meta">${escapeHtml(book.grade === "Semua Kelas" ? "Semua Kelas" : book.grade ? `Kelas ${book.grade}` : "Semua Kelas")}${book.subject ? ` · ${escapeHtml(book.subject)}` : ""}</p>
        <p class="digital-book-type">${escapeHtml(book.bookType || "Lainnya")}</p>
        <div class="digital-book-actions">
          ${book.driveUrl ? `<a class="master-primary-button" href="${escapeHtml(book.driveUrl)}" target="_blank" rel="noopener noreferrer">Buka Buku</a>` : '<span class="digital-book-invalid-link">Link Drive tidak valid</span>'}
          ${canManage ? `<button class="master-secondary-button" type="button" data-digital-book-action="edit" data-book-id="${escapeHtml(book.id)}">Edit</button><button class="master-secondary-button digital-book-delete" type="button" data-digital-book-action="delete" data-book-id="${escapeHtml(book.id)}">Hapus</button>` : ""}
        </div>
      </div>
    </article>`).join("");
  }

  async function loadBooks() {
    setStatus("Memuat koleksi buku...");
    try {
      const snapshot = await getDocs(collection(db, "digitalBooks"));
      books = snapshot.docs.map((item) => {
        const data = item.data();
        let drive = { driveUrl: "", driveFileId: "" };
        let coverUrl = "";
        try {
          drive = extractDriveFileId(String(data.driveUrl ?? ""));
        } catch {
          const fileId = typeof data.driveFileId === "string" ? data.driveFileId.trim() : "";
          if (/^[A-Za-z0-9_-]+$/.test(fileId)) {
            drive = {
              driveUrl: `https://drive.google.com/file/d/${fileId}/view`,
              driveFileId: fileId
            };
          }
        }
        try {
          coverUrl = validateCoverUrl(String(data.coverUrl ?? "")) || driveThumbnailUrl(drive.driveFileId);
        } catch {
          coverUrl = driveThumbnailUrl(drive.driveFileId);
        }
        return {
          id: item.id,
          title: typeof data.title === "string" ? data.title : "",
          category: typeof data.category === "string" ? data.category : "Lainnya",
          grade: typeof data.grade === "string" ? data.grade : "Semua Kelas",
          subject: typeof data.subject === "string" ? data.subject : "",
          bookType: typeof data.bookType === "string" ? data.bookType : "Lainnya",
          ...drive,
          coverUrl
        };
      });
      renderBooks();
      setStatus("");
      return true;
    } catch (error) {
      renderBooks();
      setStatus("Buku digital gagal dimuat. Periksa koneksi dan akses Firestore.", true);
      console.error(error);
      return false;
    }
  }

  function openEditor(book = null) {
    if (!canManage || !dialog || !form) return;
    form.reset();
    document.querySelector("#digitalBookId").value = book?.id || "";
    document.querySelector("#digitalBookTitle").value = book?.title || "";
    document.querySelector("#digitalBookCategory").value = CATEGORIES.includes(book?.category) ? book.category : CATEGORIES[0];
    document.querySelector("#digitalBookGrade").value = GRADES.includes(book?.grade) ? book.grade : "Semua Kelas";
    document.querySelector("#digitalBookSubject").value = book?.subject || "";
    document.querySelector("#digitalBookType").value = BOOK_TYPES.includes(book?.bookType) ? book.bookType : "Buku Siswa";
    document.querySelector("#digitalBookDriveUrl").value = book?.driveUrl || "";
    document.querySelector("#digitalBookCoverUrl").value = book?.coverUrl || "";
    formStatus.textContent = "";
    document.querySelector("#digitalBookDialogTitle").textContent = book ? "Edit Buku" : "Tambah Buku";
    document.querySelector("#digitalBookSubmit").textContent = book ? "Perbarui Buku" : "Simpan Buku";
    dialog.showModal();
  }

  async function saveBook(event) {
    event.preventDefault();
    const title = document.querySelector("#digitalBookTitle").value.trim();
    const category = document.querySelector("#digitalBookCategory").value;
    const grade = document.querySelector("#digitalBookGrade").value;
    const subject = document.querySelector("#digitalBookSubject").value.trim();
    const bookType = document.querySelector("#digitalBookType").value;
    const existingId = document.querySelector("#digitalBookId").value;
    let drive;
    let coverUrl;
    try {
      if (!title) throw new Error("Judul buku wajib diisi.");
      drive = extractDriveFileId(document.querySelector("#digitalBookDriveUrl").value.trim());
      coverUrl = validateCoverUrl(document.querySelector("#digitalBookCoverUrl").value.trim());
      if (!CATEGORIES.includes(category) || !GRADES.includes(grade) || !BOOK_TYPES.includes(bookType)) {
        throw new Error("Pilih kategori, kelas, dan jenis buku yang valid.");
      }
    } catch (error) {
      formStatus.textContent = error.message;
      return;
    }

    const submitButton = document.querySelector("#digitalBookSubmit");
    submitButton.disabled = true;
    submitButton.textContent = "Menyimpan...";
    formStatus.textContent = "";
    const payload = {
      title,
      category,
      grade,
      subject,
      bookType,
      ...drive,
      coverUrl,
      updatedAt: serverTimestamp()
    };
    try {
      if (existingId) {
        await updateDoc(doc(db, "digitalBooks", existingId), payload);
        books = books.map((book) => book.id === existingId ? { ...book, ...payload } : book);
      } else {
        const bookRef = await addDoc(collection(db, "digitalBooks"), {
          ...payload,
          createdByUid: profile.uid || profile.id || "",
          createdByName: profile.displayName || profile.name || "Pengguna",
          createdAt: serverTimestamp()
        });
        books.push({ id: bookRef.id, ...payload });
      }
      dialog.close();
      renderBooks();
      setStatus(existingId ? "Buku berhasil diperbarui." : "Buku berhasil ditambahkan.");
    } catch (error) {
      formStatus.textContent = error.message || "Buku gagal disimpan. Periksa akses Firestore.";
      console.error(error);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = existingId ? "Perbarui Buku" : "Simpan Buku";
    }
  }

  async function removeBook(bookId) {
    const book = books.find((item) => item.id === bookId);
    if (!book || !window.confirm(`Hapus buku “${book.title}” dari pustaka digital?`)) return;
    try {
      await deleteDoc(doc(db, "digitalBooks", book.id));
      books = books.filter((item) => item.id !== book.id);
      renderBooks();
      setStatus("Buku berhasil dihapus.");
    } catch (error) {
      setStatus(error.message || "Buku gagal dihapus. Periksa akses Firestore.", true);
      console.error(error);
    }
  }

  async function importBooks() {
    const rawJson = importJsonInput.value.trim();
    if (!rawJson) {
      importSummary.textContent = "Tempel data JSON atau unggah file .json terlebih dahulu.";
      return;
    }

    let rows;
    try {
      rows = JSON.parse(rawJson);
    } catch (error) {
      importSummary.textContent = `JSON tidak valid: ${error.message}`;
      return;
    }
    if (!Array.isArray(rows)) {
      importSummary.textContent = "Format JSON harus berupa array buku.";
      return;
    }

    importButton.disabled = true;
    importButton.textContent = "Memeriksa...";
    importSummary.textContent = "Memeriksa data dan duplikat...";
    let added = 0;
    let failed = 0;
    let writeError = null;
    let duplicateCount = 0;
    let invalidCount = 0;
    const invalidExamples = [];
    try {
      const currentBooks = await getDocs(collection(db, "digitalBooks"));
      const knownFileIds = new Set();
      currentBooks.docs.forEach((snapshot) => {
        const data = snapshot.data();
        if (typeof data.driveFileId === "string" && data.driveFileId.trim()) {
          knownFileIds.add(data.driveFileId.trim());
        }
        try {
          knownFileIds.add(extractDriveFileId(String(data.driveUrl ?? "")).driveFileId);
        } catch {
          // Legacy or invalid URLs do not provide a Drive ID for duplicate matching.
        }
      });

      const validBooks = [];
      rows.forEach((row, index) => {
        try {
          const book = validateImportedBook(row);
          if (knownFileIds.has(book.driveFileId)) {
            duplicateCount += 1;
            return;
          }
          knownFileIds.add(book.driveFileId);
          validBooks.push(book);
        } catch (error) {
          invalidCount += 1;
          if (invalidExamples.length < 4) invalidExamples.push(`Item ${index + 1}: ${error.message}`);
        }
      });

      const batchSize = 450;
      for (let offset = 0; offset < validBooks.length; offset += batchSize) {
        const chunk = validBooks.slice(offset, offset + batchSize);
        const batch = writeBatch(db);
        chunk.forEach((book) => {
          batch.set(doc(collection(db, "digitalBooks")), {
            ...book,
            createdByUid: profile.uid || profile.id || "",
            createdByName: profile.displayName || profile.name || "Pengguna",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        });
        try {
          await batch.commit();
          added += chunk.length;
        } catch (error) {
          failed = validBooks.length - offset;
          writeError = error;
          console.error(error);
          break;
        }
      }

      const refreshFailed = !(await loadBooks());
      const skipped = duplicateCount + invalidCount;
      const details = [
        `${added} buku berhasil ditambahkan, ${skipped} dilewati (sudah ada / tidak valid).`,
        failed ? `${failed} buku gagal disimpan karena masalah Firestore.` : "",
        invalidExamples.length ? invalidExamples.join(" · ") : ""
      ].filter(Boolean);
      importSummary.textContent = details.join(" ");
      if (writeError) setStatus("Impor berhenti karena sebagian data gagal disimpan.", true);
      else if (!refreshFailed) setStatus(`Impor selesai: ${added} buku ditambahkan, ${skipped} dilewati.`);
    } catch (error) {
      importSummary.textContent = error.message || "Impor gagal membaca koleksi buku.";
      setStatus("Impor buku gagal. Periksa koneksi dan akses Firestore.", true);
      console.error(error);
    } finally {
      importButton.disabled = false;
      importButton.textContent = "Pratinjau & Impor";
    }
  }

  searchInput.addEventListener("input", renderBooks);
  categoryFilter.addEventListener("change", renderBooks);
  gradeFilter.addEventListener("change", renderBooks);
  typeFilter.addEventListener("change", renderBooks);
  grid.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.matches(".digital-book-cover img, .plan-cover img")) return;
    const fallback = image.nextElementSibling;
    image.hidden = true;
    if (fallback instanceof HTMLElement) fallback.hidden = false;
  }, true);
  if (canManage) {
    form.addEventListener("submit", saveBook);
    importButton.addEventListener("click", importBooks);
    importFileInput.addEventListener("change", async () => {
      const file = importFileInput.files?.[0];
      if (!file) return;
      if (!file.name.toLowerCase().endsWith(".json")) {
        importSummary.textContent = "Pilih file dengan ekstensi .json.";
        importFileInput.value = "";
        return;
      }
      try {
        importJsonInput.value = await file.text();
        importSummary.textContent = `${file.name} siap diproses.`;
      } catch (error) {
        importSummary.textContent = error.message || "File JSON gagal dibaca.";
        console.error(error);
      }
    });
    document.querySelectorAll("[data-digital-book-action]").forEach((button) => {
      button.addEventListener("click", () => {
        const action = button.dataset.digitalBookAction;
        if (action === "add") openEditor();
        if (action === "close") dialog.close();
        if (action === "open-import") {
          importSummary.textContent = "";
          importDialog.showModal();
        }
        if (action === "close-import") importDialog.close();
        if (action === "edit") openEditor(books.find((book) => book.id === button.dataset.bookId));
        if (action === "delete") removeBook(button.dataset.bookId);
      });
    });
    grid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-digital-book-action]");
      if (!button) return;
      const book = books.find((item) => item.id === button.dataset.bookId);
      if (button.dataset.digitalBookAction === "edit") openEditor(book);
      if (button.dataset.digitalBookAction === "delete") removeBook(button.dataset.bookId);
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    importDialog.addEventListener("click", (event) => {
      if (event.target === importDialog) importDialog.close();
    });
  }
  loadBooks();
  loadPlans();
}
