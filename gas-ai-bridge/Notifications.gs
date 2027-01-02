/* Sprint 3.4. Clock trigger only; the AI web app has no notification endpoint. */
const NOTICE_DAY_MS = 86400000;
const NOTICE_DAYS = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NOTICE_SLOTS = [495, 600, 720];
const NOTICE_ATTENDANCE_STATUSES = ['Hadir', 'Sakit', 'Izin', 'Alpa'];

function noticeClock(now) {
  const local = new Date(+now + 7 * 3600000);
  const date = local.toISOString().slice(0, 10);
  const tomorrow = new Date(+local + NOTICE_DAY_MS).toISOString().slice(0, 10);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const tier = NOTICE_SLOTS.filter(slot => minute >= slot).length;
  return { date, tomorrow, minute, tier,
    slot: minute >= 1080 ? 'evening' : tier ? 'attendance-' + tier : '' };
}

function noticeDay(date) {
  return NOTICE_DAYS[new Date(date + 'T12:00:00+07:00').getUTCDay()];
}

function noticeCalendarPolicy(store, clock) {
  const academic = store.get('settings/academic')?.data;
  const revision = store.get('calendarState/revision')?.version || '';
  const weekly = String(academic?.holidays || '').split(',').map(day => day.trim());
  const days = NOTICE_DAYS.filter(day => weekly.includes(day));
  const earliest = new Date(Date.parse(clock.date) - 30 * NOTICE_DAY_MS).toISOString().slice(0, 10);
  let ranges = [];
  if (revision) {
    const cacheKey = 'notice-calendar:' + clock.date + ':' + revision;
    let cached;
    try { cached = CacheService.getScriptCache().get(cacheKey); } catch (_) { /* Read Firestore. */ }
    if (cached) ranges = JSON.parse(cached);
    else {
      ranges = store.query('academicCalendar', {
        where: noticeFilter('endDate', 'GREATER_THAN_OR_EQUAL', earliest),
        fields: ['startDate', 'endDate', 'active', 'suppressReminders']
      }).filter(row => row.data.active === true && row.data.suppressReminders === true)
        .map(row => [row.data.startDate, row.data.endDate]);
      try { CacheService.getScriptCache().put(cacheKey, JSON.stringify(ranges), 21600); } catch (_) { /* Cache is optional. */ }
    }
  }
  return {
    academic, earliest, version: JSON.stringify([revision, days]),
    blocks: date => days.includes(noticeDay(date)) || ranges.some(pair => pair[0] <= date && date <= pair[1])
  };
}

function noticeCancelCalendar(store, clock, calendar) {
  const dates = [];
  for (let day = Date.parse(calendar.earliest); day <= Date.parse(clock.tomorrow); day += NOTICE_DAY_MS) {
    const date = new Date(day).toISOString().slice(0, 10);
    if (calendar.blocks(date)) dates.push(date);
  }
  for (let offset = 0; offset < dates.length; offset += 30) {
    const rows = store.query('accountFeed', { group: true,
      where: noticeFilter('date', 'IN', dates.slice(offset, offset + 30)),
      fields: ['category', 'kind', 'date'] });
    const reminders = rows.filter(({ id, data }) => data.category === 'notification' &&
      (data.kind === 'teaching' || data.kind === 'attendance') && id === data.kind + '_' + data.date);
    for (let start = 0; start < reminders.length; start += 350) store.remove(reminders.slice(start, start + 350));
  }
}

function noticeActive(item) {
  return Boolean(item && (!item.status || item.status === 'Aktif'));
}

function noticeSchedule(master, date) {
  const day = noticeDay(date);
  const byTeacher = new Map();
  for (const row of master.assignments) {
    const data = row.data;
    if (!noticeActive(data) || !Array.isArray(data.days) || !data.days.includes(day)) continue;
    if (!noticeActive(master.teachers.get(data.teacherId)?.data) ||
        !noticeActive(master.classes.get(data.classId)?.data) ||
        !noticeActive(master.subjects.get(data.subjectId)?.data)) continue;
    if (!byTeacher.has(data.teacherId)) byTeacher.set(data.teacherId, new Map());
    byTeacher.get(data.teacherId).set(JSON.stringify([data.classId, data.subjectId]), {
      classId: data.classId, subjectId: data.subjectId,
      className: master.classes.get(data.classId).data.name || data.classId,
      subjectName: master.subjects.get(data.subjectId).data.name || data.subjectId
    });
  }
  return master.users.flatMap(user => {
    const items = [...(byTeacher.get(user.data.teacherId)?.values() || [])];
    return user.data.isActive === true && items.length ? [{ uid: user.id, items }] : [];
  });
}

