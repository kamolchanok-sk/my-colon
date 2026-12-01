$ErrorActionPreference = "Stop"

Write-Host "Installing Firebase Functions dependencies..." -ForegroundColor Cyan
Set-Location "$PSScriptRoot\functions"
npm install

Set-Location $PSScriptRoot
$modelDir = "$PSScriptRoot\functions\model"
if (Test-Path "$modelDir\model_metadata.json") {
  Write-Host "พบ model_metadata.json (มีด่านตรวจภาพ)" -ForegroundColor Green
} elseif (Test-Path "$modelDir\best_model.onnx") {
  Write-Host "⚠️ มีแค่ best_model.onnx: ระบบจะทำนายได้ แต่ไม่มีด่านตรวจภาพเบลอ/ไม่ใช่ภาพแผล (รัน notebook Stage H แล้ว setup-model.ps1)" -ForegroundColor Yellow
} else {
  throw "Missing functions/model (รัน notebook Stage H แล้ว setup-model.ps1)"
}

Write-Host "Testing model locally..." -ForegroundColor Cyan
Set-Location "$PSScriptRoot\functions"
node test_local.js   # โหลดโมเดลได้ไหม (ใส่ชื่อรูปต่อท้ายเพื่อทดสอบทำนาย)
Set-Location $PSScriptRoot

Write-Host "Building frontend..." -ForegroundColor Cyan
npm run build

Write-Host "Deploying Functions + Hosting + Firestore/Storage rules..." -ForegroundColor Cyan
firebase deploy --only "functions,hosting,firestore:rules,storage"
