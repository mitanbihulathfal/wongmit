import { cleanFilename, drawLetterhead, loadLogoData } from "./pdf-export.js";

export const loadDocx = () => import("https://cdn.jsdelivr.net/npm/docx@9.5.1/+esm");
export const compareTeachingOrder = (a, b) => a.semester.localeCompare(b.semester, "id") ||
  String(a.order).localeCompare(String(b.order), "id", { numeric: true });
const text = value => String(value ?? "").trim();
export const hasTeachingTp = entries => entries.some(entry => text(entry.tp) || text(entry.reference?.item.tp));

// Only project the pedagogical fields of the already resolved active entries.
// Never substitute score-column defaults for missing teaching guidance.
export function teachingModel(entries, describePlan) {
  if (!hasTeachingTp(entries)) throw new Error("Belum ada TP bab tersimpan.");
  const plans = new Map();
  const artTypes = new Set();
  const sorted = [...entries].sort(compareTeachingOrder);
  for (const { reference, semester } of sorted) {
    if (!reference) continue;
    const { plan } = reference;
    if (!plans.has(plan.id)) plans.set(plan.id, { plan, terms: new Set() });
    plans.get(plan.id).terms.add(semester);
  }
  const references = [...plans.values()].map(({ plan, terms }) => ({
    scope: [...terms].join(" dan "), cp: text(plan.cp), description: describePlan(plan).join("\n"),
    sourceType: plan.sourceType || "none", sourceTitle: text(plan.sourceTitle)
  }));
  const chapters = sorted.map(({ semester, reference, chapter, order, title, tp }) => {
    const item = reference?.item;
    const art = reference?.plan.art;
    const artName = art?.name || chapter?.art?.name;
    if (artName) artTypes.add(artName);
    const legacy = [item?.tp, item?.iktp].filter(Boolean).join("\n");
    const label = reference ? title : `Bab ${order || "–"} — ${title || "Tanpa judul"} (manual)`;
    const stages = Array.isArray(chapter?.stages) ? chapter.stages : [];
    return {
      semester, chapterTitle: [artName, label + (item?.pages ? ` · hlm. ${item.pages}` : "")].filter(Boolean).join(" · "),
      tp: item && text(tp) === legacy ? text(item.tp) : text(tp) || text(item?.tp),
      iktp: text(chapter?.iktpText) || text(item?.iktp),
      stages: stages.map((stage, i) => ({ label: text(stage?.label) || text(stage?.name) || `Pertemuan ${i + 1}`,
        type: text(stage?.type), guide: text(stage?.guide) }))
    };
  });
  const missing = chapters.filter(c => !c.stages.length || c.stages.some(s => !s.guide)).length;
  return { references, chapters, missing, ...(artTypes.size ? { artTypes: [...artTypes] } : {}) };
}

const noGuide = "Panduan mengajar belum disusun.";
const noReference = "Belum ada CP dan referensi kurikulum tersimpan untuk bab manual.";

// Keep the existing text-only teachingPlans contract. No chapter objects or score maps are copied.
export function libraryPlanText({ references, chapters, missing, artTypes }) {
  const terms = new Set(chapters.map(c => c.semester));
  const notes = references.map(r => `${r.scope} · Referensi\n${r.description}`);
  if (missing) notes.push(`${missing} bab belum memiliki panduan mengajar lengkap.`);
  for (const c of chapters) {
    const guides = c.stages.map(s => `${s.label} · ${s.type}\n${s.guide || noGuide}`);
    notes.push(`${c.semester} · ${c.chapterTitle}\n${guides.join("\n") || noGuide}`);
  }
  return {
    semesterScope: terms.size === 1 ? chapters[0].semester : "2 Semester",
    cp: references.map(r => `${r.scope}\n${r.cp || "Belum diisi."}`).join("\n\n") || noReference,
    sourceType: references.length === 1 ? references[0].sourceType : "none",
    sourceTitle: references.map(r => r.sourceTitle).filter(Boolean).join(" · "),
    ...(artTypes?.length ? { artTypes } : {}),
    items: chapters.map(({ semester, chapterTitle, tp, iktp }) => ({ semester, chapterTitle, tp, iktp })),
    notes: notes.join("\n\n")
  };
}

