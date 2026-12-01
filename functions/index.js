/* eslint-disable */
const { onRequest } = require("firebase-functions/v2/https"); 
const admin = require("firebase-admin");
const line = require("@line/bot-sdk");
const crypto = require("crypto");
const { defineSecret } = require("firebase-functions/params");
const path = require("path");
// 🤖 โมเดล AI + ด่านตรวจภาพ (ภาพเบลอ/มืด/ไม่ใช่ภาพแผล) — preprocessing ตรงกับตอนเทรนใน notebook
// โหลด colonPredictor (onnxruntime / sharp / OpenCV) ตอนมีรูปเข้ามาครั้งแรกเท่านั้น
// ไม่โหลดตอนเริ่ม เพื่อให้ firebase deploy วิเคราะห์โค้ดได้เร็ว (กัน "User code failed to load ... Timeout")

admin.initializeApp();

// ================================================================
// 🔐 ความปลอดภัย
// ================================================================
// LINE token / secret เก็บเป็น Firebase secret (ห้ามใส่ในโค้ด)
//   firebase functions:secrets:set LINE_CHANNEL_ACCESS_TOKEN
//   firebase functions:secrets:set LINE_CHANNEL_SECRET
const LINE_CHANNEL_ACCESS_TOKEN = defineSecret("LINE_CHANNEL_ACCESS_TOKEN");
const LINE_CHANNEL_SECRET = defineSecret("LINE_CHANNEL_SECRET");

// Channel ID ของ LINE Login channel ที่ผูกกับ LIFF (ตัวเลขหน้าเครื่องหมาย - ของ LIFF ID)
const LIFF_CHANNEL_ID = "2011162365";

// เว็บที่เรียก API ได้ (เพิ่มโดเมนอื่นที่นี่ ถ้ามี)
const ALLOWED_ORIGINS = [
  "https://test-98110.web.app",
  "https://test-98110.firebaseapp.com",
  "http://localhost:5173",
  "https://localhost:5173",
  "http://localhost:4173",
];
const cors = require("cors")({ origin: ALLOWED_ORIGINS });

let lineClientInstance = null;
function lineClient() {
  if (!lineClientInstance) {
    lineClientInstance = new line.Client({ channelAccessToken: LINE_CHANNEL_ACCESS_TOKEN.value() });
  }
  return lineClientInstance;
}

// ตรวจ Firebase ID token จาก header "Authorization: Bearer <token>"
async function verifyFirebaseUser(req) {
  const m = /^Bearer (.+)$/.exec(req.get("Authorization") || "");
  if (!m) return null;
  try {
    return await admin.auth().verifyIdToken(m[1]);
  } catch (err) {
    return null;
  }
}

// ใช้กับ API ของเจ้าหน้าที่: ต้อง login ผ่าน medicalLogin มาแล้วเท่านั้น
async function requireStaff(req, res) {
  const user = await verifyFirebaseUser(req);
  if (!user || user.staff !== true) {
    res.status(401).json({ success: false, error: "กรุณาเข้าสู่ระบบเจ้าหน้าที่ใหม่อีกครั้ง" });
    return null;
  }
  return user;
}

