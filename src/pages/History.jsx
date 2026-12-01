import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, getDocs } from "firebase/firestore";
import liff from "@line/liff";
import { db } from "../firebase";
import { ensurePatientAuth } from "../authService";
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';

// ============================================================
// 🧮 การคิดคะแนน (ใช้ตรรกะเดียวกับหน้า History ฝั่งผู้ใช้)
//    คำนวณจากคำตอบจริงเทียบกับเฉลย ไม่ใช้ totalScore ที่บันทึกไว้
// ============================================================

/* เฉลยฟอร์ม 2 (แบบสอบถามความรู้ในการดูแลตนเอง) 30 ข้อ ตามเอกสารเฉลย */
const KNOWLEDGE_ANSWER_KEY = {
  q1: "ไม่ใช่", q2: "ใช่", q3: "ใช่", q4: "ใช่", q5: "ใช่",
  q6: "ใช่", q7: "ไม่ใช่", q8: "ใช่", q9: "ใช่", q10: "ไม่ใช่",
  q11: "ใช่", q12: "ไม่ใช่", q13: "ไม่ใช่", q14: "ใช่", q15: "ไม่ใช่",
  q16: "ใช่", q17: "ไม่ใช่", q18: "ไม่ใช่", q19: "ไม่ใช่", q20: "ไม่ใช่",
  q21: "ไม่ใช่", q22: "ใช่", q23: "ใช่", q24: "ไม่ใช่", q25: "ไม่ใช่",
  q26: "ใช่", q27: "ใช่", q28: "ไม่ใช่", q29: "ใช่", q30: "ใช่",
};
const FORM2_MAX_SCORE = 30;

/* ฟอร์ม 3: เกณฑ์ร้อยละ 70 และแยก 4 ด้าน */
const FORM3_PASS_PERCENT = 70;
const FORM3_QUESTION_COUNT = 32;
const FORM3_SECTIONS = [
  { id: "selfCare", title: "การดูแลตนเอง", start: 1, end: 9 },
  { id: "selfMonitoring", title: "การติดตามตนเอง", start: 10, end: 17 },
  { id: "selfManagement", title: "การจัดการตนเอง", start: 18, end: 22 },
  { id: "selfConfidence", title: "ความมั่นใจในการดูแลตนเอง", start: 23, end: 32 },
];

/* รองรับกรณีบันทึกคำตอบเป็นข้อความระดับแทนตัวเลข */
const FORM3_LABEL_SCORES = {
  "ไม่เลย": 1,
  "นานๆครั้ง": 2,
  "ปานกลาง": 3,
  "บ่อยๆ": 4,
  "สม่ำเสมอ": 5,
};

/* คำตอบอาจอยู่ใน record.answers หรือเป็นฟิลด์ระดับบนของ record */
const getRawAnswer = (record, questionId) =>
  record?.answers?.[questionId] ?? record?.[questionId];

/* รองรับคำตอบที่ถูกเก็บเป็น object */
const unwrapAnswer = (value) =>
  value && typeof value === "object"
    ? (value.selected ?? value.value ?? value.answer ?? value.score ?? "")
    : value;

/* ตัดช่องว่างทั้งหมดออก เพื่อให้ "ไม่ ใช่" / " ใช่ " เทียบได้ถูกต้อง */
const normalizeAnswerText = (value) => String(value ?? "").replace(/\s+/g, "").trim();

const hasAnyAnswer = (record, questionCount) => {
  for (let i = 1; i <= questionCount; i += 1) {
    const v = unwrapAnswer(getRawAnswer(record, `q${i}`));
    if (v !== undefined && v !== null && String(v).trim() !== "") return true;
  }
  return false;
};

/* คะแนนที่บันทึกไว้ (ใช้เฉพาะกรณีข้อมูลเก่าที่ไม่มีคำตอบรายข้อ) */
const getSavedScore = (record) => {
  if (!record) return 0;
  const candidates = [
    record.totalScore,
    record.score && typeof record.score === "object"
      ? (record.score.totalScore ?? record.score.score)
      : record.score,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (c !== undefined && c !== null && c !== "" && Number.isFinite(n)) return n;
  }
  return 0;
};

/* คำนวณคะแนนฟอร์ม 2 จากเฉลย 30 ข้อ (ตอบตรงเฉลย = 1 คะแนน) */
const calculateForm2Score = (record) => {
  if (!hasAnyAnswer(record, FORM2_MAX_SCORE)) {
    return { score: getSavedScore(record), maxScore: FORM2_MAX_SCORE };
  }

  let score = 0;
  Object.entries(KNOWLEDGE_ANSWER_KEY).forEach(([questionId, correctAnswer]) => {
    const userAnswer = unwrapAnswer(getRawAnswer(record, questionId));
    if (normalizeAnswerText(userAnswer) === normalizeAnswerText(correctAnswer)) {
      score += 1;
    }
  });

  return { score, maxScore: FORM2_MAX_SCORE };
};

/* แปลงคำตอบฟอร์ม 3 เป็นคะแนน 1-5 */
const getNumericAnswer = (value) => {
  value = unwrapAnswer(value);
  if (value === undefined || value === null || value === "") return 0;

  const n = Number(value);
  if (Number.isFinite(n)) return n >= 1 && n <= 5 ? n : 0;

  const text = normalizeAnswerText(value);
  if (FORM3_LABEL_SCORES[text]) return FORM3_LABEL_SCORES[text];

  // เช่น "5 สม่ำเสมอ" หรือ "(4) บ่อยๆ"
  const leading = text.match(/^\(?([1-5])\)?/);
  if (leading) return Number(leading[1]);

  // เช่น "สม่ำเสมอ (5)"
  const label = Object.keys(FORM3_LABEL_SCORES).find((k) => text.startsWith(k));
  return label ? FORM3_LABEL_SCORES[label] : 0;
};

