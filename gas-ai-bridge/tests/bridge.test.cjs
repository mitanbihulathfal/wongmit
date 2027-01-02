const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const helpers = Object.fromEntries(Object.entries(require('../../js/teaching-plan-identity.js')));

const gas = ['Curriculum.gs', 'Code.gs'].map(file => readFileSync(join(__dirname, '..', file), 'utf8')).join('\n');
const frontend = readFileSync(join(__dirname, '../../js/pages/penilaian.js'), 'utf8');
const clientCode = frontend.slice(frontend.indexOf('const AI_ACCESS_MESSAGES ='), frontend.indexOf('export function renderPenilaian'));
const project = 'project-test';
const uid = 'user-test';
const now = 1_800_000_000;
const privateValue = 'MOCK_PRIVATE_DATA';
const tokenFor = (claims = {}) => 'mock.' + Buffer.from(JSON.stringify({
  aud: project, iss: `https://securetoken.google.com/${project}`, sub: uid,
  auth_time: now - 180, iat: now - 60, exp: now + 3000, ...claims
})).toString('base64url') + '.mock';
const token = tokenFor();
const tp = { action: 'generate_tp_cp', className: 'Kelas 4', grade: 4, phase: 'B',
  academicYear: '2026/2027', subjectName: 'IPA', semesterScope: 'Semester 1', sourceType: 'none', extraPrompt: 'PILIHAN_GURU' };
const item = { semester: 'Semester 1', chapterTitle: 'Bab 1', tp: 'Tujuan', iktp: 'Indikator' };
const plan = { cp: 'Capaian', items: [item], notes: 'Catatan' };
const text = JSON.stringify(plan);
const stageRequest = { action: 'generate_stages', chapterTitle: 'Benda', tpGlobal: 'Bentuk', sessionCount: 3, iktp: 'Amati' };
const stage = { id: 'p1', label: 'Awal', type: 'Formatif', guide: 'Amati' };
const stages = [stage, { ...stage, id: 'p2' }, { ...stage, id: 'p3', type: 'Sumatif' }];
const library = { ...tp, sourceType: 'library', bookId: 'book-test' };
const pdfBytes = Buffer.from('%PDF-1.7 mock');
const pdfLimit = 18 * 1024 * 1024;
const shortcutMime = 'application/vnd.google-apps.shortcut';
const chat = (content = text, choice = {}) => ({ choices: [{ message: { content }, finish_reason: 'stop', ...choice }] });
const reply = data => chat(JSON.stringify(data));
const gem = (value = text, candidate = {}) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: value }] }, ...candidate }] });
const firestorePath = `projects/${project}/databases/(default)/documents/`;
const profileFields = { isActive: { booleanValue: true }, role: { stringValue: 'guru' } };
const bookFields = { driveFileId: { stringValue: 'file-test' }, title: { stringValue: 'Judul Katalog' } };
const http = (status, body = { error: privateValue }) => ({ status, body });
const asResponse = out => {
  if (out instanceof Error) throw out;
  const body = out?.status ? out.body : out;
  return { getResponseCode: () => out?.status || 200, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body) };
};

function backend(options = {}) {
  const calls = [];
  const logs = [];
  const props = { FIREBASE_PROJECT_ID: project, FIREBASE_API_KEY: 'mock-firebase-key', LIBRARY_ROOT_FOLDER_ID: 'root-test',
    GROQ_API_KEY: 'mock-groq-key', OPENROUTER_API_KEY: 'mock-openrouter-key', GEMINI_API_KEY: 'mock-gemini-key', ...options.props };
  const requestToken = options.idToken ?? token;
  let index = 0;
  const iterator = entries => { let i = 0; return { hasNext: () => i < entries.length, next: () => entries[i++] }; };
  const folder = (id, parents = [], trashed = false) => ({ getId: () => id, isTrashed: () => trashed, getParents: () => iterator(parents) });
  const root = folder('root-test');
  const sub = folder('sub-test', [root]);
  const outside = folder('outside-test');
  const profile = options.profile ?? { name: firestorePath + 'users/' + uid, fields: options.profileFields || profileFields };
  const book = options.book ?? { name: firestorePath + 'digitalBooks/book-test', fields: options.bookFields || bookFields };
  const account = { localId: uid, validSince: String(now - 3600), ...options.account };
  const lookup = options.lookup ?? { users: [account] };

  function openFile(id, resourceKey) {
    calls.push({ type: 'drive', id, resourceKey });
    if (options.driveFailure || (id === 'target-test' && options.targetFailure)) throw new Error(privateValue);
    const isTarget = id === 'target-test';
    const bytes = options.bytes || pdfBytes;
    const parents = options.noParents ? [] : [isTarget ? (options.targetOutside ? outside : sub) :
      (options.outside ? outside : options.trashedParent ? folder('trash-test', [root], true) : sub)];
    return {
      getId: () => options.idMismatch ? 'wrong-file' : id,
      isTrashed: () => Boolean(options.trashed),
      getParents: () => iterator(parents),
      getMimeType: () => isTarget ? options.targetMime || 'application/pdf' : options.mime || 'application/pdf',
      getTargetId: () => options.targetId === undefined ? 'target-test' : options.targetId,
      getTargetResourceKey: () => options.resourceKey || null,
      getSize: () => options.size ?? bytes.length,
      getBlob: () => { calls.push({ type: 'blob' }); return { getBytes: () => bytes }; }
    };
  }

  const ctx = {
    Date: { now: () => now * 1000 + (options.clock?.() || 0) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => props[key] }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: value => ({ setMimeType: () => value }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (algorithm, bytes) => [...require('node:crypto').createHash(algorithm).update(Buffer.from(bytes)).digest()],
      newBlob: value => ({ getBytes: () => Buffer.from(value), getDataAsString: () => Buffer.from(value).toString('utf8') }),
      base64DecodeWebSafe: value => Buffer.from(value, 'base64url'),
      base64Encode: value => value === pdfBytes ? value.toString('base64') : 'mock-boundary'
    },
    DriveApp: { getFileById: openFile, getFileByIdAndResourceKey: openFile },
    UrlFetchApp: { fetch(url, init) {
      const payload = init.payload && JSON.parse(init.payload);
      const type = url.startsWith('https://identitytoolkit.googleapis.com/') ? 'auth' :
        url.startsWith('https://firestore.googleapis.com/') ? (url.includes('/users/') ? 'profile' : 'book') :
          url.startsWith('https://api.groq.com/') ? 'G' : url.startsWith('https://openrouter.ai/') ? 'O' :
            url.startsWith('https://generativelanguage.googleapis.com/') ? 'M' : 'unknown';
      calls.push({ type, url, init, payload });
      return asResponse(type === 'auth' ? lookup : type === 'profile' ? profile : type === 'book' ? book : options.queue?.[index++]);
    } },
    console: { log: () => assert.fail('unexpected GAS log'), warn: () => assert.fail('unexpected GAS log'), info: value => logs.push(value) }
  };
  vm.runInNewContext(gas, ctx);
  return { calls, logs, ctx, send(input, raw = false) {
    return JSON.parse(ctx.doPost({ postData: { contents: raw ? input : JSON.stringify({ idToken: requestToken, ...input }) } }));
  } };
}

function run(input, options, providers, ok = true) {
  const service = backend(options);
  const res = service.send(input);
  const providerCalls = service.calls.filter(call => ['G', 'O', 'M'].includes(call.type));
  assert.equal(providerCalls.map(call => call.type).join(''), providers);
  assert(!service.calls.some(call => call.type === 'unknown'));
  assert.equal(res.ok, ok);
  assert(!JSON.stringify(res).includes(privateValue));
  if (!ok) assert(res.error && res.error === res.message);
  return { ...service, res, providerCalls };
}

test('1A: prompt JSON parse and first-provider response shape', () => {
  const { res, providerCalls: [{ payload }] } = run(tp, { queue: [chat()] }, 'G');
  assert.deepEqual(res, { ok: true, ...plan });
  assert.equal(payload.model, 'openai/gpt-oss-120b');
  assert.equal(payload.response_format.type, 'json_object');
  const prompt = payload.messages[1].content;
  assert(prompt.includes('PILIHAN_GURU') && prompt.includes('MODE TANPA BUKU'));
  assert(JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1)).items[0].iktp);
});

const fallbackFailures = {
  blank: chat('  '), empty: chat(''), null: chat(null), object: chat(plan), array: chat([]), noChoices: {},
  badEnvelope: '{', noEnvelope: '', html: '<html>', network: new Error(privateValue), rate: http(429, chat()),
  auth: http(401, chat()), server: http(503, chat()), api: { ...chat(), error: { message: privateValue } },
  cut: chat('{"cp":'), bad: chat('not JSON'), length: chat(text, { finish_reason: 'length' }),
  refusal: chat(text, { message: { content: text, refusal: 'no' } }), badCP: reply({ ...plan, cp: ' ' }),
  emptyItems: reply({ ...plan, items: [] }), invalidItem: reply({ ...plan, items: [item, null] }),
  badNotes: reply({ ...plan, notes: { text: privateValue } }), wrongScope: reply({ ...plan, items: [{ ...item, semester: 2 }] }),
  badSemester: reply({ ...plan, items: [{ ...item, semester: 'Semester 3' }] }), falseOk: reply({ ...plan, ok: false }),
  wrongAction: reply({ stages })
};
for (const key of Object.keys(item)) fallbackFailures['missing ' + key] = reply({ ...plan, items: [item, { ...item, [key]: ' ' }] });
for (const [name, bad] of Object.entries(fallbackFailures)) test('1A: Groq → OpenRouter: ' + name, () => {
  const { res, providerCalls } = run(tp, { queue: [bad, chat()] }, 'GO');
  assert.equal(providerCalls[1].payload.model, 'openrouter/free');
  assert.deepEqual(res.items, [item]);
});

test('1A: nested OpenRouter error → Gemini multipart', () => {
  const { res, providerCalls } = run(tp, { queue: [chat(''), chat(text, { error: { message: privateValue } }), gem('', {
    content: { parts: [{ thought: true, text: privateValue }, { text: text.slice(0, 6) }, { text: text.slice(6) }] }
  })] }, 'GOM');
  assert.deepEqual(res, { ok: true, ...plan });
  assert(providerCalls[2].url.endsWith('/gemini-3.1-flash-lite:generateContent'));
  assert.equal(providerCalls[2].init.headers['x-goog-api-key'], 'mock-gemini-key');
  assert.equal(providerCalls[2].payload.contents[0].parts.length, 1);
});
test('1A: all provider errors sanitized', () => run({ ...tp, extraPrompt: privateValue },
  { queue: [new Error(privateValue), { error: privateValue }, http(500)] }, 'GOM', false));
test('1A: model overrides', () => {
  const { providerCalls } = run(tp, { props: { GROQ_MODEL: ' custom ', OPENROUTER_MODEL: 'org/test:free', GEMINI_MODEL: 'mock-gem' },
    queue: [{}, {}, gem()] }, 'GOM');
  assert.equal(providerCalls[0].payload.model, 'custom');
  assert.equal(providerCalls[1].payload.model, 'org/test:free');
  assert(providerCalls[2].url.endsWith('/mock-gem:generateContent'));
});
test('1A: skip missing provider key, ignore paid OpenRouter model', () => {
  const { providerCalls } = run(tp, { props: { GROQ_API_KEY: '', OPENROUTER_MODEL: 'org/test' }, queue: [chat()] }, 'O');
  assert.equal(providerCalls[0].payload.model, 'openrouter/free');
});
test('1A: no provider keys', () => run(tp, { props: { GROQ_API_KEY: '', OPENROUTER_API_KEY: '', GEMINI_API_KEY: '' } }, '', false));
test('1A: optional notes, JSON fence, normalized semester', () => {
  const { res } = run({ ...tp, semesterScope: 'Semester 2' }, { queue: [chat('```json\n' +
    JSON.stringify({ cp: 'test', items: [{ ...item, semester: 'Genap' }] }) + '\n```')] }, 'G');
  assert.equal(res.notes, '');
  assert.equal(res.items[0].semester, 'Semester 2');
});
test('1A: local upload text retained through fallback', () => {
  const { providerCalls } = run({ ...tp, sourceType: 'upload_pdf', extractedText: privateValue }, { queue: [{}, {}, gem()] }, 'GOM');
  for (const { payload } of providerCalls) {
    assert(JSON.stringify(payload).includes(privateValue));
    assert(!JSON.stringify(payload).includes('MODE TANPA BUKU'));
  }
});
for (const [key, value] of Object.entries({ action: 'oops', grade: 3, phase: 'A', academicYear: '-', sourceType: 'other', semesterScope: '3 Semester' })) {
  test('1A: invalid ' + key, () => run({ ...tp, [key]: value }, {}, '', false));
}
test('1A: malformed request', () => { const s = backend(); assert.equal(s.send('{', true).ok, false); assert.deepEqual(s.calls, []); });
test('1A: empty local upload', () => run({ ...tp, sourceType: 'upload_pdf', extractedText: '  ' }, {}, '', false));
test('1A: manual stages', () => {
  const { res, providerCalls } = run(stageRequest, { queue: [reply({ stages })] }, 'G');
  assert.deepEqual(res, { ok: true, stages });
  assert(providerCalls[0].payload.messages[1].content.includes('TEPAT 3'));
});
test('1A: legacy stage array and implicit action (authenticated)', () => run({ ...stageRequest, action: undefined }, { queue: [reply(stages)] }, 'G'));
for (const [key, value] of Object.entries({ empty: [], wrong: plan, duplicate: [stage, stage], guide: [{ ...stage, guide: ' ' }],
  label: [{ ...stage, label: null }], id: [{ ...stage, id: '' }], type: [{ ...stage, type: 'Unknown' }] })) {
  test('1A: invalid stages ' + key, () => run(stageRequest, { queue: [reply({ stages: value }), reply(stages)] }, 'GO'));
}
test('1A: all stages invalid', () => run(stageRequest, { queue: [reply([]), reply(plan), gem('{"stages":[]}')] }, 'GOM', false));

test('1A: Gemini-only PDF with inline attachment in a subfolder', () => {
  const { calls, providerCalls: [{ payload }], res } = run(library, { queue: [gem()] }, 'M');
  assert.deepEqual(calls.map(c => c.type), ['auth', 'profile', 'book', 'drive', 'blob', 'M']);
  const { curriculum, ...output } = res;
  assert.deepEqual(output, { ok: true, ...plan });
  assert.equal(curriculum.material.title, 'Judul Katalog');
  assert.match(curriculum.material.selectionKey, /^catalog:book-test:[a-f0-9]{64}$/);
  const [prompt, attachment] = payload.contents[0].parts;
  assert(prompt.text.includes('Judul Katalog') && !prompt.text.includes('MODE TANPA BUKU'));
  assert.deepEqual(attachment.inlineData, { mimeType: 'application/pdf', data: pdfBytes.toString('base64') });
});
test('1A: accept simulated 18 MiB boundary', () => run(library, { bytes: { length: pdfLimit }, queue: [gem()] }, 'M'));
for (const [name, patch, options] of [
  ['no Gemini', {}, { props: { GEMINI_API_KEY: '' } }], ['no catalog ID', { bookId: '' }, {}],
  ['Drive failure', {}, { driveFailure: true }], ['empty PDF', {}, { size: 0 }],
  ['not PDF', {}, { mime: 'text/plain' }], ['over 18 MiB', {}, { size: pdfLimit + 1 }]
]) test('1A: PDF ' + name, () => {
  const { calls } = run({ ...library, ...patch }, options, '', false);
  assert(!calls.some(call => call.type === 'blob'));
});
for (const [name, bad] of Object.entries({ rate: http(429), network: new Error(privateValue),
  blocked: { ...gem(), promptFeedback: { blockReason: 'SAFETY' } }, error: { error: { message: privateValue } },
  incomplete: gem(text, { finishReason: 'MAX_TOKENS' }), empty: gem('', { content: { parts: [] } }), nonText: gem(123),
  badJSON: gem('{'), badItems: gem('{"cp":"test","items":[]}'), unreadable: gem(JSON.stringify({ error: privateValue })) })) {
  test('1A: Gemini-only PDF failure: ' + name, () => run(library, { queue: [bad] }, 'M', false));
}

