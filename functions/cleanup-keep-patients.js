/**
 * ล้างข้อมูลผู้ป่วยใน Firestore + Storage ให้เหลือเฉพาะผู้ป่วยที่ระบุ
 * - ค่าเริ่มต้นเป็น "ทดลอง" (dry run): แสดงว่าจะลบอะไรบ้าง แต่ยังไม่ลบจริง
 * - ลบจริงต้องใส่ --confirm
 * - ไม่แตะบัญชีเจ้าหน้าที่ (nurses, doctors) และไฟล์ infographic
 *
 * วิธีใช้ (ในโฟลเดอร์ my-app2/functions):
 *   node cleanup-keep-patients.js             # ดูรายการก่อน
 *   node cleanup-keep-patients.js --confirm   # ลบจริง (สำรอง Firestore เป็น JSON และรูปที่จะลบลงโฟลเดอร์ backup_<วันที่> ก่อนลบ)
 *
 * สิทธิ์: รัน `gcloud auth application-default login` ก่อน (บัญชีที่เป็น Owner ของโปรเจกต์)
 */
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const PROJECT_ID = 'test-98110';
const BUCKET = 'test-98110.firebasestorage.app';
const KEEP_NAMES = ['ชื่อผู้ป่วย1', 'ชื่อผู้ป่วย2', 'ชื่อผู้ป่วย3']; // ใส่ชื่อจริงตอนรันเท่านั้น ห้าม commit
// ถ้าชื่อซ้ำหรือจับคู่ผิด ให้ใส่ LINE userId ที่ต้องการเก็บตรงนี้แทน (ระบบจะใช้รายการนี้แทนการค้นจากชื่อ)
const KEEP_USER_IDS_OVERRIDE = [];

const CONFIRM = process.argv.includes('--confirm');
admin.initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
const db = admin.firestore();
const bucket = admin.storage().bucket();

// collection ที่ผูกกับผู้ป่วย และชื่อ field ที่เก็บ LINE userId
const PATIENT_COLLECTIONS = [
  { name: 'ostomy_assessments', field: 'userId' },
  { name: 'image_analyses', field: 'patientUserId' },
  { name: 'model_feedback', field: 'patientUserId' },
];
const NEVER_TOUCH = new Set(['nurses', 'doctors']);

function docMentionsName(data) {
  const text = JSON.stringify(data);
  return KEEP_NAMES.filter((n) => text.includes(n));
}

