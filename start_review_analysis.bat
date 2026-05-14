@echo off
setlocal

set "ROOT=%~dp0"
set "ENV_NAME=fupan"
set "BACKEND_URL=http://127.0.0.1:8000"
set "FRONTEND_URL=http://127.0.0.1:5173"

echo Starting Review Analysis with conda environment: %ENV_NAME%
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

if not exist "%ROOT%web\main.py" (
  echo Backend entry was not found:
  echo   %ROOT%web\main.py
  pause
  exit /b 1
)

if not exist "%ROOT%html\package.json" (
  echo Frontend package file was not found:
  echo   %ROOT%html\package.json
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

echo Backend:  %BACKEND_URL%
echo Frontend: %FRONTEND_URL%
echo.
echo Two command windows will open for backend and frontend logs.
echo Close those windows to stop the services.
echo.

start "review-analysis backend" /D "%ROOT%web" cmd /k ""%CONDA_EXE%" run -n %ENV_NAME% python main.py"
start "review-analysis frontend" /D "%ROOT%html" cmd /k "npm.cmd run dev -- --host 0.0.0.0"

timeout /t 3 /nobreak >nul
start "" "%FRONTEND_URL%"

endlocal