function client(service, options = {}) {
  const requests = [];
  const auth = { currentUser: { uid, getIdToken: async () => token } };
  if ('user' in options) auth.currentUser = options.user;
  const ctx = { ...helpers, editorArt: () => null, AI_ENDPOINT: 'mock-local', auth, fetch: async (url, init) => {
    requests.push({ url, init });
    if (options.fetchError) throw new Error(privateValue);
    if (options.switchUser) auth.currentUser = null;
    const res = service.send(init.body, true);
    return { ok: true, json: async () => res };
  }, ...options.globals };
  vm.runInNewContext(clientCode, ctx);
  return { ctx, requests };
}
for (const valid of [true, false]) test('1A: frontend stage integration, fromAI=' + valid, async () => {
  const service = backend({ queue: valid ? [reply({ stages })] : [reply([]), reply(plan), gem('{"stages":[]}')] });
  const { ctx } = client(service);
  const res = await ctx.generateStagesWithAI({ ...stageRequest, sessionCount: 'auto' }, uid);
  assert.equal(res.fromAI, valid);
  const calls = service.calls.filter(call => ['G', 'O', 'M'].includes(call.type));
  assert.equal(calls.length, valid ? 1 : 3);
  assert(calls.every(c => (c.payload.messages?.[1].content || c.payload.contents[0].parts[0].text).includes('2 sampai 4')));
  if (valid) assert.equal(JSON.stringify(res.stages), JSON.stringify(stages));
  else { assert.equal(res.stages.length, 4); assert.equal(res.stages[3].type, 'Sumatif'); }
});

const P = 'profile', A = 'auth';
for (const [name, patch, options, code, expected] of [
  ['missing token', { idToken: undefined }, {}, 'AUTH_REQUIRED', []],
  ['empty token', { idToken: '' }, {}, 'AUTH_REQUIRED', []],
  ['wrong token type', { idToken: 1 }, {}, 'AUTH_INVALID', []],
  ['malformed token', { idToken: 'bad-token' }, {}, 'AUTH_INVALID', []],
  ['very long token', { idToken: 'x'.repeat(8193) }, {}, 'AUTH_INVALID', []],
  ['token rejected by Auth', {}, { lookup: http(400, { error: { message: 'INVALID_ID_TOKEN' } }) }, 'AUTH_INVALID', [A]],
  ['expired token', { idToken: tokenFor({ exp: now }) }, {}, 'AUTH_INVALID', [A]],
  ['revoked token even when iat is recent', {}, { account: { validSince: String(now - 120) } }, 'AUTH_INVALID', [A]],
  ['wrong project', { idToken: tokenFor({ aud: 'other-project' }) }, {}, 'AUTH_INVALID', [A]],
  ['wrong issuer', { idToken: tokenFor({ iss: 'https://securetoken.google.com/other-project' }) }, {}, 'AUTH_INVALID', [A]],
  ['subject mismatch', { idToken: tokenFor({ sub: 'other-user' }) }, {}, 'AUTH_INVALID', [A]],
  ['disabled account', {}, { account: { disabled: true } }, 'AUTH_INVALID', [A]],
  ['tenant token', { idToken: tokenFor({ firebase: { tenant: 'other' } }) }, {}, 'AUTH_INVALID', [A]],
  ['Auth response lacks revocation boundary', {}, { account: { validSince: undefined } }, 'AUTH_UNAVAILABLE', [A]],
  ['Auth response lacks account', {}, { lookup: { users: [] } }, 'AUTH_INVALID', [A]],
  ['missing Auth key', {}, { props: { FIREBASE_API_KEY: '' } }, 'AUTH_UNAVAILABLE', []],
  ['missing Firebase project', {}, { props: { FIREBASE_PROJECT_ID: '' } }, 'AUTH_UNAVAILABLE', []],
  ['Auth unavailable', {}, { lookup: http(503) }, 'AUTH_UNAVAILABLE', [A]],
  ['Auth redirect denied', {}, { lookup: http(302) }, 'AUTH_UNAVAILABLE', [A]],
  ['Auth fetch throws', {}, { lookup: new Error(privateValue) }, 'AUTH_UNAVAILABLE', [A]],
  ['Auth JSON invalid', {}, { lookup: '{' }, 'AUTH_UNAVAILABLE', [A]],
  ['inactive user', {}, { profileFields: { ...profileFields, isActive: { booleanValue: false } } }, 'ACCESS_DENIED', [A, P]],
  ['active must be boolean', {}, { profileFields: { ...profileFields, isActive: { stringValue: 'true' } } }, 'ACCESS_DENIED', [A, P]],
  ['role not permitted even with client admin', { uid: 'fake-admin', role: 'Admin' },
    { profileFields: { ...profileFields, role: { stringValue: 'student' } } }, 'ACCESS_DENIED', [A, P]],
  ['admin only in secondary roles', {}, { profileFields: { isActive: { booleanValue: true },
    roles: { arrayValue: { values: [{ stringValue: 'Admin' }] } } } }, 'ACCESS_DENIED', [A, P]],
  ['profile missing', {}, { profile: http(404) }, 'ACCESS_DENIED', [A, P]],
  ['profile denied by rules', {}, { profile: http(403) }, 'ACCESS_DENIED', [A, P]],
  ['Firestore rejects token', {}, { profile: http(401) }, 'AUTH_INVALID', [A, P]],
  ['Firestore unavailable', {}, { profile: http(503) }, 'AUTH_UNAVAILABLE', [A, P]],
  ['Firestore network failure', {}, { profile: new Error(privateValue) }, 'AUTH_UNAVAILABLE', [A, P]],
  ['Firestore response for wrong document', {}, { profile: { name: firestorePath + 'users/other', fields: profileFields } }, 'AUTH_UNAVAILABLE', [A, P]]
]) test('1B.1: ' + name + ' stops before catalog, Drive, and AI', () => {
  const { res, calls } = run({ ...library, ...patch }, options, '', false);
  assert.equal(res.code, code);
  assert.deepEqual(calls.map(call => call.type), expected);
});

test('1B.1: implicit stages must authenticate', () => {
  const { res, calls } = run({ ...stageRequest, action: undefined, idToken: undefined }, {}, '', false);
  assert.equal(res.code, 'AUTH_REQUIRED');
  assert.deepEqual(calls, []);
});
test('1B.1: authorized headmaster through roles list per rules', () => run(tp, {
  profileFields: { ...profileFields, role: { stringValue: 'other' }, roles: { arrayValue: { values: [{ stringValue: 'Kepala_Sekolah' }] } } },
  queue: [chat()]
}, 'G'));

for (const [name, patch, options] of [
  ['raw Drive ID from client', { driveFileId: 'other-file' }, {}], ['raw Drive URL from client', { driveUrl: 'ignored' }, {}],
  ['invalid catalog path', { bookId: 'other/book' }, {}], ['encoded catalog path', { bookId: '%2fother' }, {}],
  ['catalog entry missing', {}, { book: http(404) }], ['catalog entry denied', {}, { book: http(403) }],
  ['catalog Firestore down', {}, { book: http(503) }], ['catalog missing Drive fields', {}, { bookFields: {} }],
  ['conflicting catalog pointers', {}, { bookFields: { ...bookFields, driveUrl: { stringValue: 'https://drive.google.com/file/d/other/view' } } }],
  ['non-Drive URL in catalog', {}, { bookFields: { driveUrl: { stringValue: 'https://drive.example/file/d/file-test/view' } } }],
  ['missing library root', {}, { props: { LIBRARY_ROOT_FOLDER_ID: '' } }], ['library with own text', { extractedText: 'unauthorized' }, {}]
]) test('1B.1: ' + name + ' never opens Drive', () => {
  const { calls } = run({ ...library, ...patch }, options, '', false);
  assert(!calls.some(call => call.type === 'drive' || call.type === 'blob'));
});

for (const [name, options] of Object.entries({
  'outside root': { outside: true }, 'no provable parents': { noParents: true }, 'trashed parent': { trashedParent: true },
  'trashed file': { trashed: true }, 'different returned file': { idMismatch: true },
  'shortcut outside root': { mime: shortcutMime, outside: true }, 'target outside root': { mime: shortcutMime, targetOutside: true },
  'missing target': { mime: shortcutMime, targetId: null }, 'failed target lookup': { mime: shortcutMime, targetFailure: true },
  'shortcut to shortcut': { mime: shortcutMime, targetMime: shortcutMime }
})) test('1B.1: ' + name + ' never reads blob or calls provider', () => {
  const { calls } = run(library, options, '', false);
  assert(!calls.some(call => call.type === 'blob'));
});

test('1B.1: safe shortcut resolves a verified PDF target using resource key', () => {
  const { calls } = run(library, { mime: shortcutMime, resourceKey: 'mock-resource-key', queue: [gem()] }, 'M');
  assert.deepEqual(calls.filter(c => c.type === 'drive').map(c => [c.id, c.resourceKey]),
    [['file-test', undefined], ['target-test', 'mock-resource-key']]);
});
test('1B.1: legacy catalog URL works only via server catalog lookup', () => {
  const { calls } = run(library, { bookFields: { driveUrl: { stringValue: 'https://drive.google.com/file/d/file-test/view' } }, queue: [gem()] }, 'M');
  assert(calls.some(c => c.type === 'drive' && c.id === 'file-test'));
});
test('1B.1: size change prevents sending blob', () => run(library, { size: pdfBytes.length + 1 }, '', false));

for (const [name, body] of Object.entries({ 'none with text': { ...tp, extractedText: 'provided' },
  'none with book ID': { ...tp, bookId: 'book-test' }, 'upload with book ID': { ...tp, sourceType: 'upload_pdf', extractedText: 'pdf', bookId: 'book-test' },
  'stages with a source': { ...stageRequest, sourceType: 'library', bookId: 'book-test' },
  'token copied into prompt': { ...tp, extraPrompt: token } })) test('1B.1: reject ' + name, () => {
  const { calls } = run(body, {}, '', false);
  assert(calls.every(c => [A, P].includes(c.type)));
});
for (const extraPrompt of ['a'.repeat(327680), '字'.repeat(110000)]) test('1B.1: reject oversized request (' + extraPrompt[0] + ') before fetch', () => {
  const { res, calls } = run({ ...tp, extraPrompt }, {}, '', false);
  assert.match(res.error, /320 KiB/);
  assert.deepEqual(calls, []);
});

test('1B.1: only Auth and Firestore receive token, no client UID trusted', () => {
  const { calls, providerCalls, res } = run({ ...library, uid: 'other-user', role: 'Admin' }, { queue: [gem()] }, 'M');
  const [lookup, profile, book] = calls;
  assert.deepEqual(lookup.payload, { idToken: token });
  assert.match(lookup.url, /accounts:lookup\?key=mock-firebase-key$/);
  assert.match(profile.url, /\/users\/user-test\?/);
  assert.match(book.url, /\/digitalBooks\/book-test\?/);
  for (const c of [lookup, profile, book]) {
    assert.equal(c.init.followRedirects, false);
    assert(!c.url.includes(token));
  }
  for (const c of [profile, book]) assert.equal(c.init.headers.Authorization, 'Bearer ' + token);
  for (const c of providerCalls) assert(!JSON.stringify(c).includes(token));
  assert(!JSON.stringify(res).includes(token));
});

test('1B.1: browser TP/CP submits bookId but retains no request token/source in plan', async () => {
  const service = backend({ queue: [gem()] });
  let savedPlan;
  const { ctx, requests } = client(service, { globals: {
    state: { books: [{ id: library.bookId, title: 'Nama Tampilan', driveFileId: 'untrusted-local' }], academicYear: tp.academicYear },
    sourceSelect: { value: 'library' }, userUid: uid, document: { querySelector: selector => ({ value: ({
      '#tpBook': library.bookId, '#tpSemester': tp.semesterScope, '#tpExtraPrompt': '' })[selector] }) },
    academicContextForPlan: () => ({ classId: 'class-test', className: tp.className, grade: tp.grade, phase: tp.phase }),
    selectedSubjectForPlan: () => ({ id: 'subject-test', name: tp.subjectName }), clean: value => String(value ?? '').trim(),
    generatorStatus: { classList: { remove() {} } }, showGeneratedPlan: value => { savedPlan = value; }, setTimeout, clearTimeout
  } });
  const start = frontend.indexOf('const sourceType = sourceSelect.value; let extractedText');
  const end = frontend.indexOf('} else if (action === "save")', start);
  assert(start >= 0 && end > start);
  await vm.runInNewContext('(async () => {' + frontend.slice(start, end) + '})()', ctx);
  assert.equal(requests.length, 1);
  const { init } = requests[0];
  assert.deepEqual(JSON.parse(JSON.stringify(init.headers)), { 'Content-Type': 'text/plain;charset=utf-8' });
  const wire = JSON.parse(init.body);
  assert.equal(wire.idToken, token);
  assert.equal(wire.bookId, library.bookId);
  for (const key of ['driveFileId', 'driveUrl', 'sourceTitle', 'extractedText']) assert(!(key in wire));
  for (const key of ['idToken', 'bookId', 'extractedText']) assert(!(key in savedPlan));
  assert.equal(savedPlan.sourceTitle, 'Nama Tampilan');
});

for (const [name, options, expectedCode, count] of [
  ['no Firebase session', { user: null }, /Masuk ke WONG MIT/, 0],
  ['wrong session for the open page', { user: { uid: 'other', getIdToken: async () => token } }, /Masuk ke WONG MIT/, 0],
  ['Firebase token refresh fails', { user: { uid, getIdToken: async () => { throw new Error(privateValue); } } }, /Sesi AI/, 0],
  ['session changes during fetch', { switchUser: true }, /Sesi AI/, 1],
  ['backend rejects auth', {}, /Sesi AI/, 1]
]) test('1B.1: stage fallback is not AI on ' + name, async () => {
  const service = backend({ lookup: http(400) });
  const { ctx, requests } = client(service, options);
  const fallback = await ctx.generateStagesWithAI({ ...stageRequest, sessionCount: 'auto' }, uid);
  assert.equal(requests.length, count);
  if (count) assert.equal(JSON.parse(requests[0].init.body).idToken, token);
  assert.equal(fallback.fromAI, false);
  assert.match(fallback.accessMessage, expectedCode);
  assert.equal(fallback.stages.length, 4);
  assert(!JSON.stringify(fallback).includes(token));
});

for (const edited of [false, true]) test('1B.1: stage editor shows auth error and preserves edits=' + edited, async () => {
  const service = backend({ lookup: http(400) });
  let rendered = null;
  let notice = null;
  const rows = edited ? [stage] : [];
  const button = {};
  const { ctx } = client(service, { globals: {
    userUid: uid, action: 'generate-stages', state: { classes: [{ id: '1', name: '4A' }], subjects: [{ id: '1', name: 'IPA' }], editorAcademicYear: tp.academicYear, editorSession: 1, dialogStageBaseline: [] },
    document: { querySelector: selector => ({ value: selector === '#assessmentChapterSemester' ? 'Semester 1' : selector === '#assessmentStageSessionCount' ? 'auto' : '1' }) }, editor: { hidden: false, querySelector: () => button },
    validClassSubject: () => true, gradeFromClassName: () => 4, phaseFromGrade: () => 'B',
    readStageEditorRows: () => rows, clean: value => value.trim(), renderStageEditorRows: value => { rendered = value; },
    setNotice: (...args) => { notice = args; }
  } });
  const start = frontend.indexOf('if (action === "generate-stages")');
  const end = frontend.indexOf('\n  });', start);
  assert(start >= 0 && end > start);
  await vm.runInNewContext('(async () => {' + frontend.slice(start, end) + '})()', ctx);
  assert.equal(button.disabled, false);
  assert.equal(notice[1], true);
  assert.match(notice[0], /Sesi AI tidak valid/);
  if (edited) { assert.equal(rendered, null); assert.match(notice[0], /dipertahankan/); }
  else { assert.equal(rendered.length, 4); assert.match(notice[0], /bukan hasil AI/); }
  assert.deepEqual(service.calls.map(c => c.type), ['auth']);
});

