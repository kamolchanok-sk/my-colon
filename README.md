# MyColon — โปรแกรมการดูแลตนเองสำหรับผู้ป่วยมะเร็งลำไส้ใหญ่ที่มีทวารเทียมโดยใช้ AI

**An Ostomy Self-care Program for Cancer Patients using Artificial Intelligence**

ระบบติดตามผู้ป่วยมะเร็งลำไส้ใหญ่และทวารหนักที่มีทวารเทียม (Ostomy) หลังออกจากโรงพยาบาล ผู้ป่วยใช้งานผ่าน LINE Official Account ส่งรูปผิวหนังรอบทวารเทียมให้ AI ประเมินระดับความผิดปกติเบื้องต้น จากนั้นบุคลากรทางการแพทย์ตรวจสอบและยืนยันผลผ่านเว็บ แล้วระบบส่งผลพร้อมคำแนะนำกลับไปให้ผู้ป่วยทาง LINE

พัฒนาร่วมกับโรงพยาบาลชลบุรี

## ที่มาของปัญหา

หลังผ่าตัด ผู้ป่วยจำนวนมากต้องมีทวารเทียมทั้งแบบชั่วคราวและถาวร และเสี่ยงต่อภาวะแทรกซ้อนของผิวหนังรอบทวารเทียม เช่น รอยแดงหรือผิวหนังอักเสบ หากดูแลไม่ถูกวิธี การประเมินความผิดปกติด้วยตาเปล่าทำได้ยาก ทำให้ผู้ป่วยกังวลและขาดความมั่นใจ และยังขาดระบบที่ช่วยติดตามอาการและให้คำแนะนำอย่างต่อเนื่องหลังกลับบ้าน

## ความสามารถของระบบ

**สำหรับผู้ป่วย (LINE OA + LIFF)**
ลงทะเบียนและแก้ไขข้อมูลส่วนตัว, ส่งรูปทวารเทียมให้ AI ประเมิน, ดูประวัติผลประเมินแผลที่แพทย์ยืนยันแล้ว, ทำแบบประเมินความรู้ พฤติกรรมการดูแลตนเอง และภาวะแทรกซ้อนของผิวหนัง พร้อมกราฟคะแนนย้อนหลัง, ถามคำถามกับแชทบอท (Dialogflow) และดูสื่อการสอนการดูแลทวารเทียม

**สำหรับบุคลากรทางการแพทย์ (React Web)**
ค้นหาผู้ป่วยด้วย HN หรือชื่อ, บันทึกข้อมูลสุขภาพ, ตรวจรูปที่ AI วิเคราะห์แล้วและยืนยันระดับพร้อมคำอธิบายและคำแนะนำที่ส่งถึงผู้ป่วย, ดูผลแบบประเมินย้อนหลัง และดาวน์โหลดข้อมูลเป็น Excel

<img width="327" height="638" alt="image" src="https://github.com/user-attachments/assets/5e344f1d-95b9-4846-a46f-0f5086344459" />
<img width="324" height="623" alt="image" src="https://github.com/user-attachments/assets/19c21df1-e931-46a3-89c9-b7446f03c630" />
<img width="323" height="629" alt="image" src="https://github.com/user-attachments/assets/090fc375-8ae6-407f-9e38-b38dfe477049" />
<img width="262" height="504" alt="image" src="https://github.com/user-attachments/assets/40f42435-2619-4642-b347-c8ce78ee3d48" />
<img width="267" height="515" alt="image" src="https://github.com/user-attachments/assets/a633ff40-40ca-4df4-abcd-d08bed5127af" />
<img width="259" height="501" alt="image" src="https://github.com/user-attachments/assets/4150c559-389e-4b39-a747-dc9c4f5c34b1" />
<img width="259" height="511" alt="image" src="https://github.com/user-attachments/assets/5d96fb1f-54b2-458b-8b4e-a718b825de8a" />
<img width="274" height="528" alt="image" src="https://github.com/user-attachments/assets/10c3ce23-0afd-44f2-9045-3a51edac15e6" />
<img width="254" height="490" alt="image" src="https://github.com/user-attachments/assets/cd27a09c-eab2-4c5c-8ce6-a0bbd98838ff" />
<img width="253" height="476" alt="image" src="https://github.com/user-attachments/assets/5d6fa980-934f-48e2-83bb-6b7034201165" />
<img width="251" height="510" alt="image" src="https://github.com/user-attachments/assets/9bb5e66a-93be-4a82-99dc-28a637a9a8e7" />
<img width="774" height="284" alt="image" src="https://github.com/user-attachments/assets/7f5b6e82-c25a-4df3-85ae-d0f82d1997c1" />
<img width="663" height="373" alt="image" src="https://github.com/user-attachments/assets/aa226107-a194-4c8f-a959-0a42ac56a5b1" />
<img width="865" height="375" alt="image" src="https://github.com/user-attachments/assets/d2a4e6d5-b240-46b6-a28c-d58d35ac0663" />
<img width="836" height="434" alt="image" src="https://github.com/user-attachments/assets/e48b7175-97cd-4336-b906-2c7d598b4a5a" />
<img width="601" height="573" alt="image" src="https://github.com/user-attachments/assets/f94372a9-be85-4713-85d7-80904d1ec8ca" />
<img width="717" height="671" alt="image" src="https://github.com/user-attachments/assets/0b3e0ec7-0f4a-47b5-82a0-f6352b4cc0bd" />



