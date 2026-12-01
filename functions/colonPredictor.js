'use strict';
/**
 * น้องโคลอน: ตรวจภาพ + ทำนายระดับด้วย onnxruntime-node
 * ลำดับ: ด่าน 1 คุณภาพภาพ -> ด่าน 2 ใช่ภาพที่ใช้ประเมินไหม -> ทำนาย Level
 *
 * ขั้นตอนเตรียมภาพเลียนแบบฝั่ง Python ตอนเทรนให้ได้ผลเหมือนกัน (ห้ามแก้):
 *   decode (ไม่หมุนตาม EXIF, ไม่แปลง ICC)  = PIL Image.open().convert('RGB')
 *   resizePIL (bilinear แบบ Pillow)          = Image.resize((256,256), BILINEAR)
 *   center crop 224 -> preprocessing (OpenCV) -> /255 -> normalize
 */
const fs = require('fs');
const path = require('path');
const ort = require('onnxruntime-node');
const sharp = require('sharp');

// ---------- OpenCV (WASM) ----------
let _cvPromise = null;
function getCv() {
  if (!_cvPromise) {
    _cvPromise = (async () => {
      let cv = require('@techstark/opencv-js');
      if (cv instanceof Promise) cv = await cv;
      else if (!cv.Mat) await new Promise((resolve) => { cv.onRuntimeInitialized = resolve; });
      return { cv }; // ห่อไว้ กัน await ไปเรียก cv.then
    })();
  }
  return _cvPromise.then((x) => x.cv);
}

// ---------- 1) decode ----------
async function decodeImage(buffer) {
  const { data, info } = await sharp(buffer, { ignoreIcc: true, failOn: 'error' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < width * height; i++, j += channels) {
    if (channels >= 3) { rgb[i * 3] = data[j]; rgb[i * 3 + 1] = data[j + 1]; rgb[i * 3 + 2] = data[j + 2]; }
    else { rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = data[j]; }   // ภาพขาวดำ -> RGB
  }
  return { data: rgb, width, height };
}

// ---------- 2) resize แบบเดียวกับ Pillow (BILINEAR + antialias, fixed-point 22 bit) ----------
const PRECISION_BITS = 22;
function pilCoeffs(inSize, outSize) {
  const scale = inSize / outSize;
  const filterscale = Math.max(scale, 1.0);
  const support = 1.0 * filterscale;
  const ss = 1.0 / filterscale;
  const bounds = [];
  const coeffs = [];
  for (let xx = 0; xx < outSize; xx++) {
    const center = (xx + 0.5) * scale;
    let xmin = Math.trunc(center - support + 0.5); if (xmin < 0) xmin = 0;
    let xmax = Math.trunc(center + support + 0.5); if (xmax > inSize) xmax = inSize;
    xmax -= xmin;
    const k = new Float64Array(xmax);
    let ww = 0;
    for (let x = 0; x < xmax; x++) {
      let t = (x + xmin - center + 0.5) * ss; if (t < 0) t = -t;
      const w = t < 1.0 ? 1.0 - t : 0.0;
      k[x] = w; ww += w;
    }
    const kk = new Int32Array(xmax);
    for (let x = 0; x < xmax; x++) {
      const v = ww !== 0 ? k[x] / ww : k[x];
      kk[x] = Math.trunc(v * (1 << PRECISION_BITS) + (v < 0 ? -0.5 : 0.5));
    }
    bounds.push([xmin, xmax]); coeffs.push(kk);
  }
  return { bounds, coeffs };
}
function clip8(v) {
  if (v >= 2 ** (PRECISION_BITS + 8)) return 255;
  if (v <= 0) return 0;
  return Math.floor(v / 2 ** PRECISION_BITS);
}
function resizePIL(img, outW, outH) {
  let { data, width, height } = img;
  if (outW !== width) {                                   // แนวนอนก่อน (เหมือน Pillow)
    const { bounds, coeffs } = pilCoeffs(width, outW);
    const out = new Uint8Array(outW * height * 3);
    for (let y = 0; y < height; y++) {
      for (let xx = 0; xx < outW; xx++) {
        const [xmin, n] = bounds[xx]; const k = coeffs[xx];
        let s0 = 2 ** (PRECISION_BITS - 1), s1 = s0, s2 = s0;
        for (let x = 0; x < n; x++) {
          const p = (y * width + xmin + x) * 3;
          s0 += data[p] * k[x]; s1 += data[p + 1] * k[x]; s2 += data[p + 2] * k[x];
        }
        const o = (y * outW + xx) * 3;
        out[o] = clip8(s0); out[o + 1] = clip8(s1); out[o + 2] = clip8(s2);
      }
    }
    data = out; width = outW;
  }
  if (outH !== height) {                                  // แล้วแนวตั้ง
    const { bounds, coeffs } = pilCoeffs(height, outH);
    const out = new Uint8Array(width * outH * 3);
    for (let yy = 0; yy < outH; yy++) {
      const [ymin, n] = bounds[yy]; const k = coeffs[yy];
      for (let x = 0; x < width; x++) {
        let s0 = 2 ** (PRECISION_BITS - 1), s1 = s0, s2 = s0;
        for (let y = 0; y < n; y++) {
          const p = ((ymin + y) * width + x) * 3;
          s0 += data[p] * k[y]; s1 += data[p + 1] * k[y]; s2 += data[p + 2] * k[y];
        }
        const o = (yy * width + x) * 3;
        out[o] = clip8(s0); out[o + 1] = clip8(s1); out[o + 2] = clip8(s2);
      }
    }
    data = out; height = outH;
  }
  return { data, width, height };
}

function centerCrop(img, size) {
  const top = Math.round((img.height - size) / 2), left = Math.round((img.width - size) / 2);
  const out = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    const src = ((top + y) * img.width + left) * 3;
    out.set(img.data.subarray(src, src + size * 3), y * size * 3);
  }
  return { data: out, width: size, height: size };
}

