const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');
const root = path.join(__dirname, '..');
const gas = fs.readFileSync(path.join(root, 'gas-ai-bridge/Notifications.gs'), 'utf8');
const gasGlobals = { Date, console: { warn() {} }, Utilities: {
  DigestAlgorithm: { SHA_256: 'sha256' },
  computeDigest: (algorithm, value) => crypto.createHash(algorithm).update(value).digest(),
  base64EncodeWebSafe: value => Buffer.from(value).toString('base64url')
} };
const api = vm.runInNewContext(gas + `
  ({noticeClock, noticeScheduled, noticeAttendanceEvent, noticeHomework, noticeCleanup, noticeProcessEvents})
`, gasGlobals);

const at = time => new Date('2027-01-04T' + time + ':00+07:00');
const jan4 = '2027-01-04';
const local = (time) => api.noticeClock(at(time));

function fixture({ legacyReads = false } = {}) {
  const data = new Map();
  const pushes = [];
  const metrics = { reads: 0, recordReads: 0, aggregateQueries: 0, requests: 0, writes: 0, deletes: 0 };
  function tallyRead(count) {
    metrics.reads += count;
    metrics.requests++;
  }
  let sequence = 0;
  const put = (path, fields) => {
    const row = { path, id: path.split('/').at(-1), data: fields, version: String(++sequence) };
    data.set(path, row);
    return row;
  };
  const ready = { status: 'Aktif' };
  for (const id of ['a', 'b', 'c']) {
    put('users/' + id, { isActive: id !== 'c', teacherId: 't' + id });
    put('teachers/t' + id, ready);
    put('users/' + id + '/pushDevices/device', { token: 'token-' + id });
  }
  for (const [id, name] of [['4a', '4A'], ['6a', '6A'], ['8a', '8A']]) put('classes/' + id, { name, status: id === '8a' ? 'Nonaktif' : 'Aktif' });
  for (const [id, name] of [['mat', 'Matematika'], ['seni', 'Seni Budaya'], ['qh', "Qur'an Hadits"]]) put('subjects/' + id, { ...ready, name });
  function assignment(id, teacherId, classId, subjectId, day = 'Senin') {
    put('teachingAssignments/' + id, { ...ready, teacherId, classId, subjectId, days: [day] });
  }
  assignment('one', 'ta', '4a', 'mat');
  assignment('duplicate', 'ta', '4a', 'mat');
  assignment('two', 'ta', '4a', 'seni');
  assignment('third', 'ta', '6a', 'qh', 'Selasa');
  assignment('other', 'tb', '6a', 'qh');
  assignment('inactive-account', 'tc', '6a', 'seni');
  assignment('inactive-class', 'ta', '8a', 'seni');
  put('settings/academic', { academicYear: '2026/2027' });
  put('students/s1', { ...ready, classId: '4a' });
  put('students/s2', { ...ready, classId: '4a' });
  put('students/s3', { ...ready, classId: '6a' });
  const store = {
    now: at('08:15'),
    get: path => { tallyRead(1); return data.get(path) || null; },
    remove(rows) {
      if (rows.length) metrics.requests++;
      metrics.deletes += rows.length;
      rows.forEach(row => data.delete(row.path));
    },
    query(collection, { parent = '', group, where, limit } = {}) {
      const rows = [...data.values()].filter(row => {
        if (group ? row.path.split('/').at(-2) !== collection : row.path.split('/').slice(0, -1).join('/') !== [parent, collection].filter(Boolean).join('/')) return false;
        if (!where) return true;
        const { field, op, value } = where.fieldFilter;
        const actual = row.data[field.fieldPath];
        if (op === 'ARRAY_CONTAINS') return actual?.includes(value.stringValue);
        if (op === 'ARRAY_CONTAINS_ANY') return value.arrayValue.values.some(item => actual?.includes(item.stringValue));
        if (op === 'IN') return value.arrayValue.values.some(item => actual === item.stringValue);
        if (op === 'GREATER_THAN_OR_EQUAL') return actual >= value.stringValue;
        if (op === 'LESS_THAN_OR_EQUAL') return Date.parse(actual) <= Date.parse(value.timestampValue);
        return actual === Object.values(value)[0];
      });
      const result = limit ? rows.slice(0, limit) : rows;
      tallyRead(Math.max(1, result.length));
      if (collection === 'records') metrics.recordReads += Math.max(1, result.length);
      return result;
    },
    hasAttendanceRecords(parent, students) {
      if (legacyReads) return null;
      for (let i = 0; i < students.length; i += 7) {
        metrics.aggregateQueries++;
        tallyRead(1);
        const current = students.slice(i, i + 7);
        if (!current.every(student => {
          const row = data.get(parent + '/records/' + student.id);
          return ['Hadir', 'Sakit', 'Izin', 'Alpa'].includes(row?.data.status);
        })) return false;
      }
      return students.length > 0;
    },
    write(path, fields, previous, stamp) {
      metrics.requests++;
      if (data.has(path) && !previous) throw Object.assign(new Error('exists'), { status: 'ALREADY_EXISTS' });
      metrics.writes++;
      put(path, { ...previous?.data, ...fields, ...(stamp ? { createdAt: this.now.toISOString() } : {}) });
    },
    send(device, tag) {
      metrics.requests++;
      pushes.push([device.data.token, tag]);
      return { status: 200 };
    }
  };
  const feed = (uid, key) => store.get('users/' + uid + '/accountFeed/' + key)?.data;
  const run = now => { store.now = now; api.noticeScheduled(store, api.noticeClock(now), now); };
  function attendance(classId, subjectId, people, extra = {}) {
    const id = [jan4, classId, subjectId].join('__');
    const row = put('attendance/' + id, { date: jan4, classId, subjectId, academicYear: '2026/2027', ...extra });
    people.forEach(student => put(row.path + '/records/' + student, { status: 'Hadir' }));
    return { data: { sourceId: id, uid: extra.submittedByUid } };
  }
  return { store, put, pushes, feed, run, attendance, metrics, clear: () => data.clear() };
}

