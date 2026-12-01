
import React, { useState, useEffect } from "react";
import { collection, getDocs, query, where, doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { staffLogin, staffLogout, authFetch } from "../authService";
import { getStorage, ref, getDownloadURL } from "firebase/storage";
import * as XLSX from "xlsx"; // 📥 สำหรับส่งออกข้อมูลเป็นไฟล์ Excel
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";

// สาเหตุที่ระบบปฏิเสธภาพ (ตรงกับ rejectReason จาก functions/index.js)
const REJECT_REASON_TEXT = {
  blurry: "ภาพเบลอ",
  too_dark: "ภาพมืด",
  too_bright: "ภาพสว่างจ้า",
  too_small: "ภาพเล็กเกินไป",
  not_colon: "ไม่น่าใช่ภาพบริเวณแผล",
};

// ============================================================
// 📋 กำหนดชุดคำถามของแบบประเมินย่อยทั้ง 4 ฟอร์ม
// ============================================================

const FORMS_QUESTIONS_CONFIG = {
  "1": {
    title: "แบบสอบถามข้อมูลส่วนบุคคล",
    questions: [
      { id: "q1", text: "1. เพศ" },
      { id: "q2", text: "2. อายุ" },
      { id: "q3", text: "3. สถานภาพสมรส" },
      { id: "q4", text: "4. ระดับการศึกษา" },
      { id: "q5", text: "5. อาชีพ" },
      { id: "q6", text: "6. รายได้เฉลี่ยของครอบครัวต่อเดือน" },
      { id: "q7", text: "7. ความเพียงพอของรายได้" },
      { id: "q8", text: "8. สิทธิการรักษา" },
      { id: "q9", text: "9. ผู้ดูแล" },
      { id: "q10", text: "10. โรคประจำตัว" },
      { id: "q11", text: "11. ประวัติการรับความรู้" }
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
      { id: "q6", text: "6. หลังผ่าตัด ท่านสามารถทำงานได้ตามปกติ แต่ควรหลีกเลี่ยงการยกของที่มีน้ำหนักเกิน 5 กิโลกรัม เพราะอาจทำให้เกิดไส้เลื่อนรอบทวารเทียมได้" },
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
      { id: "q22", text: "22. การใช้ผ้ายืดรัดหน้าท้อง เมื่อทำกิจกรรมอย่างน้อย 1 ปีหลังผ่าตัด สามารถช่วยลดภาวะไส้เลื่อนรอบทวารเทียมได้" },
      { id: "q23", text: "23. หลังจากทำความสะอาดทวารเทียม ท่านสังเกตเห็นรอยต่อระหว่างผิวหนังและทวารเทียมเล็กน้อย ท่านควรใช้ผงโรยบริเวณรอยต่อและผิวรอบทวารเทียม แล้วใช้ครีมหรือกาวช่วยยึดติด ก่อนติดแป้นใหม่เข้ากับทวารเทียม" },
      { id: "q24", text: "24. ท่านรู้สึกว่ามีอุจจาระรั่วซึมออกจากแป้นเล็กน้อย ไม่จำเป็นต้องรีบเปลี่ยนชุดอุปกรณ์ เพราะเป็นการสิ้นเปลืองอุปกรณ์" },
      { id: "q25", text: "25. หากผิวหนังรอบทวารเทียมเกิดการระคายเคือง ท่านสามารถใช้แป้งเด็กโรยบริเวณผิวหนังที่เกิดการระคายเคืองแทนการใช้ผงสโตมาฮีซีฟพาวเดอร์ได้" },
      { id: "q26", text: "26. ท่านสังเกตเห็นว่ารูเปิดของทวารเทียมตีบแคบลง ทำให้อุจจาระมีขนาดเล็กลง ร่วมกับมีอาการปวดท้อง แสดงว่าท่านมีอาการของภาวะทวารเทียมตีบ ต้องรีบมาพบแพทย์" },
      { id: "q27", text: "27. หากท่านไอ หรือจามแรงๆ จนทำให้ลำไส้ยื่นออกจากทวารเทียม ท่านควรนอนหงายราบกับพื้น เพื่อลดแรงดันในช่องท้อง หากลำไส้ไม่หดกลับควรรีบมาพบแพทย์ทันที" },
      { id: "q28", text: "28. ชุดอุปกรณ์รองรับสิ่งขับถ่ายเป็นอุปกรณ์เฉพาะ ไม่สามารถหาซื้อได้จากร้านขายยา จำเป็นต้องมาเบิกที่โรงพยาบาลที่ทำการผ่าตัดเท่านั้น" },
      { id: "q29", text: "29. หากชุดอุปกรณ์รองรับสิ่งขับถ่ายไม่เพียงพอต่อการใช้งาน ท่านสามารถขอเบิกเพิ่มได้ที่แผนกผู้ป่วยนอก" },
      { id: "q30", text: "30. หากท่านพบปัญหาเกี่ยวกับการดูแลทวารเทียม ท่านสามารถขอคำปรึกษาผ่านทางไลน์แอปพลิเคชันได้" }
    ]
  },

  "3": {
    title: "แบบสอบถามพฤติกรรมการดูแลตนเองของผู้ป่วยที่มีทวารเทียม (OSCI)",
    questions: [
      { id: "q1", text: "1. ท่านตรวจสอบแป้นทวารเทียมและถุงรองรับสิ่งขับถ่ายเหมาะสมกับความต้องการของตนเอง" },
      { id: "q2", text: "2. ท่านตรวจสอบแป้นทวารเทียมและถุงรองรับสิ่งขับถ่ายให้อยู่ในสภาพดีก่อนใช้งาน" },
      { id: "q3", text: "3. ท่านเปลี่ยนแป้นทวารเทียมและถุงรองรับสิ่งขับถ่ายจากด้านบนลงล่าง" },
      { id: "q4", text: "4. ท่านทำความสะอาดผิวหนังบริเวณรอบทวารเทียมและตัวทวารเทียม" },
      { id: "q5", text: "5. ท่านซับผิวหนังรอบทวารเทียมให้แห้งอย่างเบามือทุกครั้งก่อนติดแป้นใหม่" },
      { id: "q6", text: "6. ท่านวัดขนาดของทวารเทียมก่อนที่จะตัดแป้นรองรับทุกครั้ง" },
      { id: "q7", text: "7. ท่านตัดแป้นรองรับให้มีขนาดพอดีกับฐานของทวารเทียม" },
      { id: "q8", text: "8. ท่านใช้อุปกรณ์ป้องกันผิวหนังหรือแผ่นปกป้องผิวหนังก่อนติดแป้นรองรับ" },
      { id: "q9", text: "9. ท่านกดแป้นรองรับให้แนบสนิทกับผิวหนังรอบทวารเทียมหลังติดตั้ง" },
      { id: "q10", text: "10. ท่านสังเกตลักษณะสีและสิ่งขับถ่ายจากทวารเทียมเป็นประจำ" },
      { id: "q11", text: "11. ท่านสังเกตอาการผิดปกติของผิวหนังรอบทวารเทียม" },
      { id: "q12", text: "12. ท่านชั่งน้ำหนักตัวและสังเกตปริมาณปัสสาวะเพื่อประเมินภาวะขาดน้ำ" },
      { id: "q13", text: "13. ท่านเลือกรับประทานอาหารที่ย่อยง่ายและเหมาะสม" },
      { id: "q14", text: "14. ท่านเคี้ยวอาหารให้ละเอียดก่อนกลืนเพื่อป้องกันการอุดตัน" },
      { id: "q15", text: "15. ท่านดื่มน้ำสะอาดในปริมาณที่เพียงพอในแต่ละวัน" },
      { id: "q16", text: "16. ท่านหลีกเลี่ยงอาหารที่ทำให้เกิดแก๊สหรือกลิ่นแรง" },
      { id: "q17", text: "17. ท่านระบายสิ่งขับถ่ายออกจากถุงเมื่อมีปริมาณเหมาะสม" },
      { id: "q18", text: "18. ท่านจัดเตรียมอุปกรณ์สำรองสำหรับเปลี่ยนถุงเมื่อต้องออกนอกบ้าน" },
      { id: "q19", text: "19. ท่านปรับเปลี่ยนเสื้อผ้าให้สวมใส่สบายไม่รัดบริเวณทวารเทียม" },
      { id: "q20", text: "20. ท่านกลับมาทำกิจวัตรประจำวันและเข้าสังคมตามความเหมาะสม" },
      { id: "q21", text: "21. ท่านปรึกษาพยาบาลเมื่อพบปัญหาในการดูแล" },
      { id: "q22", text: "22. ท่านเข้ารับการตรวจตามนัดหมายของแพทย์อย่างสม่ำเสมอ" },
      { id: "q23", text: "23. ท่านมั่นใจในการเลือกใช้อุปกรณ์รองรับสิ่งขับถ่าย" },
      { id: "q24", text: "24. ท่านมั่นใจในการเปลี่ยนชุดอุปกรณ์ด้วยตนเอง" },
      { id: "q25", text: "25. ท่านมั่นใจในการทำความสะอาดและดูแลผิวหนังรอบทวารเทียม" },
      { id: "q26", text: "26. ท่านมั่นใจในการเลือกรับประทานอาหารและจัดการระบบขับถ่าย" },
      { id: "q27", text: "27. ท่านมั่นใจในการป้องกันการรั่วซึมของสิ่งขับถ่าย" },
      { id: "q28", text: "28. ท่านสามารถทราบได้ว่ามีปัญหาเกิดขึ้นกับทวารเทียมหรือผิวหนังบริเวณรอบๆ ทวารเทียม" },
      { id: "q29", text: "29. ท่านสามารถประเมินผลกระทบของปัญหาที่เกิดขึ้นกับทวารเทียมหรือผิวหนังรอบๆ ทวารเทียมได้" },
      { id: "q30", text: "30. ท่านสามารถแก้ปัญหาเบื้องต้นที่เกิดขึ้นกับทวารเทียมหรือผิวหนังรอบๆ ทวารเทียมได้" },
      { id: "q31", text: "31. ท่านสามารถแก้ไขปัญหาที่เกิดขึ้นกับทวารเทียมหรือผิวหนังรอบๆ ทวารเทียมได้ด้วยตนเอง แม้ปัญหานั้นจะมีความซับซ้อน" },
      { id: "q32", text: "32. ท่านสามารถประเมินและเลือกวิธีการดูแลหรือแก้ไขปัญหาที่เหมาะสมสำหรับทวารเทียมหรือผิวหนังบริเวณรอบทวารเทียมได้" }
    ]
  },

  "4": {
    title: "แบบประเมินภาวะแทรกซ้อนที่ผิวหนังรอบทวารเทียม",
    questions: [
      { id: "q1", text: "1. มีอาการผื่นแดงหรือรอยแดงรอบทวารเทียม" },
      { id: "q2", text: "2. มีแผลเปื่อย แผลถลอก หรือผิวหนังหลุดลอก" },
      { id: "q3", text: "3. มีอาการบวม นูน หรือเกิดตุ่มหนองบริเวณรอบทวารเทียม" },
      { id: "q4", text: "4. ระดับความรู้สึกคันบริเวณผิวหนังรอบทวารเทียม (0-10)" },
      { id: "q5", text: "5. ระดับความรู้สึกเจ็บปวดหรือแสบร้อนรอบทวารเทียม (0-10)" },
      { id: "q6", text: "6. ระดับความรุนแรงของอาการระคายเคืองโดยรวม (0-10)" }
    ]
  }
};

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

/* คะแนนที่ใช้แสดงผล/กราฟ ให้ตรงกับหน้า History ฝั่งผู้ใช้
   - ฟอร์ม 2: คะแนนเต็ม 30
   - ฟอร์ม 3: ร้อยละ (ทศนิยม 2 ตำแหน่ง)
   - ฟอร์มอื่น: ใช้ totalScore ที่บันทึกไว้เหมือนเดิม */
const getChartScore = (record, formType) => {
  if (String(formType) === "2") return calculateForm2Score(record).score;
  if (String(formType) === "3") {
    return Number(calculateForm3Details(record).percentage.toFixed(2));
  }
  return record?.totalScore !== undefined ? Number(record.totalScore) : 0;
};

/* คะแนนรวม (ดิบ) สำหรับส่งออก Excel */
const getExportTotalScore = (record) => {
  const formType = String(record?.formType);
  if (formType === "2") return calculateForm2Score(record).score;
  if (formType === "3") return calculateForm3Details(record).totalScore;
  return record?.totalScore !== undefined ? Number(record.totalScore) : "";
};

// ============================================================
// 🎨 Styles
// ============================================================

const styles = {
  pageBackground: {
    backgroundColor: "#f0fdf4",
    minHeight: "100vh",
    fontFamily: "'Sarabun', 'Inter', sans-serif",
    padding: "20px 10px",
    boxSizing: "border-box"
  },

  container: {
    maxWidth: "950px",
    margin: "0 auto",
    backgroundColor: "#ffffff",
    borderRadius: "16px",
    boxShadow: "0 4px 15px rgba(0, 0, 0, 0.08)",
    overflow: "hidden",
    border: "1px solid #d1fae5"
  },

  headerBar: {
    backgroundColor: "#0f766e",
    color: "#ffffff",
    padding: "20px 24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center"
  },

  title: {
    margin: 0,
    fontSize: "20px",
    fontWeight: "600"
  },

  contentBody: {
    padding: "24px"
  },

  card: {
    backgroundColor: "#ffffff",
    borderRadius: "12px",
    border: "1px solid #e2e8f0",
    padding: "20px",
    marginBottom: "20px",
    boxShadow: "0 2px 4px rgba(0,0,0,0.02)"
  },

  input: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    fontSize: "14px",
    boxSizing: "border-box",
    outline: "none"
  },

  btn: {
    backgroundColor: "#0f766e",
    color: "#ffffff",
    border: "none",
    padding: "10px 20px",
    borderRadius: "8px",
    fontWeight: "600",
    cursor: "pointer",
    fontSize: "14px"
  },

  btnSecondary: {
    backgroundColor: "#64748b",
    color: "#ffffff",
    border: "none",
    padding: "8px 16px",
    borderRadius: "8px",
    fontWeight: "600",
    cursor: "pointer",
    fontSize: "13px"
  },

  tabContainer: {
    display: "flex",
    gap: "8px",
    marginBottom: "16px",
    flexWrap: "wrap"
  },

  tabBtn: (active) => ({
    padding: "8px 14px",
    borderRadius: "8px",
    border: "none",
    backgroundColor: active ? "#0f766e" : "#f1f5f9",
    color: active ? "#ffffff" : "#475569",
    fontWeight: "600",
    cursor: "pointer",
    fontSize: "13px"
  }),

  radioGroup: {
    display: "flex",
    gap: "20px",
    flexWrap: "wrap",
    marginTop: "6px"
  },

  radioLabel: {
    fontSize: "14px",
    color: "#334155",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "6px"
  },

  questionItem: {
    backgroundColor: "#f8fafc",
    padding: "12px",
    borderRadius: "8px",
    marginBottom: "10px",
    border: "1px solid #e2e8f0"
  },

  questionText: {
    fontSize: "14px",
    fontWeight: "600",
    color: "#1e293b",
    marginBottom: "4px"
  },

  answerText: {
    fontSize: "14px",
    color: "#0f766e",
    fontWeight: "500"
  }
};

