import { writeAccountActivity, saveHomework } from "../account-activity.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { auth, db } from "../firebase-init.js";
import { centeredHeaderLogoPlacement } from "../export-layout.js";
import { downloadReportPdf } from "../pdf-export.js";
import { setExportButtonLoading } from "../export-ui.js";
import { compareTeachingOrder, createTeachingDocument, hasTeachingTp, teachingModel, teachingSections, libraryPlanText } from "../teaching-export.js";
import { normalizedTitle, referenceChoiceKey, activePlanId, planSourceKey, samePlanScope, selectedPlan, identityOfItem, planItemReference, resolvePlanReference, mergePlanItems, stableAssessmentId, sourcePlanLabel, movePlanRow, numberedTitle, isArtsSubject, matchingArtsPdf, planArtGroup } from "../teaching-plan-identity.js";

const AI_ENDPOINT = "https://script.google.com/macros/s/AKfycbxLkdZGsZZXDStJnCxuX9wTruZepurZNC1HHRSIzO1HhHhFbJKVtD9PKlOJ3i6JYRys/exec";
const clean = (value) => String(value ?? "").trim();
function chapterEditor(item, index, revision = false) {
  return `<div class="tp-item-edit" ${revision ? "" : "hidden"}><label>Judul Bab<input data-plan-field="chapterTitle" data-index="${index}" value="${escapeHtml(item.chapterTitle || "")}" ${item.materialId && !revision ? "readonly" : ""}></label><label>TP<textarea data-plan-field="tp" data-index="${index}">${escapeHtml(item.tp || "")}</textarea></label><label>IKTP<textarea data-plan-field="iktp" data-index="${index}">${escapeHtml(item.iktp || "")}</textarea></label></div>`;
}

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
const gradeFromClassName = (className) => {
  const label = clean(className);
  const roman = label.match(/^(?:kelas\s+)?(VI|IV|III|II|V|I)(?:$|[\s.-]|(?=[A-H]$))/i)?.[1]?.toUpperCase();
  const grade = roman ? ["", "I", "II", "III", "IV", "V", "VI"].indexOf(roman) : Number(label.match(/\d+/)?.[0]);
  return grade >= 1 && grade <= 6 ? grade : null;
};
const phaseFromGrade = (grade) => {
  if ([1, 2].includes(grade)) return "A";
  if ([3, 4].includes(grade)) return "B";
  if ([5, 6].includes(grade)) return "C";
  return "";
};
const chapterTitleKey = normalizedTitle;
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
    { id: "f1", label: "F1: Formatif 1", type: "Formatif", guide: "Gali pengalaman awal, jelaskan konsep lewat contoh dan minta siswa mengungkapkan kembali pemahamannya." },
    { id: "f2", label: "F2: Formatif 2", type: "Formatif", guide: "Bahas contoh yang lebih menantang bersama. Berikan umpan balik dan kesempatan memperbaiki jawaban." },
    { id: "sumatif", label: "Sumatif: Ulangan Bab", type: "Sumatif", guide: "Periksa penguasaan tujuan bab melalui tugas mandiri sesuai indikator yang telah dipelajari." }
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

function sameStageColumns(previous, next) {
  return previous.length === next.length && previous.every((row, i) => row.id === next[i].id && row.type === next[i].type);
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

const AI_ACCESS_MESSAGES = {
  AUTH_REQUIRED: "Masuk ke WONG MIT untuk menggunakan AI.",
  AUTH_INVALID: "Sesi AI tidak valid atau sudah berakhir. Silakan masuk kembali.",
  ACCESS_DENIED: "Akun ini tidak memiliki akses ke generator AI.",
  AUTH_UNAVAILABLE: "Verifikasi akun AI sedang tidak tersedia. Coba lagi atau hubungi administrator."
};

function aiAccessError(code) {
  return Object.assign(new Error(AI_ACCESS_MESSAGES[code]), { code });
}

async function requestAssessmentAI(payload, expectedUid) {
  const user = auth.currentUser;
  if (!user || user.uid !== expectedUid) throw aiAccessError("AUTH_REQUIRED");
  let idToken;
  try {
    idToken = await user.getIdToken();
  } catch {
    throw aiAccessError("AUTH_INVALID");
  }
  if (!idToken || auth.currentUser !== user) throw aiAccessError("AUTH_INVALID");

  // Token hanya ikut body HTTP, bukan payload yang dipakai untuk rencana ajar.
  let response;
  try {
    response = await fetch(AI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, idToken })
    });
  } catch {
    throw new Error("Layanan AI belum dapat dihubungi.");
  }
  if (response.status === 401) throw aiAccessError("AUTH_INVALID");
  if (response.status === 403) throw aiAccessError("ACCESS_DENIED");
  if (!response.ok) throw new Error("Layanan AI belum dapat dihubungi.");
  let result;
  try { result = await response.json(); }
  catch { throw new Error("Respons layanan AI tidak dapat dibaca."); }
  if (auth.currentUser !== user) throw aiAccessError("AUTH_INVALID");
  if (result?.ok === false && Object.hasOwn(AI_ACCESS_MESSAGES, result.code)) throw aiAccessError(result.code);
  return result;
}

async function generateStagesWithAI(context, expectedUid) {
  const rawCount = context.sessionCount;
  const count = (typeof rawCount === "number" || typeof rawCount === "string") && /^[2-6]$/.test(String(rawCount).trim()) ? Number(rawCount) : null;
  let accessMessage = "";
  if (AI_ENDPOINT) {
    try {
      const result = await requestAssessmentAI(context, expectedUid);
      if (result?.ok === true && validGeneratedStages(result.stages, count)) {
        return { stages: result.stages, fromAI: true };
      }
    } catch (error) {
      if (Object.hasOwn(AI_ACCESS_MESSAGES, error?.code)) accessMessage = AI_ACCESS_MESSAGES[error.code];
    }
  }
  return { stages: localTeachingStages(context, count), fromAI: false, accessMessage };
}

function localTeachingStages({ chapterTitle, tpGlobal, iktp, className, phase, subjectName, artType, artExtraTheme }, count) {
  const artsMethod = {
    "seni-rupa": ["Amati unsur rupa pada contoh karya.", "Peragakan cara memakai alat dan bahan dengan aman, lalu dampingi uji coba.", "buat karya rupa dengan teknik yang dipelajari dan jelaskan pilihan unsur rupanya"],
    "seni-musik": ["Ajak murid mendengar dan menirukan contoh pola bunyi.", "Contohkan pola secara bertahap dengan suara tubuh atau instrumen, lalu latih bersama.", "tampilkan pola bunyi atau karya musik dan jelaskan unsur yang digunakan"],
    "seni-tari": ["Ajak murid mengamati dan menirukan contoh gerak.", "Peragakan rangkaian gerak perlahan di ruang aman, lalu beri masukan pada latihan.", "peragakan rangkaian gerak dan jelaskan pilihan unsur tari"],
    "seni-teater": ["Ajak murid mengamati contoh pemeranan sederhana.", "Contohkan ekspresi, gerak atau vokal, lalu latih adegan dan beri masukan.", "mainkan peran sesuai adegan dan jelaskan pilihan ekspresi atau vokal"]
  };
  const topic = artExtraTheme ? `${chapterTitle} dengan konteks ${artExtraTheme}` : chapterTitle;
  const content = `${topic} ${tpGlobal} ${iktp || ""}`;
  const complex = /menganalisis|merancang|menyimpulkan|menyelidiki|multi.?langkah|sebab.akibat|gabungan/i.test(content) || content.split(/[;\n]+/).length >= 3;
  const enoughContext = subjectName && /\p{L}/u.test(tpGlobal);
  const length = count ?? (!enoughContext || complex ? 4 : /mengenal|menyebutkan|menunjuk|menamai/i.test(tpGlobal) ? 2 : 3);
  const subject = subjectName || "";
  const practical = /mempraktikkan|memperagakan|melakukan gerak|mendemonstrasikan|berwudu|gerak dasar/i.test(content);
  const methods = [
    [/matematika/i.test(subject) && /pecahan/i.test(content) && /senilai|setara/i.test(content), "Lipat dua kertas sama besar menjadi dua dan empat bagian sama luas. Arsir setengah lembar pertama dan dua perempat lembar kedua. Tanyakan apa yang terlihat ketika kedua arsiran ditumpuk.", "Tunjukkan bahwa membagi lagi setiap bagian menjadi dua mengubah pembilang dan penyebut, tetapi tidak mengubah luas arsiran. Bandingkan 1/2 dengan 2/3 untuk membahas mengapa menambah satu pada kedua bilangan tidak selalu mempertahankan nilai.", "gambarkan dua pecahan senilai lainnya dan buktikan kesetaraannya dengan model berukuran sama"],
    [/matematika/i.test(subject) && /pecahan/i.test(content), "Lipat dua kertas sama besar menjadi dua dan empat bagian sama luas. Tanyakan apa makna satu bagian pada masing-masing kertas.", "Arsir bagian pada dua model, lalu bandingkan dengan contoh yang bagiannya tidak sama besar.", "gambarkan pecahan lain dan jelaskan makna pembilang dan penyebutnya"],
    [/matematika/i.test(subject), "Tampilkan situasi berhitung atau gambar yang mewakili persoalan bab. Tanyakan apa yang diketahui dan apa yang dicari.", "Modelkan satu penyelesaian dari gambar ke simbol. Sisakan langkah terakhir untuk dibahas bersama.", "selesaikan soal sejenis dengan data berbeda dan periksa kewajaran hasilnya"],
    [practical && /pjok|jasmani|fikih|fiqih/i.test(subject), "Tanyakan kapan kegiatan ini dilakukan. Demonstrasikan perlahan, jelaskan alasan setiap langkah dan pastikan kondisi aman.", "Hentikan demonstrasi sebelum langkah penting. Ajak siswa memprediksi kelanjutannya dan mencoba dengan pendampingan.", "peragakan urutan yang benar dan terangkan alasan langkah penting"],
    [/qur|hadis|hadits/i.test(subject), "Tunjukkan kutipan dari buku acuan dan bacakan dengan tepat. Tanyakan kata yang telah dikenal dan jelaskan maknanya.", "Tandai penggalan kunci bersama, contohkan cara membacanya dan hubungkan dengan isi pesan.", "jelaskan pesan penggalan yang dipelajari dengan contoh yang sesuai"],
    [/bahasa|inggris|arab/i.test(subject), "Bacakan cuplikan atau dialog tentang topik bab. Tanyakan siapa yang berbicara dan apa maksudnya.", "Soroti ungkapan kunci dalam cuplikan. Susun satu contoh bersama lalu ubah konteksnya dan bahas perubahan makna.", "gunakan ungkapan atau informasi dari teks dalam contoh baru dan jelaskan maksudnya"],
    [/sejarah|ski/i.test(subject), "Tunjukkan dua peristiwa terkait pada garis waktu dan tanyakan urutannya. Jelaskan pelaku dan latar peristiwa.", "Baca sumber bersama, bedakan urutan waktu dari hubungan sebab akibat dengan menandai bukti.", "susun kembali peristiwa dan jelaskan kaitannya berdasarkan sumber"],
    [/\bipa[s]?\b|ilmu pengetahuan/i.test(subject), "Tunjukkan gambar fenomena yang dekat dengan siswa. Catat dugaan mereka lalu jelaskan hubungan antarkomponen.", "Bandingkan dua kondisi pada gambar atau data. Pisahkan hal yang diamati dari dugaan beserta alasannya.", "jelaskan fenomena serupa menggunakan bukti dari gambar atau data baru"],
    [/koding|artifisial/i.test(subject), "Uraikan satu kegiatan harian menjadi kartu instruksi dan tanyakan akibat bila satu instruksi berubah.", "Telusuri instruksi bersama, tandai bagian yang menghasilkan keluaran berbeda dan modelkan perbaikannya.", "prediksi hasil rangkaian baru dan jelaskan perbaikan yang diperlukan"],
    [/seni/i.test(subject), "Sajikan dua contoh karya. Tanyakan perbedaan yang terasa, lalu kenalkan unsur pembentuknya.", "Ubah satu unsur pada contoh bersama dan bandingkan efeknya dengan karya awal.", "tunjukkan pilihan unsur dalam karya lain dan jelaskan pengaruhnya"],
    [/akidah|akhlak|pancasila|fikih|fiqih/i.test(subject), "Ceritakan dilema sederhana di rumah atau sekolah. Tanyakan pilihan siswa lalu jelaskan prinsip yang mendasarinya.", "Bandingkan dua tindakan dalam cerita. Tunjukkan cara menimbang alasannya berdasarkan materi, bukan sekadar menebak jawaban benar.", "tentukan sikap pada kasus berbeda dan berikan alasan sesuai prinsip yang dipelajari"],
    [true, `Tampilkan satu contoh ${topic} dan satu bukan contoh. Gali pengalaman siswa dan terangkan ciri pembeda keduanya.`, "Kelompokkan contoh bersama berdasarkan ciri yang telah dijelaskan. Bahas satu kasus yang mudah tertukar.", "pilih contoh baru yang sesuai dan jelaskan ciri pembeda utamanya"]
  ];
  const [, explain, model, task] = Object.hasOwn(artsMethod, artType) ?
    [true, ...artsMethod[artType]] : methods.find(([match]) => match);
  const support = phase === "A" ? "Gunakan benda atau gambar dan terima jawaban lisan." : phase === "C" ? "Minta siswa membandingkan dua alasan dengan bukti." : "Minta siswa menjelaskan kembali dengan kata sendiri.";
  const feedback = `Periksa pemahaman: ${iktp || tpGlobal}. Beri umpan balik pada bagian yang keliru, lalu minta siswa memperbaiki dan menyebutkan hal yang kini dipahami.`;
  const application = `Berikan tantangan terkait ${topic}: ${task}.`;
  const rows = [
    ["p1-awal", "Mengenal konsep", `Kenalkan ${topic}${className ? ` di kelas ${className}` : ""}. Tujuan: ${tpGlobal}. ${explain} ${support} Tanyakan bagian yang masih membingungkan dan luruskan dengan contoh.`],
    ["p2-latihan", "Pendalaman terbimbing", `Dalami ${topic}. ${model} Tinjau alasan siswa dan contohkan koreksi bila perlu.`],
    ["p3-tugas", "Penerapan", `${application} Bahas dua jawaban yang berbeda dan telusuri letak perbedaannya.`],
    ["p4-umpan-balik", "Perbaikan", `Pilih satu kekeliruan yang muncul pada ${topic}. Bandingkan dengan contoh yang benar, lalu minta siswa menunjukkan perubahan yang diperlukan.`],
    ["p5-penguatan", "Penguatan", `Minta siswa menyusun tantangan sendiri tentang ${topic} dan saling menjelaskan penyelesaiannya berdasarkan indikator: ${iktp || tpGlobal}.`]
  ].slice(0, length - 1);
  if (length === 2) rows[0][2] += ` ${model}`;
  rows.at(-1)[2] += ` ${feedback}`;
  const stages = rows.map(([id, title, guide], i) => ({ id, label: `P${i + 1}: ${title}`, type: "Formatif", guide }));
  stages.push({ id: "sumatif-akhir", label: "Sumatif: Penguasaan Bab", type: "Sumatif", guide: `Siapkan tugas mandiri tentang ${topic}: ${task}. Evaluasi pencapaian TP: ${tpGlobal}. Dasarkan keputusan pada bukti: ${iktp || tpGlobal}.` });
  return stages;
}

function generatedStageRows(stages, saved) {
  // Provider IDs are draft-local. Keep the existing score keys for compatible columns.
  const compatible = saved?.length === stages.length && saved.every((row, i) => row.type === stages[i].type);
  return stages.map((stage, i) => ({ id: compatible ? saved[i].id : stage.id.trim(),
    label: stage.label.trim(), type: stage.type, guide: stage.guide.trim() }));
}