// ---------- 3) preprocessing (OpenCV ตัวเดียวกับ Python) ----------
// ((i/255)^0.8)*255 แล้วตัดเศษ — คำนวณจาก numpy ไว้แล้ว กันปัดเศษต่างกัน
const GAMMA_LUT = [0,3,5,7,9,10,12,14,15,17,19,20,22,23,25,26,27,29,30,31,33,34,35,37,38,39,41,42,43,44,46,47,48,49,50,52,53,54,55,56,57,59,60,61,62,63,64,65,67,68,69,70,71,72,73,74,75,76,77,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,132,133,134,135,136,137,138,139,140,141,142,143,144,145,145,146,147,148,149,150,151,152,153,154,155,156,156,157,158,159,160,161,162,163,164,165,165,166,167,168,169,170,171,172,172,173,174,175,176,177,178,179,180,180,181,182,183,184,185,186,186,187,188,189,190,191,192,192,193,194,195,196,197,198,198,199,200,201,202,203,204,204,205,206,207,208,209,209,210,211,212,213,214,214,215,216,217,218,219,219,220,221,222,223,224,224,225,226,227,228,229,229,230,231,232,233,233,234,235,236,237,238,238,239,240,241,242,242,243,244,245,246,246,247,248,249,250,250,251,252,253,254,255];

function toMat(cv, img) { return cv.matFromArray(img.height, img.width, cv.CV_8UC3, img.data); }
function fromMat(m) { return { data: new Uint8Array(m.data), width: m.cols, height: m.rows }; }

function gray(cv, rgbMat) { const g = new cv.Mat(); cv.cvtColor(rgbMat, g, cv.COLOR_RGB2GRAY); return g; }

/** abs(Laplacian) แล้วแปลงเป็น uint8 แบบ numpy (ค่าเกิน 255 วนรอบ ไม่ใช่ตัดที่ 255) */
function laplacianAbsU8(cv, g) {
  const lap = new cv.Mat(); cv.Laplacian(g, lap, cv.CV_64F);
  const src = lap.data64F; const out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = Math.trunc(Math.abs(src[i])) & 255;
  lap.delete();
  return cv.matFromArray(g.rows, g.cols, cv.CV_8UC1, out);
}
function claheMat(cv, m1) {
  const clahe = new cv.CLAHE(2.0, new cv.Size(8, 8)); const dst = new cv.Mat();
  clahe.apply(m1, dst); clahe.delete(); return dst;
}