// ============================================================
// Helper แปลงคำตอบ
// ============================================================

const formatAnswerValue = (val) => {
  if (val === null || val === undefined || val === "") {
    return "ไม่ได้ตอบ";
  }

  if (typeof val === "object") {
    if (val.isNone) {
      return "ไม่มี / ไม่เคย";
    }

    if (val.selected) {
      return val.selected + (val.otherText ? ` (${val.otherText})` : "");
    }

    if (Array.isArray(val.selectedOptions)) {
      if (val.selectedOptions.length === 0) {
        return "ไม่มี";
      }

      return val.selectedOptions.join(", ");
    }

    return val.label || val.name || val.value || JSON.stringify(val);
  }

  return String(val);
};

// ============================================================
// 📥 Helper สำหรับส่งออก Excel
// ============================================================

// ฟิลด์ที่ไม่ควรหลุดออกไปในไฟล์ Excel
const EXPORT_EXCLUDED_KEYS = ["password", "passwordhash", "token", "secret"];

const EXCEL_MAX_CELL_LENGTH = 32000; // Excel รับได้สูงสุด 32,767 ตัวอักษรต่อช่อง

// แปลงค่าจาก Firestore ให้เป็นค่าที่ใส่ในช่อง Excel ได้
const toCellValue = (val) => {
  if (val === null || val === undefined) return "";

  // Firestore Timestamp
  if (typeof val?.toDate === "function") {
    return val.toDate().toLocaleString("th-TH");
  }
  if (
    typeof val === "object" &&
    typeof val.seconds === "number" &&
    typeof val.nanoseconds === "number"
  ) {
    return new Date(val.seconds * 1000).toLocaleString("th-TH");
  }

  if (Array.isArray(val)) {
    return val.map((v) => toCellValue(v)).join(", ");
  }

  let out =
    typeof val === "object"
      ? formatAnswerValue(val)
      : typeof val === "number" || typeof val === "boolean"
      ? val
      : String(val);

  if (typeof out === "string" && out.length > EXCEL_MAX_CELL_LENGTH) {
    out = out.slice(0, EXCEL_MAX_CELL_LENGTH) + "…(ตัดทอน)";
  }

  return out;
};

const formatTimestamp = (ts) => {
  if (!ts) return "";
  if (typeof ts?.toDate === "function") return ts.toDate().toLocaleString("th-TH");
  if (typeof ts?.seconds === "number") {
    return new Date(ts.seconds * 1000).toLocaleString("th-TH");
  }
  return String(ts);
};

const getPatientNameForExport = (p) =>
  !p
    ? ""
    : p.fullName ||
      `${p.prefix || ""} ${p.firstName || ""} ${p.lastName || ""}`.trim() ||
      p.name ||
      "";

// แปลงเอกสารทั้งก้อนเป็นแถวเดียว (ตัดฟิลด์ที่อ่อนไหวออก)
const flattenDocForExport = (obj) => {
  const row = {};
  Object.entries(obj).forEach(([key, val]) => {
    const lower = key.toLowerCase();
    if (EXPORT_EXCLUDED_KEYS.some((k) => lower.includes(k))) return;
    row[key] = toCellValue(val);
  });
  return row;
};

// สร้าง worksheet จาก array ของ object (ถ้าไม่มีข้อมูลจะมีแค่หัวตาราง)
const buildSheet = (rows, preferredHeaders = []) => {
  const headerSet = new Set(preferredHeaders);
  rows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
  const headers = Array.from(headerSet);

  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows, { header: headers })
      : XLSX.utils.aoa_to_sheet([headers.length ? headers : ["ไม่มีข้อมูล"]]);

  ws["!cols"] = headers.map((h) => ({
    wch: Math.min(Math.max(String(h).length + 2, 12), 50)
  }));

  return ws;
};

// ============================================================
// 🖼️ โหลดรูปจาก Firebase Storage
// ============================================================

async function attachImageUrls(items) {
  if (!items || items.length === 0) {
    return [];
  }

  const storage = getStorage();

  const result = await Promise.all(
    items.map(async (item) => {
      if (!item.storagePath) {
        console.warn("ไม่มี storagePath:", item.id);

        return {
          ...item,
          imageUrl: null
        };
      }

      try {
        const imageRef = ref(storage, item.storagePath);
        const imageUrl = await getDownloadURL(imageRef);

        console.log("✅ โหลดรูปสำเร็จ:", {
          id: item.id,
          storagePath: item.storagePath
        });

        return {
          ...item,
          imageUrl
        };
      } catch (error) {
        console.error("❌ โหลดรูปไม่สำเร็จ:", {
          id: item.id,
          storagePath: item.storagePath,
          errorCode: error?.code,
          errorMessage: error?.message
        });

        return {
          ...item,
          imageUrl: null
        };
      }
    })
  );

  return result;
}

// ============================================================
// Main Component
// ============================================================