const second = { ...item, semester: 'Semester 2', chapterTitle: 'Bab 2 - Materi Lanjutan' };
const missingSecond = { ...plan, items: [{ ...item, semester: 'Ganjil' }, item] };
const missingFirst = { ...plan, items: [{ ...second, semester: 'Genap' }, second] };
const both = { ...plan, items: [item, second] };
const yearRequest = { ...tp, semesterScope: '2 Semester' };
const evidence = { 'Semester 1': 'Semester I: Bab 1', 'Semester 2': 'Semester II: Bab 2 - Materi Lanjutan' };
const pdfText = Object.values(evidence).join('\n');
const pdfRequest = { ...yearRequest, sourceType: 'upload_pdf', extractedText: pdfText };
const grounded = { ...both, semesterEvidence: evidence };
const gemReply = value => gem(JSON.stringify(value));

test('2.2 E: only bounded, contiguous annual PDF contents permit a 2+1 mapping', () => {
  const lines = ['Daftar Isi', 'Bab I Angka .... 1', 'Bab II Bentuk .... 12', 'Bab III Data .... 23', 'Glosarium .... 35'];
  const extractedText = lines.join('\n');
  const items = lines.slice(1,4).map((line, i) => ({ ...item, chapterTitle: line.split(' ....')[0], semester: i < 2 ? 'Semester 1' : 'Semester 2' }));
  const { res } = run({ ...pdfRequest, subjectName: 'MTK', extractedText }, { queue: [reply({items: [...items].reverse()})] }, 'G');
  assert.deepEqual(res.items, items);
  assert.equal(res.curriculum.material.kind, 'teacher_pdf');
  assert.match(res.curriculum.material.semesterBasis, /Pemetaan WONG MIT/);
  const { ctx } = backend();
  for (const text of [lines.slice(0,4).join('\n'), extractedText.replace(lines[2], ''), extractedText.replace(lines[3], '[HALAMAN PDF DILEWATI]'), 'Semester II\n'+extractedText]) assert.equal(ctx.completePdfYear(text), null);
});

test('1B.2: only Semester 2 accepted; mixed and Semester 1 responses fall through to Gemini', () => {
  const { res } = run({ ...tp, semesterScope: 'Semester 2' }, {
    queue: [reply(both), reply(plan), gemReply({ ...plan, items: [second] })]
  }, 'GOM');
  assert.deepEqual(res.items, [second]);
});
test('1B.2: only Semester 1 accepted; mixed output falls through to OpenRouter', () => {
  assert.deepEqual(run(tp, { queue: [reply(both), reply(plan)] }, 'GO').res.items, [item]);
});
test('1B.2: both semesters must be filled; aliases normalize before coverage check', () => {
  const { res } = run(yearRequest, { queue: [reply(missingSecond), reply(missingFirst),
    gemReply({ ...both, items: [{ ...item, semester: 'Ganjil' }, { ...second, semester: 2 }] })] }, 'GOM');
  assert.deepEqual(res.items, both.items);
});
test('1B.2: exhausted text fallback explains missing coverage and does not return a partial plan', () => {
  const { res } = run(yearRequest, { queue: [reply(missingSecond), reply(missingFirst), gemReply(missingSecond)] }, 'GOM', false);
  assert.match(res.error, /lengkap untuk cakupan 2 Semester/);
  assert(!('items' in res));
});
test('1B.2: uploaded PDF fallback reuses extracted text and validates both semester sections', () => {
  const wrongChapter = { ...both, items: [item, { ...second, chapterTitle: 'Bab 3 - Bukan dari PDF' }] };
  const { res, providerCalls } = run(pdfRequest, { queue: [reply(missingSecond), reply(wrongChapter), gemReply(both)] }, 'GOM');
  assert.deepEqual(res.items, both.items);
  assert(!('semesterEvidence' in res));
  for (const { payload } of providerCalls) {
    const prompt = payload.messages?.[1].content || payload.contents[0].parts[0].text;
    assert(prompt.includes(pdfText));
    assert.match(prompt, /bukan bukti verifikasi dokumen CP resmi/);
    assert.doesNotMatch(prompt, /MODE TANPA BUKU/);
  }
});
for (const [name, extractedText, result] of [
  ['one semester plus invented second quote', evidence['Semester 1'], grounded],
  ['existing chapter assigned to the wrong semester', pdfText, { ...grounded, items: [{ ...item, semester: 'Semester 2' }, { ...second, semester: 'Semester 1' }] }],
  ['invented chapter under a real label', pdfText, { ...grounded, items: [item, { ...second, chapterTitle: 'Bab fiktif' }] }],
  ['repeated chapter relabeled as second semester', pdfText + '\nBab 1', { ...grounded, items: [item, { ...item, semester: 'Semester 2' }] }],
  ['provider explicitly reports insufficient source', pdfText, { error: 'INSUFFICIENT_REFERENCE' }]
]) test('1B.2: PDF upload rejects ' + name, () => {
  const { res } = run({ ...pdfRequest, extractedText }, { queue: [reply(result), reply(result), gemReply(result)] },
    extractedText === evidence['Semester 1'] ? '' : 'GOM', false);
  assert.match(res.error, /Referensi PDF belum cukup.*2 Semester/);
});
for (const [name, output] of [
  ['one semester only', missingSecond], ['both labels without evidence', both],
  ['chapter missing from its evidence', { ...grounded, semesterEvidence: { ...evidence, 'Semester 2': 'Semester II' } }],
  ['explicit insufficient reference', { error: 'INSUFFICIENT_REFERENCE' }]
]) test('1B.2: library rejects ' + name + ' without text fallback', () => {
  const { res, calls } = run({ ...library, semesterScope: '2 Semester' }, { queue: [gemReply(output)] }, 'M', false);
  assert.match(res.error, /Referensi PDF belum cukup.*2 Semester/);
  assert.deepEqual(calls.map(c => c.type), ['auth', 'profile', 'book', 'drive', 'blob', 'M']);
});
test('1B.2: library accepts both semesters with matching documentary evidence in Gemini response', () => {
  const { res } = run({ ...library, semesterScope: '2 Semester' }, { queue: [gemReply(grounded)] }, 'M');
  assert.deepEqual(res.items, both.items);
});
test('1B.2: single-semester PDF insufficiency does not change source mode', () => {
  const { res, providerCalls } = run({ ...pdfRequest, semesterScope: 'Semester 2' }, { queue: [reply({ error: 'INSUFFICIENT_REFERENCE' }), {}, {}] }, 'GOM', false);
  assert.match(res.error, /Referensi PDF belum cukup.*Semester 2/);
  assert(providerCalls.every(call => !JSON.stringify(call.payload).includes('MODE TANPA BUKU')));
});

const regressionPdf = [
  'DAFTAR ISI', 'Semester', 'Ⅰ (Ganjil)', 'BAB I BELAJAR SURAH AL- \'A LAQ', 'A. Subbagian ..... 6',
  'BAB II BELAJAR SURAH AL-QADR .... 26', 'Penilaian Akhir Semester .... 64',
  'Smt. ke-2 (Genap)', 'BAB V', 'BELAJAR SURAH AD-DUHA .... 74', 'BAB VI BELAJAR SURAH AL-INSYIRAH',
  'Penilaian Akhir Tahun .... 127', 'DAFTAR GAMBAR', 'SEMESTER GANJIL', 'Kompetensi inti', 'SEMESTER GENAP'
].join('\n');
const regressionEvidence = {
  'Semester 1': 'Semester\nⅠ (Ganjil)\nBAB I BELAJAR SURAH AL- \'A LAQ\nBAB II BELAJAR SURAH AL-QADR .... 26',
  'Semester 2': 'Smt. ke-2 (Genap)\nBAB V\nBELAJAR SURAH AD-DUHA .... 74\nBAB VI BELAJAR SURAH AL-INSYIRAH'
};
const regressionItems = [
  { ...item, semester: 'Semester: 1', chapterTitle: 'Bab 1 — Belajar Surah Al-‘Alaq' },
  { ...item, semester: 'Ⅰ', chapterTitle: 'Bab II Belajar Surah Al-Qadr' },
  { ...second, semester: 'Smt. 2', chapterTitle: 'Bab V Belajar Surah Ad-Duha' },
  { ...second, semester: 'Genap', chapterTitle: 'Bab VI Belajar Surah Al-Insyirah' }
];
for (const sourceType of ['upload_pdf', 'library']) {
  const upload = sourceType === 'upload_pdf';
  const request = upload ? { ...pdfRequest, extractedText: regressionPdf, sourceTitle: 'Buku 2020.pdf' } :
    { ...library, semesterScope: '2 Semester' };
  const provider = upload ? 'G' : 'M';
  const respond = upload ? reply : gemReply;
  test(`2.1: ${sourceType} maps variant labels and PDF chapter titles without relying on model output order`, () => {
    const { res } = run(request, { queue: [respond({ ...both, items: [...regressionItems].reverse(),
      semesterEvidence: upload ? { 'Semester 2': 'not from the upload' } : regressionEvidence })] }, provider);
    assert.deepEqual(res.items.map(ch => ch.semester), ['Semester 1', 'Semester 1', 'Semester 2', 'Semester 2']);
    assert.equal(res.items[0].chapterTitle, "BAB I BELAJAR SURAH AL- 'A LAQ");
    assert.equal(res.items[2].chapterTitle, 'BAB V BELAJAR SURAH AD-DUHA');
  });
  for (const [name, patch] of [
    ['moved chapter', { semester: 'Semester 1' }],
    ['partial chapter', { chapterTitle: 'Bab V Belajar Surah' }],
    ['invented chapter', { chapterTitle: 'Bab V Belajar Surah Al-‘Alaq' }],
    ['newer edition chapter', { chapterTitle: 'Bab V Belajar Surah At-Tin' }]
  ]) test(`2.1: ${sourceType} rejects ${name}`, () => {
    run(request, { queue: [respond({ ...both, items: [...regressionItems.slice(0, 2),
      { ...regressionItems[2], ...patch }, regressionItems[3]], semesterEvidence: regressionEvidence })] }, upload ? 'GOM' : 'M', false);
  });
}
for (const [name, extractedText] of [
  ['labels in prose', 'Pada Semester I\nBab I Matahari\nPenilaian Semester II\nBab II Bulan'],
  ['labels alone without chapter grouping', 'Bab I Matahari\nBab II Bulan\nSemester 1\nSemester 2'],
  ['conflicting alias', 'Semester I (Genap)\nBab I Matahari\nSemester II\nBab II Bulan'],
  ['missing pages between heading and chapter', 'Semester I\nBab I Matahari\nSemester II\n[HALAMAN PDF DILEWATI]\nBab II Bulan']
]) test(`2.1: upload rejects ${name} before any provider`, () => {
  const { res } = run({ ...pdfRequest, extractedText }, {}, '', false);
  assert.match(res.error, /Referensi PDF belum cukup/);
});
test('2.1: library rejects a chapter repeated under two semesters', () => {
  run({ ...library, semesterScope: '2 Semester' }, { queue: [gemReply({ ...both,
    items: [regressionItems[0], { ...regressionItems[0], semester: 'Semester 2' }],
    semesterEvidence: { ...regressionEvidence, 'Semester 2': 'Semester II\nBAB 1 BELAJAR SURAH AL-ALAQ' }
  })] }, 'M', false);
});

const extractionCode = frontend.slice(frontend.indexOf('  function pdfPageText'), frontend.indexOf('  async function extractPdfText'));
test('2.1: PDF.js text items keep glyph fragments and structural lines', () => {
  const read = vm.runInNewContext(extractionCode + '\npdfPageText', {});
  const at = (str, x, y, width, hasEOL = false) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10, hasEOL });
  assert.equal(read([at('SEMESTER', 0, 40, 55), at('I', 58, 40, 3, true), at('BAB', 0, 20, 20),
    at('I', 24, 20, 3), at('AL-', 30, 20, 15), at('ALAQ', 45, 20, 25), at('Halaman', 0, 0, 50)]),
  'SEMESTER I\nBAB I AL-ALAQ\nHalaman');
});
test('2.1: two-semester extraction retains later section under the existing text cap', async () => {
  const collect = vm.runInNewContext(extractionCode + '\ncollectPdfText', {});
  const read = [];
  const fakePdf = { numPages: 100, async getPage(n) {
    read.push(n);
    const page = n === 1 ? ['Semester I', 'Bab I Belajar Surah Al-‘Alaq'] :
      n === 40 ? ['Semester ke-2 (Genap)'] : n === 41 ? ['Bab V Belajar Surah Ad-Duha'] : Array(30).fill('Materi. '.repeat(55));
    return { getTextContent: async () => ({ items: page.map(str => ({ str, hasEOL: true })) }) };
  } };
  const initial = await collect(fakePdf, 'Semester 1');
  assert(!initial.includes('Semester ke-2'));
  read.length = 0;
  const full = await collect(fakePdf, '2 Semester');
  assert(full.length <= 45000 && read.length < 50);
  assert.match(full, /Bab I Belajar Surah Al-‘Alaq[\s\S]+\[HALAMAN PDF DILEWATI\][\s\S]+Semester ke-2 \(Genap\)[\s\S]+Bab V Belajar Surah Ad-Duha/);
});

for (const [key, value] of Object.entries({ className: ['4A'], subjectName: {}, academicYear: 2026, grade: true,
  classId: 'classes/other', subjectId: '', semesterScope: null })) {
  test('1B.2: invalid TP/CP context ' + key + ' stops before provider', () => run({ ...tp, [key]: value }, {}, '', false));
}
test('1B.2: actual master class suffix and free-text academic year remain supported', () => {
  const { ctx } = backend();
  const items = ctx.lookupCurriculum('Al-Qur’an Hadis', 'B', 4, 'Semester 1', 'none').materials.chapters.map(ch => ({ materialId: ch.id, tp: ch.topic, iktp: `Jelaskan ${ch.topic}` }));
  const { providerCalls } = run({ ...tp, className: '4A', academicYear: '2026 - 2027', subjectName: 'Al-Qur’an Hadis' }, { queue: [reply({ items })] }, 'G');
  const prompt = providerCalls[0].payload.messages[1].content;
  for (const expected of ['4A', '2026 - 2027', 'Al-Qur’an Hadis', 'CP Fase B', 'materialId']) assert(prompt.includes(expected));
});

const stageList = count => Array.from({ length: count }, (_, i) => ({ ...stage, id: 'p' + (i + 1),
  type: i === count - 1 ? 'Sumatif' : 'Formatif' }));

for (const [subjectName, chapterTitle, tpGlobal, phase, className, count, example] of [
  ['Bahasa Indonesia', 'Sapaan', 'Mengenal kata sapaan', 'A', 'I', 2, /dialog/],
  ['Matematika', 'Pecahan senilai', 'Menganalisis pecahan senilai', 'B', 'IV', 4, /kertas sama besar/],
  ['Sejarah Kebudayaan Islam', 'Hijrah', 'Menjelaskan hikmah hijrah', 'C', 'V', 3, /garis waktu/],
  ['PJOK', 'Gerak dasar', 'Mempraktikkan gerak dasar', 'B', 'III', 3, /demonstrasi/i]
]) test(`2.3: alur belajar ${subjectName}, auto dan jumlah guru`, async () => {
  const input = { ...stageRequest, subjectName, chapterTitle, phase, className, tpGlobal, iktp: 'Bukti khusus ' + chapterTitle };
  const { ctx } = client(backend(), { fetchError: true });
  for (const sessionCount of ['auto', 2, 4]) {
    const result = await ctx.generateStagesWithAI({ ...input, sessionCount }, uid);
    const n = sessionCount === 'auto' ? count : sessionCount;
    assert(ctx.validGeneratedStages(result.stages, n));
    assert.equal(result.fromAI, false);
    assert.match(result.stages[0].guide, example);
    assert(result.stages[0].guide.includes(tpGlobal));
    assert.match(result.stages.at(-2).guide, /umpan balik/);
    assert(result.stages.at(-1).guide.includes(input.iktp));
    assert.equal(result.stages.at(-1).id, 'sumatif-akhir');
    assert.doesNotMatch(result.stages[0].guide, /beri nilai|nilai angka|praktik lapangan/i);
  }
  const { providerCalls } = run(input, { queue: [reply({ stages: stageList(3) })] }, 'G');
  const prompt = providerCalls[0].payload.messages[1].content;
  for (const phrase of [className, subjectName, tpGlobal, input.iktp, 'apersepsi', 'pendalaman', 'umpan balik', 'Bukan urutan baku', 'Sumatif terakhir']) assert(prompt.includes(phrase));
  assert.doesNotMatch(prompt, /1-2 kalimat/);
});