## สถาปัตยกรรมระบบ

![ภาพรวมการทำงานของระบบ](docs/images/architecture.png)

ระบบแบ่งเป็น 3 ส่วน ได้แก่ LINE OA + LIFF สำหรับผู้ป่วย, เว็บ React สำหรับบุคลากรการแพทย์ และ Firebase (Cloud Functions, Firestore, Storage) เป็น backend โดย Cloud Functions รับ webhook จาก LINE, เชื่อมต่อ Dialogflow และรันโมเดล AI ด้วย onnxruntime-node

ผลจาก AI จะ**ไม่ถูกส่งให้ผู้ป่วยโดยตรง** ทุกผลต้องผ่านการยืนยันจากบุคลากรทางการแพทย์ก่อน (สถานะ `pending_doctor` → `reviewed`) และถ้าแพทย์แก้ระดับต่างจากที่ AI ทำนาย ระบบจะบันทึกลง `model_feedback` อัตโนมัติ เพื่อใช้ฝึกโมเดลรอบต่อไป

<details>
<summary>โครงสร้างฐานข้อมูล Cloud Firestore</summary>

![โครงสร้างฐานข้อมูล](docs/images/database.png)

</details>

## โมเดล AI

จำแนกผิวหนังรอบทวารเทียมเป็น 3 ระดับ: **Level 0** ปกติ, **Level 1** ระคายเคืองเล็กน้อย, **Level 2** ระคายเคืองรุนแรง

![Experimental pipeline](docs/images/ml-pipeline.png)

**ข้อมูล:** ภาพทวารเทียมจากผู้ป่วยโรงพยาบาลชลบุรี 90 ภาพ (Level 0: 42, Level 1: 26, Level 2: 22) ติดป้ายกำกับโดยผู้เชี่ยวชาญ ภายใต้การรับรองจริยธรรมการวิจัย IRB3-119/2569 ใช้ Macro F1-score เป็นเกณฑ์หลัก เพราะคลาสไม่สมดุล

**การทดลอง:** ใช้ Stratified 5-Fold Cross-Validation โดยแบ่ง inner validation 15% สำหรับ early stopping แยกจาก fold ทดสอบ เพื่อไม่ให้เกิด data leakage แล้วทดลองทีละขั้น

| Stage | สิ่งที่ทดลอง | ผลที่ได้ |
|---|---|---|
| A | Preprocessing 16 แบบ (Median, CLAHE, Laplacian ฯลฯ) | ภาพต้นฉบับดีที่สุด เพราะการกรองภาพทำให้ข้อมูลสีและพื้นผิวของผิวหนังหายไป |
| B | การเพิ่มข้อมูล 6 สูตร | CutMix + Label Smoothing ดีที่สุด และช่วยลด overfitting |
| C | 7 สถาปัตยกรรม และกลยุทธ์ freeze / partial / full fine-tuning | VGG16 แบบ partial fine-tuning ดีที่สุด |
| D | Repeated 5-Fold × 3 รอบ (15 fold) | ยืนยันว่าลำดับผลไม่เปลี่ยน |
| E | Ensemble 4 รูปแบบ | ดีขึ้นเพียง 2 ภาพจาก 90 แต่ขนาดไฟล์และเวลาประมวลผลเพิ่มเป็น 2 เท่า จึงเลือกโมเดลเดี่ยว |

**โมเดลสุดท้าย:** VGG16 (partial fine-tuning) + ภาพต้นฉบับ + CutMix + Label Smoothing + Flip TTA

| ตัวชี้วัด (Repeated 5-Fold × 3, TTA) | ค่า |
|---|---|
| Accuracy | 0.7778 ± 0.0642 |
| Macro F1 | 0.7521 ± 0.0742 |
| F1 รายคลาส (out-of-fold) | Level 0 = 0.85, Level 1 = 0.67, Level 2 = 0.80 |

<img src="docs/images/confusion-matrix.png" width="420" alt="Confusion matrix">

Level 1 แยกยากที่สุด เพราะก้ำกึ่งกับผิวหนังปกติ

## ด่านตรวจภาพก่อนทำนาย

![ด่านตรวจภาพ](docs/images/image-gates.png)

โมเดลถูกแปลงเป็น ONNX และรันบน Firebase Cloud Functions โดยภาพต้องผ่าน 2 ด่านก่อนทำนาย ด่านแรกตรวจคุณภาพภาพ (เล็กเกินไป มืด สว่างจ้า เบลอ) ด่านที่สองตรวจว่าเป็นภาพบริเวณทวารเทียมหรือไม่ (Out-of-Distribution) ด้วย cosine distance เทียบกับ feature ของภาพที่ใช้เทรน ภาพที่ไม่ผ่านจะถูกปฏิเสธและระบบขอให้ผู้ป่วยถ่ายใหม่