function noticeSessionSubjects(session, assignments) {
  const { classId, subjectId, date, subjectIds, teacherId, isSubstitute } = session;
  const matching = assignments.filter(({ data }) => noticeActive(data) && data.classId === classId &&
    Array.isArray(data.days) && data.days.includes(noticeDay(date)));
  const all = [...new Set(matching.map(row => row.data.subjectId))].sort();
  const own = [...new Set(matching.filter(row => row.data.teacherId === teacherId).map(row => row.data.subjectId))].sort();
  if (all.includes(subjectId)) return [subjectId];
  if (!String(subjectId || '').startsWith('multi-')) return [];
  const declared = Array.isArray(subjectIds) ? [...new Set(subjectIds)].sort() : [];
  // Prefer explicitly saved IDs. Legacy multi IDs use the sorted teacher or class set.
  return [declared, ...(isSubstitute ? [all, own] : [own, all])]
    .find(ids => ids.length > 1 && ids.every(id => all.includes(id)) && 'multi-' + ids.join('-') === subjectId) || [];
}

function noticeComplete(records, students) {
  const valid = new Set(records.filter(row => NOTICE_ATTENDANCE_STATUSES.includes(row.data.status)).map(row => row.id));
  return students.length > 0 && students.every(row => valid.has(row.id));
}

function noticePairs(items) {
  return [...new Set(items.map(item => item.classId))].map(classId => ({ classId,
    className: items.find(item => item.classId === classId).className,
    subjects: items.filter(item => item.classId === classId)
      .map(({ subjectId, subjectName }) => ({ id: subjectId, name: subjectName }))
  }));
}

function noticeHomeworkActive(data, now) {
  if (data.done === true || !String(data.text || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(data.dueDate || '')) return false;
  const end = new Date(data.dueDate + 'T12:30:00+07:00');
  if (!Number.isFinite(+end) || noticeClock(end).date !== data.dueDate) return false;
  return +now >= +new Date(data.dueDate + 'T18:00:00+07:00') - NOTICE_DAY_MS &&
    +now <= +end;
}

function noticeHttp(url, token, body, method) {
  const response = UrlFetchApp.fetch(url, {
    method: method || (body ? 'post' : 'get'),
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    ...(body ? { contentType: 'application/json', payload: JSON.stringify(body) } : {}),
    followRedirects: false, muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  const raw = response.getContentText();
  return { status, body: raw ? JSON.parse(raw) : null };
}

function noticeConfig(props) {
  const project = props.getProperty('FIREBASE_PROJECT_ID');
  const raw = props.getProperty('NOTIFICATIONS_SERVICE_ACCOUNT');
  if (!raw || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || '')) return null;
  let credentials;
  try { credentials = JSON.parse(raw); }
  catch (_) { throw new Error('Konfigurasi penjadwal tidak valid.'); }
  if (!credentials.client_email || !credentials.private_key) throw new Error('Konfigurasi penjadwal tidak lengkap.');
  return { project, credentials };
}

function noticeAccessToken(config) {
  const cache = CacheService.getScriptCache();
  const key = 'notices.oauth.' + config.project;
  const cached = cache.get(key);
  if (cached) return cached;
  const base64 = value => Utilities.base64EncodeWebSafe(value).replace(/=+$/, '');
  const now = Math.floor(Date.now() / 1000);
  const audience = 'https://oauth2.googleapis.com/token';
  const assertion = base64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + base64(JSON.stringify({
    iss: config.credentials.client_email, aud: audience, iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging'
  }));
  const signed = assertion + '.' + base64(Utilities.computeRsaSha256Signature(assertion, config.credentials.private_key));
  const response = UrlFetchApp.fetch(audience, {
    method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signed },
    followRedirects: false, muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw new Error('Otorisasi backend pemberitahuan gagal.');
  const data = JSON.parse(response.getContentText());
  cache.put(key, data.access_token, Math.max(1, Math.min(Number(data.expires_in) - 120, 3480)));
  return data.access_token;
}

function noticeValue(value) {
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(noticeValue) } };
  return { mapValue: { fields: noticeFields(value) } };
}

function noticeFields(object) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, noticeValue(value)]));
}