/* คำนวณคะแนนฟอร์ม 3 รายด้าน + ภาพรวม คิดเป็นร้อยละ ตัดที่ 70% */
const calculateForm3Details = (record) => {
  const maxScore = FORM3_QUESTION_COUNT * 5;
  const answered = hasAnyAnswer(record, FORM3_QUESTION_COUNT);

  const sections = FORM3_SECTIONS.map((section) => {
    let score = 0;
    for (let i = section.start; i <= section.end; i += 1) {
      score += getNumericAnswer(getRawAnswer(record, `q${i}`));
    }
    const questionCount = section.end - section.start + 1;
    const sectionMax = questionCount * 5;
    const percentage = sectionMax ? (score / sectionMax) * 100 : 0;
    return {
      ...section,
      questionCount,
      score,
      maxScore: sectionMax,
      percentage,
      passed: percentage >= FORM3_PASS_PERCENT,
    };
  });

  const totalScore = answered
    ? sections.reduce((sum, item) => sum + item.score, 0)
    : getSavedScore(record);
  const percentage = maxScore ? (totalScore / maxScore) * 100 : 0;

  return {
    sections,
    hasAnswers: answered,
    totalScore,
    maxScore,
    percentage,
    passed: percentage >= FORM3_PASS_PERCENT,
  };
};

/* เวลาที่บันทึก (รองรับทั้ง seconds และ _seconds) */
const getRecordSeconds = (record) =>
  record?.createdAt?.seconds ?? record?.createdAt?._seconds ?? 0;

/* ดึงคะแนนรวมของฟอร์ม 3 (คงไว้เพื่อความเข้ากันได้) */
const getForm3Score = (record) => calculateForm3Details(record).totalScore;

