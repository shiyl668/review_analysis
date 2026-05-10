@echo off
setlocal

set "ROOT=%~dp0"
set "SOURCE_ENV=D:\Miniforge3\envs\fupan"
set "PACKAGE_ROOT=%ROOT%portable_build"
set "APP_DIR=%PACKAGE_ROOT%\review_analysis"
set "RUNTIME_ARCHIVE=%PACKAGE_ROOT%\runtime.tar.gz"
set "ZIP_PATH=%ROOT%review_analysis_portable.zip"

if not exist "%SOURCE_ENV%\python.exe" (
  echo Source conda environment was not found:
  echo   %SOURCE_ENV%
  pause
  exit /b 1
)

where conda-pack.exe >nul 2>nul
if errorlevel 1 (
  if exist "D:\Miniforge3\Scripts\conda-pack.exe" (
    set "CONDA_PACK=D:\Miniforge3\Scripts\conda-pack.exe"
  ) else if exist "%SOURCE_ENV%\Scripts\conda-pack.exe" (
    set "CONDA_PACK=%SOURCE_ENV%\Scripts\conda-pack.exe"
  ) else (
    echo conda-pack was not found.
    echo Install it once in base or fupan, for example:
    echo   D:\Miniforge3\Scripts\conda.exe install -n base -c conda-forge conda-pack
    echo.
    pause
    exit /b 1
  )
) else (
  set "CONDA_PACK=conda-pack.exe"
)

echo Building frontend...
cd /d "%ROOT%html" || exit /b 1
call npm.cmd run build
if errorlevel 1 (
  echo Frontend build failed.
  pause
  exit /b 1
)

echo Cleaning old portable package...
if exist "%PACKAGE_ROOT%" rmdir /s /q "%PACKAGE_ROOT%"
if exist "%ZIP_PATH%" del /q "%ZIP_PATH%"
mkdir "%APP_DIR%" || exit /b 1

echo Copying application files...
robocopy "%ROOT%web" "%APP_DIR%\web" /E /XD __pycache__ logs /XF *.pyc >nul
mkdir "%APP_DIR%\html" >nul 2>nul
robocopy "%ROOT%html\dist" "%APP_DIR%\html\dist" /E >nul
copy /Y "%ROOT%start_review_analysis.bat" "%APP_DIR%\start_review_analysis.bat" >nul

echo Packing conda environment. This can take several minutes...
"%CONDA_PACK%" -p "%SOURCE_ENV%" -o "%RUNTIME_ARCHIVE%" --force
if errorlevel 1 (
  echo conda-pack failed.
  pause
  exit /b 1
)

echo Extracting runtime...
mkdir "%APP_DIR%\runtime" || exit /b 1
tar -xzf "%RUNTIME_ARCHIVE%" -C "%APP_DIR%\runtime"
if errorlevel 1 (
  echo Failed to extract runtime archive.
  pause
  exit /b 1
)

echo Creating zip package...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -LiteralPath '%APP_DIR%' -DestinationPath '%ZIP_PATH%' -Force"
if errorlevel 1 (
  echo Failed to create zip package.
  pause
  exit /b 1
)

echo.
echo Done:
echo   %ZIP_PATH%
echo.
echo Copy this zip to another Windows machine, extract it, and double-click:
echo   start_review_analysis.bat
echo.
echo Note: MySQL and Redis still need to be reachable with the config in web\config\config.toml.
pause