test('2.3: panjang panduan provider tidak dipotong oleh bridge atau editor', () => {
  const guide = 'Contoh pengembangan materi. '.repeat(100) + 'TUNTAS';
  const { res } = run(stageRequest, { queue: [reply({ stages: stages.map(s => ({ ...s, guide })) })] }, 'G');
  assert.equal(res.stages[0].guide, guide);
  assert.doesNotMatch(frontend, /<textarea[^>]*data-stage-guide[^>]*maxlength/);
});

const teaching = require('../../js/teaching-export.js');

const artTypes = ['seni-rupa', 'seni-musik', 'seni-tari', 'seni-teater'];
const artRequest = { ...tp, className: 'Kelas 3', grade: 3, subjectName: 'SBdP', artType: 'seni-tari',
  semesterScope: '2 Semester', extraPrompt: 'Pasar desa' };

function artFixture(input) {
  const { ctx } = backend();
  const ref = ctx.artsCurriculum(input.artType, input.phase, input.grade, input.semesterScope);
  const chapters = Array.from(ref.materials.chapters);
  const subjectEvidence = `Panduan ${ref.subjectName} untuk MI`;
  const items = chapters.map(ch => ({ materialId: ch.id, tp: `Mendeskripsikan ${ch.anchors[0]}`,
    iktp: `Memberi contoh ${ch.anchors[0]}`, cpElements: ['Mengalami'], pdfEvidence: `Materi utama membahas ${ch.anchors[0]}` }));
  return { ref, chapters, request: input,
    response: { subjectEvidence, items }, extractedText: [subjectEvidence, ...items.map(row => row.pdfEvidence)].join('\n') };
}

for (const [index, phase] of ['A', 'B', 'C'].entries()) {
  // Check both grades per phase and use one representative grade for the provider request.
  for (const grade of [2 * index + 1, 2 * index + 2]) test(`3.3: katalog kelas ${grade} Fase ${phase} bebas panggilan provider`, () => {
    const { res, calls } = run({ action: 'get_arts_curriculum', className: `Kelas ${grade}`, grade, phase,
      subjectName: 'Seni dan Budaya' }, { props: { GROQ_API_KEY: '', OPENROUTER_API_KEY: '', GEMINI_API_KEY: '' } }, '');
    assert.deepEqual(res.arts.map(art => art.id), artTypes);
    assert.deepEqual(calls.map(call => call.type), [A, P]);
    for (const art of res.arts) {
      assert.match(art.cp.source.locator, new RegExp(`Fase ${phase}$`));
      assert(art.cp.summary && art.guide.url.startsWith('https://drive.google.com/'));
      assert.deepEqual([...new Set(art.themes.map(theme => theme.semester))], ['Semester 1', 'Semester 2']);
      assert(art.themes.every(theme => theme.id.startsWith(`${art.id}-${grade}-`)));
    }
  });
  for (const artType of artTypes) test(`3.3: ${artType} Fase ${phase}, cakupan kelas dan CP fase utuh`, () => {
    const grade = 2 * index + 1;
    const { ref, request, response } = artFixture({ ...artRequest, className: `Kelas ${grade}`, grade, phase, artType });
    const { res, providerCalls } = run(request, { queue: [reply(response)] }, 'G');
    assert.equal(res.cp, ref.cp.summary);
    assert.equal(res.curriculum.subjectId, artType);
    assert.deepEqual(res.art.themes.map(theme => theme.id), Array.from(ref.materials.chapters, row => row.id));
    assert.deepEqual([...new Set(res.items.map(item => item.semester))], ['Semester 1', 'Semester 2']);
    assert.match(res.art.warning, /Merefleksikan/);
    assert.match(providerCalls[0].payload.messages[1].content, /Pasar desa/);
  });
}

test('3.3: backend memvalidasi jenis seni, mapel, kelas, fase, dan semester', () => {
  const { request } = artFixture(artRequest);
  for (const patch of [
    { artType: undefined }, { artType: ['seni-tari'] }, { artType: 'seni-budaya' }, { subjectName: 'IPA' },
    { grade: 4 }, { semesterScope: 'Semester 3' }, { phase: 'A' }
  ]) run({ ...request, ...patch }, {}, '', false);
  run({ ...tp, subjectName: 'Seni-Budaya' }, {}, '', false);
  for (const alias of ['Seni dan Budaya', 'SBdP', 'Seni-Budaya', 'Seni Budaya dan Prakarya', 'SBK']) {
    assert(helpers.isArtsSubject(alias));
    assert(backend().ctx.isArtsSubject(alias));
  }
  assert.equal(helpers.isArtsSubject('IPA'), false);
});

test('3.3: cakupan otomatis mengabaikan daftar tema lama dan menolak respons parsial', () => {
  const { request, response, chapters } = artFixture(artRequest);
  const { res } = run({ ...request, artThemeIds: [] },
    { queue: [reply({ items: [...response.items].reverse() })] }, 'G');
  assert.deepEqual(res.items.map(row => row.materialId), chapters.map(row => row.id));
  const second = artFixture({ ...artRequest, semesterScope: 'Semester 2' });
  assert(run(second.request, { queue: [reply(second.response)] }, 'G').res.items.every(row => row.semester === 'Semester 2'));
  const incomplete = { items: response.items.slice(0, 1) };
  run(request, { queue: [reply(incomplete), reply(incomplete), gem(JSON.stringify(incomplete))] }, 'GOM', false);
});

for (const sourceType of ['upload_pdf', 'library']) test(`3.3: ${sourceType} menjaga sumber pilihan dan menolak bukti disiplin atau tema yang keliru`, () => {
  const { request, response, extractedText } = artFixture(artRequest);
  const pdfRequest = { ...request, sourceType, ...(sourceType === 'library' ? { bookId: library.bookId } :
    { extractedText, sourceTitle: 'Seni Tari.pdf' }) };
  const provider = sourceType === 'library' ? 'M' : 'G';
  const queueFor = data => provider === 'M' ? [gem(JSON.stringify(data))] : [reply(data), reply(data), gem(JSON.stringify(data))];
  const { res, calls } = run(pdfRequest, { queue: queueFor(response) }, provider);
  assert.equal(res.curriculum.material.kind, 'teacher_pdf');
  assert.equal(res.curriculum.cp.kind, 'official_source_summary');
  assert(res.items.every(row => row.materialId && !('pages' in row) && !('pdfEvidence' in row)));
  assert.equal(calls.some(call => call.type === 'drive'), sourceType === 'library');
  for (const wrong of [{ ...response, subjectEvidence: 'Panduan Seni Musik' },
    { ...response, items: response.items.map(row => ({ ...row, pdfEvidence: 'Materi yang tidak cocok' })) }]) {
    const fail = run(pdfRequest, { queue: queueFor(wrong) }, provider === 'M' ? 'M' : 'GOM', false);
    assert.match(fail.res.error, /PDF belum terbukti/);
  }
  if (sourceType === 'upload_pdf') {
    run({ ...pdfRequest, sourceTitle: 'Seni Musik.pdf' }, {}, '', false);
    const invented = { ...response, items: response.items.map(row => ({ ...row, pdfEvidence: `Kutipan rekaan: ${row.pdfEvidence}` })) };
    run(pdfRequest, { queue: queueFor(invented) }, 'GOM', false);
  } else {
    const fail = run(pdfRequest, { bookFields: { ...bookFields, title: { stringValue: 'Seni Musik.pdf' } } }, '', false);
    assert(!fail.calls.some(call => call.type === 'drive'));
  }
});

test('3.3: tema bab mengalir ke Tahapan, draf lokal, model ekspor dan publikasi', async () => {
  const { request, response, chapters } = artFixture(artRequest);
  const { res: generated } = run(request, { queue: [reply(response)] }, 'G');
  const [item] = generated.items;
  const input = { ...stageRequest, className: request.className, subjectName: request.subjectName, phase: request.phase,
    semester: item.semester, academicYear: request.academicYear, chapterTitle: item.chapterTitle, tpGlobal: item.tp,
    iktp: item.iktp, artType: request.artType, artThemeIds: [item.materialId], artExtraTheme: 'Pasar desa' };
  const service = backend({ queue: [reply({ stages })] });
  const { ctx, requests } = client(service);
  const draft = await ctx.generateStagesWithAI(input, uid);
  assert.equal(draft.fromAI, true);
  assert.deepEqual(JSON.parse(requests[0].init.body).artThemeIds, [item.materialId]);
  const prompt = service.calls.find(call => call.type === 'G').payload.messages[1].content;
  for (const value of [chapters[0].title, 'Seni Tari', 'Pasar desa', 'formatif', 'sumatif', item.tp, item.iktp]) assert(prompt.includes(value));
  run({ ...input, semester: 'Semester 2' }, {}, '', false);
  const local = ctx.localTeachingStages(input, 3);
  assert.match(local[0].guide, /gerak/);
  assert.match(local.at(-1).guide, /rangkaian gerak/);
  assert.equal(local.at(-1).type, 'Sumatif');
  const entries = [{ semester: item.semester, order: 1, title: item.chapterTitle, reference: { plan: { ...generated, id: 'art' }, item },
    chapter: { stages: local } }];
  const describe = plan => [plan.art.name, plan.art.warning];
  const model = teaching.teachingModel(entries, describe);
  const publication = teaching.libraryPlanText(model);
  assert.deepEqual(publication.artTypes, ['Seni Tari']);
  for (const output of [teaching.teachingSections(entries, describe), teaching.publishedSections(publication)]) {
    const data = JSON.stringify(output);
    for (const value of ['Seni Tari', 'Pasar desa', 'Formatif', 'Sumatif', item.tp, item.iktp]) assert(data.includes(value));
  }
  assert.notEqual(helpers.planSourceKey({ ...generated, sourceType: 'none' }), helpers.planSourceKey({ sourceType: 'none' }));
});
test('2.3.1: brevity is a guide-only prompt, not a content limit', () => {
  const { providerCalls } = run(stageRequest, { queue: [reply({ stages })] }, 'G');
  const prompt = providerCalls[0].payload.messages[1].content;
  assert.match(prompt, /Khusus redaksi guide.*25%.*bukan batas panjang/);
  assert.match(prompt, /pengenalan konsep, pendalaman, penerapan dan evaluasi/);
});

test('2.3.1: share only saved academic text, including partial guides, in legacy plan fields', () => {
  const reference = { item: { tp: 'TP1', iktp: 'IK1', pages: '7' }, plan: { id: 'p', cp: 'CP utuh', sourceTitle: 'Buku', sourceType: 'library', notes: privateValue } };
  const entries = [{ semester: 'Semester 1', title: 'Bab 1', reference, chapter: { scores: { a: 99 }, stages: [
    { label: 'Awal', type: 'Formatif', guide: 'Contoh utuh', student: privateValue }, { label: 'Akhir', type: 'Sumatif', guide: ' ' }] } },
    { semester: 'Semester 2', title: 'Mandiri', order: 10, tp: 'TP2', chapter: { iktpText: 'IK2', students: [privateValue] } }];
  const desc = () => ['Buku pilihan', 'Referensi 2'];
  const model = teaching.teachingModel(entries, desc);
  const copy = teaching.libraryPlanText(model);
  assert.equal(model.missing, 2);
  assert.equal(copy.semesterScope, '2 Semester');
  assert.deepEqual(Object.keys(copy.items[0]), ['semester','chapterTitle','tp','iktp']);
  assert.equal(copy.items[1].iktp, 'IK2');
  for (const output of [copy, teaching.teachingSections(entries, desc)]) {
    const data = JSON.stringify(output);
    for (const value of ['CP utuh', 'TP1', 'IK1', 'TP2', 'IK2', 'Buku pilihan', 'Referensi 2', 'Mandiri', 'Contoh utuh', 'Sumatif', 'Panduan mengajar belum disusun.']) assert(data.includes(value), value);
    assert(!data.includes(privateValue));
    assert.doesNotMatch(data, /scores|students|studentId/);
  }
  assert.equal(entries[0].chapter.stages[1].guide, ' ');
});

test('2.3.1: submission confirmation, duplicate clicks, review status and retry use teachingPlans only', async () => {
  const state = { classId:'c', subjectId:'s', academicYear:'2026/2027', assignments:[{classId:'c', subjectId:'s', teacherId:'t'}] };
  const writes = [], prompts = [], notices = [], ids = new Set();
  let accepted = false, prior, guide = '';
  const ctx = { ...teaching, state, userUid:uid, profile:{teacherId:'t'}, generator:{hidden:true}, confirmModal:{hidden:true}, canSeeAll:false,
    classNameForPlan:()=> 'IV', subjectNameForPlan:()=> 'Matematika', validClassSubject:()=>true, validPlanAcademicYear:()=>true,
    chapterEntries:()=>[{ semester:'Semester 1', title:'Manual', tp:'TP', chapter:{stages:[{label:'Latihan',guide}]}}],
    describeTeachingPlan:()=>[], ask:async (_,m)=>{ prompts.push(m);return accepted; }, notify:m=>notices.push(m), setBusy:(b,v)=>{b.disabled=v;},
    db:{}, serverTimestamp:()=>0, stableAssessmentId:(prefix,parts)=>helpers.stableAssessmentId(prefix,parts,crypto),
    doc:(_,name,id)=>{assert.equal(name,'teachingPlans');assert.match(id,/^tp_library_/);ids.add(id);return id;},
    runTransaction:async (_,fn)=>fn({get:async()=>({exists:()=>!!prior,data:()=>prior}),set:(_,data)=>writes.push(prior=data),update:(_,data)=>writes.push(prior=data)}) };
  ctx.writeAccountActivity = () => {};
  vm.runInNewContext(frontend.slice(frontend.indexOf('  async function submitTeaching('), frontend.indexOf('  function toggleTeachingMenu(')), ctx);
  const button = { isConnected:true };
  await ctx.submitTeaching(button);
  assert.match(prompts[0],/1 dari 1 bab belum/);
  assert.equal(writes.length,0);
  accepted = true;
  await Promise.all([ctx.submitTeaching(button),ctx.submitTeaching(button)]);
  assert.equal(prompts.length,2);
  assert.equal(writes.length,1);
  assert.equal(prior.libraryStatus,'pending');
  await ctx.submitTeaching(button);
  prior.libraryStatus='approved'; await ctx.submitTeaching(button);
  assert.equal(writes.length,1); assert.equal(prior.libraryStatus,'approved');
  prior.libraryStatus='rejected'; await ctx.submitTeaching(button);
  assert.equal(writes.length,2); assert.equal(prior.libraryStatus,'pending'); assert.equal(ids.size,1);
  guide='Umpan balik'; prior=undefined; await ctx.submitTeaching(button);
  assert.equal(ids.size,2); assert.doesNotMatch(prompts.at(-1),/belum/); assert.match(prior.notes,/Umpan balik/);
  state.assignments=[]; await ctx.submitTeaching(button);
  assert.match(notices.at(-1),/penugasan/); assert.equal(writes.length,3); assert.equal(button.disabled,false);
});
test('2.3: ekspor hanya aktif setelah TP tersimpan; urutan semester dan angka', () => {
  assert(!teaching.hasTeachingTp([]));
  assert(!teaching.hasTeachingTp([{ tp: ' ' }]));
  assert.throws(() => teaching.teachingSections([], () => []), /TP/);
  const entries = [[2,1],[1,10],[1,2]].map(([n,k]) => ({ semester: `Semester ${n}`, order: String(k), title: `Judul ${n}-${k}`, tp: 'TP' }));
  assert(teaching.hasTeachingTp(entries));
  const blocks = teaching.teachingSections(entries, () => []);
  assert.deepEqual(blocks.filter(b => b.level === 2).map(b => b.heading.split(' — ')[0]), ['Bab 2','Bab 10','Bab 1']);
  assert.equal(blocks.filter(b => b.paragraph === 'Panduan mengajar belum disusun.').length, 3);
});