function noticeUnpack(value) {
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {})
    .map(([key, field]) => [key, noticeUnpack(field)]));
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(noticeUnpack);
  if ('integerValue' in value) return Number(value.integerValue);
  return Object.values(value)[0];
}

function noticeDocument(document) {
  const path = document.name.slice(document.name.indexOf('/documents/') + '/documents/'.length);
  return { path, id: path.split('/').pop(), version: document.updateTime,
    data: noticeUnpack({ mapValue: { fields: document.fields } }) };
}

function noticeFilter(fieldPath, op, value) {
  return { fieldFilter: { field: { fieldPath }, op, value: noticeValue(value) } };
}

function noticeStore(config) {
  const root = 'projects/' + config.project + '/databases/(default)/documents';
  const base = 'https://firestore.googleapis.com/v1/' + root;
  const token = noticeAccessToken(config);
  let aggregateAvailable = true;
  const address = path => path ? '/' + path.split('/').map(encodeURIComponent).join('/') : '';
  function request(suffix, body, accepted, method) {
    const result = noticeHttp(base + suffix, token, body, method);
    if (!accepted.includes(result.status)) {
      const error = new Error('Firestore pemberitahuan gagal (' + result.status + ').');
      error.status = result.body?.error?.status;
      throw error;
    }
    return result;
  }
  return {
    get(path) {
      const result = request(address(path), null, [200, 404]);
      return result.status === 404 ? null : noticeDocument(result.body);
    },
    query(collectionId, { parent = '', group = false, where, fields, limit, orderBy } = {}) {
      const structuredQuery = { from: [{ collectionId, allDescendants: group }] };
      if (fields) structuredQuery.select = { fields: fields.map(fieldPath => ({ fieldPath })) };
      if (where) structuredQuery.where = where;
      if (limit) structuredQuery.limit = limit;
      if (orderBy) structuredQuery.orderBy = [orderBy];
      const result = request(address(parent) + ':runQuery', { structuredQuery }, [200]).body;
      return result.filter(row => row.document).map(row => noticeDocument(row.document));
    },
    hasAttendanceRecords(parent, students) {
      if (!aggregateAvailable) return null;
      // Two IN filters expand to one disjunction per student and status. Firestore allows 30.
      const size = Math.floor(30 / NOTICE_ATTENDANCE_STATUSES.length);
      let readTime;
      for (let offset = 0; offset < students.length; offset += size) {
        const values = students.slice(offset, offset + size)
          .map(student => ({ referenceValue: root + '/' + parent + '/records/' + student.id }));
        const payload = {
          structuredAggregationQuery: {
            structuredQuery: {
              from: [{ collectionId: 'records' }],
              where: { compositeFilter: { op: 'AND', filters: [
                { fieldFilter: { field: { fieldPath: '__name__' }, op: 'IN', value: { arrayValue: { values } } } },
                noticeFilter('status', 'IN', NOTICE_ATTENDANCE_STATUSES)
              ] } }
            },
            aggregations: [{ count: {}, alias: 'covered' }]
          },
          ...(readTime ? { readTime } : {})
        };
        let body;
        try {
          body = request(address(parent) + ':runAggregationQuery', payload, [200]).body;
        } catch (error) {
          if (error.status !== 'FAILED_PRECONDITION') throw error;
          aggregateAvailable = false;
          console.warn('Agregasi absensi belum tersedia. Memakai pembacaan catatan.');
          return null;
        }
        const result = body.find(row => row.result);
        const count = Number(result?.result.aggregateFields?.covered?.integerValue);
        if (!Number.isInteger(count) || count < 0 || count > values.length || !result.readTime) {
          throw new Error('Hasil pemeriksaan absensi tidak valid.');
        }
        if (count !== values.length) return false;
        if (!readTime) {
          readTime = result.readTime;
        }
      }
      return students.length > 0;
    },
    write(path, fields, previous, stamp = false) {
      const write = { update: { name: root + '/' + path, fields: noticeFields(fields) },
        currentDocument: previous ? { updateTime: previous.version } : { exists: false } };
      if (previous) write.updateMask = { fieldPaths: Object.keys(fields) };
      if (stamp) write.updateTransforms = [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }];
      request(':commit', { writes: [write] }, [200]);
    },
    remove(rows) {
      if (!rows.length) return;
      request(':commit', { writes: rows.map(row => ({
        delete: root + '/' + row.path, ...(row.version ? { currentDocument: { updateTime: row.version } } : {})
      })) }, [200]);
    },
    send(device, tag) {
      return noticeHttp('https://fcm.googleapis.com/v1/projects/' + config.project + '/messages:send', token, {
        message: { token: device.data.token,
          data: { binding: device.id, tag },
          webpush: { headers: { TTL: '600', Urgency: 'normal' } }
        }
      });
    }
  };
}

