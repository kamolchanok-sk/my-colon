import { useEffect, useState } from "react"; 
import liff from "@line/liff";
import { useNavigate } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore"; 
import { db } from "../firebase"; 
import { ensurePatientAuth, authFetch } from "../authService";

function Login() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("กำลังตรวจสอบข้อมูล... ⏳"); 
  const [isDone, setIsDone] = useState(false);

  const changeRichMenu = async (uid) => {
    try {
      const apiUrl = "https://chahmenu-znnh4nbudq-uc.a.run.app"; 
      await authFetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: uid }),
      });
    } catch (error) {
      console.error("RichMenu Error:", error);
    }
  };

  const handleClose = () => {
    liff.closeWindow();
  };

  useEffect(() => {
    const initLiff = async () => {
      try {
        await liff.init({ liffId: "2011162365-bAx1THHG" }); 
        
        if (!liff.isLoggedIn()) {
          liff.login();
        } else {
          const profile = await liff.getProfile();
          const userId = profile.userId;
          await ensurePatientAuth();   // 🔐 ยืนยันตัวตนกับ Firebase ก่อนอ่านข้อมูล

          const userRef = doc(db, "users", userId); 
          const userSnap = await getDoc(userRef); 

          if (!userSnap.exists()) {
            navigate("/register", { 
              state: { 
                userId: userId,
                displayName: profile.displayName,
                pictureUrl: profile.pictureUrl
              } 
            });
          } else {
            const userData = userSnap.data(); 

            if (userData.role === "nurse") {
              navigate("/medteam"); 
            } else {
              setStatus(`ยินดีต้อนรับคุณ ${userData.displayName || "คนไข้"}!`);
              await changeRichMenu(userId);
              
              setTimeout(() => {
                if (liff.isInClient()) {
                   liff.closeWindow();
                } else {
                   setStatus("✅ ยืนยันตัวตนเรียบร้อยครับ");
                   setIsDone(true);
                }
              }, 1500);
            }
          }
        }
      } catch (err) {
        console.error("Error:", err);
        setStatus("เกิดข้อผิดพลาด กรุณาลองใหม่");
      }
    };
    initLiff();
  }, [navigate]);

  const styles = {
    pageBackground: {
      backgroundColor: "#EAF7EF",
      minHeight: "100vh",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      fontFamily: "'Sarabun', 'Kanit', sans-serif"
    },
    container: {
      width: "100%",
      maxWidth: "600px",
      padding: "30px 20px",
      boxSizing: "border-box",
      textAlign: "center"
    },
    card: {
      backgroundColor: "white",
      padding: "40px 20px",
      borderRadius: "16px",
      boxShadow: "0 4px 12px rgba(0,0,0,0.15)"
    },
    successBox: { 
      marginTop: "30px", 
      padding: "20px", 
      backgroundColor: "#e6fffa", 
      borderRadius: "10px", 
      border: "1px solid #06C755" 
    },
    button: {
      marginTop: "20px",
      padding: "12px 25px",
      backgroundColor: isDone ? "#008D45" : "#ff4d4f", 
      color: "white",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      fontSize: "16px",
      fontWeight: "bold"
    }
  };

  return (
    <div style={styles.pageBackground}>
      <div style={styles.container}>
        <div style={styles.card}>
          <h2 style={{ color: "#333" }}>{status}</h2>
          
          {isDone ? (
            <div style={styles.successBox}>
                <div style={{ fontSize: "50px", marginBottom: "10px" }}>✅</div>
                <h3 style={{ color: "#06C755", margin: "10px 0" }}>เสร็จสมบูรณ์!</h3>
                <p style={{ fontSize: "16px", color: "#333", lineHeight: "1.5" }}>
                    กรุณา <b>ปิดหน้าต่างนี้</b><br/>
                    แล้วกลับไปที่แชท LINE เพื่อใช้งานเมนูได้เลยครับ
                </p>
            </div>
          ) : (
            <div style={{ fontSize: "50px", margin: "30px 0", animation: "spin 2s linear infinite" }}>🏥</div>
          )}

          <p style={{ color: "gray", marginTop: "40px", fontSize: "12px" }}>Ver 4.1: (Web Message)</p>

          <button onClick={handleClose} style={styles.button}>
            {isDone ? "ปิดหน้าต่าง" : "ปิดหน้าต่าง (ถ้าไม่ปิดอัตโนมัติ)"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default Login;