test('2.3: ekspor memakai acuan aktif tiap semester, bab manual dan panduan asli tanpa nilai / acuan cadangan', () => {
  const source = frontend.slice(frontend.indexOf('  function semesterForItem('), frontend.indexOf('  function renderChapterPanel('));
  const referenceCode = frontend.slice(frontend.indexOf('  function planReferences('), frontend.indexOf('  function refreshEditorSources('));
  const common = { classId: 'c', className: 'IV', subjectId: 'm', academicYear: '2026/2027' };
  const plans = ['Satu','Dua','Cadangan'].map(id => ({ ...common, id, cp: 'CP ' + id, semesterScope: '2 Semester', items: [1,2].map(n => ({
    semester: 'Semester ' + n, chapterTitle: id + n, tp: 'TP ' + id + n, iktp: 'IKTP ' + id + n
  })) }));
  const linked = i => helpers.planItemReference(plans[i], plans[i].items[0], 'Semester 1', 0).key;
  const state = { ...common, plans, classes: [{ id: 'c', name: 'IV' }], subjects: [{ id: 'm', name: 'IPA' }], referenceChoices: new Map(), chapters: [
    { ...common, title: 'Satu1', planItemKey: linked(0), tpText: 'TP Satu1\nIKTP Satu1', stages: [{label:'P1',type:'Formatif',guide:'Belajar bersama'}], scores:{ siswa:12345 } },
    { ...common, title: 'Cadangan', planItemKey: linked(2), tpText: 'Bukan aktif' },
    { ...common, title: 'Manual', semester: 'Semester 2', order: '12', tpText: 'Tujuan manual', iktpText:'IKTP manual' },
    { ...common, title: 'Beda tahun', academicYear:'2024/2025', tpText:'Tahun lama' }
  ] };
  const semesterLabels = ['Semester 1','Semester 2'];
  semesterLabels.forEach((s,i) => state.referenceChoices.set(helpers.referenceChoiceKey(uid,'c','m',common.academicYear,s),plans[i].id));
  const entries = vm.runInNewContext(source + referenceCode + '\nchapterEntries()', { ...helpers, state, userUid:uid, semesterLabels,
    compareTeachingOrder:teaching.compareTeachingOrder, semesterNumber: s => Number(s?.slice(-1)) });
  const data = JSON.stringify(teaching.teachingSections(entries, p => ['Acuan ' + p.id]));
  for (const expected of ['CP Satu','CP Dua','TP Satu1','IKTP Dua2','Belajar bersama','Tujuan manual','IKTP manual','Panduan mengajar belum disusun.']) assert(data.includes(expected),expected);
  assert.equal(data.split('IKTP Satu1').length, 2);
  assert.doesNotMatch(data, /Cadangan|Bukan aktif|Tahun lama|12345|TP Dua1|TP Satu2/);
});

test('3.3: acuan lama, ekspor dan pengajuan tetap terpisah saat jenis seni berubah', () => {
  const source = frontend.slice(frontend.indexOf('  function semesterForItem('), frontend.indexOf('  function renderChapterPanel('));
  const references = frontend.slice(frontend.indexOf('  function planReferences('), frontend.indexOf('  function editorArt('));
  const common = { classId: 'c', className: 'III', subjectId: 'm', academicYear: '2026/2027' };
  const makePlan = (id, art) => ({ ...common, id, art, cp: `CP ${id}`, semesterScope: '2 Semester',
    items: ['Semester 1', 'Semester 2'].map(semester => ({ semester, chapterTitle: `Bab ${id}`, tp: `TP ${id}`, iktp: `IKTP ${id}` })) });
  const old = makePlan('lama');
  const rupa = makePlan('rupa', { type: 'seni-rupa', name: 'Seni Rupa' });
  const musik = makePlan('musik', { type: 'seni-musik', name: 'Seni Musik' });
  const musikBaru = makePlan('musik-baru', musik.art);
  const linked = helpers.planItemReference(musik, musik.items[0], 'Semester 1', 0).key;
  const state = { ...common, semester: 'Semester 1', plans: [old, musik, rupa], classes: [{ id: 'c', name: 'III' }],
    subjects: [{ id: 'm', name: 'Seni Budaya' }], referenceChoices: new Map(), chapters: [
      { ...common, title: 'musik', semester: 'Semester 1', planItemKey: linked, art: musik.art, stages, scores: { murid: 999 } },
      { ...common, title: 'manual lama', semester: 'Semester 2', tpText: 'TP manual lama' }
    ] };
  const chooseKey = term => helpers.referenceChoiceKey(uid, 'c', 'm', common.academicYear, term);
  state.referenceChoices.set(chooseKey('Semester 1'), old.id);
  state.referenceChoices.set(chooseKey('Semester 2'), rupa.id);
  const sandbox = vm.createContext({ ...helpers, state, userUid: uid, semesterLabels: ['Semester 1', 'Semester 2'],
    compareTeachingOrder: teaching.compareTeachingOrder, semesterNumber: value => Number(value?.slice(-1)) });
  vm.runInContext(source + references, sandbox);
  const current = () => vm.runInContext('chapterEntries()', sandbox);
  const output = () => JSON.stringify(teaching.libraryPlanText(teaching.teachingModel(current(), p => [p.cp])));
  assert.match(output(), /CP lama.*manual lama/);
  vm.runInContext('preserveArtsReferences("c", "m", "seni-musik")', sandbox);
  state.plans = [musikBaru, ...state.plans];
  assert.match(output(), /CP lama/);
  state.referenceChoices.set(chooseKey('art'), 'seni-rupa');
  assert.match(output(), /Seni Rupa/);
  assert.doesNotMatch(output(), /Seni Musik|CP lama|manual lama/);
  state.referenceChoices.set(chooseKey('art'), 'seni-musik');
  assert.match(output(), /Seni Musik.*Formatif.*Sumatif/);
  assert.doesNotMatch(output(), /Seni Rupa|musik-baru|999|manual lama/);
  state.referenceChoices.clear();
  const linkedOutput = output();
  assert.match(linkedOutput, /Seni Musik/);
  assert(current().some(entry => entry.reference?.plan.id === musik.id && entry.semester === 'Semester 1'));
  assert.equal(state.chapters[0].scores.murid, 999);
});
for (const [name, count, bad, good] of [
  ['manual too few', 3, stageList(2), stages], ['manual too many', 3, stageList(4), stages],
  ['auto too few', 'auto', stageList(1), stageList(2)], ['auto too many', 'auto', stageList(5), stageList(4)],
  ['sumative first', 3, [stages[2], ...stages.slice(0, 2)], stages],
  ['two summatives', 3, [{ ...stages[0], type: 'Sumatif' }, ...stages.slice(1)], stages],
  ['no summative', 3, stages.map(x => ({ ...x, type: 'Formatif' })), stages],
  ['duplicate trimmed ID', 3, [stage, { ...stages[1], id: ' p1 ' }, stages[2]], stages],
  ['reserved score field ID', 3, [{ ...stage, id: 'avg' }, ...stages.slice(1)], stages],
  ['missing guide with correct count and order', 3, [{ ...stage, guide: ' ' }, ...stages.slice(1)], stages]
]) test('1B.2: stage validation cascades on ' + name, () => {
  const { res } = run({ ...stageRequest, sessionCount: count }, { queue: [reply({ stages: bad }), reply({ stages: good })] }, 'GO');
  assert.deepEqual(res.stages, good);
});
for (const sessionCount of [1, 7, 'abc', [3], ['auto'], null, '']) test(`1B.2: rejects invalid sessionCount ${JSON.stringify(sessionCount)}`, () => {
  const { res } = run({ ...stageRequest, sessionCount }, {}, '', false);
  assert.match(res.error, /Jumlah tahapan/);
});
for (const [key, value] of Object.entries({ chapterTitle: ' ', tpGlobal: {}, phase: 'C', semester: '2 Semester', academicYear: '-' })) {
  test('1B.2: invalid Tahapan context ' + key + ' stops before provider', () => run({ ...stageRequest, className: '4A', [key]: value }, {}, '', false));
}
for (const sessionCount of [2, 3, 4, 5, 6, 'auto']) test(`1B.2: offline draft obeys stage contract (${sessionCount})`, async () => {
  const { ctx, requests } = client(backend(), { fetchError: true });
  const res = await ctx.generateStagesWithAI({ ...stageRequest, sessionCount }, uid);
  assert.equal(requests.length, 1);
  assert.equal(res.fromAI, false);
  assert.equal(res.stages.length, sessionCount === 'auto' ? 4 : sessionCount);
  assert(ctx.validGeneratedStages(res.stages, sessionCount === 'auto' ? null : sessionCount));
});
test('1B.2: client will not label an invalid response from an older bridge as AI', async () => {
  const { ctx } = client({ send: () => ({ ok: true, stages: stageList(4) }) });
  const res = await ctx.generateStagesWithAI(stageRequest, uid);
  assert.equal(res.fromAI, false);
  assert.equal(res.stages.length, 3);
});

function previewClient(service, { source = 'none', scope = 'Semester 1', editing = false, extractPdfText, globals } = {}) {
  const state = { academicYear: tp.academicYear, classId: 'class-4A', subjectId: 'subject-IPA', plans: [], generatedPlan: null,
    editingPlanId: editing ? 'stored-plan' : '', books: [{ id: library.bookId, title: 'Referensi MI' }] };
  if (editing) state.plans.push({ id: state.editingPlanId, libraryStatus: 'approved', className: '4A', subjectId: state.subjectId,
    academicYear: state.academicYear, semesterScope: scope, sourceType: source, createdByUid: uid, cp: plan.cp, items: plan.items });
  const fields = {
    '#tpSemester': { value: scope }, '#tpExtraPrompt': { value: 'Instruksi asli guru' }, '#tpPdfStatus': {},
    '#tpBook': { value: library.bookId }, '#tpPdf': { files: [{ name: 'MI.pdf', type: 'application/pdf', arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }] }
  };
  const panels = new Map();
  let resultHtml = '';
  const generatorResult = {
    addEventListener(name, fn) { this[name] = fn; },
    get innerHTML() { return resultHtml + Array.from(panels.values(), panel => panel.outerHTML).join(''); },
    set innerHTML(value) { resultHtml = value; panels.clear(); },
    querySelectorAll: selector => selector === '[data-art-result]' ? [...panels.values()] : [],
    querySelector(selector) {
      if (selector === '[data-art-result]') return panels.values().next().value;
      const id = selector.match(/^\[data-art-result="([^"]+)"\]$/)?.[1];
      return id ? panels.get(id) : { insertAdjacentHTML() {}, focus() {} };
    },
    insertAdjacentHTML(_, markup) {
      const type = markup.match(/data-art-result="([^"]+)"/)[1];
      const panel = { dataset: { artResult: type }, outerHTML: markup, querySelector: () => ({}),
        querySelectorAll: () => [], remove: () => panels.delete(type) };
      panels.set(type, panel);
    }
  };
  const generatorStatus = { classList: { add() {}, remove() {}, toggle() {} } };
  const buttons = [{}];
  const generator = { hidden: false, querySelector: selector => selector.includes('data-tp-action="save"') ? buttons[0] : {}, querySelectorAll: () => [],
    addEventListener: (event, handler) => { generator[event] = handler; } };
  const writes = [];
  const notices = [];
  const { ctx, requests } = client(service, { globals: {
    ...helpers, stableAssessmentId: (kind, parts) => helpers.stableAssessmentId(kind, parts, crypto),
    state, userUid: uid, generator, generatorResult, generatorStatus, extractPdfText, crypto, setTimeout, clearTimeout, drawer: { open: false },
    semesterForItem: (item, scope) => item.semester || scope,
    sourceSelect: { value: source }, document: { querySelector: selector => fields[selector] }, structuredClone,
    renderPlanGroups: () => '',
    academicContextForPlan: () => state.classId === 'class-4A' ? { classId: state.classId, className: '4A', grade: 4, phase: 'B' }
      : { classId: state.classId, className: '6B', grade: 6, phase: 'C' },
    selectedSubjectForPlan: () => ({ id: state.subjectId, name: state.subjectId === 'subject-IPA' ? 'IPA' : 'Fikih' }),
    validClassSubject: () => true, generatorContextError: () => '', setBusy() {}, renderTabs() {}, writeAccountActivity() {},
    ask: async () => true, notify: message => notices.push(message), profile: {}, db: {}, serverTimestamp: () => 'timestamp',
    collection: (_, name) => name, doc: (_, name, id) => `${name}/${id}`,
    async runTransaction(_, fn) {
      const get = async path => { const found = state.plans.find(row => `teachingPlans/${row.id}` === path); return { exists: () => Boolean(found), data: () => found }; };
      const write = (path, data) => writes.push({ path, data });
      return fn({ get, set: write, update: write });
    }, ...globals
  } });
  state.generatorIdentity = { classId: state.classId, subjectId: state.subjectId, academicYear: state.academicYear };
  vm.runInNewContext(frontend.slice(frontend.indexOf('const clean = '), frontend.indexOf('const idForScore = ')) +
    frontend.slice(frontend.indexOf('const gradeFromClassName = '), frontend.indexOf('const chapterTitleKey = ')) +
    frontend.slice(frontend.indexOf('function previewContext('), frontend.indexOf('function positionBookOptions')) +
    frontend.slice(frontend.indexOf('async function generateArtsPlans('), frontend.indexOf('generator.addEventListener("input"')) +
    frontend.slice(frontend.indexOf('generator.addEventListener("input"'), frontend.indexOf('content.addEventListener("click"')), ctx);
  const artPanel = type => selector => selector === '[data-art-result]' ? panels.get(type) : undefined;
  const click = (action, type) => generator.click({ target: { closest: () => ({ dataset: { tpAction: action, artType: type }, closest: artPanel(type) }) } });
  const selectAll = (checked, type) => generator.change({ target: { matches: value => value === '[data-tp-select-all]', checked, closest: artPanel(type) } });
  return { ctx, state, fields, writes, notices, requests, generatorResult, generatorStatus, click, selectAll, buttons, panels };
}

function artsPreview(count, source, failure = '') {
  const kinds = artTypes.slice(0, count);
  const choices = kinds.map(artType => artFixture({ ...artRequest, artType, semesterScope: 'Semester 1' }));
  const catalog = backend().send({ ...artRequest, action: 'get_arts_curriculum' }).arts;
  const docs = choices.map(({ ref }, index) => ({
    id: `book-${ref.subjectId}`, title: `Panduan ${ref.subjectName}`,
    file: { name: `${ref.subjectName}.pdf`, type: 'application/pdf', arrayBuffer: async () => Uint8Array.of(index).buffer }
  }));
  const responses = {
    send(raw, parsed) {
      const request = JSON.parse(raw);
      const choice = choices.find(row => row.request.artType === request.artType);
      const book = docs.find(doc => doc.id === request.bookId);
      const response = request.artType === failure ? { error: 'INSUFFICIENT_REFERENCE' } : choice.response;
      const queue = source === 'library' ? [gem(JSON.stringify(response))] : [reply(response), reply(response), gem(JSON.stringify(response))];
      return backend({ queue, ...(book ? { book: { name: firestorePath + 'digitalBooks/' + book.id,
        fields: { ...bookFields, title: { stringValue: book.title } } } } : {}) }).send(raw, parsed);
    }
  };
  const view = previewClient(responses, {
    source, extractPdfText: async file => choices[docs.findIndex(doc => doc.file === file)].extractedText,
    globals: {
      artsOptions: catalog, checkedArtTypes: () => kinds,
      semesterLabels: ['Semester 1', 'Semester 2'], selectedOption: () => '',
      artSources: { querySelector(selector) {
        const doc = docs.find(doc => selector.includes(doc.id.slice(5)));
        return { querySelector: key => key === '[data-art-book]' ? { value: doc.id } : { files: [doc.file] } };
      } },
      preserveArtsReferences() {}
    }
  });
  const { state } = view;
  state.books = docs;
  state.subjectId = 'subject-art';
  state.artDrafts = new Map();
  state.artFailures = new Map();
  Object.assign(state.generatorIdentity, { ...artRequest, subjectId: state.subjectId });
  const { artType, action, sourceType, extraPrompt, semesterScope, ...identity } = state.generatorIdentity;
  state.generatorIdentity = identity;
  return { ...view, kinds, choices, restoreProvider: () => { failure = ''; } };
}

