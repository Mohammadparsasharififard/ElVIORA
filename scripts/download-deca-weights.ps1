# Download DECA weights into services/reconstruction/models/DECA/
# Run from repo root: .\scripts\download-deca-weights.ps1

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Dest = Join-Path $RepoRoot "services\reconstruction\models\DECA"
New-Item -ItemType Directory -Force -Path $Dest | Out-Null

Write-Host "=== DECA weight downloader ===" -ForegroundColor Cyan
Write-Host "Target: $Dest`n"

function Download-IfMissing {
    param(
        [string]$Url,
        [string]$OutFile,
        [long]$MinBytes = 1
    )
    $name = Split-Path $OutFile -Leaf
    if ((Test-Path $OutFile) -and ((Get-Item $OutFile).Length -ge $MinBytes)) {
        Write-Host "[skip] $name already present ($((Get-Item $OutFile).Length) bytes)" -ForegroundColor Green
        return
    }
    Write-Host "[download] $name ..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $Url -OutFile $OutFile
    Write-Host "[done] $name ($((Get-Item $OutFile).Length) bytes)" -ForegroundColor Green
}

# 1. From DECA GitHub (small, no login)
Download-IfMissing `
    -Url "https://raw.githubusercontent.com/yfeng95/DECA/master/data/head_template.obj" `
    -OutFile (Join-Path $Dest "head_template.obj") `
    -MinBytes 500000

# 2. DECA trained model (~414 MB, do NOT unzip)
Download-IfMissing `
    -Url "https://drive.usercontent.google.com/download?id=1rp8kdyLPvErw2dTmqtjISRVvQLj6Yzje&export=download" `
    -OutFile (Join-Path $Dest "deca_model.tar") `
    -MinBytes 400000000

# 3. Albedo texture map (~1.26 GB, community mirror on Hugging Face)
$albedo = Join-Path $Dest "FLAME_albedo_from_BFM.npz"
if (-not (Test-Path $albedo) -or (Get-Item $albedo).Length -lt 1000000000) {
    Write-Host "[download] FLAME_albedo_from_BFM.npz (~1.26 GB) — this may take several minutes..." -ForegroundColor Yellow
    $hfUrl = "https://huggingface.co/camenduru/TalkingHead/resolve/main/FLAME_albedo_from_BFM.npz"
    try {
        Invoke-WebRequest -Uri $hfUrl -OutFile $albedo
        Write-Host "[done] FLAME_albedo_from_BFM.npz" -ForegroundColor Green
    } catch {
        Write-Host "[warn] Hugging Face download failed. Install huggingface-cli and run:" -ForegroundColor Red
        Write-Host "  py -m pip install huggingface_hub" -ForegroundColor White
        Write-Host "  py -m huggingface_hub.cli download camenduru/TalkingHead FLAME_albedo_from_BFM.npz --local-dir `"$Dest`"" -ForegroundColor White
    }
} else {
    Write-Host "[skip] FLAME_albedo_from_BFM.npz already present" -ForegroundColor Green
}

# 4. FLAME generic_model.pkl — REQUIRES your personal registration (cannot be automated)
$flamePkl = Join-Path $Dest "generic_model.pkl"
if (-not (Test-Path $flamePkl)) {
    Write-Host ""
    Write-Host "MANUAL STEP REQUIRED: generic_model.pkl (FLAME license)" -ForegroundColor Red
    Write-Host "  1. Register at https://flame.is.tue.mpg.de/" -ForegroundColor White
    Write-Host "  2. Download FLAME 2020 zip" -ForegroundColor White
    Write-Host "  3. Copy generic_model.pkl to:" -ForegroundColor White
    Write-Host "     $flamePkl" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "  Also copy the same file into your DECA package data folder after pip install:" -ForegroundColor White
    Write-Host "     services\reconstruction\.venv\Lib\site-packages\data\generic_model.pkl" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "=== Status ===" -ForegroundColor Cyan
Get-ChildItem $Dest | Format-Table Name, @{N='Size_MB';E={[math]::Round($_.Length/1MB,1)}} -AutoSize

$required = @("deca_model.tar", "FLAME_albedo_from_BFM.npz", "head_template.obj", "generic_model.pkl")
$missing = $required | Where-Object { -not (Test-Path (Join-Path $Dest $_)) }
if ($missing.Count -eq 0) {
    Write-Host "All files present. Run .\services\reconstruction\start-deca.ps1" -ForegroundColor Green
} else {
    Write-Host "Still missing: $($missing -join ', ')" -ForegroundColor Yellow
}