function scheduler(f) {
  const properties = new Map();
  const cache = new Map();
  const context = { ...gasGlobals,
    Store: f.store, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, val) => cache.set(key, val) }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: name => properties.get(name), setProperty: (name, val) => properties.set(name, val),
      deleteProperty: name => properties.delete(name)
    }) }
  };
  const run = vm.runInNewContext(gas + '\nnoticeConfig = () => ({}); noticeStore = () => Store; runNotificationScheduler;', context);
  return now => {
    f.store.now = now;
    context.Date = class extends Date { constructor(...args) { super(...(args.length ? args : [+now])); } };
    run();
  };
}

test('calendar skips weekly holidays, inclusive semester dates and enabled WHQ at all WIB attendance slots', () => {
  const day = '2027-01-04';
  const cases = [
    { weekly: 'Ahad, Senin', blocks: true },
    { name: 'Libur Nasional', startDate: day, endDate: day, active: true, suppressReminders: true, blocks: true },
    { name: 'Libur Semester', startDate: '2026-12-20', endDate: day, active: true, suppressReminders: true, blocks: true },
    { name: 'WHQ', startDate: day, endDate: '2027-01-07', active: true, suppressReminders: true, blocks: true },
    { name: 'WHQ', startDate: day, endDate: '2027-01-07', active: true, suppressReminders: false, blocks: false },
    { name: 'WHQ', startDate: day, endDate: '2027-01-07', active: false, suppressReminders: true, blocks: false },
    { name: 'Libur Semester', startDate: '2026-12-20', endDate: '2027-01-03', active: true, suppressReminders: true, blocks: false },
    { blocks: false }
  ];
  for (const { blocks, weekly, ...entry } of cases) {
    const f = fixture({ legacyReads: true });
    const run = scheduler(f);
    f.put('settings/academic', { holidays: weekly || [] });
    if (entry.name) {
      f.put('calendarState/revision', {});
      f.put('academicCalendar/one', entry);
    }
    const saved = f.attendance('4a', 'mat', ['s1'], { submittedByUid: 'a' });
    f.put('notificationEvents/attendance', { ...saved.data, type: 'attendance', createdAt: at('08:14').toISOString() });
    for (const [index, time] of ['08:15', '10:00', '12:00'].entries()) {
      run(at(time));
      assert.equal(f.feed('a', 'attendance_' + day)?.tier, blocks ? undefined : index + 1, entry.name);
    }
    assert.equal(f.metrics.recordReads > 0, !blocks);
    assert.equal(f.store.get('attendance/' + saved.data.sourceId).data.submittedByUid, 'a');
    assert.equal(f.store.get('attendance/' + saved.data.sourceId + '/records/s1').data.status, 'Hadir');
  }
});

