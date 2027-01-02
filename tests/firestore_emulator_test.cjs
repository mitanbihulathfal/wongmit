
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const fs = require('fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setLogLevel, serverTimestamp } = require('firebase/firestore');

async function runTest() {
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-wongmit',
    firestore: { host: '127.0.0.1', port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') }
  });
  try {
    await testEnv.clearFirestore();
    // activeUser() dan peran diambil dari users, bukan klaim token.
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await db.doc('users/guru_uid').set({ role: 'guru', isActive: true });
      await db.doc('users/other_uid').set({ role: 'guru', isActive: true });
      await db.doc('users/admin_uid').set({ role: 'admin', isActive: true });
      await db.doc('users/kepala_uid').set({ role: 'guru', roles: ['Kepala Sekolah'], isActive: true });
      await db.doc('teachingPlans/old_pending').set({ createdByUid: 'guru_uid', libraryStatus: 'pending' });
      await db.doc('teachingPlans/old_approved').set({
        createdByUid: 'guru_uid', libraryStatus: 'approved', reviewedByUid: 'admin_uid'
      });
    });
    await verifyPlans(testEnv);
    await verifyAccountFeed(testEnv);
    await verifyAcademicCalendar(testEnv);
  } finally {
    await testEnv.cleanup();
  }
}

async function verifyAcademicCalendar(testEnv) {
  const guru = testEnv.authenticatedContext('guru_uid').firestore();
  const head = testEnv.authenticatedContext('kepala_uid').firestore();
  const admin = testEnv.authenticatedContext('admin_uid').firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  const calendar = 'academicCalendar/whq';
  const marker = 'calendarState/revision';
  const whq = {
    name: 'WHQ (Walimatul Hidaq)', type: 'Kegiatan Yayasan', startDate: '2027-01-04', endDate: '2027-01-05',
    description: 'Yayasan Islamadina', active: true, suppressReminders: true, source: 'manual', importKey: ''
  };
  async function change(db, action) {
    return db.runTransaction(async transaction => {
      const revision = db.doc(marker);
      await transaction.get(revision);
      action(transaction, db.doc(calendar));
      transaction.set(revision, { updatedAt: serverTimestamp() });
    });
  }
  console.log('Sprint 3.5 — kalender dapat dibaca akun aktif, pengelolaan dibatasi Admin dan Kepala Madrasah');
  await assertSucceeds(change(head, (tx, ref) => tx.set(ref, whq)));
  await assertSucceeds(guru.doc(calendar).get());
  await assertSucceeds(guru.collection('academicCalendar').where('endDate', '>=', '2027-01-04').get());
  await assertFails(visitor.doc(calendar).get());
  await assertFails(guru.doc(marker).get());
  const denied = guru.batch();
  denied.set(guru.doc(calendar), { ...whq, active: false });
  denied.set(guru.doc(marker), { updatedAt: serverTimestamp() });
  await assertFails(denied.commit());
  await assertSucceeds(change(admin, (tx, ref) => tx.update(ref, { active: false })));
  await assertSucceeds(change(head, (tx, ref) => tx.update(ref, { active: true })));
  await assertFails(head.doc('settings/school').set({ name: 'Madrasah sintetis' }));
  await assertFails(head.doc('settings/academic').set({ holidays: ['Senin'] }));
  await assertFails(head.doc('settings/system').set({ maintenanceMode: true }));

  console.log('Sprint 3.5 — validasi skema dan marker atomik untuk impor kalender');
  await assertFails(head.doc(calendar).update({ active: false }));
  await assertFails(change(admin, (tx, ref) => tx.update(ref, { endDate: '2026-12-01' })));
  await assertFails(change(head, (tx, ref) => tx.update(ref, { type: 'Jenis tak dikenal' })));
  await assertSucceeds(change(head, tx => {
    for (let i = 0; i < 250; i++) tx.set(head.doc('academicCalendar/import_' + i), {
      ...whq, name: 'Data CSV ' + i, active: false, source: 'csv', importKey: String(i)
    });
  }));
  await assertSucceeds(change(head, (tx, ref) => tx.delete(ref)));

  console.log('Sprint 3.5 — guru dapat menyimpan dan merevisi absensi ketika pengingat dinonaktifkan');
  await assertSucceeds(change(admin, (tx, ref) => tx.set(ref, whq)));
  const session = guru.doc('attendance/2027-01-04__4a__mat');
  const records = session.collection('records');
  const eventSource = { uid: 'guru_uid', type: 'attendance', sourceId: session.id };
  for (const [eventId, status] of [['cal_save', 'Hadir'], ['cal_revision', 'Izin']]) {
    const batch = guru.batch();
    batch.set(session, {
      date: whq.startDate, classId: '4a', subjectId: 'mat', academicYear: '2026/2027',
      teacherId: 't1', updatedBy: 'guru_uid', submittedByUid: 'guru_uid', submittedByName: 'Guru', updatedAt: serverTimestamp()
    }, { merge: true });
    batch.set(records.doc('s1'), { studentId: 's1', status, updatedAt: serverTimestamp() });
    batch.set(guru.doc('notificationEvents/' + eventId), { ...eventSource, createdAt: serverTimestamp() });
    batch.set(guru.doc('users/guru_uid/accountFeed/' + eventId), {
      category: 'activity', kind: 'attendance-saved', unread: false, createdAt: serverTimestamp()
    });
    await assertSucceeds(batch.commit());
  }
  assert.equal((await assertSucceeds(records.doc('s1').get())).data().status, 'Izin');
}

