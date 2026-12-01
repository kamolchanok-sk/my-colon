import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';

// 1. นำเข้าไฟล์หน้าต่างๆ (Pages) ที่เราสร้างไว้
import Login from './pages/Login';
import FormMenu from './pages/FormMenu';
import Form from './pages/Form';
import History from './pages/History';
import MedTeam from './pages/MedTeam';
import Register from "./pages/Register";
import Profile from "./pages/Profile"; 
import CareGuide from "./pages/CareGuide";
import WoundHistory from "./pages/WoundHistory"; 

function App() {
  return (
    // BrowserRouter คือตัวคุมเส้นทางทั้งหมดของแอป
    <BrowserRouter> 
      <Routes>
        {/* ตั้งค่า Path (URL) ว่าจะให้ไปเรียกไฟล์ไหนมาแสดง */}
        <Route path="/" element={<Login />} />
        
        {/* หน้าลงทะเบียน */}
        <Route path="/register" element={<Register />} /> 
        
        {/* หน้า Profile */}
        <Route path="/profile" element={<Profile />} />

        {/* เมื่อผู้ใช้กดมาจาก Rich Menu (/form) จะเจอหน้าเลือก 5 แบบประเมินก่อน */}
        <Route path="/form" element={<FormMenu />} />
        {/* เมื่อผู้ใช้คลิกเลือกแบบประเมิน จะส่ง formType ต่อท้ายเข้ามาหน้าข้อคำถาม */}
        <Route path="/form/:formType" element={<Form />} />

        <Route path="/medteam" element={<MedTeam />} />
        <Route path="/history" element={<History />} />
        <Route path="/care" element={<CareGuide />} />
        <Route path="/woundhistory" element={<WoundHistory />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;