// รหัสผ่านเจ้าหน้าที่: เก็บเป็น hash (scrypt) แทนข้อความธรรมดา
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT_PARAMS);
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}
function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, N, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, "base64"), expected.length,
    { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(actual, expected);
}
function safeEqualText(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
const MAX_FAILED_LOGINS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000;

// 🔐 สร้าง Signed URL (V4) สำหรับอ่านรูปจาก Storage แบบมีวันหมดอายุ (ไม่เปิดสาธารณะ)
async function signedUrlFor(storagePath, ttlMs = 15 * 60 * 1000) {
  const [url] = await admin.storage().bucket().file(storagePath).getSignedUrl({
    version: 'v4',
    action: 'read',
    expires: Date.now() + ttlMs
  });
  return url;
}

const RICH_MENU_ID_MEMBER = 'richmenu-76f28422678d40575c96f004bccc2484';
const CLASS_NAMES = ["Level 0", "Level 1", "Level 2"];
const MODEL_DIR = path.join(__dirname, "model");   // model_metadata.json + member_*.onnx + ood_bank.f32 (สร้างจาก notebook Stage H)

// 🩺 คำอธิบายระดับผลตรวจแบบที่คนไข้เข้าใจง่าย (ไม่ใช้คำว่า "Level" ตรงๆ กับคนไข้)
const LEVEL_INFO = {
  "Level 0": {
    label: "ระดับ 1 — ปกติดี",
    color: "#16a34a",
    bgColor: "#f0fdf4",
    emoji: "✅",
    desc: "ผิวหนังรอบทวารเทียม/บริเวณแผลของคุณอยู่ในเกณฑ์ปกติ ไม่พบความผิดปกติที่ต้องกังวล"
  },
  "Level 1": {
    label: "ระดับ 2 — ควรเฝ้าระวัง",
    color: "#d97706",
    bgColor: "#fffbeb",
    emoji: "⚠️",
    desc: "พบความผิดปกติเล็กน้อยบริเวณแผล ควรดูแลตามคำแนะนำอย่างใกล้ชิด และสังเกตอาการเปลี่ยนแปลง"
  },
  "Level 2": {
    label: "ระดับ 3 — ควรพบแพทย์",
    color: "#dc2626",
    bgColor: "#fef2f2",
    emoji: "🚨",
    desc: "พบความผิดปกติที่ชัดเจนบริเวณแผล ควรติดต่อพบแพทย์หรือเจ้าหน้าที่โดยเร็วที่สุด"
  }
};

// ================================================================
// 🤖 AI วิเคราะห์ภาพ
// ColonPredictor ทำตามลำดับ: ด่าน 1 คุณภาพภาพ -> ด่าน 2 ใช่ภาพที่ใช้ประเมินไหม -> ทำนาย Level
// (resize แบบ Pillow + preprocessing ด้วย OpenCV ให้ตรงกับตอนเทรน อ่านค่าจาก model/model_metadata.json)
// ================================================================
let predictorPromise = null;

function getPredictor() {
  if (!predictorPromise) {
    const { ColonPredictor } = require("./colonPredictor");
    predictorPromise = ColonPredictor.load(MODEL_DIR)
      .then((p) => {
        console.log(`AI model loaded: ${p.modelVersion} | quality gate=${!!p.quality} | image-type gate=${!!p.ood}`);
        return p;
      })
      .catch((err) => {
        predictorPromise = null;
        throw err;
      });
  }
  return predictorPromise;
}

// ข้อความตอบคนไข้เมื่อภาพไม่ผ่านด่านตรวจ (แก้ข้อความได้ที่นี่)
const IMAGE_REJECT_MESSAGES = {
  blurry: "น้องโคลอนมองเห็นภาพไม่ชัดเลยค่ะ 🥺 รบกวนถ่ายภาพบริเวณทวารเทียม/แผลมาใหม่อีกครั้งนะคะ\n\n📷 เคล็ดลับ: ถือกล้องให้นิ่ง แตะหน้าจอตรงบริเวณแผลให้โฟกัสก่อนกดถ่าย",
  too_dark: "ภาพมืดไปหน่อยค่ะ น้องโคลอนมองไม่ค่อยเห็นเลย 🥺 รบกวนถ่ายภาพใหม่ในที่ที่มีแสงสว่างเพียงพอนะคะ",
  too_bright: "ภาพสว่างจ้าไปหน่อยค่ะ น้องโคลอนมองไม่ค่อยเห็นเลย 🥺 รบกวนถ่ายภาพใหม่โดยเลี่ยงแสงสะท้อนหรือแฟลชนะคะ",
  too_small: "ภาพมีขนาดเล็กไปหน่อยค่ะ น้องโคลอนมองไม่ค่อยเห็นเลย 🥺 รบกวนถ่ายภาพจากกล้องโดยตรงแล้วส่งมาใหม่นะคะ",
  not_colon: "น้องโคลอนดูแล้วภาพนี้ไม่น่าใช่ภาพบริเวณทวารเทียมหรือแผลค่ะ 🤔 รบกวนถ่ายภาพผิวหนังรอบทวารเทียมให้เห็นชัด ๆ แล้วส่งมาใหม่นะคะ\n\nหากเป็นภาพที่ถูกต้องแล้ว ไม่ต้องกังวลค่ะ เจ้าหน้าที่จะตรวจสอบภาพนี้ให้อีกครั้ง",
};

/**
 * ตรวจภาพ + ทำนาย
 * คืน { status: 'ok' | 'rejected', reason, level, classIndex, confidence, probabilities, quality, oodDistance, modelVersion }
 */
async function analyzeImage(imageBuffer) {
  const r = await (await getPredictor()).assess(imageBuffer);
  const base = {
    status: r.status,
    reason: r.reason || null,
    quality: r.quality || null,
    oodDistance: r.ood_distance ?? null,
    modelVersion: r.model_version || null,
  };
  if (r.status !== "ok") return base;
  const round6 = (v) => Number(Number(v).toFixed(6));
  return {
    ...base,
    classIndex: r.class_index,
    level: r.label,
    confidence: round6(r.confidence),
    probabilities: CLASS_NAMES.reduce((acc, name) => {
      acc[name] = round6(r.probs[name] || 0);
      return acc;
    }, {}),
  };
}

// ================================================================
// 📚 ฐานข้อมูลคำถาม–คำตอบสำหรับแชทบอท LINE (สร้างจากไฟล์ ans_ai.md)
// แต่ละรายการมี "questions" (ทุกรูปแบบคำถามที่ผู้ป่วยอาจพิมพ์) และ
// "answer" ซึ่งเป็นได้ทั้งข้อความ (type: "text") หรือรูปภาพ infographic
// ที่เก็บไว้ใน Firebase Storage (type: "image")
// ================================================================

const INFOGRAPHIC_FOLDER = "infographic";

const { QA_ENTRIES } = require("./qaData");

// normalize ข้อความ (ตัดช่องว่างหัวท้าย และรวมช่องว่างซ้ำให้เหลืออันเดียว)
function normalizeQuestionText(text) {
  return String(text || "").trim().replace(/\s+/g, " ");
}

// สร้าง Map สำหรับค้นหาแบบ O(1): normalized question -> QA entry
const QA_MAP = new Map();
for (const entry of QA_ENTRIES) {
  for (const q of entry.questions) {
    QA_MAP.set(normalizeQuestionText(q), entry);
  }
}

function findQaAnswer(userText) {
  return QA_MAP.get(normalizeQuestionText(userText)) || null;
}

// ================================================================
// 🧠 Dialogflow: ใช้เมื่อข้อความไม่ตรงกับ QA_MAP (พิมพ์ผิด/ความหมายใกล้เคียง)
// ================================================================
const DIALOGFLOW_PROJECT_ID = process.env.GCLOUD_PROJECT || "test-98110";
const DF_MIN_CONFIDENCE = 0.6;
const QA_BY_ID = new Map(QA_ENTRIES.map((e) => [e.id, e]));

let dfSessionsClient = null;
function dfClient() {
  if (!dfSessionsClient) {
    const dialogflow = require("@google-cloud/dialogflow");
    dfSessionsClient = new dialogflow.SessionsClient();
  }
  return dfSessionsClient;
}

async function detectQaIntent(text, userId) {
  const session = dfClient().projectAgentSessionPath(DIALOGFLOW_PROJECT_ID, userId || "anonymous");
  const [resp] = await dfClient().detectIntent({
    session,
    queryInput: { text: { text: String(text).slice(0, 256), languageCode: "th" } },
  });
  const qr = resp.queryResult || {};
  const intentName = qr.intent && qr.intent.displayName;
  const confidence = qr.intentDetectionConfidence || 0;
  console.log(`Dialogflow: "${text}" -> ${intentName} (${confidence.toFixed(2)})`);
  if (!intentName || qr.intent.isFallback || confidence < DF_MIN_CONFIDENCE) return null;
  return QA_BY_ID.get(intentName) || null;
}

// ================================================================
// 🔘 Quick Reply สำหรับข้อความที่พิมพ์ผิด/ไม่ตรงกับคีย์เวิร์ดใดๆ
// ================================================================
const FALLBACK_QUICK_REPLY_ITEMS = [
  { label: "มะเร็งลำไส้", text: "มะเร็งลำไส้" },
  { label: "สาเหตุ/อาการมะเร็ง", text: "โรคมะเร็งลำไส้" },
  { label: "ทวารเทียม", text: "ทวารเทียม" },
  { label: "อุจจาระปกติหรือไม่", text: "อุจจาระแบบไหนถือว่าปกติ" },
  { label: "อาหารหลังผ่าตัด", text: "หลังผ่าตัดสามารถรับประทานอาหารอะไรได้บ้าง" },
  { label: "ทานอาหารทะเล-ไข่", text: "กินไข่ได้ไหม" },
  { label: "การแต่งกาย/การทำงาน", text: "การแต่งกาย" },
  { label: "เพศสัมพันธ์", text: "เพศสัมพันธ์" },
  { label: "ทำยังไงไม่ให้มีกลิ่น", text: "กลิ่น" },
  { label: "อาบน้ำได้ไหม", text: "อาบน้ำ" },
  { label: "ผิวรอบทวารผิดปกติ", text: "แสบ" },
  { label: "อุปกรณ์ดูแลทวารเทียม", text: "ถุงเก็บทวารเทียม" },
  { label: "การเปลี่ยนถุงทวารเทียม", text: "การเปลี่ยนถุงทวารเทียม" }
].map(({ label, text }) => ({
  type: "action",
  action: { type: "message", label, text }
}));

const infographicUrlCache = new Map();

async function getInfographicUrl(fileName) {
  if (infographicUrlCache.has(fileName)) {
    return infographicUrlCache.get(fileName);
  }
  const bucket = admin.storage().bucket();
  const filePath = `${INFOGRAPHIC_FOLDER}/${fileName}`;
  const file = bucket.file(filePath);
  try {
    await file.makePublic();
  } catch (err) {
    console.error(`ไม่สามารถตั้งค่าไฟล์ ${filePath} ให้เป็นสาธารณะได้:`, err.message);
  }
  const url = `https://storage.googleapis.com/${bucket.name}/${filePath}`;
  infographicUrlCache.set(fileName, url);
  return url;
}

async function replyQaAnswer(replyToken, qaEntry) {
  const { answer } = qaEntry;
  if (answer.type === "text") {
    await lineClient().replyMessage(replyToken, { type: "text", text: answer.text });
    return;
  }
  if (answer.type === "image") {
    const imageUrl = await getInfographicUrl(answer.file);
    await lineClient().replyMessage(replyToken, {
      type: "image",
      originalContentUrl: imageUrl,
      previewImageUrl: imageUrl
    });
    return;
  }
}

exports.chahMenu = onRequest({
  region: "us-central1",
  memory: "256MiB",
  secrets: [LINE_CHANNEL_ACCESS_TOKEN]
}, (req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'POST') return res.status(405).send({ error: 'Method Not Allowed' });
    try {
      const { userId } = req.body || {};
      if (!userId) return res.status(400).send({ error: "No User ID provided" });
      // 🔐 เปลี่ยน rich menu ได้เฉพาะของตัวเอง (หรือเจ้าหน้าที่)
      const user = await verifyFirebaseUser(req);
      if (!user || (user.uid !== userId && user.staff !== true)) {
        return res.status(401).send({ success: false, error: "Unauthorized" });
      }
      await lineClient().linkRichMenuToUser(userId, RICH_MENU_ID_MEMBER);
      return res.status(200).send({ success: true, message: "Rich menu updated successfully!", updatedUserId: userId });
    } catch (error) {
      console.error("Rich menu error:", error);
      return res.status(500).send({ success: false, error: error.message });
    }
  });
});

