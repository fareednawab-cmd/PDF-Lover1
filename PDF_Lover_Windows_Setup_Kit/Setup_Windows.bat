@echo off
setlocal enabledelayedexpansion
title PDF Lover — Windows Setup Builder (.exe)

echo ============================================================
echo   PDF Lover — Windows Setup Installer Builder (.exe)
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 20+ is required to build the Windows Setup .exe.
  echo Please install Node.js LTS from https://nodejs.org/ and re-run Setup_Windows.bat.
  pause
  exit /b 1
)

echo [1/6] Installing application dependencies...
call npm install
if errorlevel 1 goto :error

if not exist "public\pdf.worker.min.mjs" (
  if exist "node_modules\pdfjs-dist\build\pdf.worker.min.mjs" (
    copy /Y "node_modules\pdfjs-dist\build\pdf.worker.min.mjs" "public\pdf.worker.min.mjs" >nul
  )
)

echo.
echo [2/6] Building PDF Lover frontend bundle (dist)...
call npm run build
if errorlevel 1 goto :error

echo.
echo [3/6] Bundling local Windows backend server (server.cjs)...
if exist "desktop\app" rmdir /S /Q "desktop\app"
if exist "desktop\electron" rmdir /S /Q "desktop\electron"
mkdir "desktop\app"
mkdir "desktop\electron"

call npx esbuild server.ts --bundle --platform=node --format=cjs --outfile=desktop/app/server.cjs --external:vite --external:lightningcss --external:@tailwindcss/vite
if errorlevel 1 goto :error

xcopy /E /I /Y "dist" "desktop\app\dist" >nul
if exist "node_modules\pdfjs-dist\cmaps" (
  xcopy /E /I /Y "node_modules\pdfjs-dist\cmaps" "desktop\app\dist\cmaps" >nul
)
copy /Y "public\icon.ico" "desktop\app\icon.ico" >nul
copy /Y "electron\main.cjs" "desktop\electron\main.cjs" >nul
copy /Y "electron\preload.cjs" "desktop\electron\preload.cjs" >nul
copy /Y "electron-builder.yml" "desktop\electron-builder.yml" >nul

echo.
echo [4/6] Running pre-flight verification on bundled Windows server...
node -e "const m = require('./desktop/app/server.cjs'); if (typeof m.startServer !== 'function') { process.exit(1); } console.log('  OK: server.cjs exports startServer()');"
if errorlevel 1 goto :error

echo.
echo [5/6] Installing Electron & Windows NSIS packager...
set CSC_IDENTITY_AUTO_DISCOVERY=false
pushd desktop
call npm install
if errorlevel 1 (
  popd
  goto :error
)

echo.
echo [6/6] Building Windows Setup.exe & Portable.exe...
call npx electron-builder --config electron-builder.yml --win
if errorlevel 1 (
  popd
  goto :error
)
popd

echo.
echo ============================================================
echo   SUCCESS! Windows installers created inside: release\
echo   - release\PDF Lover Setup 1.0.0.exe    (Full Setup Wizard)
echo   - release\PDF Lover Portable 1.0.0.exe (No-install EXE)
echo ============================================================
if exist "release" explorer release
pause
exit /b 0

:error
echo.
echo [FAILED] Build stopped due to an error above.
pause
exit /b 1
