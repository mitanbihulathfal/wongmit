import {
  collection, doc, getDocsFromServer, limit, onSnapshot, orderBy, query, startAfter, Timestamp,
  updateDoc, where, writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase-init.js";
import { jakartaDate, JAKARTA } from "./jakarta-time.js";

const FILTERS = [["all", "Semua"], ["unread", "Belum Dibaca"], ["activity", "Aktivitas"]];
const ACTIVITIES = {
  login: "Masuk ke WONG MIT", "attendance-saved": "Menyimpan absensi",
  "homework-created": "Membuat PR", "scores-saved": "Menyimpan nilai",
  "plan-saved": "Menyimpan perangkat ajar", "plan-submitted": "Mengajukan perangkat ajar ke Pustaka Digital"
};
const BELL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
const PAGE_SIZE = 20;
const DAY = 86400000;
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: JAKARTA });
const timeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: JAKARTA });
let badgeSubscription;
let unreadSnapshot;
let unreadError = false;
let refreshUnreadPanel;
let closePanel;
let sessionUid = "";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function feedQuery(uid, filter, size, cursor) {
  const constraints = [where("createdAt", ">=", Timestamp.fromMillis(Date.now() - 30 * DAY))];
  if (filter === "unread") constraints.push(where("unread", "==", true));
  if (filter === "activity") constraints.push(where("category", "==", "activity"));
  constraints.push(orderBy("createdAt", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  if (size) constraints.push(limit(size));
  return query(collection(db, "users", uid, "accountFeed"), ...constraints);
}

function attendanceMessage(tier) {
  if (tier === 1) return ["Pengingat absensi", "Selamat pagi. Mohon luangkan waktu untuk mencatat kehadiran kelas berikut."];
  if (tier === 2) return ["Absensi belum lengkap", "Mohon lengkapi absensi untuk kelas dan mapel berikut."];
  return ["Absensi perlu segera dilengkapi", "Mohon segera selesaikan absensi berikut agar rekap kehadiran tetap akurat."];
}

function contextHref(page, params) {
  return '#' + page + '?' + new URLSearchParams(params).toString();
}

function groupMarkup(entry, id) {
  return '<ul class="notice-classes">' + (entry.classes || []).map(group => {
    const links = group.subjects.map(subject => {
      const params = { kelas: group.classId, mapel: subject.id };
      return `<a data-notice-read="${escapeHtml(id)}" href="${escapeHtml(contextHref("penilaian", params))}" aria-label="Buka Perangkat Ajar Kelas ${escapeHtml(group.className)} ${escapeHtml(subject.name)}">${escapeHtml(subject.name)}</a>`;
    }).join("");
    return `<li><strong>Kelas ${escapeHtml(group.className)}</strong><div class="notice-links">${links}</div></li>`;
  }).join("") + '</ul>';
}

function attendanceGroupsMarkup(entry, id) {
  return '<ul class="notice-classes notice-classes--attendance">' + (entry.classes || []).map(group => {
    const href = contextHref("absensi", { kelas: group.classId, tanggal: entry.date });
    const subjects = group.subjects.map(subject => subject.name).join(", ");
    return `<li><div><strong>Kelas ${escapeHtml(group.className)}</strong><p>${escapeHtml(subjects)}</p></div>
      <a data-notice-read="${escapeHtml(id)}" href="${escapeHtml(href)}" aria-label="Buka Absensi Kelas ${escapeHtml(group.className)}">Buka Absensi</a></li>`;
  }).join("") + '</ul>';
}

function noticeContent(entry, id) {
  if (entry.category === "activity") return { icon: "✓", title: ACTIVITIES[entry.kind] || "Aktivitas akun" };
  if (entry.kind === "teaching") {
    const today = jakartaDate();
    const relative = entry.date === today ? "Hari Ini · " : entry.date === jakartaDate(new Date(Date.now() + DAY)) ? "Besok · " : "";
    return { icon: "▤", title: relative + "Jadwal mengajar", detail: "Anda dijadwalkan mengajar pada " + dateFormat.format(new Date(entry.date + "T12:00:00+07:00")) + ". Jangan lupa melakukan absensi dan mempersiapkan pembelajaran Anda.", links: groupMarkup(entry, id) };
  }
  if (entry.kind === "attendance") {
    const [title, message] = attendanceMessage(entry.tier);
    const date = dateFormat.format(new Date(entry.date + "T12:00:00+07:00"));
    return { icon: entry.tier === 3 ? "!" : "◷", title, tone: entry.tier === 3 ? "urgent" : "reminder", detail: date + " · " + message, links: attendanceGroupsMarkup(entry, id) };
  }
  if (entry.kind === "review") {
    const revision = entry.revision ? "Revisi perangkat ajar" : "Pengajuan perangkat ajar";
    const decision = entry.decision === "approved" ? "disetujui" : "ditolak";
    const scope = [entry.className && "Kelas " + entry.className, entry.subjectName].filter(Boolean).join(" · ");
    return { icon: entry.decision === "approved" ? "✓" : "▤", title: revision + " " + decision, detail: scope,
      links: `<a data-notice-read="${escapeHtml(id)}" href="#pustaka">Buka Pustaka Digital</a>` };
  }
  return { icon: "◷", title: entry.resolved ? "PR selesai" : "Pengingat PR", tone: "reminder",
    detail: "Jadwal pengumpulan " + dateFormat.format(new Date(entry.date + "T12:00:00+07:00")) + ".",
    links: `<a data-notice-read="${escapeHtml(id)}" href="${escapeHtml(contextHref("penilaian", {
      tab: "scores", kelas: entry.classId, mapel: entry.subjectId, bab: entry.chapterId
    }))}">Buka nilai dan PR</a>` };
}

function rowMarkup(snapshot) {
  const entry = snapshot.data();
  const { icon, title, detail, links, tone } = noticeContent(entry, snapshot.id);
  const date = entry.createdAt?.toDate();
  const mark = entry.unread
    ? `<button class="notice-title" type="button" data-notice-read="${escapeHtml(snapshot.id)}" title="Tandai dibaca">${escapeHtml(title)}<span class="notice-dot"><span class="sr-only">Belum dibaca</span></span></button>`
    : `<strong>${escapeHtml(title)}</strong>`;
  return `<article class="notice-row notice-row--${tone || (entry.category === "activity" ? "activity" : "normal")}">
    <span class="notice-icon" aria-hidden="true">${icon}</span><div class="notice-entry">${mark}
    ${detail ? '<p>' + escapeHtml(detail) + '</p>' : ''}
    ${date ? `<time datetime="${date.toISOString()}">${escapeHtml(timeFormat.format(date))} WIB</time>` : ''}
    ${links ? '<div class="notice-entry-links">' + links + '</div>' : ''}</div></article>`;
}

function filterMarkup() {
  return `<div class="notice-filters" role="group" aria-label="Filter pemberitahuan">${FILTERS.map(([key, label]) =>
    `<button type="button" data-notice-filter="${key}" aria-pressed="${key === "all"}">${label}</button>`).join("")}</div>`;
}

function listMarkup() {
  return `<div class="notice-toolbar">${filterMarkup()}<button type="button" data-notice-read-all>Tandai Semua Dibaca</button></div>
    <p class="notice-status" data-notice-status role="status"></p><div class="notice-list" data-notice-list></div>`;
}

function setFilter(root, filter) {
  root.querySelectorAll("[data-notice-filter]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.noticeFilter === filter));
  });
}

function drawRows(root, docs) {
  root.querySelector("[data-notice-status]").textContent = docs.length ? "" : "Belum ada entri.";
  root.querySelector("[data-notice-list]").innerHTML = docs.map(rowMarkup).join("");
}

async function markAll(uid) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const snapshot = await getDocsFromServer(feedQuery(uid, "unread"));
    try {
      for (let start = 0; start < snapshot.size; start += 400) {
        const batch = writeBatch(db);
        snapshot.docs.slice(start, start + 400).forEach(row => batch.update(row.ref, { unread: false }));
        await batch.commit();
      }
      return;
    } catch (error) {
      if (error.code !== "not-found" || attempt) throw error;
    }
  }
}

