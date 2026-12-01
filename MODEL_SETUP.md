# MyColon AI image review flow

## Model files
ได้จาก notebook (Stage H) เป็นไฟล์ `model.zip` → วางไว้ที่ `my-app2/model.zip` แล้วรัน `setup-model.ps1`
(หรือแตกไฟล์เองไว้ใน `functions/model/`)

```
functions/model/
├── model_metadata.json   class, preprocessing, เกณฑ์ด่านตรวจภาพ, model_version
├── member_0.onnx         โมเดล (ถ้าเป็น ensemble จะมีหลายไฟล์)
└── ood_bank.f32          ลักษณะภาพที่ใช้เทรน (ใช้ตรวจว่าเป็นภาพบริเวณแผลไหม)
```

Classes: `Level 0`, `Level 1`, `Level 2`

Preprocessing (`functions/colonPredictor.js`) ทำเหมือนตอนเทรนใน Python ทุกขั้น:
ถอดรหัสภาพ → Resize 256x256 แบบ Pillow → CenterCrop 224 → preprocessing ตาม `model_metadata.json`
(เช่น Median / CLAHE ด้วย OpenCV) → ImageNet normalization

> ถ้ามีแค่ `best_model.onnx` (ไม่มี `model_metadata.json`) ระบบยังทำงานได้ แต่จะไม่มีด่านตรวจภาพ
> และไม่ใส่ preprocessing ใด ๆ — ถ้าโมเดลเทรนด้วย Median/CLAHE ผลจะเพี้ยน ควรรัน notebook Stage H

## Flow

1. Patient sends an image in LINE.
2. `webhook` saves the image to Storage and creates `image_analyses`.
3. **ด่านตรวจภาพ** (`colonPredictor.js`):
   - ภาพเล็ก / มืด / สว่างจ้า / เบลอ หรือไม่ใช่ภาพบริเวณแผล → `status: "rejected"`, `rejectReason`
     และน้องโคลอนตอบให้ถ่ายใหม่ (ข้อความอยู่ใน `IMAGE_REJECT_MESSAGES` ใน `functions/index.js`)
   - รูปที่ถูกปฏิเสธยังเก็บไว้ เจ้าหน้าที่เปิดดูและตรวจเองได้ใน `/medteam` (กรณีระบบปฏิเสธผิด)
4. ผ่านด่าน → AI ทำนาย เก็บ `predictionClass`, confidence, probabilities, `imageQuality`, `oodDistance`, `modelVersion`
5. Status becomes `pending_doctor`; the patient is NOT given the unconfirmed AI level.
6. Medical staff opens `/medteam`, selects the patient and reviews the image.
7. Staff selects the final level and enters a clinical explanation + recommendation.
8. `reviewImageAnalysis` stores the final result, changes status to `reviewed`, and pushes the final message to the patient's LINE.
9. If final level differs from AI prediction, a `model_feedback` document is automatically created with the doctor label and image reference for retraining.
10. Patient `/woundhistory` shows the confirmed result, explanation and recommendation only after doctor review.

## Status ใน `image_analyses`
| status | ความหมาย |
|---|---|
| `pending_ai` | กำลังประมวลผล |
| `rejected` | ภาพไม่ผ่านด่านตรวจ (`rejectReason`: `blurry`, `too_dark`, `too_bright`, `too_small`, `not_colon`) |
| `pending_doctor` | AI วิเคราะห์แล้ว รอแพทย์ |
| `ai_error` | AI ทำงานไม่สำเร็จ (เช่น ไฟล์ภาพเสีย) |
| `reviewed` | แพทย์ยืนยันผลแล้ว |

## ปรับเกณฑ์ด่านตรวจ
ดูค่า `imageQuality` และ `oodDistance` ของภาพจริงใน Firestore แล้วปรับ
- ปฏิเสธภาพจริงบ่อยเกินไป → เพิ่ม `OOD_PERCENTILE` ใน notebook Stage H-1 (เช่น 99.5) หรือเพิ่ม `gates.ood.threshold` ใน `model_metadata.json`
- ปล่อยภาพที่ไม่ใช่แผลผ่าน → ลด `OOD_PERCENTILE` (เช่น 97)

## ทดสอบในเครื่อง
```powershell
cd functions
node test_local.js รูปทดสอบ.jpg โฟลเดอร์รูป\
```

## Deploy

From PowerShell:

```powershell
.\setup-model.ps1     # ครั้งแรก/เมื่อได้โมเดลใหม่
.\deploy-model.ps1    # npm install + ทดสอบโมเดล + build + deploy
```

`functions/.npmrc` สั่งไม่ให้ onnxruntime-node ดาวน์โหลดไฟล์ CUDA (Cloud Functions ใช้ CPU) ต้องมีไฟล์นี้อยู่ด้วย
