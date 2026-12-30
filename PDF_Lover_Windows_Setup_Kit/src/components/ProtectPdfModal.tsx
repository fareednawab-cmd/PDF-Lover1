import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Download,
  Check,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { DocumentState, PdfProtectionConfig } from '../types/pdf';
import { PdfEngine } from '../lib/pdfEngine';
import { downloadUint8Array } from '../lib/downloadHelper';

interface ProtectPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  docState: DocumentState;
  protection: PdfProtectionConfig;
  onApply: (protection: PdfProtectionConfig) => void;
  onExportProtectedSuccess?: (fileName: string) => void;
}

export const ProtectPdfModal: React.FC<ProtectPdfModalProps> = ({
  isOpen,
  onClose,
  docState,
  protection,
  onApply,
  onExportProtectedSuccess,
}) => {
  const [userPassword, setUserPassword] = useState(protection.userPassword || '');
  const [confirmPassword, setConfirmPassword] = useState(protection.userPassword || '');
  const [ownerPassword, setOwnerPassword] = useState(protection.ownerPassword || '');
  const [showUserPw, setShowUserPw] = useState(false);
  const [showOwnerPw, setShowOwnerPw] = useState(false);

  const [allowPrinting, setAllowPrinting] = useState(protection.allowPrinting);
  const [allowCopying, setAllowCopying] = useState(protection.allowCopying);
  const [allowModifying, setAllowModifying] = useState(protection.allowModifying);
  const [allowAnnotating, setAllowAnnotating] = useState(protection.allowAnnotating);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEncrypting, setIsEncrypting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setUserPassword(protection.userPassword || '');
      setConfirmPassword(protection.userPassword || '');
      setOwnerPassword(protection.ownerPassword || '');
      setAllowPrinting(protection.allowPrinting);
      setAllowCopying(protection.allowCopying);
      setAllowModifying(protection.allowModifying);
      setAllowAnnotating(protection.allowAnnotating);
      setErrorMsg(null);
    }
  }, [isOpen, protection]);

  if (!isOpen) return null;

  const validateAndBuildConfig = (): PdfProtectionConfig | null => {
    if (!userPassword.trim() && !ownerPassword.trim()) {
      setErrorMsg('Enter an Open Password or Owner Permissions Password.');
      return null;
    }
    if (userPassword && userPassword !== confirmPassword) {
      setErrorMsg('Open passwords do not match.');
      return null;
    }
    // PDFDocEncoding check (Latin-1 range 0x00 - 0xFF)
    const allChars = `${userPassword}${ownerPassword}`;
    for (let i = 0; i < allChars.length; i++) {
      if (allChars.charCodeAt(i) > 255) {
        setErrorMsg('Use standard ASCII or Latin characters in PDF passwords.');
        return null;
      }
    }

    setErrorMsg(null);
    return {
      enabled: true,
      userPassword,
      ownerPassword: ownerPassword.trim() || undefined,
      allowPrinting,
      allowCopying,
      allowModifying,
      allowAnnotating,
    };
  };

  const handleApplyOnly = () => {
    const config = validateAndBuildConfig();
    if (!config) return;
    onApply(config);
    onClose();
  };

  const handleEncryptAndDownload = async () => {
    if (!docState.fileBytes) return;
    const config = validateAndBuildConfig();
    if (!config) return;

    try {
      setIsEncrypting(true);
      setErrorMsg(null);

      // Apply config so future exports remember it too
      onApply(config);

      const protectedBytes = await PdfEngine.burnAndSavePdf(
        docState.fileBytes,
        docState.pages,
        docState.annotations,
        docState.watermark,
        docState.pageNumbers,
        config
      );

      const baseName = docState.fileName.replace(/\.pdf$/i, '') || 'document';
      const outName = `${baseName}_protected.pdf`;
      downloadUint8Array(protectedBytes, outName);
      onExportProtectedSuccess?.(outName);
      onClose();
    } catch (err: any) {
      console.error('PDF encryption failed:', err);
      setErrorMsg(err?.message || 'Failed to encrypt PDF. Make sure the source PDF is not already encrypted.');
    } finally {
      setIsEncrypting(false);
    }
  };

  const handleRemoveProtection = () => {
    onApply({
      enabled: false,
      userPassword: '',
      ownerPassword: '',
      allowPrinting: true,
      allowCopying: true,
      allowModifying: true,
      allowAnnotating: true,
    });
    onClose();
  };

  const strengthScore =
    userPassword.length >= 12 && /[^a-zA-Z0-9]/.test(userPassword) && /\d/.test(userPassword)
      ? { label: 'Strong', color: 'text-emerald-600 dark:text-emerald-400' }
      : userPassword.length >= 6
      ? { label: 'Moderate', color: 'text-[#1769bb] dark:text-[#7ca8dc]' }
      : userPassword.length > 0
      ? { label: 'Weak', color: 'text-amber-600 dark:text-amber-400' }
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#eef5fc] dark:bg-[#123b70]/40 text-[#1769bb] dark:text-[#7ca8dc]">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Protect PDF with Password
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Encrypt {docState.fileName} with 128-bit RC4 security before exporting
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto max-h-[75vh]">
          {protection.enabled && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 text-xs">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Encryption is currently active for PDF exports</span>
              </div>
              <button
                type="button"
                onClick={handleRemoveProtection}
                className="flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-semibold shrink-0 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          )}

          {/* Open Password */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Document Open Password
                </label>
                {strengthScore && (
                  <span className={`text-[11px] font-semibold ${strengthScore.color}`}>
                    {strengthScore.label}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showUserPw ? 'text' : 'password'}
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="Required to open the PDF file..."
                  className="w-full pl-3 pr-9 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                />
                <button
                  type="button"
                  onClick={() => setShowUserPw((s) => !s)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showUserPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Confirm Open Password
              </label>
              <input
                type={showUserPw ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter open password..."
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Owner / Permissions Password <span className="text-slate-400">(optional)</span>
              </label>
              <div className="relative">
                <input
                  type={showOwnerPw ? 'text' : 'password'}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Separate password to unlock restrictions..."
                  className="w-full pl-3 pr-9 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                />
                <button
                  type="button"
                  onClick={() => setShowOwnerPw((s) => !s)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Toggle owner password visibility"
                >
                  {showOwnerPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Permissions */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
              Document Permissions
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPrinting}
                  onChange={(e) => setAllowPrinting(e.target.checked)}
                  className="w-4 h-4 rounded text-[#1769bb] focus:ring-[#1769bb]"
                />
                <span className="text-slate-700 dark:text-slate-300">Allow Printing</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowCopying}
                  onChange={(e) => setAllowCopying(e.target.checked)}
                  className="w-4 h-4 rounded text-[#1769bb] focus:ring-[#1769bb]"
                />
                <span className="text-slate-700 dark:text-slate-300">Allow Copying Text</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowModifying}
                  onChange={(e) => setAllowModifying(e.target.checked)}
                  className="w-4 h-4 rounded text-[#1769bb] focus:ring-[#1769bb]"
                />
                <span className="text-slate-700 dark:text-slate-300">Allow Modifying Pages</span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowAnnotating}
                  onChange={(e) => setAllowAnnotating(e.target.checked)}
                  className="w-4 h-4 rounded text-[#1769bb] focus:ring-[#1769bb]"
                />
                <span className="text-slate-700 dark:text-slate-300">Allow Annotations</span>
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleApplyOnly}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#123b70] dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#d6e0ec] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Apply for Export
            </button>
            <button
              type="button"
              disabled={isEncrypting || !docState.fileBytes}
              onClick={() => void handleEncryptAndDownload()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] disabled:opacity-50 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isEncrypting ? 'Encrypting...' : 'Encrypt & Download'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