for (const source of ['none', 'library', 'upload_pdf']) for (const count of [1, 2, 4]) {
  test(`3.3: UI menghasilkan dan menyimpan ${count} jenis seni terpisah (${source})`, async () => {
    const view = artsPreview(count, source);
    const { state, kinds, choices, requests, writes } = view;
    await view.click('submit');
    assert.equal(state.artDrafts.size, count);
    const payloads = requests.map(({ init }) => JSON.parse(init.body));
    assert.deepEqual(payloads.map(p => p.artType), kinds);
    if (source === 'library') assert.deepEqual(payloads.map(p => p.bookId), kinds.map(id => `book-${id}`));
    if (source === 'upload_pdf') assert.deepEqual(payloads.map(p => p.extractedText), choices.map(row => row.extractedText));
    for (const payload of payloads) assert(!('artThemeIds' in payload));
    assert.deepEqual([...view.panels.keys()], kinds);
    for (const type of [...kinds].reverse()) {
      const draft = state.artDrafts.get(type);
      assert.equal(draft.plan.art.type, type);
      assert(view.panels.get(type).outerHTML.includes(draft.plan.cp));
      assert.match(view.panels.get(type).outerHTML, /Capaian Pembelajaran.*Tujuan Pembelajaran.*IKTP/);
      assert(draft.plan.items.every(item => item.materialId.startsWith(type)));
      await view.click('save', type);
      assert(!view.panels.has(type));
    }
    assert.equal(state.artDrafts.size, 0);
    assert.equal(new Set(writes.map(row => row.path)).size, count);
    assert.deepEqual(writes.map(({ data }) => data.art.type), [...kinds].reverse());
    assert(writes.every(row => row.path.startsWith('teachingPlans/') && !('extractedText' in row.data)));
  });
}

test('3.3: pilihan kosong atau sumber belum sesuai ditolak sebelum request', async () => {
  const empty = artsPreview(0, 'none');
  await empty.click('submit');
  assert.match(empty.generatorStatus.textContent, /minimal satu jenis seni/);
  assert.equal(empty.requests.length, 0);
  const missing = artsPreview(2, 'library');
  missing.state.books = missing.state.books.slice(0, 1);
  await missing.click('submit');
  assert.match(missing.generatorStatus.textContent, /Pilih buku Pustaka Digital/);
  assert.equal(missing.requests.length, 0);
});

test('3.3: panel gagal dapat dicoba ulang setelah jenis yang berhasil disimpan', async () => {
  const view = artsPreview(2, 'library', 'seni-rupa');
  await view.click('submit');
  assert.equal(view.state.artDrafts.size, 1);
  assert(view.state.artDrafts.has('seni-musik'));
  assert.match(view.panels.get('seni-rupa').outerHTML, /PDF belum terbukti[\s\S]*Coba ulang Seni Rupa/);
  await view.click('save', 'seni-musik');
  assert.deepEqual(view.writes.map(row => row.data.art.type), ['seni-musik']);
  assert.equal(view.panels.size, 1);
  view.restoreProvider();
  await view.click('retry-art', 'seni-rupa');
  const payloads = view.requests.map(({ init }) => JSON.parse(init.body));
  assert.deepEqual(payloads.map(row => [row.artType, row.bookId]), [
    ['seni-rupa', 'book-seni-rupa'], ['seni-musik', 'book-seni-musik'], ['seni-rupa', 'book-seni-rupa']
  ]);
  assert(!view.state.artFailures.size);
  await view.click('save', 'seni-rupa');
  assert.deepEqual(view.writes.map(row => row.data.art.type), ['seni-musik', 'seni-rupa']);
});

test('3.3: memilih bab dalam satu panel tidak mengubah seleksi panel lain', async () => {
  const view = artsPreview(2, 'none');
  await view.click('submit');
  const otherCount = view.state.artDrafts.get('seni-musik').selected.size;
  view.selectAll(false, 'seni-rupa');
  assert.equal(view.state.artDrafts.get('seni-rupa').selected.size, 0);
  assert.equal(view.state.artDrafts.get('seni-musik').selected.size, otherCount);
  await view.click('save', 'seni-rupa');
  await view.click('save', 'seni-musik');
  assert.deepEqual(view.writes.map(row => row.data.art.type), ['seni-musik']);
  assert(view.panels.has('seni-rupa'));
});

for (const source of ['none', 'library', 'upload_pdf']) test(`1B.2: preview has fixed CP caveat for ${source} even without AI notes`, async () => {
  const result = { cp: plan.cp, items: plan.items };
  const view = previewClient(backend({ queue: [source === 'library' ? gemReply(result) : reply(result)] }), {
    source, extractPdfText: async () => pdfText
  });
  await view.click('submit');
  const html = view.generatorResult.innerHTML;
  assert.match(html, /CP belum diverifikasi terhadap dokumen kurikulum resmi/);
  assert.doesNotMatch(html, /Catatan AI \(hanya di preview\)/);
  assert.match(html, source === 'none' ? /Tanpa Buku/ : /referensi materi, bukan verifikasi dokumen CP resmi/);
});
test('2.2 E: reusing a PDF skips extraction only for the same file object and scope', async () => {
  let reads=0;
  const view=previewClient(backend({queue:[reply(plan),reply(plan),reply(plan),reply(both)]}),{
    source:'upload_pdf', extractPdfText:async()=>{ reads++;return pdfText; }
  });
  await view.click('submit'); await view.click('regenerate');
  assert.equal(reads,1);
  view.fields['#tpPdf'].files[0]={...view.fields['#tpPdf'].files[0]};
  await view.click('regenerate'); assert.equal(reads,2);
  view.fields['#tpSemester'].value='2 Semester';
  await view.click('regenerate'); assert.equal(reads,3);
  await view.click('close'); assert.equal(view.state.pdfPreview,null);
});
test('1B.2: snapshot survives PDF extraction, provider wait, control changes, and save', async () => {
  let release;
  const pdf = new Promise(resolve => { release = resolve; });
  const view = previewClient(backend({ queue: [reply({ ...plan, notes: '<img src=x>\nCatatan model' })] }), {
    source: 'upload_pdf', extractPdfText: () => pdf
  });
  const pending = view.click('submit');
  view.state.classId = 'class-6B';
  view.state.subjectId = 'subject-Fikih';
  view.state.academicYear = '2027/2028';
  view.fields['#tpSemester'].value = 'Semester 2';
  view.fields['#tpExtraPrompt'].value = 'Instruksi guru yang disunting';
  view.ctx.sourceSelect.value = 'none';
  release(pdfText);
  await pending;
  const wire = JSON.parse(view.requests[0].init.body);
  for (const [key, value] of Object.entries({ classId: 'class-4A', className: '4A', phase: 'B', subjectId: 'subject-IPA',
    subjectName: 'IPA', semesterScope: 'Semester 1', academicYear: tp.academicYear, sourceType: 'upload_pdf', extraPrompt: 'Instruksi asli guru' })) {
    assert.equal(wire[key], value);
  }
  const html = view.generatorResult.innerHTML;
  assert.match(html, /4A · Fase B · IPA · Semester 1 · 2026\/2027/);
  assert.match(html, /PDF Lokal · MI.pdf/);
  assert.match(html, /Catatan AI \(hanya di preview\)/);
  assert.match(html, /&lt;img src=x&gt;\s*Catatan model/);
  assert.doesNotMatch(html, /<img|Instruksi|6B|Fikih/);
  assert.equal(view.fields['#tpExtraPrompt'].value, 'Instruksi guru yang disunting');
  await view.click('save');
  assert.equal(view.writes.length, 1);
  const { data } = view.writes[0];
  for (const key of ['className', 'subjectId', 'subjectName', 'semesterScope', 'academicYear', 'sourceType']) assert.equal(data[key], wire[key]);
  assert.equal(data.notes, 'Instruksi guru yang disunting');
  for (const key of ['aiNotes', 'phase', 'grade', 'classId', 'idToken', 'extractedText', 'extraPrompt']) assert(!(key in data));
});
test('1B.2: updating an existing plan preserves its status and stores only teacher notes', async () => {
  const view = previewClient(backend({ queue: [chat()] }), { editing: true });
  await view.click('regenerate');
  await view.click('save');
  assert.equal(view.writes[0].path, 'teachingPlans/stored-plan');
  assert.equal(view.writes[0].data.libraryStatus, 'approved');
  assert.equal(view.writes[0].data.notes, 'Instruksi asli guru');
  assert(!('aiNotes' in view.writes[0].data));
});

const pilot = { ...tp, className: 'Kelas VI', grade: 6, phase: 'C', subjectName: 'Quran Hadits' };
const pilotTerms = ['tafkhim', 'Al-‘Alaq', 'Al-Baqarah ayat 261 dan Al-Hadid ayat 18', 'keutamaan memberi', 'Al-Bayyinah', 'Al-Insyirah', 'An-Nahl ayat 97', 'amal saleh'];
const pilotItems = pilotTerms.map((term, i) => ({ materialId: `vi-0${i + 1}`, tp: `Menjelaskan ${term}.`, iktp: `Memberi dua contoh untuk ${term}.` }));

for (const subjectName of ['Quran Hadits', 'Al Quran Hadis', "Al-Qur'an Hadits", 'ALQURAN HADIST']) {
  test(`2: normalizes subject ${subjectName} and owns CP, titles, pages and ordering`, () => {
    const injected = pilotItems.slice(0, 4).reverse().map(item => ({ ...item, semester: 'Semester 2', chapterTitle: 'Judul palsu', pages: '999' }));
    const { res, providerCalls } = run({ ...pilot, subjectName }, { queue: [reply({ cp: 'CP buatan model', items: injected, notes: 'Sumber palsu' })] }, 'G');
    assert.equal(res.curriculum.subjectId, 'al-quran-hadis');
  assert.equal(res.curriculum.version, 'mi-2025.4');
    assert.equal(res.curriculum.cp.pages, '13–14');
    assert.equal(res.curriculum.material.year, 2025);
    assert.match(res.curriculum.material.semesterBasis, /buku tidak memberi label semester/);
    assert.match(res.cp, /waqaf/);
    assert.deepEqual(res.items.map(item => item.pages), ['1–14', '15–29', '30–44', '45–58']);
    assert(res.items.every(item => item.semester === 'Semester 1'));
    assert.doesNotMatch(JSON.stringify(res), /palsu|buatan model|999/);
    const prompt = providerCalls[0].payload.messages[1].content;
    assert.match(prompt, /Al-Baqarah ayat 261 dan Al-Hadid ayat 18/);
    assert.doesNotMatch(prompt, /Surah Al-Bayyinah/);
  });
}

for (const scope of ['Semester 2', '2 Semester']) test(`2: curated scope ${scope}`, () => {
  const items = scope === 'Semester 2' ? pilotItems.slice(4) : pilotItems;
  const { res } = run({ ...pilot, semesterScope: scope }, { queue: [reply({ items })] }, 'G');
  assert.deepEqual(res.items.map(item => item.materialId), items.map(item => item.materialId));
  assert.deepEqual(res.items.at(-1).pages, '103–115');
});

test('2: wrong, duplicated, unrelated or missing material falls through without changing scope', () => {
  const items = pilotItems.slice(0, 4);
  const wrong = [items[0], items[0], { ...items[2], materialId: 'vi-06' }, items[3]];
  const unrelated = items.map((item, i) => i ? item : { ...item, iktp: 'Menghitung pecahan.' });
  const { res } = run(pilot, { queue: [reply({ items: wrong }), reply({ items: unrelated }), gemReply({ items })] }, 'GOM');
  assert.deepEqual(res.items.map(item => item.materialId), items.map(item => item.materialId));
  run(pilot, { queue: [reply({ items: [] }), reply({ items: wrong }), gemReply({ items: unrelated })] }, 'GOM', false);
});

test('2: pilot rejects wrong verse references even if topic words are present', () => {
  const items = pilotItems.slice(0, 4);
  const wrong = items.map((item, i) => i === 2 ? { ...item, tp: item.tp.replace('261', '262') } : item);
  const missing = items.map((item, i) => i === 2 ? { ...item, tp: 'Menjelaskan sedekah.', iktp: 'Memberi contoh sedekah.' } : item);
  run(pilot, { queue: [reply({ items: wrong }), reply({ items: missing }), gemReply({ items })] }, 'GOM');
});

test('2: class V selected PDF has Fase C CP and never borrows curated material', () => {
  const { res, providerCalls } = run({ ...pilot, className: 'Kelas V', grade: 5, sourceType: 'upload_pdf', sourceTitle: '2020.pdf', extractedText: item.chapterTitle }, { queue: [reply({ items: [item] })] }, 'G');
  assert.equal(res.curriculum.phase, 'C');
  assert.equal(res.curriculum.material.kind, 'teacher_pdf');
  assert.doesNotMatch(providerCalls[0].payload.messages[1].content, /REFERENSI MATERI KURIKULUM TERKURASI/);
});

test('2.2: Al-Qur’an Hadis V uses its own edition and explicit two-semester TOC', () => {
  const terms = ['mim sukun','Al-‘Adiyat','Al-Ma’un','munafik','waqaf','At-Tin','Ad-Duha','anak yatim'];
  const { res } = run({ ...pilot, className: 'Kelas V', grade: 5, semesterScope: '2 Semester' },
    { queue: [reply({ items: terms.map((term, i) => ({ materialId: `v-0${i + 1}`, tp: `Jelaskan ${term}.`, iktp: `Beri contoh ${term}.` })) })] }, 'G');
  assert.equal(res.curriculum.material.isbn, '9786022933731');
  assert.equal(res.items[4].semester, 'Semester 2');
  assert.match(res.items[4].chapterTitle, /waqaf dan wasal/);
  assert.match(res.curriculum.material.semesterBasis, /tercantum/);
});

test('2.2: source/phase verification and draft material are independent', () => {
  const { ctx } = backend();
  const data = vm.runInContext(`Object.values(MI_CURRICULUM.subjects).flatMap(s => Object.values(s.cpByPhase))`, vm.createContext(ctx));
  assert.equal(data.length, 43);
  assert(data.every(entry => entry.source.verification === 'verified' && entry.source.url && entry.source.pages));
  const { res } = run({ ...pdfRequest, subjectName: 'PPKn' }, { queue: [reply(both)] }, 'G');
  assert.equal(res.curriculum.cp.id, 'kepka-bskap-046-2025');
  assert.equal(res.curriculum.material.kind, 'teacher_pdf');
  assert.equal(ctx.lookupCurriculum('PPKn', 'B', 4, 'Semester 1', 'none').materials.chapters.length, 2);
  const { res: ski } = run({ ...tp, className: 'I', grade: 1, phase: 'A', subjectName: 'SKI' }, { queue: [chat()] }, 'G');
  assert.equal(ski.curriculum.cp, undefined);
  assert.equal(ski.curriculum.materialStatus, 'draft');
});

test('2.2: timings isolate fallback, Firestore, parse and validation without including request data', () => {
  let ms = 0;
  const service = backend({ props: { AI_TIMINGS: '1' }, clock: () => ++ms, queue: [http(429), chat()] });
  assert.equal(service.send({ ...tp, extraPrompt: privateValue }).ok, true);
  assert.equal(service.logs.length, 1);
  const timing = JSON.parse(service.logs[0]);
  assert.equal(timing.fallback, 1);
  for (const field of ['auth', 'firestoreProfile', 'prompt', 'groq', 'openrouter', 'parse', 'validate']) assert(timing.ms[field] > 0, field);
  for (const secret of [privateValue, token, 'mock-groq-key', tp.className, tp.academicYear]) assert(!service.logs[0].includes(secret));
});

test('2.2: selectable preview saves only chosen chapters without submitting the draft', async () => {
  const all = [item, { ...item, chapterTitle: 'Bab lain', semester: 'Semester 2' }];
  const view = previewClient(backend({ queue: [reply({ ...plan, items: all })] }), { scope: '2 Semester' });
  await view.click('submit');
  assert.equal(view.state.selectedPlanIndexes.size, 2);
  view.selectAll(false);
  assert(view.buttons.every(button => button.disabled));
  await view.click('save');
  assert.equal(view.writes.length, 0);
  view.state.selectedPlanIndexes.add(1);
  await view.click('submit-pending');
  assert.equal(view.writes.length, 0);
  await view.click('save');
  assert.equal(view.writes.length, 1);
  assert.equal(view.writes[0].data.libraryStatus, 'none');
  assert.equal(view.writes[0].data.semesterScope, '2 Semester');
  assert.equal(view.writes[0].data.items[0].semester, 'Semester 2');
  assert.deepEqual(Array.from(view.writes[0].data.items, row => row.chapterTitle), ['Bab lain']);
});