const PRE = {
  Original: null,
  Median(cv, src) { const d = new cv.Mat(); cv.medianBlur(src, d, 5); return d; },
  CLAHE(cv, src) {
    const lab = new cv.Mat(); cv.cvtColor(src, lab, cv.COLOR_RGB2Lab);
    const ch = new cv.MatVector(); cv.split(lab, ch);
    const l2 = claheMat(cv, ch.get(0));
    const merged = new cv.MatVector(); merged.push_back(l2); merged.push_back(ch.get(1)); merged.push_back(ch.get(2));
    const lab2 = new cv.Mat(); cv.merge(merged, lab2);
    const d = new cv.Mat(); cv.cvtColor(lab2, d, cv.COLOR_Lab2RGB);
    [lab, l2, lab2].forEach((m) => m.delete()); ch.delete(); merged.delete();
    return d;
  },
  Laplacian(cv, src) {
    const g = gray(cv, src); const lap = laplacianAbsU8(cv, g);
    const lap3 = new cv.Mat(); cv.cvtColor(lap, lap3, cv.COLOR_GRAY2RGB);
    const d = new cv.Mat(); cv.addWeighted(src, 1.5, lap3, -0.5, 0, d);
    [g, lap, lap3].forEach((m) => m.delete());
    return d;
  },
  Gamma(cv, src) {
    const out = new Uint8Array(src.data.length);
    for (let i = 0; i < out.length; i++) out[i] = GAMMA_LUT[src.data[i]];
    return cv.matFromArray(src.rows, src.cols, cv.CV_8UC3, out);
  },
  Unsharp(cv, src) {
    const blur = new cv.Mat(); cv.GaussianBlur(src, blur, new cv.Size(0, 0), 2.0);
    const d = new cv.Mat(); cv.addWeighted(src, 2.0, blur, -1.0, 0, d); blur.delete(); return d;
  },
  Bilateral(cv, src) { const d = new cv.Mat(); cv.bilateralFilter(src, d, 9, 75, 75); return d; },
  Fusion3ch(cv, src) {
    const g = gray(cv, src);
    const c1 = claheMat(cv, g);
    const sharp3 = PRE.Laplacian(cv, src); const c2 = gray(cv, sharp3);
    const c3 = new cv.Mat(); cv.medianBlur(g, c3, 5);
    const v = new cv.MatVector(); v.push_back(c1); v.push_back(c2); v.push_back(c3);
    const d = new cv.Mat(); cv.merge(v, d);
    [g, c1, sharp3, c2, c3].forEach((m) => m.delete()); v.delete();
    return d;
  },
};
const LEGACY_PRE = { normal: 'Original', median: 'Median', clahe: 'CLAHE', laplacian: 'Laplacian' };

async function applyPre(img, spec) {
  const cv = await getCv();
  let mat = toMat(cv, img);
  for (const name of spec.split('+')) {
    if (!(name in PRE)) throw new Error(`unknown preprocessing: ${name}`);
    if (PRE[name] === null) continue;
    const next = PRE[name](cv, mat); mat.delete(); mat = next;
  }
  const out = fromMat(mat); mat.delete();
  return out;
}

// ---------- utils ----------
function softmax(logits, n, c) {
  const out = new Float64Array(c);                       // เฉลี่ยข้าม n แถว (TTA)
  for (let r = 0; r < n; r++) {
    let mx = -Infinity; for (let j = 0; j < c; j++) mx = Math.max(mx, logits[r * c + j]);
    let s = 0; const e = new Float64Array(c);
    for (let j = 0; j < c; j++) { e[j] = Math.exp(logits[r * c + j] - mx); s += e[j]; }
    for (let j = 0; j < c; j++) out[j] += e[j] / s / n;
  }
  return out;
}