const FORMS_QUESTIONS_CONFIG = {
  "1": {
    title: "แบบสอบถามข้อมูลส่วนบุคคล",
    questions: [
      { id: "q1", text: "1. เพศ", type: "radio", options: ["ชาย", "หญิง"] },
      { id: "q2", text: "2. อายุ", type: "text", placeholder: "ระบุอายุ..." },
      { id: "q3", text: "3. สถานภาพสมรส", type: "radio", options: ["โสด", "คู่", "หม้าย/หย่า/แยก"] },
      { id: "q4", text: "4. ระดับการศึกษา", type: "radio", options: ["ไม่ได้รับการศึกษา", "ประถมศึกษา", "มัธยมศึกษา", "ประกาศนียบัตรหรืออนุปริญญา", "ปริญญาตรี", "ปริญญาโทหรือสูงกว่า", "อื่นๆ"] },
      { id: "q5", text: "5. อาชีพ", type: "radio", options: ["ข้าราชการ/รัฐวิสาหกิจ", "ธุรกิจส่วนตัว/ค้าขาย", "เกษตรกรรม", "รับจ้าง/ลูกจ้าง", "เกษียณอายุราชการ", "ไม่ได้ประกอบอาชีพ", "อื่นๆ"] },
      { id: "q6", text: "6. รายได้เฉลี่ยของครอบครัวต่อเดือน", type: "text", placeholder: "ระบุรายได้..." },
      { id: "q7", text: "7. ความเพียงพอของรายได้", type: "radio", options: ["ไม่เพียงพอ", "เพียงพอแต่ไม่เหลือเก็บ", "เพียงพอและมีเงินเก็บ"] },
      { id: "q8", text: "8. สิทธิการรักษา", type: "radio", options: ["ประกันสุขภาพถ้วนหน้า (บัตรทอง)", "ประกันสังคม", "สวัสดิการข้าราชการ", "จ่ายเงินเอง", "ประกันชีวิต"] },
      { id: "q9", text: "9. ผู้ดูแล", type: "radio", options: ["บุตร", "บิดา/มารดา", "ไม่มีผู้ดูแล", "อื่นๆ"] },
      { id: "q10", text: "10. ท่านมีโรคประจำตัวหรือไม่ (เลือกได้มากกว่า 1 ข้อ)", type: "checkbox", options: ["ไม่มีโรคประจำตัว", "เบาหวาน", "ความดันโลหิตสูง", "ไขมันในเลือดสูง", "ไตเรื้อรัง", "โรคหัวใจ", "โรคถุงลมโป่งพอง", "อื่นๆ"] },
      { id: "q11", text: "11. ท่านเคยได้รับความรู้เกี่ยวกับการดูแลทวารเทียมมาก่อนหรือไม่", type: "conditional_radio", options: ["ไม่เคย", "เคย"], subOptions: ["แพทย์", "พยาบาล", "เอกสาร/แผ่นพับ/คู่มือ", "สื่อออนไลน์", "ญาติ/ผู้ดูแล", "อื่นๆ"] }
    ]
  },
  "2": {
    title: "แบบสอบถามความรู้ในการดูแลตนเอง",
    questions: [
      { id: "q1", text: "1. ภายหลังผ่าตัดทำทวารเทียม 8 สัปดาห์แรก ควรรับประทานผักที่มีใยอาหารสูง เช่น ผักบุ้ง บรอคโคลี กะหล่ำปลี ผักโขม เพื่อช่วยในการขับถ่าย" },
      { id: "q2", text: "2. ท่านควรรับประทานอาหารให้ตรงเวลา เพื่อให้มีการขับถ่ายอุจจาระเป็นเวลา" },
      { id: "q3", text: "3. ภายหลังผ่าตัดทำทวารเทียม 8 สัปดาห์แรก ท่านควรหลีกเลี่ยงการรับประทานผลไม้ เช่น สับปะรด ทับทิม ส้มโอ กีวี่ ลูกพรุน เป็นต้น เพราะจะส่งผลให้มีอาการท้องเสียได้ง่าย" },
      { id: "q4", text: "4. หากอุจจาระมีลักษณะเหลวเกินไป ท่านควรรับประทานกล้วย มันฝรั่ง เป็นต้น เพื่อช่วยให้อุจจาระเป็นก้อน" },
      { id: "q5", text: "5. อาหารทะเล กระเทียม หัวหอม หน่อไม้ฝรั่ง และถั่ว มักทำให้เกิดกลิ่นและแก๊ส" },
      { id: "q6", text: "6. หลังผ่าตัด ท่านสามารถทำงานได้ตามปกติ แต่ควรหลีกเลี่ยงการยกของที่มีน้ำหนักเกิน 5 กิโลกรัม เพราะอาจทำให้เกิดใส้เลื่อนรอบทวารเทียมได้" },
      { id: "q7", text: "7. ผู้ที่มีทวารเทียมใหม่ ไม่สามารถเดินทางไกลได้ เพราะส่งผลกระทบต่อทวารเทียม" },
      { id: "q8", text: "8. ก่อนนอนท่านควรทำความสะอาดถุงรองรับอุจจาระ หรือเทอุจจาระให้เรียบร้อย และไม่ควรนอนทับบริเวณทวารเทียม" },
      { id: "q9", text: "9. หลังผ่าตัด ท่านสามารถออกกำลังกายได้ตามปกติ ควรหลีกเลี่ยงการออกกำลังกายที่ต้องเกร็งกล้ามเนื้อหน้าท้องหรือเพิ่มแรงดันในช่องท้อง และกีฬาที่มีแรงกระแทกบริเวณหน้าท้อง" },
      { id: "q10", text: "10. ท่านสามารถแต่งกายได้ตามปกติ และสามารถคาดเข็มขัดบริเวณที่มีทวารเทียมได้" },
      { id: "q11", text: "11. หากไม่ต้องการให้บุคคลอื่นเห็นถุงรองรับอุจจาระ ท่านสามารถสวมใส่เสื้อผ้าที่หลวมเล็กน้อย มีจีบด้านหน้า หรือใช้ผ้าคลุมถุงรองรับอุจจาระ" },
      { id: "q12", text: "12. หลังผ่าตัดทำทวารเทียมมากกว่า 2 เดือน ท่านไม่สามารถมีเพศสัมพันธ์ได้ เพราะอาจทำให้อุจจาระไหลเปื้อนขณะมีเพศสัมพันธ์" },
      { id: "q13", text: "13. การรับประทานถั่ว กะหล่ำปลี หัวหอม และการดื่มเบียร์ ไม่สามารถทำให้เกิดแก๊สเพิ่มขึ้นได้" },
      { id: "q14", text: "14. เมื่อมีอุจจาระอยู่ในถุงประมาณ 1/3 ของถุง ท่านควรถ่ายเทอุจจาระออกจากถุง และทำความสะอาดบริเวณปลายถุงให้สะอาด เพื่อช่วยในการลดกลิ่น" },
      { id: "q15", text: "15. ท่านไม่สามารถอาบน้ำและล้างทำความสะอาดผิวหนังรอบทวารเทียมด้วยสบู่ได้ เพราะอาจทำให้น้ำไหลเข้าทวารเทียมได้" },
      { id: "q16", text: "16. หลังผ่าตัดในระยะแรกควรใช้ถุงรองรับอุจจาระแบบชิ้นเดียว เพื่อให้ง่ายต่อการสังเกตลักษณะของทวารเทียม" },
      { id: "q17", text: "17. เมื่อท่านใช้ชุดรองรับสิ่งขับถ่ายแบบสองชิ้น ท่านไม่สามารถถอดถุงออกมาทำความสะอาดได้ แต่ควรถอดทั้งชุดทิ้งแล้วเปลี่ยนใหม่" },
      { id: "q18", text: "18. หากท่านต้องการเปลี่ยนชุดอุปกรณ์รองรับสิ่งขับถ่าย ท่านสามารถใช้มือเพียงข้างเดียวดึงชุดอุปกรณ์ออกได้เลย" },
      { id: "q19", text: "19. ท่านควรเปลี่ยนชุดอุปกรณ์รองรับสิ่งขับถ่ายบ่อยๆ หรือควรเปลี่ยนทุกวัน เพื่อลดการสะสมของเชื้อโรค" },
      { id: "q20", text: "20. หลังผ่าตัด หากทวารเทียมมีลักษณะซีด และมีสีคล้ำลง ถือว่าเป็นภาวะปกติของลำไส้" },
      { id: "q21", text: "21. ขณะลอกแป้นออกจากทวารเทียม ท่านสังเกตเห็นเลือดออกที่ทวารเทียมภายหลังจากใช้ก๊อซชุบน้ำกดที่แผล 2 นาที เลือดหยุดไหล ท่านไม่ควรละเลยอาการดังกล่าว ควรรีบมาพบแพทย์ทันที" },
      { id: "q22", text: "22. การผ้ายืดรัดหน้าท้อง เมื่อทำกิจกรรมอย่างน้อย 1 ปีหลังผ่าตัด สามารถช่วยลดภาวะไส้เลื่อนรอบทวารเทียมได้" },
      { id: "q23", text: "23. หลังจากทำความสะอาดทวารเทียม ท่านสังเกตเห็นรอยต่อระหว่างผิวหนังและทวารเทียมเล็กน้อย ท่านควรใช้ผงโรยบริเวณรอยต่อและผิวรอบทวารเทียม แล้วใช้ครีมหรือกาวช่วยยึดติด ก่อนติดแป้นใหม่เข้ากับทวารเทียม" },
      { id: "q24", text: "24. ท่านรู้สึกว่ามีอุจจาระรั่วซึมออกจากแป้นเล็กน้อย ไม่จำเป็นต้องรีบเปลี่ยนชุดอุปกรณ์ เพราะเป็นการสิ้นเปลืองอุปกรณ์" },
      { id: "q25", text: "25. หากผิวหนังรอบทวารเทียมเกิดการระคายเคือง ท่านสามารถใช้แป้งเด็กโรยบริเวณผิวหนังที่เกิดการระคายเคืองแทนการใช้ผงสโตมาฮีซีฟพาวเดอร์ได้" },
      { id: "q26", text: "26. ท่านสังเกตเห็นว่ารูเปิดของทวารเทียมตีบแคบลง ทำให้อุจจาระมีขนาดเล็กลง ร่วมกับมีอาการปวดท้อง แสดงว่าท่านมีอาการของภาวะทวารเทียมตีบ ต้องรีบมาพบแพทย์" },
      { id: "q27", text: "27. หากท่านไอ หรือจามแรงๆ จนทำให้ลำไส้ยื่นออกจากทวารเทียม ท่านควรนอนหงายราบกับพื้น เพื่อลดแรงดันในช่องท้อง หากลำไส้ไม่หดกลับควรรีบมาพบแพทย์ทันที" },
      { id: "q28", text: "28. ชุดอุปกรณ์รองรับสิ่งขับถ่ายเป็นอุปกรณ์เฉพาะ ไม่สามารถหาซื้อได้จากร้านขายยา จำเป็นต้องมาเบิกที่โรงพยาบาลที่ทำการผ่าตัดเท่านั้น" },
      { id: "q29", text: "29. หากชุดอุปกรณ์รองรับสิ่งขับถ่ายไม่เพียงพอต่อการใช้งาน ท่านสามารถขอเบิกเพิ่มได้ที่แผนกผู้ป่วยนอก" },
      { id: "q30", text: "30. หากท่านพบปัญหาเกี่ยวกับการดูแลทวารเทียม ท่านสามารถขอคำปรึกษาผ่านทางไลน์แอพลิเคชันได้" }
    ]
  },
  "3": {
    title: "แบบสอบถามพฤติกรรมการดูแลตนเองของผู้ป่วยที่มีทวารเทียม",
    questions: [
      { id: "q1", text: "1. ท่านตรวจสอบแป้นทวารเทียมและถุงรองรับสิ่งให้ขับถ่ายเหมาะสมกับความต้องการของตนเอง" },
      { id: "q2", text: "2. ท่านตรวจสอบแป้นทวารเทียมและถุงรองรับสิ่งขับถ่ายให้อยู่ในสภาพดีก่อนใช้งาน" },
      { id: "q3", text: "3. ท่านเปลี่ยนแป้นทวารเทียมและถุงรองรับสิ่งขับถ่าย โดยทำการดึง/ลอกจากด้านบนลงล่าง" },
      { id: "q4", text: "4. ท่านทำความสะอาดผิวหนังบริเวณรอบๆ ทวารเทียมและทวารเทียม" },
      { id: "q5", text: "5. ท่านซับผิวหนังบริเวณรอบๆ ทวารเทียมและทวารเทียมให้แห้ง" },
      { id: "q6", text: "6. ท่านปรับขนาดของรูแป้นทวารเทียมให้พอเหมาะกับขนาดของทวารเทียม" },
      { id: "q7", text: "7. ท่านติดแป้นทวารเทียมกับทวารเทียม โดยเริ่มจากการนำแป้นทวารเทียมมาแปะที่ขอบล่างของทวารเทียม จากนั้นค่อยๆ ไล่ขึ้นมาจนถึงขอบบนของทวารเทียม" },
      { id: "q8", text: "8. ท่านเปลี่ยนแป้นทวารเทียมและถุงรองรับสิ่งขับถ่ายตามคำแนะนำ/เอกสารที่ได้รับ" },
      { id: "q9", text: "9. ท่านรับประทานอาหารและเครื่องดื่มตามคำแนะนำ/เอกสารที่ได้รับ" },
      { id: "q10", text: "10. ท่านเฝ้าระวังการรั่วซึมของอุจจาระจากแป้นทวารเทียมและถุงรองรับสิ่งขับถ่าย" },
      { id: "q11", text: "11. ท่านเฝ้าระวังปริมาณอุจจาระในถุงรองรับสิ่งขับถ่าย" },
      { id: "q12", text: "12. ท่านตรวจสอบสภาพ/ลักษณะของทวารเทียม" },
      { id: "q13", text: "13. ท่านตรวจสอบสภาพ/ลักษณะของผิวหนังรอบๆ ทวารเทียม" },
      { id: "q14", text: "14. ท่านสังเกตการเปลี่ยนแปลงของปริมาณและลักษณะของอุจจาระ" },
      { id: "q15", text: "15. ท่านติดตามผลกระทบของการรับประทานอาหารและเครื่องดื่มที่มีผลต่อลักษณะของอุจจาระ ว่ามีลักษณะเหลวเป็นน้ำหรือเป็นก้อนแข็ง" },
      { id: "q16", text: "16. ท่านติดตามน้ำหนักของตนเอง" },
      { id: "q17", text: "17. ท่านตรวจสอบให้แน่ใจว่าได้ปฏิบัติตามคำแนะนำ/เอกสารที่ได้รับ" },
      { id: "q18", text: "18. หากทวารเทียมและ/หรือผิวหนังบริเวณรอบๆทวารเทียมมีปัญหา ท่านจะทราบได้อย่างรวดเร็ว" },
      { id: "q19", text: "19. หากทวารเทียมและ/หรือผิวหนังบริเวณรอบๆทวารเทียมมีปัญหา ท่านจะเปลี่ยนแปลงการรับประทานอาหารและเครื่องดื่ม เพื่อลดและหยุดปัญหา" },
      { id: "q20", text: "20. หากทวารเทียมและ/หรือผิวหนังรอบๆ ทวารเทียมมีปัญหา ท่านจะเปลี่ยนวิธีการดูแล" },
      { id: "q21", text: "21. หากทวารเทียมและ/หรือผิวหนังรอบๆ ทวารเทียมมีปัญหา ท่านจะโทรศัพท์หาพยาบาลผู้เชี่ยวชาญ/พยาบาล/แพทย์ เพื่อขอคำแนะนำ" },
      { id: "q22", text: "22. หากทวารเทียมและ/หรือผิวหนังรอบๆทวารเทียมมีปัญหา ท่านจะปรึกษาปัญหากับพยาบาลผู้เชี่ยวชาญ/พยาบาล/แพทย์ ในการมาตามนัดครั้งต่อไป" },
      { id: "q23", text: "23. ท่านสามารถคงสภาพความสมบูรณ์ของทวารเทียมและผิวหนังบริเวณรอบทวารเทียมได้" },
      { id: "q24", text: "24. ท่านสามารถปฏิบัติตามคำแนะนำในการดูแลทวารเทียมได้อย่างถูกต้อง" },
      { id: "q25", text: "25. ท่านสามารถใช้คำแนะนำหรือเอกสารประกอบในการดูแลทวารเทียมได้ด้วยตนเองอย่างต่อเนื่อง แม้ในสถานการณ์ที่ยุ่งยากหรือไม่สะดวก" },
      { id: "q26", text: "26. ท่านสามารถตรวจพบลักษณะผิดปกติของทวารเทียมและผิวหนังบริเวณรอบทวารเทียมได้" },
      { id: "q27", text: "27. ท่านสามารถเฝ้าระวังและสังเกตการเปลี่ยนแปลงของทวารเทียมได้อย่างต่อเนื่อง" },
      { id: "q28", text: "28. ท่านสามารถทราบได้ว่ามีปัญหาเกิดขึ้นกับทวารเทียมหรือผิวหนังบริเวณรอบๆ ทวารเทียม" },
      { id: "q29", text: "29. ท่านสามารถประเมินผลกระทบของปัญหาที่เกิดขึ้นกับทวารเทียมหรือผิวหนังบริเวณรอบๆ ทวารเทียมได้" },
      { id: "q30", text: "30. ท่านสามารถแก้ปัญหาเบื้องต้นที่เกิดขึ้นกับทวารเทียมหรือผิวหนังบริเวณรอบๆ ทวารเทียมได้" },
      { id: "q31", text: "31. ท่านสามารถแก้ไขปัญหาที่เกิดขึ้นกับทวารเทียมหรือผิวหนังบริเวณรอบทวารเทียมได้ด้วยตนเอง แม้ปัญหานั้นจะมีความซับซ้อน" },
      { id: "q32", text: "32. ท่านสามารถประเมินและเลือกวิธีการดูแลหรือแก้ไขปัญหาที่เหมาะสมสำหรับทวารเทียมหรือผิวหนังบริเวณรอบทวารเทียมได้" }
    ]
  },
  "4": {
    title: "แบบประเมินภาวะแทรกซ้อนที่ผิวหนังรอบทวารเทียม",
    questions: [
      { id: "q1", text: "1. ขณะเปลี่ยนอุปกรณ์รองรับสิ่งขับถ่ายในปัจจุบัน ท่านมีแผลหรือรอยถลอกบริเวณรอบทวารเทียมหรือไม่", type: "radio", options: ["มี", "ไม่มี"] },
      { id: "q2", text: "2. ขณะเปลี่ยนชุดอุปกรณ์รองรับสิ่งขับถ่ายในปัจจุบัน ท่านมีเลือดออกจากผิวหนังรอบทวารเทียมหรือไม่", type: "radio", options: ["มี", "ไม่มี"] },
      { id: "q3", text: "3. หลังจากทำความสะอาดและซับผิวหนังรอบทวารเทียมจนแห้งแล้ว ท่านยังพบว่ามีน้ำซึมหรือเปียกชื้นบริเวณผิวหนังรอบทวารเทียม ขณะที่เปลี่ยนอุปกรณ์รองรับสิ่งขับถ่ายในปัจจุบันหรือไม่", type: "radio", options: ["มี", "ไม่มี"] },
      { id: "q4", text: "4. กรุณาให้คะแนนความคันบริเวณผิวหนังบริเวณรอบทวารเทียม (0 = ไม่มี, 10 = มากที่สุด)", type: "scale10" },
      { id: "q5", text: "5. กรุณาให้คะแนนความเจ็บปวดบริเวณผิวหนังรอบทวารเทียม (0 = ไม่มี, 10 = มากที่สุด)", type: "scale10" },
      { id: "q6", text: "6. กรุณาให้คะแนนความรู้สึกแสบร้อนบริเวณผิวหนังรอบทวารเทียม (0 = ไม่มี, 10 = มากที่สุด)", type: "scale10" }
    ]
  }
};

