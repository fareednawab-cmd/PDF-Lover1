import React, { useRef } from 'react';
import {
  RotateCw,
  Copy,
  Trash2,
  FileDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  FilePlus,
  Edit3,
  ScanLine,
} from 'lucide-react';
import { PageInfo, Annotation } from '../types/pdf';

interface PageOrganizerGridProps {
  pages: PageInfo[];
  annotations: Annotation[];
  activePage: number;
  onSelectAndEditPage: (pageNumber: number) => void;
  onRotatePage: (pageNumber: number) => void;
  onDuplicatePage: (pageNumber: number) => void;
  onDeletePage: (pageNumber: number) => void;
  onExtractPage: (pageNumber: number) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
  onAddBlankPage: () => void;
  onMergePdfFile: (file: File) => void;
  onOpenScanModal?: () => void;
}

export const PageOrganizerGrid: React.FC<PageOrganizerGridProps> = ({
  pages,
  annotations,
  activePage,
  onSelectAndEditPage,
  onRotatePage,
  onDuplicatePage,
  onDeletePage,
  onExtractPage,
  onMovePage,
  onAddBlankPage,
  onMergePdfFile,
  onOpenScanModal,
}) => {
  const mergeInputRef = useRef<HTMLInputElement | null>(null);

  const handleMerge = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onMergePdfFile(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 studio-desk overflow-y-auto p-6 sm:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
              Organize Document Pages
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Reorder, rotate, duplicate, split, or merge pages · Double-click any page to edit
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {onOpenScanModal && (
              <button
                onClick={onOpenScanModal}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1c2b40] dark:text-zinc-100 bg-white dark:bg-zinc-900 border border-[#e5ebf2] dark:border-zinc-800 hover:border-[#2675c8] rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5 text-[#1769bb]" />
                Scan Page
              </button>
            )}
            <button
              onClick={onAddBlankPage}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1c2b40] dark:text-zinc-100 bg-white dark:bg-zinc-900 border border-[#e5ebf2] dark:border-zinc-800 hover:border-[#2675c8] rounded-lg shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#1769bb]" />
              Insert Blank Page
            </button>
            <button
              onClick={() => mergeInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg shadow-xs transition-colors"
            >
              <FilePlus className="w-3.5 h-3.5" />
              Merge Another PDF
            </button>
            <input
              ref={mergeInputRef}
              type="file"
              accept="application/pdf"
              onChange={handleMerge}
              className="hidden"
            />
          </div>
        </div>

        {/* Grid of Pages */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
          {pages.map((p, idx) => {
            const isCurrent = p.pageNumber === activePage;
            const editCount = annotations.filter((a) => a.pageNumber === p.pageNumber).length;

            return (
              <div
                key={`${p.originalIndex}_${p.pageNumber}_${idx}`}
                onDoubleClick={() => onSelectAndEditPage(p.pageNumber)}
                className={`group flex flex-col bg-white dark:bg-[#141519] rounded-xl border p-3 transition-all cursor-pointer ${
                  isCurrent
                    ? 'border-[#1769bb] ring-2 ring-[#1769bb]/20 shadow-md'
                    : 'border-[#e5ebf2] dark:border-zinc-800 hover:border-[#2675c8] shadow-xs'
                }`}
              >
                {/* Thumbnail Preview */}
                <div className="relative aspect-[3/4] w-full bg-zinc-100 dark:bg-zinc-900 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                  {p.thumbnailUrl ? (
                    <img
                      src={p.thumbnailUrl}
                      alt={`Page ${p.pageNumber}`}
                      className="w-full h-full object-contain transition-transform"
                      style={{ transform: `rotate(${p.rotation}deg)` }}
                    />
                  ) : (
                    <span className="text-xs font-mono text-zinc-400">Page {p.pageNumber}</span>
                  )}

                  {/* Hover Toolbar Overlay */}
                  <div className="absolute inset-0 bg-[#123b70]/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-3 backdrop-blur-2xs">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAndEditPage(p.pageNumber);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1769bb] hover:bg-[#1e78d4] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Page
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRotatePage(p.pageNumber);
                        }}
                        className="p-1.5 bg-white/95 hover:bg-white text-zinc-800 rounded-md shadow-xs"
                        title="Rotate 90°"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicatePage(p.pageNumber);
                        }}
                        className="p-1.5 bg-white/95 hover:bg-white text-zinc-800 rounded-md shadow-xs"
                        title="Duplicate Page"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onExtractPage(p.pageNumber);
                        }}
                        className="p-1.5 bg-white/95 hover:bg-white text-blue-600 rounded-md shadow-xs"
                        title="Extract Standalone PDF"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                      </button>
                      {pages.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePage(p.pageNumber);
                          }}
                          className="p-1.5 bg-white/95 hover:bg-white text-red-600 rounded-md shadow-xs"
                          title="Delete Page"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Footer: Page Number & Move Left/Right */}
                <div className="flex items-center justify-between pt-2.5 mt-1 text-xs">
                  <div className="flex items-center gap-1.5 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    <span className="font-semibold">Page {p.pageNumber}</span>
                    {editCount > 0 && (
                      <span className="text-[10px] font-sans text-[#1769bb] dark:text-[#7ca8dc]">
                        · {editCount} edit{editCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMovePage(idx, idx - 1);
                      }}
                      className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25 disabled:pointer-events-none"
                      title="Move Left"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      disabled={idx === pages.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMovePage(idx, idx + 1);
                      }}
                      className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25 disabled:pointer-events-none"
                      title="Move Right"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