ผลทดสอบ: ปฏิเสธภาพเบลอ 90/90, ภาพมืด 90/90, ภาพสว่างจ้า 86/90 และภาพที่ไม่เกี่ยวข้อง 13/16 ภาพ และผลทำนายจาก Node.js ตรงกับ Python ครบ 126/126 ภาพ

## ผลการประเมินความพึงพอใจ

ผู้ตอบแบบสอบถาม 16 คน ให้คะแนนภาพรวม **4.64 จาก 5** (ระดับพึงพอใจมากที่สุด) แยกเป็นด้านการทำงาน 4.68, ด้านการออกแบบ 4.62, ด้านประสบการณ์การใช้งาน 4.62 และด้านความเชื่อมั่นและความเป็นส่วนตัว 4.59

## เทคโนโลยี

| ส่วน | เทคโนโลยี |
|---|---|
| ผู้ป่วย | LINE Messaging API, LIFF, Dialogflow |
| เว็บ | React 19, Vite, React Router, Chart.js |
| Backend | Firebase Cloud Functions (Node.js 22), Cloud Firestore, Cloud Storage, Firebase Hosting |
| AI | PyTorch, timm, Google Colab (เทรน) → ONNX, onnxruntime-node, sharp (ใช้งานจริง) |

## โครงสร้างโปรเจกต์

```
├── src/                     เว็บ React (หน้าผู้ป่วยผ่าน LIFF และหน้าบุคลากรการแพทย์)
│   └── pages/               Register, Profile, Form, History, WoundHistory, CareGuide, MedTeam ฯลฯ
├── functions/               Firebase Cloud Functions
│   ├── index.js             LINE webhook, API, การยืนยันผลจากแพทย์
│   ├── colonPredictor.js    preprocessing, ด่านตรวจภาพ และการทำนายด้วย ONNX
│   ├── qaData.js            ข้อมูลคำตอบของแชทบอท
│   └── model/               model_metadata.json (ไฟล์โมเดลไม่ได้อยู่ใน repo)
├── firestore.rules          กฎสิทธิ์การเข้าถึงฐานข้อมูล
├── storage.rules            กฎสิทธิ์การเข้าถึงไฟล์รูป
├── MODEL_SETUP.md           วิธีติดตั้งโมเดลและการทำงานของด่านตรวจภาพ
└── SECURITY_SETUP.md        การตั้งค่า secret และสิทธิ์ก่อน deploy
```

## การติดตั้ง

```bash
npm install
cd functions && npm install && cd ..
```

ก่อน deploy ต้องตั้งค่า LINE token เป็น Firebase secret ตาม [SECURITY_SETUP.md](SECURITY_SETUP.md) และวางไฟล์โมเดลตาม [MODEL_SETUP.md](MODEL_SETUP.md)

```bash
firebase functions:secrets:set LINE_CHANNEL_ACCESS_TOKEN
firebase functions:secrets:set LINE_CHANNEL_SECRET
npm run build
firebase deploy
```

## ข้อมูลและความเป็นส่วนตัว

Repository นี้**ไม่มี**ภาพผู้ป่วย ข้อมูลผู้ป่วย ชุดข้อมูลที่ใช้เทรน หรือไฟล์โมเดล เนื่องจากเป็นข้อมูลสุขภาพที่ได้รับอนุญาตให้ใช้เฉพาะในการวิจัยนี้ ไฟล์ `model_metadata.json` มีเพียงค่าตั้งค่าและผลการเทรน

## ข้อจำกัดและแนวทางพัฒนาต่อ

ข้อมูลยังมีน้อย (90 ภาพ) และคลาสไม่สมดุล, ภาพจากมือถือมีความหลากหลายด้านแสง มุม และความคมชัด, ด่าน OOD ยังหลุด 3 จาก 16 ภาพ (ภาพโทนแดงหรือรูปทรงกลม) และยังไม่มีชุดทดสอบภายนอกที่มากพอ

แนวทางต่อไปคือเพิ่มข้อมูล Level 1 และ 2 จากหลายโรงพยาบาลโดยให้ผู้เชี่ยวชาญหลายคนช่วยติดป้ายกำกับ, นำข้อมูลใน `model_feedback` มาฝึกโมเดลซ้ำ, ลดขนาดโมเดลด้วย Quantization หรือ Knowledge Distillation, ปรับปรุงด่าน OOD และเพิ่ม Segmentation, และเพิ่มการแจ้งเตือนกับแดชบอร์ดติดตามผู้ป่วยระยะยาว

## ผู้พัฒนา

- กมลชนก สีคำ
- ภาวีณ์ งามวิวิธวร

อาจารย์ที่ปรึกษา: ผศ.ดร.พัฒนพงษ์ ฉันทมิตรโอภาส

สาขาวิชาวิทยาการข้อมูลและการวิเคราะห์เชิงธุรกิจ คณะเทคโนโลยีสารสนเทศ สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง
