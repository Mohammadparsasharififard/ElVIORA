@echo off
REM Download COLMAP + OpenMVS into C:\elviora-tools for HQ photogrammetry.
cd /d "%~dp0.."

set TOOLS=C:\elviora-tools
set PY=C:\elviora-py\Scripts\python.exe
mkdir "%TOOLS%" 2>nul

echo === ElVIORA HQ tools installer ===

if exist "%PY%" (
  echo Installing open3d...
  "%PY%" -m pip install open3d --default-timeout=1000
)

echo Downloading COLMAP...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$tools='%TOOLS%'; $zip=Join-Path $tools 'colmap.zip'; $dir=Join-Path $tools 'COLMAP';" ^
  "if (Test-Path (Join-Path $dir 'bin\colmap.exe')) { Write-Host 'COLMAP present'; exit 0 };" ^
  "Invoke-WebRequest -Uri 'https://github.com/colmap/colmap/releases/download/3.11.1/colmap-x64-windows-cuda.zip' -OutFile $zip -UseBasicParsing;" ^
  "if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; Expand-Archive $zip $dir -Force; Write-Host 'COLMAP OK'"

echo Downloading OpenMVS...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$tools='%TOOLS%'; $zip=Join-Path $tools 'openmvs.zip'; $dir=Join-Path $tools 'OpenMVS';" ^
  "if (Get-ChildItem $dir -Recurse -Filter DensifyPointCloud.exe -EA SilentlyContinue) { Write-Host 'OpenMVS present'; exit 0 };" ^
  "Invoke-WebRequest -Uri 'https://github.com/cdcseacave/openMVS/releases/download/v2.4.0/OpenMVS_Windows_x64.zip' -OutFile $zip -UseBasicParsing;" ^
  "if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; Expand-Archive $zip $dir -Force; Write-Host 'OpenMVS OK'"

echo.
echo Optional CUDA PyTorch:
echo   %PY% -m pip uninstall -y torch torchvision
echo   %PY% -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
echo.
echo Done. Use start-elviora.cmd
pause