test('calendar differences cancel already sent teaching and attendance, preserve other events and consume skipped slots', () => {
  const f = fixture();
  const run = scheduler(f);
  const monday = '2027-01-04';
  const tuesday = '2027-01-05';
  run(new Date('2027-01-03T18:00:00+07:00'));
  run(at('08:15'));
  assert.ok(f.feed('a', 'teaching_' + monday));
  assert.ok(f.feed('a', 'attendance_' + monday));
  f.put('calendarState/revision', {});
  f.put('academicCalendar/one', { startDate: monday, endDate: tuesday, active: true, suppressReminders: true });
  f.put('homeworks/pr', { dueDate: monday, createdByUid: 'a', text: 'PR sintetis' });
  f.put('notificationEvents/pr', { type: 'homework', sourceId: 'pr', uid: 'a', createdAt: at('08:31').toISOString() });
  f.put('notificationEvents/review', { type: 'review', sourceId: 'tp', recipient: 'a', decision: 'approved', createdAt: at('08:32').toISOString() });
  f.put('notificationEvents/push-retry', { type: 'push-retry', sourceId: 'attendance_' + monday, uid: 'a', deviceId: 'device', tier: 1, createdAt: at('08:22').toISOString() });
  f.put('users/a/accountFeed/activity', { category: 'activity', kind: 'attendance-saved', date: monday, createdAt: at('08:00').toISOString() });
  f.put('users/a/accountFeed/old', { category: 'activity', kind: 'login', createdAt: '2026-12-01T00:00:00Z' });
  const initialPushes = f.pushes.length;
  run(at('08:45'));
  assert.equal(f.feed('a', 'attendance_' + monday), undefined);
  assert.equal(f.feed('a', 'teaching_' + monday), undefined);
  assert.equal(f.store.get('notificationEvents/push-retry'), null);
  assert.ok(f.feed('a', 'activity'));
  assert.deepEqual(f.pushes.slice(initialPushes).map(push => push[1].split('_')[0]).sort(), ['homework', 'review']);
  run(at('10:00'));
  f.put('calendarState/revision', {});
  f.put('academicCalendar/one', { startDate: monday, endDate: monday, active: false, suppressReminders: true });
  f.put('academicCalendar/two', { startDate: tuesday, endDate: tuesday, active: true, suppressReminders: true });
  run(at('10:15'));
  assert.equal(f.feed('a', 'attendance_' + monday), undefined);
  run(at('12:00'));
  assert.equal(f.feed('a', 'attendance_' + monday).tier, 3);
  run(at('18:00'));
  assert.equal(f.feed('a', 'teaching_' + tuesday), undefined);
  assert.equal(api.noticeClock(new Date('2027-01-04T16:59:59Z')).date, monday);
  const afterMidnight = new Date('2027-01-04T17:00:00Z');
  assert.equal(api.noticeClock(afterMidnight).date, tuesday);
  run(afterMidnight);
  assert.equal(f.feed('a', 'teaching_' + tuesday), undefined);
  assert.equal(f.feed('a', 'old'), undefined);
});

