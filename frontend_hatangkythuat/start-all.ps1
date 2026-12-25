# ============================================================
# GeoTree - Khởi động tất cả services
# ============================================================
# APIs  : admin-api :3001 | app-a-api :3002 | app-b-api :3003
# Gateway: api-gateway :3000
# Web   : admin-web  :4000 | app-a-web :4001 | app-b-web :4002
# ============================================================

$Root = $PSScriptRoot

function Start-Service {
  param(
    [string]$Name,
    [string]$Dir,
    [string]$Command,
    [string]$Color = "White"
  )
  $fullDir = Join-Path $Root $Dir
  $title   = "[$Name]"
  Write-Host "  Starting $title ..." -ForegroundColor $Color
  Start-Process powershell -ArgumentList `
    "-NoExit", `
    "-Command", `
    "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$fullDir'; $Command"
}

Write-Host ""
Write-Host "===============================" -ForegroundColor Cyan
Write-Host "  GeoTree - Start All Services " -ForegroundColor Cyan
Write-Host "===============================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[APIs]" -ForegroundColor Yellow
Start-Service -Name "admin-api   :3001" -Dir "apps\admin-api"   -Command "pnpm dev" -Color Yellow
Start-Sleep -Milliseconds 500
Start-Service -Name "app-a-api   :3002" -Dir "apps\app-a-api"   -Command "pnpm dev" -Color Yellow
Start-Sleep -Milliseconds 500
Start-Service -Name "app-b-api   :3003" -Dir "apps\app-b-api"   -Command "pnpm dev" -Color Yellow
Start-Sleep -Milliseconds 500

Write-Host ""
Write-Host "[Gateway]" -ForegroundColor Magenta
Start-Service -Name "api-gateway :3000" -Dir "apps\api-gateway"  -Command "pnpm dev" -Color Magenta
Start-Sleep -Milliseconds 500

Write-Host ""
Write-Host "[Web]" -ForegroundColor Green
Start-Service -Name "admin-web   :4000" -Dir "apps\admin-web"   -Command "pnpm dev" -Color Green
Start-Sleep -Milliseconds 500
Start-Service -Name "app-a-web   :4001" -Dir "apps\app-a-web"   -Command "pnpm dev" -Color Green
Start-Sleep -Milliseconds 500
Start-Service -Name "app-b-web   :4002" -Dir "apps\app-b-web"   -Command "pnpm dev" -Color Green

Write-Host ""
Write-Host "===============================" -ForegroundColor Cyan
Write-Host "  All services are starting!   " -ForegroundColor Cyan
Write-Host ""
Write-Host "  API Gateway : http://localhost:3000"    -ForegroundColor White
Write-Host "  Admin API   : http://localhost:3001/api/docs" -ForegroundColor White
Write-Host "  App-A API   : http://localhost:3002/api/docs" -ForegroundColor White
Write-Host "  App-B API   : http://localhost:3003/api/docs" -ForegroundColor White
Write-Host "  Admin Web   : http://localhost:4000"    -ForegroundColor White
Write-Host "  App-A Web   : http://localhost:4001"    -ForegroundColor White
Write-Host "  App-B Web   : http://localhost:4002"    -ForegroundColor White
Write-Host "===============================" -ForegroundColor Cyan
Write-Host ""
