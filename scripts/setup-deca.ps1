# ElVIORA DECA setup for Windows (NVIDIA GPU)
# Run from repo root: .\scripts\setup-deca.ps1

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$ServiceDir = Join-Path $RepoRoot "services\reconstruction"
$VenvDir = Join-Path $ServiceDir ".venv"
$ModelsDir = Join-Path $ServiceDir "models\DECA"
$EnvLocal = Join-Path $RepoRoot ".env.local"

Write-Host "=== ElVIORA DECA Setup ===" -ForegroundColor Cyan
Write-Host "Service directory: $ServiceDir"

# 1. Python venv
Set-Location $ServiceDir

if (-not (Test-Path $VenvDir)) {
    Write-Host "Creating virtual environment..." -ForegroundColor Yellow
    py -m venv .venv
} else {
    Write-Host "Virtual environment already exists." -ForegroundColor Green
}

$Activate = Join-Path $VenvDir "Scripts\Activate.ps1"
if (-not (Test-Path $Activate)) {
    Write-Error "Could not find venv activation script at $Activate"
}

. $Activate

# 2. Base requirements
Write-Host "Installing base requirements..." -ForegroundColor Yellow
py -m pip install --upgrade pip
py -m pip install -r requirements.txt

# 3. PyTorch with CUDA (default cu124; change if needed)
Write-Host "Installing PyTorch (CUDA 12.4)..." -ForegroundColor Yellow
Write-Host "If this fails, try cu121 or cu118 from https://pytorch.org/get-started/locally/" -ForegroundColor DarkGray
py -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124

# 4. DECA
Write-Host "Installing DECA..." -ForegroundColor Yellow
py -m pip install git+https://github.com/YadiraF/DECA.git

# 5. Model weights folder
if (-not (Test-Path $ModelsDir)) {
    New-Item -ItemType Directory -Path $ModelsDir -Force | Out-Null
    Write-Host "Created models folder: $ModelsDir" -ForegroundColor Green
}

$RequiredWeights = @(
    "deca_model.tar",
    "FLAME_albedo_from_BFM.npz",
    "head_template.obj"
)

$Missing = @()
foreach ($file in $RequiredWeights) {
    $path = Join-Path $ModelsDir $file
    if (-not (Test-Path $path)) {
        $Missing += $file
    }
}

if ($Missing.Count -gt 0) {
    Write-Host ""
    Write-Host "MISSING DECA WEIGHTS — download from https://github.com/YadiraF/DECA" -ForegroundColor Red
    foreach ($file in $Missing) {
        Write-Host "  - $ModelsDir\$file" -ForegroundColor Red
    }
    Write-Host ""
    Write-Host "DECA will not run until these files are present." -ForegroundColor Yellow
} else {
    Write-Host "All DECA weight files found." -ForegroundColor Green
}

# 6. .env.local for Next.js
if (-not (Test-Path $EnvLocal)) {
    @"
RECONSTRUCTION_API_URL=http://localhost:8000
"@ | Out-File -FilePath $EnvLocal -Encoding utf8
    Write-Host "Created .env.local with RECONSTRUCTION_API_URL" -ForegroundColor Green
} else {
    $content = Get-Content $EnvLocal -Raw
    if ($content -notmatch "RECONSTRUCTION_API_URL") {
        Add-Content $EnvLocal "`nRECONSTRUCTION_API_URL=http://localhost:8000"
        Write-Host "Added RECONSTRUCTION_API_URL to .env.local" -ForegroundColor Green
    } else {
        Write-Host ".env.local already configured." -ForegroundColor Green
    }
}

# 7. Start helper script
$StartScript = Join-Path $ServiceDir "start-deca.ps1"
@"
# Start reconstruction API with DECA enabled
`$env:DECA_ENABLED = "true"
`$env:DECA_MODEL_PATH = "$ModelsDir"
Set-Location "$ServiceDir"
. "$Activate"
py -m uvicorn app.main:app --reload --port 8000
"@ | Out-File -FilePath $StartScript -Encoding utf8

Write-Host ""
Write-Host "=== Setup complete ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  1. Place DECA weights in: $ModelsDir" -ForegroundColor White
Write-Host "  2. Start API:  .\services\reconstruction\start-deca.ps1" -ForegroundColor White
Write-Host "  3. Verify:     http://localhost:8000/health  (decaAvailable: true)" -ForegroundColor White
Write-Host "  4. Frontend:   npm run dev  (from repo root)" -ForegroundColor White
Write-Host ""