test('WIB slots, evening personalization, grouping and deterministic schedule', () => {
  assert.equal(local('08:14').tier, 0);
  assert.equal(local('08:15').tier, 1);
  assert.equal(local('09:59').tier, 1);
  assert.equal(local('10:00').tier, 2);
  assert.equal(local('11:59').tier, 2);
  assert.equal(local('12:00').tier, 3);
  assert.equal(local('17:59').slot, 'attendance-3');
  assert.equal(local('18:00').slot, 'evening');
  assert.equal(local('00:00').slot, '');
  const f = fixture();
  const evening = new Date('2027-01-03T18:00:00+07:00');
  f.run(evening);
  f.run(evening);
  assert.deepEqual([...f.feed('a', 'teaching_' + jan4).classes[0].subjects].map(item => item.id), ['mat', 'seni']);
  assert.equal(f.feed('b', 'teaching_' + jan4).classes[0].classId, '6a');
  assert.equal(f.feed('c', 'teaching_' + jan4), undefined);
  assert.equal(f.pushes.length, 2);
  const delayed = fixture();
  const midnight = at('00:05');
  api.noticeScheduled(delayed.store, { ...api.noticeClock(midnight), slot: 'evening', teachingDate: jan4 }, midnight);
  assert.ok(delayed.feed('a', 'teaching_' + jan4));
  assert.equal(delayed.pushes.length, 0);
});

test('three attendance tiers, legitimate substitute, partial coverage, and completion after noon', () => {
  const f = fixture();
  const key = 'attendance_' + jan4;
  f.run(at('08:15'));
  f.run(at('08:18'));
  assert.equal(f.feed('a', key).tier, 1);
  assert.equal(f.pushes.length, 2);
  const substitute = f.attendance('4a', 'mat', ['s1', 's2'], { submittedByUid: 'b', isSubstitute: true });
  api.noticeAttendanceEvent(f.store, substitute);
  assert.deepEqual([...f.feed('a', key).classes[0].subjects].map(mapel => mapel.id), ['seni']);
  f.attendance('6a', 'qh', ['s3'], { submittedByUid: 'b' });
  f.run(at('10:03'));
  assert.equal(f.feed('a', key).tier, 2);
  assert.equal(f.feed('b', key), undefined);
  f.attendance('4a', 'seni', ['s1'], { submittedByUid: 'a' });
  f.run(at('12:04'));
  assert.equal(f.feed('a', key).tier, 3);
  assert.equal(f.pushes.length, 4);
  api.noticeAttendanceEvent(f.store, f.attendance('4a', 'seni', ['s1', 's2'], { submittedByUid: 'a' }));
  assert.equal(f.feed('a', key), undefined);
});

test('legacy multi-mapel substitute session satisfies coverage and prevents reminders', () => {
  const f = fixture();
  f.attendance('4a', 'multi-mat-seni', ['s1', 's2'], { teacherId: 'tb', submittedByUid: 'b', isSubstitute: true });
  f.run(at('08:15'));
  assert.equal(f.feed('a', 'attendance_' + jan4), undefined);
  assert.equal(f.pushes.length, 1);
});

test('a failed Firestore read does not produce missing-attendance notice or push', () => {
  const f = fixture();
  f.attendance('6a', 'qh', ['s3'], { teacherId: 'tb' });
  f.store.hasAttendanceRecords = () => { throw Error('Firestore unavailable'); };
  assert.throws(() => f.run(at('08:20')), /unavailable/);
  assert.equal(f.feed('a', 'attendance_' + jan4), undefined);
  assert.equal(f.pushes.length, 0);
});

test('later slots recheck current attendance and reject an extra record in place of an active student', () => {
  const f = fixture();
  const key = 'attendance_' + jan4;
  const session = f.attendance('4a', 'multi-mat-seni', ['s1', 's2'], { teacherId: 'ta' });
  f.run(at('08:15'));
  assert.equal(f.feed('a', key), undefined);
  f.put('attendance/' + session.data.sourceId + '/records/s2', { status: 'invalid' });
  f.put('attendance/' + session.data.sourceId + '/records/former', { status: 'Hadir' });
  f.run(at('10:00'));
  assert.equal(f.feed('a', key).tier, 2);
  f.put('attendance/' + session.data.sourceId + '/records/s2', { status: 'Izin' });
  f.run(at('12:00'));
  assert.equal(f.feed('a', key), undefined);
});

