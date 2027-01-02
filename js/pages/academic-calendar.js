import {
  collection, doc, getDocsFromServer, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "../firebase-init.js";
import { jakartaDate } from "../jakarta-time.js";
import {
  CALENDAR_TYPES, CALENDAR_ICON, HOLIDAY_TEMPLATES, CALENDAR_CSV_TEMPLATE, canManageCalendar,
  calendarDateLabel, calendarOrder, validateCalendarEntry, parseCalendarCsv, newCalendarEntries, calendarFingerprint
} from "../academic-calendar.js";

const names = CALENDAR_TYPES.map(type => '<option>' + type + '</option>').join("");
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

export function renderCalendar(profile) {
  const manage = canManageCalendar(profile);
  return `
    <article id="academicCalendar" class="settings-card calendar-settings">
      <div class="settings-card-header"><span>${CALENDAR_ICON}</span><div><h2>Kalender Akademik</h2></div></div>
      ${manage ? `<div class="calendar-actions">
        <button type="button" class="master-primary-button" data-cal-add>Tambah Kegiatan</button>
        <button type="button" class="master-secondary-button" data-cal-template>Template Libur Nasional</button>
        <button type="button" class="master-secondary-button" data-cal-csv>Impor CSV</button>
      </div>` : ""}
      <div class="calendar-filters">
        <label class="master-field"><span>Cari kegiatan</span><input type="search" data-cal-search></label>
        <label class="master-field"><span>Tahun</span><select data-cal-year><option value="">Semua tahun</option></select></label>
        <label class="master-field"><span>Jenis</span><select data-cal-type><option value="">Semua jenis</option>${names}</select></label>
        <label class="master-field"><span>Status</span><select data-cal-active><option value="">Semua status</option><option value="true">Aktif</option><option value="false">Nonaktif</option></select></label>
      </div>
      <p class="settings-form-status" data-cal-status role="status"></p>
      <div class="calendar-list" data-cal-list></div>
      <button type="button" data-cal-more class="master-secondary-button" hidden>Lihat lainnya</button>
      ${manage ? `
        <dialog class="calendar-dialog settings-card" data-cal-editor aria-labelledby="calendarEditorTitle">
          <form class="calendar-form" data-cal-form>
            <h3 id="calendarEditorTitle"></h3>
            <label class="master-field"><span>Nama kegiatan</span><input name="name" required maxlength="120"></label>
            <label class="master-field"><span>Jenis kegiatan</span><select name="type">${names}</select></label>
            <div class="calendar-dates">
              <label class="master-field"><span>Tanggal mulai</span><input name="startDate" type="date" required></label>
              <label class="master-field"><span>Tanggal selesai</span><input name="endDate" type="date" required></label>
            </div>
            <label class="master-field"><span>Keterangan (opsional)</span><textarea name="description" maxlength="400" rows="2"></textarea></label>
            <label><input name="active" type="checkbox"> Aktif</label>
            <label><input name="suppressReminders" type="checkbox"> Nonaktifkan pengingat mengajar dan absensi</label>
            <p class="settings-form-status" data-cal-result role="status"></p>
            <div class="calendar-actions"><button type="button" class="master-secondary-button" data-cal-close>Batal</button><button type="submit" class="master-primary-button">Simpan</button></div>
          </form>
        </dialog>
        <dialog class="calendar-dialog settings-card" data-cal-import aria-labelledby="calendarImportTitle">
          <h3 id="calendarImportTitle"></h3>
          <div data-cal-official>
            <label class="master-field"><span>Tahun kalender</span><input type="number" min="1000" max="9999" step="1" data-cal-template-year></label>
            <p data-cal-source></p>
            <label data-cal-select-all><input type="checkbox"> Pilih Semua</label>
          </div>
          <div data-cal-file>
            <label class="master-field"><span>File CSV</span><input type="file" accept=".csv,text/csv"></label>
            <button type="button" class="master-secondary-button" data-cal-download>Unduh Template CSV</button>
            <p>Gunakan tanggal YYYY-MM-DD dan tanda koma sebagai pemisah. Isi jenis sesuai daftar jenis kegiatan. Kolom Aktif dan Nonaktifkan Pengingat memakai true atau false.</p>
          </div>
          <div class="calendar-preview" data-cal-preview></div>
          <label data-cal-import-enable><input type="checkbox"> Aktifkan kegiatan template yang dipilih</label>
          <p class="settings-form-status" data-cal-result role="status"></p>
          <div class="calendar-actions"><button type="button" class="master-secondary-button" data-cal-close>Batal</button><button type="button" class="master-primary-button" data-cal-confirm>Konfirmasi Impor</button></div>
        </dialog>` : ""}
    </article>`;
}

export function initCalendar(profile) {
  const root = document.querySelector("#academicCalendar");
  const manage = canManageCalendar(profile);
  const find = selector => root.querySelector(selector);
  const list = find("[data-cal-list]");
  const year = find("[data-cal-year]");
  const type = find("[data-cal-type]");
  const active = find("[data-cal-active]");
  const search = find("[data-cal-search]");
  const more = find("[data-cal-more]");
  const collectionRef = collection(db, "academicCalendar");
  const revision = doc(db, "calendarState", "revision");
  const today = jakartaDate();
  let entries = [];
  let loaded = false;
  let pendingLoad;
  let visible = 20;

  function status(target, message, isError = false) {
    target.textContent = message;
    target.classList.toggle("is-error", isError);
  }
  const pageStatus = (message, isError) => status(find("[data-cal-status]"), message, isError);
  const readEntries = () => getDocsFromServer(collectionRef).then(snapshot =>
    snapshot.docs.map(row => ({ id: row.id, ...row.data() })));

  function draw() {
    if (!loaded) return;
    const needle = search.value.trim().toLocaleLowerCase("id");
    const filtered = entries.filter(entry =>
      (!year.value || (entry.startDate.slice(0, 4) <= year.value && entry.endDate.slice(0, 4) >= year.value)) &&
      (!type.value || entry.type === type.value) && (!active.value || String(entry.active) === active.value) &&
      (!needle || (entry.name + " " + entry.description).toLocaleLowerCase("id").includes(needle))
    );
    list.innerHTML = filtered.slice(0, visible).map(entry => `
      <article class="calendar-row">
        <div><strong>${escapeHtml(entry.name)}</strong><p>${escapeHtml(entry.type)} · ${calendarDateLabel(entry)} · ${entry.active ? "Aktif" : "Nonaktif"}</p>
          ${entry.description ? "<p>" + escapeHtml(entry.description) + "</p>" : ""}
          ${entry.suppressReminders ? "<p>Pengingat mengajar dan absensi dinonaktifkan saat kegiatan aktif.</p>" : ""}
          ${entry.source === "skb-2027-2026" ? '<p><a href="' + HOLIDAY_TEMPLATES[2027].source + '" target="_blank" rel="noopener noreferrer">' + HOLIDAY_TEMPLATES[2027].decision + '</a></p>' : ""}
        </div>
        ${manage ? `<div class="calendar-actions"><button type="button" class="master-secondary-button" data-cal-edit="${escapeHtml(entry.id)}">Edit</button>
          <button type="button" class="master-secondary-button" data-cal-delete="${escapeHtml(entry.id)}">Hapus</button></div>` : ""}
      </article>`).join("") || '<p class="settings-empty">Tidak ada kegiatan untuk filter ini.</p>';
    more.hidden = filtered.length <= visible;
  }

  function load(force = false) {
    if (pendingLoad || (loaded && !force)) return pendingLoad;
    pageStatus("Memuat kalender…");
    pendingLoad = readEntries().then(rows => {
      entries = rows.sort(calendarOrder);
      const years = new Set([today.slice(0, 4), year.value].filter(Boolean));
      for (const entry of entries) {
        for (let y = Number(entry.startDate.slice(0, 4)); y <= Number(entry.endDate.slice(0, 4)); y++) years.add(String(y));
      }
      const selected = year.value;
      year.innerHTML = '<option value="">Semua tahun</option>' +
        [...years].sort().reverse().map(value => '<option>' + value + '</option>').join("");
      year.value = selected;
      loaded = true;
      draw();
      pageStatus("");
      return true;
    }).catch(() => {
      pageStatus("Kalender belum dapat dimuat. Buka kembali panel Akademik untuk mencoba lagi.", true);
      return false;
    })
      .finally(() => { pendingLoad = null; });
    return pendingLoad;
  }

  [year, type, active, search].forEach(input => input.addEventListener("input", () => { visible = 20; draw(); }));
  more.addEventListener("click", () => { visible += 20; draw(); });
  if (!manage) return load;

  const editor = find("[data-cal-editor]");
  const form = find("[data-cal-form]");
  const importer = find("[data-cal-import]");
  const preview = find("[data-cal-preview]");
  const official = find("[data-cal-official]");
  const filePanel = find("[data-cal-file]");
  const file = filePanel.querySelector("input");
  const templateYear = find("[data-cal-template-year]");
  const selectAll = find("[data-cal-select-all]");
  const importEnable = find("[data-cal-import-enable]");
  const confirmImport = find("[data-cal-confirm]");
  let editing;
  let busy = false;
  let candidates = [];
  let fileRead = 0;

  async function mutate(dialog, work, success) {
    if (busy) return;
    busy = true;
    const result = dialog?.querySelector("[data-cal-result]");
    const buttons = dialog ? [...dialog.querySelectorAll("button")] : [...list.querySelectorAll("button")];
    buttons.forEach(button => { button.disabled = true; });
    if (result) status(result, "Menyimpan kalender…");
    try {
      const count = await runTransaction(db, async transaction => {
        await transaction.get(revision);
        const changed = await work(transaction);
        if (changed) transaction.set(revision, { updatedAt: serverTimestamp() });
        return changed;
      });
      dialog?.close();
      window.dispatchEvent(new Event("wongmit:calendar-updated"));
      if (pendingLoad) await pendingLoad;
      const refreshed = await load(true);
      pageStatus(success(count) + (refreshed ? "" : " Daftar belum diperbarui. Buka kembali panel Akademik."), !refreshed);
    } catch (error) {
      const message = error.code ? "Perubahan kalender gagal disimpan. Periksa koneksi dan hak akses." : error.message;
      if (result) status(result, message, true);
      else pageStatus(message, true);
    } finally {
      busy = false;
      buttons.forEach(button => { button.disabled = false; });
      updateSelection();
    }
  }

  for (const dialog of [editor, importer]) {
    dialog.querySelector("[data-cal-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  }

  function openEditor(entry = null) {
    if (busy) return;
    editing = entry;
    form.reset();
    form.elements.name.value = entry?.name || "";
    form.elements.type.value = entry?.type || "Kegiatan Akademik";
    form.elements.description.value = entry?.description || "";
    form.elements.startDate.value = entry?.startDate || today;
    form.elements.endDate.value = entry?.endDate || today;
    form.elements.active.checked = entry?.active ?? true;
    form.elements.suppressReminders.checked = entry?.suppressReminders ?? false;
    find("#calendarEditorTitle").textContent = entry ? "Edit Kegiatan" : "Tambah Kegiatan";
    status(editor.querySelector("[data-cal-result]"), "");
    editor.showModal();
  }

  async function checkCurrent(transaction, reference, original) {
    const current = (await transaction.get(reference)).data();
    if (!current || Object.keys(current).some(key => current[key] !== original[key])) {
      throw new Error("Kegiatan sudah berubah. Tutup formulir dan buka kembali panel Akademik untuk memuat data terbaru.");
    }
  }

  find("[data-cal-add]").addEventListener("click", () => openEditor());
  form.elements.startDate.addEventListener("change", () => {
    if (form.elements.endDate.value < form.elements.startDate.value) form.elements.endDate.value = form.elements.startDate.value;
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const fields = form.elements;
    const entry = {
      name: fields.name.value.trim(), type: fields.type.value, startDate: fields.startDate.value,
      endDate: fields.endDate.value, description: fields.description.value.trim(), active: fields.active.checked,
      suppressReminders: fields.suppressReminders.checked, source: editing?.source || "manual", importKey: editing?.importKey || ""
    };
    try { validateCalendarEntry(entry); }
    catch (error) { status(editor.querySelector("[data-cal-result]"), error.message, true); return; }
    const original = editing;
    const reference = original ? doc(collectionRef, original.id) : doc(collectionRef);
    mutate(editor, async transaction => {
      if (original) await checkCurrent(transaction, reference, original);
      transaction.set(reference, entry);
      return 1;
    }, () => "Kegiatan disimpan.");
  });

  list.addEventListener("click", event => {
    if (busy) return;
    const button = event.target.closest("[data-cal-edit],[data-cal-delete]");
    const entry = entries.find(row => row.id === (button?.dataset.calEdit || button?.dataset.calDelete));
    if (!entry) return;
    if (button.dataset.calEdit) return openEditor(entry);
    if (!window.confirm("Hapus kegiatan “" + entry.name + "”?")) return;
    mutate(null, async transaction => {
      const reference = doc(collectionRef, entry.id);
      await checkCurrent(transaction, reference, entry);
      transaction.delete(reference);
      return 1;
    }, () => "Kegiatan dihapus.");
  });

  function updateSelection() {
    const boxes = [...preview.querySelectorAll("input")];
    const selected = boxes.filter(box => box.checked).length;
    selectAll.firstElementChild.checked = selected > 0 && selected === boxes.length;
    selectAll.firstElementChild.indeterminate = selected > 0 && selected < boxes.length;
    confirmImport.disabled = busy || (official.hidden ? !candidates.length : !selected);
  }
  function previewRow(entry, control = "") {
    return `<span>${control}<strong>${escapeHtml(entry.name)}</strong><small>${calendarDateLabel(entry)}${official.hidden ? " · " + escapeHtml(entry.type) + (entry.active ? " · Aktif" : " · Nonaktif") + (entry.suppressReminders ? " · Pengingat dinonaktifkan" : "") : ""}</small>${official.hidden && entry.description ? "<small>" + escapeHtml(entry.description) + "</small>" : ""}</span>`;
  }
  function renderTemplate() {
    const template = HOLIDAY_TEMPLATES[templateYear.value];
    candidates = template?.entries || [];
    const source = find("[data-cal-source]");
    source.innerHTML = template
      ? '<a href="' + template.source + '" target="_blank" rel="noopener noreferrer">' + template.decision + '</a>'
      : "Template resmi belum tersedia di aplikasi untuk tahun ini. Gunakan Impor CSV atau Tambah Kegiatan.";
    selectAll.hidden = importEnable.hidden = !template;
    preview.innerHTML = ["Libur Nasional", "Cuti Bersama"].filter(() => template).map(group =>
      '<fieldset><legend>' + group + '</legend>' + candidates.map((entry, index) => entry.type === group
        ? "<label>" + previewRow(entry, '<input type="checkbox" value="' + index + '">') + "</label>" : "").join("") + "</fieldset>"
    ).join("");
    updateSelection();
  }
  function openImporter(template) {
    if (busy) return;
    fileRead++;
    candidates = [];
    file.value = "";
    official.hidden = !template;
    filePanel.hidden = template;
    importEnable.hidden = !template;
    importEnable.firstElementChild.checked = false;
    find("#calendarImportTitle").textContent = template ? "Template Libur Nasional dan Cuti Bersama" : "Impor Kalender CSV";
    status(importer.querySelector("[data-cal-result]"), "");
    preview.replaceChildren();
    if (template) {
      templateYear.value = today.slice(0, 4);
      renderTemplate();
    } else updateSelection();
    importer.showModal();
  }

  find("[data-cal-template]").addEventListener("click", () => openImporter(true));
  find("[data-cal-csv]").addEventListener("click", () => openImporter(false));
  templateYear.addEventListener("input", renderTemplate);
  preview.addEventListener("change", updateSelection);
  selectAll.firstElementChild.addEventListener("change", event => {
    preview.querySelectorAll("input").forEach(box => { box.checked = event.target.checked; });
    updateSelection();
  });
  find("[data-cal-download]").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([CALENDAR_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "template-kalender-akademik.csv" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  });
  file.addEventListener("change", async () => {
    const token = ++fileRead;
    const selected = file.files?.[0];
    const result = importer.querySelector("[data-cal-result]");
    candidates = [];
    preview.replaceChildren();
    status(result, "");
    updateSelection();
    if (!selected) return;
    try {
      if (selected.size > 256 * 1024) throw new Error("Ukuran CSV maksimal 256 KB.");
      const parsed = parseCalendarCsv(await selected.text());
      if (token !== fileRead) return;
      if (!parsed.errors.length) candidates = parsed.entries;
      preview.innerHTML = parsed.errors.map(error => "<p>" + escapeHtml(error) + "</p>").join("") +
        parsed.entries.map(entry => "<p>" + previewRow(entry) + "</p>").join("");
      status(result, parsed.errors.length ? "Perbaiki semua baris yang tidak valid sebelum impor." : parsed.entries.length + " entri siap ditinjau.", Boolean(parsed.errors.length));
    } catch (error) {
      if (token === fileRead) status(result, error.message, true);
    }
    updateSelection();
  });

  confirmImport.addEventListener("click", () => {
    const incoming = official.hidden ? candidates : [...preview.querySelectorAll("input:checked")].map(box => {
      const entry = candidates[Number(box.value)];
      return { ...entry, active: importEnable.firstElementChild.checked, importKey: calendarFingerprint(entry) };
    });
    if (!incoming.length || busy) return;
    mutate(importer, async transaction => {
      const additions = newCalendarEntries(await readEntries(), incoming);
      for (const entry of additions) transaction.set(doc(collectionRef), entry);
      return additions.length;
    }, count => `${count} kegiatan diimpor · ${incoming.length - count} duplikat dilewati.`);
  });
  return load;
}