function noticeId(value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value)).replace(/=+$/, '');
}

function noticeFeedPath(uid, key) {
  return 'users/' + uid + '/accountFeed/' + key;
}

function noticeConflict(error) {
  return ['ALREADY_EXISTS', 'FAILED_PRECONDITION', 'ABORTED', 'NOT_FOUND'].includes(error.status);
}

function noticeSendDevice(store, device, tag) {
  const result = store.send(device, tag);
  if (result.body?.error?.details?.some(detail => detail.errorCode === 'UNREGISTERED' ||
      detail.errorCode === 'INVALID_ARGUMENT' || detail.errorCode === 'SENDER_ID_MISMATCH')) {
    store.remove([device]);
  }
  return result.status;
}

function noticePush(store, uid, key, tier) {
  try {
    const devices = store.query('pushDevices', { parent: 'users/' + uid });
    const latest = new Map();
    for (const device of devices) {
      const existing = latest.get(device.data.token);
      if (!existing || String(device.data.updatedAt || '') > String(existing.data.updatedAt || '')) {
        latest.set(device.data.token, device);
      }
    }
    for (const device of latest.values()) {
      try {
        if (noticeSendDevice(store, device, key + (tier || '')) === 429) {
          // Retry explicit quota rejections once, on a later trigger.
          const retryId = 'push_' + noticeId(JSON.stringify([uid, key, tier, device.id]));
          store.write('notificationEvents/' + retryId, {
            type: 'push-retry', uid, sourceId: key, tier, deviceId: device.id
          }, null, true);
        }
      } catch (_) {
        console.warn('Satu pengiriman FCM tidak dapat diselesaikan.');
      }
    }
  } catch (_) {
    console.warn('Perangkat pemberitahuan tidak dapat dimuat.');
  }
}

function noticePublish(store, uid, key, fields, { previous = null, push = true } = {}) {
  store.write(noticeFeedPath(uid, key), { category: 'notification', unread: true, ...fields }, previous, true);
  if (push) noticePush(store, uid, key, fields.tier || 0);
}

function noticeMaster(store, days) {
  const assignments = store.query('teachingAssignments', { fields: ['teacherId', 'classId', 'subjectId', 'days', 'status'],
    where: noticeFilter('days', 'ARRAY_CONTAINS_ANY', days) });
  const index = (collection, fields) => new Map(store.query(collection, { fields }).map(row => [row.id, row]));
  if (!assignments.some(row => noticeActive(row.data))) {
    return { assignments: [], users: [] };
  }
  return {
    assignments,
    users: store.query('users', { where: noticeFilter('isActive', 'EQUAL', true), fields: ['teacherId', 'isActive'] }),
    classes: index('classes', ['name', 'status']),
    subjects: index('subjects', ['name', 'status']),
    teachers: index('teachers', ['status'])
  };
}

function noticeAttendanceReader(store, assignments, calendar) {
  const rosters = new Map();
  let academicYear = calendar ? calendar.academic?.academicYear || '' : undefined;
  return (row, needsSubject) => {
    const { classId, date, subjectId } = row.data;
    if (row.id !== date + '__' + classId + '__' + subjectId) return [];
    const covered = noticeSessionSubjects(row.data, assignments);
    if (!covered.some(needsSubject)) return [];
    if (!row.data.academicYear && academicYear === undefined) academicYear = store.get('settings/academic')?.data.academicYear || '';
    const year = row.data.academicYear || academicYear;
    const key = JSON.stringify([classId, year]);
    if (!rosters.has(key)) {
      const students = store.query('students', { where: noticeFilter('classId', 'EQUAL', classId),
        fields: ['status', 'academicYear'] }).filter(student => noticeActive(student.data) &&
        (!year || !student.data.academicYear || student.data.academicYear === year));
      rosters.set(key, students);
    }
    const students = rosters.get(key);
    if (!students.length) return [];
    const complete = store.hasAttendanceRecords(row.path, students);
    if (complete !== null) return complete ? covered : [];
    const records = store.query('records', { parent: row.path, fields: ['status'] });
    return noticeComplete(records, students) ? covered : [];
  };
}