exports.webhook = onRequest({
  region: "us-central1",
  memory: "4GiB",          // โมเดล VGG16 (~530 MB) + onnxruntime ใช้หน่วยความจำเกิน 2GiB
  cpu: 2,
  timeoutSeconds: 120,
  secrets: [LINE_CHANNEL_ACCESS_TOKEN, LINE_CHANNEL_SECRET]
}, async (req, res) => {
  // 🔐 รับเฉพาะ request ที่ LINE เซ็นมาจริง (กันคนยิง webhook ปลอม)
  const signature = req.get('x-line-signature') || '';
  if (!req.rawBody || !line.validateSignature(req.rawBody, LINE_CHANNEL_SECRET.value(), signature)) {
    console.warn('webhook: invalid LINE signature');
    return res.status(401).send('invalid signature');
  }
  const events = req.body && req.body.events;
  if (!events) return res.status(200).send('OK');

  for (const event of events) {
    try {
      // 1. ติดต่อเจ้าหน้าที่
      if (event.type === 'message' && event.message.type === 'text' && event.message.text === 'ติดต่อเจ้าหน้าที่') {
        const flexMessage = {
          type: 'flex',
          altText: 'ติดต่อเจ้าหน้าที่',
          contents: {
            type: 'bubble',
            body: {
              type: 'box', layout: 'vertical', contents: [
                { type: 'text', text: 'ติดต่อเจ้าหน้าที่โรงพยาบาลชลบุรี', weight: 'bold', size: 'lg', align: 'center' },
                { type: 'text', text: 'ช่วงเวลา 9.00 น. - 15.00 น.', size: 'sm', color: '#666666', align: 'center', margin: 'md' }
              ]
            },
            footer: {
              type: 'box', layout: 'horizontal', contents: [
                { type: 'button', style: 'primary', color: '#00B900', action: { type: 'uri', label: 'โทรศัพท์', uri: 'tel:0970520228' } },
                { type: 'button', style: 'secondary', action: { type: 'uri', label: 'เว็บไซต์', uri: 'https://cloud2.cbh.moph.go.th:8443/cbhweb/' } }
              ]
            }
          }
        };
        await lineClient().replyMessage(event.replyToken, flexMessage);
      }

      // 2. 🤖 ระบบตอบคำถามอัตโนมัติจากฐานข้อมูล QA_ENTRIES
      if (
        event.type === 'message' &&
        event.message.type === 'text' &&
        event.message.text !== 'ติดต่อเจ้าหน้าที่'
      ) {
                let qaEntry = findQaAnswer(event.message.text);

        // ไม่ตรงเป๊ะ -> ให้ Dialogflow หาความหมายใกล้เคียง
        if (!qaEntry) {
          try {
            qaEntry = await detectQaIntent(event.message.text, event.source && event.source.userId);
          } catch (dfErr) {
            console.error("Dialogflow error:", dfErr.message);
          }
        }

        if (qaEntry) {
          await replyQaAnswer(event.replyToken, qaEntry);
        } else {
          console.log('Unanswered:', event.source.userId, event.message.text);
        }
      }

      // 3. การส่งภาพถ่ายเพื่อวิเคราะห์แผล
      if (event.type === 'message' && event.message.type === 'image') {
        const lineUserId = event.source.userId;
        const messageId = event.message.id;
        const stream = await lineClient().getMessageContent(messageId);
        const bucket = admin.storage().bucket();
        const fileName = `wound_history/${lineUserId}_${Date.now()}.jpg`;
        const fileUpload = bucket.file(fileName);
        const streamUpload = fileUpload.createWriteStream({ metadata: { contentType: 'image/jpeg' } });
        stream.pipe(streamUpload);
        await new Promise((resolve, reject) => {
          streamUpload.on('error', reject);
          streamUpload.on('finish', resolve);
        });

        const imageBuffer = (await fileUpload.download())[0];
        const analysisRef = admin.firestore().collection('image_analyses').doc();

        const baseData = {
          patientUserId: lineUserId,
          storagePath: fileName,
          predictionClass: null,
          predictionConfidence: null,
          predictionProbabilities: null,
          finalLevel: null,
          doctorExplanation: null,
          recommendation: null,
          status: "pending_ai",
          submittedAt: admin.firestore.FieldValue.serverTimestamp(),
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        await analysisRef.set(baseData);

        try {
          const result = await analyzeImage(imageBuffer);

          if (result.status === "rejected") {
            // ❌ ภาพไม่ผ่านด่านตรวจ (เบลอ/มืด/สว่างจ้า/เล็ก/ไม่ใช่ภาพแผล) -> ขอให้คนไข้ส่งใหม่
            // ยังเก็บรูปและข้อมูลไว้ เจ้าหน้าที่เปิดดูและตรวจเองได้ (กรณีระบบปฏิเสธผิด)
            await analysisRef.update({
              status: "rejected",
              rejectReason: result.reason,
              imageQuality: result.quality,
              oodDistance: result.oodDistance,
              modelVersion: result.modelVersion,
              aiCheckedAt: admin.firestore.FieldValue.serverTimestamp()
            });
            await lineClient().replyMessage(event.replyToken, {
              type: 'text',
              text: IMAGE_REJECT_MESSAGES[result.reason] || IMAGE_REJECT_MESSAGES.not_colon
            });
            continue;
          }

          await analysisRef.update({
            predictionClass: result.level,
            predictionConfidence: result.confidence,
            predictionProbabilities: result.probabilities,
            imageQuality: result.quality,
            oodDistance: result.oodDistance,
            modelVersion: result.modelVersion,
            status: "pending_doctor",
            aiPredictedAt: admin.firestore.FieldValue.serverTimestamp()
          });

          await lineClient().replyMessage(event.replyToken, {
            type: 'text',
            text: 'ระบบได้รับภาพแล้วค่ะ และ AI ได้วิเคราะห์เบื้องต้นเรียบร้อยแล้ว ขณะนี้กำลังรอแพทย์ตรวจสอบและยืนยันผลค่ะ'
          });
        } catch (modelError) {
          console.error("AI prediction error:", modelError);
          await analysisRef.update({ status: "ai_error", aiError: modelError.message });
          await lineClient().replyMessage(event.replyToken, {
            type: 'text',
            text: 'ระบบได้รับภาพแล้วค่ะ แต่ยังไม่สามารถวิเคราะห์ภาพด้วย AI ได้ ขณะนี้กำลังรอเจ้าหน้าที่ตรวจสอบค่ะ'
          });
        }
      }
    } catch (error) {
      console.error('Error handling webhook event:', error);
      try {
        if (event.replyToken) await lineClient().replyMessage(event.replyToken, { type: 'text', text: 'ระบบได้รับข้อมูลแล้วค่ะ กรุณารอเจ้าหน้าที่ตรวจสอบ' });
      } catch (_) {}
    }
  }
  res.status(200).send('OK');
});

// 🔐 เข้าสู่ระบบเจ้าหน้าที่ -> คืน Firebase custom token (หน้าเว็บนำไป signInWithCustomToken)
// รหัสผ่านเดิมที่เป็นข้อความธรรมดา จะถูกแปลงเป็น hash อัตโนมัติเมื่อ login สำเร็จครั้งแรก
exports.medicalLogin = onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    try {
      const { username, password } = req.body || {};
      if (typeof username !== 'string' || typeof password !== 'string' || !username || !password ||
          username.length > 100 || password.length > 200) {
        return res.status(400).json({ success: false, error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
      }
      const db = admin.firestore();
      const FieldValue = admin.firestore.FieldValue;
      for (const coll of ['nurses', 'doctors']) {
        const snap = await db.collection(coll).where('username', '==', username).limit(1).get();
        if (snap.empty) continue;
        const docSnap = snap.docs[0];
        const d = docSnap.data();

        const lockedUntil = d.loginLockedUntil && d.loginLockedUntil.toMillis ? d.loginLockedUntil.toMillis() : 0;
        if (lockedUntil > Date.now()) {
          return res.status(429).json({ success: false, error: 'ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ 5 นาทีแล้วลองใหม่' });
        }

        const ok = d.passwordHash
          ? verifyPassword(password, d.passwordHash)
          : (typeof d.password === 'string' && safeEqualText(password, d.password));
        if (!ok) {
          const failed = (d.failedLoginCount || 0) + 1;
          await docSnap.ref.update(failed >= MAX_FAILED_LOGINS
            ? { failedLoginCount: 0, loginLockedUntil: admin.firestore.Timestamp.fromMillis(Date.now() + LOGIN_LOCK_MS) }
            : { failedLoginCount: failed });
          return res.status(401).json({ success: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
        }

        const update = { failedLoginCount: 0, loginLockedUntil: FieldValue.delete(), lastLoginAt: FieldValue.serverTimestamp() };
        if (!d.passwordHash) {                       // ย้ายรหัสผ่านเดิมไปเป็น hash
          update.passwordHash = hashPassword(password);
          update.password = FieldValue.delete();
        }
        await docSnap.ref.update(update);

        const role = coll === 'doctors' ? 'doctor' : (d.role || 'nurse');
        const staffName = d.name || username;
        const token = await admin.auth().createCustomToken(`staff_${coll}_${docSnap.id}`, { staff: true, role, staffName });
        return res.json({ success: true, role, name: staffName, token });
      }
      return res.status(401).json({ success: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    } catch (error) {
      console.error('medicalLogin error:', error);
      return res.status(500).json({ success: false, error: 'เข้าสู่ระบบไม่สำเร็จ' });
    }
  });
});

// 🔐 คนไข้: แลก LIFF ID token เป็น Firebase custom token (uid = LINE userId)
exports.liffAuth = onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    try {
      const { idToken } = req.body || {};
      if (typeof idToken !== 'string' || !idToken) {
        return res.status(400).json({ success: false, error: 'idToken is required' });
      }
      const r = await fetch('https://api.line.me/oauth2/v2.1/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ id_token: idToken, client_id: LIFF_CHANNEL_ID })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.sub) {
        return res.status(401).json({ success: false, code: 'invalid_id_token', error: data.error_description || 'invalid id token' });
      }
      const token = await admin.auth().createCustomToken(data.sub, { role: 'patient' });
      return res.json({ success: true, token, userId: data.sub });
    } catch (error) {
      console.error('liffAuth error:', error);
      return res.status(500).json({ success: false, error: 'ยืนยันตัวตนไม่สำเร็จ' });
    }
  });
});

