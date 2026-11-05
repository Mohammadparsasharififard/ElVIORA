@echo off
setlocal enabledelayedexpansion
REM Install only the DECA Python library (decalib) into C:\elviora-py
REM Does NOT re-download model weights — uses services\reconstruction\models\DECA
cd /d "%~dp0.."

set PY=C:\elviora-py\Scripts\python.exe
set MODELS=%~dp0..\services\reconstruction\models\DECA
set DEST=C:\elviora-py\DECA-master
set ZIP=C:\elviora-py\DECA-master.zip

if not exist "%PY%" (
  echo Missing C:\elviora-py. Create the venv with torch first.
  pause
  exit /b 1
)

if not exist "%MODELS%\generic_model.pkl" (
  echo WARNING: generic_model.pkl not found in %MODELS%
) else (
  mkdir "C:\elviora-py\Lib\site-packages\data" 2>nul
  copy /Y "%MODELS%\generic_model.pkl" "C:\elviora-py\Lib\site-packages\data\generic_model.pkl" >nul
  echo Copied generic_model.pkl
)

REM landmark_embedding.npy maps the 68 iBUG points onto FLAME vertices. FLAME's
REM constructor loads it unconditionally, so without it DECA cannot instantiate
REM at all and every reconstruction request fails with a 503. It ships in the
REM DECA repo's data folder, so a partial extraction is the usual cause.
if not exist "%DEST%\data\landmark_embedding.npy" (
  echo DECA data folder is incomplete - re-extracting from source...
  if exist "%DEST%" rmdir /S /Q "%DEST%"
  if exist "%ZIP%" del /Q "%ZIP%"
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/yfeng95/DECA/archive/refs/heads/master.zip' -OutFile '%ZIP%'; Expand-Archive -Path '%ZIP%' -DestinationPath 'C:\elviora-py' -Force"
)

if not exist "%DEST%\decalib" (
  echo Downloading DECA source code zip...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/yfeng95/DECA/archive/refs/heads/master.zip' -OutFile '%ZIP%'; Expand-Archive -Path '%ZIP%' -DestinationPath 'C:\elviora-py' -Force"
)

if exist "%DEST%\data" (
  echo Syncing DECA runtime data files...
  mkdir "C:\elviora-py\Lib\site-packages\data" 2>nul
  xcopy /Y /Q "%DEST%\data\*.*" "C:\elviora-py\Lib\site-packages\data\" >nul
)

set MISSING=
for %%F in (landmark_embedding.npy fixed_displacement_256.npy texture_data_256.npy uv_face_mask.png uv_face_eye_mask.png mean_texture.jpg) do (
  if not exist "C:\elviora-py\Lib\site-packages\data\%%F" set MISSING=!MISSING! %%F
)

echo Writing setup.py (namespace packages so utils/models are included)...
(
  echo from setuptools import setup, find_namespace_packages
  echo setup^(name="decalib", version="0.0.1", packages=find_namespace_packages^(include=["decalib*"]^), include_package_data=True^)
) > "%DEST%\setup.py"

echo Installing DECA runtime deps (without pinning torch)...
"%PY%" -m pip install "numpy" "scipy" "scikit-image" "opencv-python" "PyYAML" "yacs" "face-alignment" "kornia" "ninja" "fvcore" --default-timeout=1000

echo Installing chumpy (needs --no-build-isolation; ElVIORA patches NumPy 2 / Py3.12)...
"%PY%" -m pip install chumpy --no-build-isolation --default-timeout=1000

echo Installing decalib into C:\elviora-py ...
"%PY%" -m pip uninstall -y decalib 2>nul
"%PY%" -m pip install "%DEST%" --default-timeout=1000
"%PY%" -c "from decalib.deca import DECA; print('decalib OK')"

if not "!MISSING!"=="" (
  echo.
  echo ERROR: these DECA data files are still missing:!MISSING!
  echo They belong in C:\elviora-py\Lib\site-packages\data
  echo Reconstruction will report 503 until they are present.
  echo Copy them from a complete DECA checkout's data folder.
  pause
  exit /b 1
)

echo.
echo Done. Double-click start-elviora.cmd to run the app.
pause