function noticeScheduled(store, clock, now, calendar) {
  const evening = clock.slot === 'evening';
  const date = evening ? (clock.teachingDate || clock.tomorrow) : clock.date;
  if (calendar && calendar.blocks(date)) return;
  const master = noticeMaster(store, [noticeDay(date)]);
  const recipients = noticeSchedule(master, date);
  if (evening) {
    for (const entry of recipients) {
      const key = 'teaching_' + date;
      try {
        noticePublish(store, entry.uid, key, { kind: 'teaching', date, classes: noticePairs(entry.items) },
          { push: clock.minute >= 1080 && clock.minute < 1320 });
      } catch (error) {
        if (!noticeConflict(error)) throw error;
      }
    }
    return;
  }
  if (!recipients.length) return;
  const items = recipients.flatMap(entry => entry.items);
  const classes = new Set(items.map(item => item.classId));
  const needed = new Set(items.map(item => JSON.stringify([item.classId, item.subjectId])));
  const resolve = noticeAttendanceReader(store, master.assignments, calendar);
  for (const row of store.query('attendance', { where: noticeFilter('date', 'EQUAL', date),
    fields: ['classId', 'date', 'subjectId', 'subjectIds', 'teacherId', 'isSubstitute', 'academicYear'] })) {
    if (!classes.has(row.data.classId)) continue;
    for (const subject of resolve(row, id => needed.has(JSON.stringify([row.data.classId, id])))) {
      needed.delete(JSON.stringify([row.data.classId, subject]));
    }
  }
  // Resolve every relevant read before sending anything. Errors retry the slot.
  for (const entry of recipients) {
    const key = 'attendance_' + date;
    const previous = store.get(noticeFeedPath(entry.uid, key));
    const pending = entry.items.filter(item => needed.has(JSON.stringify([item.classId, item.subjectId])));
    if (!pending.length) {
      if (previous) store.remove([previous]);
      continue;
    }
    if (previous && previous.data.tier >= clock.tier) continue;
    noticePublish(store, entry.uid, key, {
      kind: 'attendance', date, tier: clock.tier, classes: noticePairs(pending),
      attendanceKeys: [...new Set(pending.map(item => date + '__' + item.classId))]
    }, { previous, push: +now - +new Date(date + 'T00:00:00+07:00') < (NOTICE_SLOTS[clock.tier - 1] + 60) * 60000 });
  }
}

function noticeHomework(store, row, now, activeUsers) {
  const data = row.data;
  const uid = data.createdByUid;
  if (!uid || uid.includes('/')) return;
  const key = 'homework_' + noticeId(row.id);
  if (data.done === true) {
    const existing = store.get(noticeFeedPath(uid, key));
    if (existing && !existing.data.resolved) {
      store.write(existing.path, { resolved: true, unread: false }, existing);
    }
    return;
  }
  if (!noticeHomeworkActive(data, now) || !(activeUsers ? activeUsers.has(uid) : store.get('users/' + uid)?.data.isActive === true)) return;
  const fields = { kind: 'homework', date: data.dueDate, resolved: false, classId: data.classId || '',
    subjectId: data.subjectId || '', chapterId: data.chapterId || '' };
  try {
    noticePublish(store, uid, key, fields);
  } catch (error) {
    if (!noticeConflict(error)) throw error;
    const existing = store.get(noticeFeedPath(uid, key));
    if (existing && Object.keys(fields).some(field => existing.data[field] !== fields[field])) {
      store.write(existing.path, fields, existing);
    }
  }
}

function noticeAttendanceEvent(store, row, calendar) {
  const session = store.get('attendance/' + row.data.sourceId);
  if (!session || session.data.submittedByUid !== row.data.uid) return;
  const { classId, date } = session.data;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
  if (calendar && calendar.blocks(date)) return;
  const classKey = date + '__' + classId;
  const entries = store.query('accountFeed', { group: true,
    where: noticeFilter('attendanceKeys', 'ARRAY_CONTAINS', classKey) });
  if (!entries.length) return;
  const assignments = store.query('teachingAssignments', { where: noticeFilter('classId', 'EQUAL', classId),
    fields: ['classId', 'subjectId', 'days', 'teacherId', 'status'] });
  const remainingSubjects = new Set(entries.flatMap(entry => entry.data.classes
    .filter(group => group.classId === classId).flatMap(group => group.subjects.map(subject => subject.id))));
  const completed = new Set(noticeAttendanceReader(store, assignments, calendar)(session, id => remainingSubjects.has(id)));
  if (!completed.size) return;
  for (const entry of entries) {
    if (!entry.data.classes.some(group => group.classId === classId &&
        group.subjects.some(subject => completed.has(subject.id)))) continue;
    const remaining = entry.data.classes.map(group => group.classId !== classId ? group :
      { ...group, subjects: group.subjects.filter(subject => !completed.has(subject.id)) }).filter(group => group.subjects.length);
    if (!remaining.length) store.remove([entry]);
    else store.write(entry.path, { classes: remaining,
      attendanceKeys: remaining.map(group => date + '__' + group.classId) }, entry);
  }
}

