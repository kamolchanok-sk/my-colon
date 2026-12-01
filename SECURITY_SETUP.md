# ตั้งค่าความปลอดภัย (ทำครั้งเดียวก่อน deploy เวอร์ชันนี้)

โค้ดเวอร์ชันนี้ต้องตั้งค่า 5 อย่างนอกโค้ดก่อน ไม่งั้น deploy ไม่ผ่านหรือ login ไม่ได้

## 1) ออก LINE token ใหม่ (สำคัญที่สุด)
token เดิมเคยอยู่ในโค้ดและไฟล์ zip ถือว่าหลุดแล้ว
1. LINE Developers → channel ของ Messaging API → แท็บ **Messaging API** → Channel access token (long-lived) → **Reissue**
2. แท็บ **Basic settings** → จด **Channel secret**

## 2) เก็บ token / secret ใน Firebase (แทนการใส่ในโค้ด)
```powershell
firebase functions:secrets:set LINE_CHANNEL_ACCESS_TOKEN
firebase functions:secrets:set LINE_CHANNEL_SECRET
```
(ระบบจะให้วางค่าทีละอัน)

## 3) LIFF ต้องเปิด scope `openid`
LINE Developers → channel **LINE Login** (Channel ID `2011162365`) → แท็บ **LIFF** → แอป `2011162365-bAx1THHG`
→ Scopes ติ๊ก **openid** (และ profile) → Update

## 4) เปิด Firebase Authentication + สิทธิ์สร้าง token
1. Firebase Console → **Authentication** → **Get started** (ไม่ต้องเปิด sign-in provider ใด ๆ)
2. ให้ Cloud Functions สร้าง custom token ได้ (ใช้ Project number ใน Firebase Console → Project settings; ของโปรเจกต์นี้น่าจะเป็น `448952215094`):
   ```powershell
   gcloud services enable iamcredentials.googleapis.com --project test-98110
   gcloud iam service-accounts add-iam-policy-binding 448952215094-compute@developer.gserviceaccount.com `
     --member="serviceAccount:448952215094-compute@developer.gserviceaccount.com" `
     --role="roles/iam.serviceAccountTokenCreator" --project test-98110
   ```
   หรือทำผ่าน Google Cloud Console → IAM → service account `...-compute@developer.gserviceaccount.com` → เพิ่ม role **Service Account Token Creator**
   (ถ้าไม่ได้ทำข้อนี้ การ login จะ error `iam.serviceAccounts.signBlob`)

## 5) ตรวจโดเมนที่อนุญาต
`ALLOWED_ORIGINS` ใน `functions/index.js` ต้องมีโดเมนที่เปิดหน้าเว็บ/LIFF จริง
(ค่าเริ่มต้น: `test-98110.web.app`, `test-98110.firebaseapp.com`, localhost) ถ้า LIFF Endpoint URL เป็นโดเมนอื่นให้เพิ่ม

## Deploy
```powershell
.\deploy-model.ps1
```
จะ deploy Functions + Hosting + **Firestore rules + Storage rules** พร้อมกัน

> ⚠️ `firestore.rules` / `storage.rules` จะ**แทนที่**กฎที่ตั้งไว้ใน Firebase Console
> ถ้ามี collection อื่นที่ไม่ได้อยู่ในไฟล์ จะถูกปิดการเข้าถึงจากหน้าเว็บ ดูกฎเดิมใน Console ก่อน deploy
> ถ้ามีปัญหา ย้อนกลับได้ที่ Firebase Console → Firestore/Storage → Rules → ประวัติ (history)

## ทดสอบหลัง deploy
- [ ] คนไข้: เปิด LIFF → ลงทะเบียน / โปรไฟล์ / ทำแบบประเมิน / ประวัติ / ประวัติแผล (รูปขึ้น)
- [ ] ส่งรูปใน LINE → บอทตอบ (ถ้าไม่ตอบ ดู log: `invalid LINE signature` = ตั้ง LINE_CHANNEL_SECRET ไม่ถูก)
- [ ] เจ้าหน้าที่: เปิด `/medteam` → login ด้วยรหัสเดิม (ระบบแปลงรหัสผ่านเป็น hash ให้อัตโนมัติ) → ดูคนไข้ → ยืนยันผลภาพ
- [ ] ลองเปิดเว็บแบบไม่ login แล้วอ่าน Firestore ต้องไม่ได้ (Firebase Console → Firestore → Rules → **Rules Playground**)

## เพิ่มเจ้าหน้าที่ใหม่
เพิ่ม document ใน collection `nurses` (หรือ `doctors`): `username`, `password`, `name`, `role`
→ รหัสผ่านจะถูกแปลงเป็น `passwordHash` และลบ `password` ออกเองตอน login ครั้งแรก

## สิ่งที่เปลี่ยนในโค้ด
| เดิม | ตอนนี้ |
|---|---|
| LINE token อยู่ในโค้ด (`index.js`, `upload-menu.js`) | Firebase secret / ตัวแปรสภาพแวดล้อม |
| webhook รับ request จากใครก็ได้ | ตรวจ `x-line-signature` ทุก request |
| หน้า MedTeam อ่านรหัสผ่านจาก Firestore เอง | ตรวจรหัสที่ `medicalLogin` (hash scrypt, ล็อก 5 นาทีเมื่อผิด 5 ครั้ง) |
| API เจ้าหน้าที่เรียกได้โดยไม่ login | ต้องมี token เจ้าหน้าที่ (`medicalPatients`, `medicalImages`, `reviewImageAnalysis`, `signImageUrls`) |
| ชื่อผู้ตรวจส่งมาจากหน้าเว็บ | ใช้ชื่อจาก token (ปลอมไม่ได้) |
| `chahMenu` เปลี่ยน rich menu ของใครก็ได้ | ได้เฉพาะของตัวเอง |
| Firestore/Storage เปิดให้ทุกคน (ถ้ากฎเป็นแบบ test mode) | คนไข้เห็นเฉพาะข้อมูลตัวเอง เจ้าหน้าที่เห็นทั้งหมด |
| API เรียกจากเว็บไหนก็ได้ (CORS `*`) | เฉพาะโดเมนใน `ALLOWED_ORIGINS` |
