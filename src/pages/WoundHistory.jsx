import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { getStorage, ref, getDownloadURL } from 'firebase/storage';
import liff from '@line/liff';
import { db } from '../firebase';
import { ensurePatientAuth } from '../authService';

export default function WoundHistory() {
  const navigate = useNavigate();

  const [imageHistory, setImageHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // =========================================================
  // ดึง URL ของรูปจาก Firebase Storage โดยตรง
  // =========================================================
  const getImageUrl = async (storagePath) => {
    if (!storagePath) {
      console.warn("ไม่มี storagePath");
      return null;
    }

    try {
      const storage = getStorage();

      const imageRef = ref(storage, storagePath);

      const url = await getDownloadURL(imageRef);

      console.log("โหลดรูปสำเร็จ:", storagePath);

      return url;

    } catch (error) {
      console.error(
        "โหลดรูปจาก Firebase Storage ไม่สำเร็จ:",
        storagePath,
        error
      );

      return null;
    }
  };

  useEffect(() => {
    const fetchHistory = async () => {
      try {

        // =====================================================
        // 1. เริ่มต้น LIFF
        // =====================================================
        await liff.init({
          liffId: "2011162365-bAx1THHG"
        });

        // =====================================================
        // 2. ตรวจสอบ LINE Login
        // =====================================================
        if (!liff.isLoggedIn()) {
          liff.login();
          return;
        }

        // =====================================================
        // 3. ดึงข้อมูลผู้ใช้ LINE
        // =====================================================
        const profile = await liff.getProfile();

        const lineUserId = profile.userId;
        await ensurePatientAuth();   // 🔐 ยืนยันตัวตนกับ Firebase ก่อนอ่านข้อมูล/รูป

        console.log("LINE User ID:", lineUserId);

        if (!lineUserId) {
          setError(
            "ไม่พบข้อมูลผู้ใช้งาน LINE กรุณาลองใหม่อีกครั้ง"
          );

          setLoading(false);
          return;
        }

        // =====================================================
        // 4. ดึงข้อมูล image_analyses ของผู้ใช้
        // =====================================================
        const q = query(
          collection(db, "image_analyses"),
          where(
            "patientUserId",
            "==",
            lineUserId
          )
        );

        const querySnapshot = await getDocs(q);

        const records = [];

        querySnapshot.forEach((docSnap) => {

          const data = docSnap.data();

          console.log(
            "พบ image_analyses:",
            docSnap.id,
            data
          );

          records.push({
            id: docSnap.id,
            ...data
          });

        });

        // =====================================================
        // 5. เรียงจากล่าสุด → เก่าสุด
        // =====================================================
        records.sort((a, b) => {

          const timeA =
            a.submittedAt?.seconds ||
            a.createdAt?.seconds ||
            0;

          const timeB =
            b.submittedAt?.seconds ||
            b.createdAt?.seconds ||
            0;

          return timeB - timeA;

        });

        // =====================================================
        // 6. ดึงรูปจาก Firebase Storage
        // =====================================================
        const recordsWithImages =
          await Promise.all(

            records.map(async (record) => {

              console.log(
                "กำลังโหลดรูป:",
                record.storagePath
              );

              const imageUrl =
                await getImageUrl(
                  record.storagePath
                );

              return {
                ...record,
                imageUrl
              };

            })

          );

        // =====================================================
        // 7. แสดงข้อมูล
        // =====================================================
        console.log(
          "ประวัติแผลพร้อม URL รูป:",
          recordsWithImages
        );

        setImageHistory(
          recordsWithImages
        );

      } catch (err) {

        console.error(
          "Error fetching history:",
          err
        );

        setError(
          "ไม่สามารถดึงข้อมูลประวัติรูปภาพได้"
        );

      } finally {

        setLoading(false);

      }
    };

    fetchHistory();

  }, []);

  // =========================================================
  // Loading
  // =========================================================
  if (loading) {
    return (
      <div
        style={{
          textAlign: 'center',
          marginTop: '50px',
          fontFamily: 'Sarabun, sans-serif',
          color: '#0f766e',
          fontSize: '16px'
        }}
      >
        กำลังโหลดประวัติแผลย้อนหลัง... ⏳
      </div>
    );
  }

  // =========================================================
  // Error
  // =========================================================
  if (error) {
    return (
      <div
        style={{
          textAlign: 'center',
          marginTop: '50px',
          color: 'red',
          fontFamily: 'Sarabun, sans-serif',
          fontSize: '16px'
        }}
      >
        {error}
      </div>
    );
  }

  // =========================================================
  // Main UI
  // =========================================================
  return (
    <div
      style={{
        maxWidth: '600px',
        margin: '0 auto',
        padding: '20px',
        fontFamily: 'Sarabun, sans-serif',
        backgroundColor: '#f0fdf4',
        minHeight: '100vh',
        boxSizing: 'border-box'
      }}
    >

      <h2
        style={{
          color: '#0f766e',
          textAlign: 'center',
          marginBottom: '20px'
        }}
      >
        📷 ประวัติการส่งภาพแผลย้อนหลัง
      </h2>

      {imageHistory.length === 0 ? (

        <div
          style={{
            textAlign: 'center',
            background: '#fff',
            padding: '30px',
            borderRadius: '12px',
            border: '1px solid #a7f3d0',
            color: '#64748b'
          }}
        >
          ยังไม่พบประวัติการส่งภาพถ่ายแผลในระบบครับ
          <br />
          ลองส่งรูปภาพเข้ามาในแชท LINE ใหม่อีกครั้ง
        </div>

      ) : (

        imageHistory.map((item, index) => {

          // ===================================================
          // Firebase Timestamp → วันที่ภาษาไทย
          // ===================================================
          const timestamp =
            item.submittedAt ||
            item.createdAt;

          const dateStr = timestamp
            ? new Date(
                timestamp.seconds * 1000
              ).toLocaleString(
                'th-TH',
                {
                  dateStyle: 'medium',
                  timeStyle: 'short'
                }
              )
            : 'ไม่ระบุเวลา';

          const recordNumber =
            imageHistory.length - index;

          return (

            <div
              key={item.id || index}
              style={{
                background: '#fff',
                borderRadius: '12px',
                padding: '16px',
                marginBottom: '15px',
                boxShadow:
                  '0 4px 12px rgba(0,0,0,0.05)',
                border:
                  '1px solid #a7f3d0'
              }}
            >

              {/* =========================================
                  Header
              ========================================= */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                  fontWeight: 'bold',
                  color: '#0f766e',
                  gap: '10px'
                }}
              >

                <span>
                  ครั้งที่ {recordNumber}
                </span>

                <span
                  style={{
                    fontSize: '13px',
                    color: '#64748b',
                    textAlign: 'right'
                  }}
                >
                  📅 {dateStr}
                </span>

              </div>

              {/* =========================================
                  รูปแผล
              ========================================= */}
              {item.imageUrl ? (

                <img
                  src={item.imageUrl}
                  alt="Wound History"
                  style={{
                    width: '100%',
                    maxHeight: '280px',
                    objectFit: 'cover',
                    borderRadius: '8px',
                    marginBottom: '10px',
                    border:
                      '1px solid #e2e8f0',
                    display: 'block'
                  }}

                  onError={(e) => {

                    console.error(
                      "รูปโหลดไม่ได้:",
                      item.imageUrl
                    );

                    e.currentTarget.style.display =
                      'none';

                  }}
                />

              ) : (

                <div
                  style={{
                    padding: '20px',
                    textAlign: 'center',
                    background: '#f1f5f9',
                    borderRadius: '8px',
                    marginBottom: '10px',
                    color: '#64748b'
                  }}
                >
                  ไม่มีรูปภาพ
                </div>

              )}

              

              {/* =========================================
                  สถานะ
              ========================================= */}
              <div
                style={{
                  fontSize: '14px',
                  color: '#475569'
                }}
              >

                <b>สถานะ:</b>{' '}

                {item.status === "reviewed"

                  ? "✅ ตรวจแล้วพร้อมคำแนะนำ"

                  : item.status === "pending_doctor"

                    ? "🟡 รอตรวจ (AI วิเคราะห์เบื้องต้นแล้ว)"

                    : item.status === "ai_error"

                      ? "🟡 รอตรวจ (เจ้าหน้าที่จะตรวจให้โดยตรง)"

                      : item.status === "rejected"

                        ? "📷 ภาพไม่ชัดหรือไม่ใช่ภาพบริเวณแผล กรุณาส่งภาพใหม่"

                        : "⏳ กำลังประมวลผล"

                }

              </div>

              
              {/* =========================================
                  Doctor Review
                  ========================================= */}
              {item.status === "reviewed" && (

                <div
                  style={{
                    marginTop: '10px',
                    padding: '12px',
                    background: '#ecfdf5',
                    borderRadius: '8px',
                    color: '#334155',
                    fontSize: '14px'
                  }}
                >

                  <div>
                    <b>
                      ระดับที่แพทย์ยืนยัน:
                    </b>

                    {' '}

                    {item.finalLevel || '-'}
                  </div>

                  <div
                    style={{
                      marginTop: '5px'
                    }}
                  >
                    <b>
                      คำอธิบาย:
                    </b>

                    {' '}

                    {item.doctorExplanation || '-'}
                  </div>

                  <div
                    style={{
                      marginTop: '5px'
                    }}
                  >
                    <b>
                      คำแนะนำ:
                    </b>

                    {' '}

                    {item.recommendation || '-'}
                  </div>

                </div>

              )}

            </div>

          );

        })

      )}

    </div>
  );
}