function validGeneratedStages(stages, count) {
  if (!Array.isArray(stages) || (count === null ? stages.length < 2 || stages.length > 4 : stages.length !== count)) return false;
  const ids = new Set();
  return stages.every((stage, index) => {
    if (![stage?.id, stage?.label, stage?.guide].every(value => typeof value === "string" && value.trim()) ||
        stage.type !== (index === stages.length - 1 ? "Sumatif" : "Formatif")) return false;
    const id = stage.id.trim();
    if (!/^[\w-]+$/.test(id) || ["avg", "__proto__", "constructor", "prototype"].includes(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  });
}

function validPlanAcademicYear(value) {
  return typeof value === "string" && value.trim() !== "" && value.trim() !== "-" && value.trim().length <= 20;
}

function cpVerificationNotice(sourceType, curriculum) {
  if (curriculum?.cp?.kind === "official_source_summary") return `Ringkasan CP Fase ${curriculum.phase} dari sumber resmi, bukan redaksi lengkap atau hasil AI.`;
  const warning = "CP belum diverifikasi terhadap dokumen kurikulum resmi.";
  if (sourceType === "none") return curriculum?.material?.kind === "curated_book" ? warning : `Draf berbasis pengetahuan model. ${warning}`;
  if (["library", "upload_pdf"].includes(sourceType)) return `PDF digunakan sebagai referensi materi, bukan verifikasi dokumen CP resmi. ${warning}`;
  return warning;
}

function artReferenceLines(art) {
  if (!art) return [];
  return [`Jenis seni: ${art.name}`, `Tema: ${art.themes.map(theme => theme.title).join(", ")}`,
    art.extra && `Tema tambahan: ${art.extra}`, art.warning].filter(Boolean);
}

function curriculumReferenceLines(plan) {
  const { cp, material, version, materialStatus } = plan.curriculum || {};
  const label = (source) => [source.title, source.year && `edisi ${source.year}`, source.isbn && `ISBN ${source.isbn}`, source.locator, source.pages && `hlm. ${source.pages}`, source.verification === "verified" && "sumber diperiksa"].filter(Boolean).join(" · ");
  return [
    ...artReferenceLines(plan.art),
    cp?.guide?.title && `Panduan: ${cp.guide.title}`,
    cp?.kind === "official_source_summary" && `Acuan CP: ${label(cp)}`,
    material?.kind === "curated_book" && `Acuan materi: ${label(material)}`,
    plan.sourceType === "none" && (materialStatus === "draft" || (cp && !material)) && "Materi belum tersedia dalam kurasi; TP/IKTP adalah draf berbasis pengetahuan model. Pembagian semester bukan pembagian resmi.",
    cp?.amendment,
    material?.semesterBasis,
    (["upload_pdf", "library"].includes(plan.sourceType)) && `Materi: PDF pilihan guru${plan.sourceTitle ? ` (${plan.sourceTitle})` : ""}. Tahun/halaman tidak diverifikasi.`,
    version && `Versi kurasi: ${version}`
  ].filter(Boolean);
}

function curriculumReferenceHtml(plan) {
  const { cp, material, bookCatalog } = plan.curriculum || {};
  const details = curriculumReferenceLines(plan).map(line => `<p>${escapeHtml(line)}</p>`).join("") +
    [[cp, "Buka redaksi CP resmi"], [{ url: cp?.amendmentUrl }, "Buka informasi perubahan CP"], [material, "Buka buku rujukan"], [{ url: material?.catalogUrl || bookCatalog }, "Buka katalog resmi"]].map(([source, label]) =>
      /^https:\/\/(?:min2sbb\.sch\.id|cms2025\.kemenag\.go\.id|kemenag\.go\.id|lampung\.kemenag\.go\.id|buku\.kemendikdasmen\.go\.id|bkpdm\.kemendikdasmen\.go\.id|repositori\.kemendikdasmen\.go\.id|kurikulum\.kemendikdasmen\.go\.id|bpmpbabel\.kemendikdasmen\.go\.id)\/[^\s]+$/.test(source?.url || "")
        ? `<p><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${label}</a></p>` : "").join("");
  return `<aside class="tp-reference"><p><strong>Referensi kurikulum</strong> · ${escapeHtml(cpVerificationNotice(plan.sourceType, plan.curriculum))}</p>${details ? `<details><summary><span>Lihat Selengkapnya</span><span>Tutup Detail</span></summary>${details}</details>` : ""}</aside>`;
}

function sameStagePeriod(left, right) {
  return ["classId", "subjectId", "semester", "academicYear"].every(key => left[key] === right[key]);
}

function validTpCpContent(plan, scope) {
  const expected = scope === "2 Semester" ? ["Semester 1", "Semester 2"] : [scope];
  if (!["Semester 1", "Semester 2", "2 Semester"].includes(scope) || typeof plan?.cp !== "string" || !plan.cp.trim() ||
      !Array.isArray(plan.items) || !plan.items.every(item => expected.includes(item?.semester) &&
        [item.chapterTitle, item.tp, item.iktp].every(value => typeof value === "string" && value.trim()))) return false;
  return plan.art ? plan.items.length > 0 : new Set(plan.items.map(item => item.semester)).size === expected.length;
}

export function renderPenilaian() {
  return `
    <section class="assessment-page" aria-labelledby="assessmentTitle">
      <header class="assessment-heading"><div><p class="page-eyebrow">AKADEMIK &amp; KEGIATAN</p><h1 id="assessmentTitle" class="page-title">Perangkat Ajar</h1><p class="page-description">Siapkan materi, catat nilai, lalu lihat rekap untuk RDM.</p></div></header>
      <div id="assessmentNotice" class="assessment-notice" role="status" aria-live="polite"></div>
      <div id="assessmentContent"></div>
      <section id="assessmentChapterEditor" class="assessment-full-editor" aria-labelledby="assessmentEditorTitle" hidden>
        <form id="assessmentChapterForm" class="master-dialog-form assessment-editor-form">
          <div class="master-dialog-header assessment-editor-heading"><div>
            <button class="assessment-back-button" type="button" data-assessment-action="cancel-editor">&larr; Kembali ke Daftar Bab</button>
            <p class="page-eyebrow">PERSIAPAN MATERI</p><h2 id="assessmentEditorTitle">Siapkan Bab &amp; Penilaian</h2><p>Lengkapi identitas bab dan susun kegiatan belajar serta penilaian.</p></div></div>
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
            <section class="assessment-stage-editor" aria-labelledby="assessmentStagesTitle">
              <p id="assessmentChapterArt" class="assessment-tip" hidden></p><div class="assessment-stage-editor-heading"><div><h3 id="assessmentStagesTitle">Panduan Mengajar &amp; Penilaian Harian</h3><p>Atur kegiatan dan penilaian per pertemuan, lalu tinjau sebelum menyimpan.</p></div><div class="assessment-stage-tools"><label class="assessment-session-field"><span>Jumlah Pertemuan</span><select id="assessmentStageSessionCount"><option value="auto" selected>Otomatis (sesuai bobot materi)</option><option value="2">2 Pertemuan (1 Formatif + 1 Sumatif)</option><option value="3">3 Pertemuan (2 Formatif + 1 Sumatif)</option><option value="4">4 Pertemuan (3 Formatif + 1 Sumatif)</option></select></label><button class="assessment-ai-button" type="button" data-assessment-action="generate-stages">Susun Otomatis dengan AI</button></div></div>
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
      <div id="tpGeneratorModal" class="tp-generator-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="tpGeneratorTitle"><section class="tp-generator-dialog"><header><div><p class="page-eyebrow">PERANGKAT AJAR</p><h2 id="tpGeneratorTitle">Buat TP/CP (AI)</h2><p id="tpGeneratorContext"></p></div><button type="button" data-tp-action="close" aria-label="Tutup">×</button></header><div class="tp-generator-body"><label>Kelas &amp; Mapel<input id="tpGeneratorIdentity" readonly></label><label>Cakupan<select id="tpSemester"><option value="Semester 1">Semester 1</option><option value="Semester 2">Semester 2</option><option value="2 Semester" selected>Semua Semester</option></select></label><fieldset id="tpArts" class="tp-arts" hidden>
        <legend>Jenis Seni (pilih minimal satu)</legend>
        <div id="tpArtTypes" class="tp-art-types"></div>
        <p id="tpArtsStatus" class="tp-generator-status" role="status"></p>
        <button type="button" id="tpArtsRetry" class="assessment-outline-button" hidden>Muat Ulang Jenis Seni</button>
      </fieldset><label>Sumber<select id="tpSource"><option value="none">Tanpa Buku</option><option value="library">Pustaka Digital</option><option value="upload_pdf">Upload PDF Lokal</option></select></label><p id="tpNoBookWarning" class="tp-no-book-warning" hidden>Perhatian: Tanpa file buku (PDF), hasil AI berpotensi tidak akurat atau melenceng dari buku pegangan Anda. Wajib periksa kembali sebelum disimpan.</p><div id="tpBookWrap" class="tp-book-wrap" hidden><label for="tpBookSearch">Pilih buku dari Pustaka Digital</label><input id="tpBookSearch" type="search" autocomplete="off" placeholder="Cari judul, kelas, mapel, atau jenis buku"><div id="tpBookOptions" class="tp-book-options" role="listbox" hidden></div><input id="tpBook" type="hidden"></div><label id="tpPdfWrap" hidden>File PDF<input id="tpPdf" type="file" accept="application/pdf,.pdf"></label><div id="tpArtSources" class="tp-art-sources" hidden></div><p id="tpPdfStatus" class="tp-generator-status"></p><label>Catatan / Prompt Tambahan Guru<textarea id="tpExtraPrompt" rows="3" placeholder="Opsional"></textarea></label><div class="tp-generator-status-row"><p id="tpGeneratorStatus" class="tp-generator-status" role="status"></p><button type="button" class="tp-regenerate-button" data-tp-action="regenerate" hidden>Generate Ulang</button></div><button type="button" class="assessment-primary-button" data-tp-action="submit">Hasilkan TP &amp; CP</button>
        <div id="tpGeneratorResult"></div></div>
        <footer id="tpGeneratorActions"><button type="button" class="master-secondary-button" data-tp-action="close">Cancel</button>
          <button type="button" class="assessment-ai-button" data-tp-action="save" disabled>Simpan</button></footer></section></div>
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
  const notificationContext = new URLSearchParams(location.hash.split("?")[1]);
  const initialClassId = notificationContext.get("kelas") || sessionStorage.getItem("assessment.initialClassId") || "";
  const initialSubjectId = notificationContext.get("mapel") || sessionStorage.getItem("assessment.initialSubjectId") || "";
  const initialChapterId = notificationContext.get("bab") || sessionStorage.getItem("assessment.initialChapterId") || "";
  if (initialTab) sessionStorage.removeItem("assessment.initialTab");
  sessionStorage.removeItem("assessment.initialClassId");
  sessionStorage.removeItem("assessment.initialSubjectId");
  sessionStorage.removeItem("assessment.initialChapterId");
  const state = {
    classes: [], subjects: [], students: [], assignments: [], chapters: [], scores: [], homeworks: [], books: [], plans: [], generatedPlan: null,
    academicYear: "-", semester: "-", tab: (notificationContext.get("tab") || initialTab) === "scores" ? "scores" : "chapters", classId: initialClassId, subjectId: initialSubjectId, chapterId: initialChapterId,
    busy: false, homeworkEditorOpen: false, homeworkId: "", homeworkStageId: "", dialogStageBaseline: [], editorSourceKey: "", editorSession: 0, chapterSaving: false, drawerPlanId: "", editingPlanId: "", selectedBookId: "", generatorBusy: false, planBusy: false, referenceChoices: new Map(),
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
    pinnedMeeting = null;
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
    if (scope === "Semester 1") return "Semester 1";
    return ""; // Never invent semester labels for legacy two-semester rows.
  }

  function plansForSelection(classId = state.classId, subjectId = state.subjectId) {
    const className = state.classes.find((item) => item.id === classId)?.name;
    const timestamp = (plan) => plan.updatedAt?.toMillis?.() || plan.createdAt?.toMillis?.() || 0;
    return state.plans.filter((plan) => plan.className === className && plan.subjectId === subjectId
      && (!plan.academicYear || plan.academicYear === state.academicYear || state.academicYear === "-"))
      .sort((a, b) => (a.academicYear === state.academicYear ? 0 : 1) - (b.academicYear === state.academicYear ? 0 : 1) || timestamp(b) - timestamp(a) || a.id.localeCompare(b.id));
  }

  function readReferenceChoice(key) {
    if (state.referenceChoices.has(key)) return state.referenceChoices.get(key);
    try { return localStorage.getItem(key); } catch { return ""; }
  }

  function writeReferenceChoice(key, value) {
    state.referenceChoices.set(key, value);
    try { localStorage.setItem(key, value); } catch { /* In-memory choice still works. */ }
  }

  function artGroups(classId, subjectId, plans) {
    const groups = new Map([["legacy", "Acuan lama dan bab manual"]]);
    for (const { art } of [...plans, ...state.chapters.filter(chapter => chapter.classId === classId &&
      chapter.subjectId === subjectId && (!chapter.academicYear || chapter.academicYear === state.academicYear))]) {
      if (art?.type) groups.set(art.type, art.name);
    }
    return groups;
  }

  function plansWithLinkedChapters(plans, classId, subjectId, semester) {
    const references = plans.flatMap(planReferences).filter(ref => ref.semester === semester);
    const linked = new Set(state.chapters.filter(chapter => chapter.classId === classId && chapter.subjectId === subjectId &&
      (!chapter.academicYear || chapter.academicYear === state.academicYear))
      .map(chapter => resolvePlanReference(references, chapter.planItemKey)?.plan.id));
    return plans.filter(plan => linked.has(plan.id));
  }

  function activeArtsGroup(classId, subjectId, plans) {
    if (!isArtsSubject(state.subjects.find(subject => subject.id === subjectId)?.name)) return "";
    const groups = artGroups(classId, subjectId, plans);
    const key = referenceChoiceKey(userUid, classId, subjectId, state.academicYear, "art");
    const preferred = readReferenceChoice(key);
    if (groups.has(preferred)) return preferred;
    const terms = [...semesterLabels].sort((a, b) => Number(b === state.semester) - Number(a === state.semester));
    for (const term of terms) {
      const oldPreference = readReferenceChoice(referenceChoiceKey(userUid, classId, subjectId, state.academicYear, term));
      const plan = plans.find(item => item.id === oldPreference);
      if (plan) return planArtGroup(plan);
    }
    for (const term of terms) {
      const [linked] = plansWithLinkedChapters(plans, classId, subjectId, term);
      if (linked) return planArtGroup(linked);
    }
    return plans.length ? planArtGroup(plans[0]) : [...groups.keys()][1] || "legacy";
  }

  function activeReferencePlan(semester, classId, subjectId, plans, artGroup) {
    const key = referenceChoiceKey(userUid, classId, subjectId, state.academicYear, semester);
    const preferred = artGroup ?
      readReferenceChoice(referenceChoiceKey(userUid, classId, subjectId, state.academicYear, semester, artGroup)) || readReferenceChoice(key) :
      readReferenceChoice(key);
    const eligible = artGroup ? plans.filter(plan => planArtGroup(plan) === artGroup) : plans;
    const active = activePlanId(eligible, semester, preferred, semesterForItem);
    if (!artGroup || !active || active === preferred || eligible.length < 2) return active;
    return plansWithLinkedChapters(eligible, classId, subjectId, semester)[0]?.id || active;
  }

  function preserveArtsReferences(classId, subjectId, artType) {
    const plans = plansForSelection(classId, subjectId);
    if (plans.length) {
      const group = activeArtsGroup(classId, subjectId, plans);
      writeReferenceChoice(referenceChoiceKey(userUid, classId, subjectId, state.academicYear, "art"), group);
    }
    for (const term of semesterLabels) {
      const previous = activeReferencePlan(term, classId, subjectId, plans, artType);
      if (previous) writeReferenceChoice(referenceChoiceKey(userUid, classId, subjectId, state.academicYear, term, artType), previous);
    }
  }

  function chapterEntries() {
    const references = savedPlanItems();
    const artGroup = activeArtsGroup(state.classId, state.subjectId, plansForSelection());
    const linked = new Set();
    const entries = state.chapters.filter((chapter) => chapter.classId === state.classId && chapter.subjectId === state.subjectId
      && (!chapter.academicYear || state.academicYear === "-" || chapter.academicYear === state.academicYear)).flatMap((chapter) => {
      const semester = semesterLabels[(semesterNumber(chapter.semester) || semesterNumber(state.semester) || 1) - 1];
      const reference = resolvePlanReference(references, chapter.planItemKey);
      if (chapter.planItemKey && !reference) return [];
      if (!reference && artGroup && planArtGroup(chapter) !== artGroup) return [];
      if (reference) linked.add(reference.key);
      return [{ chapter, reference, semester: reference?.semester || semester, order: reference?.order ?? chapter.order, title: reference ? numberedTitle(chapter.title, reference.order) : chapter.title, tp: chapter.tpText || reference?.item.tp }];
    });
    references.forEach((reference) => {
      if (linked.has(reference.key)) return;
      linked.add(reference.key);
      entries.push({ reference, semester: reference.semester, order: reference.order, title: numberedTitle(reference.item.chapterTitle, reference.order), tp: reference.item.tp });
    });
    return entries.sort(compareTeachingOrder);
  }

  function renderChapterPanel() {
    const plans = plansForSelection();
    const artGroup = activeArtsGroup(state.classId, state.subjectId, plans);
    const groups = artGroup && artGroups(state.classId, state.subjectId, plans);
    const entries = chapterEntries();
    const available = state.classId && state.subjectId && validClassSubject();
    const aiButton = `<button type="button" class="assessment-ai-button" data-assessment-action="generate-tp-cp">Buat TP/CP (AI)</button>`;
    const disabled = hasTeachingTp(entries) ? '' : 'disabled';
    const picker = groups?.size > 1 ? `<select class="assessment-art-picker" data-active-art aria-label="Jenis Seni untuk Perangkat Ajar">${[...groups].map(([id, name]) =>
      `<option value="${escapeHtml(id)}"${selectedOption(id, artGroup)}>${escapeHtml(id === "legacy" ? "Acuan lama" : name)}</option>`).join("")}</select>` : "";
    const addManual = '<button type="button" class="assessment-primary-button" data-assessment-action="add-chapter">+ Tambah Bab Manual</button>';
    const artManual = '<button type="button" class="assessment-primary-button assessment-art-manual" data-assessment-action="add-chapter" aria-label="Tambah Bab Manual"><span>+ Tambah Bab Manual</span><span aria-hidden="true">+ Bab Manual</span></button>';
    const downloads = `<div class="assessment-downloads${artGroup ? " assessment-downloads--art" : ""}${picker ? " assessment-downloads--art-picker" : ""}">
      ${artGroup ? picker : addManual}
      <div class="teaching-download">
        <button type="button" class="assessment-outline-button" data-assessment-action="toggle-download" aria-expanded="false" aria-controls="teachingFormats" ${disabled} title="Unduh DOCX atau PDF" aria-label="Unduh DOCX atau PDF"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg></button>
        <div class="teaching-options" id="teachingFormats" hidden>
          ${['docx', 'pdf'].map(format => `<button type="button" class="assessment-outline-button" data-assessment-action="download-teaching" data-format="${format}" ${disabled}>${format.toUpperCase()}</button>`).join('')}
        </div>
      </div>
      <button type="button" class="assessment-outline-button" data-assessment-action="submit-teaching" ${disabled}>Ajukan ke Pustaka Digital</button>
    </div>`;
    const summary = plans.length ? `<article class="assessment-plan-summary assessment-plan-saved">
      <div class="assessment-plan-copy"><span class="assessment-book-icon">${bookIcon}</span><div><h2>Acuan TP/CP</h2><small>${new Set(savedPlanItems().map(({ key }) => key)).size} Bab Aktif</small></div></div>
      <div class="assessment-plan-actions"><button type="button" class="assessment-outline-button" data-assessment-action="view-plan" aria-haspopup="dialog">Lihat / Edit TP/CP</button><details class="assessment-plan-menu"><summary aria-label="Opsi acuan TP/CP" title="Opsi acuan TP/CP">⋯</summary><div>${aiButton}</div></details></div>
    </article>` : !entries.length ? `<article class="assessment-plan-empty"><span class="assessment-book-icon">${bookIcon}</span><h2>Belum Ada Acuan TP/CP</h2><p>Buat draf TP/CP otomatis dari buku Pustaka Digital atau upload PDF, atau langsung tambah bab secara manual.</p><div class="assessment-plan-actions">${aiButton}</div></article>` : `<article class="assessment-plan-summary"><div class="assessment-plan-copy"><span class="assessment-book-icon">${bookIcon}</span><div><h2>Belum Ada Acuan TP/CP</h2><p>Tambahkan CP dan TP sebagai acuan untuk kelas dan mapel ini.</p></div></div><div class="assessment-plan-actions">${aiButton}</div></article>`;
    return `<section class="assessment-panel assessment-chapters-panel" role="tabpanel" aria-label="Bab &amp; TP/CP">
      <div class="assessment-class-bar">${renderFilter()}<span class="assessment-year">Tahun Ajaran ${escapeHtml(state.academicYear)}</span></div>
      ${available ? summary : '<p class="assessment-tip">Pilih kelas dan mata pelajaran yang memiliki penugasan untuk mulai menyusun TP/CP dan penilaian.</p>'}
      ${available || entries.length || picker ? `<section class="assessment-unified-list" aria-labelledby="assessmentChapterListTitle">
        <header${artGroup && available ? ' class="assessment-art-header"' : ""}><div><h2 id="assessmentChapterListTitle">Daftar Bab &amp; Penilaian</h2><p>Unduh acuan aktif dan bab manual tanpa nilai siswa.</p></div>
          ${artGroup && available ? artManual : ""}${available ? downloads : picker}</header>
        ${semesterLabels.map((semester, index) => {
          const chapters = entries.filter((entry) => entry.semester === semester && entry.reference);
          return chapters.length ? `<section class="assessment-chapter-group"><h3>${semester} (${index ? "Genap" : "Ganjil"})</h3><div class="assessment-chapter-list">${chapters.map(renderChapterCard).join("")}</div></section>` : "";
        }).join("")}
        ${entries.some(entry => !entry.reference) ? `<details class="assessment-chapter-group"><summary>Bab manual / tanpa tautan acuan (${entries.filter(entry => !entry.reference).length})</summary><div class="assessment-chapter-list">${entries.filter(entry => !entry.reference).map(renderChapterCard).join("")}</div></details>` : ""}
        ${entries.length ? "" : "<p>Daftar bab akan muncul setelah Anda membuat TP/CP atau menambahkan bab manual.</p>"}
      </section>` : ""}
    </section>`;
  }

  function renderChapterCard({ chapter, reference, semester, order, title, tp }) {
    const ready = Array.isArray(chapter?.stages) && chapter.stages.some((stage) => clean(stage.label));
    const id = escapeHtml(chapter?.id || "");
    return `<article class="assessment-chapter-card assessment-unified-card" data-term="${semesterNumber(semester)}">
      <div class="assessment-chapter-copy"><span class="assessment-chapter-order">${escapeHtml(order)}</span><div><h4>${escapeHtml(title)}</h4><p>${escapeHtml(tp || "TP belum diisi.")}</p></div></div>
      <div class="assessment-chapter-actions"><span class="assessment-chapter-status${ready ? " is-ready" : ""}">${ready ? "✓ Siap dinilai" : "Belum disiapkan"}</span><div>
        <button type="button" class="${ready ? "assessment-outline-button" : "assessment-primary-button"}" data-assessment-action="edit-chapter" data-id="${id}" data-source="${escapeHtml(reference?.key || "")}">${ready ? "Edit" : "Siapkan Penilaian"}</button>
        ${ready ? `<button type="button" class="assessment-outline-button is-danger" data-assessment-action="delete-chapter" data-id="${id}">Hapus</button>` : ""}
      </div></div>
    </article>`;
  }

  function renderPlanGroups(items, scope, planId = "", fixedSemester = false, selected = state.selectedPlanIndexes) {
    const groups = { "Semester 1": [], "Semester 2": [] };
    items.forEach((item, index) => (groups[semesterForItem(item, scope, index)] ||= []).push({ item, index }));
    return Object.entries(groups).map(([semester, entries]) => {
      if (!entries.length && (planId || fixedSemester || !items.length)) return "";
      const other = semester === "Semester 1" ? 2 : 1;
      return `<section class="tp-semester-group" data-term="${semesterNumber(semester)}" ${planId ? "" : `data-drop-semester="${semester}"`}><h4>${semester || "Semester belum ditetapkan"}</h4>
        ${entries.length ? "" : "<small>Letakkan bab di sini</small>"}
        ${entries.map(({ item, index }, position) => `<article class="tp-item-card" ${planId ? "" : `data-move-index="${index}"`}>
          ${planId ? "" : `<div class="tp-movers">
            <label class="tp-check"><input type="checkbox" data-tp-selection="${index}" ${selected.has(index) ? "checked" : ""}><span>Sertakan bab ${index + 1}</span></label>
            <span draggable="true" title="Seret bab" aria-hidden="true">⠿</span>
            <button type="button" data-move="up" aria-label="Naik" ${position ? "" : "disabled"}>↑</button>
            <button type="button" data-move="down" aria-label="Turun" ${position + 1 < entries.length ? "" : "disabled"}>↓</button>
            ${fixedSemester ? "" : `<select data-move="other" aria-label="Pindahkan bab ${index + 1}"><option value="" disabled selected>Pindahkan bab...</option><option value="Semester ${other}">Pindah ke Semester ${other}</option></select>`}</div>`}
          <div class="tp-item-display"><h5>${escapeHtml(numberedTitle(item.chapterTitle, index + 1))}</h5>${item.pages ? `<p>Hlm. ${escapeHtml(item.pages)}</p>` : ""}<p><strong>TP:</strong> ${escapeHtml(item.tp || "")}</p><p><strong>IKTP:</strong> ${escapeHtml(item.iktp || "")}</p></div>
          ${chapterEditor(item, index)}
          <div class="tp-item-actions">${planId ? `<button type="button" class="assessment-outline-button is-danger" data-drawer-action="delete-item" data-index="${index}">Hapus</button>` : `<button type="button" class="master-secondary-button" data-tp-action="edit-item" data-index="${index}">Edit</button>`}<button type="button" class="master-secondary-button" data-tp-action="copy" data-index="${index}" ${planId ? `data-plan-id="${escapeHtml(planId)}"` : ""}>Salin</button></div>
        </article>`).join("")}</section>`;
    }).join("");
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
      ${chapter ? `${students.length ? `<details class="bulk-panel">
        <summary>Input Nilai Sekaligus</summary>
        <fieldset class="score-bulk" ${state.busy ? "disabled" : ""}>
          <select aria-label="Pilih pertemuan">${stages.map((stage,i) => `<option value="${i}">P${i+1} · ${escapeHtml(stage.label)} · ${escapeHtml(stage.type)}</option>`).join("")}</select>
          <input class="assessment-score-input" type="number" min="0" max="100" step="0.01" required inputmode="decimal" placeholder="0–100" data-bulk-value aria-label="Nilai sekaligus">
          <label><input type="checkbox" data-bulk-all> Ganti semua</label>
          <button type="button" data-assessment-action="apply-scores">Terapkan</button>
        </fieldset><p class="assessment-tip score-bulk-status" role="status">Hanya nilai kosong yang diisi secara default.</p></details>` : ""}
      <div id="meetingHint" role="tooltip" popover="auto"></div>
      <div class="assessment-table-wrap"><table class="assessment-table"><thead><tr><th>No</th><th class="assessment-sticky-column">Nama Siswa</th>${stages.map((stage, index) => `<th scope="col">
        <button type="button" class="meeting-key" aria-expanded="false" aria-label="${escapeHtml(stage.type)} · Pertemuan ${index+1} · ${escapeHtml(stage.label)}">
          <strong>P${index+1}</strong><span class="assessment-stage-type assessment-stage-type--${stage.type === "Sumatif" ? "sumatif" : "formatif"}">${escapeHtml(stage.type)}</span>
        </button>
      </th>`).join("")}<th>Rata-rata Bab</th></tr></thead><tbody>${students.length ? students.map((student, index) => {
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
        <label class="assessment-stage-label-field"><span>Label pertemuan ${index + 1}</span><input type="text" data-stage-label maxlength="60" placeholder="P1: Membaca" value="${escapeHtml(stage.label)}" required></label>
        <label class="assessment-stage-type-field"><span>Jenis asesmen</span><select data-stage-type><option value="Formatif"${selectedOption(stage.type, "Formatif")}>Formatif</option><option value="Sumatif"${selectedOption(stage.type, "Sumatif")}>Sumatif</option></select></label>
        <button class="assessment-stage-remove" type="button" data-stage-action="remove" data-stage-index="${index}" aria-label="Hapus tahapan ${index + 1}">Hapus</button>
      </div>
      <label class="assessment-stage-guide-field"><span>Panduan guru (opsional)</span><textarea data-stage-guide rows="4" placeholder="Jelaskan kegiatan, contoh, cara memeriksa pemahaman, dan umpan balik.">${escapeHtml(stage.guide)}</textarea></label>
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

  function planReferences(plan) {
    return (plan.items || []).map((item, index) => planItemReference(plan, item, semesterForItem(item, plan.semesterScope, index), index));
  }

  function savedPlanItems(classId = state.classId, subjectId = state.subjectId) {
    const plans = plansForSelection(classId, subjectId);
    const group = activeArtsGroup(classId, subjectId, plans);
    const active = Object.fromEntries(semesterLabels.map(semester => [semester, activeReferencePlan(semester, classId, subjectId, plans, group)]));
    return plans.flatMap(plan => planReferences(plan).filter(ref => active[ref.semester] === plan.id));
  }

  function editorArt(classId, subjectId) {
    if (!isArtsSubject(state.subjects.find(item => item.id === subjectId)?.name)) return null;
    const chapterId = document.querySelector("#assessmentChapterId").value;
    const chapter = state.chapters.find(item => item.id === chapterId);
    const references = plansForSelection(classId, subjectId).flatMap(planReferences);
    const ref = resolvePlanReference(references, state.editorSourceKey);
    const art = ref?.plan.art;
    const theme = art?.themes.find(item => item.id === ref.item.materialId);
    return theme ? { type: art.type, name: art.name, theme, extra: art.extra || "" } : chapter?.art?.theme ? chapter.art : null;
  }

  function refreshEditorArt(classId, subjectId) {
    const art = editorArt(classId, subjectId) || state.editorManualArt?.art;
    const detail = document.querySelector("#assessmentChapterArt");
    detail.hidden = !art;
    detail.textContent = art ? [art.name, art.theme?.title, art.extra].filter(Boolean).join(" · ") : "";
  }

  function refreshEditorSources(classId, subjectId) {
    lockLinkedFields();
    refreshEditorArt(classId, subjectId);
    const choices = savedPlanItems(classId, subjectId).sort(compareTeachingOrder);
    const select = document.querySelector("#assessmentChapterTitlePlan");
    document.querySelector("#assessmentChapterSourceField").hidden = !choices.length;
    select.innerHTML = `<option value="">Isi identitas secara manual</option>${choices.map(({ item, key, semester, order }) => `<option value="${escapeHtml(key)}">${semester} · ${escapeHtml(numberedTitle(item.chapterTitle, order))}</option>`).join("")}`;
    select.value = choices.some(({ key }) => key === state.editorSourceKey) ? state.editorSourceKey : "";
    select.disabled = Boolean(document.querySelector('#assessmentChapterId').value && state.editorSourceKey);
  }

  function lockLinkedFields() {
    document.querySelector('#assessmentChapterOrder').readOnly = Boolean(state.editorSourceKey);
    document.querySelector('#assessmentChapterSemester').disabled = Boolean(state.editorSourceKey);
  }

  function openChapterEditor(chapter = null, reference = null) {
    if (!state.classId || !state.subjectId) return setNotice("Pilih kelas dan mapel terlebih dahulu.", true);
    state.editorSession += 1;
    state.editorAcademicYear = clean(chapter?.academicYear || state.academicYear);
    state.generatedStageContext = null;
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
    const classId = classSelect.value;
    const subjectId = subjectSelect.value;
    let manualArt = chapter?.art?.theme ? null : chapter?.art;
    if (!chapter && !reference && isArtsSubject(state.subjects.find(item => item.id === subjectId)?.name)) {
      const plans = plansForSelection(classId, subjectId);
      const group = activeArtsGroup(classId, subjectId, plans);
      if (group && group !== "legacy") manualArt = { type: group, name: artGroups(classId, subjectId, plans).get(group) };
    }
    state.editorManualArt = manualArt ? { classId, subjectId, art: manualArt } : null;
    classSelect.disabled = subjectSelect.disabled = Boolean(chapter || reference || manualArt);
    document.querySelector("#assessmentChapterSemester").value = reference?.semester || semesterLabels[(semesterNumber(chapter?.semester) || semesterNumber(state.semester) || 1) - 1];
    document.querySelector("#assessmentStageSessionCount").value = "auto";
    const usedOrders = chapterEntries().map(({ order }) => Number(order) || 0);
    const order = reference?.order || chapter?.order || Math.max(0, ...usedOrders) + 1;
    document.querySelector("#assessmentChapterOrder").value = order;
    document.querySelector("#assessmentChapterTitle").value = chapter?.title || reference?.item.chapterTitle || (reference ? `Bab ${order}` : "");
    const legacyCombinedTp = reference && [reference.item.tp, reference.item.iktp].filter(Boolean).join("\n");
    document.querySelector("#assessmentChapterTp").value = chapter?.tpText && chapter.tpText !== legacyCombinedTp ? chapter.tpText : reference?.item.tp || chapter?.tpText || "";
    document.querySelector("#assessmentChapterIktp").value = chapter?.iktpText ?? reference?.item.iktp ?? "";
    refreshEditorSources(classSelect.value, subjectSelect.value);
    const stages = chapter ? stagesForChapter(chapter) : [];
    state.savedStageColumns = stages;
    setBusy(editor.querySelector('[data-assessment-action="generate-stages"]'), false);
    renderStageEditorRows(stages);
    state.dialogStageBaseline = readStageEditorRows();
    editor.hidden = false;
    content.hidden = true;
    setNotice("");
    editor.scrollTop = 0;
    editor.querySelector('.assessment-back-button').focus({ preventScroll: true });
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
    if (planResult.status === "fulfilled") state.plans = planResult.value.docs
      .filter(snapshot => !snapshot.id.startsWith('tp_library_')) // Never use submitted copies as teaching references.
      .map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
    else console.warn("Koleksi teachingPlans belum diizinkan oleh Firestore Rules.", planResult.reason);
    const academic = academicSnap.exists() ? academicSnap.data() : {};
    state.academicYear = academic.academicYear || "-";
    state.semester = academic.semester || "-";
    const school = schoolSnap.exists() ? schoolSnap.data() : {};
    state.configuredSchoolName = school.name || "";
    state.configuredSchoolLogo = school.schoolLogoDataUrl || "";
    state.schoolName = school.name || state.schoolName;
    state.headmasterName = clean(school.headmasterName || school.principalName);
    state.schoolAddress = school.address || "";
    state.schoolLogo = school.schoolLogoDataUrl || state.schoolLogo;
    const system = systemSnap.exists() ? systemSnap.data() : {};
    state.appName = typeof system.appName === "string" && system.appName.trim() ? system.appName.trim() : "WONG MIT";
    renderTabs();
    setNotice("");
  }

  let pinnedMeeting = null;
  let holdTimer;
  let held = null;
  let closingMeeting = false;
  function showMeeting(button, pin) {
    const hint = content.querySelector("#meetingHint");
    if (!hint || !button.isConnected) return;
    hint.hidePopover();
    pinnedMeeting?.setAttribute("aria-expanded", "false");
    pinnedMeeting = pin ? button : null;
    hint.textContent = button.getAttribute("aria-label");
    hint.showPopover();
    button.setAttribute("aria-expanded", "true");
    const box = button.getBoundingClientRect();
    const center = box.left + box.width / 2;
    const left = Math.max(8, Math.min(center - hint.offsetWidth / 2, innerWidth - hint.offsetWidth - 8));
    const below = box.top < hint.offsetHeight + 16;
    hint.classList.toggle("below", below);
    hint.style.left = left + "px";
    hint.style.top = (below ? box.bottom + 10 : box.top - hint.offsetHeight - 10) + "px";
    hint.style.setProperty("--arrow", (center - left) + "px");
    hint.onbeforetoggle = event => {
      if (event.newState === "closed") {
        button.setAttribute("aria-expanded", "false");
        pinnedMeeting = null;
      }
    };
  }
  content.addEventListener("pointerover", event => {
    const key = event.target.closest(".meeting-key");
    if (key && event.pointerType === "mouse" && !pinnedMeeting && !key.contains(event.relatedTarget)) showMeeting(key, false);
  });
  content.addEventListener("pointerout", event => {
    const key = event.target.closest(".meeting-key");
    if (key && !key.contains(event.relatedTarget) && !pinnedMeeting) content.querySelector("#meetingHint")?.hidePopover();
  });
  content.addEventListener("pointerdown", event => {
    clearTimeout(holdTimer);
    const key = event.target.closest(".meeting-key");
    if (!key) return;
    held = null;
    closingMeeting = pinnedMeeting === key;
    if (event.pointerType !== "mouse") holdTimer = setTimeout(() => {
      held = key;
      showMeeting(key, true);
    }, 450);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
    content.addEventListener(type, () => clearTimeout(holdTimer));
  }
  content.addEventListener("contextmenu", event => {
    if (event.target.closest(".meeting-key")) event.preventDefault();
  });
  function applyScoreColumn(button) {
    if (state.busy) return;
    const controls = button.closest("fieldset");
    const input = controls.querySelector("[data-bulk-value]");
    const replace = controls.querySelector("[data-bulk-all]");
    if (!input.reportValidity()) return;
    const select = controls.querySelector("select");
    const label = select.selectedOptions[0].textContent;
    if (replace.checked && !window.confirm(`Ganti seluruh nilai kolom “${label}” menjadi ${input.value}, termasuk nilai 0?`)) return;
    let count = 0;
    for (const cell of content.querySelectorAll(`[data-score-student][data-score-stage-index="${select.value}"]`)) {
      if (!replace.checked && (cell.value !== "" || cell.validity.badInput)) continue;
      cell.value = input.value;
      updateScoreAverage(cell.closest("tr"));
      count++;
    }
    replace.checked = false;
    content.querySelector(".score-bulk-status").textContent = count
      ? `${label}: ${count} nilai diterapkan. Klik Simpan Nilai untuk menyimpan.`
      : `${label}: tidak ada nilai kosong di kolom ini.`;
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
  const arts = document.querySelector("#tpArts");
  const artTypes = document.querySelector("#tpArtTypes");
  const artSources = document.querySelector("#tpArtSources");
  const artsStatus = document.querySelector("#tpArtsStatus");
  const artsRetry = document.querySelector("#tpArtsRetry");
  const artsCatalogs = new Map();
  let artsOptions = [];
  let artsPending;
  let artsRestore;

  const checkedArtTypes = () => [...artTypes.querySelectorAll("input:checked")].map(input => input.value);

  function refreshGeneratorSources() {
    const source = sourceSelect.value;
    const selected = checkedArtTypes();
    document.querySelector("#tpBookWrap").hidden = !arts.hidden || source !== "library";
    document.querySelector("#tpPdfWrap").hidden = !arts.hidden || source !== "upload_pdf";
    document.querySelector("#tpNoBookWarning").hidden = source !== "none";
    document.querySelector("#tpPdfStatus").textContent = "";
    artSources.hidden = arts.hidden || source === "none" || !selected.length;
    for (const group of artSources.querySelectorAll("[data-art-source]")) {
      group.hidden = !selected.includes(group.dataset.artSource);
      group.querySelector("[data-art-book-field]").hidden = source !== "library";
      group.querySelector("[data-art-pdf-field]").hidden = source !== "upload_pdf";
    }
  }

  function loadArtsOptions(plan = null) {
    const identity = state.generatorIdentity;
    arts.hidden = !isArtsSubject(identity.subjectName);
    artsRestore = plan;
    artsOptions = [];
    artTypes.innerHTML = "";
    artSources.innerHTML = "";
    artsRetry.hidden = true;
    artsStatus.textContent = "";
    if (arts.hidden) return Promise.resolve();
    const cacheKey = `${identity.grade}:${identity.phase}`;
    artsStatus.textContent = "Memuat acuan seni…";
    return (async () => {
      try {
        let options = artsCatalogs.get(cacheKey);
        if (!options) {
          const result = await requestAssessmentAI({ ...identity, action: "get_arts_curriculum" }, userUid);
          if (result?.ok !== true || !Array.isArray(result.arts) || result.arts.length !== 4) {
            throw new Error(result?.error || "Katalog seni belum tersedia di AI Bridge.");
          }
          options = result.arts;
          artsCatalogs.set(cacheKey, options);
        }
        if (identity !== state.generatorIdentity || generator.hidden) return;
        artsOptions = options;
        artTypes.innerHTML = options.map(({ id, name }) => `<label class="tp-check"><input type="checkbox" value="${escapeHtml(id)}" ${plan?.art?.type === id ? "checked" : ""}><span>${escapeHtml(name)}</span></label>`).join("");
        artSources.innerHTML = options.map(({ id, name }) => {
          const selectedBook = plan?.art?.type === id ? plan.curriculum?.material?.catalogId : "";
          const books = state.books.filter(book => matchingArtsPdf(book.title, id));
          return `<div data-art-source="${escapeHtml(id)}">
            <label data-art-book-field>Buku untuk ${escapeHtml(name)}<select data-art-book>
              <option value="">Pilih buku Pustaka Digital</option>
              ${books.map(book => `<option value="${escapeHtml(book.id)}"${selectedOption(book.id, selectedBook)}>${escapeHtml([book.title, book.grade].filter(Boolean).join(" · "))}</option>`).join("")}
            </select></label>
            <label data-art-pdf-field>PDF lokal untuk ${escapeHtml(name)}<input data-art-pdf type="file" accept="application/pdf,.pdf"></label>
          </div>`;
        }).join("");
        artsStatus.textContent = `Acuan CP Fase ${identity.phase} · BSKAP 046/H/KR/2025`;
        refreshGeneratorSources();
      } catch (error) {
        if (identity !== state.generatorIdentity) return;
        artsStatus.textContent = error.message || "Acuan seni belum tersedia.";
        artsRetry.hidden = false;
      }
    })();
  }

  artsRetry.addEventListener("click", () => { artsPending = loadArtsOptions(artsRestore); });
  artTypes.addEventListener("change", refreshGeneratorSources);
  const confirmModal = document.querySelector("#tpConfirmModal");
  const toast = document.querySelector("#tpToast");
  const selectedClassForPlan = () => state.classes.find((item) => item.id === state.classId) || null;
  const selectedSubjectForPlan = () => state.subjects.find((item) => item.id === state.subjectId) || null;
  const classNameForPlan = () => selectedClassForPlan()?.name || "";
  const subjectNameForPlan = () => selectedSubjectForPlan()?.name || "";
  const academicContextForPlan = () => {
    const selectedClass = selectedClassForPlan();
    const className = clean(selectedClass?.name);
    const grade = gradeFromClassName(className);
    return {
      classId: clean(selectedClass?.id),
      className,
      grade,
      phase: phaseFromGrade(grade)
    };
  };
  const validClassSubject = (classId = state.classId, subjectId = state.subjectId) => state.assignments.some((item) => item.classId === classId && item.subjectId === subjectId && (item.status || "Aktif") === "Aktif");
  const classSubjectWarning = () => `Mapel ${subjectNameForPlan()} tidak ada di kelas ${classNameForPlan()}. Pilih kelas dan mapel yang sesuai.`;
  const generatorContextError = () => {
    const context = academicContextForPlan();
    if (!context.classId || !context.className || context.className.length > 120) return "Kelas terpilih tidak valid.";
    if (!context.grade || !context.phase) return `Nama kelas “${context.className}” tidak dapat dipetakan ke kelas MI 1–6. Pilih kelas dengan nomor 1 sampai 6.`;
    if (!clean(selectedSubjectForPlan()?.id) || !clean(subjectNameForPlan()) || clean(subjectNameForPlan()).length > 50) return "Mata pelajaran terpilih tidak valid.";
    if (!validPlanAcademicYear(state.academicYear)) return "Tahun ajaran belum tersedia atau tidak valid. Periksa Pengaturan Akademik.";
    return "";
  };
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
  // All reads precede writes. Re-read links and scores on every transaction retry.
  async function syncLinkedOrder(tx, saved, items, classId) {
    const refs = planReferences(saved);
    const { subjectId, academicYear } = saved;
    const candidates = new Map();
    const fail = () => { throw new Error('Tautan bab berubah atau ambigu. Periksa acuan dan muat ulang.'); };
    const inScope = ch => ch.classId === classId && ch.subjectId === subjectId && (!ch.academicYear || ch.academicYear === academicYear);
    const add = (id, ref, next) => {
      if (candidates.has(id) && candidates.get(id).ref.key !== ref.key) fail();
      candidates.set(id, { ref, next });
    };
    await Promise.all(refs.map(async ref => {
      const index = items.findIndex(item => identityOfItem(item, item.semester) === ref.identity);
      if (index < 0) fail();
      const next = { order: String(index + 1), semester: items[index].semester };
      const crossing = ref.semester !== next.semester;
      if (!crossing && index + 1 === ref.order) return;
      const keys = [ref.key, ...ref.legacyKeys];
      for (const ch of state.chapters.filter(inScope)) {
        if (ch.planItemKey && keys.includes(ch.planItemKey)) {
          if (resolvePlanReference(refs, ch.planItemKey)?.key !== ref.key) fail();
          add(ch.id, ref, next);
        } else if (crossing && !ch.planItemKey && chapterTitleKey(ch.title) === chapterTitleKey(ref.item.chapterTitle) &&
            (!semesterNumber(ch.semester) || semesterLabels[semesterNumber(ch.semester) - 1] === ref.semester)) fail();
      }
      if (crossing) await Promise.all(keys.map(async key => {
        add(await stableAssessmentId('ch_', [classId, subjectId, academicYear, key]), ref, next);
      }));
    }));
    const updates = await Promise.all([...candidates].map(async ([id, { ref, next }]) => {
      const target = doc(db, 'assessmentChapters', id);
      const crossing = ref.semester !== next.semester;
      const ids = new Set([idForScore(classId, subjectId, id), ...state.scores.filter(s => s.chapterId === id && inScope(s)).map(s => s.id)]);
      const [snap, ...scores] = await Promise.all([tx.get(target), ...(crossing ? [...ids].map(key => tx.get(doc(db, 'assessmentScores', key))) : [])]);
      if (scores.some(score => score.exists() && Object.keys(score.data().scores || {}).length)) {
        throw new Error('Bab memiliki data nilai siswa. Perpindahan antarsemester diblokir.');
      }
      if (!snap.exists()) return null;
      const ch = snap.data();
      if (!inScope(ch) || resolvePlanReference(refs, ch.planItemKey)?.key !== ref.key ||
          (crossing && semesterNumber(ch.semester) && semesterLabels[semesterNumber(ch.semester) - 1] !== ref.semester)) fail();
      return { target, id, patch: crossing ? next : { order: next.order } };
    }));
    return updates.filter(Boolean).map(({ target, id, patch }) => {
      tx.update(target, patch);
      return { id, ...patch };
    });
  }

  async function removePlanItem(planId, index) {
    const plan = state.plans.find(item => item.id === planId);
    const item = plan?.items?.[index];
    if (!item || state.planBusy) return;
    state.planBusy = true;
    try {
      const { semester, identity, key, legacyKeys } = planReferences(plan)[index];
      const keys = [key, ...legacyKeys];
      const classId = state.classId;
      const year = plan.academicYear || state.academicYear;
      const linked = state.chapters.filter(chapter => chapter.classId === classId && chapter.subjectId === plan.subjectId &&
        (!chapter.academicYear || year === "-" || chapter.academicYear === year) &&
        (chapter.planItemKey ? keys.includes(chapter.planItemKey) :
          (!semesterNumber(chapter.semester) || semesterLabels[semesterNumber(chapter.semester) - 1] === semester) &&
          chapterTitleKey(chapter.title) === chapterTitleKey(item.chapterTitle)));
      if (!window.confirm(`Hapus “${item.chapterTitle}” dari acuan ini? Bab penilaian dan nilainya tidak akan dihapus.`)) return;
      const planRef = doc(db, "teachingPlans", planId);
      // Check all plausible legacy links when deleting, even if the UI cannot choose a unique chapter.
      const canonicalChapters = await Promise.all(keys.map(candidate => stableAssessmentId("ch_", [classId, plan.subjectId, year, candidate])));
      const scoreIds = [...new Set([...linked.map(chapter => chapter.id), ...canonicalChapters].map(id => idForScore(classId, plan.subjectId, id)))];
      const data = await runTransaction(db, async tx => {
        const current = await tx.get(planRef);
        if (!current.exists()) throw new Error("Acuan sudah tidak tersedia.");
        for (const id of scoreIds) {
          const score = await tx.get(doc(db, "assessmentScores", id));
          if (score.exists() && Object.keys(score.data().scores || {}).length) throw new Error("Bab memiliki data nilai siswa. Penghapusan diblokir.");
        }
        const saved = current.data();
        const items = (saved.items || []).map((row, i) => ({ row, semester: semesterForItem(row, saved.semesterScope, i) }))
          .filter(entry => identityOfItem(entry.row, entry.semester) !== identity).map(entry => ({ ...entry.row, semester: entry.semester }));
        const patch = { items, updatedAt: serverTimestamp(), libraryStatus: saved.libraryStatus === "approved" ? "pending" : (saved.libraryStatus || "none") };
        if (saved.art) patch.art = { ...saved.art, themes: saved.art.themes.filter(theme => items.some(item => item.materialId === theme.id)),
          warning: "Tema pada acuan berubah. Tinjau kembali elemen CP yang masih perlu dicakup." };
        tx.update(planRef, patch);
        return patch;
      });
      state.plans = state.plans.map(row => row.id === planId ? { ...row, ...data } : row);
      renderTabs(); drawPlanDrawer(); notify("Bab dihapus dari acuan. Data penilaian tidak diubah.");
    } catch (error) { window.alert(error.message || "Bab tidak dapat dihapus."); }
    finally { state.planBusy = false; }
  }

  function drawPlanDrawer() {
    const plans = plansForSelection();
    const classId = state.classId, subjectId = state.subjectId;
    const group = activeArtsGroup(classId, subjectId, plans);
    const activePlans = group ? plans.filter(plan => planArtGroup(plan) === group) : plans;
    const plan = plans.find((item) => item.id === state.drawerPlanId) || activePlans[0] || plans[0];
    if (!plan) return;
    state.drawerPlanId = plan.id;
    document.querySelector("#assessmentPlanDrawerTitle").textContent = `Acuan TP/CP · ${classNameForPlan()} ${subjectNameForPlan()}`;
    document.querySelector("#assessmentPlanDrawerYear").textContent = `Tahun Ajaran ${state.academicYear}`;
    document.querySelector("#assessmentPlanDrawerBody").innerHTML = `<label class="assessment-drawer-select">Pilih acuan<select data-drawer-plan>${plans.map(item => `<option value="${escapeHtml(item.id)}"${selectedOption(item.id, plan.id)}>${escapeHtml(sourcePlanLabel(item))}</option>`).join("")}</select></label>
      ${plans.length ? `<div class="assessment-filters tp-active-references">${semesterLabels.map(semester => {
        const options = activePlans.filter(plan => activePlanId([plan], semester, "", semesterForItem));
        const selected = activeReferencePlan(semester, classId, subjectId, plans, group);
        return `<label><span>Acuan aktif ${semester}</span><select data-active-reference="${semester}" ${options.length ? "" : "disabled"}>${options.length ? options.map(plan => `<option value="${escapeHtml(plan.id)}"${selectedOption(plan.id, selected)}>${escapeHtml(sourcePlanLabel(plan))}</option>`).join("") : '<option>Belum ada acuan</option>'}</select></label>`;
      }).join("")}</div>` : ""}
      ${group ? `<p class="assessment-tip">Jenis seni acuan aktif · ${escapeHtml(artGroups(classId, subjectId, plans).get(group))}</p>` : ""}
      <p class="assessment-tip">Pilihan berlaku di browser ini. Input Nilai dan Rekap tetap menampilkan seluruh penilaian.</p>
      ${curriculumReferenceHtml(plan)}<section class="assessment-drawer-cp"><h3>Capaian Pembelajaran (CP)</h3><p>${escapeHtml(plan.cp || "Belum diisi.").replace(/\n/g, "<br>")}</p></section>
      ${!plan.items?.length ? "<p>Tidak ada bab tersimpan pada acuan ini.</p>" : ""}
      ${renderPlanGroups(plan.items || [], plan.semesterScope, plan.id)}`;
  }
  function changeActiveReference(target) {
    const reference = target.closest("[data-active-reference]");
    if (!reference) return false;
    const semester = reference.dataset.activeReference;
    const group = activeArtsGroup(state.classId, state.subjectId, plansForSelection());
    writeReferenceChoice(referenceChoiceKey(userUid, state.classId, state.subjectId, state.academicYear, semester, group), reference.value);
    renderTabs();
    drawPlanDrawer();
    drawer.querySelector(`[data-active-reference="${semester}"]`)?.focus();
    return true;
  }
  drawer.addEventListener("change", (event) => {
    if (changeActiveReference(event.target)) return;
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
    const control = event.target.closest("[data-drawer-action]");
    const action = control?.dataset.drawerAction;
    if (state.planBusy) return;
    if (action === "close" || event.target === drawer) { drawer.close(); return; }
    if (action === "delete-item") { await removePlanItem(state.drawerPlanId, Number(control.dataset.index)); return; }
    if (action === "edit" || action === "regenerate") {
      const plan = plansForSelection().find((item) => item.id === state.drawerPlanId);
      if (!plan) return;
      drawer.close();
      if (openGenerator(plan) && action === "regenerate") {
        generatorStatus.textContent = "Memulai penyusunan ulang TP/CP…";
        const identity = state.generatorIdentity;
        void artsPending.then(() => {
          if (!generator.hidden && identity === state.generatorIdentity &&
              (arts.hidden || (plan.art && sourceSelect.value !== "upload_pdf" && checkedArtTypes().length))) {
            generator.querySelector('[data-tp-action="regenerate"]').click();
          } else if (identity === state.generatorIdentity && !arts.hidden) {
            generatorStatus.textContent = "Periksa jenis seni dan sumber, lalu klik Generate Ulang.";
          }
        });
      }
    }
  });
  const setBusy = (button, busy, label = "Memproses…") => {
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent.trim();
    button.disabled = busy;
    button.classList.toggle("is-loading", busy);
    button.textContent = busy ? label : button.dataset.idleLabel;
  };
  function previewContext(target) {
    const panel = target?.closest?.("[data-art-result]");
    const artType = panel?.dataset?.artResult;
    if (artType) return { ...state.artDrafts.get(artType), artType, root: panel };
    return { plan: state.generatedPlan, selected: state.selectedPlanIndexes, orderDirty: state.orderDirty, root: generatorResult };
  }

  function updatePlanField(plan, field, index, value) {
    if (!plan) return;
    if (field === "cp" && plan.curriculum?.cp?.kind === "official_source_summary") return;
    if (field === "chapterTitle" && plan.items[index]?.materialId) return;
    if (field === "cp") plan.cp = value;
    else if (plan.items[index]) plan.items[index][field] = value;
  }

  function refreshPreviewSelection(root, button, plan, selected) {
    const total = plan?.items?.length || 0;
    const count = selected?.size || 0;
    const all = root.querySelector("[data-tp-select-all]");
    if (all) { all.checked = total > 0 && count === total; all.indeterminate = count > 0 && count < total; all.disabled = !total; }
    const status = root.querySelector("[data-tp-selection-count]");
    if (status) status.textContent = `${count} dari ${total} bab dipilih`;
    if (button) button.disabled = state.generatorBusy || !count;
  }

  function refreshPlanSelection() {
    const footer = generator.querySelector('#tpGeneratorActions [data-tp-action="save"]');
    if (footer) {
      footer.hidden = Boolean(state.artDrafts?.size || state.artFailures?.size);
      if (!footer.hidden) refreshPreviewSelection(generatorResult, footer, state.generatedPlan, state.selectedPlanIndexes);
    }
    for (const panel of generatorResult.querySelectorAll("[data-art-result]")) {
      const draft = state.artDrafts.get(panel.dataset.artResult);
      const review = panel.querySelector("[data-art-review]");
      if (review) review.disabled = state.generatorBusy;
      if (draft) refreshPreviewSelection(panel, panel.querySelector('[data-tp-action="save"]'), draft.plan, draft.selected);
    }
  }

  function newPlanDraft(plan) {
    const draft = structuredClone(plan);
    draft.items = (draft.items || []).map((item, index) => {
      const semester = semesterForItem(item, draft.semesterScope, index);
      return { ...item, semester, referenceIdentity: identityOfItem(item, semester), sourceOrder: item.sourceOrder || index + 1 };
    });
    return { plan: draft, selected: new Set(draft.items.map((_, index) => index)), orderDirty: false };
  }

  function renderPlanPreview(plan, selected) {
    const sourceLabel = { none: "Tanpa Buku", library: "PDF Pustaka Digital", upload_pdf: "PDF Lokal" }[plan.sourceType];
    const phase = plan.phase || phaseFromGrade(gradeFromClassName(plan.className));
    const fixedCp = plan.curriculum?.cp?.kind === "official_source_summary";
    return `<section class="tp-result">
      <p><strong>Konteks hasil:</strong> ${escapeHtml([plan.className, phase && `Fase ${phase}`, plan.art?.name || plan.subjectName, plan.semesterScope, plan.academicYear].filter(Boolean).join(" · "))}</p>
      ${sourceLabel ? `<p><strong>Sumber hasil:</strong> ${escapeHtml([sourceLabel, plan.sourceTitle].filter(Boolean).join(" · "))}</p>` : ""}
      ${plan.art ? `<p class="tp-no-book-warning">${escapeHtml(plan.art.warning)}</p>` : ""}
      ${curriculumReferenceHtml(plan)}
      ${plan.aiNotes ? `<article><h3>Catatan AI (hanya di preview)</h3><p>${escapeHtml(plan.aiNotes)}</p></article>` : ""}
      <h3>Capaian Pembelajaran (CP) ${fixedCp ? "" : '<button type="button" class="master-secondary-button" data-tp-action="edit-cp">Edit</button>'}</h3><p class="tp-cp-display">${escapeHtml(plan.cp || "").replace(/\n/g, "<br>")}</p>${fixedCp ? "" : `<textarea class="tp-cp-editor" data-plan-field="cp" hidden>${escapeHtml(plan.cp || "")}</textarea>`}<h3>Tujuan Pembelajaran (TP) &amp; IKTP</h3><div class="tp-selection"><label class="tp-check"><input type="checkbox" data-tp-select-all checked><span>Centang Semua</span></label><span data-tp-selection-count role="status"></span></div>${renderPlanGroups(plan.items || [], plan.semesterScope, "", Boolean(plan.art), selected)}</section>`;
  }

  function showGeneratedPlan(plan) {
    const draft = newPlanDraft(plan);
    state.generatedPlan = draft.plan;
    state.selectedPlanIndexes = draft.selected;
    state.orderDirty = false;
    generatorResult.innerHTML = renderPlanPreview(draft.plan, draft.selected);
    showRegenerate();
    refreshPlanSelection();
  }

  function showRegenerate() {
    generator.querySelector('[data-tp-action="submit"]').hidden = true;
    generator.querySelector('[data-tp-action="regenerate"]').hidden = false;
  }

  function renderArtsPanel(type) {
    const draft = state.artDrafts.get(type);
    const failure = state.artFailures.get(type);
    const panel = generatorResult.querySelector(`[data-art-result="${type}"]`);
    const name = draft?.plan.art.name || failure.name;
    const open = panel?.open || failure || (!panel && state.artDrafts.size === 1);
    const markup = `<details class="tp-art-result" data-art-result="${escapeHtml(type)}" ${open ? "open" : ""}>
      <summary><strong>${escapeHtml(name)}</strong><span>${failure ? (draft ? "Generate ulang gagal" : "Gagal") : `${draft.plan.items.length} bab`}</span></summary>
      ${failure ? `<div class="tp-art-result-error"><p class="tp-no-book-warning" role="status">${escapeHtml(failure.message)}</p>
        <button type="button" class="assessment-outline-button" data-tp-action="retry-art" data-art-type="${escapeHtml(type)}">Coba ulang ${escapeHtml(name)}</button></div>` : ""}
      ${draft ? `<fieldset class="tp-art-review" data-art-review ${state.generatorBusy ? "disabled" : ""}>
        ${renderPlanPreview(draft.plan, draft.selected)}
        <button type="button" class="assessment-ai-button tp-art-save" data-tp-action="save">Simpan ${escapeHtml(name)}</button>
      </fieldset>` : ""}
    </details>`;
    if (panel) panel.outerHTML = markup;
    else generatorResult.insertAdjacentHTML("beforeend", markup);
  }

  function moveDraft(from, semester, position, target) {
    const { root, artType, plan, selected } = previewContext(target);
    if (!plan || generator.hidden || drawer.open || state.generatorBusy || state.generatorConfirming) return;
    if (plan.art && plan.items[from]?.semester !== semester) {
      generatorStatus.textContent = "Urutan bab seni dapat diubah dalam semester yang sama.";
      return;
    }
    const moved = movePlanRow(plan.items, from, semester, position, selected);
    if (!moved) return;
    plan.items = moved.items;
    if (artType) Object.assign(state.artDrafts.get(artType), { selected: moved.selected, orderDirty: true });
    else {
      state.selectedPlanIndexes = moved.selected;
      state.orderDirty = true;
    }
    root.querySelectorAll('.tp-semester-group').forEach(group => group.remove());
    root.querySelector('.tp-result').insertAdjacentHTML('beforeend', renderPlanGroups(plan.items, plan.semesterScope, "", Boolean(plan.art), moved.selected));
    root.querySelector(`[data-move-index="${moved.focus}"] [data-move="other"]`)?.focus();
    generatorStatus.textContent = 'Urutan sementara. Klik Simpan untuk menerapkan atau Cancel untuk membatalkan. Bab bernilai tidak dapat berpindah semester.';
    refreshPlanSelection();
  }
  generatorResult.addEventListener('click', event => {
    const button = event.target.closest('button[data-move]');
    if (!button) return;
    const items = previewContext(button).plan?.items;
    if (!items) return;
    const from = Number(button.closest('[data-move-index]').dataset.moveIndex);
    const semester = items[from].semester;
    const pos = items.slice(0, from).filter(item => item.semester === semester).length;
    moveDraft(from, semester, pos + (button.dataset.move === 'up' ? -1 : 1), button);
  });
  generatorResult.addEventListener('change', event => {
    const select = event.target;
    if (!select.matches('select[data-move="other"]') || !semesterLabels.includes(select.value)) return;
    const plan = previewContext(select).plan;
    if (plan) moveDraft(Number(select.closest('[data-move-index]').dataset.moveIndex), select.value, plan.items.length, select);
  });
  let dragged = null;
  const clearDrop = () => generatorResult.querySelector('.is-target')?.classList.remove('is-target');
  generatorResult.addEventListener('dragstart', event => {
    if (!event.target.matches('.tp-movers [draggable]')) return;
    dragged = { index: Number(event.target.closest('[data-move-index]').dataset.moveIndex), root: previewContext(event.target).root };
    event.dataTransfer.setData('text/plain', String(dragged.index));
    event.dataTransfer.effectAllowed = 'move';
  });
  generatorResult.addEventListener('dragover', event => {
    const group = event.target.closest('[data-drop-semester]');
    if (!group?.dataset.dropSemester || dragged?.root !== previewContext(group).root) return;
    event.preventDefault(); clearDrop(); group.classList.add('is-target');
  });
  generatorResult.addEventListener('dragend', () => { clearDrop(); dragged = null; });
  generatorResult.addEventListener('drop', event => {
    const group = event.target.closest('[data-drop-semester]');
    if (!group?.dataset.dropSemester || dragged?.root !== previewContext(group).root) return;
    event.preventDefault();
    const cards = [...group.querySelectorAll('[data-move-index]')];
    const before = cards.filter(card => {
      const rect = card.getBoundingClientRect();
      return Number(card.dataset.moveIndex) !== dragged.index && event.clientY > rect.top + rect.height / 2;
    });
    const from = dragged.index; dragged = null; clearDrop();
    moveDraft(from, group.dataset.dropSemester, before.length, group);
  });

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
    if (state.generatorBusy || state.planBusy) return false;
    if (!state.classId || !state.subjectId) { notify("Pilih kelas dan mapel terlebih dahulu.", true); return false; }
    if (!validClassSubject()) { notify(classSubjectWarning(), true); return false; }
    state.generatorIdentity = { ...academicContextForPlan(), subjectId: state.subjectId, subjectName: subjectNameForPlan(), academicYear: state.academicYear };
    state.editingPlanId = plan?.id || "";
    state.artDrafts = new Map();
    state.artFailures = new Map();
    state.pdfPreview = null;
    state.selectedBookId = "";
    document.querySelector("#tpPdf").value = "";
    document.querySelector("#tpGeneratorTitle").textContent = plan ? "Edit TP/CP" : "Buat TP/CP (AI)";
    document.querySelector("#tpGeneratorIdentity").value = `${classNameForPlan()} · ${subjectNameForPlan()}`;
    document.querySelector("#tpGeneratorContext").textContent = [state.generatorIdentity.phase && `Fase ${state.generatorIdentity.phase}`, `Tahun ajaran ${plan?.academicYear || state.academicYear}`].filter(Boolean).join(" · ");
    document.querySelector("#tpSemester").value = plan?.semesterScope || "2 Semester";
    document.querySelector("#tpExtraPrompt").value = plan?.notes || "";
    bookSearch.value = ""; document.querySelector("#tpBook").value = "";
    const previousBook = plan?.curriculum?.material?.selectionKey;
    const book = state.books.find(item => item.id === plan?.curriculum?.material?.catalogId || previousBook === `catalog:${item.id}`);
    if (book) { state.selectedBookId = book.id; document.querySelector("#tpBook").value = book.id; bookSearch.value = book.title || ""; }
    generatorResult.innerHTML = ""; generatorStatus.textContent = ""; generatorStatus.classList.remove("is-error"); state.generatedPlan = null;
    state.selectedPlanIndexes = new Set();
    refreshPlanSelection();
    generator.querySelector('[data-tp-action="regenerate"]').hidden = true;
    generator.hidden = false; sourceSelect.value = plan?.sourceType || "none";
    artsPending = loadArtsOptions(plan);
    refreshGeneratorSources();
    document.querySelector("#tpNoBookWarning").textContent = arts.hidden ?
      "WONG MIT mencari acuan kurikulum yang tersedia. Jika tidak tersedia, hasil diberi label draf tanpa acuan terverifikasi. Tinjau TP dan IKTP sebelum menyimpan." :
      "Bab mengikuti kurasi kelas dan semester. Tinjau TP dan IKTP sebelum menyimpan.";
    if (plan) showGeneratedPlan({ ...plan, classId: state.generatorIdentity.classId });
    else generator.querySelector('[data-tp-action="submit"]').hidden = false;
    return true;
  };
  sourceSelect.addEventListener("change", refreshGeneratorSources);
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
  function pdfPageText(items) {
    let text = "", previous;
    for (const item of items) {
      if (typeof item.str !== "string") continue;
      if (previous && !previous.hasEOL && !/\s$/.test(text) && !/^\s/.test(item.str) && previous.transform && item.transform) {
        const height = Math.abs(item.height || previous.height || 10);
        if (Math.abs(previous.transform[5] - item.transform[5]) > height * 0.55) text += "\n";
        else if (item.transform[4] - previous.transform[4] - previous.width > height * 0.18) text += " ";
      }
      text += item.str + (item.hasEOL ? "\n" : "");
      previous = item;
    }
    return text.trim();
  }
  async function collectPdfText(pdf, scope) {
    const limit = 45000, reserve = 16000;
    const maxPage = scope === "2 Semester" ? Math.min(pdf.numPages, 240) : pdf.numPages;
    const gap = "\n[HALAMAN PDF DILEWATI]\n";
    const labels = /(?:^|\n)[ \t]*(?:semester|smt\.?)\s*(?:ke\s*[-–—]?\s*|[:.\-–—]\s*)?\(?\s*(ii|i|1|2|satu|dua|ganjil|genap)(?=$|[\s).:/\-–—])/gi;
    const semestersOn = text => Array.from(text.normalize("NFKC").matchAll(labels), ([, value]) =>
      /^(ii|2|dua|genap)$/i.test(value) ? 2 : 1);
    const readPage = async n => pdfPageText((await (await pdf.getPage(n)).getTextContent()).items);
    const wholeLines = (text, length) => {
      if (text.length <= length) return text;
      const end = text.lastIndexOf("\n", length - 1);
      return end > 0 ? text.slice(0, end) : text.slice(0, length);
    };
    let head = "", page = 1;
    for (; page <= maxPage && head.length < limit; page += 1) head += `${await readPage(page)}\n\n`;
    const initial = wholeLines(head, limit).trim();
    const found = new Set(semestersOn(initial));
    if (scope !== "2 Semester" || found.size === 2 || page > maxPage) return initial;

    // If a semester starts later, retain that source window without joining nonadjacent pages.
    // Keep a heading near the initial cut as a source excerpt too, if shrinking the prefix loses it.
    const prefix = wholeLines(head, limit - reserve - gap.length);
    const missing = new Set([1, 2].filter(semester => !found.has(semester)));
    const windows = [];
    let remaining = 0;
    for (; page <= maxPage; page += 1) {
      const text = await readPage(page);
      const matches = semestersOn(text).filter(semester => missing.has(semester));
      if (matches.length) {
        matches.forEach(semester => missing.delete(semester));
        if (!remaining) windows.push("");
        remaining = 5;
      }
      if (remaining) {
        windows[windows.length - 1] += `${text}\n\n`;
        remaining -= 1;
        if (!remaining && !missing.size) break;
      }
    }
    if (!windows.length) return initial;
    const keepInitial = new Set(semestersOn(prefix)).size !== found.size;
    const front = keepInitial ? wholeLines(initial, limit - 6000) : prefix;
    const budget = Math.floor((limit - front.length - gap.length * windows.length) / windows.length);
    return [front, ...windows.map(text => wholeLines(text, budget))].join(gap).trim();
  }
  async function extractPdfText(file, scope, bytes) {
    const pdfjs = await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
    const task = pdfjs.getDocument({ data: bytes || await file.arrayBuffer(), isEvalSupported: false });
    try { return await collectPdfText(await task.promise, scope); } finally { await task.destroy(); }
  }
  const describeTeachingPlan = plan => [cpVerificationNotice(plan.sourceType, plan.curriculum), ...curriculumReferenceLines(plan)];

  async function submitTeaching(button) {
    if (state.libraryBusy || state.planBusy || !generator.hidden || !confirmModal.hidden) return;
    const { classId, subjectId, academicYear } = state;
    const teacherId = profile.teacherId || userUid;
    const assigned = state.assignments.some(a => a.teacherId === teacherId && a.classId === classId && a.subjectId === subjectId &&
      (!a.academicYear || a.academicYear === academicYear));
    if (!userUid || !validClassSubject() || (!canSeeAll && !assigned)) return notify("Periksa penugasan kelas dan mapel Anda.", true);
    if (!validPlanAcademicYear(academicYear)) return notify("Periksa tahun ajaran sebelum mengajukan.", true);
    state.libraryBusy = true;
    button.disabled = true;
    try {
      const model = teachingModel(chapterEntries(), describeTeachingPlan);
      const payload = { teacherId, createdByUid: userUid, className: classNameForPlan(), subjectId,
        subjectName: subjectNameForPlan(), academicYear, ...libraryPlanText(model) };
      const warning = model.missing ? `${model.missing} dari ${model.chapters.length} bab belum memiliki panduan mengajar lengkap. ` : "";
      const message = `${warning}Ajukan ${model.chapters.length} bab tersimpan untuk ${payload.subjectName} kelas ${payload.className} tanpa nilai siswa untuk ditinjau?`;
      if (!await ask("Ajukan ke Pustaka Digital?", message, model.missing ? "Tetap Ajukan" : "Ajukan")) return;
      if (!button.isConnected || classId !== state.classId || subjectId !== state.subjectId || academicYear !== state.academicYear ||
          JSON.stringify(model) !== JSON.stringify(teachingModel(chapterEntries(), describeTeachingPlan))) {
        throw new Error("Pilihan perangkat ajar berubah. Periksa kembali sebelum mengajukan.");
      }
      setBusy(button, true, "Mengajukan…");
      // The same teacher, context and academic text resolve to one immutable review copy.
      const id = await stableAssessmentId("tp_library_", [classId, payload]);
      const target = doc(db, "teachingPlans", id);
      const result = await runTransaction(db, async tx => {
        const prior = await tx.get(target);
        if (prior.exists()) {
          const saved = prior.data();
          if (saved.createdByUid !== userUid) throw new Error("Pengajuan tidak dapat diperbarui.");
          if (saved.libraryStatus === "approved") return "Perangkat ajar ini sudah disetujui.";
          if (saved.libraryStatus !== "rejected") return "Perangkat ajar ini sudah diajukan dan menunggu tinjauan.";
          tx.update(target, { libraryStatus: "pending", updatedAt: serverTimestamp() });
        } else {
          tx.set(target, { ...payload, submittedByName: profile.displayName || profile.name || teacherId, libraryStatus: "pending", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
        writeAccountActivity(tx, userUid, "plan-submitted");
        return "Perangkat ajar diajukan ke Pustaka Digital untuk ditinjau.";
      });
      notify(result);
    } catch (error) {
      notify(error.message || "Pengajuan belum berhasil.", true);
    } finally {
      state.libraryBusy = false;
      setBusy(button, false);
    }
  }

  function toggleTeachingMenu(open) {
    const menu = content.querySelector("#teachingFormats");
    if (!menu) return;
    const trigger = content.querySelector('[data-assessment-action="toggle-download"]');
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  }
  content.addEventListener("focusout", event => {
    const group = event.target.closest(".teaching-download");
    if (group && !group.contains(event.relatedTarget)) toggleTeachingMenu(false);
  });
  content.addEventListener("keydown", event => {
    const planMenu = event.target.closest(".assessment-plan-menu");
    if (event.key === "Escape" && planMenu?.open) {
      planMenu.open = false;
      planMenu.querySelector("summary").focus();
    }
    if (event.key === "Escape" && event.target.closest(".teaching-download")) {
      toggleTeachingMenu(false);
      content.querySelector('[data-assessment-action="toggle-download"]').focus();
    }
  });

  async function downloadTeaching(format) {
    const entries = chapterEntries();
    const model = teachingModel(entries, describeTeachingPlan);
    const sections = teachingSections(entries, describeTeachingPlan, model);
    const identity = { ...academicContextForPlan(), subjectName: subjectNameForPlan(), artTypes: model.artTypes, academicYear: state.academicYear,
      schoolName: state.schoolName, schoolAddress: state.schoolAddress, logoUrl: state.schoolLogo, headmasterName: state.headmasterName,
      coverSchoolName: state.configuredSchoolName, coverLogoUrl: state.configuredSchoolLogo,
      semesterScope: [...new Set(entries.map(entry => entry.semester).filter(Boolean))].sort().join(" dan ") };
    const ids = new Set(state.assignments.filter(a => a.classId === state.classId && a.subjectId === state.subjectId &&
      (!a.academicYear || a.academicYear === state.academicYear)).map(a => a.teacherId).filter(Boolean));
    const own = profile.teacherId || userUid;
    const teacherId = ids.has(own) ? own : ids.size === 1 ? [...ids][0] : "";
    if (teacherId) {
      if (teacherId === own) identity.teacherName = clean(profile.name || profile.displayName);
      try {
        const teacher = await getDoc(doc(db, "teachers", teacherId));
        identity.teacherName = clean(teacher.data()?.name) || identity.teacherName;
      } catch { /* Do not infer another teacher's name when access is unavailable. */ }
    }
    const { blob, filename } = await createTeachingDocument(format, identity, sections);
    downloadAssessmentBlob(blob, filename);
  }

  async function generateArtsPlans(retryType) {
    if (!artsOptions.length) throw new Error("Acuan seni belum dimuat. Muat ulang jenis seni.");
    const selected = retryType ? [retryType] : checkedArtTypes();
    const options = artsOptions.filter(option => selected.includes(option.id));
    if (!options.length || options.length !== selected.length) throw new Error("Pilih minimal satu jenis seni.");
    const semesterScope = document.querySelector("#tpSemester").value;
    const sourceType = sourceSelect.value;
    const extraPrompt = document.querySelector("#tpExtraPrompt").value.trim();
    if (![...semesterLabels, "2 Semester"].includes(semesterScope) || !["none", "library", "upload_pdf"].includes(sourceType)) {
      throw new Error("Periksa cakupan semester dan jenis sumber.");
    }

    const jobs = options.map(option => {
      const group = artSources.querySelector(`[data-art-source="${option.id}"]`);
      const bookId = sourceType === "library" ? group.querySelector("[data-art-book]").value : "";
      const book = bookId && state.books.find(item => item.id === bookId);
      const file = sourceType === "upload_pdf" ? group.querySelector("[data-art-pdf]").files[0] : null;
      if (sourceType === "library" && (!book || !matchingArtsPdf(book.title, option.id))) {
        throw new Error(`Pilih buku Pustaka Digital yang sesuai untuk ${option.name}.`);
      }
      if (sourceType === "upload_pdf" && (!file || (!file.type.includes("pdf") && !file.name.toLowerCase().endsWith(".pdf")) ||
          !matchingArtsPdf(file.name, option.id))) {
        throw new Error(`Pilih PDF lokal yang sesuai untuk ${option.name}.`);
      }
      return { option, bookId, file, sourceTitle: book?.title || file?.name || "" };
    });
    const common = { ...state.generatorIdentity, action: "generate_tp_cp", semesterScope, sourceType, extraPrompt };
    if (state.generatedPlan) {
      state.generatedPlan = null;
      state.selectedPlanIndexes = new Set();
      generatorResult.innerHTML = "";
    }
    showRegenerate();
    let generated = 0;
    for (const [index, { option, bookId, file, sourceTitle }] of jobs.entries()) {
      generatorStatus.textContent = `Menyusun ${option.name} (${index + 1}/${jobs.length})…`;
      generatorStatus.classList.remove("is-error");
      try {
        let selectionKey = bookId ? `catalog:${bookId}` : "";
        let source = bookId ? { bookId } : {};
        if (file) {
          const bytes = await file.arrayBuffer();
          const digest = await crypto.subtle.digest("SHA-256", bytes);
          selectionKey = `pdf:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
          const extractedText = await extractPdfText(file, semesterScope, bytes);
          const normalized = extractedText.toLowerCase().replace(/[^a-z]+/g, " ");
          if (!` ${normalized} `.includes(` ${option.id.replace("-", " ")} `)) {
            throw new Error("Teks PDF belum menunjukkan jenis seni yang dipilih.");
          }
          source = { sourceTitle, extractedText };
        }
        const result = await requestAssessmentAI({ ...common, extraPrompt: extraPrompt.slice(0, 3000), artType: option.id, ...source }, userUid);
        if (result?.ok !== true) throw new Error(result?.error || result?.message || "AI belum menghasilkan TP/CP.");
        const expected = option.themes.filter(chapter => semesterScope === "2 Semester" || chapter.semester === semesterScope);
        if (!validTpCpContent(result, semesterScope) || result.art?.type !== option.id || !Array.isArray(result.art.themes) ||
            result.art.themes.length !== expected.length || result.items.length !== expected.length ||
            !expected.every(({ id, semester }) => result.art.themes.some(chapter => chapter.id === id) &&
              result.items.filter(item => item.materialId === id && item.semester === semester).length === 1)) {
          throw new Error("Hasil AI tidak sesuai dengan jenis seni dan cakupan bab.");
        }
        const curriculum = selectionKey ? { ...result.curriculum, material: { ...result.curriculum?.material, kind: "teacher_pdf",
          title: result.curriculum?.material?.title || sourceTitle,
          selectionKey: result.curriculum?.material?.selectionKey || selectionKey, ...(bookId ? { catalogId: bookId } : {}) } } : result.curriculum;
        const items = result.items.map(({ semester, chapterTitle, tp, iktp, materialId, pages }) =>
          ({ semester, chapterTitle, tp, iktp, materialId, ...(pages ? { pages } : {}) }));
        state.artDrafts.set(option.id, newPlanDraft({ ...common, sourceTitle, cp: result.cp, curriculum, items, art: result.art }));
        state.artFailures.delete(option.id);
        generated++;
      } catch (error) {
        state.artFailures.set(option.id, { name: option.name, message: error.message || "Aksi belum berhasil." });
      }
      renderArtsPanel(option.id);
      refreshPlanSelection();
    }
    generatorStatus.textContent = [
      generated && `${generated} hasil baru siap ditinjau.`,
      state.artFailures.size && `${state.artFailures.size} jenis perlu dicoba ulang melalui panelnya.`
    ].filter(Boolean).join(" ");
    generatorStatus.classList.toggle("is-error", state.artFailures.size > 0);
  }

  generator.addEventListener("input", event => {
    const field = event.target.closest("[data-plan-field]");
    if (field && !state.generatorBusy && !state.generatorConfirming) {
      updatePlanField(previewContext(field).plan, field.dataset.planField, Number(field.dataset.index), field.value);
    }
  });
  generator.addEventListener("change", event => {
    const all = event.target.matches("[data-tp-select-all]");
    if (state.generatorBusy || state.generatorConfirming || (!all && !event.target.matches("[data-tp-selection]"))) return;
    const { plan, selected, root } = previewContext(event.target);
    if (!plan) return;
    if (all) {
      selected.clear();
      if (event.target.checked) plan.items.forEach((_, index) => selected.add(index));
      root.querySelectorAll("[data-tp-selection]").forEach(box => { box.checked = event.target.checked; });
    } else if (event.target.checked) selected.add(Number(event.target.dataset.tpSelection));
    else selected.delete(Number(event.target.dataset.tpSelection));
    refreshPlanSelection();
  });
  generator.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-tp-action]"); if (!button) return;
    const action = button.dataset.tpAction;
    if (state.generatorBusy || state.generatorConfirming) return;
    const context = previewContext(button);
    if (action === "edit-cp") {
      if (!context.plan || context.plan.curriculum?.cp?.kind === "official_source_summary") return;
      const display = context.root.querySelector(".tp-cp-display");
      const input = context.root.querySelector(".tp-cp-editor");
      display.hidden = !display.hidden;
      input.hidden = !input.hidden;
      display.textContent = context.plan.cp;
      button.textContent = input.hidden ? "Edit" : "Selesai";
      if (!input.hidden) input.focus();
      return;
    }
    if (action === "edit-item") {
      const card = button.closest(".tp-item-card");
      const display = card.querySelector(".tp-item-display");
      const editorFields = card.querySelector(".tp-item-edit");
      display.hidden = !display.hidden;
      editorFields.hidden = !editorFields.hidden;
      if (editorFields.hidden) {
        const index = Number(button.dataset.index);
        const item = context.plan.items[index];
        display.innerHTML = `<h5>${escapeHtml(numberedTitle(item.chapterTitle, index + 1))}</h5>${item.pages ? `<p>Hlm. ${escapeHtml(item.pages)}</p>` : ""}<p><strong>TP:</strong> ${escapeHtml(item.tp || "")}</p><p><strong>IKTP:</strong> ${escapeHtml(item.iktp || "")}</p>`;
      }
      button.textContent = editorFields.hidden ? "Edit" : "Selesai";
      return;
    }
    if (action === "close") {
      if (await ask("Tutup generator?", "Hasil yang belum disimpan akan hilang.", "Tutup")) {
        generator.hidden = true; state.generatedPlan = null; state.orderDirty = false; state.pdfPreview = null;
        state.selectedPlanIndexes = new Set(); state.artDrafts?.clear(); state.artFailures?.clear(); generatorResult.innerHTML = "";
      }
      return;
    }
    const generates = ["submit", "regenerate", "retry-art"].includes(action);
    const retryType = action === "retry-art" ? button.dataset.artType : "";
    if (action === "retry-art" && !state.artFailures?.has(retryType)) return;
    if (!generates && !["copy", "save"].includes(action)) return;
    if (action === "copy") {
      const sourcePlan = button.dataset.planId ? state.plans.find((item) => item.id === button.dataset.planId) : context.plan;
      const item = sourcePlan?.items?.[Number(button.dataset.index)]; if (!item) return;
      const oldText = button.textContent; setBusy(button, true, "Menyalin…");
      try { await navigator.clipboard.writeText([item.chapterTitle, item.tp, item.iktp].filter(Boolean).join("\n")); notify("Judul bab, TP, dan IKTP berhasil disalin."); } catch { notify("Clipboard tidak tersedia pada browser ini.", true); }
      finally { button.textContent = oldText; button.disabled = false; button.classList.remove("is-loading"); } return;
    }
    if (generates) {
      if (!["classId", "subjectId", "academicYear"].every(field => state.generatorIdentity?.[field] === state[field])) {
        notify("Pilihan kelas, mapel, atau tahun ajaran berubah. Buka kembali generator untuk konteks baru.", true); return;
      }
      if (!validClassSubject()) { notify(classSubjectWarning(), true); return; }
      const contextError = generatorContextError();
      if (contextError) { notify(contextError, true); return; }
    }
    if (action === "save") {
      const preview = context.plan;
      if (!preview || !context.selected?.size) return;
      const group = preview.art ? ` ${preview.art.name}` : "";
      const message = `Simpan ${context.selected.size} bab${group} terpilih? Jika acuan yang sama sudah ada, penyimpanan memperbarui acuan tersebut tanpa mengganti nilai atau tahapan.`;
      state.generatorConfirming = true;
      try { if (!await ask("Simpan TP/CP?", message, "Simpan")) return; }
      finally { state.generatorConfirming = false; }
      if (generator.hidden || state.generatorBusy || preview !== previewContext(button).plan) return;
    }
    state.generatorBusy = true;
    setBusy(button, true, generates ? "Menghasilkan…" : "Menyimpan…");
    refreshPlanSelection();
    try {
      if (generates && isArtsSubject(state.generatorIdentity?.subjectName)) {
        await generateArtsPlans(retryType);
      } else if (action === "submit" || action === "regenerate") {
        const sourceType = sourceSelect.value; let extractedText = ""; let sourceTitle = ""; let bookId = ""; let selectionKey = "";
        if (sourceType === "library") {
          const book = state.books.find((item) => item.id === document.querySelector("#tpBook").value);
          if (!book) throw new Error("Pilih buku dari Pustaka Digital.");
          sourceTitle = book.title || "";
          bookId = book.id;
          selectionKey = `catalog:${bookId}`;
        }
        const classContext = academicContextForPlan();
        const subject = selectedSubjectForPlan();
        const payload = {
          action: "generate_tp_cp",
          classId: classContext.classId,
          className: classContext.className,
          grade: classContext.grade,
          phase: classContext.phase,
          subjectId: clean(subject?.id),
          subjectName: clean(subject?.name),
          academicYear: clean(state.academicYear),
          semesterScope: document.querySelector("#tpSemester").value,
          sourceType,
          extraPrompt: document.querySelector("#tpExtraPrompt").value.trim()
        };
        if (!["Semester 1", "Semester 2", "2 Semester"].includes(payload.semesterScope)) throw new Error("Cakupan semester tidak valid.");
        if (!["none", "library", "upload_pdf"].includes(sourceType)) throw new Error("Jenis sumber referensi tidak valid.");
        // Ambil semua pilihan sebelum pekerjaan asinkron, termasuk ekstraksi PDF.
        if (sourceType === "upload_pdf") {
          const file = document.querySelector("#tpPdf").files[0];
          if (!file || (!file.type.includes("pdf") && !file.name.toLowerCase().endsWith(".pdf"))) throw new Error("Pilih file PDF yang valid.");
          generatorStatus.textContent = "Membaca teks dan daftar isi PDF…";
          // File objects are immutable. Only reuse the exact object and extraction scope in this dialog.
          if (state.pdfPreview?.file === file && state.pdfPreview.scope === payload.semesterScope) {
            ({ selectionKey, extractedText } = state.pdfPreview);
          } else {
            state.pdfPreview = null;
            const bytes = await file.arrayBuffer();
            const digest = await crypto.subtle.digest("SHA-256", bytes);
            selectionKey = `pdf:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
            extractedText = await extractPdfText(file, payload.semesterScope, bytes);
            if (extractedText.trim()) state.pdfPreview = { file, scope: payload.semesterScope, selectionKey, extractedText };
          }
          sourceTitle = file.name;
          if (!extractedText.trim()) throw new Error("Teks PDF tidak dapat diekstrak.");
          document.querySelector("#tpPdfStatus").textContent = `${extractedText.length.toLocaleString("id-ID")} karakter diekstrak di browser.`;
        }
        generatorStatus.textContent = "Memverifikasi sesi dan mengirim konteks ke layanan AI…";
        generatorStatus.classList.remove("is-error");
        const source = sourceType === "library" ? { bookId } : sourceType === "upload_pdf" ? { sourceTitle, extractedText } : {};
        const started = Date.now();
        const timer = setTimeout(() => { generatorStatus.textContent = "Masih menunggu layanan AI. Sistem dapat mencoba penyedia cadangan jika diperlukan."; }, 7000);
        let result;
        try { result = await requestAssessmentAI({ ...payload, extraPrompt: payload.extraPrompt.slice(0, 3000), ...source }, userUid); }
        finally { clearTimeout(timer); }
        if (result?.ok !== true) throw new Error(result?.error || result?.message || "AI belum menghasilkan TP/CP.");
        if (!validTpCpContent(result, payload.semesterScope)) throw new Error(`Hasil AI tidak lengkap atau tidak sesuai cakupan ${payload.semesterScope}.`);
        const curriculum = selectionKey ? { ...result.curriculum, material: { ...result.curriculum?.material, kind: "teacher_pdf", title: result.curriculum?.material?.title || sourceTitle,
          selectionKey: result.curriculum?.material?.selectionKey || selectionKey, ...(bookId ? { catalogId: bookId } : {}) } } : result.curriculum || null;
        showGeneratedPlan({ ...payload, ...(result.art ? { art: result.art } : {}), sourceTitle, cp: result.cp, curriculum, items: result.items.map(({ semester, chapterTitle, tp, iktp, materialId, pages }) => ({ semester, chapterTitle, tp, iktp, ...(materialId ? { materialId } : {}), ...(pages ? { pages } : {}) })), aiNotes: typeof result.notes === "string" ? result.notes.trim() : "" });
        generatorStatus.textContent = `Hasil siap ditinjau (${((Date.now() - started) / 1000).toFixed(1)} dtk sejak pengiriman). Pilihan sumber atau cakupan baru berlaku setelah Generate Ulang.`;
      } else if (action === "save") {
        const preview = context.plan;
        const selection = selectedPlan(preview, context.selected, semesterForItem);
        const plan = { ...selection, semesterScope: preview.semesterScope };
        if (!plan.className || !plan.subjectId || !plan.subjectName || !validPlanAcademicYear(plan.academicYear)) throw new Error("Konteks hasil tidak lengkap. Generate ulang sebelum menyimpan.");
        if (!selection.items.length || (plan.action === "generate_tp_cp" && !validTpCpContent(selection, selection.semesterScope))) throw new Error("Lengkapi CP, judul bab, TP, dan IKTP sebelum menyimpan.");
        if (plan.art) {
          const savedThemes = new Set(plan.items.map(item => item.materialId));
          const themes = plan.art.themes.filter(theme => savedThemes.has(theme.id));
          plan.art = { ...plan.art, themes, ...(themes.length !== plan.art.themes.length ? {
            warning: "Sebagian bab disimpan. Tinjau kembali elemen CP yang masih perlu dicakup."
          } : {}) };
        }
        const sourceKey = planSourceKey(plan);
        const isEdit = !plan.action;
        const subset = plan.items.length !== preview.items.length;
        const existing = state.plans.find(item => item.id === state.editingPlanId && samePlanScope(plan, item) && (isEdit || (sourceKey && planSourceKey(item) === sourceKey))) ||
          (sourceKey && state.plans.find(item => item.createdByUid === userUid && samePlanScope(plan, item) && planSourceKey(item) === sourceKey));
        const itemIds = plan.items.map(item => item.referenceIdentity).sort();
        const targetId = existing?.id || await stableAssessmentId("tp_", [userUid, plan.classId || plan.className, plan.subjectId, plan.academicYear, plan.semesterScope, plan.sourceType, sourceKey, !sourceKey ? itemIds : ""]);
        const target = doc(db, "teachingPlans", targetId);
        const notes = plan.art && !isEdit ? plan.extraPrompt : document.querySelector("#tpExtraPrompt").value.trim();
        const reordered = context.orderDirty;
        if (reordered && existing && subset) throw new Error('Pilih semua bab saat mengubah urutan acuan tersimpan.');
        const { data, changes } = await runTransaction(db, async tx => {
          const snapshot = await tx.get(target);
          const saved = snapshot.exists() ? snapshot.data() : null;
          if (saved && (!samePlanScope(plan, saved) || (sourceKey && planSourceKey(saved) !== sourceKey))) throw new Error("Identitas acuan berubah. Buka kembali sebelum menyimpan.");
          if (saved && isEdit && (existing?.cp !== saved.cp || JSON.stringify(existing?.items) !== JSON.stringify(saved.items) || existing?.notes !== saved.notes)) throw new Error("Acuan sudah diperbarui di tempat lain. Muat ulang sebelum menyimpan.");
          const keepOld = Boolean(saved && !isEdit);
          if (reordered && existing && !saved) throw new Error('Acuan telah dihapus. Muat ulang halaman.');
          if (reordered && new Set(itemIds).size !== itemIds.length) throw new Error('Identitas bab ganda. Periksa acuan.');
          const items = mergePlanItems(saved, plan, semesterForItem, keepOld, reordered);
          if (reordered && saved && items.length !== plan.items.length) throw new Error('Daftar bab berubah. Gunakan Edit TP/CP untuk mengatur seluruh acuan.');
          const changes = reordered && saved ? await syncLinkedOrder(tx, { ...saved, id: targetId }, items, plan.classId) : [];
          const scope = items.some(item => item.semester && item.semester !== plan.semesterScope) ? '2 Semester' : plan.semesterScope;
          const patch = { teacherId: saved?.teacherId || profile.teacherId || userUid, createdByUid: saved?.createdByUid || userUid,
            className: plan.className, subjectId: plan.subjectId, subjectName: plan.subjectName, semesterScope: scope,
            academicYear: plan.academicYear, cp: !plan.art && keepOld && typeof saved.cp === "string" ? saved.cp : plan.cp, items, notes,
            sourceType: plan.sourceType || "none", sourceTitle: plan.sourceTitle || "", libraryStatus: (saved?.libraryStatus || "none"), updatedAt: serverTimestamp() };
          if (plan.art) {
            const themesById = new Map([...(keepOld ? saved.art?.themes || [] : []), ...plan.art.themes].map(theme => [theme.id, theme]));
            patch.art = { ...plan.art, themes: items.map(item => themesById.get(item.materialId)).filter(Boolean) };
          }
          if (plan.curriculum || saved?.curriculum) patch.curriculum = plan.curriculum || saved.curriculum;
          if (reordered && saved?.libraryStatus === 'approved') patch.libraryStatus = 'pending';
          if (saved) tx.update(target, patch);
          else { patch.createdAt = serverTimestamp(); tx.set(target, patch); }
          writeAccountActivity(tx, userUid, "plan-saved");
          return { data: patch, changes };
        });
        if (changes.length) state.chapters = state.chapters.map(row => ({ ...row, ...changes.find(change => change.id === row.id) }));
        if (plan.art) preserveArtsReferences(plan.classId, plan.subjectId, plan.art.type);
        state.plans = [{ id: targetId, ...data }, ...state.plans.filter(item => item.id !== targetId)];
        if (context.artType) {
          state.artDrafts.delete(context.artType);
          if (state.artFailures.has(context.artType)) renderArtsPanel(context.artType);
          else context.root.remove();
        }
        if (context.artType && (state.artDrafts.size || state.artFailures.size)) {
          generatorStatus.textContent = `${plan.art.name} tersimpan. ${state.artFailures.size ? "Jenis yang gagal masih dapat dicoba ulang." : "Tinjau hasil jenis seni lainnya."}`;
        } else {
          generator.hidden = true;
          state.pdfPreview = null;
        }
        renderTabs();
        notify(plan.art ? `TP/CP ${plan.art.name} berhasil disimpan.` : "TP/CP berhasil disimpan.");
      }
    } catch (error) {
      if (retryType) {
        const failure = state.artFailures.get(retryType);
        if (failure) {
          failure.message = error.message || "Aksi belum berhasil.";
          renderArtsPanel(retryType);
        }
      }
      generatorStatus.textContent = error.message || "Aksi belum berhasil.";
      generatorStatus.classList.add("is-error");
    }
    finally { state.generatorBusy = false; setBusy(button, false); refreshPlanSelection(); }
  });

  content.addEventListener("click", async (event) => {
    const key = event.target.closest(".meeting-key");
    if (key) {
      if (held === key && event.detail) { held = null; return; }
      if ((event.detail && closingMeeting) || pinnedMeeting === key) content.querySelector("#meetingHint").hidePopover();
      else showMeeting(key, true);
      return;
    }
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
    if (action === "apply-scores") return applyScoreColumn(actionButton);
    try {
      if (action === "toggle-download") {
        toggleTeachingMenu(actionButton.getAttribute("aria-expanded") !== "true");
        return;
      }
      if (action === "submit-teaching") return await submitTeaching(actionButton);
      if (action === "download-teaching") {
        const trigger = content.querySelector('[data-assessment-action="toggle-download"]');
        if (trigger.disabled) return;
        toggleTeachingMenu(false);
        setExportButtonLoading(trigger, true);
        try { await downloadTeaching(actionButton.dataset.format); }
        finally { setExportButtonLoading(trigger, false); }
        return;
      }
      if (action === "add-chapter") { if (!validClassSubject()) { notify(classSubjectWarning(), true); return; } openChapterEditor(); }
      if (action === "generate-tp-cp") {
        const menu = actionButton.closest(".assessment-plan-menu");
        if (menu) menu.open = false;
        openGenerator();
      }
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
        await saveHomework(doc(db, "homeworks", homework.id), { done: homeworkDone, updatedAt: serverTimestamp() }, userUid, homework.createdByUid);
        state.homeworks = state.homeworks.map((item) => item.id === homework.id ? { ...item, done: homeworkDone } : item);
        renderTabs();
        setNotice(homeworkDone ? "PR ditandai selesai." : "Status selesai PR dibatalkan.");
      }
      if (action === "delete-chapter") {
        const chapter = state.chapters.find((item) => item.id === actionButton.dataset.id);
        if (!chapter || state.planBusy || !confirm(`Hapus pengaturan penilaian untuk “${chapter.title}”? Bab acuan tidak akan dihapus.`)) return;
        if (state.homeworks.some(item => item.chapterId === chapter.id)) return setNotice("Bab masih memiliki catatan PR. Hapus tautan PR terlebih dahulu.", true);
        state.planBusy = true;
        try {
          await runTransaction(db, async tx => {
            const ref = doc(db, "assessmentChapters", chapter.id);
            const current = await tx.get(ref);
            const score = await tx.get(doc(db, "assessmentScores", idForScore(chapter.classId, chapter.subjectId, chapter.id)));
            if (score.exists() && Object.keys(score.data().scores || {}).length) throw new Error("Bab memiliki data nilai siswa. Penghapusan diblokir.");
            if (current.exists()) tx.delete(ref);
          });
        } finally { state.planBusy = false; }
        state.chapters = state.chapters.filter((item) => item.id !== chapter.id);
        renderTabs(); setNotice("Pengaturan penilaian bab berhasil dihapus.");
      }
      if (action === "save-scores") {
        if (!state.classId || !state.subjectId || !state.chapterId) return setNotice("Pilih kelas, mapel, dan bab terlebih dahulu.", true);
        if (state.busy) return;
        const scores = currentScorePayload();
        const scoreColumns = stagesForChapter(state.chapters.find(row => row.id === state.chapterId));
        state.busy = true; renderTabs();
        const scoreId = idForScore(state.classId, state.subjectId, state.chapterId);
        const payload = { classId: state.classId, subjectId: state.subjectId, chapterId: state.chapterId, academicYear: state.academicYear, semester: state.semester, scores, updatedByUid: userUid, updatedByName: userName, updatedAt: serverTimestamp() };
        const saved = await runTransaction(db, async tx => {
          const chapter = await tx.get(doc(db, "assessmentChapters", payload.chapterId));
          if (!chapter.exists() || chapter.data().classId !== payload.classId || chapter.data().subjectId !== payload.subjectId) throw new Error("Bab penilaian sudah tidak tersedia. Muat ulang halaman.");
          if (!sameStageColumns(scoreColumns, stagesForChapter(chapter.data()))) throw new Error("Tahapan berubah. Muat ulang sebelum menyimpan nilai.");
          const ref = doc(db, "assessmentScores", scoreId);
          const current = await tx.get(ref);
          const data = { ...payload, academicYear: chapter.data().academicYear || payload.academicYear, semester: chapter.data().semester || payload.semester,
            createdByUid: current.exists() ? (current.data().createdByUid || userUid) : userUid };
          tx.set(ref, data);
          writeAccountActivity(tx, userUid, "scores-saved");
          return data;
        });
        state.scores = [...state.scores.filter((item) => item.id !== scoreId), { id: scoreId, ...saved, updatedAt: new Date() }];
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

  function updateScoreAverage(row) {
    const values = [...row.querySelectorAll("[data-score-field]")].map((item) => item.value);
    const avg = average(values);
    const output = row.querySelector("[data-score-average]");
    output.textContent = scoreLabel(avg);
    output.className = `assessment-average ${avg === null ? "is-empty" : avg >= 75 ? "is-passed" : "is-remedial"}`;
  }

  content.addEventListener("input", (event) => {
    const input = event.target.closest("[data-score-student]");
    if (input) updateScoreAverage(input.closest("tr"));
  });

  content.addEventListener("change", (event) => {
    if (event.target.matches("[data-active-art]")) {
      const { classId, subjectId, academicYear } = state;
      writeReferenceChoice(referenceChoiceKey(userUid, classId, subjectId, academicYear, "art"), event.target.value);
      renderTabs();
      content.querySelector("[data-active-art]")?.focus();
      return;
    }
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
      academicYear: state.editorAcademicYear,
      semester: document.querySelector("#assessmentChapterSemester").value,
      order: document.querySelector("#assessmentChapterOrder").value.trim(),
      title: document.querySelector("#assessmentChapterTitle").value.trim(),
      tpText: document.querySelector("#assessmentChapterTp").value.trim(),
      iktpText: document.querySelector("#assessmentChapterIktp").value.trim(),
      planItemKey: state.editorSourceKey,
      stages,
      updatedAt: serverTimestamp()
    };
    const art = editorArt(payload.classId, payload.subjectId);
    const manual = state.editorManualArt;
    if (manual && (manual.classId !== payload.classId || manual.subjectId !== payload.subjectId)) {
      return setNotice("Konteks kelas atau mapel bab seni berubah. Buka ulang editor.", true);
    }
    if (art) payload.art = art;
    else if (manual) payload.art = manual.art;
    if (!payload.classId || !payload.subjectId || !payload.order || !payload.title || !payload.tpText || !stages.length || stages.some((stage) => !stage.label)) return setNotice("Lengkapi identitas bab, TP Global, dan sedikitnya satu tahapan dengan label.", true);
    if (new Set(stages.map((stage) => stage.id)).size !== stages.length) return setNotice("Setiap tahapan harus memiliki identitas berbeda. Hapus lalu tambahkan kembali tahapan yang sama.", true);
    if (!validClassSubject(payload.classId, payload.subjectId)) return setNotice("Kelas dan mapel tidak memiliki penugasan aktif.", true);
    if (state.generatedStageContext && (!sameStagePeriod(payload, state.generatedStageContext) ||
        ((art || state.generatedStageContext.artType) && (art?.type !== state.generatedStageContext.artType ||
          art?.theme.id !== state.generatedStageContext.artThemeIds?.[0] ||
          art?.extra !== state.generatedStageContext.artExtraTheme)))) {
      return setNotice("Konteks bab berbeda dari draf tahapan. Kembalikan kelas, mapel, atau semester semula, atau susun ulang tahapan.", true);
    }
    const saveButton = chapterForm.querySelector('[type="submit"]');
    state.chapterSaving = true;
    saveButton.disabled = true;
    try {
      if (chapterId) {
        const prior = state.chapters.find(row => row.id === chapterId);
        await runTransaction(db, async tx => {
          const target = doc(db, 'assessmentChapters', chapterId);
          const snap = await tx.get(target);
          const current = snap.exists() ? snap.data() : null;
          if (!prior || !current || current.classId !== payload.classId || current.subjectId !== payload.subjectId ||
              current.planItemKey !== prior.planItemKey || current.art?.type !== prior.art?.type || current.semester !== prior.semester || current.order !== prior.order ||
              current.academicYear !== prior.academicYear || JSON.stringify(stagesForChapter(current)) !== JSON.stringify(stagesForChapter(prior))) {
            throw new Error('Acuan atau tahapan berubah. Muat ulang sebelum menyimpan.');
          }
          if (current.planItemKey) {
            // Keep original (including compact legacy) keys and never overwrite the plan order here.
            payload.planItemKey = current.planItemKey;
            payload.order = current.order;
            payload.semester = current.semester;
          }
          const changed = !sameStageColumns(stagesForChapter(current), stages);
          const moved = !current.planItemKey && (payload.planItemKey || semesterNumber(current.semester) !== semesterNumber(payload.semester));
          if (changed || moved) {
            const score = await tx.get(doc(db, 'assessmentScores', idForScore(current.classId, current.subjectId, chapterId)));
            if (score.exists() && Object.keys(score.data().scores || {}).length) {
              throw new Error('Bab bernilai tidak dapat dipindah, ditautkan ulang, atau diubah jumlah, urutan, ID dan jenis tahapannya. Label dan panduan tetap bisa diedit.');
            }
            if (changed && state.homeworks.some(hw => hw.chapterId === chapterId && hw.stageId && !stages.some(row => row.id === hw.stageId))) {
              throw new Error('Tahapan masih terhubung ke PR. Periksa tautan PR sebelum menghapus tahapan.');
            }
          }
          tx.update(target, payload);
          writeAccountActivity(tx, userUid, "plan-saved");
        });
        state.chapters = state.chapters.map((item) => item.id === chapterId ? { ...item, ...payload } : item);
        state.chapterId = chapterId;
      } else {
        const references = payload.planItemKey ? savedPlanItems(payload.classId, payload.subjectId) : [];
        const existing = state.chapters.find(item => item.classId === payload.classId && item.subjectId === payload.subjectId &&
          (item.academicYear === payload.academicYear || (!item.academicYear && payload.planItemKey)) &&
          (payload.planItemKey ? item.planItemKey === payload.planItemKey || resolvePlanReference(references, item.planItemKey)?.key === payload.planItemKey :
            !item.planItemKey && item.art?.type === payload.art?.type &&
            semesterNumber(item.semester) === semesterNumber(payload.semester) && chapterTitleKey(item.title) === chapterTitleKey(payload.title)));
        const artPart = payload.art?.type ? `${payload.art.type}:` : "";
        const identity = payload.planItemKey || `manual:${artPart}${payload.semester}:${chapterTitleKey(payload.title)}`;
        const canonical = await stableAssessmentId("ch_", [payload.classId, payload.subjectId, payload.academicYear, identity]);
        const newDoc = doc(db, "assessmentChapters", existing?.id || canonical);
        const newChapter = { ...payload, createdByUid: userUid, createdByName: userName, createdAt: serverTimestamp() };
        const saved = await runTransaction(db, async tx => {
          const old = await tx.get(newDoc);
          if (old.exists()) return old.data(); // Another save won; do not overwrite its teacher edits or stages.
          tx.set(newDoc, newChapter);
          writeAccountActivity(tx, userUid, "plan-saved");
          return newChapter;
        });
        state.chapters = [...state.chapters.filter(item => item.id !== newDoc.id), { id: newDoc.id, ...saved }];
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
        await saveHomework(doc(db, "homeworks", existingHomework.id), payload, userUid, existingHomework.createdByUid);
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
        await saveHomework(newDoc, newHomework, userUid, userUid, true);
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
      const sessionCount = document.querySelector("#assessmentStageSessionCount").value;
      const semester = document.querySelector("#assessmentChapterSemester").value;
      const academicYear = state.editorAcademicYear;
      const className = state.classes.find((item) => item.id === classId)?.name || "";
      const subjectName = state.subjects.find((item) => item.id === subjectId)?.name || "";
      const phase = phaseFromGrade(gradeFromClassName(className));
      if (!chapterTitle || !tpGlobal) {
        setNotice("Isi Judul Bab dan TP Global terlebih dahulu.", true);
        document.querySelector(!chapterTitle ? "#assessmentChapterTitle" : "#assessmentChapterTp").focus();
        return;
      }
      if (!phase || !subjectName || !validClassSubject(classId, subjectId) || !validPlanAcademicYear(academicYear) ||
          !["Semester 1", "Semester 2"].includes(semester) || !["auto", "2", "3", "4"].includes(sessionCount)) {
        return setNotice("Periksa kelas MI, mapel, semester, tahun ajaran, dan jumlah pertemuan sebelum menyusun tahapan.", true);
      }
      const context = {
        action: "generate_stages",
        classId,
        subjectId,
        className,
        subjectName,
        phase,
        semester,
        academicYear,
        chapterTitle,
        tpGlobal,
        sessionCount: sessionCount === "auto" ? "auto" : Number(sessionCount),
        iktp: document.querySelector("#assessmentChapterIktp").value.trim()
      };
      const art = editorArt(classId, subjectId);
      if (art) Object.assign(context, { artType: art.type, artThemeIds: [art.theme.id], artExtraTheme: art.extra });
      const sourceKey = state.editorSourceKey;
      const currentStages = readStageEditorRows();
      const teacherChangedStages = JSON.stringify(currentStages) !== JSON.stringify(state.dialogStageBaseline);
      const button = editor.querySelector('[data-assessment-action="generate-stages"]');
      const session = state.editorSession;
      button.disabled = true;
      button.textContent = "Menyusun...";
      setNotice("Menyusun tahapan dengan AI...");
      try {
        const result = await generateStagesWithAI(context, userUid);
        if (session !== state.editorSession || editor.hidden) return;
        if (!sameStagePeriod(context, { classId: document.querySelector("#assessmentChapterClass").value,
          subjectId: document.querySelector("#assessmentChapterSubject").value, semester: document.querySelector("#assessmentChapterSemester").value,
          academicYear: state.editorAcademicYear }) || chapterTitle !== document.querySelector("#assessmentChapterTitle").value.trim() ||
          tpGlobal !== document.querySelector("#assessmentChapterTp").value.trim() ||
          context.iktp !== document.querySelector("#assessmentChapterIktp").value.trim() ||
          sessionCount !== document.querySelector("#assessmentStageSessionCount").value || state.editorSourceKey !== sourceKey) {
          setNotice("Konteks atau jumlah pertemuan berubah. Hasil baru tidak diterapkan; susun ulang untuk pilihan terbaru.", true);
          return;
        }
        const changedWhileWaiting = JSON.stringify(readStageEditorRows()) !== JSON.stringify(currentStages);
        if (!changedWhileWaiting && (result.fromAI || !teacherChangedStages)) {
          renderStageEditorRows(generatedStageRows(result.stages, state.savedStageColumns));
          state.dialogStageBaseline = readStageEditorRows();
          state.generatedStageContext = context;
        }
        setNotice(result.accessMessage
          ? `${result.accessMessage} ${changedWhileWaiting || teacherChangedStages ? "Tahapan yang sudah Anda ubah tetap dipertahankan." : "Draf tahapan bawaan (bukan hasil AI) sudah disiapkan."}`
          : changedWhileWaiting ? "Tahapan yang diubah selama proses AI tetap dipertahankan." : result.fromAI
          ? "Draf tahapan dari AI siap. Silakan periksa dan sesuaikan sebelum menyimpan."
          : teacherChangedStages
            ? "AI tidak menghasilkan tahapan yang valid. Tahapan yang sudah Anda ubah tetap aman dan tidak diganti."
            : "AI tidak menghasilkan tahapan yang valid. Draf tahapan lokal (bukan hasil AI) sudah disiapkan.", Boolean(result.accessMessage));
      } finally {
        if (session === state.editorSession) { button.disabled = false; button.textContent = "Susun Otomatis dengan AI"; }
      }
    }
  });

  editor.addEventListener("change", (event) => {
    if (event.target.id === "assessmentChapterTitlePlan") {
      const reference = savedPlanItems(document.querySelector("#assessmentChapterClass").value, document.querySelector("#assessmentChapterSubject").value).find((item) => item.key === event.target.value);
      state.editorSourceKey = reference?.key || "";
      lockLinkedFields();
      refreshEditorArt(document.querySelector("#assessmentChapterClass").value, document.querySelector("#assessmentChapterSubject").value);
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

export { chapterEditor, gradeFromClassName, phaseFromGrade };