function wireReading(root, uid, refreshed) {
  root.addEventListener("click", async event => {
    const all = event.target.closest("[data-notice-read-all]");
    const item = event.target.closest("[data-notice-read]");
    if (!all && !item) return;
    if (item && !item.closest(".notice-row")?.querySelector(".notice-dot")) return;
    if (all) all.disabled = true;
    try {
      if (all) await markAll(uid());
      else await updateDoc(doc(db, "users", uid(), "accountFeed", item.dataset.noticeRead), { unread: false });
      refreshed?.();
    } catch (error) {
      if (error.code === "not-found") refreshed?.();
      else root.querySelector("[data-notice-status]").textContent = "Status dibaca belum tersimpan. Silakan coba lagi.";
    } finally {
      if (all) all.disabled = false;
    }
  });
}

export function mountNotificationPanel({ closeProfile, mobile, navigate }) {
  const panel = document.querySelector("#notificationPanel");
  const desktop = document.querySelector("#notificationDesktop");
  const mobileButton = document.querySelector("#notificationMobile");
  const profile = document.querySelector("#userProfileToggle");
  desktop.innerHTML = BELL + '<span class="notice-badge" data-notice-badge hidden></span>';
  mobileButton.innerHTML = BELL + 'Pemberitahuan';
  panel.innerHTML = '<div class="notice-heading"><h2 id="notificationPanelTitle">Pemberitahuan &amp; Aktivitas</h2><button type="button" class="icon-button" data-notice-close aria-label="Tutup pemberitahuan">×</button></div>' +
    listMarkup() + '<footer><button type="button" data-notice-all>Lihat Semua</button></footer>';
  let filter = "all";
  let unsubscribe;
  let lastDocs = [];
  let renderedDay = "";
  const toggle = visible => {
    panel.hidden = !visible;
    [desktop, mobileButton].forEach(button => button.setAttribute("aria-expanded", String(visible)));
  };
  closePanel = (focus = false) => {
    if (panel.hidden) return;
    toggle(false);
    unsubscribe?.();
    unsubscribe = null;
    lastDocs = [];
    panel.querySelector("[data-notice-list]").replaceChildren();
    if (focus) (mobile.matches ? desktop : profile).focus();
  };
  const display = docs => {
    lastDocs = docs;
    renderedDay = jakartaDate();
    drawRows(panel, docs);
  };
  refreshUnreadPanel = () => {
    if (panel.hidden || filter !== "unread") return;
    if (unreadSnapshot) display(unreadSnapshot.docs.slice(0, 10));
    else if (unreadError) {
      lastDocs = [];
      renderedDay = jakartaDate();
      panel.querySelector("[data-notice-list]").replaceChildren();
      panel.querySelector("[data-notice-status]").textContent = "Pemberitahuan gagal dimuat.";
    }
  };
  const subscribe = () => {
    unsubscribe?.();
    unsubscribe = null;
    lastDocs = [];
    panel.querySelector("[data-notice-list]").replaceChildren();
    panel.querySelector("[data-notice-status]").textContent = "Memuat pemberitahuan…";
    if (filter === "unread") {
      refreshUnreadPanel();
      return;
    }
    unsubscribe = onSnapshot(feedQuery(sessionUid, filter, 10), snapshot => {
      display(snapshot.docs);
    }, () => {
      panel.querySelector("[data-notice-status]").textContent = "Pemberitahuan gagal dimuat.";
    });
  };
  const open = () => {
    if (!sessionUid) return;
    if (!panel.hidden) return closePanel(true);
    closeProfile();
    toggle(true);
    subscribe();
    panel.querySelector("[data-notice-close]").focus();
  };
  desktop.addEventListener("click", open);
  mobileButton.addEventListener("click", open);
  panel.addEventListener("click", event => {
    if (event.target.closest("[data-notice-close]")) closePanel(true);
    if (event.target.closest("[data-notice-all]")) {
      closePanel();
      navigate("pemberitahuan");
      document.querySelector("#accountFeedTitle")?.focus();
    }
    const button = event.target.closest("[data-notice-filter]");
    if (button && button.dataset.noticeFilter !== filter) {
      filter = button.dataset.noticeFilter;
      setFilter(panel, filter);
      subscribe();
    }
  });
  wireReading(panel, () => sessionUid);
  document.addEventListener("click", event => {
    const path = event.composedPath();
    if (![panel, desktop, mobileButton].some(element => path.includes(element))) closePanel();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closePanel(true);
  });
  setInterval(() => {
    if (!panel.hidden && renderedDay && renderedDay !== jakartaDate()) {
      renderedDay = jakartaDate();
      if (lastDocs.length) drawRows(panel, lastDocs);
    }
  }, 30000);
}