test('school workload compares document reads, aggregate read units and requests', context => {
  function run(legacyReads) {
    const f = fixture({ legacyReads });
    f.clear();
    for (let i = 0; i < 25; i++) {
      f.put('users/u' + i, { isActive: true, teacherId: 't' + i });
      f.put('teachers/t' + i, { status: 'Aktif' });
      f.put('users/u' + i + '/pushDevices/device', { token: 'school-' + i });
    }
    for (let i = 0; i < 12; i++) {
      f.put('classes/c' + i, { name: 'Kelas ' + i, status: 'Aktif' });
      for (let s = 0; s < 25; s++) f.put('students/c' + i + 's' + s, { classId: 'c' + i, status: 'Aktif' });
    }
    for (let i = 0; i < 20; i++) f.put('subjects/m' + i, { name: 'Mapel ' + i, status: 'Aktif' });
    const sessions = Array.from({ length: 50 }, (_, i) => {
      const teacher = i % 25;
      const classId = 'c' + (i % 12);
      const subjectId = 'm' + (Math.floor(i / 12) + (i % 12) * 3) % 20;
      f.put('teachingAssignments/t' + i, { teacherId: 't' + teacher, classId, subjectId, days: ['Senin'], status: 'Aktif' });
      return { teacher, classId, subjectId };
    });
    f.run(new Date('2027-01-03T18:00:00+07:00'));
    let nextSession = 0;
    for (let minute = 360; minute < 1320; minute += 15) {
      const now = new Date(+at('00:00') + minute * 60000);
      f.store.now = now;
      const through = minute === 480 ? 15 : minute === 585 ? 35 : minute === 705 ? 50 : nextSession;
      while (nextSession < through) {
        const { teacher, classId, subjectId } = sessions[nextSession];
        const uid = 'u' + teacher;
        const students = Array.from({ length: 25 }, (_, i) => classId + 's' + i);
        const event = f.attendance(classId, subjectId, students, { submittedByUid: uid, teacherId: 't' + teacher });
        f.put('notificationEvents/a' + nextSession++, { ...event.data, type: 'attendance', createdAt: now.toISOString() });
      }
      if ([495, 600, 720].includes(minute)) f.run(now);
      api.noticeProcessEvents(f.store, now);
    }
    return { ...f.metrics, pushes: f.pushes.length };
  }
  const legacy = run(true);
  const aggregate = run(false);
  context.diagnostic('document path: ' + JSON.stringify(legacy));
  context.diagnostic('aggregate path: ' + JSON.stringify(aggregate));
  assert.equal(aggregate.recordReads, 0);
  assert.equal(legacy.recordReads, 3375);
  assert.equal(aggregate.aggregateQueries, 540);
  assert.equal(legacy.reads - aggregate.reads, 2835);
  assert.equal(aggregate.writes, legacy.writes);
  assert.equal(aggregate.deletes, legacy.deletes);
  assert.equal(aggregate.pushes, legacy.pushes);
});

test('PR respects original WIB window and retains a single entry through completion', () => {
  const f = fixture();
  const homework = f.put('homeworks/pr', { dueDate: jan4, createdByUid: 'a', text: 'Latihan', classId: '4a', subjectId: 'mat' });
  api.noticeHomework(f.store, homework, new Date('2027-01-03T17:59:59+07:00'));
  assert.equal(f.pushes.length, 0);
  api.noticeHomework(f.store, homework, new Date('2027-01-03T18:00:00+07:00'));
  api.noticeHomework(f.store, homework, at('08:15'));
  assert.equal(f.pushes.length, 1);
  api.noticeHomework(f.store, { ...homework, data: { ...homework.data, done: true } }, at('10:00'));
  const saved = f.store.query('accountFeed', { parent: 'users/a' });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].data.resolved, true);
  assert.equal(saved[0].data.unread, false);
  api.noticeHomework(f.store, homework, at('12:00'));
  assert.equal(f.pushes.length, 1);
  api.noticeHomework(f.store, { ...homework, id: 'late' }, new Date('2027-01-04T12:30:01+07:00'));
  assert.equal(f.pushes.length, 1);
});

