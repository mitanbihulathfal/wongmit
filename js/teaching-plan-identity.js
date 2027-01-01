export const normalizedTitle = value => String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

const artsSubjectAliases = new Set(["seni dan budaya", "seni budaya", "sbdp", "sbk", "seni budaya dan prakarya",
  "seni budaya keterampilan", "seni budaya dan keterampilan", "seni dan budaya dan prakarya"]);
export const isArtsSubject = value => artsSubjectAliases.has(normalizedTitle(String(value ?? "").replace(/[^\p{L}\p{N}]+/gu, " ")));

export function matchingArtsPdf(title, type) {
  const names = String(title || "").toLowerCase().replace(/[^a-z]+/g, " ").match(/\bseni (?:rupa|musik|tari|teater)\b/g);
  return !names || names.includes(type.replace("-", " "));
}

export function referenceChoiceKey(uid, classId, subjectId, year, semester, artGroup = "") {
  return `wongmit.assessment.reference:${JSON.stringify([uid, classId, subjectId, year, semester, ...(artGroup ? [artGroup] : [])])}`;
}

export const planArtGroup = plan => plan?.art?.type || "legacy";

export function activePlanId(plans, semester, preferred, itemSemester) {
  const eligible = plans.filter(plan => (plan.items || []).some((item, index) => itemSemester(item, plan.semesterScope, index) === semester));
  return eligible.find(plan => plan.id === preferred)?.id || eligible[0]?.id || "";
}

export function planSourceKey(plan) {
  const material = plan.curriculum?.material;
  const source = plan.sourceType === "none" ? (material?.kind === "curated_book" ? `curated:${material.id}:${material.edition}` : "draft") :
    material?.selectionKey || "";
  const art = plan.art;
  return art ? JSON.stringify([source, art.type, [...(art.selectionIds || art.themes.map(theme => theme.id))].sort(), normalizedTitle(art.extra)]) : source;
}

export const samePlanScope = (plan, other) => ["className", "subjectId", "academicYear", "semesterScope", "sourceType"].every(key => plan[key] === other[key]);

export function selectedPlan(plan, indexes, itemSemester) {
  const selected = plan.items.map((item, index) => ({ item, index })).filter(({ index }) => indexes.has(index));
  const items = selected.map(({ item }) => item);
  const semesters = [...new Set(selected.map(({ item, index }) => itemSemester(item, plan.semesterScope, index)))];
  return { ...plan, items, semesterScope: semesters.length === 1 ? semesters[0] : plan.semesterScope };
}

export function identityOfItem(item, semester) {
  return item.referenceIdentity || `${semester}:${normalizedTitle(item.chapterTitle)}`;
}

function legacyTitle(value) {
  return String(value ?? "").trim().toLocaleLowerCase("id").replace(/\s+/g, " ");
}

export function planItemReference(plan, item, semester, index) {
  const identity = identityOfItem(item, semester);
  const key = `${plan.id}:${identity}`;
  const prefix = `${semester}:`;
  // Use the original title encoded in an existing identity after a teacher renames a row.
  const title = legacyTitle(item.chapterTitle);
  const originalPrefix = identity.match(/^Semester [12]:/)?.[0] || prefix;
  const original = identity.startsWith(originalPrefix) ? identity.slice(originalPrefix.length) : "";
  const aliases = new Set([title ? title : index + 1, title.replace(/\s+/g, "")]);
  if (original) aliases.add(original.replace(/\s+/g, ""));
  const legacyKeys = [...aliases].filter(Boolean).map(suffix => `${plan.id}:${originalPrefix}${suffix}`).filter(alias => alias !== key);
  return { plan, item, semester, identity, key, legacyKeys, order: index + 1 };
}

export function resolvePlanReference(references, key) {
  if (!key) return undefined;
  const exact = references.filter(reference => reference.key === key);
  const matches = exact.length ? exact : references.filter(reference => reference.legacyKeys.includes(key));
  return matches.length === 1 ? matches[0] : undefined;
}

