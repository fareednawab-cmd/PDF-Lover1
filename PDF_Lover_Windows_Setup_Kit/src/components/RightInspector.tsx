import React, { useRef } from 'react';
import {
  Trash2,
  Copy,
  Save,
  FileText,
  FileSpreadsheet,
  Droplets,
  FilePlus,
  Sparkles,
  X,
  ScanText,
  Loader2,
  Lock,
  EyeOff,
  FileSignature,
  Layers,
  ShieldCheck,
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  Clock,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';
import {
  Annotation,
  ToolMode,
  TextAnnotation,
  ShapeAnnotation,
  WhiteoutAnnotation,
  RedactionAnnotation,
  HighlightAnnotation,
  OverlayAnnotation,
  DigitalSignatureAnnotation,
  ReviewStatus,
} from '../types/pdf';
import { verifyDigitalSignature, formatFingerprintShort } from '../lib/digitalSignature';
import { REVIEW_DECISION_META } from './ReviewModal';

interface RightInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  toolMode: ToolMode;
  selectedAnnotation: Annotation | null;
  onUpdateAnnotation: (ann: Annotation) => void;
  onDeleteAnnotation: (id: string) => void;
  onDuplicateAnnotation: (ann: Annotation) => void;
  // Tool defaults
  textColor: string;
  setTextColor: (c: string) => void;
  fontSize: number;
  setFontSize: (s: number) => void;
  fontFamily: 'Helvetica' | 'Times' | 'Courier';
  setFontFamily: (f: 'Helvetica' | 'Times' | 'Courier') => void;
  isBold: boolean;
  setIsBold: (b: boolean) => void;
  isItalic: boolean;
  setIsItalic: (i: boolean) => void;
  strokeWidth: number;
  setStrokeWidth: (w: number) => void;
  whiteoutColor: string;
  setWhiteoutColor: (c: string) => void;
  // Document Actions
  activePage: number;
  numPages: number;
  annotationsCount: number;
  onQuickSavePdf: () => void;
  isSavingPdf: boolean;
  onOpenExport: () => void;
  onOpenWatermarkModal: () => void;
  onMergePdfFile: (file: File) => void;
  onOpenAi: () => void;
  onRunOcrPage?: () => void;
  isOcrRunning?: boolean;
  onOpenProtectModal?: () => void;
  isProtected?: boolean;
  redactionsCount?: number;
  onOpenSignatureModal?: () => void;
  onOpenDigitalSignatureModal?: () => void;
  onOpenScanModal?: () => void;
  onOpenOverlayModal?: () => void;
  digitalSignaturesCount?: number;
  reviewStatus?: ReviewStatus;
  reviewCount?: number;
  onOpenReviewModal?: (decision?: 'approved' | 'in-review' | 'changes-requested' | 'rejected') => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  isOpen,
  onClose,
  toolMode,
  selectedAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDuplicateAnnotation,
  textColor,
  setTextColor,
  fontSize,
  setFontSize,
  fontFamily,
  setFontFamily,
  isBold,
  setIsBold,
  isItalic,
  setIsItalic,
  strokeWidth,
  setStrokeWidth,
  whiteoutColor,
  setWhiteoutColor,
  activePage,
  numPages,
  annotationsCount,
  onQuickSavePdf,
  isSavingPdf,
  onOpenExport,
  onOpenWatermarkModal,
  onMergePdfFile,
  onOpenAi,
  onRunOcrPage,
  isOcrRunning = false,
  onOpenProtectModal,
  isProtected = false,
  redactionsCount = 0,
  onOpenSignatureModal,
  onOpenDigitalSignatureModal,
  onOpenScanModal,
  onOpenOverlayModal,
  digitalSignaturesCount = 0,
  reviewStatus = 'pending',
  reviewCount = 0,
  onOpenReviewModal,
}) => {
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const [dsigVerifyStatus, setDsigVerifyStatus] = React.useState<
    Record<string, { valid: boolean; checkedAt: string }>
  >({});

  if (!isOpen) return null;

  const selectedTextAnn =
    selectedAnnotation?.type === 'text' ? (selectedAnnotation as TextAnnotation) : null;
  const selectedShapeAnn =
    selectedAnnotation?.type === 'shape' ? (selectedAnnotation as ShapeAnnotation) : null;
  const selectedWhiteoutAnn =
    selectedAnnotation?.type === 'whiteout' ? (selectedAnnotation as WhiteoutAnnotation) : null;
  const selectedRedactionAnn =
    selectedAnnotation?.type === 'redact' ? (selectedAnnotation as RedactionAnnotation) : null;
  const selectedHighlightAnn =
    selectedAnnotation?.type === 'highlight' ? (selectedAnnotation as HighlightAnnotation) : null;
  const selectedOverlayAnn =
    selectedAnnotation?.type === 'overlay' ? (selectedAnnotation as OverlayAnnotation) : null;
  const selectedDigitalSigAnn =
    selectedAnnotation?.type === 'digitalSignature'
      ? (selectedAnnotation as DigitalSignatureAnnotation)
      : null;

  const handleMergeFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onMergePdfFile(file);
    e.target.value = '';
  };

  const swatches = [
    '#0f172a',
    '#dc2626',
    '#2563eb',
    '#16a34a',
    '#d97706',
    '#facc15',
    '#7c3aed',
  ];

  return (
    <aside className="w-[272px] bg-white dark:bg-[#141519] border-l border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0 z-20 h-full overflow-y-auto select-none">
      {/* Inspector Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {selectedAnnotation ? `${selectedAnnotation.type.charAt(0).toUpperCase() + selectedAnnotation.type.slice(1)} Properties` : 'Studio Inspector'}
        </span>
        <button
          onClick={onClose}
          className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded"
          title="Close Inspector"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Section 1: Contextual Tool or Selected Element Controls */}
      <div className="p-4 space-y-4 border-b border-zinc-200 dark:border-zinc-800">
        {!selectedAnnotation && (
          <div className="space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">Active Tool</span>
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 capitalize">
              {toolMode === 'editText'
                ? 'Edit Existing PDF Text'
                : toolMode === 'whiteout'
                ? 'Whiteout Cover'
                : toolMode === 'redact'
                ? 'Permanent Redaction'
                : toolMode === 'hand'
                ? 'Hand Pan Tool'
                : `${toolMode} Tool`}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed pt-0.5">
              {toolMode === 'editText'
                ? 'Click any highlighted text line on the page to edit PDF content directly in place.'
                : toolMode === 'select'
                ? 'Click any edit to move, drag corners to resize, or double-click text to edit.'
                : toolMode === 'text'
                ? 'Click anywhere on the page to insert a formatted text box.'
                : toolMode === 'whiteout'
                ? 'Drag across any area to cover with whiteout or dark mask.'
                : toolMode === 'redact'
                ? 'Click highlighted text lines or drag over areas to mark them for permanent censorship on PDF export.'
                : toolMode === 'note'
                ? 'Click anywhere on the page to drop a comment pin.'
                : 'Drag directly on the page canvas to apply this tool.'}
            </p>
          </div>
        )}

        {/* Text Formatting Controls */}
        {(selectedTextAnn || (!selectedAnnotation && toolMode === 'text')) && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Font Family
              </label>
              <select
                value={selectedTextAnn ? selectedTextAnn.fontFamily : fontFamily}
                onChange={(e) => {
                  const val = e.target.value as 'Helvetica' | 'Times' | 'Courier';
                  if (selectedTextAnn) {
                    onUpdateAnnotation({ ...selectedTextAnn, fontFamily: val });
                  } else {
                    setFontFamily(val);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-zinc-200 dark:border-zinc-700 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none"
              >
                <option value="Helvetica">Helvetica (Sans-Serif)</option>
                <option value="Times">Times Roman (Serif)</option>
                <option value="Courier">Courier (Monospace)</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Size
                </label>
                <select
                  value={selectedTextAnn ? Math.round(selectedTextAnn.fontSize) : fontSize}
                  onChange={(e) => {
                    const sz = Number(e.target.value);
                    if (selectedTextAnn) {
                      onUpdateAnnotation({ ...selectedTextAnn, fontSize: sz });
                    } else {
                      setFontSize(sz);
                    }
                  }}
                  className="w-full px-2 py-1.5 text-xs border border-zinc-200 dark:border-zinc-700 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none font-mono"
                >
                  {[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}pt
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Bold
                </label>
                <button
                  onClick={() => {
                    if (selectedTextAnn) {
                      onUpdateAnnotation({ ...selectedTextAnn, bold: !selectedTextAnn.bold });
                    } else {
                      setIsBold(!isBold);
                    }
                  }}
                  className={`w-full py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                    (selectedTextAnn ? selectedTextAnn.bold : isBold)
                      ? 'bg-zinc-900 dark:bg-[#1769bb] text-white border-transparent'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  B
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Italic
                </label>
                <button
                  onClick={() => {
                    if (selectedTextAnn) {
                      onUpdateAnnotation({ ...selectedTextAnn, italic: !selectedTextAnn.italic });
                    } else {
                      setIsItalic(!isItalic);
                    }
                  }}
                  className={`w-full py-1.5 text-xs italic font-serif rounded-lg border transition-colors ${
                    (selectedTextAnn ? selectedTextAnn.italic : isItalic)
                      ? 'bg-zinc-900 dark:bg-[#1769bb] text-white border-transparent'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  I
                </button>
              </div>
            </div>

            {selectedTextAnn && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-zinc-600 dark:text-zinc-400">Opaque White Fill</span>
                <button
                  onClick={() => {
                    const hasWhiteBg = selectedTextAnn.backgroundColor === '#ffffff';
                    onUpdateAnnotation({
                      ...selectedTextAnn,
                      backgroundColor: hasWhiteBg ? 'transparent' : '#ffffff',
                    });
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                    selectedTextAnn.backgroundColor === '#ffffff'
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {selectedTextAnn.backgroundColor === '#ffffff' ? 'On' : 'Off'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Permanent Redaction Info */}
        {(selectedRedactionAnn || (!selectedAnnotation && toolMode === 'redact')) && (
          <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/25 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedRedactionAnn
                  ? 'Marked for Permanent Redaction'
                  : `${redactionsCount} Pending Redaction${redactionsCount === 1 ? '' : 's'}`}
              </span>
            </div>
            <p className="text-[11px] text-red-700/80 dark:text-red-300/80 leading-relaxed">
              {selectedRedactionAnn?.label
                ? `Target: "${selectedRedactionAnn.label}" — `
                : ''}
              Exported PDFs strip underlying text and pixels inside redaction boxes so censored content cannot be copied or searched.
            </p>
          </div>
        )}

        {/* Selected PDF Overlay Properties */}
        {selectedOverlayAnn && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-lg border border-[#d6e0ec] dark:border-blue-900/50 bg-[#eef5fc]/70 dark:bg-blue-950/25 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#123b70] dark:text-blue-200">
                <Layers className="w-3.5 h-3.5 text-[#1769bb] shrink-0" />
                <span className="truncate">{selectedOverlayAnn.sourceFileName}</span>
              </div>
              <p className="text-[11px] text-[#24364d] dark:text-slate-300">
                Overlay Page {selectedOverlayAnn.sourcePageNumber} of {selectedOverlayAnn.sourcePageCount} · Embedded as vector PDF on export
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 mb-1">
                <span>Overlay Opacity</span>
                <span className="font-mono tabular-nums">
                  {Math.round((selectedOverlayAnn.opacity ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={selectedOverlayAnn.opacity ?? 1}
                onChange={(e) =>
                  onUpdateAnnotation({
                    ...selectedOverlayAnn,
                    opacity: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1769bb]"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onUpdateAnnotation({
                  ...selectedOverlayAnn,
                  x: 0,
                  y: 0,
                  width: 100,
                  height: 100,
                })
              }
              className="w-full py-1.5 px-2.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Fit Full Page (Letterhead)
            </button>
          </div>
        )}

        {/* Selected Digital Signature Properties & Cryptographic Verification */}
        {selectedDigitalSigAnn && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-lg border border-[#d6e0ec] dark:border-blue-900/50 bg-[#eef5fc]/70 dark:bg-blue-950/25 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#123b70] dark:text-blue-200">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1769bb] shrink-0" />
                <span className="truncate">{selectedDigitalSigAnn.signerName}</span>
              </div>
              <p className="text-[11px] text-[#24364d] dark:text-slate-300">
                Reason: {selectedDigitalSigAnn.reason}
              </p>
              <p className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                Cert: {formatFingerprintShort(selectedDigitalSigAnn.certificateFingerprint)}
              </p>
              <p className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                Signed: {selectedDigitalSigAnn.signedAt.replace('T', ' ').slice(0, 19)} UTC
              </p>
            </div>

            <button
              type="button"
              onClick={async () => {
                const res = await verifyDigitalSignature({
                  id: selectedDigitalSigAnn.id,
                  signerName: selectedDigitalSigAnn.signerName,
                  signerEmail: selectedDigitalSigAnn.signerEmail,
                  organization: selectedDigitalSigAnn.organization,
                  reason: selectedDigitalSigAnn.reason,
                  location: selectedDigitalSigAnn.location,
                  signedAt: selectedDigitalSigAnn.signedAt,
                  algorithm: selectedDigitalSigAnn.algorithm,
                  certificateFingerprint: selectedDigitalSigAnn.certificateFingerprint,
                  documentHash: selectedDigitalSigAnn.documentHash,
                  signatureValue: selectedDigitalSigAnn.signatureValue,
                  publicKeyJwk: selectedDigitalSigAnn.publicKeyJwk,
                });
                setDsigVerifyStatus((prev) => ({
                  ...prev,
                  [selectedDigitalSigAnn.id]: {
                    valid: res.signatureValid && res.fingerprintMatches,
                    checkedAt: new Date().toLocaleTimeString(),
                  },
                }));
              }}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-semibold rounded-lg border border-[#d6e0ec] dark:border-blue-800 bg-white dark:bg-zinc-900 text-[#1769bb] dark:text-[#7ca8dc] hover:bg-[#eef5fc] dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Verify Cryptographic Signature
            </button>

            {dsigVerifyStatus[selectedDigitalSigAnn.id] && (
              <div
                className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                  dsigVerifyStatus[selectedDigitalSigAnn.id].valid
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                }`}
              >
                {dsigVerifyStatus[selectedDigitalSigAnn.id].valid ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>ECDSA P-256 signature valid</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Signature verification failed</span>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* Whiteout vs Black Redact */}
        {(selectedWhiteoutAnn || (!selectedAnnotation && toolMode === 'whiteout')) && (
          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-zinc-500">
              Mask Appearance
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  if (selectedWhiteoutAnn) {
                    onUpdateAnnotation({ ...selectedWhiteoutAnn, color: '#ffffff' });
                  } else {
                    setWhiteoutColor('#ffffff');
                  }
                }}
                className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                  (selectedWhiteoutAnn ? selectedWhiteoutAnn.color : whiteoutColor) === '#ffffff'
                    ? 'bg-zinc-900 dark:bg-[#1769bb] text-white border-transparent'
                    : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                }`}
              >
                Whiteout
              </button>
              <button
                onClick={() => {
                  if (selectedWhiteoutAnn) {
                    onUpdateAnnotation({ ...selectedWhiteoutAnn, color: '#0f172a' });
                  } else {
                    setWhiteoutColor('#0f172a');
                  }
                }}
                className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                  (selectedWhiteoutAnn ? selectedWhiteoutAnn.color : whiteoutColor) === '#0f172a'
                    ? 'bg-zinc-900 dark:bg-[#1769bb] text-white border-transparent'
                    : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                }`}
              >
                Black Redact
              </button>
            </div>
          </div>
        )}

        {/* Color Swatches */}
        {(selectedTextAnn ||
          selectedShapeAnn ||
          selectedHighlightAnn ||
          (!selectedAnnotation && ['text', 'draw', 'shape', 'highlight'].includes(toolMode))) && (
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">
              Ink / Marker Color
            </label>
            <div className="flex items-center gap-2">
              {swatches.map((c) => {
                const activeColor = selectedTextAnn
                  ? selectedTextAnn.color
                  : selectedShapeAnn
                  ? selectedShapeAnn.strokeColor
                  : selectedHighlightAnn
                  ? selectedHighlightAnn.color
                  : textColor;
                return (
                  <button
                    key={c}
                    onClick={() => {
                      if (selectedTextAnn) {
                        onUpdateAnnotation({ ...selectedTextAnn, color: c });
                      } else if (selectedShapeAnn) {
                        onUpdateAnnotation({ ...selectedShapeAnn, strokeColor: c });
                      } else if (selectedHighlightAnn) {
                        onUpdateAnnotation({ ...selectedHighlightAnn, color: c });
                      } else {
                        setTextColor(c);
                      }
                    }}
                    className={`w-6 h-6 rounded-full border transition-transform ${
                      activeColor === c
                        ? 'ring-2 ring-[#1769bb] ring-offset-2 dark:ring-offset-[#141519] scale-110'
                        : 'border-zinc-300 dark:border-zinc-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Stroke Width */}
        {(selectedShapeAnn || (!selectedAnnotation && (toolMode === 'draw' || toolMode === 'shape'))) && (
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1.5">
              Stroke Width
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 4, 6].map((w) => {
                const activeW = selectedShapeAnn ? selectedShapeAnn.strokeWidth : strokeWidth;
                return (
                  <button
                    key={w}
                    onClick={() => {
                      if (selectedShapeAnn) {
                        onUpdateAnnotation({ ...selectedShapeAnn, strokeWidth: w });
                      } else {
                        setStrokeWidth(w);
                      }
                    }}
                    className={`py-1 text-xs rounded-lg border font-mono transition-colors ${
                      activeW === w
                        ? 'bg-zinc-900 dark:bg-[#1769bb] text-white border-transparent'
                        : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {w}px
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected Element Position & Actions */}
        {selectedAnnotation && (
          <div className="pt-2 space-y-3 border-t border-zinc-100 dark:border-zinc-800/80">
            {'x' in selectedAnnotation && (
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums text-zinc-500">
                <div>X: {Math.round(selectedAnnotation.x)}%</div>
                <div>Y: {Math.round(selectedAnnotation.y)}%</div>
                <div>W: {Math.round(selectedAnnotation.width)}%</div>
                <div>H: {Math.round(selectedAnnotation.height)}%</div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onDuplicateAnnotation(selectedAnnotation)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
              <button
                onClick={() => onDeleteAnnotation(selectedAnnotation.id)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Document Workflows & Conversions */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">Document Actions</span>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            P{activePage}/{numPages} · {annotationsCount} edits
          </span>
        </div>

        <div className="space-y-1.5">
          <button
            onClick={onQuickSavePdf}
            disabled={isSavingPdf}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg transition-colors disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <Save className="w-3.5 h-3.5" />
              {isSavingPdf ? 'Saving PDF...' : 'Save Edited PDF'}
            </span>
            <span className="text-[10px] opacity-80 font-mono">.pdf</span>
          </button>

          <button
            onClick={onOpenExport}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg transition-colors"
          >
            <span className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              Convert to Word
            </span>
            <span className="text-[10px] text-zinc-400 font-mono">.docx</span>
          </button>

          <button
            onClick={onOpenExport}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg transition-colors"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export to Excel
            </span>
            <span className="text-[10px] text-zinc-400 font-mono">.xlsx</span>
          </button>
        </div>

        {/* Review & Approval Quick Controls */}
        {onOpenReviewModal && (
          <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <ClipboardCheck className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
                Review Status
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${REVIEW_DECISION_META[reviewStatus].badgeBg} ${REVIEW_DECISION_META[reviewStatus].badgeText}`}
              >
                {REVIEW_DECISION_META[reviewStatus].label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenReviewModal('approved')}
                className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => onOpenReviewModal('in-review')}
                className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-lg border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc] dark:bg-blue-950/30 text-[#1769bb] dark:text-[#7ca8dc] hover:bg-[#dcebfb] dark:hover:bg-blue-900/40 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                Review
              </button>
              <button
                type="button"
                onClick={() => onOpenReviewModal('rejected')}
                className="flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenReviewModal('changes-requested')}
              className="w-full text-center text-[11px] font-medium text-zinc-500 hover:text-[#1769bb] dark:hover:text-[#7ca8dc] transition-colors cursor-pointer"
            >
              {reviewCount > 0
                ? `View Audit Trail (${reviewCount} decision${reviewCount > 1 ? 's' : ''}) or Request Changes`
                : 'Request Changes or Add Review Notes'}
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
          <button
            onClick={onOpenWatermarkModal}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left"
          >
            <Droplets className="w-3.5 h-3.5 text-sky-600" />
            Watermark & Page Numbers
          </button>

          <button
            onClick={() => mergeInputRef.current?.click()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left"
          >
            <FilePlus className="w-3.5 h-3.5 text-indigo-600" />
            Merge Another PDF
          </button>
          <input
            ref={mergeInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleMergeFile}
            className="hidden"
          />

          <button
            onClick={onOpenAi}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
            Ask AI & Summarize
          </button>

          {onOpenSignatureModal && (
            <button
              onClick={onOpenSignatureModal}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left cursor-pointer"
            >
              <FileSignature className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
              Add Signature (Draw / Type)
            </button>
          )}

          {onOpenDigitalSignatureModal && (
            <button
              onClick={onOpenDigitalSignatureModal}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
                Digital Signature (Cert)
              </span>
              {digitalSignaturesCount > 0 && (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {digitalSignaturesCount} signed
                </span>
              )}
            </button>
          )}

          {onOpenScanModal && (
            <button
              onClick={onOpenScanModal}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
              Scan from Scanner
            </button>
          )}

          {onOpenOverlayModal && (
            <button
              onClick={onOpenOverlayModal}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
              Overlay Secondary PDF
            </button>
          )}

          {onOpenProtectModal && (
            <button
              onClick={onOpenProtectModal}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-left"
            >
              <span className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
                Protect PDF (Password)
              </span>
              {isProtected && (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Locked
                </span>
              )}
            </button>
          )}

          {onRunOcrPage && (
            <button
              onClick={onRunOcrPage}
              disabled={isOcrRunning}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60 rounded-lg transition-colors text-left"
            >
              {isOcrRunning ? (
                <Loader2 className="w-3.5 h-3.5 text-[#1769bb] animate-spin" />
              ) : (
                <ScanText className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
              )}
              {isOcrRunning ? `Scanning Page ${activePage}...` : `OCR Page ${activePage} (Scanned PDF)`}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