async function deleteRefs(refs, label) {
  console.log(`  ${CONFIRM ? 'ลบ' : 'จะลบ'} ${label}: ${refs.length} รายการ`);
  if (!CONFIRM) return;
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

(async () => {
  console.log(CONFIRM ? '⚠️  โหมดลบจริง' : '🔍 โหมดทดลอง (ยังไม่ลบ) — ใส่ --confirm เพื่อลบจริง');

  // 1) หาผู้ป่วยที่ต้องเก็บ
  const usersSnap = await db.collection('users').get();
  let keep = new Set(KEEP_USER_IDS_OVERRIDE);
  if (keep.size === 0) {
    usersSnap.forEach((d) => {
      const hit = docMentionsName(d.data());
      if (hit.length) keep.add(d.id);
    });
  }
  console.log('\nผู้ป่วยที่จะเก็บไว้:');
  usersSnap.forEach((d) => {
    if (keep.has(d.id)) {
      const x = d.data();
      console.log(`  ✅ ${d.id}  ${x.name || x.fullName || x.firstName || ''} ${x.lastName || ''}  role=${x.role || '-'}`);
    }
  });
  const found = KEEP_NAMES.filter((n) => usersSnap.docs.some((d) => keep.has(d.id) && docMentionsName(d.data()).includes(n)));
  const missing = KEEP_NAMES.filter((n) => !found.includes(n));
  if (KEEP_USER_IDS_OVERRIDE.length === 0 && missing.length) {
    console.log(`\n❌ หาชื่อไม่เจอ: ${missing.join(', ')} — หยุดเพื่อความปลอดภัย ตรวจชื่อหรือใส่ KEEP_USER_IDS_OVERRIDE`);
    process.exit(1);
  }
  if (keep.size !== KEEP_NAMES.length && KEEP_USER_IDS_OVERRIDE.length === 0) {
    console.log(`\n⚠️  เจอ ${keep.size} บัญชี (คาดว่า ${KEEP_NAMES.length}) — ตรวจรายการด้านบนว่ามีชื่อซ้ำหรือไม่ ถ้าไม่ถูกให้ใส่ KEEP_USER_IDS_OVERRIDE`);
  }
  // บัญชีเจ้าหน้าที่ที่อยู่ใน users (role nurse/doctor) ให้เก็บไว้ด้วย
  usersSnap.forEach((d) => { if (['nurse', 'doctor', 'admin'].includes(d.data().role)) keep.add(d.id); });

  // สำรองข้อมูลลงเครื่องก่อนลบจริง: Firestore ทุก collection เป็นไฟล์ JSON
  const BACKUP_DIR = path.join(__dirname, 'backup_' + new Date().toISOString().slice(0, 10));
  if (CONFIRM) {
    fs.mkdirSync(path.join(BACKUP_DIR, 'wound_history'), { recursive: true });
    const dump = {};
    for (const c of await db.listCollections()) {
      const snap = await c.get();
      dump[c.id] = {};
      snap.forEach((d) => { dump[c.id][d.id] = d.data(); });
    }
    fs.writeFileSync(path.join(BACKUP_DIR, 'firestore.json'), JSON.stringify(dump, null, 2), 'utf8');
    console.log(`\n💾 สำรอง Firestore ไว้ที่ ${path.join(BACKUP_DIR, 'firestore.json')}`);
  }

  console.log('\nรายการที่จะลบ:');
  // 2) users
  await deleteRefs(usersSnap.docs.filter((d) => !keep.has(d.id)).map((d) => d.ref), 'users');

  // 3) HealthRecords (document id = userId)
  const hr = await db.collection('HealthRecords').get();
  await deleteRefs(hr.docs.filter((d) => !keep.has(d.id)).map((d) => d.ref), 'HealthRecords');

  // 4) collection ที่อ้างถึงผู้ป่วยด้วย field
  for (const { name, field } of PATIENT_COLLECTIONS) {
    const snap = await db.collection(name).get();
    const noField = snap.docs.filter((d) => !d.data()[field]);
    if (noField.length) console.log(`  ⚠️  ${name}: ${noField.length} รายการไม่มี field ${field} — ไม่ลบ ตรวจเอง`);
    await deleteRefs(snap.docs.filter((d) => d.data()[field] && !keep.has(d.data()[field])).map((d) => d.ref), name);
  }

  // 5) รูปแผลใน Storage (ชื่อไฟล์ wound_history/<userId>_<เวลา>.jpg)
  const [files] = await bucket.getFiles({ prefix: 'wound_history/' });
  const del = files.filter((f) => {
    const base = f.name.replace('wound_history/', '');
    const uid = base.split('_')[0];
    return base && !keep.has(uid);
  });
  console.log(`  ${CONFIRM ? 'ลบ' : 'จะลบ'} รูปใน wound_history/: ${del.length} ไฟล์ (เก็บ ${files.length - del.length} ไฟล์)`);
  if (CONFIRM) {
    for (const f of del) {   // ดาวน์โหลดสำรองก่อนลบทีละไฟล์
      await f.download({ destination: path.join(BACKUP_DIR, f.name) });
      await f.delete();
    }
    console.log(`  💾 รูปที่ลบถูกสำรองไว้ที่ ${path.join(BACKUP_DIR, 'wound_history')}`);
  }

  // 6) collection อื่นที่สคริปต์ไม่รู้จัก — แจ้งให้ตรวจเอง ไม่ลบ
  const known = new Set(['users', 'HealthRecords', ...PATIENT_COLLECTIONS.map((c) => c.name), ...NEVER_TOUCH]);
  const others = (await db.listCollections()).map((c) => c.id).filter((id) => !known.has(id));
  if (others.length) console.log(`\nℹ️  collection อื่นที่ไม่ได้แตะ: ${others.join(', ')}`);

  console.log(CONFIRM ? '\n✅ ลบเสร็จแล้ว' : '\nถ้ารายการถูกต้อง รันซ้ำพร้อม --confirm');
})().catch((e) => { console.error(e); process.exit(1); });
