$ErrorActionPreference = "Stop"
# คัดลอกโมเดลจาก notebook (Stage H) ไปไว้ใน functions/model
# วางไฟล์อย่างใดอย่างหนึ่งไว้ข้างสคริปต์นี้:
#   - model.zip          (ไฟล์ที่ดาวน์โหลดจาก notebook)  หรือ
#   - โฟลเดอร์ model\    (มี model_metadata.json, member_*.onnx, ood_bank.f32)
$zip = Join-Path $PSScriptRoot "model.zip"
$src = Join-Path $PSScriptRoot "model"
$dst = Join-Path $PSScriptRoot "functions\model"
New-Item -ItemType Directory -Force -Path $dst | Out-Null

if (Test-Path $zip) {
  Get-ChildItem $dst -File | Remove-Item -Force
  Expand-Archive -Path $zip -DestinationPath $dst -Force
} elseif (Test-Path (Join-Path $src "model_metadata.json")) {
  Get-ChildItem $dst -File | Remove-Item -Force
  Copy-Item (Join-Path $src "*") $dst -Recurse -Force
} else {
  throw "ไม่พบ model.zip หรือ model\model_metadata.json (ได้จาก notebook Stage H)"
}

if (!(Test-Path (Join-Path $dst "model_metadata.json"))) { throw "ใน functions/model ไม่มี model_metadata.json" }
Write-Host "คัดลอกโมเดลไป functions/model แล้ว:" -ForegroundColor Green
Get-ChildItem $dst | ForEach-Object { Write-Host ("  {0}  ({1:N1} MB)" -f $_.Name, ($_.Length / 1MB)) }