const styles = {
  pageBackground: {
    backgroundColor: "#f0fdf4",
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    fontFamily: "'Sarabun', sans-serif",
    padding: "20px 10px"
  },
  container: {
    width: "100%",
    maxWidth: "650px",
    boxSizing: "border-box"
  },
  backButton: {
    padding: "10px 16px",
    backgroundColor: "white",
    border: "1px solid #0f766e",
    color: "#0f766e",
    borderRadius: "20px",
    cursor: "pointer",
    marginBottom: "16px",
    fontSize: "14px",
    fontWeight: "bold",
    boxShadow: "0 2px 4px rgba(0,0,0,0.05)"
  },
  title: {
    textAlign: "center",
    color: "#0f766e",
    fontSize: "22px",
    marginBottom: "16px",
    fontWeight: "bold"
  },
  tabContainer: {
    display: "flex",
    gap: "6px",
    marginBottom: "16px",
    overflowX: "auto",
    paddingBottom: "6px"
  },
  tabBtn: (isActive) => ({
    padding: "8px 12px",
    backgroundColor: isActive ? "#0f766e" : "#ffffff",
    color: isActive ? "#ffffff" : "#0f766e",
    border: "1px solid #0f766e",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: "bold",
    cursor: "pointer",
    whiteSpace: "nowrap"
  }),
  mainCard: {
    backgroundColor: 'white',
    borderRadius: '16px',
    padding: '20px',
    boxShadow: '0 4px 12px rgba(5, 150, 105, 0.08)',
    border: '1px solid #a7f3d0',
    marginBottom: '20px'
  },
  sectionTitle: {
    fontSize: "16px",
    color: "#0f766e",
    marginTop: "0",
    marginBottom: "12px",
    fontWeight: "bold"
  },
  selectInput: {
    width: '100%',
    padding: '12px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '15px',
    fontFamily: "'Sarabun', sans-serif",
    marginBottom: '16px',
    backgroundColor: '#f8fafc',
    color: '#1e293b',
    cursor: 'pointer',
    outline: 'none'
  },
  dateHeader: {
    backgroundColor: '#f0fdf4',
    color: '#047857',
    fontSize: '14px',
    fontWeight: 'bold',
    marginBottom: '15px',
    padding: '12px',
    borderRadius: '8px',
    border: '1px solid #a7f3d0',
    lineHeight: '1.5'
  },
  questionItem: {
    backgroundColor: '#f8fafc',
    padding: '12px',
    borderRadius: '8px',
    marginBottom: '10px',
    border: '1px solid #e2e8f0'
  },
  questionText: {
    fontSize: '14px',
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: '4px'
  },
  answerText: {
    fontSize: '14px',
    color: '#0f766e',
    fontWeight: '500'
  },
  emptyState: {
    textAlign: 'center',
    backgroundColor: '#fff',
    padding: '30px',
    borderRadius: '12px',
    color: '#666',
    border: '1px solid #cbd5e1'
  },
  center: {
    textAlign: 'center',
    marginTop: '50px',
    fontSize: '18px',
    color: '#0f766e'
  },
  chartContainer: {
    width: '100%',
    height: '220px',
    marginBottom: '20px',
    backgroundColor: '#f8fafc',
    padding: '10px',
    borderRadius: '10px',
    border: '1px solid #e2e8f0'
  },
  form3OverallBox: {
    marginTop: "14px",
    padding: "18px",
    borderRadius: "14px",
    background: "#f0fdfa",
    border: "1px solid #99f6e4"
  },
  form3OverallHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "15px",
    flexWrap: "wrap"
  },
  form3OverallTitle: {
    fontSize: "16px",
    fontWeight: "700",
    color: "#115e59"
  },
  form3OverallScore: {
    marginTop: "4px",
    fontSize: "32px",
    fontWeight: "800",
    color: "#0f766e"
  },
  form3OverallFraction: {
    color: "#475569",
    fontSize: "14px"
  },
  form3Threshold: {
    marginTop: "10px",
    fontSize: "13px",
    color: "#64748b"
  },
  form3StatusBadge: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "700",
    whiteSpace: "nowrap"
  },
  form3Passed: {
    background: "#dcfce7",
    color: "#166534"
  },
  form3Failed: {
    background: "#fee2e2",
    color: "#b91c1c"
  },
  form3SectionsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
    gap: "12px",
    marginTop: "14px"
  },
  form3SectionCard: {
    padding: "15px",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    background: "#ffffff"
  },
  form3SectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "8px"
  },
  form3SectionTitle: {
    fontSize: "14px",
    fontWeight: "700",
    color: "#334155"
  },
  form3SectionQuestions: {
    marginTop: "3px",
    fontSize: "12px",
    color: "#94a3b8"
  },
  form3SectionPercent: {
    marginTop: "12px",
    fontSize: "26px",
    fontWeight: "800",
    color: "#0f766e"
  },
  form3SectionFraction: {
    marginTop: "2px",
    fontSize: "13px",
    color: "#64748b"
  },
  form3ProgressBg: {
    height: "8px",
    marginTop: "10px",
    borderRadius: "999px",
    background: "#e2e8f0",
    overflow: "hidden"
  },
  form3ProgressFill: {
    height: "100%",
    borderRadius: "999px",
    background: "#0f766e",
    transition: "width 0.25s ease"
  },
  form3SectionThreshold: {
    marginTop: "7px",
    fontSize: "11px",
    color: "#94a3b8"
  },
};

