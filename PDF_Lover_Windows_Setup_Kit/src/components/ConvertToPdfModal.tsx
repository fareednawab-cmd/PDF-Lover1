import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  FileUp,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image as ImageIcon,
  FileCode2,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import {
  ConversionSourceCategory,
  ConvertedPdfResult,
  ToPdfConverter,
} from '../lib/converters/toPdfConverter';
import { downloadUint8Array } from '../lib/downloadHelper';

interface ConvertToPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: ConversionSourceCategory;
  onOpenPdfInEditor: (bytes: Uint8Array, fileName: string) => Promise<void>;
}

const CATEGORY_TABS: Array<{
  id: ConversionSourceCategory;
  label: string;
  accept: string;
  multiple: boolean;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'auto',
    label: 'All Formats',
    accept:
      '.docx,.doc,.rtf,.xlsx,.xls,.csv,.tsv,.ods,.pptx,.ppt,.jpg,.jpeg,.png,.webp,.gif,.bmp,.svg,.html,.htm,.md,.txt,.json,.xml,.log',
    multiple: true,
    hint: 'Word, PowerPoint, Excel, CSV, JPG/PNG/WebP, HTML, Markdown, TXT, JSON',
    icon: Sparkles,
  },
  {
    id: 'word',
    label: 'Word → PDF',
    accept: '.docx,.doc,.rtf',
    multiple: false,
    hint: 'Microsoft Word (.docx, .doc) and Rich Text (.rtf)',
    icon: FileText,
  },
  {
    id: 'ppt',
    label: 'PPT → PDF',
    accept: '.pptx,.ppt',
    multiple: false,
    hint: 'PowerPoint Presentations (.pptx, .ppt)',
    icon: Presentation,
  },
  {
    id: 'excel',
    label: 'Excel → PDF',
    accept: '.xlsx,.xls,.csv,.tsv,.ods',
    multiple: false,
    hint: 'Excel Workbooks (.xlsx, .xls), CSV & ODS spreadsheets',
    icon: FileSpreadsheet,
  },
  {
    id: 'image',
    label: 'Images → PDF',
    accept: '.jpg,.jpeg,.png,.webp,.gif,.bmp,.svg,image/*',
    multiple: true,
    hint: 'JPG, PNG, WEBP, GIF, BMP, SVG — select multiple to combine into one PDF',
    icon: ImageIcon,
  },
  {
    id: 'web',
    label: 'HTML / MD / Text → PDF',
    accept: '.html,.htm,.md,.markdown,.txt,.json,.xml,.log',
    multiple: false,
    hint: 'Webpages (.html), Markdown (.md), Plain Text (.txt), JSON & XML',
    icon: FileCode2,
  },
];

