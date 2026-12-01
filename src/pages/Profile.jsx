import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { ensurePatientAuth } from "../authService"; 
import liff from "@line/liff";

function Profile() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        await liff.init({ liffId: "2011162365-bAx1THHG" });
        
        if (!liff.isLoggedIn()) {
          liff.login();
          return;
        }

        const liffProfile = await liff.getProfile();
        const uid = liffProfile.userId;
        await ensurePatientAuth();   // 🔐 ยืนยันตัวตนกับ Firebase ก่อนอ่านข้อมูล

        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          setProfile(docSnap.data());
        } else {
          setError("ไม่พบข้อมูลผู้ป่วย กรุณาลงทะเบียนก่อน");
        }
      } catch (err) {
        console.error("Error:", err);
        setError("เกิดข้อผิดพลาดในการดึงข้อมูล");
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const formatDate = (timestamp) => {
    if (!timestamp) return "-";
    const date = timestamp.seconds ? new Date(timestamp.seconds * 1000) : new Date(timestamp);
    return date.toLocaleDateString("th-TH", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const getFullAddress = (p) => {
    if (!p) return "-";
    const parts = [
      p.addrNo ? `เลขที่ ${p.addrNo}` : "",
      p.addrMoo ? `หมู่ ${p.addrMoo}` : "",
      p.addrVillage ? `${p.addrVillage}` : "",
      p.addrSoi ? `ซอย ${p.addrSoi}` : "",
      p.addrRoad ? `ถนน ${p.addrRoad}` : "",
      p.addrSubDistrict ? `ต.${p.addrSubDistrict}` : "",
      p.addrDistrict ? `อ.${p.addrDistrict}` : "",
      p.addrProvince ? `จ.${p.addrProvince}` : "",
      p.addrZip,
    ];
    return parts.filter(Boolean).join(" ");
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
      maxWidth: "600px",
      paddingBottom: "30px",
      boxSizing: "border-box"
    },
    header: {
      backgroundColor: "#008D45", 
      color: "black", 
      padding: "30px 20px 50px 20px",
      borderBottomLeftRadius: "30px", 
      borderBottomRightRadius: "30px",
      textAlign: "center", 
      position: "relative", 
      marginBottom: "40px"
    },
    avatar: {
      width: "100px", height: "100px", borderRadius: "50%", border: "4px solid white",
      boxShadow: "0 4px 10px rgba(0,0,0,0.1)", position: "absolute",
      bottom: "-40px", left: "50%", transform: "translateX(-50%)", backgroundColor: "#ddd",
      objectFit: "cover"
    },
    card: {
      backgroundColor: "white", borderRadius: "12px", padding: "20px",
      margin: "0 15px 20px 15px", boxShadow: "0 4px 12px rgba(0,0,0,0.1)"
    },
    sectionHeader: {
      color: "#008D45", fontSize: "20px", fontWeight: "bold", // ขยายจาก 18px เป็น 20px
      borderBottom: "1px solid #eee", paddingBottom: "10px", marginBottom: "15px"
    },
    row: { 
      display: "flex", justifyContent: "space-between", marginBottom: "12px", // ขยาย margin เป็น 12px
      borderBottom: "1px dashed #f0f0f0", paddingBottom: "10px" // ขยาย padding เป็น 10px
    },
    label: { color: "#666", fontSize: "18px" }, // ขยายจาก 16px เป็น 18px
    value: { color: "#333", fontSize: "18px", fontWeight: "500", textAlign: "right", maxWidth: "60%" }, // ขยายจาก 15px เป็น 18px
    allergyBox: {
      backgroundColor: "#FFEBEE", border: "1px solid #FFCDD2", borderRadius: "8px",
      padding: "15px", color: "#C62828", fontSize: "18px", lineHeight: "1.6" // เพิ่มขนาดและระยะบรรทัด
    },
    btn: {
      display: "block", width: "calc(100% - 30px)", margin: "20px 15px", padding: "15px",
      backgroundColor: "white", color: "#008D45", border: "2px solid #008D45",
      borderRadius: "30px", textAlign: "center", fontSize: "18px", fontWeight: "bold", 
      cursor: "pointer", boxSizing: "border-box"
    }
  };

  if (loading) return <div style={styles.pageBackground}><div style={{textAlign:"center", padding:"50px", color:"black", fontSize:"18px"}}>กำลังโหลดข้อมูล...</div></div>;

  if (error) return (
    <div style={styles.pageBackground}>
      <div style={styles.container}>
        <div style={{textAlign:"center", padding:"50px"}}>
          <p style={{color:"gray", fontSize: "18px"}}>{error}</p>
          <button onClick={() => navigate("/register")} style={styles.btn}>ไปหน้าลงทะเบียน</button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={styles.pageBackground}>
      <div style={styles.container}>
        <div style={styles.header}>
          <h2 style={{color:"white", margin: 0 }}>ข้อมูลผู้ป่วย</h2>
          <p style={{color:"white", opacity: 0.8, fontSize: "16px", marginBottom: "24px" }}>โรงพยาบาลชลบุรี (จำลอง)</p>
          <img src={profile.pictureUrl || "https://via.placeholder.com/150"} alt="Profile" style={styles.avatar} />
        </div>

        <div style={styles.card}>
          <div style={styles.sectionHeader}>👤 ข้อมูลส่วนตัว (Personal Info)</div>
          <div style={styles.row}>
            <span style={styles.label}>ชื่อ-สกุล</span>
            <span style={styles.value}>{profile.prefix} {profile.firstName} {profile.lastName}</span>
          </div>
          <div style={styles.row}>
            <span style={styles.label}>เลข HN</span>
            <span style={styles.value}>{profile.patientHN || "-"}</span>
          </div>
          <div style={styles.row}>
            <span style={styles.label}>วันเกิด</span>
            <span style={styles.value}>{formatDate(profile.birthDate)}</span>
          </div>
          <div style={styles.row}>
            <span style={styles.label}>อายุ</span>
            <span style={styles.value}>{profile.age} ปี</span>
          </div>
          <div style={styles.row}>
            <span style={styles.label}>สัญชาติ</span>
            <span style={styles.value}>{profile.nationality}</span>
          </div>
          <div style={styles.row}>
            <span style={styles.label}>อาชีพ</span>
            <span style={styles.value}>{profile.occupation || "-"}</span>
          </div>
        </div>

        <div style={styles.card}>
          <div style={styles.sectionHeader}>📍 ที่อยู่และการติดต่อ (Contact)</div>
          <div style={styles.row}>
            <span style={styles.label}>เบอร์มือถือ</span>
            <span style={styles.value}>{profile.phoneMobile}</span>
          </div>
          <div style={{ marginTop: "10px" }}>
            <span style={styles.label}>ที่อยู่ปัจจุบัน:</span>
            {/* ขยายฟอนต์ที่อยู่เป็น 18px */}
            <p style={{ margin: "5px 0", fontSize: "18px", color: "#333", lineHeight: "1.6" }}>
              {getFullAddress(profile)}
            </p>
          </div>
        </div>

        <div style={styles.card}>
          <div style={styles.sectionHeader}>⚠️ ประวัติการแพ้ (Allergies)</div>
          {profile.allergyHistory === "yes" ? (
            <div style={styles.allergyBox}>
              <div style={{ marginBottom: "8px" }}><strong>แพ้อาหาร:</strong> {profile.allergyFood}</div>
              <div><strong>แพ้ยา:</strong> {profile.allergyDrug}</div>
            </div>
          ) : (
            <div style={{ color: "#2E7D32", backgroundColor: "#E8F5E9", padding: "12px", borderRadius: "6px", textAlign: "center", fontSize: "18px" }}>
              ✅ ไม่พบประวัติการแพ้
            </div>
          )}
        </div>

        {profile.emgName && (
          <div style={styles.card}>
            <div style={styles.sectionHeader}>📞 ผู้ติดต่อฉุกเฉิน</div>
            <div style={styles.row}>
              <span style={styles.label}>ชื่อ</span>
              <span style={styles.value}>{profile.emgName}</span>
            </div>
            <div style={styles.row}>
              <span style={styles.label}>เบอร์โทร</span>
              <a href={`tel:${profile.emgPhone}`} style={{...styles.value, color: "#008D45", textDecoration: "none"}}>
                {profile.emgPhone}
              </a>
            </div>
          </div>
        )}

        <div style={{ textAlign: "center", fontSize: "16px", color: "rgba(0, 0, 0, 0.6)", marginTop: "20px" }}>
          ลงทะเบียนเมื่อ: {formatDate(profile.updatedAt)} <br/>
          (Last Updated)
        </div>

        <button 
          onClick={() => navigate("/register", { state: { mode: "edit", userData: profile } })} 
          style={styles.btn}>
          ✏️ แก้ไขข้อมูล
        </button>
      </div>
    </div>
  );
}

export default Profile;