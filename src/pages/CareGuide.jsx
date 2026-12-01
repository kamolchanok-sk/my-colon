import { useEffect } from "react";
import liff from "@line/liff";

function CareGuide() {
  // เริ่มการทำงานระบบ LIFF ของ LINE
  useEffect(() => {
    const initLiff = async () => {
      try {
        await liff.init({ liffId: "2011162365-bAx1THHG" }); 
      } catch (err) {
        console.error("LIFF Init Error:", err);
      }
    };
    initLiff();
  }, []);

  const handleClose = () => {
    if (liff.isInClient()) {
      liff.closeWindow();
    } else {
      window.close();
    }
  };

  // ลิงก์ PDF คู่มือหลัก
  const pdfUrl = "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%84%E0%B8%B9%E0%B9%88%E0%B8%A1%E0%B8%B7%E0%B8%AD%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%94%E0%B8%B9%E0%B9%81%E0%B8%A5%E0%B8%95%E0%B8%99%E0%B9%80%E0%B8%AD%E0%B8%87%E0%B8%AA%E0%B8%B3%E0%B8%AB%E0%B8%A3%E0%B8%B1%E0%B8%9A%E0%B8%9C%E0%B8%B9%E0%B9%89%E0%B8%9B%E0%B9%88%E0%B8%A7%E0%B8%A2%E0%B8%A1%E0%B8%B0%E0%B9%80%E0%B8%A3%E0%B9%87%E0%B8%87%E0%B8%A5%E0%B8%B3%E0%B9%84%E0%B8%AA%E0%B9%89%E0%B9%83%E0%B8%AB%E0%B8%8D%E0%B9%88%E0%B9%81%E0%B8%A5%E0%B8%B0%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%81%E0%B8%97%E0%B8%B5%E0%B9%88%E0%B8%A1%E0%B8%B5%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B8%A2%E0%B8%A1.pdf?alt=media&token=7b14581a-2616-4fbe-8399-753d78ffe035";

  // รายการสื่อการสอนทั้งหมดตามที่คุณระบุ
  const mediaItems = [
    {
      name: "การดูแลทวารเทียม",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%94%E0%B8%B9%E0%B9%81%E0%B8%A5%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B8%A2%E0%B8%A1.mp4?alt=media&token=59e04d83-d99e-45ee-b2ce-0c2b4b4fd6ac"
    },
    {
      name: "การถ่ายเทสิ่งขับถ่าย",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%96%E0%B9%88%E0%B8%B2%E0%B8%A2%E0%B9%80%E0%B8%97%E0%B8%AA%E0%B8%B4%E0%B9%88%E0%B8%87%E0%B8%82%E0%B8%B1%E0%B8%9A%E0%B8%96%E0%B9%88%E0%B8%B2%E0%B8%A2.mp4?alt=media&token=450ce088-bfb7-4d85-8d63-853eea891106"
    },
    {
      name: "ภาวะช่องเปิดลำไส้หดรั้ง",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B8%8A%E0%B9%88%E0%B8%AD%E0%B8%87%E0%B9%80%E0%B8%9B%E0%B8%B4%E0%B8%94%E0%B8%A5%E0%B8%B3%E0%B9%84%E0%B8%AA%E0%B9%89%E0%B8%AB%E0%B8%94%E0%B8%A3%E0%B8%B1%E0%B9%89%E0%B8%87.mp4?alt=media&token=af23a5e7-f0f3-4e0c-943d-542c345aa6a6"
    },
    {
      name: "ภาวะทวารเทียมตายจากการขาดเลือด",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B8%A2%E0%B8%A1%E0%B8%95%E0%B8%B2%E0%B8%A2%E0%B8%88%E0%B8%B2%E0%B8%81%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%82%E0%B8%B2%E0%B8%94%E0%B9%80%E0%B8%A5%E0%B8%B7%E0%B8%AD%E0%B8%94.mp4?alt=media&token=871870e6-ed39-4670-ac02-d832a5332ecb"
    },
    {
      name: "ภาวะผิวหนังรอบทวารเทียมระคายเคือง",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B8%9C%E0%B8%B4%E0%B8%A7%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%A3%E0%B8%AD%E0%B8%9A%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B8%A2%E0%B8%A1%E0%B8%A3%E0%B8%B0%E0%B8%84%E0%B8%B2%E0%B8%A2%E0%B9%80%E0%B8%84%E0%B8%B7%E0%B8%AD%E0%B8%87.mp4?alt=media&token=a3068ff1-d717-4a6a-8a8e-87cd9c35fe36"
    },
    {
      name: "ภาวะลำไส้ตีบ",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B8%A5%E0%B8%B3%E0%B9%84%E0%B8%AA%E0%B9%89%E0%B8%95%E0%B8%B5%E0%B8%9A.mp4?alt=media&token=1a298685-d358-47f1-b8ea-7537d2d23ea7"
    },
    {
      name: "ภาวะลำไส้ยื่นยาว",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B8%A5%E0%B8%B3%E0%B9%84%E0%B8%AA%E0%B9%89%E0%B8%A2%E0%B8%B7%E0%B9%88%E0%B8%99%E0%B8%A2%E0%B8%B2%E0%B8%A7.mp4?alt=media&token=733459a7-9ffe-4b29-9220-dec497a116bd"
    },
    {
      name: "ภาวะลำไส้แยกจากผิวหนังรอบทวารเทียม",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B8%A5%E0%B8%B3%E0%B9%84%E0%B8%AA%E0%B9%89%E0%B9%81%E0%B8%A2%E0%B8%81%E0%B8%88%E0%B8%B2%E0%B8%81%E0%B8%9C%E0%B8%B4%E0%B8%A7%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%A3%E0%B8%AD%E0%B8%9A%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B8%A2%E0%B8%A1.mp4?alt=media&token=013032df-da74-4f78-9a1a-ca6275a1b155"
    },
    {
      name: "ภาวะเลือดออก",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B9%80%E0%B8%A5%E0%B8%B7%E0%B8%AD%E0%B8%94%E0%B8%AD%E0%B8%AD%E0%B8%81.mp4?alt=media&token=1b875f6e-0576-4cab-b1f1-c1a353cd3d2d"
    },
    {
      name: "ภาวะไส้เลื่อนรอบทวารเทียม",
      type: "video",
      url: "https://firebasestorage.googleapis.com/v0/b/test-98110.firebasestorage.app/o/%E0%B8%A0%E0%B8%B2%E0%B8%A7%E0%B8%B0%E0%B9%84%E0%B8%AA%E0%B9%89%E0%B9%80%E0%B8%A5%E0%B8%B7%E0%B9%88%E0%B8%AD%E0%B8%99%E0%B8%A3%E0%B8%AD%E0%B8%9A%E0%B8%97%E0%B8%A7%E0%B8%B2%E0%B8%A3%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B8%A2%E0%B8%A1.mp4?alt=media&token=0b04e801-fe81-48ab-b447-97ecebc5da23"
    }
  ];

  return (
    <div style={{
      fontFamily: "sans-serif",
      backgroundColor: "#f4f6f8",
      minHeight: "100vh",
      padding: "20px 15px",
      boxSizing: "border-box"
    }}>
      {/* ส่วนหัวแสดงความต้อนรับและคุมโทนโรงพยาบาล */}
      <div style={{ textAlign: "center", marginBottom: "25px" }}>
        <div style={{ fontSize: "40px", marginBottom: "5px" }}>🏥</div>
        <h2 style={{ color: "#2c3e50", margin: "5px 0", fontSize: "22px", fontWeight: "bold" }}>
          สื่อการสอนและการดูแลทวารเทียม
        </h2>
        <p style={{ color: "#7f8c8d", fontSize: "14px", margin: 0 }}>
          กรุณาเลือกหัวข้อที่ต้องการเพื่อเปิดดูคู่มือหรือวิดีโอแนะนำ
        </p>
      </div>

      {/* เมนูรายการหลัก */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        maxWidth: "500px",
        margin: "0 auto 30px auto"
      }}>
        
        {/* รายการที่ 1: คู่มือ PDF หลัก */}
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          backgroundColor: "#ffffff",
          padding: "15px",
          borderRadius: "10px",
          borderLeft: "5px solid #ff4d4f", // ไฮไลท์สีแดงสำหรับไฟล์เอกสารคู่มือหลัก
          boxShadow: "0 2px 5px rgba(0,0,0,0.05)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, paddingRight: "10px" }}>
            <span style={{ fontSize: "20px" }}>📖</span>
            <span style={{ fontSize: "15px", color: "#2c3e50", fontWeight: "bold", lineHeight: "1.4" }}>
              คู่มือการดูแลตนเองสำหรับผู้ป่วยมะเร็งลำไส้ใหญ่และทวารหนักที่มีทวารเทียม
            </span>
          </div>
          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              backgroundColor: "#ff4d4f",
              color: "white",
              padding: "8px 14px",
              borderRadius: "5px",
              textDecoration: "none",
              fontSize: "13px",
              fontWeight: "bold",
              whiteSpace: "nowrap",
              boxShadow: "0 2px 4px rgba(255,77,79,0.2)"
            }}
          >
            เปิดอ่าน PDF
          </a>
        </div>

        {/* รายการวิดีโอ 10 รายการวนลูปแสดงผล */}
        {mediaItems.map((item, index) => (
          <div
            key={index}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: "#ffffff",
              padding: "15px",
              borderRadius: "10px",
              borderLeft: "5px solid #06C755", // ไฮไลท์สีเขียว LINE สำหรับวิดีโอ
              boxShadow: "0 2px 5px rgba(0,0,0,0.05)"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, paddingRight: "10px" }}>
              <span style={{ fontSize: "20px" }}>🎬</span>
              <span style={{ fontSize: "15px", color: "#2c3e50", fontWeight: "500", lineHeight: "1.4" }}>
                {item.name}
              </span>
            </div>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                backgroundColor: "#06C755",
                color: "white",
                padding: "8px 14px",
                borderRadius: "5px",
                textDecoration: "none",
                fontSize: "13px",
                fontWeight: "bold",
                whiteSpace: "nowrap",
                boxShadow: "0 2px 4px rgba(6,199,85,0.2)"
              }}
            >
              เปิดดูวิดีโอ
            </a>
          </div>
        ))}
      </div>

      {/* ปุ่มส่วนท้ายสำหรับปิดหน้าต่างกลับเข้าแชท LINE */}
      <div style={{ textAlign: "center", marginTop: "20px" }}>
        <button
          onClick={handleClose}
          style={{
            padding: "12px 0",
            backgroundColor: "#06C755",
            color: "white",
            border: "none",
            borderRadius: "5px",
            cursor: "pointer",
            fontSize: "16px",
            fontWeight: "bold",
            width: "100%",
            maxWidth: "500px",
            boxShadow: "0 4px 6px rgba(6,199,85,0.15)"
          }}
        >
          ปิดหน้าต่าง
        </button>
        <p style={{ color: "#95a5a6", marginTop: "15px", fontSize: "11px" }}>
          Ver 4.2: (Care Guide Media Hub)
        </p>
      </div>
    </div>
  );
}

export default CareGuide;