export function watchNotificationBadge(uid = "") {
  if (uid && uid === sessionUid && badgeSubscription) return;
  badgeSubscription?.();
  badgeSubscription = null;
  unreadSnapshot = null;
  unreadError = false;
  closePanel?.();
  sessionUid = uid;
  const badges = document.querySelectorAll("[data-notice-badge]");
  const show = count => {
    badges.forEach(badge => {
      badge.hidden = !count;
      badge.textContent = count > 99 ? "99+" : String(count);
    });
    document.querySelector("#notificationDesktop").setAttribute("aria-label", count ? `Pemberitahuan, ${count} belum dibaca` : "Pemberitahuan");
    document.querySelector("#notificationMobile").setAttribute("aria-label", count ? `Pemberitahuan, ${count} belum dibaca` : "Pemberitahuan");
    document.querySelector("#userProfileToggle").setAttribute("aria-label", count ? `Menu profil, ${count} pemberitahuan belum dibaca` : "Buka menu profil");
  };
  show(0);
  if (uid) badgeSubscription = onSnapshot(feedQuery(uid, "unread"), snapshot => {
    if (sessionUid !== uid) return;
    unreadSnapshot = snapshot;
    show(snapshot.size);
    refreshUnreadPanel?.();
  }, () => {
    if (sessionUid !== uid) return;
    unreadSnapshot = null;
    unreadError = true;
    show(0);
    refreshUnreadPanel?.();
  });
}

