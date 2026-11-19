# Verify reconstruction API health and mesh quality
# Run after start-deca.ps1 is running

$ErrorActionPreference = "Stop"

$Port = if ($env:RECONSTRUCTION_PORT) { $env:RECONSTRUCTION_PORT } else { "8001" }
$HealthUrl = "http://localhost:$Port/health"

Write-Host "Checking reconstruction API at $HealthUrl ..." -ForegroundColor Cyan

try {
    $response = Invoke-RestMethod -Uri $HealthUrl -Method Get
} catch {
    Write-Host "FAIL: API not reachable. Start with .\services\reconstruction\start-deca.ps1" -ForegroundColor Red
    exit 1
}

Write-Host "Status:        $($response.status)" -ForegroundColor White
Write-Host "DECA available: $($response.decaAvailable)" -ForegroundColor $(if ($response.decaAvailable) { "Green" } else { "Yellow" })

if (-not $response.decaAvailable) {
    Write-Host ""
    Write-Host "DECA is not active. You will get a flat preview mesh (3072 vertices)." -ForegroundColor Yellow
    Write-Host "Ensure weights are in services\reconstruction\models\DECA\ and DECA_ENABLED=true." -ForegroundColor Yellow
    exit 0
}

Write-Host ""
Write-Host "DECA is ready. In the app you should see:" -ForegroundColor Green
Write-Host "  - Badge: DECA 3D (green)" -ForegroundColor Green
Write-Host "  - Vertex count: 5000+ (not 3072)" -ForegroundColor Green
Write-Host "  - Rotating view shows nose/cheek/jaw volume" -ForegroundColor Green
Write-Host ""
Write-Host "Use Guided 3D capture (front + both profiles) for best side anatomy." -ForegroundColor Cyan
