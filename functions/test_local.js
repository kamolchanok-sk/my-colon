'use strict';
/**
 * ทดสอบน้องโคลอนกับไฟล์รูปในเครื่อง (ไม่ต้องต่อ LINE/Firebase)
 *   node test_local.js รูป1.jpg รูป2.jpg          (หรือใส่ชื่อโฟลเดอร์)
 *   node test_local.js --model ./model --json โฟลเดอร์รูป   (ผลแบบ JSON ใช้เทียบกับ Python)
 */
const fs = require('fs');
const path = require('path');
const { ColonPredictor } = require('./colonPredictor');

const args = process.argv.slice(2);
let modelDir = path.join(__dirname, 'model'); let asJson = false; const inputs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--model') modelDir = args[++i];
  else if (args[i] === '--json') asJson = true;
  else inputs.push(args[i]);
}
const files = inputs.flatMap((p) => (fs.statSync(p).isDirectory()
  ? fs.readdirSync(p).filter((f) => /\.(jpe?g|png|webp|bmp)$/i.test(f)).sort().map((f) => path.join(p, f)) : [p]));

(async () => {
  const pred = await ColonPredictor.load(modelDir);
  if (!asJson) console.log(`model_version: ${pred.modelVersion} | ด่านคุณภาพ: ${!!pred.quality} | ด่านภาพแปลกปลอม: ${!!pred.ood}`);
  const results = [];
  for (const f of files) {
    const buf = fs.readFileSync(f); const t = Date.now();
    const r = await pred.assess(buf); const ms = Date.now() - t;
    if (asJson) { results.push({ file: path.basename(f), ...r, raw_probs: await pred.predictProba(buf) }); continue; }
    if (r.status === 'ok') {
      console.log(`${f}: ${r.label} (${(r.confidence * 100).toFixed(1)}%) ood=${(r.ood_distance ?? 0).toFixed(4)} [${ms} ms]`);
    } else {
      console.log(`${f}: ❌ ปฏิเสธ (${r.reason}) blur=${r.quality.blur.toFixed(1)} brightness=${r.quality.brightness.toFixed(1)} ood=${r.ood_distance ?? '-'} [${ms} ms]`);
    }
  }
  if (asJson) process.stdout.write(JSON.stringify(results));
})().catch((e) => { console.error(e); process.exit(1); });