export function renderAccountFeed() {
  return `<section class="account-feed account-card" aria-labelledby="accountFeedTitle">
    <h1 class="page-title" id="accountFeedTitle" tabindex="-1">Pemberitahuan &amp; Aktivitas</h1>${listMarkup()}
    <nav class="notice-pages" aria-label="Halaman pemberitahuan"><button type="button" data-notice-prev disabled>Sebelumnya</button>
      <span data-notice-page aria-live="polite">Halaman 1</span><button type="button" data-notice-next disabled>Berikutnya</button>
      <button type="button" data-notice-refresh>Muat Ulang</button></nav>
  </section>`;
}

export function initAccountFeed(profile) {
  const root = document.querySelector(".account-feed");
  const prev = root.querySelector("[data-notice-prev]");
  const next = root.querySelector("[data-notice-next]");
  const status = root.querySelector("[data-notice-status]");
  const cursors = [null];
  let page = 0;
  let filter = "all";
  let request = 0;
  let docs = [];
  let day = jakartaDate();
  async function load() {
    const id = ++request;
    status.textContent = "Memuat riwayat…";
    prev.disabled = next.disabled = true;
    try {
      const snapshot = await getDocsFromServer(feedQuery(profile.uid, filter, PAGE_SIZE + 1, cursors[page]));
      if (id !== request || !root.isConnected) return;
      if (snapshot.empty && page) {
        page--;
        return load();
      }
      docs = snapshot.docs.slice(0, PAGE_SIZE);
      day = jakartaDate();
      drawRows(root, docs);
      cursors[page + 1] = docs.at(-1);
      next.disabled = snapshot.size <= PAGE_SIZE;
      prev.disabled = page === 0;
      root.querySelector("[data-notice-page]").textContent = `Halaman ${page + 1}`;
    } catch {
      if (id === request) {
        status.textContent = "Riwayat tidak dapat dimuat. Ubah filter atau buka kembali halaman ini untuk mencoba lagi.";
        prev.disabled = page === 0;
      }
    }
  }
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-notice-filter]");
    if (button || event.target.closest("[data-notice-refresh]")) {
      if (button) filter = button.dataset.noticeFilter;
      page = 0;
      cursors.length = 1;
      setFilter(root, filter);
      root.querySelector("[data-notice-list]").replaceChildren();
      load();
    }
    if (event.target === prev) { page--; load(); }
    if (event.target === next) { page++; load(); }
  });
  wireReading(root, () => profile.uid, load);
  const refreshDay = setInterval(() => {
    if (!root.isConnected) clearInterval(refreshDay);
    else if (day !== jakartaDate()) {
      day = jakartaDate();
      drawRows(root, docs);
    }
  }, 30000);
  load();
}
export function dismissNotificationPanel() {
  closePanel?.();
}