export function teachingSections(entries, describePlan, { references, chapters } = teachingModel(entries, describePlan)) {
  const sections = [{ heading: "B. Capaian Pembelajaran (CP) dan Referensi", level: 1 }];
  if (!references.length) sections.push({ paragraph: noReference });
  else sections.push({ widths: [15, 43, 42], rows: [["Cakupan", "Capaian Pembelajaran", "Referensi"],
    ...references.map(r => [r.scope, r.cp || "Belum diisi.", r.description])] });
  for (const [i, semester] of ["Semester 1", "Semester 2"].entries()) {
    const items = chapters.filter(c => c.semester === semester);
    sections.push({ heading: `${i ? "D" : "C"}. ${semester} — Daftar Bab`, level: 1 });
    if (!items.length) { sections.push({ paragraph: "Belum ada bab tersimpan." }); continue; }
    sections.push({ widths: [26, 37, 37], rows: [["Bab / Materi", "Tujuan Pembelajaran (TP)", "IKTP"],
      ...items.map(c => [c.chapterTitle, c.tp || "Belum diisi.", c.iktp || "Belum diisi."])] });
    sections.push({ heading: `${semester} — Panduan Mengajar & Penilaian`, level: 1 });
    for (const c of items) {
      sections.push({ heading: c.chapterTitle, level: 2 });
      if (!c.stages.length) sections.push({ paragraph: noGuide });
      else sections.push({ widths: [19, 13, 68], rows: [["Pertemuan", "Asesmen", "Panduan mengajar dan penilaian"],
        ...c.stages.map(s => [s.label, s.type, s.guide || noGuide])] });
    }
  }
  return sections;
}

// Keep legacy free text intact when no exact chapter or meeting boundary is known.
export function publishedSections(plan) {
  const sections = [{ heading: "B. Capaian Pembelajaran", level: 1 },
    { paragraph: plan.cp || "Belum diisi." }, { heading: "Referensi", level: 1 }];
  if (plan.sourceTitle) sections.push({ paragraph: plan.sourceTitle });
  const notes = String(plan.notes || "").replace(/\r\n/g, "\n");
  const chapters = Array.isArray(plan.items) ? plan.items.filter(Boolean) : [];
  let end = notes.length;
  const groups = new Map();
  const guides = [];
  for (let i = chapters.length - 1; i >= 0; i--) {
    const c = chapters[i];
    const marker = `${c.semester} · ${c.chapterTitle}\n`;
    const start = notes.lastIndexOf(marker, end - 1);
    if (start < 0 || (start && notes[start - 1] !== "\n")) continue;
    guides[i] = notes.slice(start + marker.length, end).trim();
    end = start;
  }
  if (notes.slice(0, end).trim()) sections.push({ paragraph: notes.slice(0, end).trim() });
  chapters.forEach((chapter, i) => {
    const term = chapter.semester || plan.semesterScope || "Semester";
    if (!groups.has(term)) groups.set(term, []);
    groups.get(term).push({ chapter, guide: guides[i] });
  });
  for (const [term, entries] of groups) {
    sections.push({ heading: term, level: 1, term });
    for (const { chapter, guide } of entries) {
      sections.push({ heading: chapter.chapterTitle || "Bab", level: 2 },
        { widths: [50, 50], rows: [["Tujuan Pembelajaran (TP)", "IKTP"], [chapter.tp || "–", chapter.iktp || "–"]] },
        { heading: "Panduan Mengajar & Penilaian", level: 2 });
      const meetings = (guide || noGuide).split(/\n(?=[^\n]+ · (?:Formatif|Sumatif)\s*\n)/i);
      const rows = meetings.map(value => {
        const match = value.match(/^([^\n]+) · (Formatif|Sumatif)\s*\n([\s\S]*)$/i);
        return match ? match.slice(1) : ["", "", value];
      });
      sections.push({ widths: [22, 14, 64], rows: [["Pertemuan", "Asesmen", "Panduan"], ...rows] });
    }
  }
  return sections;
}

const navy = "17395E";
const blank = "........................................";
const dateLine = "Tempat, tanggal: ..................................................";
const noLines = edge => Object.fromEntries(["top", "bottom", "left", "right", "insideHorizontal", "insideVertical"].map(key => [key, edge]));