exports.medicalPatients = onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    if (!(await requireStaff(req, res))) return;
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const usersSnap = await admin.firestore().collection('users').get();
      const patients = [];
      usersSnap.forEach((d) => {
        const u = d.data();
        const name = u.fullName || `${u.prefix || ''} ${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name || '';
        const hn = u.patientHN || u.hn || '';
        if (!search || String(hn).toLowerCase().includes(search) || String(name).toLowerCase().includes(search)) {
          patients.push({ id: d.id, userId: u.userId || d.id, patientHN: hn, fullName: name, ...u });
        }
      });
      patients.sort((a, b) => String(a.patientHN).localeCompare(String(b.patientHN)));
      return res.json({ success: true, patients });
    } catch (error) {
      console.error('medicalPatients error:', error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });
});

exports.medicalImages = onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    if (!(await requireStaff(req, res))) return;
    try {
      const patientUserId = String(req.query.patientUserId || '').trim();
      if (!patientUserId) return res.status(400).json({ success: false, error: 'patientUserId is required' });
      const snap = await admin.firestore().collection('image_analyses').where('patientUserId', '==', patientUserId).get();
      const images = [];
      snap.forEach((d) => images.push({ id: d.id, ...d.data() }));
      images.sort((a, b) => (b.submittedAt?.seconds || b.createdAt?.seconds || 0) - (a.submittedAt?.seconds || a.createdAt?.seconds || 0));
      for (const img of images) {
        img.imageUrl = img.storagePath ? await signedUrlFor(img.storagePath).catch(() => null) : null;
      }
      return res.json({ success: true, images });
    } catch (error) {
      console.error('medicalImages error:', error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });
});

// 🔐 ขอ Signed URL ของรูปตาม analysisId
// - ผู้ป่วย: ส่ง lineAccessToken (จาก liff.getAccessToken()) หรือ Firebase ID token จะได้เฉพาะรูปของตัวเอง
// - เจ้าหน้าที่: ต้องส่ง Firebase ID token ของเจ้าหน้าที่ (Authorization: Bearer ...)
exports.signImageUrls = onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    try {
      const { ids, lineAccessToken } = req.body || {};
      if (!Array.isArray(ids) || ids.length === 0) return res.json({ success: true, urls: {} });
      if (ids.length > 100) return res.status(400).json({ success: false, error: 'too many ids' });

      let ownerId = null;
      if (lineAccessToken) {
        const r = await fetch('https://api.line.me/v2/profile', {
          headers: { Authorization: `Bearer ${lineAccessToken}` }
        });
        if (!r.ok) return res.status(401).json({ success: false, error: 'Invalid LINE token' });
        ownerId = (await r.json()).userId;
      } else {
        // 🔐 ไม่มี LINE token -> ต้องเป็นผู้ใช้ที่ login แล้ว
        const user = await verifyFirebaseUser(req);
        if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
        if (user.staff !== true) ownerId = user.uid;
      }

      const db = admin.firestore();
      const snaps = await db.getAll(...ids.map((id) => db.collection('image_analyses').doc(String(id))));
      const urls = {};
      for (const snap of snaps) {
        if (!snap.exists) continue;
        const data = snap.data();
        if (ownerId && data.patientUserId !== ownerId) continue;
        if (!data.storagePath) continue;
        urls[snap.id] = await signedUrlFor(data.storagePath);
      }
      return res.json({ success: true, urls });
    } catch (error) {
      console.error('signImageUrls error:', error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });
});

exports.reviewImageAnalysis = onRequest({ secrets: [LINE_CHANNEL_ACCESS_TOKEN] }, (req, res) => {
  cors(req, res, async () => {
    if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    // 🔐 เฉพาะเจ้าหน้าที่ที่ login แล้ว และใช้ชื่อผู้ตรวจจาก token (แก้จากหน้าเว็บไม่ได้)
    const staff = await requireStaff(req, res);
    if (!staff) return;
    try {
      const {
        analysisId,
        finalLevel,
        doctorExplanation,
        recommendation
      } = req.body || {};
      const reviewerName = staff.staffName || 'แพทย์';
      const reviewerUserId = staff.uid;

      if (!analysisId || !finalLevel || !doctorExplanation || !recommendation) {
        return res.status(400).json({ success: false, error: 'กรุณากรอกผลยืนยัน คำอธิบาย และคำแนะนำให้ครบ' });
      }
      if (!CLASS_NAMES.includes(finalLevel)) {
        return res.status(400).json({ success: false, error: 'ระดับผลลัพธ์ไม่ถูกต้อง' });
      }

      const db = admin.firestore();
      const ref = db.collection('image_analyses').doc(analysisId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: 'ไม่พบรายการภาพ' });

      const data = snap.data();
      const aiLevel = data.predictionClass || null;
      const isCorrection = Boolean(aiLevel && aiLevel !== finalLevel);

      const update = {
        finalLevel,
        doctorExplanation,
        recommendation,
        status: 'reviewed',
        reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
        reviewedByName: reviewerName || 'แพทย์',
        reviewedByUserId: reviewerUserId || null,
        modelCorrect: aiLevel ? !isCorrection : null,
      };
      await ref.update(update);

      // เก็บเฉลยที่แพทย์แก้จาก AI ไว้เป็นชุดข้อมูลสำหรับ retraining
      if (isCorrection) {
        await db.collection('model_feedback').add({
          analysisId,
          storagePath: data.storagePath || null,
          patientUserId: data.patientUserId || null,
          aiPrediction: aiLevel,
          correctLevel: finalLevel,
          predictionConfidence: data.predictionConfidence || null,
          doctorExplanation,
          reviewerName: reviewerName || 'แพทย์',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          trainingReady: true,
          labelSource: 'doctor'
        });
      }

      const patientUserId = data.patientUserId;
      if (patientUserId) {
        const info = LEVEL_INFO[finalLevel] || LEVEL_INFO["Level 0"];

        // วันที่-เวลาของรูปที่ส่งเข้ามา ใส่ไว้กันคนไข้สับสนกรณีส่งรูปหลายครั้ง
        const submittedTs = data.submittedAt || data.createdAt;
        const submittedDateStr = submittedTs
          ? submittedTs.toDate().toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
          : 'ไม่ระบุเวลา';

        const bodyContents = [
          {
            type: 'text',
            text: '📋 ผลตรวจภาพทวารเทียม/แผล',
            weight: 'bold',
            size: 'lg',
            color: '#0f766e',
            wrap: true
          },
          {
            type: 'text',
            text: `จากรูปที่คุณส่งเมื่อ ${submittedDateStr}`,
            size: 'xs',
            color: '#94a3b8',
            margin: 'sm',
            wrap: true
          },
          { type: 'separator', margin: 'lg' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            backgroundColor: info.bgColor,
            cornerRadius: '8px',
            paddingAll: '12px',
            contents: [
              {
                type: 'text',
                text: `${info.emoji} ${info.label}`,
                weight: 'bold',
                size: 'md',
                color: info.color,
                wrap: true
              },
              {
                type: 'text',
                text: info.desc,
                size: 'sm',
                color: '#334155',
                wrap: true,
                margin: 'sm'
              }
            ]
          },
          { type: 'separator', margin: 'lg' },
          {
            type: 'text',
            text: 'คำอธิบายจากแพทย์',
            weight: 'bold',
            size: 'sm',
            color: '#0f766e',
            margin: 'lg'
          },
          {
            type: 'text',
            text: doctorExplanation,
            size: 'sm',
            color: '#475569',
            wrap: true,
            margin: 'xs'
          },
          {
            type: 'text',
            text: 'คำแนะนำสำหรับคุณ',
            weight: 'bold',
            size: 'sm',
            color: '#0f766e',
            margin: 'lg'
          },
          {
            type: 'text',
            text: recommendation,
            size: 'sm',
            color: '#475569',
            wrap: true,
            margin: 'xs'
          }
        ];

        if (isCorrection) {
          bodyContents.push({
            type: 'text',
            text: 'หมายเหตุ: แพทย์ได้ตรวจสอบและปรับผลจากการวิเคราะห์เบื้องต้นให้ละเอียดขึ้นแล้ว',
            size: 'xs',
            color: '#b45309',
            wrap: true,
            margin: 'lg'
          });
        }

        let heroUrl = null;
        if (data.storagePath) {
          try {
            heroUrl = await signedUrlFor(data.storagePath, 6 * 24 * 60 * 60 * 1000);
          } catch (e) {
            console.error('sign hero url error:', e);
          }
        }

        const flexMessage = {
          type: 'flex',
          altText: `ผลตรวจแผลของคุณ: ${info.label} (จากรูปที่ส่งเมื่อ ${submittedDateStr})`,
          contents: {
            type: 'bubble',
            hero: heroUrl
              ? { type: 'image', url: heroUrl, size: 'full', aspectRatio: '20:13', aspectMode: 'cover' }
              : undefined,
            body: {
              type: 'box',
              layout: 'vertical',
              contents: bodyContents
            },
            styles: {
              body: { backgroundColor: '#ffffff' }
            }
          }
        };

        await lineClient().pushMessage(patientUserId, flexMessage);
      }

      return res.status(200).json({ success: true, modelCorrect: aiLevel ? !isCorrection : null, status: 'reviewed' });
    } catch (error) {
      console.error('reviewImageAnalysis error:', error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });
});