test('review decisions deduplicate, retry an explicit FCM quota rejection once and remove invalid token', () => {
  const f = fixture();
  const event = { type: 'review', recipient: 'a', sourceId: 'tp_library_x_rev', decision: 'rejected', revision: true,
    createdAt: at('08:15').toISOString() };
  f.put('notificationEvents/review1', event);
  const sends = [];
  f.store.send = (device, tag) => {
    sends.push(tag);
    return sends.length === 1 ? { status: 429 } :
      { status: 404, body: { error: { details: [{ errorCode: 'UNREGISTERED' }] } } };
  };
  api.noticeProcessEvents(f.store, at('08:15'));
  f.put('notificationEvents/review2', event);
  api.noticeProcessEvents(f.store, at('08:30'));
  assert.equal(f.store.query('accountFeed', { parent: 'users/a' }).length, 1);
  assert.deepEqual(sends, [sends[0], sends[0]]);
  assert.equal(f.store.get('users/a/pushDevices/device'), null);
  assert.equal(f.store.query('notificationEvents').length, 0);
});

test('retention purges feed and never reads or deletes legacy application collections', () => {
  const f = fixture();
  const older = 'users/a/accountFeed/expired';
  const recent = 'users/b/accountFeed/recent';
  f.put(older, { createdAt: '2026-12-05T00:00:00Z' });
  f.put(recent, { createdAt: '2026-12-10T00:00:00Z' });
  f.put('attendance/legacy', { createdAt: '2026-12-05T00:00:00Z' });
  assert.equal(api.noticeCleanup(f.store, at('12:00')), true);
  assert.equal(f.store.get(older), null);
  assert.ok(f.store.get(recent));
  assert.ok(f.store.get('attendance/legacy'));
});

test('service worker checks the account binding and suppresses duplicate delivery', async () => {
  const code = fs.readFileSync(path.join(root, 'firebase-messaging-sw.js'), 'utf8');
  let binding = 'old';
  let background;
  let click;
  let opened;
  const visible = [];
  const worker = {
    registration: {
      scope: 'https://example.test/wongmit/',
      getNotifications: async ({ tag }) => visible.filter(item => item.tag === tag),
      showNotification: async (title, options) => visible.push({ ...options, title, close() { visible.splice(visible.indexOf(this), 1); } })
    },
    addEventListener: (_, handler) => { click = handler; }
  };
  vm.runInNewContext(code, { self: worker, URL, importScripts() {}, caches: {
    open: async () => ({ match: async () => binding && { json: async () => ({ id: binding }) } })
  }, clients: { matchAll: async () => [], openWindow: async url => { opened = url; } }, firebase: {
    initializeApp() {}, messaging: () => ({ onBackgroundMessage: fn => { background = fn; } })
  } });
  await background({ data: { binding: 'old', tag: 'attendance1' } });
  await background({ data: { binding: 'old', tag: 'attendance1' } });
  assert.equal(visible.length, 1);
  assert.match(visible[0].icon, /\/wongmit\/assets\//);
  const old = visible[0];
  binding = 'new';
  await background({ data: { binding: 'old', tag: 'attendance2' } });
  let complete;
  click({ notification: old, waitUntil: promise => { complete = promise; } });
  await complete;
  assert.equal(opened, undefined);
  assert.equal(visible.length, 0);
  await background({ data: { binding: 'new', tag: 'review' } });
  click({ notification: visible[0], waitUntil: promise => { complete = promise; } });
  await complete;
  assert.equal(opened, 'https://example.test/wongmit/#pemberitahuan');
});

test('badge and unread panel share one listener, disposed on account change', () => {
  function element() {
    const children = new Map();
    const listeners = new Map();
    return {
      hidden: true, listeners, innerHTML: '', textContent: '',
      setAttribute() {}, focus() {}, replaceChildren() { this.innerHTML = ''; },
      addEventListener(type, callback) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(callback); },
      querySelectorAll: () => [],
      querySelector(key) {
        if (!children.has(key)) children.set(key, element());
        return children.get(key);
      }
    };
  }
  const document = element();
  const subscriptions = [];
  const code = fs.readFileSync(path.join(root, 'js/notifications.js'), 'utf8')
    .replace(/^import[\s\S]*?;\r?\n/gm, '').replace(/export function /g, 'function ');
  const ui = vm.runInNewContext(code + '\n({mountNotificationPanel, watchNotificationBadge, dismissNotificationPanel})', {
    document, setInterval() {}, jakartaDate: () => jan4, JAKARTA: 'Asia/Jakarta', db: {},
    Timestamp: { fromMillis: value => value },
    collection: (_, ...path) => path,
    where: (...parts) => ({ where: parts }), orderBy: () => ({}), limit: n => ({ limit: n }),
    query: (path, ...constraints) => ({ path, constraints }),
    onSnapshot: (query, next) => {
      const sub = { query, next, active: true };
      subscriptions.push(sub);
      return () => { sub.active = false; };
    }
  });
  function active() { return subscriptions.filter(sub => sub.active); }
  ui.mountNotificationPanel({ closeProfile() {}, mobile: { matches: true }, navigate() {} });
  ui.watchNotificationBadge('a');
  const [badge] = active();
  const docs = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, data: () => ({
    kind: 'review', revision: false, decision: 'approved', unread: true
  }) }));
  badge.next({ docs, size: docs.length });
  ui.watchNotificationBadge('a');
  assert.equal(active().length, 1);
  const panel = document.querySelector('#notificationPanel');
  document.querySelector('#notificationDesktop').listeners.get('click')[0]();
  assert.equal(active().length, 2);
  const filter = (value) => panel.listeners.get('click')[0]({
    target: { closest: selector => selector === '[data-notice-filter]' ? { dataset: { noticeFilter: value } } : null }
  });
  filter('unread');
  assert.equal(active().length, 1);
  assert.equal(panel.querySelector('[data-notice-list]').innerHTML.match(/<article/g).length, 10);
  filter('activity');
  assert.equal(active().length, 2);
  ui.dismissNotificationPanel();
  assert.equal(active().length, 1);
  ui.watchNotificationBadge('b');
  assert.equal(active().length, 1);
  assert.equal(active()[0].query.path[1], 'b');
  assert.equal(panel.querySelector('[data-notice-list]').innerHTML, '');
});