async function verifyAccountFeed(testEnv) {
  const guru = testEnv.authenticatedContext('guru_uid').firestore();
  const other = testEnv.authenticatedContext('other_uid').firestore();
  const reviewer = testEnv.authenticatedContext('kepala_uid').firestore();
  const admin = testEnv.authenticatedContext('admin_uid').firestore();
  const feed = 'users/guru_uid/accountFeed';
  const activity = { category: 'activity', kind: 'login', unread: false, createdAt: serverTimestamp() };
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await db.doc(feed + '/schedule').set({
      category: 'notification', kind: 'teaching', date: '2027-01-04', unread: true, createdAt: serverTimestamp()
    });
    await db.doc('users/inactive').set({ role: 'guru', isActive: false });
    await db.doc('teachingPlans/tp_library_notice').set({
      libraryStatus: 'pending', createdByUid: 'guru_uid', subjectId: 'mapel'
    });
  });
  await assertSucceeds(guru.doc(feed + '/login').set(activity));
  await assertFails(other.doc(feed + '/impersonation').set(activity));
  await assertFails(guru.doc(feed + '/forged').set({ ...activity, category: 'notification' }));
  await assertFails(guru.doc(feed + '/forged-time').set({ ...activity, createdAt: new Date(0) }));
  await assertFails(guru.doc(feed + '/login').update({ unread: true }));
  await assertFails(guru.doc(feed + '/schedule').update({ unread: false, date: '2027-01-05' }));
  await assertFails(other.doc(feed + '/schedule').get());
  await assertFails(admin.collection(feed).get());
  await assertFails(other.doc(feed + '/schedule').update({ unread: false }));
  await assertFails(guru.doc(feed + '/schedule').delete());
  await assertFails(testEnv.authenticatedContext('inactive').firestore().collection('users/inactive/accountFeed').get());
  await assertSucceeds(guru.collection(feed).where('unread', '==', true).orderBy('createdAt', 'desc').limit(10).get());
  await assertSucceeds(guru.doc(feed + '/schedule').update({ unread: false }));
  assert.equal((await guru.doc(feed + '/schedule').get()).data().unread, false);
  console.log('PASS Sprint 3.4 - feed pribadi, unread, dan aktivitas server timestamp');

  const device = 'users/guru_uid/pushDevices/a634ad8d-178f-44ae-b36f-36e34414da70';
  const registration = { token: 'device-registration-token:0123456789', updatedAt: serverTimestamp() };
  await assertSucceeds(guru.doc(device).set(registration));
  await assertSucceeds(guru.doc(device).get());
  await assertFails(other.doc(device).get());
  await assertFails(admin.doc(device).get());
  await assertFails(other.doc(device).set(registration));
  await assertFails(other.doc(device).delete());
  await assertFails(guru.doc(device).set({ ...registration, token: 'invalid token' }));
  await assertSucceeds(guru.doc(device).delete());
  console.log('PASS Sprint 3.4 - token perangkat terisolasi dan dapat dicabut pemilik');

  const review = { type: 'review', sourceId: 'tp_library_notice', uid: 'kepala_uid', recipient: 'guru_uid',
    decision: 'approved', revision: false, createdAt: serverTimestamp() };
  await assertFails(reviewer.doc('notificationEvents/orphan').set(review));
  await assertFails(guru.doc('notificationEvents/fake').set({ ...review, uid: 'guru_uid' }));
  function reviewBatch(recipient, id) {
    const batch = reviewer.batch();
    batch.update(reviewer.doc('teachingPlans/tp_library_notice'), {
      libraryStatus: 'approved', reviewedByUid: 'kepala_uid', reviewedAt: serverTimestamp(), updatedAt: serverTimestamp()
    });
    batch.set(reviewer.doc('notificationEvents/' + id), { ...review, recipient });
    return batch.commit();
  }
  await assertFails(reviewBatch('other_uid', 'wrong_recipient'));
  await assertSucceeds(reviewBatch('guru_uid', 'approved'));
  await assertFails(reviewer.doc('notificationEvents/approved').get());
  await assertFails(admin.doc('notificationEvents/approved').delete());
  console.log('PASS Sprint 3.4 - review terikat ke transaksi dan penerima asli');

  const date = '2027-01-04';
  const sourceId = date + '__class__subject';
  const attendance = { type: 'attendance', sourceId, uid: 'guru_uid', createdAt: serverTimestamp() };
  await assertFails(guru.doc('notificationEvents/fake_attendance').set(attendance));
  const batch = guru.batch();
  batch.set(guru.doc('attendance/' + sourceId), {
    date, classId: 'class', subjectId: 'subject', isSubstitute: true,
    submittedByUid: 'guru_uid', updatedBy: 'guru_uid', updatedAt: serverTimestamp()
  });
  batch.set(guru.doc('notificationEvents/attendance_complete'), attendance);
  await assertSucceeds(batch.commit());
  await assertFails(other.doc('notificationEvents/impersonated_attendance').set({ ...attendance, uid: 'other_uid' }));
  const homework = { type: 'homework', sourceId: 'homework_notice', uid: 'guru_uid', createdAt: serverTimestamp() };
  await assertFails(guru.doc('notificationEvents/fake_homework').set(homework));
  const homeworkBatch = guru.batch();
  homeworkBatch.set(guru.doc('homeworks/homework_notice'), { createdByUid: 'guru_uid', updatedAt: serverTimestamp() });
  homeworkBatch.set(guru.doc('notificationEvents/homework_created'), homework);
  await assertSucceeds(homeworkBatch.commit());
  console.log('PASS Sprint 3.4 - antrean absensi dan PR memerlukan sumber yang disimpan pada transaksi yang sama');
}