export function movePlanRow(items, from, semester, position, selected) {
  if (!items[from] || !["Semester 1", "Semester 2"].includes(semester) || !Number.isInteger(position)) return null;
  const rows = items.map((item, index) => ({ item, index }));
  const [row] = rows.splice(from, 1);
  row.item = { ...row.item, semester };
  const group = rows.filter(entry => entry.item.semester === semester);
  group.splice(Math.max(0, Math.min(position, group.length)), 0, row);
  const ordered = ["Semester 1", "Semester 2"].flatMap(label => label === semester ? group : rows.filter(r => r.item.semester === label));
  ordered.push(...rows.filter(r => !["Semester 1", "Semester 2"].includes(r.item.semester)));
  return {
    items: ordered.map(({ item }, i) => ({ ...item, sourceOrder: i + 1 })),
    selected: new Set(ordered.flatMap(({ index }, i) => selected.has(index) ? [i] : [])),
    focus: ordered.indexOf(row)
  };
}

export function numberedTitle(title, number) {
  return `Bab ${number} — ${String(title || '').replace(/^bab\s+(?:[ivxlcdm]+|\d+)\b[\s.:–—-]*/i, '')}`;
}

export function mergePlanItems(existing, incoming, itemSemester, keepOld, reorder = false) {
  const byIdentity = new Map();
  const add = (item, scope, index, preserve) => {
    const semester = itemSemester(item, scope, index);
    const key = identityOfItem(item, semester);
    if (!byIdentity.has(key) || !preserve) byIdentity.set(key, { ...item, semester });
    else if (reorder) byIdentity.set(key, { ...byIdentity.get(key), referenceIdentity: key, semester, sourceOrder: item.sourceOrder });
  };
  if (existing) (existing.items || []).forEach((item, index) => add(item, existing.semesterScope, index, true));
  // A saved row may already carry a legacy identity. Match it by the full, spaced title only
  // when that title identifies exactly one existing row; never merge distinct titles by a compact key.
  const byTitle = new Map();
  for (const [key, row] of byIdentity) {
    const titleKey = `${row.semester}:${normalizedTitle(row.chapterTitle)}`;
    if (titleKey === key || key === `${row.semester}:${legacyTitle(row.chapterTitle)}` ||
        key === `${row.semester}:${legacyTitle(row.chapterTitle).replace(/\s+/g, "")}`) {
      byTitle.set(titleKey, byTitle.has(titleKey) ? null : key);
    }
  }
  incoming.items.forEach((item, index) => {
    const semester = itemSemester(item, incoming.semesterScope, index);
    const key = identityOfItem(item, semester);
    const title = normalizedTitle(item.chapterTitle);
    const matched = title && !byIdentity.has(key) && key === `${semester}:${title}` && byTitle.get(key);
    add(matched ? { ...item, referenceIdentity: matched } : item, incoming.semesterScope, index, keepOld);
  });
  // Preserve earlier teacher rows, but restore known source order when augmenting a selective save.
  return [...byIdentity.values()].sort((a, b) => (a.semester || '').localeCompare(b.semester || '') ||
    (a.sourceOrder ?? Number.MAX_SAFE_INTEGER) - (b.sourceOrder ?? Number.MAX_SAFE_INTEGER));
}

export async function stableAssessmentId(kind, parts, cryptoApi = globalThis.crypto) {
  const hash = await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  return kind + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function sourcePlanLabel(plan) {
  const material = plan.curriculum?.material;
  const book = material?.title || plan.sourceTitle || (plan.sourceType === "none" ? "Tanpa Buku · Draf" : "PDF pilihan guru");
  const edition = material?.year && !book.includes(String(material.year)) ? ` · edisi ${material.year}` : "";
  const art = plan.art ? `${plan.art.name} · ${plan.art.themes.map(theme => theme.title).join(", ")} · ` : "";
  return `${art}${book}${edition} · ${plan.semesterScope || "Cakupan belum diketahui"}`;
}
