@echo off
setlocal EnableExtensions
cd /d "%~dp0"
set "EXITCODE=0"
set "LOG=%~dp0elviora-start.log"

echo ===== ElVIORA start %DATE% %TIME% ===== > "%LOG%"

title ElVIORA
color 0A
cls
echo.
echo  ========================================
echo   ElVIORA - one-click start
echo  ========================================
echo.
echo  Leave this window open while using the app.
echo  Close it or press Ctrl+C to stop.
echo  Log file: elviora-start.log
echo.

where npm >nul 2>&1
if errorlevel 1 (
  color 0C
  echo ERROR: Node.js / npm not found on PATH.>> "%LOG%"
  echo ERROR: Node.js / npm not found on PATH.
  echo Install Node.js LTS from https://nodejs.org
  echo then close and reopen this window.
  set "EXITCODE=1"
  goto :hold
)

where node >nul 2>&1
if errorlevel 1 (
  color 0C
  echo ERROR: node.exe not found on PATH.>> "%LOG%"
  echo ERROR: node.exe not found on PATH.
  set "EXITCODE=1"
  goto :hold
)

if not exist "C:\elviora-py\Scripts\python.exe" (
  where python >nul 2>&1
  if errorlevel 1 (
    color 0C
    echo ERROR: Missing Python (not in PATH or C:\elviora-py)>> "%LOG%"
    echo ERROR: Missing Python (not in PATH or C:\elviora-py)
    echo Create the Python venv or add Python to PATH first.
    set "EXITCODE=1"
    goto :hold
  )
)

REM Already healthy? Open browser and keep this message visible.
powershell -NoProfile -Command "try { $a = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8001/health -TimeoutSec 2; $w = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000 -TimeoutSec 2; if ($a.StatusCode -eq 200 -and $w.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  echo ElVIORA is already running.
  echo Opening http://localhost:3000 ...
  echo already-running >> "%LOG%"
  start "" http://localhost:3000
  echo.
  goto :hold
)

if not exist "node_modules\next" (
  echo Installing website packages first time...
  call npm install
  if errorlevel 1 (
    color 0C
    echo npm install failed. See elviora-start.log
    echo npm install failed >> "%LOG%"
    set "EXITCODE=1"
    goto :hold
  )
  echo.
)

echo Checking 3D model data...
node scripts\ensure-deca-data.js
if errorlevel 1 (
  color 0E
  echo WARNING: Some DECA data files may be missing.
  echo.
)

echo.
echo Starting API + website...
echo Browser will open at http://localhost:3000
echo Do NOT double-click this launcher again while it is running.
echo.
echo start:all begin >> "%LOG%"

call npm run start:all
set "EXITCODE=%ERRORLEVEL%"
echo start:all exit %EXITCODE% >> "%LOG%"

echo.
if not "%EXITCODE%"=="0" (
  color 0C
  echo ElVIORA stopped with code %EXITCODE%.
  echo See elviora-start.log in this folder for details.
) else (
  echo ElVIORA stopped.
)
echo.

:hold
echo Press any key to close this window...
pause >nul
exit /b %EXITCODE%
