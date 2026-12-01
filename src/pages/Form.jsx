import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import liff from "@line/liff";
import { db } from "../firebase";
import { ensurePatientAuth } from "../authService";

// เฉลยข้อสอบความรู้ (ฟอร์ม 2) ข้อ 10 เฉลย "ไม่ใช่" ตามโจทย์
const KNOWLEDGE_ANSWER_KEY = {
  q1: "ไม่ใช่", q2: "ใช่", q3: "ใช่", q4: "ใช่", q5: "ใช่",
  q6: "ใช่", q7: "ไม่ใช่", q8: "ใช่", q9: "ใช่", q10: "ไม่ใช่",
  q11: "ใช่", q12: "ไม่ใช่", q13: "ไม่ใช่", q14: "ใช่", q15: "ไม่ใช่",
  q16: "ใช่", q17: "ไม่ใช่", q18: "ไม่ใช่", q19: "ไม่ใช่", q20: "ไม่ใช่",
  q21: "ไม่ใช่", q22: "ใช่", q23: "ใช่", q24: "ไม่ใช่", q25: "ไม่ใช่",
  q26: "ใช่", q27: "ใช่", q28: "ไม่ใช่", q29: "ใช่", q30: "ใช่"
};

// โครงสร้างหมวดหมู่ย่อยสำหรับฟอร์มที่ 3 (พฤติกรรม 32 ข้อ)
const BEHAVIOR_SECTIONS = [
  {
    title: "หมวดที่ 1: การดูแลตนเอง",
    range: [1, 9],
    description: "ระดับความถี่ของพฤติกรรม (1 = ไม่เลย, 2 = นานๆ ครั้ง, 3 = ปานกลาง, 4 = บ่อยๆ, 5 = สม่ำเสมอ)"
  },
  {
    title: "หมวดที่ 2: การติดตามตนเอง",
    range: [10, 17],
    description: "ระดับความถี่ของพฤติกรรม (1 = ไม่เลย, 2 = นานๆ ครั้ง, 3 = ปานกลาง, 4 = บ่อยๆ, 5 = สม่ำเสมอ)"
  },
  {
    title: "หมวดที่ 3: การจัดการตนเอง",
    range: [18, 22],
    description: "ระดับความถี่ของพฤติกรรม (1 = ไม่เลย, 2 = นานๆ ครั้ง, 3 = ปานกลาง, 4 = บ่อยๆ, 5 = สม่ำเสมอ)"
  },
  {
    title: "หมวดที่ 4: ความมั่นใจในการดูแลตนเอง",
    range: [23, 32],
    description: "ระดับความถี่ของพฤติกรรม (1 = ไม่เลย, 2 = นานๆ ครั้ง, 3 = ปานกลาง, 4 = บ่อยๆ, 5 = สม่ำเสมอ)"
  }
];

