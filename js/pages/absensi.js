import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "../firebase-init.js";

import { jakartaDate, JAKARTA } from "../jakarta-time.js";
import { queueNotification, writeAccountActivity } from "../account-activity.js";

const STATUS_OPTIONS = [
  { code: "H", label: "Hadir", value: "Hadir" },
  { code: "S", label: "Sakit", value: "Sakit" },
  { code: "I", label: "Izin", value: "Izin" },
  { code: "A", label: "Alpa", value: "Alpa" }
];
const DAYS = ["Ahad", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const HEAD_ROLES = ["kepsek", "kepalasekolah"];

function isHeadmaster(profile) {
  return [profile.role, ...(profile.accountRoles || profile.roles || [])].some(role =>
    HEAD_ROLES.includes(String(role || "").toLowerCase().replace(/[ _-]+/g, "")));
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}


function dayForDate(dateString) {
  if (!dateString) return "";
  const date = new Date(`${dateString}T12:00:00+07:00`);
  return DAYS[date.getUTCDay()] || "";
}

function attendanceId(date, classId, subjectId) {
  return `${date}__${classId}__${subjectId}`;
}

function activeAssignments(snapshot) {
  return snapshot.docs.map(row => {
    const { teacherId, classId, subjectId, days, status } = row.data();
    return { teacherId, classId, subjectId, days: Array.isArray(days) ? days : [], status: status || "Aktif" };
  }).filter(item => item.status === "Aktif" && item.teacherId && item.classId && item.subjectId && item.subjectId !== "harian");
}

function normalizeStudent(docSnapshot) {
  const data = docSnapshot.data();
  return {
    id: docSnapshot.id,
    nisn: typeof data.nisn === "string" ? data.nisn : "",
    name: typeof data.name === "string" ? data.name : "",
    classId: typeof data.classId === "string" ? data.classId : "",
    academicYear: typeof data.academicYear === "string" ? data.academicYear : "",
    status: typeof data.status === "string" ? data.status : "Aktif"
  };
}

export function renderAbsensi(profile) {
  const isAdmin = profile.role === "admin";
  const canUseSubstituteMode = !isHeadmaster(profile) && ["guru", "guru mapel", "wali kelas", "guru ekskul", "guruekskul"].includes(profile.role?.toLowerCase());
  return `
    <section class="attendance-page" aria-labelledby="absensiTitle">
      <div class="attendance-header">
        <div><p class="page-eyebrow">KEGIATAN KELAS</p><h1 id="absensiTitle" class="page-title">Absensi Harian</h1><p class="page-description">Catat kehadiran siswa berdasarkan kelas dan tanggal; mapel ditentukan otomatis dari jadwal.</p></div>
        <span id="attendanceAccessLabel" class="master-count"></span>
      </div>

      <div class="attendance-controls">
        <label class="master-field"><span>Kelas</span><select id="attendanceClass" disabled><option value="">Pilih Kelas</option></select></label>
        ${canUseSubstituteMode ? '<label class="attendance-substitute-toggle"><input id="attendanceSubstituteMode" type="checkbox"><span>Mode Guru Pengganti</span></label>' : ""}
        <label class="master-field"><span>Tanggal</span><input id="attendanceDate" type="date"></label>
        <label class="master-field"><span>Hari</span><input id="attendanceDay" type="text" readonly></label>
        <label class="master-field" id="attendanceTeacherField" hidden><span>Guru Pengampu</span><select id="attendanceTeacher"></select></label>
        <label class="master-field" id="attendanceHistoryField" hidden><span>Absensi Tersimpan</span><select id="attendanceHistory"></select></label>
        <div class="master-field"><span>Mapel Otomatis</span><strong id="attendanceSubjectLabel" class="attendance-subject-label">Ditentukan dari jadwal</strong></div>
        <label class="master-search"><span class="sr-only">Cari siswa</span><input id="attendanceSearch" type="search" placeholder="Cari nama atau NISN..." autocomplete="off"></label>
      </div>

      <div class="attendance-meta">
        <span id="attendanceMetaText">Pilih kelas dan tanggal.</span>
        <button id="attendanceRevisionButton" class="master-secondary-button" type="button" hidden>Revisi Absensi</button>
      </div>

      <div id="attendanceList" class="attendance-list"><div class="attendance-empty">Pilih kelas dan tanggal untuk memuat siswa.</div></div>
      <p id="attendanceStatus" class="master-status" role="status" aria-live="polite"></p>

      <div class="attendance-actions">
        <button id="attendancePresentAllButton" class="master-secondary-button" type="button" disabled>Hadir Semua</button>
        <button id="attendanceSaveButton" class="master-primary-button" type="button" disabled>Simpan Absensi</button>
        ${isAdmin ? '<button id="attendanceDeleteButton" class="master-secondary-button attendance-delete-button" type="button" hidden>Hapus Absensi</button>' : ""}
      </div>
    </section>`;
}

export function initAbsensi(profile) {
  const isAdmin = profile.role === "admin";
  const isHead = isHeadmaster(profile);
  const classInput = document.querySelector("#attendanceClass");
  const teacherInput = document.querySelector("#attendanceTeacher");
  const historyInput = document.querySelector("#attendanceHistory");
  const substituteModeInput = document.querySelector("#attendanceSubstituteMode");
  const dateInput = document.querySelector("#attendanceDate");
  const dayInput = document.querySelector("#attendanceDay");
  const subjectLabelElement = document.querySelector("#attendanceSubjectLabel");
  const searchInput = document.querySelector("#attendanceSearch");
  const listElement = document.querySelector("#attendanceList");
  const statusLabel = document.querySelector("#attendanceStatus");
  const metaText = document.querySelector("#attendanceMetaText");
  const revisionButton = document.querySelector("#attendanceRevisionButton");
  const deleteButton = document.querySelector("#attendanceDeleteButton");
  const presentAllButton = document.querySelector("#attendancePresentAllButton");
  const saveButton = document.querySelector("#attendanceSaveButton");
  const accessLabel = document.querySelector("#attendanceAccessLabel");
  let allActiveClasses = [];
  let assignments = [];
  let subjects = [];
  let teachers = [];
  let currentUserName = profile.displayName || "";
  let students = [];
  let records = new Map();
  let existingSession = null;
  let academicYear = "";
  let currentSubjectId = "";
  let currentSubjectIds = [];
  let currentTeacherId = "";
  let selectionReady = false;
  let activeSelection = 0;
  let writing = false;
  let daySessions = [];
  let masterReady = false;
  let dayReady = false;
  const context = new URLSearchParams(location.hash.split("?")[1]);
  let editMode = false;

  function isIdentifier(value, session = null) {
    const normalized = String(value ?? "").trim();
    if (!normalized) return false;
    const knownIds = [
      profile.uid,
      profile.teacherId,
      session?.submittedByUid,
      session?.teacherId,
      ...teachers.flatMap((teacher) => [teacher.id, teacher.uid])
    ].filter(Boolean).map(String);
    return knownIds.includes(normalized) || /^[A-Za-z0-9_-]{18,}$/.test(normalized);
  }

  function currentSubmitterName() {
    const profileName = String(currentUserName || profile.displayName || "").trim();
    if (profileName && !isIdentifier(profileName)) return profileName;
    const teacher = teachers.find((item) => item.id === profile.teacherId || item.uid === profile.uid);
    return teacher?.name || "Guru";
  }

  function sessionSubmitterName(session) {
    const savedName = String(session.submittedByName || "").trim();
    if (savedName && !isIdentifier(savedName, session)) return savedName;
    const submittedByUid = session.submittedByUid || (isIdentifier(savedName, session) ? savedName : "");
    if (submittedByUid === profile.uid) return currentSubmitterName();
    const teacher = teachers.find(item => submittedByUid
      ? item.uid === submittedByUid || item.id === submittedByUid
      : item.id === session.teacherId || item.uid === session.teacherId);
    if (teacher?.name) return teacher.name;
    if (!submittedByUid && session.teacherId === profile.teacherId) return currentSubmitterName();
    return "Nama guru tidak tersedia";
  }

  function isSubstituteMode() {
    return !isAdmin && !isHead && Boolean(substituteModeInput?.checked);
  }

  function canAssist() {
    return isAdmin || isHead || isSubstituteMode();
  }

  function scheduledAssignments(date, classId = "", source = assignments) {
    return source.filter(item => item.days.includes(dayForDate(date)) &&
      (!classId || item.classId === classId) && (canAssist() || item.teacherId === profile.teacherId));
  }

  function teacherName(id) {
    return teachers.find(teacher => teacher.id === id)?.name || id || "Guru tidak tercatat";
  }

  function subjectName(id) {
    return subjects.find(subject => subject.id === id)?.name || id;
  }

  function sessionSubjects(session) {
    if (session.subjectIds?.length) return session.subjectIds;
    if (session.subjectId === "harian") return [];
    return session.subjectId?.startsWith("multi-") ? [] : [session.subjectId];
  }

  function noScheduleMessage() {
    if (scheduledAssignments(dateInput.value).length || canAssist()) return "Tidak ada jadwal mengajar pada tanggal ini.";
    return dateInput.value === jakartaDate()
      ? "Anda tidak dijadwalkan mengajar hari ini."
      : "Anda tidak dijadwalkan mengajar pada hari yang dipilih.";
  }

  function renderClassOptions(selectedId = classInput.value) {
    const ids = new Set(scheduledAssignments(dateInput.value).map(item => item.classId));
    const classes = allActiveClasses.filter(item => ids.has(item.id));
    classInput.innerHTML = '<option value="">Pilih Kelas</option>' + classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("");
    classInput.value = classes.some((item) => item.id === selectedId) ? selectedId : "";
    classInput.disabled = !classes.length;
    accessLabel.textContent = canAssist() ? "Akses: jadwal kelas" : "Akses: kelas sesuai jadwal Anda";
  }

  function setStatus(message, isError = false) {
    statusLabel.textContent = message;
    statusLabel.classList.toggle("is-error", isError);
  }

  function setControlsDisabled(disabled) {
    disabled = disabled || !selectionReady || writing;
    listElement.querySelectorAll("button[data-attendance-status]").forEach((button) => { button.disabled = disabled; });
    listElement.querySelectorAll("textarea[data-attendance-note]").forEach((input) => { input.disabled = disabled; });
    presentAllButton.disabled = disabled || !students.length;
    saveButton.disabled = disabled || !students.length;
  }

  function selectedStatus(studentId) {
    return records.get(studentId)?.status || "";
  }

  function selectedNote(studentId) {
    return records.get(studentId)?.note || "";
  }

  function renderStudents() {
    const keyword = searchInput.value.trim().toLowerCase();
    const filtered = students.filter((student) => [student.name, student.nisn].join(" ").toLowerCase().includes(keyword));
    if (!filtered.length) {
      listElement.innerHTML = '<div class="attendance-empty">Tidak ada siswa aktif pada kelas ini.</div>';
      setControlsDisabled(true);
      return;
    }

    listElement.innerHTML = filtered.map((student, index) => {
      const currentStatus = selectedStatus(student.id);
      const note = selectedNote(student.id);
      return `<article class="attendance-card" data-student-id="${escapeHtml(student.id)}">
        <div class="attendance-card-heading"><span>${index + 1}</span><div><strong>${escapeHtml(student.name)}</strong><small>NISN ${escapeHtml(student.nisn || "-")}</small></div></div>
        <div class="attendance-status-grid" role="group" aria-label="Status ${escapeHtml(student.name)}">
          ${STATUS_OPTIONS.map((option) => `<button type="button" data-attendance-status="${option.value}" data-student-id="${escapeHtml(student.id)}" class="attendance-status attendance-status--${option.code.toLowerCase()} ${currentStatus === option.value ? "is-selected" : ""}" aria-pressed="${currentStatus === option.value}"><strong>${option.code}</strong><span>${option.label}</span></button>`).join("")}
        </div>
        <label class="attendance-note"><span>Catatan</span><textarea rows="2" data-attendance-note="${escapeHtml(student.id)}" placeholder="Catatan opsional">${escapeHtml(note)}</textarea></label>
      </article>`;
    }).join("");
    setControlsDisabled(existingSession && !editMode);
  }

  function scheduledSession(date, classId, teacherId, source = assignments) {
    const subjectIds = [...new Set(scheduledAssignments(date, classId, source)
      .filter(item => item.teacherId === teacherId).map(item => item.subjectId))].sort();
    return { subjectIds, subjectId: subjectIds.length > 1 ? `multi-${subjectIds.join("-")}` : subjectIds[0] || "" };
  }

  function renderTeacherOptions(selectedId = "", linkedSubject = "") {
    const matching = classInput.value ? scheduledAssignments(dateInput.value, classInput.value) : [];
    const ids = [...new Set(matching.map(item => item.teacherId))];
    const linkedTeachers = [...new Set(matching.filter(item => item.subjectId === linkedSubject).map(item => item.teacherId))];
    teacherInput.innerHTML = '<option value="">Pilih Guru Pengampu</option>' +
      ids.map(id => `<option value="${escapeHtml(id)}">${escapeHtml(teacherName(id))}</option>`).join("");
    teacherInput.value = ids.includes(selectedId) ? selectedId : ids.length === 1 ? ids[0] :
      linkedTeachers.length === 1 ? linkedTeachers[0] : "";
    teacherInput.closest("label").hidden = ids.length < 2;
  }

  async function fetchDaySessions(date) {
    if (!date) return [];
    const snapshot = await getDocs(query(collection(db, "attendance"), where("date", "==", date)));
    return snapshot.docs.map(row => ({ ...row.data(), id: row.id })).filter(session =>
      session.id === attendanceId(date, session.classId, session.subjectId));
  }

  function canReviseSession(session) {
    const classInfo = allActiveClasses.find(item => item.id === session.classId);
    if (canAssist()) return true;
    return Boolean(profile.teacherId) && (session.teacherId === profile.teacherId ||
      (session.subjectId === "harian" && !session.teacherId && (
        classInfo?.homeroomTeacherId === profile.teacherId ||
        assignments.some(item => item.classId === session.classId && item.teacherId === profile.teacherId)
      )));
  }

  function renderHistoryOptions() {
    const previous = historyInput.value;
    const sessions = daySessions.filter(canReviseSession);
    historyInput.innerHTML = '<option value="">Pilih sesi tersimpan</option>' + sessions.map(session => {
      const className = allActiveClasses.find(item => item.id === session.classId)?.name || session.classId;
      const name = session.subjectId === "harian" ? "Harian / Reguler" :
        sessionSubjects(session).map(subjectName).join(" + ") || session.subjectId;
      return `<option value="${escapeHtml(session.id)}">${escapeHtml(className + " · " + name + " · " + teacherName(session.teacherId))}</option>`;
    }).join("");
    if (sessions.some(session => session.id === previous)) historyInput.value = previous;
    historyInput.closest("label").hidden = !sessions.length;
  }

  async function loadMasterData() {
    setStatus("Memuat data absensi...");
    try {
      const [classSnapshot, assignmentSnapshot, subjectSnapshot, academicSnapshot, teacherSnapshot, userSnapshot] = await Promise.all([
        getDocs(collection(db, "classes")),
        getDocs(collection(db, "teachingAssignments")),
        getDocs(collection(db, "subjects")),
        getDoc(doc(db, "settings", "academic")),
        getDocs(collection(db, "teachers")),
        profile.uid ? getDoc(doc(db, "users", profile.uid)) : Promise.resolve(null)
      ]);
      allActiveClasses = classSnapshot.docs.map((snapshot) => ({ id: snapshot.id, name: snapshot.data().name || snapshot.id, status: snapshot.data().status || "Aktif", homeroomTeacherId: snapshot.data().homeroomTeacherId || "" })).filter((item) => item.status === "Aktif");
      assignments = activeAssignments(assignmentSnapshot);
      subjects = subjectSnapshot.docs.map((snapshot) => ({ id: snapshot.id, name: snapshot.data().name || snapshot.id, status: snapshot.data().status || "Aktif" })).filter((item) => item.status === "Aktif");
      teachers = teacherSnapshot.docs.map((snapshot) => ({
        id: snapshot.id,
        uid: snapshot.data().uid || "",
        name: typeof snapshot.data().name === "string" ? snapshot.data().name.trim() : "",
        status: snapshot.data().status || "Aktif"
      })).filter((item) => item.name);
      const savedProfileName = userSnapshot?.exists() ? userSnapshot.data().displayName : "";
      if (typeof savedProfileName === "string" && savedProfileName.trim()) currentUserName = savedProfileName.trim();
      academicYear = academicSnapshot.exists() && typeof academicSnapshot.data().academicYear === "string"
        ? academicSnapshot.data().academicYear
        : "";
      masterReady = true;
      await refreshDate(context.get("kelas") || "", context.get("mapel") || "");
    } catch (error) {
      setStatus("Data absensi gagal dimuat. Periksa koneksi dan akses Firestore.", true);
      console.error(error);
    }
  }

  function resetSelection() {
    selectionReady = false;
    existingSession = null;
    students = [];
    records = new Map();
    editMode = false;
    revisionButton.hidden = true;
    if (deleteButton) deleteButton.hidden = true;
    saveButton.textContent = "Simpan Absensi";
    setControlsDisabled(true);
    listElement.textContent = "";
  }

  async function refreshDate(classId = classInput.value, linkedSubject = "", selectedTeacher = "", historyId = "") {
    const request = ++activeSelection;
    dayReady = false;
    resetSelection();
    historyInput.value = "";
    daySessions = [];
    renderHistoryOptions();
    renderClassOptions(classId);
    renderTeacherOptions(selectedTeacher, linkedSubject);
    teacherInput.disabled = true;
    classInput.disabled = true;
    setStatus("Memuat jadwal dan absensi tersimpan…");
    try {
      const sessions = await fetchDaySessions(dateInput.value);
      if (request !== activeSelection || !classInput.isConnected) return;
      daySessions = sessions;
      renderHistoryOptions();
      if (historyId) historyInput.value = historyId;
      renderClassOptions(classId);
      teacherInput.disabled = false;
      dayReady = true;
      await loadSelection();
    } catch (error) {
      if (request === activeSelection) setStatus("Absensi tersimpan gagal dimuat. Periksa akses Firestore.", true);
      console.error(error);
    }
  }

  function conflictsWithSelection(sessions, classId, teacherId, subjectId, subjectIds) {
    return sessions.find(session => session.classId === classId && (
      (session.subjectId === subjectId && session.teacherId !== teacherId) ||
      (session.subjectId !== subjectId && session.subjectId !== "harian" &&
        ((session.teacherId === teacherId && !sessionSubjects(session).length) ||
          sessionSubjects(session).some(id => subjectIds.includes(id))))
    ));
  }

  async function loadSelection() {
    if (!dayReady) return;
    const request = ++activeSelection;
    resetSelection();
    setStatus("");
    const date = dateInput.value;
    const history = daySessions.find(session => session.id === historyInput.value && canReviseSession(session));
    const classId = history?.classId || classInput.value;
    currentTeacherId = history ? history.teacherId || "" : teacherInput.value;
    const scheduled = scheduledSession(date, classId, currentTeacherId);
    currentSubjectId = history?.subjectId || scheduled.subjectId;
    currentSubjectIds = history ? sessionSubjects(history) : scheduled.subjectIds;
    if (!date || !classId || !currentSubjectId) {
      const message = classInput.disabled ? noScheduleMessage() :
        classId ? "Pilih guru pengampu untuk melihat mapel." : "Pilih kelas yang terjadwal.";
      subjectLabelElement.textContent = "—";
      metaText.textContent = message;
      return;
    }
    const subjectText = currentSubjectId === "harian" ? "Harian / Reguler" :
      currentSubjectIds.map(subjectName).join(" + ") || currentSubjectId;
    const className = allActiveClasses.find(item => item.id === classId)?.name || classId;
    subjectLabelElement.textContent = history ? className + " · " + subjectText : subjectText;
    const conflict = !history && conflictsWithSelection(daySessions, classId, currentTeacherId, currentSubjectId, currentSubjectIds);
    if (conflict) {
      metaText.textContent = "Sesi tersimpan bertabrakan dengan pilihan jadwal ini.";
      setStatus("Konflik identitas sesi " + conflict.id + ". Tinjau pilihan Absensi Tersimpan sesuai hak akses.", true);
      return;
    }
    const id = attendanceId(date, classId, currentSubjectId);
    const saved = history || daySessions.find(session => session.id === id);
    metaText.textContent = "Memuat siswa…";
    try {
      const [snapshot, recordSnapshot] = await Promise.all([
        getDocs(query(collection(db, "students"), where("classId", "==", classId))),
        saved ? getDocs(collection(db, "attendance", id, "records")) : null
      ]);
      if (request !== activeSelection || !classInput.isConnected) return;
      existingSession = saved || null;
      const savedYear = saved?.academicYear || academicYear;
      recordSnapshot?.forEach(row => {
        const data = row.data();
        records.set(row.id, { status: data.status || "", note: data.note || "" });
      });
      students = snapshot.docs.map(normalizeStudent)
        .filter(item => records.size ? records.has(item.id) :
          item.status === "Aktif" && (!savedYear || !item.academicYear || item.academicYear === savedYear))
        .sort((a, b) => a.name.localeCompare(b.name, "id"));
      // Keep historical records even if a student has moved or is absent from today's roster.
      if (saved) {
        const listed = new Set(students.map(item => item.id));
        for (const id of records.keys()) {
          if (!listed.has(id)) students.push({ id, name: "Siswa pada catatan tersimpan", nisn: "" });
        }
        revisionButton.hidden = false;
        if (deleteButton) deleteButton.hidden = false;
        saveButton.textContent = "Revisi Absensi";
        const submittedBy = sessionSubmitterName(saved);
        const substituteLabel = saved.isSubstitute ? " (Guru Pengganti)" : "";
        const savedAt = saved.updatedAt?.toDate?.().toLocaleString("id-ID", { timeZone: JAKARTA }) || "waktu tidak tersedia";
        metaText.textContent = `Sudah diabsen oleh: ${submittedBy}${substituteLabel} • ${savedAt}`;
      } else {
        metaText.textContent = "Absensi baru · " + teacherName(currentTeacherId);
      }
      selectionReady = true;
      renderStudents();
    } catch (error) {
      if (request === activeSelection) setStatus("Absensi gagal dimuat. Periksa akses Firestore.", true);
      console.error(error);
    }
  }
  function setRecordStatus(studentId, status) {
    if (!selectionReady || writing || (existingSession && !editMode)) return;
    records.set(studentId, { status, note: records.get(studentId)?.note || "" });
    renderStudents();
  }

  function updateRecordNote(studentId, note) {
    if (!selectionReady || writing || (existingSession && !editMode)) return;
    records.set(studentId, { status: records.get(studentId)?.status || "", note });
  }

  async function deleteAttendance() {
    const date = dateInput.value;
    const classId = existingSession?.classId || classInput.value;
    const subjectId = currentSubjectId;
    if (!isAdmin || !existingSession || !date || !classId || !subjectId) return;
    if (!window.confirm("Hapus sesi absensi ini beserta seluruh data siswa? Tindakan ini tidak dapat dibatalkan.")) return;

    deleteButton.disabled = true;
    deleteButton.textContent = "Menghapus...";
    try {
      const id = attendanceId(date, classId, subjectId);
      const recordSnapshot = await getDocs(collection(db, "attendance", id, "records"));
      const recordDocs = recordSnapshot.docs;
      for (let offset = 0; offset < recordDocs.length; offset += 450) {
        const batch = writeBatch(db);
        recordDocs.slice(offset, offset + 450).forEach((recordDoc) => batch.delete(recordDoc.ref));
        await batch.commit();
      }
      const mainBatch = writeBatch(db);
      mainBatch.delete(doc(db, "attendance", id));
      await mainBatch.commit();
      existingSession = null;
      editMode = false;
      records = new Map();
      deleteButton.hidden = true;
      await refreshDate(classId);
      setStatus("Sesi absensi berhasil dihapus.");
    } catch (error) {
      setStatus("Sesi absensi gagal dihapus. Periksa koneksi dan akses Firestore.", true);
      console.error(error);
    } finally {
      deleteButton.disabled = false;
      deleteButton.textContent = "Hapus Absensi";
    }
  }

  async function saveAttendance() {
    if (!selectionReady || writing || !students.length || (existingSession && !editMode)) return;
    const date = dateInput.value;
    const saved = existingSession;
    const classId = saved?.classId || classInput.value;
    const subjectId = currentSubjectId;
    const teacherId = currentTeacherId;
    const subjectIds = currentSubjectIds;
    const scheduled = scheduledSession(date, classId, teacherId);
    if (saved ? !canReviseSession(saved) : !classId || !teacherId || !scheduled.subjectId || scheduled.subjectId !== subjectId ||
        JSON.stringify(scheduled.subjectIds) !== JSON.stringify(subjectIds)) {
      setStatus("Tidak ada jadwal mengajar pada tanggal ini untuk pilihan absensi tersebut.", true);
      return;
    }
    const incomplete = students.find(student => !records.get(student.id)?.status);
    if (incomplete) {
      setStatus("Lengkapi status kehadiran semua siswa.", true);
      listElement.querySelector(`[data-student-id="${CSS.escape(incomplete.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    writing = true;
    setControlsDisabled(true);
    for (const input of [dateInput, classInput, teacherInput, historyInput, substituteModeInput]) {
      if (input) input.disabled = true;
    }
    if (deleteButton) deleteButton.disabled = true;
    saveButton.textContent = "Menyimpan...";
    let refresh = false;
    try {
      const id = attendanceId(date, classId, subjectId);
      const sessionRef = doc(db, "attendance", id);
      if (!saved) {
        const [fresh, sessions] = await Promise.all([
          getDocs(query(collection(db, "teachingAssignments"), where("classId", "==", classId))),
          fetchDaySessions(date)
        ]);
        const current = scheduledSession(date, classId, teacherId, activeAssignments(fresh));
        if (JSON.stringify(current.subjectIds) !== JSON.stringify(subjectIds)) {
          throw new Error("Jadwal mengajar berubah. Muat ulang halaman Absensi sebelum menyimpan.");
        }
        if (conflictsWithSelection(sessions, classId, teacherId, subjectId, subjectIds)) {
          throw new Error("Konflik identitas sesi tersimpan. Muat kembali tanggal untuk meninjau sesi sebelum menyimpan.");
        }
      }
      const sessionPayload = {
        date, classId, subjectId,
        updatedBy: profile.uid || "",
        submittedByUid: profile.uid || "",
        submittedByName: currentSubmitterName(),
        updatedAt: serverTimestamp()
      };
      if (!saved) Object.assign(sessionPayload, {
        subjectIds, teacherId, academicYear, createdBy: profile.uid || "",
        isSubstitute: isSubstituteMode(), createdAt: serverTimestamp()
      });
      const writes = students.map(student => {
        const record = records.get(student.id);
        return transaction => transaction.set(doc(db, "attendance", id, "records", student.id), {
          studentId: student.id, status: record.status, note: record.note || "", updatedAt: serverTimestamp()
        });
      });
      if (!saved) {
        const existingRecords = await getDocs(collection(db, "attendance", id, "records"));
        if (existingRecords.docs.length) throw new Error("Catatan siswa sudah ada pada ID sesi ini. Sesi perlu ditinjau.");
      }
      let expected = saved;
      for (let offset = 0; offset < writes.length; offset += 450) {
        const first = offset === 0;
        const last = offset + 450 >= writes.length;
        await runTransaction(db, async transaction => {
          const current = (await transaction.get(sessionRef)).data();
          const changed = Boolean(current) !== Boolean(expected) || (current && (
            current.teacherId !== expected.teacherId ||
            current.date !== expected.date || current.classId !== expected.classId || current.subjectId !== expected.subjectId ||
            JSON.stringify(current.subjectIds) !== JSON.stringify(expected.subjectIds) ||
            current.updatedAt?.valueOf() !== expected.updatedAt?.valueOf() ||
            current.createdAt?.valueOf() !== expected.createdAt?.valueOf()
          ));
          if (changed) throw new Error("Sesi absensi berubah atau sudah dibuat. Muat kembali tanggal sebelum menyimpan.");
          writes.slice(offset, offset + 450).forEach(write => write(transaction));
          if ((!saved && first) || last) {
            const { createdAt, ...update } = sessionPayload;
            transaction.set(sessionRef, !saved && first ? { ...update, createdAt } : update, { merge: true });
          }
          if (last) {
            queueNotification(transaction, profile.uid, "attendance", id);
            writeAccountActivity(transaction, profile.uid, "attendance-saved");
          }
        });
        if (!saved && first && !last) expected = (await getDoc(sessionRef)).data();
      }
      refresh = true;
    } catch (error) {
      setStatus(error.code ? "Absensi gagal disimpan. Periksa koneksi dan akses Firestore." : error.message, true);
      console.error(error);
    } finally {
      writing = false;
      for (const input of [dateInput, teacherInput, historyInput, substituteModeInput, deleteButton]) {
        if (input) input.disabled = false;
      }
      classInput.disabled = classInput.options.length <= 1;
      setControlsDisabled(Boolean(existingSession) && !editMode);
      saveButton.textContent = existingSession ? "Simpan Revisi" : "Simpan Absensi";
    }
    if (refresh) {
      await refreshDate(classInput.value, "", teacherId, saved?.id || "");
      if (existingSession) setStatus(saved ? "Absensi berhasil direvisi." : "Absensi berhasil disimpan.");
      else {
        selectionReady = false;
        setControlsDisabled(true);
        setStatus("Absensi tersimpan. Ubah pilihan tanggal untuk memuat ulang sesi.");
      }
    }
  }
  const linkedDate = context.get("tanggal") || "";
  const parsedDate = new Date(linkedDate + "T12:00:00+07:00");
  dateInput.value = Number.isFinite(+parsedDate) && jakartaDate(parsedDate) === linkedDate ? linkedDate : jakartaDate();
  dayInput.value = dayForDate(dateInput.value);
  dateInput.addEventListener("change", () => {
    dayInput.value = dayForDate(dateInput.value);
    if (masterReady) refreshDate();
  });
  classInput.addEventListener("change", () => {
    historyInput.value = "";
    renderTeacherOptions(teacherInput.value);
    loadSelection();
  });
  teacherInput.addEventListener("change", () => {
    historyInput.value = "";
    loadSelection();
  });
  historyInput.addEventListener("change", loadSelection);
  substituteModeInput?.addEventListener("change", () => {
    if (masterReady) refreshDate();
  });
  searchInput.addEventListener("input", renderStudents);
  listElement.addEventListener("click", (event) => {
    const button = event.target.closest("[data-attendance-status]");
    if (button) setRecordStatus(button.dataset.studentId, button.dataset.attendanceStatus);
  });
  listElement.addEventListener("input", (event) => {
    const input = event.target.closest("[data-attendance-note]");
    if (input) updateRecordNote(input.dataset.attendanceNote, input.value);
  });
  presentAllButton.addEventListener("click", () => {
    if (!selectionReady || writing || (existingSession && !editMode)) return;
    students.forEach((student) => records.set(student.id, { status: "Hadir", note: records.get(student.id)?.note || "" }));
    renderStudents();
  });
  revisionButton.addEventListener("click", () => {
    editMode = true;
    revisionButton.hidden = true;
    saveButton.textContent = "Simpan Revisi";
    setControlsDisabled(false);
  });
  deleteButton?.addEventListener("click", deleteAttendance);
  saveButton.addEventListener("click", () => {
    if (existingSession && !editMode) {
      editMode = true;
      revisionButton.hidden = true;
      saveButton.textContent = "Simpan Revisi";
      setControlsDisabled(false);
      return;
    }
    saveAttendance();
  });

  loadMasterData();
}
