import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { ensurePatientAuth, authFetch } from "../authService"; 
import liff from "@line/liff";

function Register() {
  const navigate = useNavigate();
  const location = useLocation();

  const isEditMode = location.state?.mode === "edit";
  const oldData = location.state?.userData || {};
  
  const [userId, setUserId] = useState(location.state?.userId || oldData.userId || "");
  const [displayName, setDisplayName] = useState(location.state?.displayName || oldData.displayName || "");
  const [pictureUrl, setPictureUrl] = useState(location.state?.pictureUrl || oldData.pictureUrl || "");

  // ตั้งค่า State เริ่มต้นเป็นค่าว่างทั้งหมด
  const [formData, setFormData] = useState({
    // 📌 แก้ไขจาก hn เป็น patientHN
    patientHN: oldData.patientHN || oldData.hn || "", 
    prefix: oldData.prefix || "", 
    firstName: oldData.firstName || "", 
    lastName: oldData.lastName || "",
    birthDate: oldData.birthDate || "", 
    age: oldData.age || "", 
    nationality: oldData.nationality || "", 
    
    addrNo: oldData.addrNo || "", 
    addrMoo: oldData.addrMoo || "", 
    addrVillage: oldData.addrVillage || "", 
    addrSoi: oldData.addrSoi || "",
    addrRoad: oldData.addrRoad || "", 
    addrSubDistrict: oldData.addrSubDistrict || "", 
    addrDistrict: oldData.addrDistrict || "",
    addrProvince: oldData.addrProvince || "", 
    addrZip: oldData.addrZip || "",
    phoneHome: oldData.phoneHome || "", 
    phoneMobile: oldData.phoneMobile || "", 
    email: oldData.email || "",
    emgName: oldData.emgName || "", 
    emgPhone: oldData.emgPhone || "", 
    emgEmail: oldData.emgEmail || "",
    allergyHistory: oldData.allergyHistory || "", 
    allergyFood: oldData.allergyFood || "", 
    allergyDrug: oldData.allergyDrug || "",

    // ส่วนที่ 1: ข้อมูลส่วนบุคคล (เพิ่มจาก PDF)
    gender: oldData.gender || "", 
    maritalStatus: oldData.maritalStatus || "", 
    educationLevel: oldData.educationLevel || "", 
    educationOther: oldData.educationOther || "",
    occupation: oldData.occupation || "",
    occupationOther: oldData.occupationOther || "",
    monthlyIncome: oldData.monthlyIncome || "", 
    incomeSufficiency: oldData.incomeSufficiency || "",
    medicalRight: oldData.medicalRight || "", 
    
    // ผู้ดูแล
    hasCaregiver: oldData.hasCaregiver || "", 
    caregiverRelation: oldData.caregiverRelation || "", 
    caregiverRelationOther: oldData.caregiverRelationOther || "",
    caregiverName: oldData.caregiverName || "",
    caregiverPhone: oldData.caregiverPhone || "",

    // โรคประจำตัว
    hasUnderlyingDisease: oldData.hasUnderlyingDisease || "", 
    underlyingDiseases: oldData.underlyingDiseases || [], 
    underlyingDiseaseOther: oldData.underlyingDiseaseOther || "",
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isChecking, setIsChecking] = useState(true);

  const checkUserExists = async (uid) => {
    if (isEditMode) {
        setIsChecking(false);
        return false; 
    }

    try {
      const docRef = doc(db, "users", uid);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        alert("คุณเคยลงทะเบียนแล้ว กรุณาตรวจสอบข้อมูลที่หน้าโปรไฟล์");
        navigate("/profile");
        return true;
      }
      return false;
    } catch (error) {
      console.error("Check User Error:", error);
      return false;
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    const initLiff = async () => {
      if (userId) {
        try { await ensurePatientAuth(); } catch (err) { console.error("Auth Error", err); }   // 🔐
        await checkUserExists(userId);
        return;
      }

      try {
        await liff.init({ liffId: "2011162365-bAx1THHG" }); 
        
        if (liff.isLoggedIn()) {
          const profile = await liff.getProfile();
          setUserId(profile.userId);
          setDisplayName(profile.displayName);
          setPictureUrl(profile.pictureUrl);
          await ensurePatientAuth();   // 🔐 ยืนยันตัวตนกับ Firebase ก่อนอ่าน/เขียนข้อมูล
          await checkUserExists(profile.userId);
        } else {
          liff.login();
        }
      } catch (err) {
        console.error("LIFF Error", err);
        setIsChecking(false);
      }
    };
    initLiff();
  }, []);

  useEffect(() => {
    if (formData.birthDate) {
      const birth = new Date(formData.birthDate);
      const today = new Date();
      let age = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
        age--;
      }
      setFormData(prev => ({ ...prev, age: age >= 0 ? age : 0 }));
    }
  }, [formData.birthDate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleDiseaseChange = (e) => {
    const { value, checked } = e.target;
    setFormData((prev) => {
      const newDiseases = checked
        ? [...prev.underlyingDiseases, value]
        : prev.underlyingDiseases.filter((d) => d !== value);
      return { ...prev, underlyingDiseases: newDiseases };
    });
  };

  const changeRichMenu = async (uid) => {
    try {
      const apiUrl = "https://chahmenu-znnh4nbudq-uc.a.run.app"; 
      await authFetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: uid }),
      });
    } catch (error) {
      console.error("Rich menu error:", error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (!isEditMode) {
        const docRef = doc(db, "users", userId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            alert("มีข้อมูลอยู่แล้ว");
            navigate("/profile");
            return;
        }
      }

      const finalData = { ...formData };
      
      // ล้างข้อมูลถ้าไม่ได้เลือกเงื่อนไขหลัก
      if (finalData.allergyHistory === "no") {
        finalData.allergyFood = "-";
        finalData.allergyDrug = "-";
      }
      if (finalData.hasCaregiver === "no") {
        finalData.caregiverName = "-";
        finalData.caregiverRelation = "-";
        finalData.caregiverRelationOther = "-";
        finalData.caregiverPhone = "-";
      }
      if (finalData.hasUnderlyingDisease === "ไม่มีโรคประจำตัว") {
        finalData.underlyingDiseases = [];
        finalData.underlyingDiseaseOther = "-";
      }

      await setDoc(doc(db, "users", userId), {
        userId, displayName, pictureUrl,
        role: "patient", ...finalData, updatedAt: new Date()
      });

      if (!isEditMode) {
         await changeRichMenu(userId); 
      }
      
      alert(isEditMode ? "✅ แก้ไขข้อมูลสำเร็จ!" : "✅ ลงทะเบียนสำเร็จ!");
      
      // เปลี่ยนหน้าหลังบันทึกเสร็จ
      setTimeout(() => {
         navigate("/profile");
      }, 1000);

    } catch (error) {
      console.error("Save Error: ", error);
      alert("❌ เกิดข้อผิดพลาด กรุณาลองใหม่");
    } finally {
      setIsLoading(false);
    }
  };

  const styles = {
    pageBackground: {
      backgroundColor: "#EAF7EF", 
      minHeight: "100vh",
      display: "flex",
      justifyContent: "center",
      fontFamily: "'Sarabun', 'Kanit', sans-serif"
    },
    container: {
      width: "100%",
      maxWidth: "800px", 
      paddingBottom: "40px",
      boxSizing: "border-box"
    },
    header: { padding: "30px 20px 20px 20px", textAlign: "center", color: "#333" },
    profileImg: {
      width: "80px", height:"80px", borderRadius: "50%", 
      border: "4px solid rgba(255,255,255,0.3)", marginBottom: "10px",
      boxShadow: "0 4px 10px rgba(0,0,0,0.1)", objectFit: "cover"
    },
    section: {
      backgroundColor: "white", margin: "0 15px 20px 15px", padding: "20px",
      borderRadius: "16px", boxShadow: "0 4px 15px rgba(0,0,0,0.1)"
    },
    sectionTitle: {
      color: "#008D45", borderBottom: "2px solid #E8F5E9", paddingBottom: "10px",
      marginBottom: "20px", fontSize: "20px", fontWeight: "bold",
      display: "flex", alignItems: "center", gap: "8px"
    },
    formGroup: { marginBottom: "15px" },
    labelMain: { display: "block", fontSize: "18px", color: "#444", fontWeight: "600", marginBottom: "5px" },
    labelSub: { fontSize: "18px", color: "#888", marginLeft: "5px", fontWeight: "normal" },
    input: {
      width: "100%", padding: "12px", border: "1px solid #ddd", borderRadius: "8px", 
      fontSize: "18px", backgroundColor: "#F9F9F9", boxSizing: "border-box", outline: "none"
    },
    row: { display: "flex", gap: "15px", marginBottom: "15px", flexWrap: "wrap" },
    col: { flex: 1, minWidth: "200px" },
    radioLabel: { display: "flex", alignItems: "center", cursor: "pointer", fontSize: "18px", marginBottom: "8px" },
    radioInput: { width: "20px", height: "20px", accentColor: "#008D45", marginRight: "10px" },
    btn: {
      width: "100%", padding: "16px", backgroundColor: "white", color: "#008D45",
      border: "2px solid #008D45", borderRadius: "30px", fontSize: "20px", fontWeight: "bold",
      cursor: isLoading ? "not-allowed" : "pointer", marginTop: "10px",
      boxShadow: "0 4px 12px rgba(0,0,0,0.15)", transition: "transform 0.1s"
    },
    btnContainer: { padding: "0 15px 20px 15px" },
    loadingContainer: {
        display: "flex", justifyContent: "center", alignItems: "center", 
        height: "100vh", backgroundColor: "#EAF7EF", color: "#333", flexDirection: "column"
    }
  };

  const Label = ({ th, en, required }) => (
    <label style={styles.labelMain}>
      {th} {en && <span style={styles.labelSub}>({en})</span>}
      {required && <span style={{color: "#D32F2F", marginLeft: "2px"}}>*</span>}
    </label>
  );

  if (isChecking) {
    return (
      <div style={styles.loadingContainer}>
        <div style={{ fontSize: "24px", fontWeight: "bold" }}>กำลังตรวจสอบข้อมูล...</div>
      </div>
    );
  }

  return (
    <div style={styles.pageBackground}>
      <div style={styles.container}>
        <div style={styles.header}>
          {pictureUrl && <img src={pictureUrl} alt="profile" style={styles.profileImg} />}
          <h3 style={{ margin: "0 0 5px 0", fontSize: "24px" }}>
              {isEditMode ? "แก้ไขข้อมูลผู้ป่วย" : "แบบสอบถามข้อมูลส่วนบุคคล"}
          </h3>
          <p style={{ margin: 0, fontSize: "18px", opacity: 0.9 }}>
              {isEditMode ? "ปรับปรุงข้อมูลล่าสุด" : `ยินดีต้อนรับ, คุณ ${displayName}`}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          
          {/* ข้อมูลทั่วไป (จากโครงสร้างเดิม) */}
          <div style={styles.section}>
            <div style={styles.sectionTitle}>📝 ข้อมูลทั่วไป</div>
            
            <div style={styles.formGroup}>
              <Label th="เลข HN" en="Hospital Number" />
              {/* 📌 แก้ไข name และ value เป็น patientHN */}
              <input type="text" name="patientHN" value={formData.patientHN} onChange={handleChange} style={styles.input} placeholder="ระบุเลข HN (ถ้ามี)" />
            </div>

            <div style={styles.row}>
              <div style={{...styles.col, flex: 0.4}}>
                <Label th="คำนำหน้า" required />
                <select name="prefix" value={formData.prefix} onChange={handleChange} style={styles.input} required>
                  <option value="" disabled>-- เลือก --</option>
                  <option value="นาย">นาย</option>
                  <option value="นาง">นาง</option>
                  <option value="น.ส.">น.ส.</option>
                  <option value="ด.ช.">ด.ช.</option>
                  <option value="ด.ญ.">ด.ญ.</option>
                </select>
              </div>
              <div style={styles.col}>
                <Label th="สัญชาติ" />
                <input type="text" name="nationality" value={formData.nationality} onChange={handleChange} style={styles.input} />
              </div>
            </div>

            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="ชื่อจริง" required />
                <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} style={styles.input} required />
              </div>
              <div style={styles.col}>
                <Label th="นามสกุล" required />
                <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} style={styles.input} required />
              </div>
            </div>

            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="1. เพศ" required />
                <div style={{ display: "flex", gap: "20px", marginTop: "10px" }}>
                  <label style={styles.radioLabel}>
                    <input type="radio" name="gender" value="ชาย" checked={formData.gender === "ชาย"} onChange={handleChange} style={styles.radioInput} required /> ชาย
                  </label>
                  <label style={styles.radioLabel}>
                    <input type="radio" name="gender" value="หญิง" checked={formData.gender === "หญิง"} onChange={handleChange} style={styles.radioInput} required /> หญิง
                  </label>
                </div>
              </div>
            </div>

            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="2. วันเกิด" required />
                <input type="date" name="birthDate" value={formData.birthDate} onChange={handleChange} style={styles.input} required />
              </div>
              <div style={{...styles.col, flex: 0.4}}>
                <Label th="อายุ" en="ปี" />
                <input type="number" name="age" value={formData.age} readOnly style={{...styles.input, backgroundColor: "#eee"}} />
              </div>
            </div>

            <div style={styles.formGroup}>
              <Label th="3. สถานภาพสมรส" />
              <div style={{ display: "flex", gap: "20px", flexWrap: "wrap", marginTop: "10px" }}>
                {["โสด", "คู่", "หม้าย/หย่า/แยก"].map(status => (
                  <label key={status} style={styles.radioLabel}>
                    <input type="radio" name="maritalStatus" value={status} checked={formData.maritalStatus === status} onChange={handleChange} style={styles.radioInput} /> {status}
                  </label>
                ))}
              </div>
            </div>

            <div style={styles.formGroup}>
              <Label th="4. ระดับการศึกษา" />
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                {["ไม่ได้รับการศึกษา", "ประถมศึกษา", "มัธยมศึกษา", "ประกาศนียบัตรหรืออนุปริญญา", "ปริญญาตรี", "ปริญญาโทหรือสูงกว่า", "อื่นๆ"].map(edu => (
                  <label key={edu} style={styles.radioLabel}>
                    <input type="radio" name="educationLevel" value={edu} checked={formData.educationLevel === edu} onChange={handleChange} style={styles.radioInput} /> {edu}
                  </label>
                ))}
              </div>
              {formData.educationLevel === "อื่นๆ" && (
                <input type="text" name="educationOther" value={formData.educationOther} onChange={handleChange} style={{...styles.input, marginTop: "10px"}} placeholder="โปรดระบุระดับการศึกษา..." />
              )}
            </div>

            <div style={styles.formGroup}>
              <Label th="5. อาชีพ" />
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                {["ข้าราชการ/รัฐวิสาหกิจ", "ธุรกิจส่วนตัว/ค้าขาย", "เกษตรกรรม (ทำไร่/ทำนา ทำสวน)", "รับจ้าง/ลูกจ้าง", "เกษียณอายุราชการ", "ไม่ได้ประกอบอาชีพ", "อื่นๆ"].map(occ => (
                  <label key={occ} style={styles.radioLabel}>
                    <input type="radio" name="occupation" value={occ} checked={formData.occupation === occ} onChange={handleChange} style={styles.radioInput} /> {occ}
                  </label>
                ))}
              </div>
              {formData.occupation === "อื่นๆ" && (
                <input type="text" name="occupationOther" value={formData.occupationOther} onChange={handleChange} style={{...styles.input, marginTop: "10px"}} placeholder="โปรดระบุอาชีพ..." />
              )}
            </div>

            <div style={styles.formGroup}>
              <Label th="6. รายได้เฉลี่ยของครอบครัวต่อเดือน" en="บาท" />
              <input type="number" name="monthlyIncome" value={formData.monthlyIncome} onChange={handleChange} style={styles.input} placeholder="ระบุจำนวนเงิน..." />
            </div>

            <div style={styles.formGroup}>
              <Label th="7. ความเพียงพอของรายได้" />
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                {["ไม่เพียงพอ", "เพียงพอแต่ไม่เหลือเก็บ", "เพียงพอและมีเงินเก็บ"].map(suff => (
                  <label key={suff} style={styles.radioLabel}>
                    <input type="radio" name="incomeSufficiency" value={suff} checked={formData.incomeSufficiency === suff} onChange={handleChange} style={styles.radioInput} /> {suff}
                  </label>
                ))}
              </div>
            </div>

            <div style={styles.formGroup}>
              <Label th="8. สิทธิการรักษา" />
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                {["ประกันสุขภาพถ้วนหน้า (บัตรทอง)", "ประกันสังคม", "สวัสดิการข้าราชการ (เบิกจ่ายตรง)", "จ่ายเงินเอง"].map(right => (
                  <label key={right} style={styles.radioLabel}>
                    <input type="radio" name="medicalRight" value={right} checked={formData.medicalRight === right} onChange={handleChange} style={styles.radioInput} /> {right}
                  </label>
                ))}
              </div>
            </div>

            <div style={styles.formGroup}>
              <Label th="9. ผู้ดูแล" />
              <div style={{ display: "flex", gap: "20px", marginTop: "10px" }}>
                <label style={styles.radioLabel}>
                  <input type="radio" name="hasCaregiver" value="no" checked={formData.hasCaregiver === "no"} onChange={handleChange} style={styles.radioInput} /> ไม่มีผู้ดูแล
                </label>
                <label style={styles.radioLabel}>
                  <input type="radio" name="hasCaregiver" value="yes" checked={formData.hasCaregiver === "yes"} onChange={handleChange} style={styles.radioInput} /> มีผู้ดูแล
                </label>
              </div>

              {formData.hasCaregiver === "yes" && (
                <div style={{ marginTop: "15px", padding: "15px", backgroundColor: "#F9F9F9", borderRadius: "8px", border: "1px dashed #ccc" }}>
                  <Label th="ความสัมพันธ์ของผู้ดูแล" required />
                  <div style={{ display: "flex", gap: "20px", marginBottom: "10px", flexWrap: "wrap" }}>
                    {["บุตรชาย/บุตรสาว", "บิดามารดา", "อื่นๆ"].map(rel => (
                      <label key={rel} style={styles.radioLabel}>
                        <input type="radio" name="caregiverRelation" value={rel} checked={formData.caregiverRelation === rel} onChange={handleChange} style={styles.radioInput} /> {rel}
                      </label>
                    ))}
                  </div>
                  {formData.caregiverRelation === "อื่นๆ" && (
                    <input type="text" name="caregiverRelationOther" value={formData.caregiverRelationOther} onChange={handleChange} style={{...styles.input, marginBottom: "15px"}} placeholder="โปรดระบุความสัมพันธ์..." />
                  )}

                  <Label th="ชื่อ-นามสกุล ผู้ดูแล" required />
                  <input type="text" name="caregiverName" value={formData.caregiverName} onChange={handleChange} style={{...styles.input, marginBottom: "15px"}} placeholder="ระบุชื่อ-นามสกุล..." />
                  
                  <Label th="เบอร์โทรศัพท์ผู้ดูแล" required />
                  <input type="tel" name="caregiverPhone" value={formData.caregiverPhone} onChange={handleChange} style={styles.input} placeholder="เบอร์โทรติดต่อ..." />
                </div>
              )}
            </div>

            <div style={styles.formGroup}>
              <Label th="10. ท่านมีโรคประจำตัวหรือไม่" />
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                <label style={styles.radioLabel}>
                  <input type="radio" name="hasUnderlyingDisease" value="ไม่มีโรคประจำตัว" checked={formData.hasUnderlyingDisease === "ไม่มีโรคประจำตัว"} onChange={handleChange} style={styles.radioInput} /> 1. ไม่มีโรคประจำตัว
                </label>
                <label style={styles.radioLabel}>
                  <input type="radio" name="hasUnderlyingDisease" value="มีโรคประจำตัว" checked={formData.hasUnderlyingDisease === "มีโรคประจำตัว"} onChange={handleChange} style={styles.radioInput} /> 2. มีโรคประจำตัว (เลือกได้มากกว่า 1 ข้อ)
                </label>
              </div>

              {formData.hasUnderlyingDisease === "มีโรคประจำตัว" && (
                <div style={{ marginTop: "10px", padding: "15px", backgroundColor: "#F9F9F9", borderRadius: "8px", border: "1px dashed #ccc" }}>
                  {["เบาหวาน", "ความดันโลหิตสูง", "ไขมันในเลือดสูง", "ไตเรื้อรัง", "โรคหัวใจ", "โรคถุงลมโป่งพอง", "โรคอื่นๆ"].map(disease => (
                    <label key={disease} style={{...styles.radioLabel, marginBottom: "10px"}}>
                      <input 
                        type="checkbox" value={disease} 
                        checked={formData.underlyingDiseases.includes(disease)} 
                        onChange={handleDiseaseChange} 
                        style={styles.radioInput} 
                      /> {disease}
                    </label>
                  ))}
                  {formData.underlyingDiseases.includes("โรคอื่นๆ") && (
                    <input type="text" name="underlyingDiseaseOther" value={formData.underlyingDiseaseOther} onChange={handleChange} style={{...styles.input, marginTop: "5px"}} placeholder="โปรดระบุโรคอื่นๆ..." />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ที่อยู่ (จากโครงสร้างเดิม) */}
          <div style={styles.section}>
            <div style={styles.sectionTitle}>🏠 ที่อยู่ (Current Address)</div>
            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="เลขที่" required />
                <input type="text" name="addrNo" value={formData.addrNo} onChange={handleChange} style={styles.input} required />
              </div>
              <div style={styles.col}>
                <Label th="หมู่" />
                <input type="text" name="addrMoo" value={formData.addrMoo} onChange={handleChange} style={styles.input} />
              </div>
            </div>
            <div style={styles.formGroup}>
              <Label th="หมู่บ้าน/อาคาร" />
              <input type="text" name="addrVillage" value={formData.addrVillage} onChange={handleChange} style={styles.input} />
            </div>
            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="ซอย" />
                <input type="text" name="addrSoi" value={formData.addrSoi} onChange={handleChange} style={styles.input} />
              </div>
              <div style={styles.col}>
                <Label th="ถนน" />
                <input type="text" name="addrRoad" value={formData.addrRoad} onChange={handleChange} style={styles.input} />
              </div>
            </div>
            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="แขวง/ตำบล" required />
                <input type="text" name="addrSubDistrict" value={formData.addrSubDistrict} onChange={handleChange} style={styles.input} required />
              </div>
              <div style={styles.col}>
                <Label th="เขต/อำเภอ" required />
                <input type="text" name="addrDistrict" value={formData.addrDistrict} onChange={handleChange} style={styles.input} required />
              </div>
            </div>
            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="จังหวัด" required />
                <input type="text" name="addrProvince" value={formData.addrProvince} onChange={handleChange} style={styles.input} required />
              </div>
              <div style={styles.col}>
                <Label th="รหัสไปรษณีย์" required />
                <input type="number" name="addrZip" value={formData.addrZip} onChange={handleChange} style={styles.input} required />
              </div>
            </div>
            <div style={styles.formGroup}>
              <Label th="เบอร์โทรศัพท์บ้าน" />
              <input type="tel" name="phoneHome" value={formData.phoneHome} onChange={handleChange} style={styles.input} placeholder="-" />
            </div>
          </div>

          {/* ช่องทางติดต่อ (จากโครงสร้างเดิม) */}
          <div style={styles.section}>
            <div style={styles.sectionTitle}>📞 ช่องทางติดต่อ (Contact Info)</div>
            <div style={styles.formGroup}>
              <Label th="โทรศัพท์มือถือ" required />
              <input type="tel" name="phoneMobile" value={formData.phoneMobile} onChange={handleChange} style={styles.input} required />
            </div>
            <div style={styles.formGroup}>
              <Label th="อีเมล" />
              <input type="text" inputMode="email" name="email" value={formData.email} onChange={handleChange} style={styles.input} pattern="^(-|[^\s@]+@[^\s@]+\.[^\s@]+)$" title="กรุณากรอกอีเมลให้ถูกต้อง หรือใส่ - หากไม่มีอีเมล" placeholder="-" />
            </div>
          </div>

          {/* ผู้ติดต่อฉุกเฉิน (จากโครงสร้างเดิม) */}
          <div style={styles.section}>
            <div style={styles.sectionTitle}>🚨 ผู้ติดต่อฉุกเฉิน (Emergency Contact)</div>
            <div style={styles.formGroup}>
              <Label th="ชื่อ-นามสกุล" />
              <input type="text" name="emgName" value={formData.emgName} onChange={handleChange} style={styles.input} />
            </div>
            <div style={styles.row}>
              <div style={styles.col}>
                <Label th="เบอร์โทร" />
                <input type="tel" name="emgPhone" value={formData.emgPhone} onChange={handleChange} style={styles.input} />
              </div>
              <div style={styles.col}>
                <Label th="อีเมล" />
                <input type="text" inputMode="email" name="emgEmail" value={formData.emgEmail} onChange={handleChange} style={styles.input} pattern="^(-|[^\s@]+@[^\s@]+\.[^\s@]+)$" title="กรุณากรอกอีเมลให้ถูกต้อง หรือใส่ - หากไม่มีอีเมล" placeholder="-" />
              </div>
            </div>
          </div>

          {/* ประวัติการแพ้ (จากโครงสร้างเดิม) */}
          <div style={styles.section}>
            <div style={styles.sectionTitle}>⚠️ ประวัติการแพ้ (Allergy History)</div>
            <div style={{ display: "flex", gap: "20px", marginBottom: "15px" }}>
              <label style={styles.radioLabel}>
                <input 
                  type="radio" name="allergyHistory" value="no" 
                  checked={formData.allergyHistory === "no"} onChange={handleChange} 
                  style={styles.radioInput} 
                />
                ไม่เคยแพ้
              </label>
              <label style={styles.radioLabel}>
                <input 
                  type="radio" name="allergyHistory" value="yes" 
                  checked={formData.allergyHistory === "yes"} onChange={handleChange} 
                  style={styles.radioInput} 
                />
                เคยแพ้
              </label>
            </div>
            {formData.allergyHistory === "yes" && (
              <div style={{ backgroundColor: "#FFEBEE", padding: "15px", borderRadius: "8px", border: "1px dashed #EF9A9A" }}>
                <div style={styles.formGroup}>
                  <Label th="แพ้อาหาร (ระบุ)" />
                  <input type="text" name="allergyFood" value={formData.allergyFood} onChange={handleChange} style={styles.input} />
                </div>
                <div style={styles.formGroup}>
                  <Label th="แพ้ยา (ระบุ)" />
                  <input type="text" name="allergyDrug" value={formData.allergyDrug} onChange={handleChange} style={styles.input} />
                </div>
              </div>
            )}
          </div>

          <div style={styles.btnContainer}>
            <button type="submit" disabled={isLoading} style={styles.btn}>
              {isLoading ? "กำลังบันทึก..." : (isEditMode ? "บันทึกการแก้ไข" : "ยืนยันการลงทะเบียน")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default Register;