const FORMS_QUESTIONS_CONFIG = {
  "1": {
    title: "แบบสอบถามข้อมูลส่วนบุคคล",
    instruction: "คำชี้แจง: โปรดทำเครื่องหมายเลือกหรือเติมข้อความในช่องว่างที่ตรงกับข้อมูลของท่านมากที่สุด",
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
    instruction: "คำชี้แจง: แบบสอบถามนี้ใช้วัดความรู้ในการดูแลตนเองของผู้ป่วยทวารเทียม โดยมีเกณฑ์การเลือก: ใช่ = ถูกต้อง, ไม่ใช่ = ไม่ถูกต้อง, ไม่แน่ใจ = ไม่มั่นใจ",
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
    instruction: "คำชี้แจง: แบบสอบถามมีจำนวน 32 ข้อ แบ่งเป็น 4 หมวด เกณฑ์การให้คะแนน: 5=สม่ำเสมอ, 4=บ่อยๆ, 3=ปานกลาง, 2=นานๆ ครั้ง, 1=ไม่เลย",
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
    instruction: "คำชี้แจง: ข้อ 1-3 เลือก 'มี' หรือ 'ไม่มี', ข้อ 4-6 ให้เลือกคะแนน 0 ถึง 10",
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
  page: { minHeight: "100vh", backgroundColor: "#f0fdf4", padding: "20px 15px", fontFamily: "'Sarabun', sans-serif" },
  container: { maxWidth: "650px", margin: "0 auto" },
  backBtn: { backgroundColor: "#ffffff", border: "1px solid #cbd5e1", color: "#0f766e", padding: "10px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: "bold", marginBottom: "16px", display: "inline-flex", alignItems: "center", gap: "6px" },
  card: { backgroundColor: "#ffffff", borderRadius: "16px", padding: "24px", boxShadow: "0 4px 12px rgba(0,0,0,0.05)", border: "1px solid #e2e8f0" },
  title: { fontSize: "20px", fontWeight: "bold", color: "#065f46", marginBottom: "8px", textAlign: "center" },
  infoBox: { backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", padding: "14px", marginBottom: "20px", fontSize: "14px", color: "#047857", whiteSpace: "pre-line", lineHeight: "1.6" },
  sectionHeader: { backgroundColor: "#0f766e", color: "#ffffff", padding: "10px 14px", borderRadius: "8px", fontSize: "16px", fontWeight: "bold", marginTop: "20px", marginBottom: "12px" },
  questionItem: { backgroundColor: "#f8fafc", padding: "14px", borderRadius: "10px", marginBottom: "14px", border: "1px solid #e2e8f0" },
  questionText: { fontSize: "15px", fontWeight: "600", color: "#1e293b", marginBottom: "10px" },
  optionsGroup: { display: "flex", flexDirection: "column", gap: "8px" },
  optionLabel: { display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", backgroundColor: "#ffffff", borderRadius: "8px", border: "1px solid #cbd5e1", cursor: "pointer", fontSize: "14px", color: "#334155" },
  radioInput: { accentColor: "#0f766e", width: "18px", height: "18px", cursor: "pointer" },
  otherInput: { width: "calc(100% - 24px)", marginLeft: "24px", marginTop: "6px", padding: "10px 12px", borderRadius: "8px", border: "1px solid #0f766e", fontSize: "14px", outline: "none", boxSizing: "border-box", backgroundColor: "#ffffff", color: "#1e293b" },
  input: { width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px", outline: "none", boxSizing: "border-box", backgroundColor: "#ffffff", color: "#1e293b", marginTop: "6px" },
  scoreButtonsContainer: { display: "flex", flexWrap: "wrap", gap: "6px", justifyContent: "center", marginTop: "8px" },
  scoreBtn: { flex: "1 1 35px", maxWidth: "45px", height: "42px", borderRadius: "8px", border: "1px solid", fontSize: "14px", fontWeight: "bold", cursor: "pointer" },
  submitBtn: { width: "100%", backgroundColor: "#0f766e", color: "#ffffff", padding: "14px", borderRadius: "10px", border: "none", fontSize: "16px", fontWeight: "bold", cursor: "pointer", marginTop: "20px", boxShadow: "0 4px 6px rgba(15, 118, 110, 0.2)" }
};

export default function Form() {
  const { formType } = useParams();
  const navigate = useNavigate();
  const currentForm = FORMS_QUESTIONS_CONFIG[formType] || FORMS_QUESTIONS_CONFIG["1"];

  const [answers, setAnswers] = useState({});
  const [otherInputs, setOtherInputs] = useState({});
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);

  // 1. บังคับล็อกอิน/ยืนยันตัวตนผ่าน LIFF ก่อนทำแบบฟอร์มเพื่อเก็บประวัติ
  useEffect(() => {
    const initLiff = async () => {
      try {
        await liff.init({ liffId: "2011162365-bAx1THHG" });
        if (window.location.search.includes('code=')) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        if (liff.isLoggedIn()) {
          const profile = await liff.getProfile();
          await ensurePatientAuth();   // 🔐 ยืนยันตัวตนกับ Firebase ก่อนบันทึกแบบประเมิน
          setUserId(profile.userId);
        } else {
          // หากรันในเบราว์เซอร์ปกติหรือทดสอบ
          setUserId("test_user_local");
        }
      } catch (err) {
        console.error("LIFF init error:", err);
        setUserId("test_user_local");
      } finally {
        setIsInitializing(false);
      }
    };
    initLiff();
  }, []);

  const handleChange = (qId, value) => {
    setAnswers((prev) => ({ ...prev, [qId]: value }));
    // ถ้าเปลี่ยนไปเลือกตัวเลือกอื่นที่ไม่ใช่ "อื่นๆ" ให้ล้างข้อความที่พิมพ์ไว้
    if (value !== "อื่นๆ") {
      setOtherInputs((prev) => ({ ...prev, [qId]: "" }));
    }
  };

  const handleCheckboxChange = (qId, option) => {
    setAnswers((prev) => {
      const currentList = prev[qId] || [];
      if (option === "ไม่มีโรคประจำตัว") {
        return { ...prev, [qId]: ["ไม่มีโรคประจำตัว"] };
      }
      let updated;
      if (currentList.includes(option)) {
        updated = currentList.filter((item) => item !== option && item !== "ไม่มีโรคประจำตัว");
      } else {
        updated = [...currentList.filter((item) => item !== "ไม่มีโรคประจำตัว"), option];
      }
      return { ...prev, [qId]: updated };
    });
    // ถ้าเลือก "ไม่มีโรคประจำตัว" หรือติ๊ก "อื่นๆ" ออก ให้ล้างข้อความที่พิมพ์ไว้
    const currentList = answers[qId] || [];
    if (option === "ไม่มีโรคประจำตัว" || (option === "อื่นๆ" && currentList.includes("อื่นๆ"))) {
      setOtherInputs((prev) => ({ ...prev, [qId]: "" }));
    }
  };

  const handleSubCheckboxChange = (qId, subOpt) => {
    setAnswers((prev) => {
      const currentObj = prev[qId] || {};
      const currentList = currentObj.sources || [];
      let updated;
      if (currentList.includes(subOpt)) {
        updated = currentList.filter((item) => item !== subOpt);
      } else {
        updated = [...currentList, subOpt];
      }
      return { ...prev, [qId]: { ...currentObj, sources: updated } };
    });
  };

  const handleConditionalRadioChange = (qId, mainVal) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { main: mainVal, sources: mainVal === "เคย" ? (prev[qId]?.sources || []) : [] }
    }));
  };

  const handleOtherInputChange = (qId, text) => {
    setOtherInputs((prev) => ({ ...prev, [qId]: text }));
  };

  // 2. คำนวณคะแนนและ % ตัดที่ 70% แยกตามด้านและภาพรวม
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId) {
      alert("กำลังตรวจสอบข้อมูลผู้ใช้ กรุณารอสักครู่...");
      return;
    }

    setLoading(true);
    try {
      const sanitizedAnswers = {};
      Object.keys(answers).forEach((qId) => {
        const val = answers[qId];
        if (typeof val === "object" && val !== null) {
          if (val.sources) {
            sanitizedAnswers[qId] = `หลัก: ${val.main} | แหล่งที่มา: ${val.sources.join(", ")}`;
          } else if (Array.isArray(val)) {
            sanitizedAnswers[qId] = val.join(", ");
          } else {
            sanitizedAnswers[qId] = JSON.stringify(val);
          }
        } else {
          sanitizedAnswers[qId] = val;
        }
      });

      Object.keys(otherInputs).forEach((qId) => {
        if (otherInputs[qId]) {
          sanitizedAnswers[`${qId}_other`] = otherInputs[qId];
        }
      });

      let scoreData = {};
      let totalScore = 0;
      let maxTotalScore = 0;

      if (formType === "2") {
        // แบบสอบถามความรู้ (30 ข้อ)
        let correctCount = 0;
        Object.keys(answers).forEach((qId) => {
          if (answers[qId] === KNOWLEDGE_ANSWER_KEY[qId]) {
            correctCount += 1;
          }
        });
        totalScore = correctCount;
        maxTotalScore = 30;
        const percent = (totalScore / maxTotalScore) * 100;
        scoreData = {
          totalScore,
          maxScore: maxTotalScore,
          percent: percent.toFixed(2),
          passed: percent >= 70
        };
      } else if (formType === "3") {
        // แบบพฤติกรรม (32 ข้อ) แยก 4 ด้าน
        let sectionScores = {};
        let grandTotal = 0;

        BEHAVIOR_SECTIONS.forEach((sec, idx) => {
          let secSum = 0;
          let secMax = (sec.range[1] - sec.range[0] + 1) * 5; // คะแนนเต็มสูงสุดต่อด้าน (ข้อละ 5)
          for (let i = sec.range[0]; i <= sec.range[1]; i++) {
            const val = Number(answers[`q${i}`]) || 0;
            secSum += val;
          }
          grandTotal += secSum;
          const secPercent = (secSum / secMax) * 100;
          sectionScores[`section_${idx + 1}`] = {
            title: sec.title,
            score: secSum,
            maxScore: secMax,
            percent: secPercent.toFixed(2),
            passed: secPercent >= 70
          };
        });

        totalScore = grandTotal;
        maxTotalScore = 32 * 5; // 160 คะแนนเต็ม
        const overallPercent = (totalScore / maxTotalScore) * 100;

        scoreData = {
          sectionScores,
          totalScore,
          maxScore: maxTotalScore,
          percent: overallPercent.toFixed(2),
          passed: overallPercent >= 70
        };
      } else if (formType === "4") {
        // ภาวะแทรกซ้อน (เฉพาะข้อ 4-6)
        let sumScore = 0;
        ["q4", "q5", "q6"].forEach((qId) => {
          const num = Number(answers[qId]) || 0;
          sumScore += num;
        });
        totalScore = sumScore;
        maxTotalScore = 30; // 3 ข้อละ 10 คะแนน
        const percent = (totalScore / maxTotalScore) * 100;
        scoreData = {
          totalScore,
          maxScore: maxTotalScore,
          percent: percent.toFixed(2),
          passed: percent >= 70
        };
      }

      await addDoc(collection(db, "ostomy_assessments"), {
        userId: userId,
        formType: formType || "1",
        formTitle: currentForm.title,
        answers: sanitizedAnswers,
        scoreData: Object.keys(scoreData).length > 0 ? scoreData : null,
        createdAt: serverTimestamp()
      });

      alert("บันทึกข้อมูลแบบประเมินสำเร็จ!");
      navigate("/history");
    } catch (err) {
      console.error("Error saving assessment:", err);
      alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  if (isInitializing) {
    return <div style={styles.page}><div style={{ textAlign: "center", marginTop: "50px", color: "#0f766e" }}>กำลังเตรียมระบบและตรวจสอบข้อมูลผู้ใช้... ⏳</div></div>;
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <button onClick={() => navigate("/form")} style={styles.backBtn}>
          ⬅ กลับไปหน้าเลือกแบบประเมิน
        </button>

        <div style={styles.card}>
          <h2 style={styles.title}>{currentForm.title}</h2>
          
          {currentForm.instruction && (
            <div style={styles.infoBox}>
              <b>คำชี้แจง:</b><br />
              {currentForm.instruction}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {currentForm.questions.map((q, index) => {
              // แทรกหัวข้อส่วนย่อย สำหรับฟอร์มที่ 3 ตามเงื่อนไข 4 ด้าน
              let sectionHeader = null;
              if (formType === "3") {
                const qNum = parseInt(q.id.replace("q", ""));
                const matchedSec = BEHAVIOR_SECTIONS.find(sec => qNum === sec.range[0]);
                if (matchedSec) {
                  sectionHeader = (
                    <div key={`sec-${q.id}`} style={styles.sectionHeader}>
                      {matchedSec.title}
                      <div style={{ fontSize: "12px", fontWeight: "normal", opacity: 0.9 }}>{matchedSec.description}</div>
                    </div>
                  );
                }
              }

              const qType = q.type || (formType === "2" ? "knowledge" : formType === "3" ? "scale5" : formType === "4" && q.id >= "q4" ? "scale10" : "text");

              return (
                <React.Fragment key={q.id}>
                  {sectionHeader}
                  <div style={styles.questionItem}>
                    <div style={styles.questionText}>{q.text}</div>

                    {qType === "radio" && (
                      <div style={styles.optionsGroup}>
                        {q.options.map((opt) => {
                          const isSelected = answers[q.id] === opt;
                          return (
                            <div key={opt}>
                              <label style={styles.optionLabel}>
                                <input
                                  type="radio"
                                  name={q.id}
                                  value={opt}
                                  checked={isSelected}
                                  onChange={() => handleChange(q.id, opt)}
                                  style={styles.radioInput}
                                  required
                                />
                                <span>{opt}</span>
                              </label>
                              {opt === "อื่นๆ" && isSelected && (
                                <input
                                  type="text"
                                  placeholder="โปรดระบุ..."
                                  value={otherInputs[q.id] || ""}
                                  onChange={(e) => handleOtherInputChange(q.id, e.target.value)}
                                  style={styles.otherInput}
                                  autoFocus
                                  required
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {qType === "conditional_radio" && (
                      <div style={styles.optionsGroup}>
                        {q.options.map((opt) => {
                          const currentAns = answers[q.id] || {};
                          const isSelected = currentAns.main === opt;
                          return (
                            <div key={opt}>
                              <label style={styles.optionLabel}>
                                <input
                                  type="radio"
                                  name={q.id}
                                  value={opt}
                                  checked={isSelected}
                                  onChange={() => handleConditionalRadioChange(q.id, opt)}
                                  style={styles.radioInput}
                                  required
                                />
                                <span>{opt}</span>
                              </label>
                              {opt === "เคย" && isSelected && (
                                <div style={{ marginLeft: "24px", marginTop: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
                                  <div style={{ fontSize: "13px", fontWeight: "bold", color: "#047857" }}>โปรดระบุแหล่งที่ได้รับความรู้ (เลือกได้มากกว่า 1 ข้อ):</div>
                                  {q.subOptions.map((subOpt) => {
                                    const subList = currentAns.sources || [];
                                    const isSubChecked = subList.includes(subOpt);
                                    return (
                                      <label key={subOpt} style={styles.optionLabel}>
                                        <input
                                          type="checkbox"
                                          checked={isSubChecked}
                                          onChange={() => handleSubCheckboxChange(q.id, subOpt)}
                                          style={styles.radioInput}
                                        />
                                        <span>{subOpt}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {qType === "checkbox" && (
                      <div style={styles.optionsGroup}>
                        {q.options.map((opt) => {
                          const selectedList = answers[q.id] || [];
                          const isChecked = selectedList.includes(opt);
                          return (
                            <div key={opt}>
                              <label style={styles.optionLabel}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleCheckboxChange(q.id, opt)}
                                  style={styles.radioInput}
                                />
                                <span>{opt}</span>
                              </label>
                              {opt === "อื่นๆ" && isChecked && (
                                <input
                                  type="text"
                                  placeholder="โปรดระบุโรคประจำตัวอื่นๆ..."
                                  value={otherInputs[q.id] || ""}
                                  onChange={(e) => handleOtherInputChange(q.id, e.target.value)}
                                  style={styles.otherInput}
                                  autoFocus
                                  required
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {qType === "text" && (
                      <input
                        type="text"
                        placeholder={q.placeholder || "กรอกคำตอบ..."}
                        value={answers[q.id] || ""}
                        onChange={(e) => handleChange(q.id, e.target.value)}
                        style={styles.input}
                        required
                      />
                    )}

                    {qType === "knowledge" && (
                      <div style={styles.optionsGroup}>
                        {["ใช่", "ไม่ใช่", "ไม่แน่ใจ"].map((opt) => (
                          <label key={opt} style={styles.optionLabel}>
                            <input
                              type="radio"
                              name={q.id}
                              value={opt}
                              checked={answers[q.id] === opt}
                              onChange={() => handleChange(q.id, opt)}
                              style={styles.radioInput}
                              required
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {qType === "scale5" && (
                      <div style={styles.optionsGroup}>
                        {[
                          { val: 5, label: "5 - สม่ำเสมอ (ตลอด 7 วัน/สัปดาห์)" },
                          { val: 4, label: "4 - บ่อย ๆ (5-6 วัน/สัปดาห์)" },
                          { val: 3, label: "3 - ปานกลาง (3-4 วัน/สัปดาห์)" },
                          { val: 2, label: "2 - นาน ๆ ครั้ง (1-2 วัน/สัปดาห์)" },
                          { val: 1, label: "1 - ไม่เลย (ไม่เคยปฏิบัติเลย)" }
                        ].map((item) => (
                          <label key={item.val} style={styles.optionLabel}>
                            <input
                              type="radio"
                              name={q.id}
                              value={item.val}
                              checked={Number(answers[q.id]) === item.val}
                              onChange={() => handleChange(q.id, item.val)}
                              style={styles.radioInput}
                              required
                            />
                            <span style={{ fontWeight: Number(answers[q.id]) === item.val ? "bold" : "normal", color: Number(answers[q.id]) === item.val ? "#047857" : "#334155" }}>
                              {item.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}

                    {qType === "scale10" && (
                      <div style={styles.scoreButtonsContainer}>
                        {[...Array(11)].map((_, num) => {
                          const isSelected = Number(answers[q.id]) === num;
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() => handleChange(q.id, num)}
                              style={{
                                ...styles.scoreBtn,
                                backgroundColor: isSelected ? "#059669" : "#ffffff",
                                color: isSelected ? "#ffffff" : "#334155",
                                borderColor: isSelected ? "#047857" : "#cbd5e1"
                              }}
                            >
                              {num}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}

            <button type="submit" disabled={loading} style={styles.submitBtn}>
              {loading ? "กำลังบันทึก..." : "📥 ส่งแบบประเมินและบันทึกคะแนนรวม"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}