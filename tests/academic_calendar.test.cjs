const test = require('node:test');
const assert = require('node:assert/strict');

test('template SKB 2027 covers the 18 national and eight distinct joint leave days', async () => {
  const { HOLIDAY_TEMPLATES, validateCalendarEntry } = await import('../js/academic-calendar.js');
  const template = HOLIDAY_TEMPLATES[2027];
  assert.match(template.decision, /1205 Tahun 2026.*3 Tahun 2026.*2 Tahun 2026/);
  const dates = type => template.entries.filter(entry => entry.type === type).flatMap(entry => {
    validateCalendarEntry(entry);
    assert.equal(entry.active, false);
    assert.equal(entry.suppressReminders, true);
    const days = [];
    for (let next = Date.parse(entry.startDate); next <= Date.parse(entry.endDate); next += 86_400_000) {
      days.push(new Date(next).toISOString().slice(5, 10));
    }
    return days;
  });
  assert.deepEqual(dates('Libur Nasional'), [
    '01-01', '01-05', '02-06', '03-08', '03-10', '03-11', '03-26', '03-28', '05-01',
    '05-06', '05-17', '05-20', '06-01', '06-06', '08-15', '08-17', '12-25', '12-26'
  ]);
  const leave = ['02-05', '03-09', '03-12', '03-15', '03-25', '05-18', '05-19', '12-24'];
  assert.deepEqual(dates('Cuti Bersama'), leave);
  assert.equal(template.entries.filter(entry => entry.type === 'Cuti Bersama').length, leave.length);
  assert.equal(HOLIDAY_TEMPLATES[2028], undefined);
});

test('CSV validates dates and flags, retains quoted text, and skips previously imported or equivalent manual rows', async () => {
  const { parseCalendarCsv, CALENDAR_CSV_TEMPLATE, HOLIDAY_TEMPLATES, calendarFingerprint, newCalendarEntries } =
    await import('../js/academic-calendar.js');
  const row = '"WHQ, MITA",Kegiatan Yayasan,2027-12-31,2028-01-02,"Kegiatan ""Yayasan""\r\nIslamadina",true,true';
  const parsed = parseCalendarCsv('\uFEFF' + CALENDAR_CSV_TEMPLATE + row + '\r\n' + row);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.entries[0].description, 'Kegiatan "Yayasan"\r\nIslamadina');
  assert.equal(newCalendarEntries([], parsed.entries).length, 1);
  const entry = parsed.entries[0];
  assert.deepEqual(newCalendarEntries([{ ...entry, name: 'WHQ, Ditinjau' }], parsed.entries), []);
  assert.deepEqual(newCalendarEntries([{ ...entry, name: 'whq,  mita', importKey: '', source: 'manual', active: false }], parsed.entries), []);
  const official = HOLIDAY_TEMPLATES[2027].entries.map(item => ({ ...item, importKey: calendarFingerprint(item) }));
  assert.equal(newCalendarEntries([{ ...official[0], name: 'Perayaan Tahun Baru', active: false }], official).length, official.length - 1);
  assert.equal(parseCalendarCsv(CALENDAR_CSV_TEMPLATE + [
    'A,Lainnya,2027-02-29,,,false,true',
    'B,Lainnya,2027-01-03,2027-01-01,,true,true',
    'C,jenis palsu,2027-01-01,,,false,true',
    'D,Lainnya,2027-01-01,,,ya,true'
  ].join('\n')).errors.length, 4);
  assert.throws(() => parseCalendarCsv(CALENDAR_CSV_TEMPLATE + '"Belum ditutup'));
});

test('Dashboard uses WIB date, inclusive ranges and nearest active entry', async () => {
  const { dashboardCalendar, canManageCalendar } = await import('../js/academic-calendar.js');
  const { jakartaDate } = await import('../js/jakarta-time.js');
  const today = jakartaDate(new Date('2027-01-01T17:00:00Z'));
  const state = dashboardCalendar([
    { name: 'Semester', startDate: '2026-12-26', endDate: '2027-01-02', active: true },
    { name: 'WHQ', startDate: '2027-01-02', endDate: '2027-01-02', active: true },
    { name: 'Nonaktif', startDate: '2027-01-03', endDate: '2027-01-03', active: false },
    { name: 'Kegiatan', startDate: '2027-01-04', endDate: '2027-01-04', active: true }
  ], today);
  assert.equal(state.ongoing.name, 'Semester');
  assert.equal(state.ongoingCount, 2);
  assert.equal(state.next.name, 'Kegiatan');
  assert.equal(canManageCalendar({ role: 'admin' }), true);
  assert.equal(canManageCalendar({ role: 'guru', roles: ['Kepala Sekolah'] }), true);
  assert.equal(canManageCalendar({ role: 'guru', roles: ['Kepala Sekolah'], accountRoles: [] }), false);
  assert.equal(canManageCalendar({ role: 'guru' }), false);
});
