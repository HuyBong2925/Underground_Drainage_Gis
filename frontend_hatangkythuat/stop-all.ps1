$Ports = @(3000,3001,3002,3003,4000,4001,4002)

$Names = @{
  3000 = "api-gateway"
  3001 = "admin-api"
  3002 = "app-a-api"
  3003 = "app-b-api"
  4000 = "admin-web"
  4001 = "app-a-web"
  4002 = "app-b-web"
}

Write-Host ""
Write-Host "===============================" -ForegroundColor Red
Write-Host "  GeoTree - Stop All Services  " -ForegroundColor Red
Write-Host "===============================" -ForegroundColor Red
Write-Host ""

foreach ($port in $Ports) {

  $name = $Names[$port]

  $conn = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue

  if ($conn) {

    $pid = ($conn | Select-Object -First 1).OwningProcess

    if ($pid -and $pid -ne 0) {

      Write-Host "Stopping $name on port $port (PID: $pid)" -ForegroundColor Yellow

      Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue

      Write-Host "Stopped" -ForegroundColor Green
    }

  } else {

    Write-Host "$name :$port not running" -ForegroundColor Gray

  }

}

Write-Host ""
Write-Host "All services stopped." -ForegroundColor Cyan
Write-Host ""