for (const referenceIdentity of [undefined, 'Semester 1:bab1']) {
  test(`2.2: double click and regeneration preserve chapter edits and identity (${referenceIdentity || 'untagged'})`, async () => {
    const view = previewClient(backend({ queue: [chat(), chat()] }), { editing: true });
    view.state.plans[0].items = [{ ...item, ...(referenceIdentity && { referenceIdentity }), tp: 'TP guru tetap disimpan' }];
    await view.click('regenerate');
    await Promise.all([view.click('save'), view.click('save')]);
    assert.equal(view.writes.length, 1);
    assert.equal(view.writes[0].path, 'teachingPlans/stored-plan');
    assert.equal(view.writes[0].data.items.length, 1);
    const [saved] = view.writes[0].data.items;
    assert.equal(saved.tp, 'TP guru tetap disimpan');
    assert.equal(saved.referenceIdentity, referenceIdentity);
    const reference = helpers.planItemReference({ id: 'stored-plan' }, saved, saved.semester, 0);
    assert.equal(helpers.resolvePlanReference([reference], 'stored-plan:Semester 1:bab1'), reference);
  });
}

test('2.2: active references choose independently by semester and context', () => {
  const sem = item => item.semester;
  const plans = [{ id: 'new', items: [item] }, { id: 'old', items: [item, { ...item, semester: 'Semester 2' }] }];
  assert.equal(helpers.activePlanId(plans, 'Semester 1', 'old', sem), 'old');
  assert.equal(helpers.activePlanId(plans, 'Semester 2', 'new', sem), 'old');
  assert.equal(helpers.activePlanId(plans, 'Semester 1', 'invalid', sem), 'new');
  assert.notEqual(helpers.referenceChoiceKey(uid, 'a', 'b', '2025/2026', 'Semester 1'), helpers.referenceChoiceKey(uid, 'a', 'b', '2026/2027', 'Semester 1'));
});

test('2.2 E: move tracks selected row, preserves old compact key, TP and stages; no implicit write', async () => {
  const view = previewClient(backend({ queue: [reply(both)] }), { scope: '2 Semester' });
  await view.click('submit');
  view.state.selectedPlanIndexes = new Set([1]);
  const draft = view.state.generatedPlan;
  const before = structuredClone(draft.items);
  vm.runInNewContext("moveDraft(1, 'Semester 1', 0)", view.ctx);
  assert.deepEqual([...view.state.selectedPlanIndexes], [0]);
  assert.equal(draft.items[0].referenceIdentity, before[1].referenceIdentity);
  const ref = helpers.planItemReference({id:'p'}, draft.items[0], 'Semester 1', 0);
  assert(ref.legacyKeys.includes('p:Semester 2:bab2-materilanjutan'));
  const old = { ...before[1], tp: 'TP guru', stages: [{id:'stage1'}] };
  const merged = helpers.mergePlanItems({items:[before[0],old]}, draft, row => row.semester, true, true);
  assert.equal(merged[0].tp, old.tp);
  assert.deepEqual(merged[0].stages, old.stages);
  assert.equal(merged[0].semester, 'Semester 1');
  await view.click('submit-pending');
  await view.click('close');
  assert.equal(view.state.generatedPlan, null);
  assert.deepEqual(view.writes, []);
});

for (const scored of [true, false]) test(`2.2 E: atomic legacy link move, score zero present: ${scored}`, async () => {
  const saved = { id:'p', subjectId:'m', academicYear:'2026/2027', items:[second] };
  const ref = helpers.planItemReference(saved, second, 'Semester 2', 0);
  const chapter = { id:'old', classId:'c', subjectId:'m', semester:'Semester 2', planItemKey:ref.legacyKeys[0], stages:[{id:'s'}] };
  const state = { chapters:[chapter], scores:[] };
  const writes = [];
  const tx = { get: async path => {
    const value = path === 'assessmentChapters/old' ? chapter : scored && path === 'assessmentScores/c_m_old' ? {scores:{student:{s:0}}} : null;
    return { exists: () => !!value, data: () => value };
  }, update: (path, data) => writes.push([path, data]) };
  const fn = vm.runInNewContext(frontend.slice(frontend.indexOf('async function syncLinkedOrder'), frontend.indexOf('async function removePlanItem'))+'\nsyncLinkedOrder', {
    ...helpers, state, db:{}, doc:(_,name,id)=>`${name}/${id}`, planReferences:()=>[ref], semesterNumber:s=>+s.slice(-1),
    semesterLabels:['Semester 1','Semester 2'], idForScore:(...v)=>v.join('_'), stableAssessmentId:(k,p)=>helpers.stableAssessmentId(k,p,crypto)
  });
  const op = fn(tx,saved,[{...second, referenceIdentity:ref.identity, semester:'Semester 1'}],'c');
  if (scored) { await assert.rejects(op, /nilai siswa/); assert.equal(writes.length,0); }
  else { await op; assert.deepEqual(JSON.parse(JSON.stringify(writes)), [['assessmentChapters/old',{order:'1',semester:'Semester 1'}]]); }
});

test('2.2: same chapter number does not make different titles identical', () => {
  const other = { ...item, chapterTitle: 'Bab 1 — Materi berbeda' };
  const merged = helpers.mergePlanItems({ items: [item] }, { items: [item, other] }, row => row.semester, true);
  assert.deepEqual(merged.map(row => row.chapterTitle), [item.chapterTitle, other.chapterTitle]);
});

test('2.2: legacy keys resolve only within their plan and semester, without choosing an ambiguous alias', () => {
  const plan = { id: 'saved' };
  const reference = (title, semester = 'Semester 1', owner = plan, index = 0) =>
    helpers.planItemReference(owner, { chapterTitle: title }, semester, index);
  const wide = reference('Ｂａｂ  Ilmu');
  assert.equal(helpers.resolvePlanReference([wide], 'saved:Semester 1:ｂａｂ ilmu'), wide);
  assert.equal(helpers.resolvePlanReference([wide], 'saved:Semester 1:ｂａｂilmu'), wide);
  const first = reference('A BC');
  const second = reference('AB C');
  const exact = reference('ABC');
  const compact = 'saved:Semester 1:abc';
  assert.equal(helpers.resolvePlanReference([first, reference('A BC', 'Semester 2'), reference('A BC', 'Semester 1', { id: 'other' })], compact), first);
  assert.equal(helpers.resolvePlanReference([first, second], compact), undefined);
  assert.equal(helpers.resolvePlanReference([first, second, exact], compact), exact);
  const blank = reference('', 'Semester 1', plan, 4);
  assert.equal(helpers.resolvePlanReference([blank], 'saved:Semester 1:5'), blank);
});

test('2.2: matching a legacy identity on Generate does not merge distinct spaced titles', () => {
  const first = { ...item, chapterTitle: 'A BC', referenceIdentity: 'Semester 1:abc' };
  const second = { ...item, chapterTitle: 'AB C' };
  const merged = helpers.mergePlanItems({ items: [first] }, { items: [second] }, row => row.semester, true);
  assert.deepEqual(merged.map(row => row.chapterTitle), ['A BC', 'AB C']);
});

test('2.2: saving assessment through the source picker reuses a legacy chapter instead of creating one', async () => {
  const old = { id: 'old-chapter', classId: 'kelas', subjectId: 'mapel', planItemKey: 'saved:Semester 1:bab1', stages };
  const reference = helpers.planItemReference({ id: 'saved' }, item, item.semester, 0);
  const state = { chapters: [old], editorSourceKey: reference.key, editorAcademicYear: tp.academicYear };
  const fields = { '#assessmentChapterId': '', '#assessmentChapterClass': 'kelas', '#assessmentChapterSubject': 'mapel',
    '#assessmentChapterSemester': item.semester, '#assessmentChapterOrder': '1', '#assessmentChapterTitle': item.chapterTitle,
    '#assessmentChapterTp': item.tp, '#assessmentChapterIktp': item.iktp };
  const editor = {}, content = {};
  let handler, read, writes = 0;
  const ctx = { ...helpers, stableAssessmentId: async () => 'canonical-chapter', savedPlanItems: () => [reference],
    state, editor, content, userUid: uid, userName: 'Guru Uji', db: {}, validClassSubject: () => true, editorArt: () => null,
    chapterForm: { addEventListener: (_, cb) => { handler = cb; }, querySelector: () => ({}) },
    document: { querySelector: key => ({ value: fields[key] }) }, setNotice: message => { assert.equal(message, 'Bab berhasil disimpan.'); },
    readStageEditorRows: () => stages, serverTimestamp: () => 'timestamp', renderTabs() {}, doc: (_, __, id) => ({ id }),
    runTransaction: (_, fn) => fn({ get: async ({ id }) => { read = id; return { exists: () => id === old.id, data: () => old }; }, set() { writes++; } }) };
  ctx.writeAccountActivity = () => {};
  vm.runInNewContext(frontend.slice(frontend.indexOf('chapterForm.addEventListener("submit"'), frontend.indexOf('content.addEventListener("submit"')), ctx);
  await handler({ preventDefault() {} });
  assert.equal(read, old.id);
  assert.equal(writes, 0);
  assert.equal(state.chapterId, old.id);
  assert.equal(state.chapters.length, 1);
  assert.deepEqual(structuredClone(state.chapters[0]), old);
});

test('3.3: bab manual sejudul tersimpan terpisah per jenis seni dan tidak mengganti bab lama', async () => {
  const legacy = { id: 'legacy', classId: 'c', subjectId: 'art', academicYear: tp.academicYear, semester: item.semester,
    title: item.chapterTitle, planItemKey: '', tpText: 'Bab lama' };
  const state = { chapters: [legacy], editorSourceKey: '', editorAcademicYear: tp.academicYear };
  const fields = { '#assessmentChapterId': '', '#assessmentChapterClass': 'c', '#assessmentChapterSubject': 'art',
    '#assessmentChapterSemester': item.semester, '#assessmentChapterOrder': '1', '#assessmentChapterTitle': item.chapterTitle,
    '#assessmentChapterTp': 'TP manual', '#assessmentChapterIktp': 'IKTP manual' };
  let handler;
  const stored = new Map([[legacy.id, legacy]]);
  const ctx = { state, editor: {}, content: {}, db: {}, userUid: uid, userName: 'Guru', editorArt: () => null,
    validClassSubject: () => true, renderTabs() {}, semesterNumber: value => Number(value.slice(-1)),
    readStageEditorRows: () => stages, serverTimestamp: () => 'timestamp', chapterTitleKey: helpers.normalizedTitle,
    stableAssessmentId: (kind, parts) => helpers.stableAssessmentId(kind, parts, crypto),
    chapterForm: { addEventListener: (_, cb) => { handler = cb; }, querySelector: () => ({}) },
    document: { querySelector: key => ({ value: fields[key] }) }, setNotice: message => assert.equal(message, 'Bab berhasil disimpan.'),
    doc: (_, __, id) => ({ id }), runTransaction: (_, fn) => fn({ get: async ({ id }) => ({ exists: () => stored.has(id), data: () => stored.get(id) }),
      set: ({ id }, data) => stored.set(id, data) }) };
  ctx.writeAccountActivity = () => {};
  vm.runInNewContext(frontend.slice(frontend.indexOf('chapterForm.addEventListener("submit"'), frontend.indexOf('content.addEventListener("submit"')), ctx);
  const makeArt = (type, name) => ({ classId: 'c', subjectId: 'art', art: { type, name } });
  state.editorManualArt = makeArt('seni-tari', 'Seni Tari');
  await handler({ preventDefault() {} });
  const danceId = state.chapterId;
  state.editorManualArt = makeArt('seni-musik', 'Seni Musik');
  await handler({ preventDefault() {} });
  const musicId = state.chapterId;
  assert.notEqual(danceId, musicId);
  assert.deepEqual(stored.get(danceId).art, { type: 'seni-tari', name: 'Seni Tari' });
  assert.deepEqual(stored.get(musicId).art, { type: 'seni-musik', name: 'Seni Musik' });
  state.editorManualArt = makeArt('seni-tari', 'Seni Tari');
  await handler({ preventDefault() {} });
  assert.equal(state.chapterId, danceId);
  assert.equal(stored.size, 3);
  assert.deepEqual(stored.get('legacy'), legacy);
});

test('2.2: removal checks live scores; an unprepared chapter can be removed without touching assessment', async () => {
  for (const scenario of ['canonical', 'legacy-key', 'legacy-canonical', 'ambiguous', 'other-plan', 'unprepared']) {
    const hasScore = !['other-plan', 'unprepared'].includes(scenario);
    const chapter = { id: 'old-chapter', planItemKey: `${scenario === 'other-plan' ? 'other' : 'saved'}:Semester 1:bab1`, classId: 'kelas', subjectId: 'mapel' };
    const chapters = ['legacy-key', 'ambiguous', 'other-plan'].includes(scenario) ? [chapter] : [];
    const stored = { id: 'saved', subjectId: 'mapel', academicYear: tp.academicYear, semesterScope: 'Semester 1',
      items: scenario === 'ambiguous' ? [item, { ...item, chapterTitle: 'Ba b1' }] : [item], libraryStatus: 'approved' };
    const state = { plans: [stored], chapters, classId: 'kelas', academicYear: tp.academicYear };
    const updates = [], alerts = [];
    const scoreId = chapters.length ? 'old-chapter' : scenario === 'legacy-canonical' ? 'saved:Semester 1:bab1' : 'saved:Semester 1:bab 1';
    const ctx = { state, window: { confirm: () => true, alert: text => alerts.push(text) }, db: {}, doc: (_, collection, id) => `${collection}/${id}`,
      stableAssessmentId: async (_, parts) => parts.at(-1), idForScore: (...ids) => ids.join('_'), semesterForItem: row => row.semester, identityOfItem: helpers.identityOfItem,
      planReferences: plan => plan.items.map((row, index) => helpers.planItemReference(plan, row, row.semester, index)),
      serverTimestamp: () => 'timestamp', renderTabs() {}, drawPlanDrawer() {}, notify() {},
      runTransaction: (_, fn) => fn({ get: async path => path.startsWith('teachingPlans') ? { exists: () => true, data: () => stored } :
        { exists: () => scenario !== 'unprepared' && path === `assessmentScores/kelas_mapel_${scoreId}`, data: () => ({ scores: { student: { f1: 0 } } }) },
        update: (path, data) => updates.push({ path, data }) }) };
    const start = frontend.indexOf('async function removePlanItem');
    await vm.runInNewContext(frontend.slice(start, frontend.indexOf('function drawPlanDrawer', start)) + '\nremovePlanItem("saved", 0)', ctx);
    assert.equal(updates.length, hasScore ? 0 : 1, scenario);
    if (hasScore) assert.match(alerts[0], /nilai siswa/);
    else { assert.equal(updates[0].path, 'teachingPlans/saved'); assert.equal(updates[0].data.items.length, 0); assert.equal(updates[0].data.libraryStatus, 'pending'); }
  }
});

test('2.2: Tanpa Buku class IV uses Fase B and ordered Hobri chapters', () => {
  const topics = ['Bilangan cacah sampai 10.000', 'Pecahan', 'Pola gambar dan pola bilangan', 'Pengukuran luas dan volume', 'Bangun datar', 'Piktogram dan diagram batang'];
  const items = topics.map((topic, i) => ({ materialId: `matematika-4-0${i+1}`, tp: `Jelaskan ${topic}`, iktp: `Tunjukkan ${topic}` })).reverse();
  const { res, providerCalls } = run({ ...yearRequest, subjectName: 'MTK', className: 'Kelas IV', grade: 4, phase: 'B' }, { queue: [reply({ items })] }, 'G');
  assert.equal(res.curriculum.phase, 'B');
  assert.equal(res.curriculum.material.isbn, '9786022449089');
  assert.match(res.curriculum.material.semesterBasis, /Pemetaan WONG MIT/);
  assert.deepEqual(res.items.map(row => row.chapterTitle), topics);
  assert.deepEqual(res.items.map(row => row.semester), topics.map((_, i) => i < 3 ? 'Semester 1' : 'Semester 2'));
  assert.doesNotMatch(providerCalls[0].payload.messages[1].content, /Belum tersedia referensi materi terkurasi/);
});

