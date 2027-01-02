const test = require('node:test');
const assert = require('node:assert/strict');

test('guide access uses active account roles and ignores teacher-only roles', async () => {
  const { canAccessSetupGuide, renderSetupGuide } = await import('../js/pages/setup-guide.js');
  const admin = { role: 'admin', isActive: true };
  const head = { role: 'guru', accountRoles: ['Kepala Sekolah'], isActive: true };
  const guru = { role: 'guru', accountRoles: [], roles: ['Kepala Sekolah'], isActive: true };
  assert.equal(canAccessSetupGuide(admin), true);
  assert.equal(canAccessSetupGuide(head), true);
  assert.equal(canAccessSetupGuide({ role: 'kepala_sekolah', isActive: true }), true);
  assert.equal(canAccessSetupGuide(guru), false);
  assert.equal(canAccessSetupGuide({ ...admin, isActive: false }), false);
  assert.equal(renderSetupGuide(guru), '');
  assert.match(renderSetupGuide(admin), /href="#pengaturan\?tab=system"/);
  assert.doesNotMatch(renderSetupGuide(head), /href="#pengaturan\?tab=system"|Kelola data dan akun guru/);
  assert.match(renderSetupGuide(head), /href="#pengaturan\?tab=academic"/);
});

test('automatic indicators check only stored fields and support legacy school identity', async () => {
  const { academicGuideIndicator, schoolGuideIndicator } = await import('../js/pages/setup-guide.js');
  assert.match(schoolGuideIndicator({ name: 'Madrasah', principalName: 'Kepala' }), /tercatat\.$/);
  assert.match(schoolGuideIndicator({ name: 'Madrasah', headmasterName: '  ' }), /belum tercatat/);
  assert.match(schoolGuideIndicator({ name: 'Madrasah', headmasterName: 123 }), /belum tercatat/);
  assert.match(academicGuideIndicator({ academicYear: '2026 / 2027', semester: 'Genap' }), /format.*sesuai/i);
  assert.match(academicGuideIndicator({ academicYear: '2026-2027', semester: 'Ganjil' }), /format.*sesuai/i);
  assert.match(academicGuideIndicator({ academicYear: '2026/2028', semester: 'Genap' }), /perlu diperiksa/);
  assert.match(academicGuideIndicator({ academicYear: '2026/2027' }), /perlu diperiksa/);
  assert.match(academicGuideIndicator({ academicYear: 2026, semester: 'Genap' }), /perlu diperiksa/);
});