export function teachingClassLine({ className, phase, semesterScope }) {
  return [
    className && (/^kelas\b/i.test(className) ? className : `Kelas ${className}`),
    phase && `Fase ${phase}`,
    semesterScope
  ].filter(Boolean).join(" · ");
}

async function loadHeadmasterSignature(source) {
  if (typeof source !== "string" || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(source)) return null;
  const png = await loadLogoData(source, { fallback: false });
  if (!png) return null;
  const image = new Image();
  image.src = png;
  await image.decode();
  return { png, width: image.naturalWidth, height: image.naturalHeight };
}

function fitSignature(signature, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / signature.width, maxHeight / signature.height);
  return { width: signature.width * scale, height: signature.height * scale };
}

export async function createTeachingDocument(format, identity, sections) {
  const { className, phase, subjectName, academicYear, teacherName, headmasterName } = identity;
  const academicLine = `Tahun Ajaran ${academicYear || "–"}`;
  const cover = {
    logo: await loadLogoData(identity.coverLogoUrl ?? identity.logoUrl, { fallback: false }),
    school: identity.coverSchoolName ?? identity.schoolName,
    subject: [subjectName, ...(identity.artTypes || [])].filter(Boolean).join(" · "),
    context: teachingClassLine(identity),
    year: academicYear && !/^[-–—]$/.test(academicYear) ? academicLine : ""
  };
  const body = [
    { heading: "A. Identitas", level: 1 },
    { widths: [22, 4, 74], rows: [["Identitas", "", "Keterangan"], ["Pengajar", ":", teacherName || blank],
      ["Kelas / Fase", ":", `${className} / ${phase || "–"}`], ["Mata Pelajaran", ":", subjectName],
      ...(identity.artTypes?.length ? [["Jenis Seni", ":", identity.artTypes.join(", ")]] : []), ["Tahun Ajaran", ":", academicYear || "–"]] },
    ...sections
  ];
  const nip = text(identity.headmasterNip);
  const signature = await loadHeadmasterSignature(identity.headmasterSignatureDataUrl);
  const signers = [
    { role: "Kepala Madrasah", name: headmasterName || blank,
      nip: headmasterName && /^[\d ]+$/.test(nip) && nip.replace(/ /g, "").length === 18 ? nip : "", signature },
    { role: "Pengajar", name: teacherName || blank }
  ];
  const logoData = await loadLogoData(identity.logoUrl);
  const address = text(identity.schoolAddress);
  const header = { title: "PERANGKAT AJAR", schoolName: identity.schoolName, schoolAddress: /^[-–—]$/.test(address) ? "" : address, academicLine, logoData };
  const filename = cleanFilename(["Perangkat Ajar", subjectName, ...(identity.artTypes || []), className, academicYear].join(" ")) + `.${format}`;
  const blob = format === "docx" ? await teachingWord(header, body, signers, cover) : teachingPdf(header, body, signers, cover);
  return { filename, blob };
}

