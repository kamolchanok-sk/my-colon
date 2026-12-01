const axios = require('axios');
const fs = require('fs');
const path = require('path');

// 🔐 ห้ามใส่ token ในโค้ด: ตั้งค่าตอนรัน เช่น (PowerShell)
//   $env:LINE_CHANNEL_ACCESS_TOKEN="..." ; node upload-menu.js
const CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
if (!CHANNEL_ACCESS_TOKEN) {
  console.error("กรุณาตั้งค่า LINE_CHANNEL_ACCESS_TOKEN ก่อนรัน");
  process.exit(1);
}

// ชื่อไฟล์รูปและ JSON ที่เตรียมไว้
const IMAGE_PATH = path.join(__dirname, 'pic.jpg'); 
const JSON_PATH = path.join(__dirname, 'patient.json');

async function createRichMenu() {
    try {
        // 1. อ่านไฟล์ JSON
        const richMenuObject = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));

        console.log("⏳ กำลังสร้าง Rich Menu...");
        
        // 2. ยิง API สร้าง Rich Menu
        const createRes = await axios.post(
            'https://api.line.me/v2/bot/richmenu',
            richMenuObject,
            {
                headers: {
                    'Authorization': `Bearer ${CHANNEL_ACCESS_TOKEN}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        const richMenuId = createRes.data.richMenuId;
        console.log(`✅ สร้างโครงร่างสำเร็จ! ID: ${richMenuId}`);

        // 3. อัปโหลดรูปภาพเข้าไปใน ID นั้น
        console.log("⏳ กำลังอัปโหลดรูปภาพ...");
        const imageBuffer = fs.readFileSync(IMAGE_PATH);
        
        await axios.post(
            `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`,
            imageBuffer,
            {
                headers: {
                    'Authorization': `Bearer ${CHANNEL_ACCESS_TOKEN}`,
                    'Content-Type': 'image/jpeg' // หรือ image/png ตามไฟล์รูป
                }
            }
        );

        console.log("---------------------------------------------------");
        console.log("🎉 เสร็จสมบูรณ์!");
        console.log("👉 Rich Menu ID ของคุณคือ:");
        console.log(richMenuId);
        console.log("---------------------------------------------------");
        console.log("⚠️ อย่าลืมเอา ID นี้ไปใส่ในโค้ด Cloud Function นะครับ");

    } catch (error) {
        console.error("❌ เกิดข้อผิดพลาด:", error.response ? error.response.data : error.message);
    }
}

createRichMenu();