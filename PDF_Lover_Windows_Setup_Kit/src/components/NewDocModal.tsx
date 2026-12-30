import React from 'react';
import { X, FilePlus2, FileSpreadsheet, Scale, BarChart3, Upload, ScanLine, FileUp } from 'lucide-react';
import { SAMPLE_DOCS, SampleDoc } from '../lib/samplePdfs';

interface NewDocModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSample: (sample: SampleDoc) => void;
  onCreateBlank: () => void;
  onUploadFile: (file: File) => void;
  onOpenScanModal?: () => void;
  onOpenConvertModal?: () => void;
}

export const NewDocModal: React.FC<NewDocModalProps> = ({
  isOpen,
  onClose,
  onSelectSample,
  onCreateBlank,
  onUploadFile,
  onOpenScanModal,
  onOpenConvertModal,
}) => {
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
      setUploadError(null);
      onUploadFile(file);
      onClose();
    } else if (file) {
      setUploadError('Please upload a valid PDF document (.pdf).');
    }
  };

  const getCategoryIcon = (category: string) => {
    if (category.includes('Finance')) return FileSpreadsheet;
    if (category.includes('Legal')) return Scale;
    return BarChart3;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Open or Create Document
            </h2>
            <p className="text-xs text-slate-500">
              Upload your own PDF or start with one of our ready-to-test sample documents
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Upload Area */}
          <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl cursor-pointer bg-slate-50 dark:bg-slate-950/50 hover:bg-blue-50/30 transition-all group">
            <Upload className="w-8 h-8 text-slate-400 group-hover:text-blue-600 mb-2 transition-colors" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Upload PDF from Computer
            </span>
            <span className="text-xs text-slate-500 mt-0.5">
              Drag & drop or click to browse files
            </span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileInput}
              className="hidden"
            />
          </label>
          {uploadError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400 -mt-3">
              {uploadError}
            </p>
          )}

          {/* Blank Option */}
          <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Create Blank PDF Document
                </h4>
                <p className="text-[11px] text-slate-500">
                  Start with a clean canvas to write notes, add signatures, or draw shapes
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                onCreateBlank();
                onClose();
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
            >
              Create Blank
            </button>
          </div>

          {onOpenScanModal && (
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 transition-colors">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#eef5fc] dark:bg-blue-950/50 rounded-lg text-[#1769bb] dark:text-[#7ca8dc]">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Scan Directly from Scanner
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Acquire pages from hardware scanner (WIA/eSCL), webcam, or mobile camera into a searchable PDF
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenScanModal();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                Open Scanner
              </button>
            </div>
          )}

          {onOpenConvertModal && (
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 transition-colors">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#eef5fc] dark:bg-blue-950/50 rounded-lg text-[#1769bb] dark:text-[#7ca8dc]">
                  <FileUp className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Convert Word, PPT, Excel, Images & Text to PDF
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Import .docx, .pptx, .xlsx, .csv, .jpg, .png, .html, .md, or .txt into a PDF
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenConvertModal();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-[#123b70] dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                Convert Files
              </button>
            </div>
          )}

          {/* Ready-to-Test Sample Documents */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Ready-to-Test Sample Documents
              </span>
              <span className="text-[11px] text-slate-500">
                Pre-configured for Word & Excel exports
              </span>
            </div>

            <div className="space-y-2.5">
              {SAMPLE_DOCS.map((sample) => {
                const Icon = getCategoryIcon(sample.category);
                return (
                  <div
                    key={sample.id}
                    onClick={() => {
                      onSelectSample(sample);
                      onClose();
                    }}
                    className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/20 cursor-pointer transition-all group"
                  >
                    <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {sample.title}
                        </h4>
                        <span className="text-[10px] text-slate-400">· {sample.category}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                        {sample.description}
                      </p>
                    </div>
                    <button className="px-2.5 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 rounded hover:bg-blue-100 transition-colors shrink-0">
                      Load Sample
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