export default function MedTeam() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [nurseUser, setNurseUser] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // ผู้ป่วย
  const [patientsList, setPatientsList] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredPatients, setFilteredPatients] = useState([]);
  const [activePatient, setActivePatient] = useState(null);

  // แบบประเมิน
  const [patientAssessments, setPatientAssessments] = useState([]);
  const [activeFormTab, setActiveFormTab] = useState("1");
  // รอบประเมินที่เลือกดูใน dropdown ("all" = แสดงทุกครั้ง)
  const [selectedFormRecordKey, setSelectedFormRecordKey] = useState("all");

  // เปลี่ยนแท็บแบบประเมิน หรือเปลี่ยนผู้ป่วย → กลับไปแสดงทั้งหมด
  useEffect(() => {
    setSelectedFormRecordKey("all");
  }, [activeFormTab, activePatient, patientAssessments]);

  // Health Records
  const [healthRecordForm, setHealthRecordForm] = useState({
    operationType: "",
    stomaType: "",
    stomaCategory: "",
    lesionLocation: "",
    cancerStage: "",
    currentTreatment: ""
  });

  const [hasHealthRecord, setHasHealthRecord] = useState(false);
  const [isEditingHealth, setIsEditingHealth] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // AI
  const [imageAnalyses, setImageAnalyses] = useState([]);
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewLevel, setReviewLevel] = useState("Level 0");
  const [reviewExplanation, setReviewExplanation] = useState("");
  const [reviewRecommendation, setReviewRecommendation] = useState("");
  const [reviewerRole, setReviewerRole] = useState("แพทย์");

  // ภาพที่ยังไม่มี HN
  const [unassignedImages, setUnassignedImages] = useState([]);
  const [isLoadingUnassigned, setIsLoadingUnassigned] = useState(false);

  // 📥 สถานะการส่งออก Excel
  const [isExporting, setIsExporting] = useState(false);

  // ✏️ แก้ไขข้อมูลส่วนตัวผู้ป่วย
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // ============================================================
  // Login
  // ============================================================

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      // 🔐 ตรวจรหัสผ่านที่ Cloud Function (ไม่อ่านรหัสผ่านจาก Firestore ในหน้าเว็บแล้ว)
      const staff = await staffLogin(username, password);

      setIsLoggedIn(true);
      setPassword("");
      setNurseUser(staff.name || username);
      setReviewerRole(staff.role === "doctor" ? "แพทย์" : "พยาบาล");

      await fetchAllPatients();
    } catch (err) {
      console.error("Login error:", err);
      alert(err.message || "เกิดข้อผิดพลาดในการเข้าสู่ระบบ");
    }
  };

  // ============================================================
  // ดึงผู้ป่วยทั้งหมด
  // ============================================================

  const fetchAllPatients = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "users"));

      const list = [];
      const registeredUserIds = new Set();

      querySnapshot.forEach((docSnap) => {
        list.push({
          id: docSnap.id,
          ...docSnap.data()
        });

        registeredUserIds.add(docSnap.id);
      });

      setPatientsList(list);
      setFilteredPatients(list);

      await fetchUnassignedImages(registeredUserIds);
    } catch (err) {
      console.error("Error fetching patients:", err);
    }
  };

  // ============================================================
  // ดึงภาพที่ยังไม่มี user ใน users
  // ============================================================

  const fetchUnassignedImages = async (registeredUserIds) => {
    setIsLoadingUnassigned(true);

    try {
      let knownIds = registeredUserIds;

      if (!knownIds) {
        const usersSnap = await getDocs(collection(db, "users"));

        knownIds = new Set();

        usersSnap.forEach((d) => {
          knownIds.add(d.id);
        });
      }

      const analysesSnap = await getDocs(
        collection(db, "image_analyses")
      );

      const unassigned = [];

      analysesSnap.forEach((d) => {
        const data = d.data();

        if (
          data.patientUserId &&
          !knownIds.has(data.patientUserId)
        ) {
          unassigned.push({
            id: d.id,
            ...data
          });
        }
      });

      unassigned.sort((a, b) => {
        const ta =
          a.submittedAt?.seconds ||
          a.createdAt?.seconds ||
          0;

        const tb =
          b.submittedAt?.seconds ||
          b.createdAt?.seconds ||
          0;

        return tb - ta;
      });

      const withUrls = await attachImageUrls(unassigned);

      setUnassignedImages(withUrls);
    } catch (err) {
      console.error(
        "Error fetching unassigned images:",
        err
      );
    } finally {
      setIsLoadingUnassigned(false);
    }
  };

  // ============================================================
  // 📥 ส่งออกข้อมูลผู้ป่วยทั้งหมดเป็นไฟล์ Excel (ไฟล์เดียว หลายชีต)
  // ============================================================

  const handleExportExcel = async () => {
    if (isExporting) return;

    setIsExporting(true);

    try {
      // ดึงทีละ collection ถ้าตัวไหนอ่านไม่ได้ (เช่น ติด Security Rules) จะข้ามไป ไม่ทำให้ทั้งไฟล์ล้ม
      const failed = [];

      const fetchAll = async (name) => {
        try {
          const snap = await getDocs(collection(db, name));
          return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch (err) {
          console.error(`Export: อ่าน ${name} ไม่สำเร็จ`, err);
          failed.push(name);
          return [];
        }
      };

      const [users, healthRecords, assessments, images] = await Promise.all([
        fetchAll("users"),
        fetchAll("HealthRecords"),
        fetchAll("ostomy_assessments"),
        fetchAll("image_analyses")
      ]);

      // ตารางค้นหาผู้ป่วยจาก userId / HN
      const byUserId = {};
      const byHN = {};
      users.forEach((u) => {
        byUserId[u.id] = u;
        if (u.userId) byUserId[u.userId] = u;
        const hn = u.patientHN || u.hn;
        if (hn) byHN[hn] = u;
      });

      const findPatient = (rec) =>
        byUserId[rec.patientUserId] ||
        byUserId[rec.userId] ||
        byHN[rec.patientHN] ||
        byHN[rec.hn] ||
        null;

      const hnOf = (rec, p) => p?.patientHN || p?.hn || rec.patientHN || rec.hn || "";

      const wb = XLSX.utils.book_new();

      // ---------------- ชีต 1: ผู้ป่วย ----------------
      const patientRows = users.map((p) => ({
        HN: p.patientHN || p.hn || "",
        "ชื่อ-สกุล": getPatientNameForExport(p),
        "เบอร์โทร": p.phoneMobile || p.phone || p.tel || "",
        ...flattenDocForExport(p)
      }));
      patientRows.sort((a, b) => String(a.HN).localeCompare(String(b.HN)));
      XLSX.utils.book_append_sheet(
        wb,
        buildSheet(patientRows, ["HN", "ชื่อ-สกุล", "เบอร์โทร"]),
        "ผู้ป่วย"
      );

      // ---------------- ชีต 2: ข้อมูลสุขภาพ ----------------
      const healthRows = healthRecords.map((h) => {
        const p = byUserId[h.patientUserId] || byUserId[h.id] || byHN[h.patientHN];
        return {
          HN: hnOf(h, p),
          "ชื่อ-สกุล": getPatientNameForExport(p),
          "ชนิดการผ่าตัด": toCellValue(h.operationType),
          "ชนิดทวารเทียม": toCellValue(h.stomaType),
          "ประเภททวารเทียม": toCellValue(h.stomaCategory),
          "ตำแหน่งรอยโรค": toCellValue(h.lesionLocation),
          "ระยะมะเร็ง": toCellValue(h.cancerStage),
          "การรักษาปัจจุบัน": toCellValue(h.currentTreatment),
          "บันทึกเมื่อ": toCellValue(h.recordedAt),
          "บันทึกโดย": toCellValue(h.recordedByName)
        };
      });
      XLSX.utils.book_append_sheet(wb, buildSheet(healthRows), "ข้อมูลสุขภาพ");

      // ---------------- ชีต 3-6: แบบประเมินแต่ละฟอร์ม ----------------
      const sortedAssessments = [...assessments].sort((a, b) => {
        const hnA = hnOf(a, findPatient(a));
        const hnB = hnOf(b, findPatient(b));
        if (hnA !== hnB) return String(hnA).localeCompare(String(hnB));
        return (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0);
      });

      Object.entries(FORMS_QUESTIONS_CONFIG).forEach(([formId, config]) => {
        const rows = sortedAssessments
          .filter((rec) => String(rec.formType) === String(formId))
          .map((rec) => {
            const p = findPatient(rec);
            const row = {
              HN: hnOf(rec, p),
              "ชื่อ-สกุล": getPatientNameForExport(p),
              "วันที่ประเมิน": formatTimestamp(rec.createdAt),
              "คะแนนรวม": getExportTotalScore(rec)
            };
            config.questions.forEach((q) => {
              row[q.text] = formatAnswerValue(rec.answers?.[q.id] ?? rec[q.id]);
            });
            return row;
          });

        const headers = [
          "HN",
          "ชื่อ-สกุล",
          "วันที่ประเมิน",
          "คะแนนรวม",
          ...config.questions.map((q) => q.text)
        ];

        // ชื่อชีต Excel ยาวได้ไม่เกิน 31 ตัวอักษร จึงใช้ชื่อสั้น
        XLSX.utils.book_append_sheet(wb, buildSheet(rows, headers), `แบบประเมิน ${formId}`);
      });

      // แบบประเมินที่ formType ไม่ตรงกับ 4 ฟอร์มข้างบน (ถ้ามี) จะไม่หายไป
      const otherAssessments = sortedAssessments.filter(
        (rec) => !FORMS_QUESTIONS_CONFIG[String(rec.formType)]
      );
      if (otherAssessments.length > 0) {
        const rows = otherAssessments.map((rec) => {
          const p = findPatient(rec);
          return {
            HN: hnOf(rec, p),
            "ชื่อ-สกุล": getPatientNameForExport(p),
            ...flattenDocForExport(rec)
          };
        });
        XLSX.utils.book_append_sheet(wb, buildSheet(rows, ["HN", "ชื่อ-สกุล"]), "แบบประเมินอื่นๆ");
      }

      // ---------------- ชีต: ผลวิเคราะห์ภาพ AI ----------------
      const imageRows = [...images]
        .sort(
          (a, b) =>
            (a.submittedAt?.seconds || a.createdAt?.seconds || 0) -
            (b.submittedAt?.seconds || b.createdAt?.seconds || 0)
        )
        .map((img) => {
          const p = findPatient(img);
          return {
            HN: p ? hnOf(img, p) : hnOf(img, null) || "ยังไม่ลงทะเบียน",
            "ชื่อ-สกุล": getPatientNameForExport(p),
            "วันที่ส่งภาพ": formatTimestamp(img.submittedAt || img.createdAt),
            "ผลทำนาย AI": toCellValue(img.predictionClass),
            "ความมั่นใจ AI": toCellValue(img.predictionConfidence),
            "สถานะ": toCellValue(img.status),
            "สาเหตุที่ปฏิเสธภาพ":
              REJECT_REASON_TEXT[img.rejectReason] || toCellValue(img.rejectReason),
            "ผลยืนยันโดยแพทย์": toCellValue(img.finalLevel),
            "คำอธิบายแพทย์": toCellValue(img.doctorExplanation),
            "คำแนะนำ": toCellValue(img.recommendation),
            "ผู้ตรวจ": toCellValue(img.reviewerName),
            "ตำแหน่งผู้ตรวจ": toCellValue(img.reviewerRole),
            "ไฟล์ภาพ (Storage path)": toCellValue(img.storagePath),
            "userId": toCellValue(img.patientUserId)
          };
        });
      XLSX.utils.book_append_sheet(wb, buildSheet(imageRows), "ผลวิเคราะห์ภาพ AI");

      // ---------------- บันทึกไฟล์ ----------------
      const today = new Date();
      const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

      XLSX.writeFile(wb, `ข้อมูลผู้ป่วย_${dateStr}.xlsx`);

      if (failed.length > 0) {
        alert(
          `ดาวน์โหลดไฟล์แล้ว แต่ไม่สามารถอ่านข้อมูลบางส่วนได้: ${failed.join(", ")}\n(ตรวจสอบสิทธิ์การอ่านใน Firestore Security Rules)`
        );
      }
    } catch (err) {
      console.error("Export Excel error:", err);
      alert("เกิดข้อผิดพลาดในการส่งออกไฟล์ Excel");
    } finally {
      setIsExporting(false);
    }
  };

  // ============================================================
  // Search
  // ============================================================

  const handleSearchChange = (e) => {
    const val = e.target.value;

    setSearchTerm(val);

    if (!val.trim()) {
      setFilteredPatients(patientsList);
      return;
    }

    const lower = val.toLowerCase();

    const result = patientsList.filter((p) => {
      const hnField = (
        p.patientHN ||
        p.hn ||
        ""
      ).toLowerCase();

      const nameField = (
        p.fullName ||
        `${p.prefix || ""} ${p.firstName || ""} ${p.lastName || ""}`
      ).toLowerCase();

      return (
        hnField.includes(lower) ||
        nameField.includes(lower)
      );
    });

    setFilteredPatients(result);
  };

  // ============================================================
  // เลือกผู้ป่วย
  // ============================================================

  const handleSelectPatient = async (patient) => {
    setActivePatient(patient);

    const selectedHN =
      patient.patientHN ||
      patient.hn ||
      "";

    setSearchTerm(selectedHN);
    setFilteredPatients([]);
    setIsEditingHealth(false);
    setIsEditingProfile(false);

    try {
      const targetUserId =
        patient.userId ||
        patient.id;

      // --------------------------------------------------------
      // Health Records
      // --------------------------------------------------------

      const healthRef = doc(
        db,
        "HealthRecords",
        targetUserId
      );

      const healthSnap = await getDoc(healthRef);

      if (healthSnap.exists()) {
        const hData = healthSnap.data();

        setHealthRecordForm({
          operationType: hData.operationType || "",
          stomaType: hData.stomaType || "",
          stomaCategory: hData.stomaCategory || "",
          lesionLocation: hData.lesionLocation || "",
          cancerStage: hData.cancerStage || "",
          currentTreatment: hData.currentTreatment || ""
        });

        setHasHealthRecord(true);
      } else {
        setHealthRecordForm({
          operationType: "",
          stomaType: "",
          stomaCategory: "",
          lesionLocation: "",
          cancerStage: "",
          currentTreatment: ""
        });

        setHasHealthRecord(false);
      }

      // --------------------------------------------------------
      // 🖼️ ดึงภาพ AI
      // --------------------------------------------------------

      if (targetUserId) {
        const imageQuery = query(
          collection(db, "image_analyses"),
          where(
            "patientUserId",
            "==",
            targetUserId
          )
        );

        const imageSnap =
          await getDocs(imageQuery);

        const images = [];

        imageSnap.forEach((d) => {
          images.push({
            id: d.id,
            ...d.data()
          });
        });

        images.sort((a, b) => {
          const ta =
            a.submittedAt?.seconds ||
            a.createdAt?.seconds ||
            0;

          const tb =
            b.submittedAt?.seconds ||
            b.createdAt?.seconds ||
            0;

          return tb - ta;
        });

        console.log(
          "📷 image_analyses ที่พบ:",
          images
        );

        const imagesWithUrls =
          await attachImageUrls(images);

        console.log(
          "📷 image_analyses พร้อม URL:",
          imagesWithUrls
        );

        setImageAnalyses(
          imagesWithUrls
        );
      } else {
        setImageAnalyses([]);
      }

      // --------------------------------------------------------
      // แบบประเมิน
      // --------------------------------------------------------

      let records = [];

      if (selectedHN) {
        const qHN = query(
          collection(db, "ostomy_assessments"),
          where(
            "patientHN",
            "==",
            selectedHN
          )
        );

        const snapHN =
          await getDocs(qHN);

        snapHN.forEach((d) => {
          records.push({
            id: d.id,
            ...d.data()
          });
        });
      }

      if (
        records.length === 0 &&
        targetUserId
      ) {
        const qUser = query(
          collection(db, "ostomy_assessments"),
          where(
            "userId",
            "==",
            targetUserId
          )
        );

        const snapUser =
          await getDocs(qUser);

        snapUser.forEach((d) => {
          if (
            !records.some(
              (r) => r.id === d.id
            )
          ) {
            records.push({
              id: d.id,
              ...d.data()
            });
          }
        });
      }

      records.sort(
        (a, b) =>
          getRecordSeconds(b) -
          getRecordSeconds(a)
      );

      setPatientAssessments(records);

    } catch (err) {
      console.error(
        "Error fetching patient details:",
        err
      );
    }
  };

  // ============================================================
  // บันทึก Health Record
  // ============================================================

  const handleSaveHealthRecord = async (e) => {
    e.preventDefault();

    if (!activePatient) return;

    setIsLoading(true);

    try {
      const targetUserId =
        activePatient.userId ||
        activePatient.id;

      const healthRef = doc(
        db,
        "HealthRecords",
        targetUserId
      );

      await setDoc(
        healthRef,
        {
          patientUserId: targetUserId,
          patientHN:
            activePatient.patientHN ||
            activePatient.hn ||
            "",
          ...healthRecordForm,
          recordedAt:
            new Date().toISOString(),
          recordedByName: nurseUser,
          recordedByUserId: nurseUser
        },
        {
          merge: true
        }
      );

      setHasHealthRecord(true);
      setIsEditingHealth(false);

      alert(
        "บันทึกข้อมูลสุขภาพผู้ป่วยสำเร็จ!"
      );
    } catch (err) {
      console.error(
        "Error saving health record:",
        err
      );

      alert(
        "เกิดข้อผิดพลาดในการบันทึกข้อมูลสุขภาพ"
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================
  // ✏️ แก้ไขข้อมูลส่วนตัวผู้ป่วย (collection: users)
  // ============================================================

  // เลือกชื่อ field ที่ผู้ป่วยคนนี้ใช้อยู่จริง (ข้อมูลเก่าบางคนใช้ชื่อ field ต่างกัน)
  // ถ้าไม่มีสักตัว จะใช้ชื่อแรกในรายการ
  const pickProfileKey = (patient, keys) =>
    keys.find(
      (k) =>
        patient?.[k] !== undefined &&
        patient?.[k] !== null &&
        patient?.[k] !== ""
    ) || keys[0];

  const getProfileKeys = (patient) => ({
    phone: pickProfileKey(patient, ["phoneMobile", "phone", "tel"]),
    medicalRight: pickProfileKey(patient, ["medicalRight", "treatmentRight"]),
    // ผู้ป่วยที่มีแค่ fullName (ไม่มี firstName/lastName) ให้แก้ที่ fullName
    useFullNameOnly: !!(
      patient?.fullName &&
      !patient?.firstName &&
      !patient?.lastName
    ),
    // ผู้ป่วยที่เก็บที่อยู่เป็นข้อความเดียวใน address
    useSingleAddress: !!patient?.address
  });

  const handleStartEditProfile = () => {
    if (!activePatient) return;

    const keys = getProfileKeys(activePatient);
    const v = (val) =>
      val === undefined || val === null ? "" : String(val);

    setProfileForm({
      fullName: v(activePatient.fullName),
      prefix: v(activePatient.prefix),
      firstName: v(activePatient.firstName),
      lastName: v(activePatient.lastName),
      age: v(activePatient.age),
      phone: v(activePatient[keys.phone]),
      medicalRight: v(activePatient[keys.medicalRight]),
      maritalStatus: v(activePatient.maritalStatus),
      hasUnderlyingDisease: v(activePatient.hasUnderlyingDisease),
      address: v(activePatient.address),
      addrNo: v(activePatient.addrNo),
      addrMoo: v(activePatient.addrMoo),
      addrSubDistrict: v(activePatient.addrSubDistrict),
      addrDistrict: v(activePatient.addrDistrict),
      addrProvince: v(activePatient.addrProvince),
      addrZip: v(activePatient.addrZip)
    });

    setIsEditingProfile(true);
  };

  const handleProfileChange = (field, value) => {
    setProfileForm((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const handleCancelEditProfile = () => {
    setIsEditingProfile(false);
    setProfileForm({});
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    if (!activePatient || !activePatient.id) return;

    const keys = getProfileKeys(activePatient);
    const t = (val) => String(val || "").trim();

    // ตรวจข้อมูลเบื้องต้น
    if (keys.useFullNameOnly) {
      if (!t(profileForm.fullName)) {
        alert("กรุณากรอกชื่อ-นามสกุลผู้ป่วย");
        return;
      }
    } else if (!t(profileForm.firstName)) {
      alert("กรุณากรอกชื่อผู้ป่วย");
      return;
    }

    if (t(profileForm.age) && isNaN(Number(t(profileForm.age)))) {
      alert("อายุต้องเป็นตัวเลข");
      return;
    }

    if (
      !window.confirm(
        `ยืนยันบันทึกการแก้ไขข้อมูลส่วนตัวของผู้ป่วย HN: ${
          activePatient.patientHN || activePatient.hn || "-"
        } ใช่หรือไม่?`
      )
    ) {
      return;
    }

    setIsSavingProfile(true);

    try {
      // อายุ: ถ้าเดิมเก็บเป็นตัวเลข ให้บันทึกเป็นตัวเลขเหมือนเดิม
      let ageValue = t(profileForm.age);
      if (ageValue && typeof activePatient.age !== "string") {
        ageValue = Number(ageValue);
      }

      const updates = {
        age: ageValue,
        [keys.phone]: t(profileForm.phone),
        [keys.medicalRight]: t(profileForm.medicalRight),
        maritalStatus: t(profileForm.maritalStatus),
        hasUnderlyingDisease: t(profileForm.hasUnderlyingDisease)
      };

      if (keys.useFullNameOnly) {
        updates.fullName = t(profileForm.fullName);
      } else {
        updates.prefix = t(profileForm.prefix);
        updates.firstName = t(profileForm.firstName);
        updates.lastName = t(profileForm.lastName);

        // ถ้าผู้ป่วยมี fullName อยู่แล้ว ให้ปรับตามชื่อใหม่ด้วย (หน้าจอแสดง fullName ก่อน)
        if (activePatient.fullName) {
          updates.fullName = `${updates.prefix} ${updates.firstName} ${updates.lastName}`
            .replace(/\s+/g, " ")
            .trim();
        }
      }

      if (keys.useSingleAddress) {
        updates.address = t(profileForm.address);
      } else {
        updates.addrNo = t(profileForm.addrNo);
        updates.addrMoo = t(profileForm.addrMoo);
        updates.addrSubDistrict = t(profileForm.addrSubDistrict);
        updates.addrDistrict = t(profileForm.addrDistrict);
        updates.addrProvince = t(profileForm.addrProvince);
        updates.addrZip = t(profileForm.addrZip);
      }

      // บันทึกว่าใครแก้ไขล่าสุด
      updates.profileUpdatedAt = new Date().toISOString();
      updates.profileUpdatedBy = nurseUser;

      await setDoc(
        doc(db, "users", activePatient.id),
        updates,
        { merge: true }
      );

      const updatedPatient = {
        ...activePatient,
        ...updates
      };

      setActivePatient(updatedPatient);

      setPatientsList((prev) =>
        prev.map((p) =>
          p.id === activePatient.id ? { ...p, ...updates } : p
        )
      );

      setIsEditingProfile(false);
      setProfileForm({});

      alert("บันทึกข้อมูลส่วนตัวผู้ป่วยสำเร็จ!");
    } catch (err) {
      console.error("Error saving patient profile:", err);

      alert(
        "เกิดข้อผิดพลาดในการบันทึกข้อมูลส่วนตัวผู้ป่วย" +
          (err?.code === "permission-denied"
            ? " (บัญชีนี้ไม่มีสิทธิ์แก้ไขข้อมูลผู้ป่วย)"
            : "")
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  // ============================================================
  // รีเฟรชรูป AI
  // ============================================================

  const refreshImageAnalyses = async () => {
    if (!activePatient) return;

    const targetUserId =
      activePatient.userId ||
      activePatient.id;

    try {
      const q = query(
        collection(db, "image_analyses"),
        where(
          "patientUserId",
          "==",
          targetUserId
        )
      );

      const snap =
        await getDocs(q);

      const images = [];

      snap.forEach((d) => {
        images.push({
          id: d.id,
          ...d.data()
        });
      });

      images.sort(
        (a, b) =>
          (b.submittedAt?.seconds ||
            b.createdAt?.seconds ||
            0) -
          (a.submittedAt?.seconds ||
            a.createdAt?.seconds ||
            0)
      );

      const imagesWithUrls =
        await attachImageUrls(images);

      setImageAnalyses(
        imagesWithUrls
      );

    } catch (err) {
      console.error(
        "Error refreshing image analyses:",
        err
      );
    }
  };

  // ============================================================
  // เริ่มตรวจภาพ
  // ============================================================

  const startReview = (item) => {
    setReviewingId(item.id);
    setReviewLevel(
      item.predictionClass ||
      "Level 0"
    );
    setReviewExplanation("");
    setReviewRecommendation("");
  };

  // ============================================================
  // ยกเลิกตรวจ
  // ============================================================

  const cancelReview = () => {
    setReviewingId(null);
    setReviewExplanation("");
    setReviewRecommendation("");
  };

  // ============================================================
  // ยืนยันผลแพทย์
  // ============================================================

  const submitReview = async (item) => {
    if (
      !reviewLevel ||
      !reviewExplanation.trim() ||
      !reviewRecommendation.trim()
    ) {
      alert(
        "กรุณากรอกระดับที่ยืนยัน คำอธิบาย และคำแนะนำให้ครบ"
      );
      return;
    }

    setIsLoading(true);

    try {
      const response = await authFetch(   // 🔐 แนบ token เจ้าหน้าที่
        "https://us-central1-test-98110.cloudfunctions.net/reviewImageAnalysis",
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json"
          },

          body: JSON.stringify({
            analysisId: item.id,
            finalLevel: reviewLevel,
            doctorExplanation:
              reviewExplanation.trim(),
            recommendation:
              reviewRecommendation.trim(),
            reviewerName: nurseUser,
            reviewerUserId: nurseUser,
            reviewerRole
          })
        }
      );

      const result =
        await response.json();

      if (
        !response.ok ||
        !result.success
      ) {
        throw new Error(
          result.error ||
          "ไม่สามารถยืนยันผลได้"
        );
      }

      alert(
        result.modelCorrect === false
          ? "ยืนยันผลแล้ว และเก็บเฉลยที่แก้จาก AI ไว้สำหรับเทรนโมเดลใหม่แล้ว"
          : "ยืนยันผลแล้ว และส่งผลพร้อมคำแนะนำไปยัง LINE ของผู้ป่วยแล้ว"
      );

      cancelReview();

      await refreshImageAnalyses();
      await fetchUnassignedImages();

    } catch (err) {
      console.error(
        "Review error:",
        err
      );

      alert(
        `ไม่สามารถยืนยันผลได้: ${err.message}`
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================
  // 🩺 การ์ดภาพ AI
  // ============================================================

  const renderImageAnalysisCard = (item) => {
    const ts =
      item.submittedAt ||
      item.createdAt;

    const dateStr = ts?.seconds
      ? new Date(
          ts.seconds * 1000
        ).toLocaleString("th-TH")
      : "ไม่ระบุเวลา";

    const statusText =
      item.status === "reviewed"
        ? "✅ ตรวจแล้วพร้อมคำแนะนำ"
        : item.status ===
          "pending_doctor"
        ? "🟡 AI วิเคราะห์แล้ว — รอแพทย์ตรวจสอบ"
        : item.status ===
          "ai_error"
        ? "🔴 AI วิเคราะห์ไม่สำเร็จ — ต้องตรวจด้วยเจ้าหน้าที่"
        : item.status ===
          "rejected"
        ? `⚪ ภาพไม่ผ่านการตรวจ (${REJECT_REASON_TEXT[item.rejectReason] || "ไม่ทราบสาเหตุ"}) — แจ้งคนไข้ให้ส่งใหม่แล้ว ตรวจเองได้ถ้าภาพใช้ได้`
        : "⏳ กำลังประมวลผล AI";

    return (
      <div
        key={item.id}
        style={{
          border:
            "1px solid #d1fae5",
          borderRadius: "10px",
          padding: "15px",
          marginBottom: "12px",
          background: "#f8fffb"
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent:
              "space-between",
            gap: "10px",
            marginBottom: "10px",
            fontSize: "13px"
          }}
        >
          <b>{statusText}</b>

          <span
            style={{
              color: "#64748b"
            }}
          >
            {dateStr}
          </span>
        </div>

        {!item._isRegistered &&
          item.patientUserId && (
            <div
              style={{
                fontSize: "12px",
                color: "#b45309",
                marginBottom: "8px"
              }}
            >
              ⚠️ ผู้ป่วยรายนี้ยังไม่ได้ลงทะเบียนในระบบ
              (LINE ID:{" "}
              {item.patientUserId})
            </div>
          )}

        {/* ====================================================
            🖼️ รูปภาพ
            ==================================================== */}

        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt="ภาพทวารเทียม"
            onError={(e) => {
              console.error(
                "❌ Browser โหลดรูปไม่ได้:",
                item.imageUrl
              );

              e.currentTarget.style.display =
                "none";
            }}
            style={{
              width: "100%",
              maxHeight: "320px",
              objectFit: "contain",
              background: "#fff",
              borderRadius: "8px",
              border:
                "1px solid #e2e8f0",
              marginBottom: "10px"
            }}
          />
        ) : (
          <div
            style={{
              padding: "25px",
              textAlign: "center",
              background: "#f8fafc",
              borderRadius: "8px",
              color: "#64748b",
              fontSize: "14px",
              marginBottom: "10px"
            }}
          >
            📷 ไม่สามารถโหลดรูปภาพได้

            {item.storagePath && (
              <div
                style={{
                  marginTop: "6px",
                  fontSize: "11px",
                  wordBreak:
                    "break-all",
                  color: "#94a3b8"
                }}
              >
                {item.storagePath}
              </div>
            )}
          </div>
        )}

        {/* ====================================================
            AI Result
            ==================================================== */}

        {item.predictionClass && (
          <div
            style={{
              padding: "10px",
              background:
                "#ecfdf5",
              borderRadius: "8px",
              marginBottom: "10px"
            }}
          >
            <div>
              <b>ผลจาก AI:</b>{" "}
              {item.predictionClass}
            </div>

            {item.predictionConfidence !==
              null &&
              item.predictionConfidence !==
                undefined && (
                <div
                  style={{
                    fontSize:
                      "13px",
                    color:
                      "#475569",
                    marginTop:
                      "3px"
                  }}
                >
                  ความมั่นใจ:{" "}
                  {(
                    Number(
                      item.predictionConfidence
                    ) * 100
                  ).toFixed(2)}
                  %
                </div>
              )}
          </div>
        )}

        {/* ====================================================
            Reviewed
            ==================================================== */}

        {item.status ===
        "reviewed" ? (
          <div
            style={{
              padding: "12px",
              background:
                "#fff",
              borderRadius:
                "8px",
              border:
                "1px solid #bbf7d0"
            }}
          >
            <div>
              <b>
                ผลที่แพทย์ยืนยัน:
              </b>{" "}
              {item.finalLevel ||
                "-"}
            </div>

            <div
              style={{
                marginTop:
                  "6px"
              }}
            >
              <b>
                คำอธิบาย:
              </b>{" "}
              {item.doctorExplanation ||
                "-"}
            </div>

            <div
              style={{
                marginTop:
                  "6px"
              }}
            >
              <b>
                คำแนะนำ:
              </b>{" "}
              {item.recommendation ||
                "-"}
            </div>

            {item.modelCorrect ===
              false && (
              <div
                style={{
                  marginTop:
                    "8px",
                  color:
                    "#b45309",
                  fontWeight:
                    "600"
                }}
              >
                ⚠️ AI ทายไม่ตรงกับผลแพทย์
              </div>
            )}
          </div>
        ) : reviewingId ===
          item.id ? (
          // ====================================================
          // Review Form
          // ====================================================

          <div
            style={{
              background:
                "#fff",
              border:
                "1px solid #cbd5e1",
              borderRadius:
                "8px",
              padding: "12px"
            }}
          >
            <label
              style={{
                display:
                  "block",
                fontWeight:
                  "600",
                marginBottom:
                  "5px"
              }}
            >
              ระดับที่แพทย์ยืนยัน
            </label>

            <select
              value={reviewLevel}
              onChange={(e) =>
                setReviewLevel(
                  e.target.value
                )
              }
              style={
                styles.input
              }
            >
              <option value="Level 0">
                Level 0 — ปกติดี
              </option>

              <option value="Level 1">
                Level 1 — ควรเฝ้าระวัง
              </option>

              <option value="Level 2">
                Level 2 — ควรพบแพทย์
              </option>
            </select>

            <label
              style={{
                display:
                  "block",
                fontWeight:
                  "600",
                margin:
                  "12px 0 5px"
              }}
            >
              คำอธิบายผล
            </label>

            <textarea
              value={
                reviewExplanation
              }
              onChange={(e) =>
                setReviewExplanation(
                  e.target.value
                )
              }
              rows={3}
              style={{
                ...styles.input,
                resize:
                  "vertical"
              }}
              placeholder="กรอกคำอธิบายผลที่แพทย์ตรวจสอบแล้ว"
            />

            <label
              style={{
                display:
                  "block",
                fontWeight:
                  "600",
                margin:
                  "12px 0 5px"
              }}
            >
              คำแนะนำสำหรับผู้ป่วย
            </label>

            <textarea
              value={
                reviewRecommendation
              }
              onChange={(e) =>
                setReviewRecommendation(
                  e.target.value
                )
              }
              rows={4}
              style={{
                ...styles.input,
                resize:
                  "vertical"
              }}
              placeholder="กรอกคำแนะนำที่ต้องการส่งไปยัง LINE ของผู้ป่วย"
            />

            <div
              style={{
                display:
                  "flex",
                gap: "8px",
                marginTop:
                  "12px"
              }}
            >
              <button
                onClick={() =>
                  submitReview(
                    item
                  )
                }
                disabled={
                  isLoading
                }
                style={
                  styles.btn
                }
              >
                {isLoading
                  ? "กำลังบันทึก..."
                  : "ยืนยันผลและส่งให้ผู้ป่วย"}
              </button>

              <button
                onClick={
                  cancelReview
                }
                type="button"
                style={
                  styles.btnSecondary
                }
              >
                ยกเลิก
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() =>
              startReview(
                item
              )
            }
            style={
              styles.btn
            }
          >
            🔎 ตรวจสอบภาพและยืนยันผล
          </button>
        )}
      </div>
    );
  };

  // ============================================================
  // Logout
  // ============================================================

  const handleLogout = () => {
    staffLogout().catch((err) => console.error("Logout error:", err));
    setIsLoggedIn(false);
    setUsername("");
    setPassword("");
    setActivePatient(null);
    setSearchTerm("");
    setImageAnalyses([]);
    cancelReview();
  };

  // ============================================================
  // Login Page
  // ============================================================

  if (!isLoggedIn) {
    return (
      <div
        style={
          styles.pageBackground
        }
      >
        <div
          style={{
            maxWidth:
              "400px",
            margin:
              "80px auto",
            ...styles.container
          }}
        >
          <div
            style={
              styles.headerBar
            }
          >
            <h2
              style={
                styles.title
              }
            >
              🔐 สำหรับบุคลากรทางการแพทย์
            </h2>
          </div>

          <div
            style={
              styles.contentBody
            }
          >
            <form
              onSubmit={
                handleLogin
              }
            >
              <div
                style={{
                  marginBottom:
                    "16px"
                }}
              >
                <label
                  style={{
                    display:
                      "block",
                    marginBottom:
                      "6px",
                    fontSize:
                      "14px",
                    fontWeight:
                      "600"
                  }}
                >
                  ชื่อผู้ใช้งาน
                </label>

                <input
                  type="text"
                  style={
                    styles.input
                  }
                  value={
                    username
                  }
                  onChange={(e) =>
                    setUsername(
                      e.target.value
                    )
                  }
                  placeholder="กรอกชื่อผู้ใช้งาน"
                  required
                />
              </div>

              <div
                style={{
                  marginBottom:
                    "20px"
                }}
              >
                <label
                  style={{
                    display:
                      "block",
                    marginBottom:
                      "6px",
                    fontSize:
                      "14px",
                    fontWeight:
                      "600"
                  }}
                >
                  รหัสผ่าน
                </label>

                <input
                  type="password"
                  style={
                    styles.input
                  }
                  value={
                    password
                  }
                  onChange={(e) =>
                    setPassword(
                      e.target.value
                    )
                  }
                  placeholder="กรอกรหัสผ่าน"
                  required
                />
              </div>

              <button
                type="submit"
                style={{
                  width:
                    "100%",
                  ...styles.btn
                }}
              >
                เข้าสู่ระบบ
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // Data สำหรับกราฟ
  // ============================================================

  const currentFormRecords =
    patientAssessments.filter(
      (item) =>
        String(
          item.formType
        ) ===
        String(
          activeFormTab
        )
    );

  // key ของแต่ละรอบประเมิน (ใช้ใน dropdown)
  const getFormRecordKey = (rec, idx) =>
    rec?.id ? String(rec.id) : `idx-${idx}`;

  // ถ้ารายการที่เลือกไม่มีในแท็บนี้แล้ว ให้ถือว่าเป็น "แสดงทั้งหมด"
  const effectiveRecordKey =
    selectedFormRecordKey !== "all" &&
    currentFormRecords.some(
      (rec, idx) => getFormRecordKey(rec, idx) === selectedFormRecordKey
    )
      ? selectedFormRecordKey
      : "all";

  const chartData = [
    ...currentFormRecords
  ]
    .reverse()
    .map(
      (item, index) => ({
        name: `ครั้งที่ ${
          index + 1
        }`,

        date:
          item.createdAt
            ? new Date(
                getRecordSeconds(item) *
                  1000
              ).toLocaleDateString(
                "th-TH"
              )
            : "",

        score: getChartScore(
          item,
          activeFormTab
        )
      })
    );

  const patientHNShow =
    activePatient?.patientHN ||
    activePatient?.hn ||
    "N/A";

  const patientFullName =
    activePatient?.fullName ||
    `${activePatient?.prefix || ""} ${
      activePatient?.firstName || ""
    } ${
      activePatient?.lastName || ""
    }`.trim() ||
    activePatient?.name ||
    "ไม่ระบุชื่อ";

  const patientPhone =
    activePatient?.phoneMobile ||
    activePatient?.phone ||
    activePatient?.tel ||
    "ไม่ระบุ";

  const patientAddress =
    activePatient?.address ||
    `${activePatient?.addrNo || ""} หมู่ ${
      activePatient?.addrMoo || ""
    } ต.${
      activePatient?.addrSubDistrict ||
      ""
    } อ.${
      activePatient?.addrDistrict ||
      ""
    } จ.${
      activePatient?.addrProvince ||
      ""
    } ${
      activePatient?.addrZip ||
      ""
    }`.trim() ||
    "ไม่ระบุ";

  // ============================================================
  // Main UI
  // ============================================================

  return (
    <div
      style={
        styles.pageBackground
      }
    >
      <div
        style={
          styles.container
        }
      >
        {/* Header */}

        <div
          style={
            styles.headerBar
          }
        >
          <h2
            style={
              styles.title
            }
          >
            🟢 ระบบจัดการข้อมูลผู้ป่วย
            {" "}
            (บุคลากรทางการแพทย์:{" "}
            {nurseUser})
          </h2>

          <div
            style={{
              display: "flex",
              gap: "8px",
              alignItems: "center"
            }}
          >
          {/* 📥 ปุ่มดาวน์โหลดข้อมูลผู้ป่วยทั้งหมดเป็น Excel */}
          <button
            onClick={handleExportExcel}
            disabled={isExporting}
            style={{
              backgroundColor: "#ffffff",
              color: "#0f766e",
              border: "none",
              padding: "6px 12px",
              borderRadius: "6px",
              cursor: isExporting ? "wait" : "pointer",
              fontSize: "12px",
              fontWeight: "600",
              opacity: isExporting ? 0.7 : 1
            }}
          >
            {isExporting ? "⏳ กำลังเตรียมไฟล์..." : "📥 ดาวน์โหลดข้อมูล (Excel)"}
          </button>

          <button
            onClick={
              handleLogout
            }
            style={{
              backgroundColor:
                "#042f2e",
              color:
                "#fff",
              border:
                "none",
              padding:
                "6px 12px",
              borderRadius:
                "6px",
              cursor:
                "pointer",
              fontSize:
                "12px"
            }}
          >
            ออกจากระบบ
          </button>
          </div>
        </div>

        <div
          style={
            styles.contentBody
          }
        >
          {/* ====================================================
              Search
              ==================================================== */}

          <div
            style={{
              ...styles.card,
              position:
                "relative"
            }}
          >
            <label
              style={{
                display:
                  "block",
                marginBottom:
                  "8px",
                fontWeight:
                  "600",
                fontSize:
                  "14px"
              }}
            >
              🔍 ค้นหาผู้ป่วยด้วยเลข HN หรือชื่อ-นามสกุล
            </label>

            <input
              type="text"
              style={
                styles.input
              }
              value={
                searchTerm
              }
              onChange={
                handleSearchChange
              }
              placeholder="พิมพ์เลข HN เช่น h1 หรือชื่อผู้ป่วย..."
            />

            {filteredPatients.length >
              0 &&
              searchTerm &&
              !activePatient && (
                <div
                  style={{
                    position:
                      "absolute",
                    top:
                      "85px",
                    left:
                      "20px",
                    right:
                      "20px",
                    backgroundColor:
                      "#fff",
                    border:
                      "1px solid #cbd5e1",
                    borderRadius:
                      "8px",
                    zIndex:
                      10,
                    maxHeight:
                      "220px",
                    overflowY:
                      "auto",
                    boxShadow:
                      "0 4px 6px rgba(0,0,0,0.1)"
                  }}
                >
                  {filteredPatients.map(
                    (p) => {
                      const pHN =
                        p.patientHN ||
                        p.hn ||
                        "N/A";

                      const pName =
                        p.fullName ||
                        `${p.prefix || ""} ${
                          p.firstName ||
                          ""
                        } ${
                          p.lastName ||
                          ""
                        }`.trim() ||
                        p.name ||
                        "ไม่ระบุชื่อ";

                      return (
                        <div
                          key={
                            p.id
                          }
                          onClick={() =>
                            handleSelectPatient(
                              p
                            )
                          }
                          style={{
                            padding:
                              "12px 14px",
                            borderBottom:
                              "1px solid #f1f5f9",
                            cursor:
                              "pointer",
                            fontSize:
                              "14px"
                          }}
                        >
                          <b>
                            HN:{" "}
                            {
                              pHN
                            }
                          </b>{" "}
                          -{" "}
                          {
                            pName
                          }
                        </div>
                      );
                    }
                  )}
                </div>
              )}
          </div>

          {/* ====================================================
              Unassigned images
              ==================================================== */}

          {!activePatient &&
            !searchTerm.trim() && (
              <div
                style={
                  styles.card
                }
              >
                <div
                  style={{
                    display:
                      "flex",
                    justifyContent:
                      "space-between",
                    alignItems:
                      "center",
                    gap:
                      "10px",
                    marginBottom:
                      "12px"
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin:
                          0,
                        fontSize:
                          "17px",
                        color:
                          "#b45309"
                      }}
                    >
                      🆕 ภาพที่ส่งเข้ามาแต่ยังไม่ได้ลงทะเบียน HN
                    </h3>

                    <p
                      style={{
                        margin:
                          "6px 0 0",
                        fontSize:
                          "12px",
                        color:
                          "#64748b"
                      }}
                    >
                      คนไข้ส่งรูปเข้ามาทาง LINE ก่อนลงทะเบียน
                    </p>
                  </div>

                  <button
                    onClick={() =>
                      fetchUnassignedImages()
                    }
                    style={
                      styles.btnSecondary
                    }
                    disabled={
                      isLoadingUnassigned
                    }
                  >
                    {isLoadingUnassigned
                      ? "กำลังโหลด..."
                      : "รีเฟรช"}
                  </button>
                </div>

                {unassignedImages.length ===
                0 ? (
                  <div
                    style={{
                      textAlign:
                        "center",
                      color:
                        "#64748b",
                      padding:
                        "20px",
                      background:
                        "#f8fafc",
                      borderRadius:
                        "8px",
                      fontSize:
                        "14px"
                    }}
                  >
                    ไม่มีภาพที่ค้างอยู่นอกระบบ HN ในขณะนี้
                  </div>
                ) : (
                  unassignedImages.map(
                    (item) =>
                      renderImageAnalysisCard(
                        {
                          ...item,
                          _isRegistered:
                            false
                        }
                      )
                  )
                )}
              </div>
            )}

          {/* ====================================================
              Patient
              ==================================================== */}

          {activePatient ? (
            <div>
              {/* Patient profile */}

              <div
                style={
                  styles.card
                }
              >
                <div
                  style={{
                    display:
                      "flex",
                    justifyContent:
                      "space-between",
                    alignItems:
                      "center",
                    marginBottom:
                      "12px"
                  }}
                >
                  <h3
                    style={{
                      margin:
                        0,
                      color:
                        "#0f766e",
                      fontSize:
                        "18px"
                    }}
                  >
                    👤 ข้อมูลส่วนตัวผู้ป่วย
                    {" "}
                    (HN:{" "}
                    {
                      patientHNShow
                    }
                    )
                  </h3>

                  <div
                    style={{
                      display:
                        "flex",
                      gap:
                        "8px",
                      alignItems:
                        "center",
                      flexWrap:
                        "wrap",
                      justifyContent:
                        "flex-end"
                    }}
                  >
                    {!isEditingProfile && (
                      <button
                        onClick={
                          handleStartEditProfile
                        }
                        style={
                          styles.btnSecondary
                        }
                      >
                        ✏️ แก้ไขข้อมูลผู้ป่วย
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setActivePatient(
                          null
                        );
                        setSearchTerm(
                          ""
                        );
                        setIsEditingProfile(
                          false
                        );
                      }}
                      style={{
                        background:
                          "none",
                        border:
                          "1px solid #cbd5e1",
                        padding:
                          "4px 10px",
                        borderRadius:
                          "6px",
                        cursor:
                          "pointer",
                        fontSize:
                          "12px"
                      }}
                    >
                      เปลี่ยนผู้ป่วย
                    </button>
                  </div>
                </div>

                {isEditingProfile ? (
                  <form
                    onSubmit={
                      handleSaveProfile
                    }
                    style={{
                      backgroundColor:
                        "#f8fafc",
                      padding:
                        "16px",
                      borderRadius:
                        "8px",
                      border:
                        "1px solid #e2e8f0"
                    }}
                  >
                    {(() => {
                      const keys =
                        getProfileKeys(
                          activePatient
                        );

                      const fieldLabel = {
                        display:
                          "block",
                        fontSize:
                          "13px",
                        fontWeight:
                          "600",
                        color:
                          "#334155",
                        marginBottom:
                          "4px"
                      };

                      const renderField = (
                        field,
                        label,
                        opts = {}
                      ) => (
                        <div
                          key={field}
                          style={{
                            gridColumn:
                              opts.full
                                ? "1 / -1"
                                : "auto"
                          }}
                        >
                          <label
                            htmlFor={`profile-${field}`}
                            style={
                              fieldLabel
                            }
                          >
                            {label}
                          </label>

                          <input
                            id={`profile-${field}`}
                            type="text"
                            inputMode={
                              opts.inputMode ||
                              "text"
                            }
                            value={
                              profileForm[
                                field
                              ] || ""
                            }
                            placeholder={
                              opts.placeholder ||
                              ""
                            }
                            onChange={(e) =>
                              handleProfileChange(
                                field,
                                e.target.value
                              )
                            }
                            style={
                              styles.input
                            }
                          />
                        </div>
                      );

                      return (
                        <div
                          style={{
                            display:
                              "grid",
                            gridTemplateColumns:
                              "repeat(auto-fit, minmax(200px, 1fr))",
                            gap:
                              "12px"
                          }}
                        >
                          <div
                            style={{
                              gridColumn:
                                "1 / -1",
                              fontSize:
                                "13px",
                              color:
                                "#64748b"
                            }}
                          >
                            HN: <b>{patientHNShow}</b>{" "}
                            (เลข HN แก้ไขที่หน้านี้ไม่ได้ เพราะใช้เชื่อมกับแบบประเมินของผู้ป่วย)
                          </div>

                          {keys.useFullNameOnly ? (
                            renderField(
                              "fullName",
                              "ชื่อ-นามสกุล *",
                              { full: true }
                            )
                          ) : (
                            <>
                              {renderField(
                                "prefix",
                                "คำนำหน้า",
                                {
                                  placeholder:
                                    "นาย / นาง / นางสาว"
                                }
                              )}
                              {renderField(
                                "firstName",
                                "ชื่อ *"
                              )}
                              {renderField(
                                "lastName",
                                "นามสกุล"
                              )}
                            </>
                          )}

                          {renderField(
                            "age",
                            "อายุ (ปี)",
                            {
                              inputMode:
                                "numeric"
                            }
                          )}
                          {renderField(
                            "phone",
                            "เบอร์โทรศัพท์",
                            {
                              inputMode:
                                "tel"
                            }
                          )}
                          {renderField(
                            "medicalRight",
                            "สิทธิการรักษา"
                          )}
                          {renderField(
                            "maritalStatus",
                            "สถานภาพ"
                          )}
                          {renderField(
                            "hasUnderlyingDisease",
                            "โรคประจำตัว"
                          )}

                          {keys.useSingleAddress ? (
                            renderField(
                              "address",
                              "ที่อยู่",
                              { full: true }
                            )
                          ) : (
                            <>
                              {renderField(
                                "addrNo",
                                "บ้านเลขที่"
                              )}
                              {renderField(
                                "addrMoo",
                                "หมู่"
                              )}
                              {renderField(
                                "addrSubDistrict",
                                "ตำบล"
                              )}
                              {renderField(
                                "addrDistrict",
                                "อำเภอ"
                              )}
                              {renderField(
                                "addrProvince",
                                "จังหวัด"
                              )}
                              {renderField(
                                "addrZip",
                                "รหัสไปรษณีย์",
                                {
                                  inputMode:
                                    "numeric"
                                }
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}

                    <div
                      style={{
                        display:
                          "flex",
                        gap:
                          "10px",
                        justifyContent:
                          "flex-end",
                        marginTop:
                          "16px"
                      }}
                    >
                      <button
                        type="button"
                        onClick={
                          handleCancelEditProfile
                        }
                        style={
                          styles.btnSecondary
                        }
                        disabled={
                          isSavingProfile
                        }
                      >
                        ยกเลิก
                      </button>

                      <button
                        type="submit"
                        style={{
                          ...styles.btn,
                          opacity:
                            isSavingProfile
                              ? 0.7
                              : 1
                        }}
                        disabled={
                          isSavingProfile
                        }
                      >
                        {isSavingProfile
                          ? "กำลังบันทึก..."
                          : "💾 บันทึกข้อมูลผู้ป่วย"}
                      </button>
                    </div>
                  </form>
                ) : (
                <div
                  style={{
                    display:
                      "grid",
                    gridTemplateColumns:
                      "1fr 1fr",
                    gap:
                      "8px",
                    fontSize:
                      "14px",
                    color:
                      "#334155"
                  }}
                >
                  <div>
                    <b>
                      ชื่อ-นามสกุล:
                    </b>{" "}
                    {
                      patientFullName
                    }
                  </div>

                  <div>
                    <b>
                      อายุ:
                    </b>{" "}
                    {activePatient.age ||
                      "-"}{" "}
                    ปี
                  </div>

                  <div>
                    <b>
                      เบอร์โทรศัพท์:
                    </b>{" "}
                    {
                      patientPhone
                    }
                  </div>

                  <div>
                    <b>
                      สิทธิการรักษา:
                    </b>{" "}
                    {activePatient.medicalRight ||
                      activePatient.treatmentRight ||
                      "-"}
                  </div>

                  <div>
                    <b>
                      สถานภาพ:
                    </b>{" "}
                    {activePatient.maritalStatus ||
                      "-"}
                  </div>

                  <div>
                    <b>
                      โรคประจำตัว:
                    </b>{" "}
                    {activePatient.hasUnderlyingDisease ||
                      "-"}
                  </div>

                  <div
                    style={{
                      gridColumn:
                        "span 2"
                    }}
                  >
                    <b>
                      ที่อยู่:
                    </b>{" "}
                    {
                      patientAddress
                    }
                  </div>
                </div>
                )}
              </div>

              {/* ====================================================
                  Health Records
                  ==================================================== */}

              <div
                style={
                  styles.card
                }
              >
                <div
                  style={{
                    display:
                      "flex",
                    justifyContent:
                      "space-between",
                    alignItems:
                      "center",
                    marginBottom:
                      "15px"
                  }}
                >
                  <h3
                    style={{
                      margin:
                        0,
                      fontSize:
                        "16px",
                      color:
                        "#1e293b"
                    }}
                  >
                    📝 ข้อมูลสุขภาพผู้ป่วย
                    (HealthRecords)
                  </h3>

                  {hasHealthRecord &&
                    !isEditingHealth && (
                      <button
                        onClick={() =>
                          setIsEditingHealth(
                            true
                          )
                        }
                        style={
                          styles.btnSecondary
                        }
                      >
                        ✏️ แก้ไขข้อมูลสุขภาพ
                      </button>
                    )}
                </div>

                {hasHealthRecord &&
                !isEditingHealth ? (
                  <div
                    style={{
                      display:
                        "grid",
                      gridTemplateColumns:
                        "1fr 1fr",
                      gap:
                        "12px",
                      backgroundColor:
                        "#f8fafc",
                      padding:
                        "16px",
                      borderRadius:
                        "8px",
                      border:
                        "1px solid #e2e8f0",
                      fontSize:
                        "14px",
                      color:
                        "#334155"
                    }}
                  >
                    <div>
                      <b>
                        1. ชนิดการผ่าตัด:
                      </b>{" "}
                      {
                        healthRecordForm.operationType ||
                        "-"
                      }
                    </div>

                    <div>
                      <b>
                        2. ชนิดทวารเทียม:
                      </b>{" "}
                      {
                        healthRecordForm.stomaType ||
                        "-"
                      }
                    </div>

                    <div>
                      <b>
                        3. ประเภททวารเทียม:
                      </b>{" "}
                      {
                        healthRecordForm.stomaCategory ||
                        "-"
                      }
                    </div>

                    <div>
                      <b>
                        4. ตำแหน่งรอยโรค:
                      </b>{" "}
                      {
                        healthRecordForm.lesionLocation ||
                        "-"
                      }
                    </div>

                    <div>
                      <b>
                        5. ระยะโรคมะเร็ง:
                      </b>{" "}
                      {
                        healthRecordForm.cancerStage ||
                        "-"
                      }
                    </div>

                    <div>
                      <b>
                        6. การรักษาปัจจุบัน:
                      </b>{" "}
                      {
                        healthRecordForm.currentTreatment ||
                        "-"
                      }
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={
                      handleSaveHealthRecord
                    }
                  >
                    <div
                      style={{
                        marginBottom:
                          "16px"
                      }}
                    >
                      <label>
                        1. ชนิดการผ่าตัด
                      </label>

                      <div
                        style={
                          styles.radioGroup
                        }
                      >
                        {[
                          "Elective operation",
                          "Emergency operation"
                        ].map(
                          (
                            opt
                          ) => (
                            <label
                              key={
                                opt
                              }
                              style={
                                styles.radioLabel
                              }
                            >
                              <input
                                type="radio"
                                name="operationType"
                                value={
                                  opt
                                }
                                checked={
                                  healthRecordForm.operationType ===
                                  opt
                                }
                                onChange={(
                                  e
                                ) =>
                                  setHealthRecordForm(
                                    {
                                      ...healthRecordForm,
                                      operationType:
                                        e
                                          .target
                                          .value
                                    }
                                  )
                                }
                                required
                              />
                              {
                                opt
                              }
                            </label>
                          )
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        marginBottom:
                          "16px"
                      }}
                    >
                      <label>
                        2. ชนิดของทวารเทียม
                      </label>

                      <div
                        style={
                          styles.radioGroup
                        }
                      >
                        {[
                          "Ileostomy",
                          "Colostomy"
                        ].map(
                          (
                            opt
                          ) => (
                            <label
                              key={
                                opt
                              }
                              style={
                                styles.radioLabel
                              }
                            >
                              <input
                                type="radio"
                                name="stomaType"
                                value={
                                  opt
                                }
                                checked={
                                  healthRecordForm.stomaType ===
                                  opt
                                }
                                onChange={(
                                  e
                                ) =>
                                  setHealthRecordForm(
                                    {
                                      ...healthRecordForm,
                                      stomaType:
                                        e
                                          .target
                                          .value
                                    }
                                  )
                                }
                                required
                              />
                              {
                                opt
                              }
                            </label>
                          )
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        marginBottom:
                          "16px"
                      }}
                    >
                      <label>
                        3. ประเภทของทวารเทียม
                      </label>

                      <div
                        style={
                          styles.radioGroup
                        }
                      >
                        {[
                          "Permanent",
                          "Temporary"
                        ].map(
                          (
                            opt
                          ) => (
                            <label
                              key={
                                opt
                              }
                              style={
                                styles.radioLabel
                              }
                            >
                              <input
                                type="radio"
                                name="stomaCategory"
                                value={
                                  opt
                                }
                                checked={
                                  healthRecordForm.stomaCategory ===
                                  opt
                                }
                                onChange={(
                                  e
                                ) =>
                                  setHealthRecordForm(
                                    {
                                      ...healthRecordForm,
                                      stomaCategory:
                                        e
                                          .target
                                          .value
                                    }
                                  )
                                }
                                required
                              />
                              {
                                opt
                              }
                            </label>
                          )
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        marginBottom:
                          "16px"
                      }}
                    >
                      <label>
                        4. ตำแหน่งของรอยโรค
                      </label>

                      <div
                        style={
                          styles.radioGroup
                        }
                      >
                        {[
                          "Cecum",
                          "Ascending colon",
                          "Transverse colon",
                          "Descending colon",
                          "Sigmoid colon",
                          "Rectum",
                          "Anus"
                        ].map(
                          (
                            opt
                          ) => (
                            <label
                              key={
                                opt
                              }
                              style={
                                styles.radioLabel
                              }
                            >
                              <input
                                type="radio"
                                name="lesionLocation"
                                value={
                                  opt
                                }
                                checked={
                                  healthRecordForm.lesionLocation ===
                                  opt
                                }
                                onChange={(
                                  e
                                ) =>
                                  setHealthRecordForm(
                                    {
                                      ...healthRecordForm,
                                      lesionLocation:
                                        e
                                          .target
                                          .value
                                    }
                                  )
                                }
                                required
                              />
                              {
                                opt
                              }
                            </label>
                          )
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        marginBottom:
                          "16px"
                      }}
                    >
                      <label>
                        5. ระยะของโรคมะเร็ง
                      </label>

                      <input
                        type="text"
                        style={
                          styles.input
                        }
                        value={
                          healthRecordForm.cancerStage
                        }
                        onChange={(
                          e
                        ) =>
                          setHealthRecordForm(
                            {
                              ...healthRecordForm,
                              cancerStage:
                                e
                                  .target
                                  .value
                            }
                          )
                        }
                        required
                      />
                    </div>

                    <div
                      style={{
                        marginBottom:
                          "20px"
                      }}
                    >
                      <label>
                        6. การรักษาปัจจุบัน
                      </label>

                      <input
                        type="text"
                        style={
                          styles.input
                        }
                        value={
                          healthRecordForm.currentTreatment
                        }
                        onChange={(
                          e
                        ) =>
                          setHealthRecordForm(
                            {
                              ...healthRecordForm,
                              currentTreatment:
                                e
                                  .target
                                  .value
                            }
                          )
                        }
                        required
                      />
                    </div>

                    <div
                      style={{
                        display:
                          "flex",
                        gap:
                          "10px"
                      }}
                    >
                      <button
                        type="submit"
                        style={
                          styles.btn
                        }
                        disabled={
                          isLoading
                        }
                      >
                        {isLoading
                          ? "กำลังบันทึก..."
                          : "บันทึกข้อมูลสุขภาพผู้ป่วย"}
                      </button>

                      {hasHealthRecord && (
                        <button
                          type="button"
                          onClick={() =>
                            setIsEditingHealth(
                              false
                            )
                          }
                          style={
                            styles.btnSecondary
                          }
                        >
                          ยกเลิก
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              {/* ====================================================
                  AI Image Analysis
                  ==================================================== */}

              <div
                style={
                  styles.card
                }
              >
                <div
                  style={{
                    display:
                      "flex",
                    justifyContent:
                      "space-between",
                    alignItems:
                      "center",
                    gap:
                      "10px",
                    marginBottom:
                      "12px"
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin:
                          0,
                        fontSize:
                          "17px",
                        color:
                          "#0f766e"
                      }}
                    >
                      🧠 ผลวิเคราะห์ภาพทวารเทียม (AI) / การตรวจยืนยันโดยแพทย์
                    </h3>

                    <p
                      style={{
                        margin:
                          "6px 0 0",
                        fontSize:
                          "12px",
                        color:
                          "#64748b"
                      }}
                    >
                      AI เป็นเพียงผลคัดกรองเบื้องต้น ต้องให้แพทย์ตรวจสอบก่อนส่งผลให้ผู้ป่วย
                    </p>
                  </div>

                  <button
                    onClick={
                      refreshImageAnalyses
                    }
                    style={
                      styles.btnSecondary
                    }
                  >
                    รีเฟรช
                  </button>
                </div>

                {imageAnalyses.length ===
                0 ? (
                  <div
                    style={{
                      textAlign:
                        "center",
                      color:
                        "#64748b",
                      padding:
                        "25px",
                      background:
                        "#f8fafc",
                      borderRadius:
                        "8px"
                    }}
                  >
                    ยังไม่มีภาพที่ส่งเข้ามาสำหรับผู้ป่วยรายนี้
                  </div>
                ) : (
                  imageAnalyses.map(
                    (item) =>
                      renderImageAnalysisCard(
                        {
                          ...item,
                          _isRegistered:
                            true
                        }
                      )
                  )
                )}
              </div>

              {/* ====================================================
                  Assessment History
                  ==================================================== */}

              <div
                style={
                  styles.card
                }
              >
                <h3
                  style={{
                    marginTop:
                      0,
                    fontSize:
                      "16px",
                    color:
                      "#1e293b",
                    marginBottom:
                      "12px"
                  }}
                >
                  📈 ประวัติผลการทำแบบประเมินย้อนหลัง
                </h3>

                <div
                  style={
                    styles.tabContainer
                  }
                >
                  <button
                    style={styles.tabBtn(
                      activeFormTab ===
                        "1"
                    )}
                    onClick={() =>
                      setActiveFormTab(
                        "1"
                      )
                    }
                  >
                    1. ข้อมูลส่วนบุคคล
                  </button>

                  <button
                    style={styles.tabBtn(
                      activeFormTab ===
                        "2"
                    )}
                    onClick={() =>
                      setActiveFormTab(
                        "2"
                      )
                    }
                  >
                    2. ความรู้ในการดูแลตนเอง
                  </button>

                  <button
                    style={styles.tabBtn(
                      activeFormTab ===
                        "3"
                    )}
                    onClick={() =>
                      setActiveFormTab(
                        "3"
                      )
                    }
                  >
                    3. พฤติกรรม OSCI
                  </button>

                  <button
                    style={styles.tabBtn(
                      activeFormTab ===
                        "4"
                    )}
                    onClick={() =>
                      setActiveFormTab(
                        "4"
                      )
                    }
                  >
                    4. ภาวะแทรกซ้อนผิวหนัง
                  </button>
                </div>

                {chartData.length >
                  0 &&
                  (activeFormTab ===
                    "2" ||
                    activeFormTab ===
                      "3") && (
                    <div
                      style={{
                        width:
                          "100%",
                        height:
                          "250px",
                        marginBottom:
                          "20px"
                      }}
                    >
                      <ResponsiveContainer>
                        <LineChart
                          data={
                            chartData
                          }
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#e2e8f0"
                          />

                          <XAxis
                            dataKey="name"
                            tick={{
                              fontSize:
                                12
                            }}
                          />

                          <YAxis
                            tick={{
                              fontSize:
                                12
                            }}
                            domain={
                              activeFormTab === "3"
                                ? [0, 100]
                                : [0, FORM2_MAX_SCORE]
                            }
                            tickFormatter={(value) =>
                              activeFormTab === "3"
                                ? `${value}%`
                                : value
                            }
                          />

                          <Tooltip
                            formatter={(value) =>
                              activeFormTab === "3"
                                ? [`${Number(value).toFixed(2)}%`, "ร้อยละ"]
                                : [`${value} คะแนน`, "คะแนน"]
                            }
                          />

                          <Legend />

                          <Line
                            type="monotone"
                            dataKey="score"
                            name={
                              activeFormTab === "3"
                                ? "คะแนนรวม (ร้อยละ)"
                                : "คะแนนรวม"
                            }
                            stroke="#0f766e"
                            strokeWidth={
                              3
                            }
                            activeDot={{
                              r: 8
                            }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                <div
                  style={{
                    marginTop:
                      "15px"
                  }}
                >
                  {currentFormRecords.length ===
                  0 ? (
                    <div
                      style={{
                        textAlign:
                          "center",
                        color:
                          "#64748b",
                        padding:
                          "20px",
                        fontSize:
                          "14px",
                        backgroundColor:
                          "#f8fafc",
                        borderRadius:
                          "8px"
                      }}
                    >
                      ยังไม่มีประวัติการทำแบบประเมินชุดนี้ของผู้ป่วยรายนี้
                    </div>
                  ) : (
                    <>
                    <div
                      style={{
                        marginBottom: "15px"
                      }}
                    >
                      <label
                        htmlFor="form-record-select"
                        style={{
                          display: "block",
                          fontSize: "14px",
                          fontWeight: "bold",
                          color: "#0f766e",
                          marginBottom: "6px"
                        }}
                      >
                        🔎 เลือกดูผลการประเมินรายครั้ง
                      </label>
                      <select
                        id="form-record-select"
                        value={effectiveRecordKey}
                        onChange={(e) =>
                          setSelectedFormRecordKey(
                            e.target.value
                          )
                        }
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          fontSize: "14px",
                          fontFamily: "inherit",
                          backgroundColor: "#ffffff",
                          color: "#1e293b",
                          cursor: "pointer"
                        }}
                      >
                        <option value="all">
                          แสดงทั้งหมด ({currentFormRecords.length} ครั้ง)
                        </option>
                        {currentFormRecords.map((rec, idx) => {
                          const optionDate = rec.createdAt
                            ? new Date(
                                getRecordSeconds(rec) * 1000
                              ).toLocaleString("th-TH")
                            : "ไม่ระบุวันเวลา";
                          return (
                            <option
                              key={getFormRecordKey(rec, idx)}
                              value={getFormRecordKey(rec, idx)}
                            >
                              ครั้งที่ {currentFormRecords.length - idx} ({optionDate})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {currentFormRecords.map(
                      (
                        rec,
                        idx
                      ) => {
                        if (
                          effectiveRecordKey !== "all" &&
                          getFormRecordKey(rec, idx) !==
                            effectiveRecordKey
                        ) {
                          return null;
                        }

                        const dateStr =
                          rec.createdAt
                            ? new Date(
                                getRecordSeconds(rec) *
                                  1000
                              ).toLocaleString(
                                "th-TH"
                              )
                            : "ไม่ระบุวันเวลา";

                        const form3 =
                          activeFormTab === "3"
                            ? calculateForm3Details(rec)
                            : null;

                        const configForm =
                          FORMS_QUESTIONS_CONFIG[
                            activeFormTab
                          ] || {
                            questions:
                              []
                          };

                        return (
                          <div
                            key={
                              rec.id ||
                              idx
                            }
                            style={{
                              backgroundColor:
                                "#f8fafc",
                              border:
                                "1px solid #e2e8f0",
                              borderRadius:
                                "8px",
                              padding:
                                "16px",
                              marginBottom:
                                "15px"
                            }}
                          >
                            <div
                              style={{
                                display:
                                  "flex",
                                justifyContent:
                                  "space-between",
                                fontSize:
                                  "13px",
                                color:
                                  "#64748b",
                                marginBottom:
                                  "10px",
                                borderBottom:
                                  "1px solid #e2e8f0",
                                paddingBottom:
                                  "8px"
                              }}
                            >
                              <b>
                                รอบประเมินครั้งที่{" "}
                                {
                                  currentFormRecords.length -
                                    idx
                                }{" "}
                                (
                                {
                                  dateStr
                                }
                                )
                              </b>

                              {activeFormTab === "2" ? (
                                <span
                                  style={{
                                    color:
                                      "#0f766e",
                                    fontWeight:
                                      "600"
                                  }}
                                >
                                  คะแนนรวม:{" "}
                                  {
                                    calculateForm2Score(rec).score
                                  }{" "}
                                  / {FORM2_MAX_SCORE} คะแนน
                                </span>
                              ) : form3 ? (
                                <span
                                  style={{
                                    color:
                                      form3.passed
                                        ? "#0f766e"
                                        : "#b91c1c",
                                    fontWeight:
                                      "600"
                                  }}
                                >
                                  คะแนนรวม:{" "}
                                  {form3.percentage.toFixed(2)}% (
                                  {form3.totalScore} / {form3.maxScore}{" "}
                                  คะแนน){" "}
                                  {form3.passed
                                    ? "ผ่าน 70%"
                                    : "ต่ำกว่า 70%"}
                                </span>
                              ) : (
                                rec.totalScore !==
                                  undefined && (
                                  <span
                                    style={{
                                      color:
                                        "#0f766e",
                                      fontWeight:
                                        "600"
                                    }}
                                  >
                                    คะแนนรวม:{" "}
                                    {
                                      rec.totalScore
                                    }{" "}
                                    คะแนน
                                  </span>
                                )
                              )}
                            </div>

                            {form3 && (
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fit, minmax(180px, 1fr))",
                                  gap: "8px",
                                  marginBottom: "12px"
                                }}
                              >
                                {form3.sections.map((section) => (
                                  <div
                                    key={section.id}
                                    style={{
                                      backgroundColor: "#ffffff",
                                      border: "1px solid #e2e8f0",
                                      borderRadius: "8px",
                                      padding: "10px"
                                    }}
                                  >
                                    <div
                                      style={{
                                        fontSize: "13px",
                                        fontWeight: "700",
                                        color: "#334155"
                                      }}
                                    >
                                      {section.title}
                                    </div>
                                    <div
                                      style={{
                                        fontSize: "11px",
                                        color: "#94a3b8"
                                      }}
                                    >
                                      ข้อ {section.start}–{section.end}
                                    </div>
                                    <div
                                      style={{
                                        marginTop: "6px",
                                        fontSize: "18px",
                                        fontWeight: "800",
                                        color: section.passed
                                          ? "#0f766e"
                                          : "#b91c1c"
                                      }}
                                    >
                                      {section.percentage.toFixed(2)}%
                                    </div>
                                    <div
                                      style={{
                                        fontSize: "12px",
                                        color: "#64748b"
                                      }}
                                    >
                                      {section.score} / {section.maxScore} คะแนน ·{" "}
                                      {section.passed
                                        ? "ผ่าน"
                                        : "ต่ำกว่าเกณฑ์"}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div>
                              {configForm.questions.map(
                                (
                                  q
                                ) => {
                                  const rawAns =
                                    rec
                                      .answers?.[
                                      q.id
                                    ] ??
                                    rec[
                                      q.id
                                    ];

                                  const safeAnsText =
                                    formatAnswerValue(
                                      rawAns
                                    );

                                  return (
                                    <div
                                      key={
                                        q.id
                                      }
                                      style={
                                        styles.questionItem
                                      }
                                    >
                                      <div
                                        style={
                                          styles.questionText
                                        }
                                      >
                                        {
                                          q.text
                                        }
                                      </div>

                                      <div
                                        style={
                                          styles.answerText
                                        }
                                      >
                                        คำตอบ:{" "}
                                        {
                                          safeAnsText
                                        }
                                      </div>
                                    </div>
                                  );
                                }
                              )}
                            </div>
                          </div>
                        );
                      }
                    )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{
                ...styles.card,
                textAlign:
                  "center",
                color:
                  "#64748b",
                padding:
                  "40px"
              }}
            >
              👈 กรุณาพิมพ์ค้นหาและเลือกเลข HN ของผู้ป่วยด้านบน เพื่อดูข้อมูลและประวัติการทำแบบประเมินทั้งหมด
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