class ColonPredictor {
  /** โหลดโมเดลจากโฟลเดอร์ model (มี model_metadata.json) */
  static async load(modelDir) {
    const p = new ColonPredictor();
    const metaPath = path.join(modelDir, 'model_metadata.json');
    let meta;
    if (fs.existsSync(metaPath)) {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } else {                                               // มีแค่ best_model.onnx (ยังไม่ได้รัน notebook Stage H)
      console.warn('[ColonPredictor] ไม่พบ model_metadata.json -> ใช้ best_model.onnx แบบไม่มี preprocessing และไม่มีด่านตรวจภาพ');
      meta = { class_names: ['Level 0', 'Level 1', 'Level 2'], preprocess_type: 'normal', model_name_key: 'best_model.onnx' };
    }
    if (!meta.members) {                                   // metadata รูปแบบเดิม (best_model.onnx + preprocess_type)
      meta = {
        class_names: meta.class_names, model_version: meta.model_name_key || 'v1',
        input: { resize: [256, 256], center_crop: 224, mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] },
        members: [{ onnx: 'best_model.onnx', pre: LEGACY_PRE[meta.preprocess_type || 'normal'], tta: false }],
      };
    }
    p.classNames = meta.class_names;
    p.modelVersion = meta.model_version || 'unknown';
    p.input = meta.input;
    p.members = [];
    for (const m of meta.members) {
      const session = await ort.InferenceSession.create(path.join(modelDir, m.onnx));
      const specs = m.pre.startsWith('Mix:') ? m.pre.slice(4).split(',') : [m.pre];
      p.members.push({ session, inName: session.inputNames[0], outNames: session.outputNames,
        specs, tta: !!m.tta, hasFeat: session.outputNames.includes('features') });
    }
    const gates = meta.gates || {};
    p.quality = gates.quality || null;                     // null = ไม่ตรวจด่าน 1
    p.ood = null;                                          // null = ไม่ตรวจด่าน 2 (เช่น โมเดลเก่า)
    if (gates.ood && p.members[gates.ood.member] && p.members[gates.ood.member].hasFeat) {
      const buf = fs.readFileSync(path.join(modelDir, gates.ood.bank));
      const bank = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      p.ood = { ...gates.ood, bank, n: gates.ood.bank_shape[0], d: gates.ood.bank_shape[1] };
    }
    await getCv();
    return p;
  }

  async _tensor(img256, spec) {
    const cropped = centerCrop(img256, this.input.center_crop);
    const pre = await applyPre(cropped, spec);
    const S = this.input.center_crop, HW = S * S;
    const x = new Float32Array(3 * HW);
    const f = Math.fround;
    for (let c = 0; c < 3; c++) {
      const m = f(this.input.mean[c]), s = f(this.input.std[c]);
      for (let i = 0; i < HW; i++) x[c * HW + i] = f(f(f(pre.data[i * 3 + c] / 255) - m) / s);
    }
    return x;
  }

  static _flips(x, S) {                                    // [เดิม, flip ซ้าย-ขวา, flip บน-ล่าง]
    const HW = S * S, out = new Float32Array(3 * x.length);
    out.set(x, 0);
    for (let c = 0; c < 3; c++) for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const v = x[c * HW + y * S + xx];
      out[x.length + c * HW + y * S + (S - 1 - xx)] = v;
      out[2 * x.length + c * HW + (S - 1 - y) * S + xx] = v;
    }
    return out;
  }

  qualityMetrics(img, img256) {
    return getCv().then((cv) => {
      const m = toMat(cv, img256); const g = gray(cv, m);
      const lap = new cv.Mat(); cv.Laplacian(g, lap, cv.CV_64F);
      const L = lap.data64F; let mean = 0; for (let i = 0; i < L.length; i++) mean += L[i]; mean /= L.length;
      let v = 0; for (let i = 0; i < L.length; i++) v += (L[i] - mean) ** 2; v /= L.length;
      let b = 0; const G = g.data; for (let i = 0; i < G.length; i++) b += G[i]; b /= G.length;
      [m, g, lap].forEach((x) => x.delete());
      return { width: img.width, height: img.height, blur: v, brightness: b };
    });
  }

  checkQuality(q) {
    const t = this.quality;
    if (!t) return null;
    if (Math.min(q.width, q.height) < t.min_side) return 'too_small';
    if (q.brightness < t.brightness_min) return 'too_dark';
    if (q.brightness > t.brightness_max) return 'too_bright';
    if (q.blur < t.blur_min) return 'blurry';
    return null;
  }

  async _run(img256) {
    const S = this.input.center_crop, C = this.classNames.length;
    const probs = new Float64Array(C); let feat = null;
    for (let k = 0; k < this.members.length; k++) {
      const mem = this.members[k]; const p = new Float64Array(C);
      for (const spec of mem.specs) {
        let x = await this._tensor(img256, spec); let n = 1;
        if (mem.tta) { x = ColonPredictor._flips(x, S); n = 3; }
        const out = await mem.session.run({ [mem.inName]: new ort.Tensor('float32', x, [n, 3, S, S]) });
        const sm = softmax(out[mem.outNames[0]].data, n, C);
        for (let j = 0; j < C; j++) p[j] += sm[j] / mem.specs.length;
        if (this.ood && k === this.ood.member && spec === this.ood.pre && feat === null) {
          feat = out.features.data.slice(0, this.ood.d);    // feature ของภาพปกติ (ไม่ flip)
        }
      }
      for (let j = 0; j < C; j++) probs[j] += p[j] / this.members.length;
    }
    return { probs, feat };
  }

  oodDistance(feat) {
    let norm = 0; for (let i = 0; i < feat.length; i++) norm += feat[i] * feat[i];
    norm = Math.sqrt(norm) + 1e-8;
    const { bank, n, d } = this.ood; let best = -Infinity;
    for (let r = 0; r < n; r++) {
      let s = 0; const o = r * d; for (let i = 0; i < d; i++) s += bank[o + i] * feat[i];
      if (s > best) best = s;
    }
    return 1 - best / norm;
  }

  /**
   * ตรวจภาพ + ทำนาย
   * คืน { status: 'ok' | 'rejected', reason: null | too_small | too_dark | too_bright | blurry | not_colon,
   *       label, class_index, confidence, probs, quality, ood_distance, model_version }
   */
  async assess(buffer) {
    const img = await decodeImage(buffer);
    const img256 = resizePIL(img, this.input.resize[0], this.input.resize[1]);
    const out = { model_version: this.modelVersion, quality: await this.qualityMetrics(img, img256) };
    const reason = this.checkQuality(out.quality);
    // ภาพสว่างจ้า: ตรวจด่าน 2 ก่อน (screenshot / เอกสาร / รูปกราฟิก มักพื้นขาว จะได้บอกว่า "ไม่ใช่ภาพแผล" แทน)
    if (reason && reason !== 'too_bright') return { ...out, status: 'rejected', reason };
    const { probs, feat } = await this._run(img256);
    if (this.ood && feat) {
      out.ood_distance = this.oodDistance(feat);
      if (out.ood_distance > this.ood.threshold) return { ...out, status: 'rejected', reason: 'not_colon' };
    }
    if (reason) return { ...out, status: 'rejected', reason };
    let i = 0; for (let j = 1; j < probs.length; j++) if (probs[j] > probs[i]) i = j;
    const probsObj = {}; this.classNames.forEach((c, j) => { probsObj[c] = probs[j]; });
    return { ...out, status: 'ok', reason: null, label: this.classNames[i], class_index: i,
      confidence: probs[i], probs: probsObj };
  }

  /** ทำนายอย่างเดียว ไม่ผ่านด่านตรวจ */
  async predictProba(buffer) {
    const img = await decodeImage(buffer);
    return Array.from((await this._run(resizePIL(img, this.input.resize[0], this.input.resize[1]))).probs);
  }
}

module.exports = { ColonPredictor, decodeImage, resizePIL, centerCrop, applyPre };