const History = () => {
  const navigate = useNavigate();
  const [historyData, setHistoryData] = useState([]);
  const [activeTab, setActiveTab] = useState("1");
  const [selectedRecordId, setSelectedRecordId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        await liff.init({ liffId: "2011162365-bAx1THHG" });

        if (window.location.search.includes('code=')) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        let targetUserId = "test_user_local";
        if (liff.isLoggedIn()) {
          const profile = await liff.getProfile();
          targetUserId = profile.userId;
          await ensurePatientAuth();   // 🔐 ยืนยันตัวตนกับ Firebase ก่อนอ่านข้อมูล
        }

        const q = query(collection(db, "ostomy_assessments"), where("userId", "==", targetUserId));
        const querySnapshot = await getDocs(q);
        const records = [];
        querySnapshot.forEach((doc) => {
          records.push({ id: doc.id, ...doc.data() });
        });

        records.sort((a, b) => getRecordSeconds(a) - getRecordSeconds(b)); // เรียงจากเก่าไปใหม่สำหรับทำกราฟเส้น

        setHistoryData(records);

        // ตั้งค่าฟอร์มเริ่มต้นที่มีข้อมูล
        const firstAvailable = ["1", "2", "3", "4"].find(formKey => 
          records.some(r => String(r.formType || "1") === formKey)
        );
        if (firstAvailable) {
          setActiveTab(firstAvailable);
          const filtered = records.filter(r => String(r.formType || "1") === firstAvailable);
          if (filtered.length > 0) {
            setSelectedRecordId(filtered[filtered.length - 1].id);
          }
        }

      } catch (err) {
        console.error("Error fetching history:", err);
        setError(`ไม่สามารถดึงข้อมูลประวัติได้ [${err?.code || "no-code"}]`);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  const filteredRecords = historyData.filter(r => String(r.formType || "1") === activeTab);

  /*
   * กราฟภาพรวมอยู่ด้านบนสุด
   * - ฟอร์ม 2: คำนวณจากเฉลย 30 ข้อโดยตรง
   * - ฟอร์ม 3: ใช้คะแนน totalScore/score ที่บันทึกไว้
   * - แสดงเป็น "คะแนน" ไม่ใช่ร้อยละ
   */
  const chartData = filteredRecords
    .slice()
    .sort((a, b) => getRecordSeconds(a) - getRecordSeconds(b))
    .map((r, index) => {
      let displayScore = 0;
      if (activeTab === "2") {
        displayScore = calculateForm2Score(r).score;
      } else if (activeTab === "3") {
        displayScore = Number(calculateForm3Details(r).percentage.toFixed(2));
      }

      return {
        name: `ครั้งที่ ${index + 1}`,
        score: displayScore,
        date: r.createdAt
          ? new Date(
              (r.createdAt.seconds || r.createdAt._seconds || 0) * 1000
            ).toLocaleDateString("th-TH")
          : "",
      };
    });

  const handleTabChange = (formType) => {
    setActiveTab(formType);
    const matched = historyData.filter(r => String(r.formType || "1") === formType);
    if (matched.length > 0) {
      setSelectedRecordId(matched[matched.length - 1].id);
    } else {
      setSelectedRecordId("");
    }
  };

  const selectedRecord = filteredRecords.find(r => r.id === selectedRecordId);

  const formatAnswerValue = (val) => {
    if (val === undefined || val === null || val === "") return "ไม่ได้ตอบ";
    if (typeof val === 'object') {
      let parts = [];
      if (val.selected) parts.push(val.selected);
      if (val.main) parts.push(`หลัก: ${val.main}`);
      if (val.sources && Array.isArray(val.sources)) parts.push(`แหล่งที่มา: ${val.sources.join(", ")}`);
      if (val.list && Array.isArray(val.list)) parts.push(val.list.join(", "));
      if (val.otherText) parts.push(`(ระบุ: ${val.otherText})`);
      if (val.otherSourceText) parts.push(`(ระบุแหล่งอื่นๆ: ${val.otherSourceText})`);
      if (val.isNone) parts.push("ไม่มีโรคประจำตัว / ไม่เคย");
      if (Array.isArray(val.selectedOptions) && val.selectedOptions.length > 0) {
        parts.push(val.selectedOptions.join(", "));
      }
      if (parts.length > 0) return parts.join(" ");

      const entries = Object.entries(val)
        .filter(([_, v]) => v !== "" && v !== false && v !== null && v !== undefined)
        .map(([k, v]) => (Array.isArray(v) ? v.join(', ') : String(v)));
      if (entries.length > 0) return entries.join(" - ");
      return "ไม่มีข้อมูลคำตอบ";
    }
    return String(val);
  };

  if (loading) return <div style={styles.pageBackground}><div style={styles.center}>กำลังโหลดข้อมูลประวัติ... ⏳</div></div>;
  if (error) return <div style={styles.pageBackground}><div style={styles.center}>{error}</div></div>;

  return (
    <div style={styles.pageBackground}>
      <div style={styles.container}>
        <button onClick={() => navigate('/form')} style={styles.backButton}>
          ⬅ กลับไปหน้าเลือกแบบประเมิน
        </button>
        <h2 style={styles.title}>ประวัติการทำแบบประเมินย้อนหลัง</h2>

        {/* ปุ่มแท็บเลือกชุดแบบประเมินทั้ง 4 ชุด */}
        <div style={styles.tabContainer}>
          <button style={styles.tabBtn(activeTab === "1")} onClick={() => handleTabChange("1")}>1. ข้อมูลส่วนบุคคล</button>
          <button style={styles.tabBtn(activeTab === "2")} onClick={() => handleTabChange("2")}>2. ความรู้ดูแลตนเอง</button>
          <button style={styles.tabBtn(activeTab === "3")} onClick={() => handleTabChange("3")}>3. พฤติกรรมดูแลตนเอง</button>
          <button style={styles.tabBtn(activeTab === "4")} onClick={() => handleTabChange("4")}>4. ภาวะแทรกซ้อนผิวหนัง</button>
        </div>

        {filteredRecords.length === 0 ? (
          <div style={styles.emptyState}>ยังไม่มีประวัติการทำแบบประเมินชุดนี้ครับ</div>
        ) : (
          <div style={styles.mainCard}>
            
            {/* 📈 แสดงกราฟและรายละเอียดภาพรวม (เฉพาะฟอร์ม 2 และ 3) ไว้ด้านบนสุดก่อนเลือกดูรายครั้ง */}
            {(activeTab === "2" || activeTab === "3") && chartData.length > 0 && (
              <div>
                <h3 style={styles.sectionTitle}>📈 กราฟแสดงภาพรวมคะแนนทุกครั้งที่ผ่านมา</h3>
                <div style={styles.chartContainer}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 15, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eaeaea" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        domain={activeTab === "3" ? [0, 100] : [0, FORM2_MAX_SCORE]}
                        tickFormatter={(value) => activeTab === "3" ? `${value}%` : value}
                      />
                      <Tooltip
                        formatter={(value) =>
                          activeTab === "3"
                            ? [`${Number(value).toFixed(2)}%`, "ร้อยละ"]
                            : [`${value} คะแนน`, "คะแนน"]
                        }
                      />
                      <Line type="monotone" dataKey="score" stroke="#0f766e" strokeWidth={3} activeDot={{ r: 7 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <h3 style={styles.sectionTitle}>🔎 เลือกดูรายการประวัติรายครั้ง</h3>
            
            {/* ดรอปดาวน์เลือกครั้งที่ต้องการดูรายละเอียด */}
            <select
              value={selectedRecordId}
              onChange={(e) => setSelectedRecordId(e.target.value)}
              style={styles.selectInput}
            >
              {filteredRecords.slice().reverse().map((record, index) => {
                const dateSeconds = record.createdAt?.seconds ?? record.createdAt?._seconds;
                const dateStr = dateSeconds
                  ? new Date(dateSeconds * 1000).toLocaleString('th-TH')
                  : 'ไม่ระบุ';
                const recordNumber = filteredRecords.length - index;
                return (
                  <option key={record.id} value={record.id}>
                    ครั้งที่ {recordNumber} ({dateStr})
                  </option>
                );
              })}
            </select>

            {/* แสดงรายละเอียดของครั้งที่ถูกเลือก */}
            {selectedRecord && (() => {
              const selectedDateSeconds =
                selectedRecord.createdAt?.seconds ?? selectedRecord.createdAt?._seconds;
              const dateStr = selectedDateSeconds
                ? new Date(selectedDateSeconds * 1000).toLocaleString('th-TH')
                : 'ไม่ระบุ';
              
              const configForm = FORMS_QUESTIONS_CONFIG[activeTab] || FORMS_QUESTIONS_CONFIG["1"];

              return (
                <div>
                  <div style={styles.dateHeader}>
                    <b>ชื่อแบบประเมิน:</b> {configForm.title}<br />
                    📅 วันเวลาที่ทำ: {dateStr}
                    
                    {/* ฟอร์ม 2: คำนวณคะแนนจากเฉลย 30 ข้อ
                        แต่ไม่แสดงเฉลยหรือบอกว่าข้อใดถูก/ผิด */}
                    {activeTab === "2" && (
                      <div style={{ marginTop: "8px", color: "#0f766e" }}>
                        ⭐ คะแนนรวม:{" "}
                        <b>{calculateForm2Score(selectedRecord).score}</b>{" "}
                        / {FORM2_MAX_SCORE} คะแนน
                      </div>
                    )}

                    {/* ฟอร์ม 3: แสดงภาพรวม + แยกรายด้าน โดยใช้เกณฑ์ร้อยละ 70 */}
                    {activeTab === "3" && (() => {
                      const form3 = calculateForm3Details(selectedRecord);
                      return (
                        <div style={{ marginTop: "14px" }}>
                          <div style={styles.form3OverallBox}>
                            <div style={styles.form3OverallHeader}>
                              <div>
                                <div style={styles.form3OverallTitle}>⭐ คะแนนภาพรวม</div>
                                <div style={styles.form3OverallScore}>
                                  {form3.percentage.toFixed(2)}%
                                </div>
                                <div style={styles.form3OverallFraction}>
                                  {form3.totalScore} / {form3.maxScore} คะแนน
                                </div>
                              </div>
                              <span style={{
                                ...styles.form3StatusBadge,
                                ...(form3.passed ? styles.form3Passed : styles.form3Failed)
                              }}>
                                {form3.passed ? "ผ่าน 70%" : "ต่ำกว่า 70%"}
                              </span>
                            </div>
                            <div style={styles.form3Threshold}>เกณฑ์ผ่าน: ร้อยละ 70</div>
                          </div>

                          <div style={styles.form3SectionsGrid}>
                            {form3.sections.map((section) => (
                              <div key={section.id} style={styles.form3SectionCard}>
                                <div style={styles.form3SectionHeader}>
                                  <div>
                                    <div style={styles.form3SectionTitle}>{section.title}</div>
                                    <div style={styles.form3SectionQuestions}>ข้อ {section.start}–{section.end}</div>
                                  </div>
                                  <span style={{
                                    ...styles.form3StatusBadge,
                                    ...(section.passed ? styles.form3Passed : styles.form3Failed)
                                  }}>
                                    {section.passed ? "ผ่าน" : "ต่ำกว่าเกณฑ์"}
                                  </span>
                                </div>
                                <div style={styles.form3SectionPercent}>{section.percentage.toFixed(2)}%</div>
                                <div style={styles.form3SectionFraction}>
                                  {section.score} / {section.maxScore} คะแนน
                                </div>
                                <div style={styles.form3ProgressBg}>
                                  <div style={{
                                    ...styles.form3ProgressFill,
                                    width: `${Math.min(Math.max(section.percentage, 0), 100)}%`
                                  }} />
                                </div>
                                <div style={styles.form3SectionThreshold}>เกณฑ์ผ่าน ≥ 70%</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    {configForm.questions.map((q) => {
                      const rawAns = selectedRecord.answers?.[q.id];
                      const safeAnsText = formatAnswerValue(rawAns);

                      return (
                        <div key={q.id} style={styles.questionItem}>
                          <div style={styles.questionText}>{q.text}</div>
                          <div style={styles.answerText}>คำตอบของคุณ: {safeAnsText}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};

export default History;