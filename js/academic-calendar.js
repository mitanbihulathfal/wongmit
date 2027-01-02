import { JAKARTA } from "./jakarta-time.js";

export const CALENDAR_TYPES = [
  "Libur Nasional", "Libur Keagamaan", "Cuti Bersama", "Libur Semester",
  "Libur Khusus Madrasah", "Kegiatan Yayasan", "Kegiatan Akademik", "Lainnya"
];

export const CALENDAR_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>';

export const HOLIDAY_TEMPLATES = {
  2027: {
    decision: "SKB 3 Menteri Nomor 1205 Tahun 2026, Nomor 3 Tahun 2026, dan Nomor 2 Tahun 2026",
    source: "https://jdih.menpan.go.id/dokumen-hukum/keputusan-bersama-menteri-agama-menteri-ketenagakerjaan-dan-menteri-pendayagunaan-aparatur-negara-2131",
    entries: [
      ["01-01", "Tahun Baru 2027 Masehi"],
      ["01-05", "Isra Mikraj Nabi Muhammad S.A.W. 1448 Hijriah"],
      ["02-06", "Tahun Baru Imlek 2578 Kongzili"],
      ["03-08", "Hari Suci Nyepi (Tahun Baru Saka 1949)"],
      ["03-10", "Idul Fitri 1448 Hijriah", "03-11"],
      ["03-26", "Wafat Yesus Kristus"],
      ["03-28", "Kebangkitan Yesus Kristus (Paskah)"],
      ["05-01", "Hari Buruh Internasional"],
      ["05-06", "Kenaikan Yesus Kristus"],
      ["05-17", "Idul Adha 1448 Hijriah"],
      ["05-20", "Hari Raya Waisak 2571 BE"],
      ["06-01", "Hari Lahir Pancasila"],
      ["06-06", "1 Muharam Tahun Baru Islam 1449 Hijriah"],
      ["08-15", "Maulid Nabi Muhammad S.A.W."],
      ["08-17", "Proklamasi Kemerdekaan"],
      ["12-25", "Kelahiran Yesus Kristus"],
      ["12-26", "Isra Mikraj Nabi Muhammad S.A.W. 1449 Hijriah"]
    ].map(([start, name, end = start]) => templateEntry("Libur Nasional", name, start, end))
      .concat([
        ["02-05", "Tahun Baru Imlek 2578 Kongzili"],
        ["03-09", "Idul Fitri 1448 Hijriah"],
        ["03-12", "Idul Fitri 1448 Hijriah"],
        ["03-15", "Idul Fitri 1448 Hijriah"],
        ["03-25", "Wafat Yesus Kristus"],
        ["05-18", "Idul Adha 1448 Hijriah"],
        ["05-19", "Hari Raya Waisak 2571 BE"],
        ["12-24", "Kelahiran Yesus Kristus"]
      ].map(([date, name]) => templateEntry("Cuti Bersama", name, date, date)))
  }
};

function templateEntry(type, name, start, end) {
  return {
    name, type, startDate: "2027-" + start, endDate: "2027-" + end, description: "",
    active: false, suppressReminders: true, source: "skb-2027-2026", importKey: ""
  };
}

export function canManageCalendar(profile = {}) {
  const heads = ["kepsek", "Kepsek", "kepala sekolah", "Kepala Sekolah", "kepala_sekolah", "Kepala_Sekolah"];
  const roles = profile.accountRoles ?? profile.roles;
  return ["admin", "Admin"].includes(profile.role) || heads.includes(profile.role) ||
    (Array.isArray(roles) && roles.some(role => heads.includes(role)));
}

