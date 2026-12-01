import React from 'react';
import { useNavigate } from 'react-router-dom';

// รายชื่อแบบประเมินทั้ง 4 ชุด (ตัดแบบสอบถามข้อมูลเกี่ยวกับภาวะสุขภาพออกแล้ว)
const formsList = [
  { id: '1', title: 'แบบสอบถามข้อมูลส่วนบุคคล' },
  { id: '2', title: 'แบบสอบถามความรู้ในการดูแลตนเอง' },
  { id: '3', title: 'แบบสอบถามพฤติกรรมการดูแลตนเองของผู้ป่วยที่มีทวารเทียม' },
  { id: '4', title: 'แบบประเมินภาวะแทรกซ้อนที่ผิวหนังรอบทวารเทียม' },
];

export default function FormMenu() {
  const navigate = useNavigate();

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f0fdf4', // พื้นหลังสีเขียวมิ้นต์อ่อนสะอาดตา
      padding: '32px 16px',
      fontFamily: "'Sarabun', 'Inter', sans-serif"
    }}>
      <div style={{
        maxWidth: '600px',
        margin: '0 auto',
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        padding: '28px 24px',
        boxShadow: '0 10px 25px -5px rgba(5, 150, 105, 0.1), 0 8px 10px -6px rgba(5, 150, 105, 0.1)'
      }}>
        
        {/* หัวข้อหน้าเมนู */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h2 style={{ color: '#0f766e', fontSize: '20px', fontWeight: 'bold', margin: 0 }}>
            เลือกแบบประเมิน
          </h2>
          <button
            onClick={() => navigate('/history')}
            style={{
              padding: '6px 14px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #10b981',
              color: '#047857',
              borderRadius: '20px',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            📋 ดูประวัติการทำแบบประเมิน
          </button>
        </div>

        {/* รายการฟอร์มทั้ง 4 ชุด */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {formsList.map((item) => (
            <div
              key={item.id}
              onClick={() => navigate(`/form/${item.id}`)}
              style={{
                backgroundColor: '#ffffff',
                padding: '16px 20px',
                borderRadius: '12px',
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.02)',
                border: '1px solid #a7f3d0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#f0fdf4';
                e.currentTarget.style.borderColor = '#059669';
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(5, 150, 105, 0.15)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#ffffff';
                e.currentTarget.style.borderColor = '#a7f3d0';
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.02)';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: '600',
                  flexShrink: 0
                }}>
                  {item.id}
                </span>
                <span style={{ wordBreak: 'break-word', color: '#0f172a', fontSize: '15px', fontWeight: '500', lineHeight: '1.4' }}>
                  {item.title}
                </span>
              </div>
              <span style={{ color: '#059669', fontSize: '20px', fontWeight: 'bold', marginLeft: '8px' }}>
                ›
              </span>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}