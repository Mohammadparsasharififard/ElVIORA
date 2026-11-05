# Start ElVIORA reconstruction API with DECA enabled
# Uses short-path venv at C:\elviora-py to avoid Windows path length limits with PyTorch
$ErrorActionPreference = "Stop"

$ServiceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ModelsDir = Join-Path $ServiceDir "models\DECA"
$ShortVenv = "C:\elviora-py"
$VenvPython = Join-Path $ShortVenv "Scripts\python.exe"
$Port = if ($env:RECONSTRUCTION_PORT) { $env:RECONSTRUCTION_PORT } else { "8001" }

if (-not (Test-Path $VenvPython)) {
    Write-Host "Short venv missing at $ShortVenv" -ForegroundColor Red
    Write-Host "Create it with:" -ForegroundColor Yellow
    Write-Host "  py -m venv C:\elviora-py" -ForegroundColor Yellow
    Write-Host "  C:\elviora-py\Scripts\python.exe -m pip install fastapi uvicorn python-multipart numpy Pillow torch torchvision --index-url https://download.pytorch.org/whl/cpu" -ForegroundColor Yellow
    exit 1
}

$required = @("deca_model.tar", "FLAME_albedo_from_BFM.npz", "head_template.obj", "generic_model.pkl")
$missing = @()
foreach ($f in $required) {
    $p = Join-Path $ModelsDir $f
    if (-not (Test-Path $p) -or ((Get-Item $p).Length -eq 0)) {
        $missing += $f
    }
}

if ($missing.Count -gt 0) {
    Write-Host "Missing model files in $ModelsDir :" -ForegroundColor Red
    $missing | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
}

# Ensure FLAME pickle is where DECA expects it
$dataDir = Join-Path $ShortVenv "Lib\site-packages\data"
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
$flameSrc = Join-Path $ModelsDir "generic_model.pkl"
if (Test-Path $flameSrc) {
    Copy-Item $flameSrc (Join-Path $dataDir "generic_model.pkl") -Force
}

Write-Host "Starting API on http://localhost:$Port (DECA_ENABLED=true) ..." -ForegroundColor Cyan
Set-Location $ServiceDir
$env:DECA_ENABLED = "true"
$env:DECA_MODEL_PATH = $ModelsDir
& $VenvPython -m uvicorn app.main:app --reload --host 127.0.0.1 --port $Port