test('device logout clears the worker binding before owner-scoped deletion and unsubscribes after an account switch', async () => {
  const trace = [];
  const auth = { currentUser: { uid: 'a' } };
  let stored = { uid: 'a', id: 'one' };
  let unavailable = false;
  const code = fs.readFileSync(path.join(root, 'js/device-push.js'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export function /g, 'function ')
    .replace('import.meta.url', '"https://example.test/wongmit/js/device-push.js"');
  const device = vm.runInNewContext(code + '\n({disableDevicePush, clearOtherDeviceBinding})', {
    URL, auth, db: {}, window: { isSecureContext: true, Notification: {}, caches: {} },
    setTimeout: callback => callback(),
    caches: { open: async () => ({
      match: async () => stored && { json: async () => stored },
      delete: async () => { stored = null; trace.push('clear'); }
    }) },
    doc: (_, ...parts) => parts.join('/'),
    deleteDoc: async path => { assert.equal(stored, null); trace.push(path); },
    navigator: { serviceWorker: { getRegistration: async () => {
      if (unavailable) throw Error('worker unavailable');
      return {
        getNotifications: async () => [{ close: () => trace.push('close') }],
        pushManager: { getSubscription: async () => ({ unsubscribe: async () => trace.push('unsubscribe') }) }
      };
    } } }
  });
  unavailable = true;
  await device.disableDevicePush('a');
  assert.deepEqual(trace.splice(0), ['clear', 'users/a/pushDevices/one']);
  unavailable = false;
  stored = { uid: 'a', id: 'two' };
  auth.currentUser = { uid: 'b' };
  await device.clearOtherDeviceBinding('b');
  assert.equal(trace[0], 'clear');
  assert.deepEqual(trace.slice(1).sort(), ['close', 'unsubscribe']);
  assert.equal(stored, null);
});