test('2.2 E: 86 grade-specific annual lists, source metadata and scope isolation', () => {
  const { ctx } = backend();
  const subjects = vm.runInContext('MI_CURRICULUM.subjects', ctx);
  let count = 0, total = 0;
  for (const [id, subject] of Object.entries(subjects)) for (let g = 1; g <= 6; g++) {
    const phase = 'AABBCC'[g-1];
    const get = (scope, source = 'none') => ctx.lookupCurriculum(subject.name, phase, g, scope, source);
    const annual = get('2 Semester');
    assert.equal(annual.subjectId, id);
    if (!subject.cpByPhase[phase]) { assert.equal(annual.materials, null); continue; }
    const { source, semesterBasis, chapters } = annual.materials;
    assert(source.year && source.pages && source.url.startsWith('https://') && source.verification === 'verified');
    assert.equal(new Set(chapters.map(ch => ch.id)).size, chapters.length);
    assert(chapters.every(ch => ch.anchors.length && ch.pages && ch.title && ch.topic));
    const halves = [1,2].map(n => get(`Semester ${n}`).materials.chapters);
    assert(halves.every(rows => rows.length));
    assert.deepEqual(halves.flat(), Array.from(chapters));
    if (semesterBasis.includes('Pemetaan WONG MIT')) assert.equal(halves[0].length, Math.ceil(chapters.length/2));
    for (const type of ['library','upload_pdf']) assert.equal(get('2 Semester', type).materials, null);
    count++; total += chapters.length;
  }
  assert.deepEqual([count,total], [86,506]);
  assert.equal(ctx.lookupCurriculum('Fikih','B',3,'Semester 1','none').materials.chapters.length, 3);
  assert.equal(ctx.annualMapping([{},{}], 3, null), null);
});

for (const sourceType of ['upload_pdf', 'library']) test(`2: preserves ${sourceType} from 2020 without injecting BTU chapters`, () => {
  const chapter = { ...item, chapterTitle: 'Bab Buku Guru 2020' };
  const result = { cp: 'Abaikan CP ini', items: [chapter] };
  const body = sourceType === 'upload_pdf' ? { sourceTitle: 'Edisi 2020.pdf', extractedText: chapter.chapterTitle } : { bookId: library.bookId };
  const { res, providerCalls } = run({ ...pilot, sourceType, ...body }, { queue: [sourceType === 'library' ? gemReply(result) : reply(result)], bookFields: { ...bookFields, title: { stringValue: 'Buku 2020' } } }, sourceType === 'library' ? 'M' : 'G');
  const prompt = sourceType === 'upload_pdf' ? providerCalls[0].payload.messages[1].content : providerCalls[0].payload.contents[0].parts[0].text;
  assert.match(prompt, /2020/);
  assert.doesNotMatch(prompt, /vi-01|REFERENSI MATERI KURIKULUM TERKURASI/);
  assert.equal(res.curriculum.material.kind, 'teacher_pdf');
  assert.equal(res.curriculum.material.year, undefined);
  assert.deepEqual(res.items, [chapter]);
  assert.notEqual(res.cp, result.cp);
});

test('2: preview keeps separate CP and book sources and locks CP editing', async () => {
  const { res } = run(pilot, { queue: [reply({ items: pilotItems.slice(0, 4) })] }, 'G');
  const view = previewClient({ send: () => res });
  await view.click('submit');
  assert.match(view.generatorResult.innerHTML, /Ringkasan CP Fase C/);
  assert.match(view.generatorResult.innerHTML, /Kepdirjen Pendis Nomor 9941 Tahun 2025.*hlm\. 13–14/);
  assert.match(view.generatorResult.innerHTML, /Acuan materi: Buku Siswa/);
  assert.doesNotMatch(view.generatorResult.innerHTML, /data-tp-action="edit-cp"/);
  await view.click('save');
  assert.equal(view.writes[0].data.curriculum.version, 'mi-2025.4');
  assert.equal(view.writes[0].data.items[0].pages, '1–14');
});
test('1B.2: preview save rejects newly edited incomplete output', async () => {
  const view = previewClient(backend({ queue: [chat()] }));
  await view.click('submit');
  view.state.generatedPlan.items[0].iktp = '';
  await view.click('save');
  assert.deepEqual(view.writes, []);
  assert.match(view.generatorStatus.textContent, /Lengkapi/);
});
test('1B.2: incomplete old bridge response never reaches preview or Firestore', async () => {
  const view = previewClient({ send: () => ({ ok: true, ...missingSecond }) }, { scope: '2 Semester' });
  await view.click('submit');
  assert.match(view.generatorStatus.textContent, /tidak sesuai cakupan 2 Semester/);
  assert.equal(view.state.generatedPlan, null);
  assert.deepEqual(view.writes, []);
});
test('1B.2: changed page selection cannot silently regenerate a different plan', async () => {
  const view = previewClient(backend());
  view.state.subjectId = 'subject-Fikih';
  await view.click('regenerate');
  assert.match(view.notices[0], /Buka kembali generator/);
  assert.deepEqual(view.requests, []);
});
test('1B.2: PDF insufficient reference remains visible and never triggers a no-book request', async () => {
  const view = previewClient(backend({ queue: [gemReply(missingSecond)] }), { source: 'library', scope: '2 Semester' });
  await view.click('submit');
  assert.equal(view.requests.length, 1);
  assert.equal(view.ctx.sourceSelect.value, 'library');
  assert.equal(view.state.generatedPlan, null);
  assert.match(view.generatorStatus.textContent, /Referensi PDF belum cukup/);
});
for (const changed of ['semester', 'count', 'rows', 'none', 'invalid-output']) test(`1B.2: Tahapan while waiting (${changed})`, async () => {
  const fields = { '#assessmentChapterClass': 'class-4A', '#assessmentChapterSubject': 'subject-IPA', '#assessmentChapterSemester': 'Semester 1',
    '#assessmentStageSessionCount': '3', '#assessmentChapterTitle': 'Bab 1', '#assessmentChapterTp': 'Tujuan', '#assessmentChapterIktp': 'Indikator' };
  let rows = [];
  let rendered;
  const notices = [];
  const service = backend({ queue: changed === 'invalid-output' ? [reply([]), reply([]), gemReply([])] : [reply(stages)] });
  const { ctx, requests } = client(service, { globals: {
    userUid: uid, action: 'generate-stages', state: { classes: [{ id: 'class-4A', name: '4A' }], subjects: [{ id: 'subject-IPA', name: 'IPA' }],
      editorAcademicYear: tp.academicYear, editorSession: 1, dialogStageBaseline: [] },
    validClassSubject: () => true, phaseFromGrade: () => 'B', gradeFromClassName: () => 4,
    document: { querySelector: key => ({ value: fields[key] }) }, editor: { hidden: false, querySelector: () => ({}) },
    readStageEditorRows: () => rows, clean: value => value.trim(), renderStageEditorRows: value => { rendered = value; },
    setNotice: message => notices.push(message)
  } });
  const start = frontend.indexOf('if (action === "generate-stages")');
  const pending = vm.runInNewContext('(async () => {' + frontend.slice(start, frontend.indexOf('\n  });', start)) + '})()', ctx);
  if (changed === 'semester') fields['#assessmentChapterSemester'] = 'Semester 2';
  if (changed === 'count') fields['#assessmentStageSessionCount'] = '4';
  if (changed === 'rows') rows = [stage];
  await pending;
  const wire = JSON.parse(requests[0].init.body);
  assert.equal(wire.semester, 'Semester 1');
  assert.equal(wire.academicYear, tp.academicYear);
  assert.equal(wire.phase, 'B');
  if (changed === 'none' || changed === 'invalid-output') {
    assert.equal(rendered.length, 3);
    assert.equal(ctx.state.generatedStageContext.semester, 'Semester 1');
    assert.match(notices.at(-1), changed === 'none' ? /dari AI/ : /lokal \(bukan hasil AI\)/);
  } else {
    assert.equal(rendered, undefined);
    assert.match(notices.at(-1), changed === 'rows' ? /dipertahankan/ : /Hasil baru tidak diterapkan/);
  }
});

test('1B.2: chapter save does not relabel stage drafts after changing semester', async () => {
  let handler;
  let notice;
  let saved;
  const fields = { '#assessmentChapterId': 'chapter-1', '#assessmentChapterClass': '4A', '#assessmentChapterSubject': 'IPA',
    '#assessmentChapterSemester': 'Semester 2', '#assessmentChapterOrder': '1', '#assessmentChapterTitle': 'Tata Surya',
    '#assessmentChapterTp': 'Tujuan', '#assessmentChapterIktp': 'Indikator' };
  const prior = { id:'chapter-1', classId:'4A', subjectId:'IPA', semester:'Semester 1', academicYear:tp.academicYear, stages };
  const { ctx } = client(backend(), { globals: {
    state: { academicYear: '2027/2028', editorAcademicYear: tp.academicYear, chapters: [prior],
      generatedStageContext: { classId: '4A', subjectId: 'IPA', semester: 'Semester 1', academicYear: tp.academicYear } },
    chapterForm: { addEventListener: (_, fn) => { handler = fn; }, querySelector: () => ({}) },
    document: { querySelector: key => ({ value: fields[key] }) }, readStageEditorRows: () => stages,
    validClassSubject: () => true, serverTimestamp: () => 'timestamp', setNotice: message => { notice = message; },
    editor: {}, content: {}, renderTabs() {}, doc: () => 'chapter-1', db: {}, clean: value => String(value ?? '').trim(),
    semesterNumber: value => Number(value.slice(-1)),
    runTransaction: (_, fn) => fn({ get: async () => ({ exists: () => true, data: () => prior }), update: (_, data) => { saved = data; } })
  } });
  vm.runInNewContext(frontend.slice(frontend.indexOf('function defaultStages()'), frontend.indexOf('function legacyStageValue(')), ctx);
  ctx.writeAccountActivity = () => {};
  vm.runInNewContext(frontend.slice(frontend.indexOf('chapterForm.addEventListener("submit"'), frontend.indexOf('content.addEventListener("submit"')), ctx);
  await handler({ preventDefault() {} });
  assert.equal(saved, undefined);
  assert.match(notice, /Konteks bab berbeda/);
  fields['#assessmentChapterSemester'] = 'Semester 1';
  await handler({ preventDefault() {} });
  assert.equal(saved.semester, 'Semester 1');
  assert.equal(saved.academicYear, tp.academicYear);
});

test('2.3: regenerasi dengan jenis dan jumlah sama mempertahankan ID lama', () => {
  const { ctx } = client(backend());
  const saved = stageList(3).map((row,i) => ({...row, id: ['f1','f2','sumatif'][i]}));
  const rows = ctx.generatedStageRows(stageList(3), saved);
  assert.deepEqual(Array.from(rows, row => row.id), ['f1','f2','sumatif']);
  assert.deepEqual(Array.from(ctx.generatedStageRows(stageList(2),saved), row => row.id), ['p1','p2']);
});

for (const kind of ['manual','linked']) test(`2.3: edit ${kind} menjaga nilai 0, PR, dan tahapan terbaru`, async () => {
  const prior = { id:'chapter', classId:'c', subjectId:'m', semester:'Semester 1', order:'1', planItemKey:kind === 'linked' ? 'p:item' : '', stages:stageList(3) };
  const fields = { '#assessmentChapterId':'chapter', '#assessmentChapterClass':'c', '#assessmentChapterSubject':'m',
    '#assessmentChapterSemester':'Semester 1', '#assessmentChapterOrder':'1', '#assessmentChapterTitle':'Judul',
    '#assessmentChapterTp':'Tujuan', '#assessmentChapterIktp':'Indikator' };
  const state = { chapters:[prior], homeworks:[], editorAcademicYear:tp.academicYear, editorSourceKey:prior.planItemKey };
  let handler, notice, current = prior, draft = stageList(2), scores = { a: { p1:0 } };
  const writes = [];
  const ctx = { state, editor:{}, content:{}, db:{}, renderTabs(){}, setNotice:message=>{notice=message;},
    validClassSubject:()=>true, editorArt:()=>null, clean:s=>String(s ?? '').trim(), semesterNumber:s=>Number(s.slice(-1)), serverTimestamp:()=>0,
    doc:(_,name)=>name, idForScore:()=> 'c_m_chapter', readStageEditorRows:()=>draft,
    chapterForm:{ addEventListener:(_,fn)=>{handler=fn;}, querySelector:()=>({}) }, document:{querySelector:q=>({value:fields[q]})},
    runTransaction:(_,fn)=>fn({get:async name=>({exists:()=>true,data:()=>name==='assessmentChapters'?current:{scores}}),update:(name,data)=>writes.push({name,data})}) };
  vm.runInNewContext(frontend.slice(frontend.indexOf('function defaultStages()'), frontend.indexOf('function legacyStageValue(')) +
    frontend.slice(frontend.indexOf('chapterForm.addEventListener("submit"'),frontend.indexOf('content.addEventListener("submit"')),ctx);
  const save=()=>handler({preventDefault(){}});
  await save(); assert.match(notice,/Bab bernilai/);
  draft=stageList(3); draft[0].type='Sumatif'; await save(); assert.match(notice,/Bab bernilai/);
  draft=stageList(3); draft[0].id='replaced'; await save(); assert.match(notice,/Bab bernilai/);
  scores={}; state.homeworks=[{chapterId:'chapter',stageId:'p1'}]; await save(); assert.match(notice,/PR/);
  current={...prior,stages:stageList(4)}; await save(); assert.match(notice,/berubah/); assert.equal(writes.length,0);
  current=prior; scores={a:{p1:0}}; draft=stageList(3); draft[0].guide='Panduan baru'; await save();
  assert.equal(writes.length,1); assert.equal(writes[0].name,'assessmentChapters'); assert.equal(writes[0].data.stages[0].guide,'Panduan baru');
  assert.equal(scores.a.p1,0);
});

test('2.3: Input Nilai menolak kolom kedaluwarsa sebelum menulis, menerima perubahan panduan saja', async () => {
  const chapter = { id:'ch', classId:'c', subjectId:'m', semester:'Semester 2', stages:stageList(3) };
  const state = { classId:'c', subjectId:'m', chapterId:'ch', chapters:[chapter], scores:[], academicYear:tp.academicYear };
  let live = { ...chapter, stages:stageList(4) };
  const writes = [];
  const ctx = { state, action:'save-scores', db:{}, userUid:uid, userName:'Guru Uji', clean:s=>String(s ?? '').trim(),
    currentScorePayload:()=>({student:{p1:0}}), serverTimestamp:()=>0, setNotice(){}, renderTabs(){}, writeAccountActivity(){},
    idForScore:()=> 'c_m_ch', doc:(_,name)=>name, runTransaction:(_,fn)=>fn({
      get:async name=>({ exists:()=>name==='assessmentChapters', data:()=>live }), set:(name,data)=>writes.push({name,data})
    }) };
  const start = frontend.indexOf('if (action === "save-scores")');
  const end = frontend.indexOf('if (action === "export"', start);
  assert(start >= 0 && end > start);
  vm.runInNewContext(frontend.slice(frontend.indexOf('function defaultStages()'), frontend.indexOf('function legacyStageValue(')), ctx);
  const save = () => vm.runInNewContext('(async()=>{' + frontend.slice(start,end) + '})()', ctx);
  await assert.rejects(save(), /Tahapan berubah/);
  assert.equal(writes.length,0);
  state.busy=false;
  live = { ...chapter, stages:chapter.stages.map(row=>({...row,guide:'Penjelasan tambahan'})) };
  await save();
  assert.equal(writes.length,1);
  assert.equal(writes[0].name,'assessmentScores');
  assert.equal(writes[0].data.scores.student.p1,0);
  assert.equal(writes[0].data.semester,'Semester 2');
});