function noticeRetryPush(store, row, now, calendar) {
  const data = row.data;
  const age = +now - Date.parse(data.createdAt);
  if (age < 60000) return false;
  const reminder = /^(teaching|attendance)_(\d{4}-\d{2}-\d{2})$/.exec(data.sourceId);
  if (reminder && calendar === null && age < 45 * 60000) return false;
  if (reminder && calendar) {
    const clock = noticeClock(now);
    const date = reminder[2];
    const expired = reminder[1] === 'attendance'
      ? date !== clock.date || clock.minute >= NOTICE_SLOTS[data.tier - 1] + 60
      : date < clock.date;
    if (expired || calendar.blocks(date)) {
      store.remove([row]);
      return true;
    }
  }
  const current = age < 45 * 60000 ? store.get(noticeFeedPath(data.uid, data.sourceId)) : null;
  const device = current?.data.unread && (current.data.tier || 0) === data.tier &&
    store.get('users/' + data.uid)?.data.isActive === true
    ? store.get('users/' + data.uid + '/pushDevices/' + data.deviceId) : null;
  // Claim once before sending to prevent a duplicate if the execution is interrupted.
  store.remove([row]);
  if (device) {
    try { noticeSendDevice(store, device, data.sourceId + (data.tier || '')); }
    catch (_) { console.warn('Percobaan ulang FCM gagal.'); }
  }
  return true;
}

function noticeProcessEvents(store, now, calendar) {
  const events = store.query('notificationEvents', { limit: 75, orderBy: { field: { fieldPath: 'createdAt' }, direction: 'ASCENDING' } });
  const processed = [];
  const retries = [];
  for (const row of events) {
    try {
      const data = row.data;
      if (data.type === 'push-retry') {
        retries.push(row);
        continue;
      }
      if (+now - Date.parse(data.createdAt) < 29 * NOTICE_DAY_MS) {
        if (data.type === 'review' && store.get('users/' + data.recipient)?.data.isActive === true) {
          const key = 'review_' + noticeId(JSON.stringify([data.sourceId, data.createdAt]));
          try {
            noticePublish(store, data.recipient, key, { kind: 'review', decision: data.decision, revision: data.revision,
              className: String(data.className || '').slice(0, 120), subjectName: String(data.subjectName || '').slice(0, 160) },
              { push: +now - Date.parse(data.createdAt) < NOTICE_DAY_MS });
          } catch (error) {
            if (!noticeConflict(error)) throw error;
          }
        } else if (data.type === 'attendance') {
          if (calendar === null) continue;
          noticeAttendanceEvent(store, row, calendar);
        }
        else if (data.type === 'homework') {
          const source = store.get('homeworks/' + data.sourceId);
          if (source?.data.createdByUid === data.uid) noticeHomework(store, source, now);
        }
      }
      processed.push(row);
    } catch (_) {
      // A corrupt item cannot block every newer event indefinitely.
      const attempts = (row.data.processAttempts || 0) + 1;
      try {
        if (attempts >= 5) {
          processed.push(row);
          console.warn('Satu antrean pemberitahuan gagal lima kali.');
        } else store.write(row.path, { processAttempts: attempts }, row);
      } catch (_) {
        console.warn('Status antrean pemberitahuan belum dapat diperbarui.');
      }
    }
  }
  store.remove(processed);
  // Process saved attendance and completed homework first, then recheck remaining pushes.
  for (const row of retries) noticeRetryPush(store, row, now, calendar);
}

