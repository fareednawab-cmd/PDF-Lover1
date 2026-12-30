PDF LOVER — WINDOWS DESKTOP SETUP KIT
======================================

Option 1: Build Windows Setup Installer (.exe)
  1. Install Node.js 20+ LTS (https://nodejs.org/) if not already installed.
  2. Double-click Setup_Windows.bat
  3. Wait for the build to complete. Your Windows executables will appear in release\:
     - release\PDF Lover Setup 1.0.0.exe    (NSIS Setup Wizard + Start Menu + Desktop Shortcut + .pdf File Association)
     - release\PDF Lover Portable 1.0.0.exe (Standalone portable executable)

Option 2: Run Immediately on Windows (Local App Window + USB Scanner Support)
  1. Double-click Run_PDF_Lover_Windows.bat
  2. Opens PDF Lover locally in standalone Microsoft Edge App mode.

Option 3: Build Automatically in the Cloud (No Local Node.js Needed)
  1. Push this folder to a GitHub repository.
  2. Open the Actions tab and run "Build Windows Setup Installer (.exe)".
  3. Download the compiled PDF-Lover-Windows-Setup artifact (.exe files).

Offline PDF Rendering:
  PDF.js worker (public/pdf.worker.min.mjs) is bundled locally, and Setup_Windows.bat
  also packages offline CMaps so PDF viewing, editing, signing & exporting work offline.

Optional AI Features:
  Create a .env file in this folder with GEMINI_API_KEY=your_key to enable AI Summary & OCR.