async function teachingWord(header, body, signers, cover) {
  const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, Footer, PageNumber,
    WidthType, BorderStyle, AlignmentType, TableLayoutType, HeadingLevel, PageOrientation, LineRuleType } = await loadDocx();
  const center = AlignmentType.CENTER;
  const width = 16838 - 2 * 850; // A4 landscape, 15 mm side margins (twips).
  const borderless = noLines({ style: BorderStyle.NONE, size: 0, color: "FFFFFF" });
  const borders = noLines({ style: BorderStyle.SINGLE, size: 5, color: "BACADA" });
  const lines = (value, options = {}) => String(value).split(/\r?\n/).map((line, i) => new TextRun({ text: line, break: i ? 1 : 0, ...options }));
  const para = (value, options = {}, run = {}) => new Paragraph({ children: lines(value, run), widowControl: true, ...options });
  const table = (rows, widths, edges = borders) => new Table({ rows, borders: edges, columnWidths: widths,
    layout: TableLayoutType.FIXED, width: { size: width, type: WidthType.DXA } });
  const cell = (children, size, options = {}) => new TableCell({ children, width: { size, type: WidthType.DXA }, ...options });
  const logo = header.logoData ? [new ImageRun({ type: "png", data: Uint8Array.from(atob(header.logoData.split(",")[1]), c => c.charCodeAt(0)), transformation: { width: 76, height: 76 } })] : [];
  const children = [table([new TableRow({ cantSplit: true, children: [
    cell([new Paragraph({ children: logo, alignment: center })], 1350),
    cell([header.title, header.schoolName, header.academicLine].map((value, i) => para(value, { alignment: center, spacing: { after: 30 } }, { bold: true, color: navy, size: [30, 26, 21][i] })), width - 1350)
  ] })], [1350, width - 1350], borderless)];
  if (header.schoolAddress) children.push(para(header.schoolAddress, { alignment: center,
    shading: { fill: "E8E1C7" }, spacing: { after: 100 } }, { color: navy, size: 19 }));
  for (const block of body) {
    if (block.heading) children.push(para(block.heading, { keepNext: true, keepLines: true, alignment: block.level === 2 || /Semester/i.test(block.heading) ? center : AlignmentType.LEFT,
      heading: block.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } },
    { bold: true, color: navy, size: block.level === 1 ? 26 : 23 }));
    else if (block.paragraph) children.push(para(block.paragraph));
    else {
      const widths = block.widths.map(percent => Math.round(width * percent / 100));
      widths[widths.length - 1] += width - widths.reduce((sum, n) => sum + n, 0);
      children.push(table(block.rows.map((row, index) => new TableRow({
        tableHeader: !index, cantSplit: !index,
        children: row.map((value, column) => cell([para(value, { keepNext: !index, widowControl: false, spacing: { after: 0 } },
          { bold: !index, size: 24, color: index ? "182C43" : "FFFFFF" })], widths[column], {
          margins: { top: 80, bottom: 80, left: 110, right: 110 }, shading: { fill: !index ? navy : index % 2 ? "F1F5FA" : "FFFFFF" }
        }))
      })), widths));
    }
  }
  children.push(para(dateLine, { keepNext: true, alignment: AlignmentType.RIGHT, spacing: { before: 320, after: 180 } }),
    table([new TableRow({ cantSplit: true, children: signers.map(({ role, name, nip, signature }) => {
      const hasSignature = signers.some(signer => signer.signature);
      const children = [para(role, { alignment: center, keepNext: true, spacing: { after: hasSignature ? 0 : 1150 } })];
      if (hasSignature) children.push(new Paragraph({
        alignment: center, keepNext: true, spacing: { line: 1150, lineRule: LineRuleType.EXACT, after: 0 },
        children: signature ? [new ImageRun({ type: "png",
          data: Uint8Array.from(atob(signature.png.split(",")[1]), character => character.charCodeAt(0)),
          transformation: fitSignature(signature, 170, 55)
        })] : []
      }));
      children.push(para(name, { alignment: center, keepNext: Boolean(nip) }, { bold: true }));
      if (nip) children.push(para(`NIP ${nip}`, { alignment: center }, { size: 20 }));
      return cell(children, width / 2);
    }) })], [width / 2, width / 2], borderless));
  const footer = new Footer({ children: [new Paragraph({ alignment: center, children: [new TextRun({ size: 18, color: navy,
    children: ["Perangkat Ajar   •   Halaman ", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES] })] })] });
  const coverChildren = [];
  const coverText = (line, size, gap, color = navy, bold = false) => {
    if (line) coverChildren.push(para(line, { alignment: center, spacing: { after: gap } }, { size, bold, color }));
  };
  if (cover.logo) coverChildren.push(new Paragraph({ alignment: center, spacing: { after: 220 },
    children: [new ImageRun({ type: "png", data: Uint8Array.from(atob(cover.logo.split(",")[1]), c => c.charCodeAt(0)),
      transformation: { width: 90, height: 90 } })] }));
  coverText(cover.school, 28, 420, navy, true);
  coverText("PERANGKAT AJAR", 56, 170, navy, true);
  coverText("Panduan Mengajar & Penilaian", 32, 440, "795C25");
  coverText(cover.subject, 38, 180, navy, true);
  coverText(cover.context, 26, 120);
  coverText(cover.year, 26, 0);
  const pageSize = { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE };
  return Packer.toBlob(new Document({ styles: { default: { document: { run: { font: "Times New Roman", size: 23 },
    paragraph: { spacing: { line: 290, after: 100 } } } } }, sections: [
    { properties: { page: { size: pageSize, margin: { top: 1650, bottom: 1100, left: 1200, right: 1200 } } }, children: coverChildren },
    { properties: { page: {
    size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
    margin: { top: 740, bottom: 900, left: 850, right: 850, footer: 430 }
  } }, footers: { default: footer }, children }] }));
}

