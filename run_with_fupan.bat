@echo off
setlocal

set "ROOT=%~dp0"
set "ENV_NAME=fupan"
set "APP_URL=http://127.0.0.1:8000"

echo Building frontend and starting backend with conda environment: %ENV_NAME%
echo.

where conda.exe >nul 2>nul
if errorlevel 1 (
  if exist "D:\Miniforge3\Scripts\conda.exe" (
    set "CONDA_EXE=D:\Miniforge3\Scripts\conda.exe"
  ) else if exist "D:\Miniconda3\Scripts\conda.exe" (
    set "CONDA_EXE=D:\Miniconda3\Scripts\conda.exe"
  ) else if exist "C:\ProgramData\Miniconda3\Scripts\conda.exe" (
    set "CONDA_EXE=C:\ProgramData\Miniconda3\Scripts\conda.exe"
  ) else if exist "C:\ProgramData\Anaconda3\Scripts\conda.exe" (
    set "CONDA_EXE=C:\ProgramData\Anaconda3\Scripts\conda.exe"
  ) else (
    echo conda.exe was not found.
    echo Please install Miniforge/Miniconda, or add conda to PATH.
    pause
    exit /b 1
  )
) else (
  set "CONDA_EXE=conda.exe"
)

"%CONDA_EXE%" env list | findstr /R /C:"^%ENV_NAME%[ *]" >nul
if errorlevel 1 (
  echo Conda environment "%ENV_NAME%" was not found.
  echo You can create it with:
  echo   conda env create -f "%ROOT%environment.yml"
  pause
  exit /b 1
)

if not exist "%ROOT%html\node_modules" (
  echo Frontend dependencies were not found. Installing with npm...
  pushd "%ROOT%html"
  call npm.cmd install
  if errorlevel 1 (
    popd
    echo npm install failed.
    pause
    exit /b 1
  )
  popd
)

echo Building frontend...
pushd "%ROOT%html"
call npm.cmd run build
if errorlevel 1 (
  popd
  echo Frontend build failed.
  pause
  exit /b 1
)
popd

echo.
echo Starting backend. Open this URL:
echo   %APP_URL%
echo.
start "open review-analysis" cmd /c "timeout /t 4 /nobreak >nul && start "" "%APP_URL%""

pushd "%ROOT%web"
"%CONDA_EXE%" run -n %ENV_NAME% python main.py
set "EXIT_CODE=%ERRORLEVEL%"
popd

pause
exit /b %EXIT_CODE%