export const ConvertToPdfModal: React.FC<ConvertToPdfModalProps> = ({
  isOpen,
  onClose,
  initialCategory = 'auto',
  onOpenPdfInEditor,
}) => {
  const [category, setCategory] = useState<ConversionSourceCategory>(initialCategory);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [pageSize, setPageSize] = useState<'letter' | 'a4' | 'fit'>('letter');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginMode, setMarginMode] = useState<'none' | 'small' | 'normal'>('normal');
  const [includeGridlines, setIncludeGridlines] = useState(true);
  const [isConverting, setIsConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConvertedPdfResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory(initialCategory);
      setError(null);
      setResult(null);
      setFiles([]);
      setPageSize(initialCategory === 'image' ? 'fit' : 'letter');
      setOrientation('auto');
      setMarginMode(initialCategory === 'image' ? 'small' : 'normal');
    }
  }, [isOpen, initialCategory]);

  if (!isOpen) return null;

  const activeTabMeta =
    CATEGORY_TABS.find((t) => t.id === category) || CATEGORY_TABS[0];

  const handleFilesSelected = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const list = Array.from(incoming);
    setError(null);
    setResult(null);

    const allImages = list.every(
      (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(f.name)
    );

    if (category === 'image' || allImages) {
      setFiles((prev) => [...prev, ...list]);
    } else {
      setFiles([list[0]]);
    }
  };

  const handleMoveFile = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= files.length) return;
    const copy = [...files];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setFiles(copy);
    setResult(null);
  };

  const handleRemoveFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setResult(null);
  };

  const handleConvert = async (): Promise<ConvertedPdfResult | null> => {
    if (files.length === 0) {
      setError('Please select at least one file to convert.');
      return null;
    }

    try {
      setIsConverting(true);
      setError(null);
      const converted = await ToPdfConverter.convertFilesToPdf(files, {
        pageSize,
        orientation,
        marginMode,
        includeGridlines,
      });
      setResult(converted);
      return converted;
    } catch (err: any) {
      console.error('Convert to PDF failed:', err);
      setError(err?.message || 'Unable to convert this file to PDF.');
      return null;
    } finally {
      setIsConverting(false);
    }
  };

  const handleDownloadResult = async () => {
    const res = result || (await handleConvert());
    if (!res) return;
    downloadUint8Array(res.pdfBytes, res.outputFileName);
  };

  const handleOpenInEditor = async () => {
    const res = result || (await handleConvert());
    if (!res) return;
    await onOpenPdfInEditor(res.pdfBytes, res.outputFileName);
    onClose();
  };

  const showExcelOptions =
    category === 'excel' ||
    files.some((f) => /\.(xlsx|xls|csv|tsv|ods)$/i.test(f.name));
  const showImageFitOption =
    category === 'image' ||
    files.every(
      (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(f.name)
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#123b70] text-white">
          <div className="flex items-center gap-2.5">
            <FileUp className="w-5 h-5 text-[#7ca8dc]" />
            <div>
              <h2 className="text-base font-bold tracking-tight">Convert Files to PDF</h2>
              <p className="text-[11px] text-[#b8d0ef]">
                Word, PowerPoint, Excel, Images, HTML, Markdown & Text → Vector PDF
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

        {/* Format Category Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 overflow-x-auto">
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setCategory(tab.id);
                  setFiles([]);
                  setResult(null);
                  setError(null);
                  setPageSize(tab.id === 'image' ? 'fit' : 'letter');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#1769bb] text-[#1769bb] dark:text-[#7ca8dc] bg-white dark:bg-slate-900 rounded-t-lg'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 hover:border-[#1769bb]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={activeTabMeta.accept}
              multiple={activeTabMeta.multiple}
              hidden
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <FileUp className="w-8 h-8 mx-auto text-[#1769bb] dark:text-[#7ca8dc] mb-2" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Drop {activeTabMeta.label.replace(' → PDF', '')} file{activeTabMeta.multiple ? '(s)' : ''} here or click to browse
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {activeTabMeta.hint}
            </p>
          </div>

          {/* Selected Files Queue */}
          {files.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Selected File{files.length > 1 ? `s (${files.length})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    setResult(null);
                  }}
                  className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                {files.map((file, idx) => (
                  <div
                    key={`${file.name}_${idx}`}
                    className="flex items-center justify-between px-4 py-2 text-xs bg-white dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] text-slate-400 w-5">
                        #{idx + 1}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {file.name}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono shrink-0">
                        {(file.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {files.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveFile(idx, -1)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === files.length - 1}
                            onClick={() => handleMoveFile(idx, 1)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(idx)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Layout Options */}
          {category !== 'ppt' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Page Size
                </label>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(e.target.value as any);
                    setResult(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#1769bb]"
                >
                  <option value="letter">US Letter (8.5 × 11 in)</option>
                  <option value="a4">A4 (210 × 297 mm)</option>
                  {showImageFitOption && (
                    <option value="fit">Fit to Image Dimensions</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Orientation
                </label>
                <select
                  value={orientation}
                  onChange={(e) => {
                    setOrientation(e.target.value as any);
                    setResult(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#1769bb]"
                >
                  <option value="auto">Auto (Smart Fit)</option>
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Margins
                </label>
                <select
                  value={marginMode}
                  onChange={(e) => {
                    setMarginMode(e.target.value as any);
                    setResult(null);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#1769bb]"
                >
                  <option value="normal">Standard Margins</option>
                  <option value="small">Compact Margins</option>
                  <option value="none">Borderless / Minimal</option>
                </select>
              </div>

              {showExcelOptions && (
                <label className="sm:col-span-3 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeGridlines}
                    onChange={(e) => {
                      setIncludeGridlines(e.target.checked);
                      setResult(null);
                    }}
                    className="rounded border-slate-300 text-[#1769bb]"
                  />
                  <span>Show spreadsheet table gridlines and repeating headers</span>
                </label>
              )}
            </div>
          )}

          {/* Error / Success Status */}
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{result.summary}</p>
                <p className="text-[11px] opacity-85 mt-0.5 font-mono">
                  Output: {result.outputFileName} · {(result.pdfBytes.byteLength / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Converts locally in your browser with selectable PDF text & crisp vector formatting
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadResult}
              disabled={files.length === 0 || isConverting}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#123b70] dark:text-slate-100 bg-white dark:bg-slate-800 border border-[#d6e0ec] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isConverting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download PDF
            </button>

            <button
              type="button"
              onClick={handleOpenInEditor}
              disabled={files.length === 0 || isConverting}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isConverting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              {isConverting ? 'Converting...' : 'Convert & Open in Editor'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