function teachingPdf(header, body, signers, cover) {
  const JsPdf = window.jspdf?.jsPDF;
  if (!JsPdf) throw new Error("jsPDF belum tersedia. Periksa koneksi lalu coba lagi.");
  const pdf = new JsPdf({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
  const { margin, contentWidth: width, metadataTop } = drawLetterhead(pdf, { ...header, margin: 15, omitEmptyAddress: true });
  const bottom = pdf.internal.pageSize.getHeight() - 16;
  const pageTop = 13;
  const height = 6.4;
  let y = metadataTop + 2;
  const page = () => { pdf.addPage(); y = pageTop; };
  const ensure = needed => { if (y + needed > bottom) page(); };
  const font = (size, bold) => { pdf.setFont("times", bold ? "bold" : "normal"); pdf.setFontSize(size); };

  // Built-in PDF fonts have no Arabic or mathematical glyphs. Let the browser
  // shape only affected lines; other text stays searchable and selectable.
  const native = value => /^[\x20-\x7e\xa0-\xff\u2013\u2014\u2018\u2019\u201c\u201d\u2022]*$/.test(value);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const scale = 12;
  const canvasFont = (size, bold) => `${bold ? "bold " : ""}${size * 25.4 / 72 * scale}px "Times New Roman", serif`;
  function wrap(value, max, size, bold = false) {
    font(size, bold);
    ctx.font = canvasFont(size, bold);
    const fits = line => (native(line) ? pdf.getTextWidth(line) : ctx.measureText(line).width / scale) <= max - 1;
    return String(value).replace(/\t/g, "    ").split(/\r?\n/).flatMap(part => {
      const lines = [];
      let line = "";
      for (const word of part.trim().split(/\s+/)) {
        if (line && !fits(`${line} ${word}`)) { lines.push(line); line = ""; }
        if (line) line += " ";
        if (fits(word)) line += word;
        else for (const char of word) {
          if (!fits(line + char)) { lines.push(line); line = ""; }
          line += char;
        }
      }
      lines.push(line);
      return lines;
    });
  }
  function draw(line, x, top, size, bold = false, color = "#182C43", align = "left") {
    if (!line) return;
    font(size, bold);
    pdf.setTextColor(color);
    if (native(line)) return pdf.text(line, x, top + size * .34, { align });
    ctx.font = canvasFont(size, bold);
    canvas.width = Math.ceil(ctx.measureText(line).width) + 12;
    canvas.height = Math.ceil(size * .51 * scale);
    ctx.font = canvasFont(size, bold);
    ctx.fillStyle = color;
    ctx.fillText(line, 6, size * .36 * scale);
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", x - (align === "center" ? canvas.width / (2 * scale) : 0), top - .3, canvas.width / scale, canvas.height / scale);
  }
  function renderTable({ rows, widths }) {
    const cols = widths.map(percent => width * percent / 100);
    const split = (row, bold) => row.map((value, i) => wrap(value, cols[i] - 5, 12, bold));
    const head = split(rows[0], true);
    const count = cells => Math.max(...cells.map(lines => lines.length));
    const rowHeight = cells => count(cells) * height + 4;
    function row(cells, headerRow) {
      const h = rowHeight(cells);
      let left = margin;
      cells.forEach((lines, i) => {
        pdf.setFillColor(headerRow ? `#${navy}` : i ? "#FFFFFF" : "#F1F5FA");
        pdf.setDrawColor("#BACADA");
        pdf.rect(left, y, cols[i], h, "FD");
        lines.forEach((line, j) => draw(line, left + 2.5, y + 2 + j * height, 12, headerRow, headerRow ? "#FFFFFF" : "#182C43"));
        left += cols[i];
      });
      y += h;
    }
    const maxHeight = bottom - pageTop - rowHeight(head);
    const newTable = () => { page(); row(head, true); };
    rows.slice(1).forEach((values, i) => {
      const cells = split(values, false);
      const needed = rowHeight(cells);
      if (!i) {
        ensure(rowHeight(head) + Math.min(needed, 3 * height + 4));
        row(head, true);
      } else if (needed <= maxHeight && y + needed > bottom) newTable();
      // Split at whole lines, repeating the header on each continuation page.
      while (count(cells)) {
        if (bottom - y < height + 4) newTable();
        const capacity = Math.max(1, Math.floor((bottom - y - 4 + 1e-7) / height));
        row(cells.map(lines => lines.splice(0, capacity)), false);
      }
    });
    y += 3;
  }
  for (const block of body) {
    if (block.rows) { renderTable(block); continue; }
    const heading = Boolean(block.heading);
    const size = heading ? (block.level === 1 ? 14 : 12) : 11.5;
    const step = heading ? 6.7 : height;
    const lines = wrap(block.heading || block.paragraph, width, size, heading);
    if (heading) y += 2;
    ensure(heading ? lines.length * step + 34 : Math.min(lines.length, 2) * step);
    lines.forEach((line, i) => {
      ensure(lines.length - i === 2 ? 2 * step : step);
      const centered = heading && (block.level === 2 || /Semester/i.test(block.heading));
      draw(line, margin + (centered ? width / 2 : 0), y, size, heading, heading ? `#${navy}` : "#182C43", centered ? "center" : "left");
      y += step;
    });
    y += 2;
  }
  const names = signers.map(({ name }) => wrap(name, width / 2 - 8, 11, true));
  ensure(46 + Math.max(...names.map((lines, i) => lines.length + Number(Boolean(signers[i].nip)))) * height);
  draw(dateLine, margin + width / 2, y + 4, 11);
  signers.forEach(({ role, nip, signature }, i) => {
    const x = margin + (i + .5) * width / 2;
    draw(role, x, y + 13, 11, false, `#${navy}`, "center");
    if (signature) {
      const { width, height } = fitSignature(signature, 47, 19);
      pdf.addImage(signature.png, "PNG", x - width / 2, y + 19 + (19 - height) / 2, width, height);
    }
    names[i].forEach((line, j) => draw(line, x, y + 42 + j * height, 11, true, `#${navy}`, "center"));
    if (nip) draw(`NIP ${nip}`, x, y + 42 + names[i].length * height, 10, false, `#${navy}`, "center");
  });
  pdf.addPage();
  const coverCenter = pdf.internal.pageSize.getWidth() / 2;
  pdf.setDrawColor("#B19252");
  pdf.setLineWidth(0.6);
  pdf.line(coverCenter - 22, 24, coverCenter + 22, 24);
  let coverY = 35;
  if (cover.logo) {
    const { width: logoWidth, height: logoHeight } = pdf.getImageProperties(cover.logo);
    const scale = 28 / Math.max(logoWidth, logoHeight);
    pdf.addImage(cover.logo, "PNG", coverCenter - logoWidth * scale / 2, coverY, logoWidth * scale, logoHeight * scale);
    coverY += 33;
  } else coverY += 12;
  const coverText = (line, size, gap, color = `#${navy}`, bold = false) => {
    if (!line) return;
    for (const value of wrap(line, width - 30, size, bold)) {
      draw(value, coverCenter, coverY, size, bold, color, "center");
      coverY += size * 0.43 + 2;
    }
    coverY += gap;
  };
  coverText(cover.school, 15, 10, `#${navy}`, true);
  coverText("PERANGKAT AJAR", 28, 1, `#${navy}`, true);
  coverText("Panduan Mengajar & Penilaian", 16, 10, "#795C25");
  coverText(cover.subject, 19, 4, `#${navy}`, true);
  coverText(cover.context, 13, 2);
  coverText(cover.year, 13, 0);
  const total = pdf.getNumberOfPages();
  pdf.movePage(total, 1);
  for (let i = 2; i <= total; i++) {
    pdf.setPage(i);
    draw(`Perangkat Ajar   •   Halaman ${i} / ${total}`, margin + width / 2, bottom + 8, 9, false, `#${navy}`, "center");
  }
  return pdf.output("blob");
}