function noticeCleanup(store, now) {
  const cutoff = new Date(+now - 29 * NOTICE_DAY_MS);
  const rows = store.query('accountFeed', { group: true, limit: 350, fields: ['createdAt'],
    where: noticeFilter('createdAt', 'LESS_THAN_OR_EQUAL', cutoff) });
  store.remove(rows);
  return rows.length < 350;
}

function runNotificationScheduler() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(100)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const now = new Date();
    const clock = noticeClock(now);
    const attendanceKey = clock.tier ? clock.date + ':' + clock.tier : '';
    const teachingDate = clock.minute >= 1080 ? clock.tomorrow : clock.minute < NOTICE_SLOTS[0] ? clock.date : '';
    const homeworkDate = clock.minute >= 1080 ? clock.tomorrow : clock.minute >= 360 && clock.minute <= 750 ? clock.date : '';
    const attendance = attendanceKey && props.getProperty('NOTICES_LAST_ATTENDANCE') !== attendanceKey;
    const teaching = teachingDate && props.getProperty('NOTICES_LAST_TEACHING') !== teachingDate;
    const homework = homeworkDate && props.getProperty('NOTICES_LAST_HOMEWORK') !== homeworkDate;
    const events = clock.minute >= 360 && clock.minute < 1320;
    // Finish yesterday's cleanup after midnight. Outside the service window there is no polling.
    const cleanup = props.getProperty('NOTICES_LAST_CLEANUP') !== clock.date;
    if (!attendance && !teaching && !homework && !events && !cleanup) return;
    const config = noticeConfig(props);
    if (!config) return;
    const store = noticeStore(config);
    let calendar = null;
    try { calendar = noticeCalendarPolicy(store, clock); }
    catch (_) { console.warn('Kalender belum dapat dibaca. Pengingat mengajar dan absensi ditunda.'); }
    if (calendar && props.getProperty('NOTICES_CALENDAR_VERSION') !== calendar.version) {
      try {
        noticeCancelCalendar(store, clock, calendar);
        props.setProperty('NOTICES_CALENDAR_VERSION', calendar.version);
      } catch (_) {
        console.warn('Pembatalan pengingat kalender akan dicoba kembali.');
      }
    }
    function attempt(name, key, work, limit = 5) {
      const retryKey = 'NOTICES_RETRY_' + name;
      const retry = JSON.parse(props.getProperty(retryKey) || '{}');
      const attempts = retry.key === key ? retry.attempts : 0;
      if (attempts >= limit) return;
      try {
        if (work() !== false) {
          props.setProperty('NOTICES_LAST_' + name, key);
          props.deleteProperty(retryKey);
        }
      } catch (_) {
        props.setProperty(retryKey, JSON.stringify({ key, attempts: attempts + 1 }));
        console.warn('Pekerjaan pemberitahuan gagal dan akan dicoba kembali: ' + name);
      }
    }
    if (attendance && calendar) attempt('ATTENDANCE', attendanceKey, () => noticeScheduled(store, { ...clock, slot: 'attendance' }, now, calendar));
    if (teaching && calendar) attempt('TEACHING', teachingDate, () => noticeScheduled(store, { ...clock, slot: 'evening', teachingDate }, now, calendar));
    if (homework) attempt('HOMEWORK', homeworkDate, () => {
      const rows = store.query('homeworks', { where: noticeFilter('dueDate', 'EQUAL', homeworkDate),
        fields: ['createdByUid', 'done', 'text', 'dueDate', 'classId', 'subjectId', 'chapterId'] });
      const users = rows.some(row => noticeHomeworkActive(row.data, now))
        ? new Set(store.query('users', { where: noticeFilter('isActive', 'EQUAL', true), fields: ['isActive'] }).map(row => row.id))
        : new Set();
      for (const row of rows) {
        noticeHomework(store, row, now, users);
      }
    });
    if (events) {
      try { noticeProcessEvents(store, now, calendar); } catch (_) { console.warn('Antrean pemberitahuan belum dapat diproses.'); }
    }
    if (cleanup) attempt('CLEANUP', clock.date, () => noticeCleanup(store, now));
  } catch (_) {
    console.warn('Penjadwal pemberitahuan belum dapat berjalan.');
  } finally {
    lock.releaseLock();
  }
}

function installNotificationTrigger() {
  if (!noticeConfig(PropertiesService.getScriptProperties())) throw new Error('Isi konfigurasi penjadwal terlebih dahulu.');
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'runNotificationScheduler')) {
    ScriptApp.newTrigger('runNotificationScheduler').timeBased().everyMinutes(15).create();
  }
}
