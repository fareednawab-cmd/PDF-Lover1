import React, { useState } from 'react';
import {
  X,
  Heart,
  Share2,
  Copy,
  Check,
  FileText,
  ShieldCheck,
  ScanLine,
  FileSpreadsheet,
  MonitorDown,
} from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
  onOpenWindowsSetup?: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  onNotify,
  onOpenWindowsSetup,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const shareUrl =
    typeof window !== 'undefined' ? window.location.origin : '';
  const shareTitle = 'PDF Lover — All-in-One PDF Workspace';
  const shareText =
    'Edit, redact, scan, digitally sign, and convert PDFs cleanly in PDF Lover. Share with Love.';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify?.('Copied PDF Lover link to clipboard');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify?.('Unable to access clipboard in this browser context');
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopyLink();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#123b70] text-white">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#7ca8dc]" />
            <div>
              <h2 className="text-base font-bold tracking-tight">About PDF Lover</h2>
              <p className="text-[11px] text-[#b8d0ef]">
                All-in-One PDF Reader, Editor & Document Studio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#b8d0ef] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Share with Love Banner */}
          <div className="p-4 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc] dark:bg-blue-950/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-[#1769bb] text-white shrink-0">
                <Heart className="w-5 h-5 fill-current" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#123b70] dark:text-white">
                  Share with Love
                </h3>
                <p className="text-xs text-[#4a5568] dark:text-slate-300 mt-0.5 leading-relaxed">
                  Built to make working with documents effortless. Pass PDF Lover along to teammates, friends, and colleagues.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#123b70] dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#d6e0ec] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                title="Copy app link"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Core Capabilities */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              What&apos;s Included
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                <ShieldCheck className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] mb-1.5" />
                <div className="font-semibold text-slate-900 dark:text-white">Edit & Sign</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Inline text editing, redaction, overlays & ECDSA digital signatures.
                </p>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                <ScanLine className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] mb-1.5" />
                <div className="font-semibold text-slate-900 dark:text-white">Scan & OCR</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Direct scanner/camera capture with searchable OCR text layers.
                </p>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                <FileSpreadsheet className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] mb-1.5" />
                <div className="font-semibold text-slate-900 dark:text-white">Organize & Export</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Drag-and-drop page reordering plus Word, Excel & image export.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>PDF Lover · Built with care</span>
            <div className="flex items-center gap-3">
              {onOpenWindowsSetup && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWindowsSetup();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#1769bb] dark:text-[#7ca8dc] hover:underline cursor-pointer"
                >
                  <MonitorDown className="w-3.5 h-3.5" />
                  Windows Setup (.exe)
                </button>
              )}
              <span className="inline-flex items-center gap-1 font-medium text-[#1769bb] dark:text-[#7ca8dc]">
                <Heart className="w-3 h-3 fill-current" />
                Share with Love
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
