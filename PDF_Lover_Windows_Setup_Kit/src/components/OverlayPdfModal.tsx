import React, { useState, useEffect } from 'react';
import { X, Layers, Upload, FileText, Loader2, Check } from 'lucide-react';
import { PdfEngine } from '../lib/pdfEngine';

export interface OverlayPlacementPayload {
  pdfBytes: Uint8Array;
  sourceFileName: string;
  sourcePageNumber: number;
  sourcePageCount: number;
  previewDataUrl: string;
  opacity: number;
  placementMode: 'full-page' | 'signature-box';
  targetPages: number[];
  aspectRatio: number;
}

interface OverlayPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  activePage: number;
  numPages: number;
  onPlaceOverlay: (payload: OverlayPlacementPayload) => void;
}

function parsePageRangeInput(raw: string, maxPage: number): number[] {
  const result = new Set<number>();
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = Number(startStr);
      const end = Number(endStr);
      if (Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start) {
        for (let p = start; p <= Math.min(maxPage, end); p++) {
          result.add(p);
        }
      }
    } else {
      const p = Number(part);
      if (Number.isInteger(p) && p >= 1 && p <= maxPage) {
        result.add(p);
      }
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

export const OverlayPdfModal: React.FC<OverlayPdfModalProps> = ({
  isOpen,
  onClose,
  activePage,
  numPages,
  onPlaceOverlay,
}) => {
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [sourceFileName, setSourceFileName] = useState('');
  const [sourcePageNumber, setSourcePageNumber] = useState(1);
  const [sourcePageCount, setSourcePageCount] = useState(1);
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [aspectRatio, setAspectRatio] = useState(612 / 792);
  const [opacity, setOpacity] = useState(1);
  const [placementMode, setPlacementMode] = useState<'full-page' | 'signature-box'>('signature-box');
  const [targetScope, setTargetScope] = useState<'current' | 'all' | 'custom'>('current');
  const [customRange, setCustomRange] = useState(`${activePage}`);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setCustomRange(`${activePage}`);
    }
  }, [isOpen, activePage]);

  if (!isOpen) return null;

  const loadPreviewForPage = async (bytes: Uint8Array, pageNum: number) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const rendered = await PdfEngine.renderOverlayPreview(bytes, pageNum, 1.5);
      setPreviewDataUrl(rendered.previewDataUrl);
      setSourcePageCount(rendered.pageCount);
      setSourcePageNumber(Math.min(pageNum, rendered.pageCount));
      setAspectRatio(rendered.height > 0 ? rendered.width / rendered.height : 612 / 792);
    } catch (err: any) {
      console.error('Overlay preview failed:', err);
      setErrorMsg('Could not read the selected PDF file. Please select a valid PDF.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a valid .pdf file.');
      return;
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    setPdfBytes(bytes);
    setSourceFileName(file.name);
    setSourcePageNumber(1);
    await loadPreviewForPage(bytes, 1);
  };

  const handleSourcePageChange = async (nextPage: number) => {
    if (!pdfBytes) return;
    const clamped = Math.max(1, Math.min(sourcePageCount, nextPage));
    setSourcePageNumber(clamped);
    await loadPreviewForPage(pdfBytes, clamped);
  };

  const handleApply = () => {
    if (!pdfBytes || !previewDataUrl) {
      setErrorMsg('Please select a secondary PDF file first.');
      return;
    }

    let targetPages: number[] = [];
    if (targetScope === 'current') {
      targetPages = [activePage];
    } else if (targetScope === 'all') {
      targetPages = Array.from({ length: numPages }, (_, i) => i + 1);
    } else {
      targetPages = parsePageRangeInput(customRange, numPages);
      if (targetPages.length === 0) {
        setErrorMsg(`Enter valid page numbers between 1 and ${numPages} (e.g. 1, 3-5).`);
        return;
      }
    }

    onPlaceOverlay({
      pdfBytes,
      sourceFileName,
      sourcePageNumber,
      sourcePageCount,
      previewDataUrl,
      opacity,
      placementMode,
      targetPages,
      aspectRatio,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1769bb]" />
              Overlay Secondary PDF
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Place a vector PDF letterhead, watermark stamp, or signature file onto selected pages
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* File Picker */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              1. Secondary PDF File
            </label>
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border-2 border-dashed border-[#7ca8dc] dark:border-blue-800/70 bg-[#f4f7fb] dark:bg-slate-950/60 hover:border-[#1769bb] transition-colors cursor-pointer">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#e8f1fb] dark:bg-blue-950/60 text-[#1769bb] dark:text-blue-400 flex items-center justify-center shrink-0">
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : sourceFileName ? (
                    <FileText className="w-4 h-4" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {sourceFileName || 'Choose a PDF file (letterhead, signature, form)'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {pdfBytes
                      ? `${sourcePageCount} page${sourcePageCount > 1 ? 's' : ''} · Vector PDF preserved on export`
                      : 'Click to browse .pdf'}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 text-xs font-semibold bg-[#1769bb] text-white rounded-md shrink-0">
                {pdfBytes ? 'Change PDF' : 'Select PDF'}
              </span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {/* Preview & Source Page */}
          {previewDataUrl && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%),linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%)] dark:bg-[linear-gradient(45deg,#1e293b_25%,transparent_25%,transparent_75%,#1e293b_75%),linear-gradient(45deg,#1e293b_25%,transparent_25%,transparent_75%,#1e293b_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px] flex items-center justify-center h-44 overflow-hidden">
                <img
                  src={previewDataUrl}
                  alt="Overlay PDF preview"
                  className="max-h-full max-w-full object-contain shadow-xs"
                  style={{ opacity }}
                />
              </div>

              <div className="space-y-3">
                {sourcePageCount > 1 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Overlay Source Page (1–{sourcePageCount})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={sourcePageCount}
                      value={sourcePageNumber}
                      onChange={(e) => void handleSourcePageChange(Number(e.target.value) || 1)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Placement Size
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPlacementMode('signature-box')}
                      className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        placementMode === 'signature-box'
                          ? 'bg-[#1769bb] text-white border-transparent'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Movable Box
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlacementMode('full-page')}
                      className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        placementMode === 'full-page'
                          ? 'bg-[#1769bb] text-white border-transparent'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Full Letterhead
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                    <span>Overlay Opacity</span>
                    <span className="font-mono tabular-nums">{Math.round(opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={opacity}
                    onChange={(e) => setOpacity(Number(e.target.value))}
                    className="w-full accent-[#1769bb]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Target Pages */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              2. Apply to Document Pages
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'current', label: `Page ${activePage} Only` },
                { id: 'all', label: `All Pages (1–${numPages})` },
                { id: 'custom', label: 'Specific Pages' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetScope(opt.id as any)}
                  className={`py-2 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    targetScope === opt.id
                      ? 'bg-[#eef5fc] dark:bg-blue-950/50 text-[#1769bb] dark:text-[#7ca8dc] border-[#1769bb]'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {targetScope === 'custom' && (
              <div className="mt-2.5">
                <input
                  type="text"
                  value={customRange}
                  onChange={(e) => setCustomRange(e.target.value)}
                  placeholder="e.g. 1, 3-5"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Enter comma-separated page numbers or ranges (1–{numPages}).
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!pdfBytes || isLoading}
            onClick={handleApply}
            className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Place PDF Overlay
          </button>
        </div>
      </div>
    </div>
  );
};
