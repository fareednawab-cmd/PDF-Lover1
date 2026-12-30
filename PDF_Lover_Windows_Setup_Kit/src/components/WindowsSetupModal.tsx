import React, { useState } from 'react';
import {
  X,
  MonitorDown,
  Download,
  CheckCircle2,
  FolderArchive,
  Terminal,
  ScanLine,
  FileText,
  WifiOff,
  Check,
  Copy,
  Laptop,
  ExternalLink,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface WindowsSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const WindowsSetupModal: React.FC<WindowsSetupModalProps> = ({
  isOpen,
  onClose,
  onNotify,
}) => {
  const { isInstallable, isInstalled, isIOS, isElectronDesktop, install } = usePWAInstall();
  const [isDownloadingKit, setIsDownloadingKit] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [activeTab, setActiveTab] = useState<'instant' | 'installer'>('installer');

  if (!isOpen) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleInstallDesktopPwa = async () => {
    const ok = await install();
    if (ok) {
      onNotify?.('PDF Lover installed as a Windows Desktop App!');
      onClose();
    }
  };

  const handleDownloadWindowsKit = async () => {
    try {
      setIsDownloadingKit(true);
      setDownloadError(null);
      const res = await fetch('/api/windows/download-kit');
      if (!res.ok) {
        throw new Error(`Download failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'PDF_Lover_Windows_Setup_Kit.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify?.('Downloaded PDF_Lover_Windows_Setup_Kit.zip — extract and run Setup_Windows.bat');
    } catch (err: any) {
      setDownloadError(err?.message || 'Unable to generate Windows setup archive.');
    } finally {
      setIsDownloadingKit(false);
    }
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText('Setup_Windows.bat');
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#123b70] text-white">
          <div className="flex items-center gap-2.5">
            <MonitorDown className="w-5 h-5 text-[#7ca8dc]" />
            <div>
              <h2 className="text-base font-bold tracking-tight">
                Windows Setup &amp; Desktop Installer
              </h2>
              <p className="text-[11px] text-[#b8d0ef]">
                Run PDF Lover as a standalone Windows 10/11 application (.exe Setup or Desktop App)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#b8d0ef] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={() => setActiveTab('installer')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'installer'
                ? 'border-[#1769bb] text-[#1769bb] dark:text-[#7ca8dc] bg-white dark:bg-slate-900 rounded-t-lg'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderArchive className="w-3.5 h-3.5" />
            Windows Setup.exe Kit (.zip)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('instant')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'instant'
                ? 'border-[#1769bb] text-[#1769bb] dark:text-[#7ca8dc] bg-white dark:bg-slate-900 rounded-t-lg'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            Instant Windows Desktop App
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {isElectronDesktop && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                You are currently running <strong>PDF Lover Desktop for Windows</strong> with native WIA hardware scanner &amp; local file support enabled.
              </span>
            </div>
          )}

          {activeTab === 'installer' && (
            <div className="space-y-4">
              {/* Primary Download Card */}
              <div className="p-4 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc]/70 dark:bg-blue-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-[#123b70] dark:text-white">
                    PDF Lover Windows Setup Kit (v1.0.0)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    Download the ready-to-build Windows package with Electron NSIS installer config (<strong>PDF Lover Setup 1.0.0.exe</strong> &amp; <strong>Portable .exe</strong>), offline PDF.js engine, Windows icon, and local Edge App-Mode launcher.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadWindowsKit}
                  disabled={isDownloadingKit}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingKit ? 'Packaging Kit...' : 'Download Setup Kit (.zip)'}
                </button>
              </div>

              {downloadError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {downloadError}
                </div>
              )}

              {/* Step-by-step Setup on Windows */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  How to Create &amp; Install Setup.exe on Windows 10 / 11
                </h4>
                <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-[#123b70] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Extract &amp; Install Node.js 20+ LTS
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Unzip <code className="font-mono">PDF_Lover_Windows_Setup_Kit.zip</code> to any folder on Windows (e.g., <code className="font-mono">C:\PDF-Lover</code>).
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-[#123b70] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Double-click <code className="font-mono">Setup_Windows.bat</code>
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyCommand}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          {copiedCmd ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          {copiedCmd ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Compiles the app, verifies the bundled server, and builds <strong>release\PDF Lover Setup 1.0.0.exe</strong> (full Windows installer wizard) and <strong>PDF Lover Portable 1.0.0.exe</strong>. Or double-click <code className="font-mono">Run_PDF_Lover_Windows.bat</code> to launch immediately.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Windows Native Features Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-1">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <FileText className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] mb-1.5" />
                  <div className="font-semibold text-slate-900 dark:text-white">.PDF File Association</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Double-click any PDF in Windows Explorer to open it directly in PDF Lover.
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <ScanLine className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] mb-1.5" />
                  <div className="font-semibold text-slate-900 dark:text-white">Windows WIA Scanners</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Connects directly to USB &amp; networked flatbed/ADF scanners on Windows.
                  </p>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <WifiOff className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] mb-1.5" />
                  <div className="font-semibold text-slate-900 dark:text-white">100% Offline Ready</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Edit, redact, sign, approve, and convert PDFs offline on your PC.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <Terminal className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Also includes <code className="font-mono">.github/workflows/windows-setup.yml</code> for automated cloud builds on Windows runners.
                </span>
              </div>
            </div>
          )}

          {activeTab === 'instant' && (
            <div className="space-y-4">
              {isInstalled ? (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold">Already Running in Desktop App Mode</div>
                    <p className="text-[11px] mt-0.5">
                      PDF Lover is installed on your device and cached for offline use.
                    </p>
                  </div>
                </div>
              ) : isInstallable ? (
                <div className="p-4 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc] dark:bg-blue-950/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#123b70] dark:text-white">
                      Install PDF Lover to Windows Now
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Creates a native Start Menu icon, Desktop shortcut, and standalone window with offline caching and .PDF file handling.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleInstallDesktopPwa}
                    className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MonitorDown className="w-4 h-4" />
                    Install Desktop App
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <h3 className="font-bold text-slate-900 dark:text-white">
                      {isIOS
                        ? 'Install on iPhone / iPad'
                        : 'Install Directly via Microsoft Edge or Chrome on Windows'}
                    </h3>
                    {isIOS ? (
                      <p className="leading-relaxed">
                        1. Tap the <strong>Share</strong> button in Safari.<br />
                        2. Tap <strong>Add to Home Screen</strong>.
                      </p>
                    ) : (
                      <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                        {isInIframe && (
                          <li>
                            Open the app directly in a top-level Microsoft Edge or Chrome tab:{' '}
                            <code className="font-mono text-[11px] px-1.5 py-0.5 bg-slate-200 dark:bg-slate-800 rounded">
                              {appUrl}
                            </code>
                          </li>
                        )}
                        <li>
                          In <strong>Microsoft Edge</strong>: click <strong>⋯ → Apps → Install PDF Lover</strong> (or click the App Install icon in the address bar).
                        </li>
                        <li>
                          In <strong>Google Chrome</strong>: click <strong>⋮ → Cast, save, and share → Install PDF Lover…</strong>
                        </li>
                        <li>
                          Check <strong>Desktop shortcut</strong> &amp; <strong>Pin to Taskbar</strong> — PDF Lover will install like a native Windows program with offline support.
                        </li>
                      </ol>
                    )}
                    {isInIframe && appUrl && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(appUrl);
                              onNotify?.('Copied app URL — paste into Edge or Chrome to install');
                            } catch {
                              // ignore
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1769bb] dark:text-[#7ca8dc] bg-white dark:bg-slate-900 border border-[#d6e0ec] dark:border-slate-700 rounded-lg cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Copy Standalone App URL
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