export function validCalendarDate(value) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function validateCalendarEntry(entry) {
  if (!entry.name.trim() || entry.name.length > 120) throw new Error("Nama kegiatan wajib diisi, maksimal 120 karakter.");
  if (!CALENDAR_TYPES.includes(entry.type)) throw new Error("Jenis kegiatan tidak dikenal.");
  if (!validCalendarDate(entry.startDate) || !validCalendarDate(entry.endDate)) throw new Error("Tanggal wajib valid dengan format YYYY-MM-DD.");
  if (entry.startDate > entry.endDate) throw new Error("Tanggal selesai harus sama dengan atau sesudah tanggal mulai.");
  if (entry.description.length > 400) throw new Error("Keterangan maksimal 400 karakter.");
}

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: JAKARTA });
export function calendarDateLabel({ startDate, endDate }) {
  const start = new Date(startDate + "T12:00:00+07:00");
  const end = new Date(endDate + "T12:00:00+07:00");
  return startDate === endDate ? dateFormat.format(start) : dateFormat.formatRange(start, end);
}

export function calendarOrder(a, b) {
  return a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate) || a.name.localeCompare(b.name, "id");
}

export function dashboardCalendar(entries, today) {
  const active = entries.filter(entry => entry.active && entry.endDate >= today).sort(calendarOrder);
  const ongoing = active.filter(entry => entry.startDate <= today);
  return { ongoing: ongoing[0], ongoingCount: ongoing.length, next: active.find(entry => entry.startDate > today) };
}

const CSV_HEADERS = ["nama", "jenis", "tanggal_mulai", "tanggal_selesai", "keterangan", "aktif", "nonaktifkan_pengingat"];
export const CALENDAR_CSV_TEMPLATE = CSV_HEADERS.join(",") + "\r\n";

function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === "," || char === "\r" || char === "\n") {
      row.push(cell.trim());
      cell = "";
      closed = false;
      if (char === ",") continue;
      if (char === "\r" && text[i + 1] === "\n") i++;
      rows.push(row);
      row = [];
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (closed || char === '"') throw new Error("Kutipan CSV tidak valid pada baris data " + (rows.length + 1) + ".");
    else cell += char;
  }
  if (quoted) throw new Error("Kutipan CSV belum ditutup.");
  if (row.length || cell || closed) rows.push([...row, cell.trim()]);
  return rows;
}

export function calendarFingerprint(entry) {
  const name = entry.name.normalize("NFKC").toLocaleLowerCase("id").trim().replace(/\s+/g, " ");
  return [entry.startDate, entry.endDate, name].join("|");
}

export function parseCalendarCsv(text) {
  const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
  if (header?.join(",") !== CSV_HEADERS.join(",")) throw new Error("Header CSV tidak sesuai. Gunakan template CSV Kalender.");
  const entries = [];
  const errors = [];
  rows.forEach((row, index) => {
    if (row.length === 1 && row[0] === "") return;
    try {
      if (row.length !== 7 || !row.slice(5).every(value => /^(true|false)$/i.test(value))) {
        throw new Error("Gunakan tujuh kolom dan isi aktif serta nonaktifkan_pengingat dengan true atau false.");
      }
      const [name, inputType, startDate, endDate, description, active, suppressReminders] = row;
      const type = CALENDAR_TYPES.find(value => value.toLowerCase() === inputType.toLowerCase());
      const entry = { name, type, startDate, endDate: endDate || startDate, description,
        active: active.toLowerCase() === "true", suppressReminders: suppressReminders.toLowerCase() === "true", source: "csv" };
      validateCalendarEntry(entry);
      entry.importKey = calendarFingerprint(entry);
      if (entry.importKey.length > 250) throw new Error("Nama terlalu panjang setelah normalisasi.");
      entries.push(entry);
    } catch (error) {
      errors.push("Baris data " + (index + 2) + " · " + error.message);
    }
  });
  if (entries.length > 250) throw new Error("Maksimal 250 entri per impor CSV.");
  if (!entries.length && !errors.length) throw new Error("CSV belum berisi kegiatan.");
  return { entries, errors };
}

export function newCalendarEntries(existing, incoming) {
  const keys = new Set(existing.flatMap(entry => [calendarFingerprint(entry), entry.importKey].filter(Boolean)));
  return incoming.filter(entry => {
    const fingerprint = calendarFingerprint(entry);
    if (keys.has(fingerprint) || (entry.importKey && keys.has(entry.importKey))) return false;
    keys.add(fingerprint);
    if (entry.importKey) keys.add(entry.importKey);
    return true;
  });
}