async function verifyPlans(testEnv) {
  setLogLevel('error');
  const dbGuru = testEnv.authenticatedContext('guru_uid').firestore();
  const dbAdmin = testEnv.authenticatedContext('admin_uid').firestore();

  console.log("1. Guru buat dokumen pribadi (none):");
  await assertSucceeds(dbGuru.collection('teachingPlans').doc('pribadi_1').set({
    createdByUid: 'guru_uid',
    libraryStatus: 'none',
    title: 'Pribadi'
  }));

  console.log("2. Guru buat pengajuan pending (tp_library_...):");
  await assertSucceeds(dbGuru.collection('teachingPlans').doc('tp_library_test').set({
    createdByUid: 'guru_uid',
    libraryStatus: 'pending',
    title: 'Pengajuan'
  }));

  console.log("3. Guru self-approval (pending -> approved): Ditolak");
  await assertFails(dbGuru.collection('teachingPlans').doc('tp_library_test').update({
    libraryStatus: 'approved'
  }));

  console.log("4. Reviewer (Admin) menyetujui (pending -> approved): Berhasil");
  await assertSucceeds(dbAdmin.collection('teachingPlans').doc('tp_library_test').update({
    libraryStatus: 'approved',
    reviewedByUid: 'admin_uid',
    reviewedByName: 'Admin',
    reviewedAt: new Date(),
    updatedAt: new Date()
  }));

  console.log("5. Guru ubah isi approved: Ditolak");
  await assertFails(dbGuru.collection('teachingPlans').doc('tp_library_test').update({
    title: 'Ubah Isi'
  }));

  console.log("6. Guru ajukan kembali (rejected -> pending): Berhasil (buat uji rejected)");
  const dbHead = testEnv.authenticatedContext('kepala_uid').firestore();
  const rejected = dbGuru.doc('teachingPlans/tp_library_rej');
  await assertSucceeds(rejected.set({
    createdByUid: 'guru_uid',
    libraryStatus: 'pending',
    title: 'Ditolak'
  }));
  await assertSucceeds(dbHead.doc(rejected.path).update({ libraryStatus: 'rejected',
    reviewedByUid: 'kepala_uid', reviewedByName: 'Kepala', reviewedAt: new Date(), updatedAt: new Date()
  }));
  await assertFails(rejected.update({ libraryStatus: 'pending', title: 'Berubah' }));
  await assertFails(rejected.update({ libraryStatus: 'pending', reviewedByUid: 'guru_uid' }));
  await assertSucceeds(rejected.update({ libraryStatus: 'pending', updatedAt: new Date() }));
  assert.equal((await rejected.get()).data().reviewedByUid, 'kepala_uid');

  console.log('7. Dokumen lama tanpa status dapat diedit; pemilik dan metadata review dilindungi');
  const old = dbGuru.doc('teachingPlans/old');
  const owner = { createdByUid: 'guru_uid' };
  await assertSucceeds(old.set(owner));
  await assertSucceeds(old.update({ cp: 'Lama' }));
  await assertSucceeds(old.update({ cp: 'Baru', libraryStatus: 'none' }));
  await assertFails(old.update({ createdByUid: 'admin_uid' }));
  await assertFails(old.update({ libraryStatus: 'pending' }));
  for (const field of ['reviewedByUid', 'reviewedByName', 'reviewedAt']) {
    await assertFails(dbGuru.doc('teachingPlans/private_fake').set({ ...owner, [field]: 'fake' }));
    await assertFails(dbGuru.doc('teachingPlans/tp_library_fake').set({ ...owner, libraryStatus: 'pending', [field]: 'fake' }));
    await assertFails(old.update({ [field]: 'fake' }));
    await assertFails(rejected.update({ [field]: 'fake' }));
  }

  console.log('8. Pending terkunci; reviewer harus sesuai UID, prefiks, status, dan daftar field');
  await assertFails(rejected.update({ title: 'Perubahan' }));
  await assertFails(rejected.update({ libraryStatus: 'rejected' }));
  await assertFails(rejected.update({ libraryStatus: 'none' }));
  const approve = { libraryStatus: 'approved', reviewedByUid: 'admin_uid' };
  const review = dbAdmin.doc(rejected.path);
  await assertFails(dbAdmin.doc('teachingPlans/old_pending').update(approve));
  await assertFails(review.update({ ...approve, reviewedByUid: 'guru_uid' }));
  await assertFails(review.update({ ...approve, cp: 'Baru' }));
  await assertFails(review.update({ ...approve, createdByUid: 'admin_uid' }));
  await assertSucceeds(review.update(approve));
  await assertFails(review.update({ libraryStatus: 'rejected' }));
  await assertFails(rejected.delete());

  console.log('9. Approved pribadi lama bisa diedit dan kembali pending, salinan Pustaka tetap terkunci');
  const legacy = dbGuru.doc('teachingPlans/old_approved');
  const edit = { items: [{ cp: 'Revisi' }], libraryStatus: 'pending', updatedAt: new Date() };
  await assertFails(rejected.update(edit));
  await assertFails(dbHead.doc(legacy.path).update(edit));
  await assertFails(legacy.update({ ...edit, reviewedByUid: 'guru_uid' }));
  await assertSucceeds(legacy.update({ cp: 'Baru', libraryStatus: 'approved' }));
  await assertSucceeds(legacy.update(edit));
  await assertFails(legacy.update({ libraryStatus: 'approved' }));
  await assertFails(dbAdmin.doc(legacy.path).update(approve));

  console.log('10. Revisi terisolasi, hak editor dan penggantian atomik');
  const context = { ...owner, subjectId: 'mtk', subjectName: 'Matematika', className: 'IV A',
    academicYear: '2026', semesterScope: 'Semester 1', teacherId: 'guru', submittedByName: 'Guru' };
  const source = dbGuru.doc('teachingPlans/tp_library_math');
  const revision = dbGuru.doc(source.path + '_rev');
  const chapter = dbGuru.doc('assessmentChapters/active');
  const score = dbGuru.doc('assessmentScores/active');
  const stages = [{ id: 'P1', guide: 'Asli' }];
  const scores = { siswa: { P1: 0 } };
  await assertSucceeds(chapter.set({ ...owner, stages }));
  await assertSucceeds(score.set({ ...owner, scores }));
  const approveVersion = { ...approve, reviewedAt: serverTimestamp() };
  await assertSucceeds(source.set({ ...context, libraryStatus: 'pending' }));
  await assertSucceeds(dbAdmin.doc(source.path).update(approveVersion));
  const draft = { ...context, revisionOf: source.id, previousVersion: (await source.get()).data().reviewedAt,
    editedByUid: 'guru_uid', libraryStatus: 'pending', cp: 'Revisi' };
  for (const change of [{ scores }, { subjectId: 'ipa' }, { className: 'IV B' }, { createdByUid: 'admin_uid' },
    { editedByUid: 'kepala_uid' }, { previousVersion: null }, { revisionOf: 'old_approved' }]) {
    await assertFails(revision.set({ ...draft, ...change }));
  }
  await assertFails(dbGuru.doc(revision.path + '2').set(draft));
  const other = testEnv.authenticatedContext('other_uid').firestore();
  await assertFails(other.doc(revision.path).set({ ...draft, editedByUid: 'other_uid' }));
  await assertFails(other.doc(source.path).delete());
  await assertSucceeds(revision.set(draft));
  await assertFails(revision.update({ cp: 'Edit langsung' }));
  await assertFails(dbGuru.batch().update(revision, { ...approveVersion, reviewedByUid: 'guru_uid' })
    .delete(source).commit());
  await assertFails(source.delete());
  await assertFails(dbAdmin.doc(revision.path).update(approveVersion));
  await assertSucceeds(dbAdmin.doc(revision.path).update({ ...approve, libraryStatus: 'rejected' }));
  assert.equal((await source.get()).data().libraryStatus, 'approved');
  await assertSucceeds(dbHead.doc(revision.path).set({ ...draft, editedByUid: 'kepala_uid' }));
  const replace = () => dbAdmin.batch().update(dbAdmin.doc(revision.path), approveVersion)
    .delete(dbAdmin.doc(source.path)).commit();
  await assertFails(dbAdmin.batch().update(dbAdmin.doc(revision.path), approveVersion)
    .delete(dbAdmin.doc(legacy.path)).commit());
  await assertSucceeds(replace());
  assert.equal((await source.get()).exists, false);
  assert.equal((await revision.get()).data().libraryStatus, 'approved');
  await assertFails(replace());
  const stale = dbGuru.doc(revision.path + '_rev');
  await assertSucceeds(stale.set({ ...draft, revisionOf: revision.id, previousVersion: (await revision.get()).data().reviewedAt }));
  await assertSucceeds(dbHead.doc(revision.path).delete());
  await assertFails(dbAdmin.doc(stale.path).update(approveVersion));
  assert.deepEqual((await chapter.get()).data(), { ...owner, stages });
  assert.deepEqual((await score.get()).data(), { ...owner, scores });
  assert.equal((await legacy.get()).data().cp, 'Baru');

  console.log('11. Persetujuan Seni dan Budaya memakai waktu server dan mempertahankan metadata');
  const artId = 'tp_library_seni';
  const arts = { ...context, subjectId: 'seni', subjectName: 'Seni dan Budaya', artTypes: ['Seni Tari'],
    libraryStatus: 'pending', cp: 'CP Tari', items: [{ chapterTitle: 'Gerak tari', semester: 'Semester 1', tp: 'Mencipta gerak', iktp: 'Memperagakan gerak' }] };
  await assertSucceeds(dbGuru.doc('teachingPlans/' + artId).set(arts));
  const artReview = dbAdmin.doc('teachingPlans/' + artId);
  await assertFails(artReview.update({ ...approve, reviewedAt: new Date(0) }));
  await assertFails(artReview.update({ ...approveVersion, artTypes: ['Seni Musik'] }));
  await assertFails(dbGuru.doc(artReview.path).update({ ...approveVersion, reviewedByUid: 'guru_uid' }));
  await assertSucceeds(dbAdmin.runTransaction(async tx => {
    assert.equal((await tx.get(artReview)).data().libraryStatus, 'pending');
    tx.update(artReview, { ...approveVersion, reviewedByName: 'Admin', updatedAt: serverTimestamp() });
  }));
  const published = await assertSucceeds(dbGuru.collection('teachingPlans').where('libraryStatus', '==', 'approved').get());
  const approvedArt = published.docs.find(row => row.id === artId).data();
  assert.deepEqual(approvedArt.artTypes, arts.artTypes);
  assert.deepEqual(approvedArt.items, arts.items);
  assert.equal(approvedArt.reviewedByUid, 'admin_uid');

  console.log("ALL EMULATOR SECURITY TESTS PASSED");
}

runTest().catch(e => { console.error("Test failed:", e); process.exit(1); });
