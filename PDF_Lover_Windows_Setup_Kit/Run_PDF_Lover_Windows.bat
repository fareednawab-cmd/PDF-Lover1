@echo off
setlocal
title PDF Lover — Windows Desktop Launcher

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 20+ is required. Download from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies first...
  call npm install
)

if not exist "public\pdf.worker.min.mjs" (
  if exist "node_modules\pdfjs-dist\build\pdf.worker.min.mjs" (
    copy /Y "node_modules\pdfjs-dist\build\pdf.worker.min.mjs" "public\pdf.worker.min.mjs" >nul
  )
)

if not exist "dist\index.html" (
  echo Building PDF Lover for Windows...
  call npm run build
)

set NODE_ENV=production
set PORT=3456

echo Starting PDF Lover local Windows server on http://127.0.0.1:%PORT% ...
start "PDF Lover Server" /MIN cmd /c "npx tsx server.ts"

timeout /t 2 /nobreak >nul

:: Launch in clean Edge/Chrome App Window if available, otherwise default browser
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:%PORT%
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:%PORT%
) else (
  start "" http://127.0.0.1:%PORT%
)
