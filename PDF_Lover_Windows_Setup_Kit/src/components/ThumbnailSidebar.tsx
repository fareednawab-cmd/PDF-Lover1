import React, { useState, useRef } from 'react';
import {
  RotateCw,
  Trash2,
  Copy,
  Plus,
  ChevronUp,
  ChevronDown,
  Search,
  Layers,
  X,
  FileDown,
  MessageSquare,
  ScanText,
  Loader2,
  GripVertical,
} from 'lucide-react';
import { PageInfo, ExtractedTextBlock, Annotation, NoteAnnotation } from '../types/pdf';
import { GlobalSearchMatch } from '../lib/searchUtils';

interface ThumbnailSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  pages: PageInfo[];
  activePage: number;
  annotations: Annotation[];
  onSelectPage: (pageNumber: number) => void;
  onRotatePage: (pageNumber: number) => void;
  onDuplicatePage: (pageNumber: number) => void;
  onDeletePage: (pageNumber: number) => void;
  onExtractPage: (pageNumber: number) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
  onAddBlankPage: () => void;
  onSelectAnnotation: (id: string) => void;
  extractedBlocks: ExtractedTextBlock[];
  fullTextByPage?: Record<number, string>;
  scannedPages?: number[];
  isBatchOcrRunning?: boolean;
  batchOcrProgress?: { done: number; total: number } | null;
  onRunOcrAll?: () => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  globalSearchMatches: GlobalSearchMatch[];
  matchCountByPage: Record<number, number>;
  activeSearchMatchIndex: number;
  onSelectSearchMatch: (matchIndex: number) => void;
}

export const ThumbnailSidebar: React.FC<ThumbnailSidebarProps> = ({
  isOpen,
  onClose,
  pages,
  activePage,
  annotations,
  onSelectPage,
  onRotatePage,
  onDuplicatePage,
  onDeletePage,
  onExtractPage,
  onMovePage,
  onAddBlankPage,
  onSelectAnnotation,
  extractedBlocks,
  fullTextByPage,
  scannedPages = [],
  isBatchOcrRunning = false,
  batchOcrProgress = null,
  onRunOcrAll,
  searchQuery,
  onSearchQueryChange,
  globalSearchMatches,
  matchCountByPage,
  activeSearchMatchIndex,
  onSelectSearchMatch,
}) => {
  const [tab, setTab] = useState<'pages' | 'search' | 'comments'>('pages');
  const [searchPageFilter, setSearchPageFilter] = useState<number | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    index: number;
    position: 'before' | 'after';
  } | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  if (!isOpen) return null;

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    if (pages.length <= 1) return;
    setDraggedIndex(index);
    setDropTarget(null);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    if (draggedIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
    if (dropTarget?.index !== index || dropTarget?.position !== position) {
      setDropTarget({ index, position });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    if (draggedIndex === null) return;
    e.preventDefault();
    e.stopPropagation();

    const fromIndex = draggedIndex;
    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';

    let targetIndex = position === 'before' ? index : index + 1;
    if (fromIndex < targetIndex) targetIndex -= 1;

    setDraggedIndex(null);
    setDropTarget(null);

    if (
      targetIndex !== fromIndex &&
      targetIndex >= 0 &&
      targetIndex < pages.length
    ) {
      onMovePage(fromIndex, targetIndex);
    }
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDropTarget(null);
  };

  const totalMatches = globalSearchMatches.length;
  const matchingPageCount = Object.keys(matchCountByPage).length;

  const filteredMatches = normalizedQuery
    ? globalSearchMatches.filter((m) =>
        searchPageFilter !== null ? m.pageNumber === searchPageFilter : true
      )
    : [];

  const comments = annotations.filter((a) => a.type === 'note') as NoteAnnotation[];

  const handleSearchWithinPage = (pageNumber: number) => {
    onSelectPage(pageNumber);
    setSearchPageFilter(pageNumber);
    setTab('search');
    const firstMatchOnPage = globalSearchMatches.find((m) => m.pageNumber === pageNumber);
    if (firstMatchOnPage) {
      onSelectSearchMatch(firstMatchOnPage.index);
    }
    setTimeout(() => {
      findInputRef.current?.focus();
    }, 20);
  };

  return (
    <aside className="w-60 bg-[#FAF9F7] dark:bg-[#141519] border-r border-zinc-200 dark:border-zinc-800 flex flex-col shrink-0 z-20 h-full overflow-hidden">
      {/* Top Tabs */}
      <div className="flex items-center justify-between px-2.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141519]">
        <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
          <button
            onClick={() => setTab('pages')}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'pages'
                ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3 h-3" />
            Pages ({pages.length})
          </button>
          <button
            onClick={() => setTab('search')}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'search'
                ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Search className="w-3 h-3" />
            Find
          </button>
          <button
            onClick={() => setTab('comments')}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'comments'
                ? 'bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="w-3 h-3" />
            Notes ({comments.length})
          </button>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded"
          title="Close sidebar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Pages Tab */}
      {tab === 'pages' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Quick Search Across Page Thumbnails */}
          <div className="px-3 pt-2.5 pb-2 border-b border-zinc-200/80 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/40">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  onSearchQueryChange(e.target.value);
                  if (searchPageFilter !== null) setSearchPageFilter(null);
                }}
                placeholder="Search within pages..."
                className="w-full pl-8 pr-7 py-1 text-[11px] border border-zinc-200 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-[#1769bb] focus:border-[#1769bb]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchQueryChange('');
                    setSearchPageFilter(null);
                  }}
                  className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {normalizedQuery && (
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500 dark:text-zinc-400">
                <span className="font-mono tabular-nums">
                  {totalMatches > 0
                    ? `${totalMatches} match${totalMatches === 1 ? '' : 'es'} on ${matchingPageCount} page${matchingPageCount === 1 ? '' : 's'}`
                    : 'No matches found'}
                </span>
                {totalMatches > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('search')}
                    className="text-[#1769bb] dark:text-[#7ca8dc] font-semibold hover:underline cursor-pointer"
                  >
                    View lines
                  </button>
                )}
              </div>
            )}
          </div>

          <div
            className="flex-1 overflow-y-auto p-3 space-y-3"
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDropTarget(null);
              }
            }}
          >
            {pages.length > 1 && (
              <div className="flex items-center justify-center gap-1 text-[10px] text-zinc-400 dark:text-zinc-500 select-none pb-0.5">
                <GripVertical className="w-3 h-3 shrink-0" />
                <span>Drag thumbnails to reorder pages</span>
              </div>
            )}
          {pages.map((p, idx) => {
            const isActive = p.pageNumber === activePage;
            const editCount = annotations.filter((a) => a.pageNumber === p.pageNumber).length;
            const pageMatchCount = matchCountByPage[p.pageNumber] || 0;
            const hasSearch = normalizedQuery.length > 0;
            const isDragging = draggedIndex === idx;

            const beforeTarget =
              draggedIndex !== null && draggedIndex < idx ? idx - 1 : idx;
            const afterTarget =
              draggedIndex !== null && draggedIndex < idx + 1 ? idx : idx + 1;

            const showDropBefore =
              draggedIndex !== null &&
              dropTarget?.index === idx &&
              dropTarget.position === 'before' &&
              beforeTarget !== draggedIndex;

            const showDropAfter =
              draggedIndex !== null &&
              dropTarget?.index === idx &&
              dropTarget.position === 'after' &&
              afterTarget !== draggedIndex;

            return (
              <div
                key={`${p.originalIndex}_${p.pageNumber}_${idx}`}
                draggable={pages.length > 1}
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={(e) => handleDrop(e, idx)}
                onDragEnd={handleDragEnd}
                onClick={() => onSelectPage(p.pageNumber)}
                className={`group relative p-2.5 rounded-xl border transition-all ${
                  pages.length > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                } ${
                  isDragging
                    ? 'opacity-45 scale-[0.98] border-dashed border-[#1769bb] bg-[#eef5fc]/60 dark:bg-blue-950/20'
                    : isActive
                    ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/30 ring-1 ring-[#1769bb]'
                    : hasSearch && pageMatchCount > 0
                    ? 'border-[#2675c8] bg-white dark:bg-zinc-900 ring-1 ring-[#2675c8]/30'
                    : hasSearch && pageMatchCount === 0
                    ? 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 opacity-70 hover:opacity-100 hover:border-zinc-300 dark:hover:border-zinc-700'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {showDropBefore && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-2 left-1 right-1 z-20 flex items-center"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#1769bb] shrink-0" />
                    <div className="h-0.5 flex-1 bg-[#1769bb] rounded-full shadow-xs" />
                    <span className="w-2 h-2 rounded-full bg-[#1769bb] shrink-0" />
                  </div>
                )}
                {showDropAfter && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-2 left-1 right-1 z-20 flex items-center"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#1769bb] shrink-0" />
                    <div className="h-0.5 flex-1 bg-[#1769bb] rounded-full shadow-xs" />
                    <span className="w-2 h-2 rounded-full bg-[#1769bb] shrink-0" />
                  </div>
                )}

                {/* Header & Page Number */}
                <div className="flex items-center justify-between mb-2">
                  <span className="flex items-center gap-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300 font-mono tabular-nums">
                    {pages.length > 1 && (
                      <GripVertical
                        className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#1769bb] dark:group-hover:text-[#7ca8dc] transition-colors shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      Page {p.pageNumber}
                      {editCount > 0 && (
                        <span className="text-[10px] font-sans font-normal text-[#1769bb] dark:text-blue-400 ml-1.5">
                          · {editCount} edit{editCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </span>
                  </span>
                  {p.rotation > 0 && (
                    <span className="text-[10px] text-[#1769bb] dark:text-blue-400 font-mono">
                      {p.rotation}°
                    </span>
                  )}
                </div>

                {/* Page Thumbnail Box */}
                <div className="w-full aspect-[3/4] bg-zinc-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center overflow-hidden border border-zinc-200 dark:border-zinc-700 relative">
                  {p.thumbnailUrl ? (
                    <img
                      src={p.thumbnailUrl}
                      alt={`Page ${p.pageNumber}`}
                      draggable={false}
                      className="w-full h-full object-contain select-none"
                      style={{ transform: `rotate(${p.rotation}deg)` }}
                    />
                  ) : (
                    <div className="text-[11px] text-slate-400 font-mono">
                      Page {p.pageNumber}
                    </div>
                  )}

                  {/* Visual Search within Page Overlay Badge when matches exist */}
                  {hasSearch && pageMatchCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSearchWithinPage(p.pageNumber);
                      }}
                      title={`${pageMatchCount} match${pageMatchCount === 1 ? '' : 'es'} on Page ${p.pageNumber} — click to inspect`}
                      className="absolute top-1.5 right-1.5 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#1769bb] text-white text-[10px] font-mono font-semibold tabular-nums shadow-sm hover:bg-[#123b70] transition-colors cursor-pointer"
                    >
                      <Search className="w-2.5 h-2.5 shrink-0" />
                      <span>{pageMatchCount}</span>
                    </button>
                  )}

                  {/* Page Controls Overlay */}
                  <div
                    className={`absolute inset-0 bg-slate-900/65 opacity-0 transition-opacity flex flex-wrap items-center justify-center gap-1.5 p-2 backdrop-blur-2xs ${
                      draggedIndex !== null
                        ? 'pointer-events-none'
                        : 'group-hover:opacity-100'
                    }`}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRotatePage(p.pageNumber);
                      }}
                      className="p-1.5 bg-white/95 hover:bg-white text-slate-800 rounded shadow-xs transition-colors"
                      title="Rotate 90° Clockwise"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicatePage(p.pageNumber);
                      }}
                      className="p-1.5 bg-white/95 hover:bg-white text-slate-800 rounded shadow-xs transition-colors"
                      title="Duplicate Page"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onExtractPage(p.pageNumber);
                      }}
                      className="p-1.5 bg-white/95 hover:bg-white text-blue-600 rounded shadow-xs transition-colors"
                      title="Extract / Split Page as Standalone PDF"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                    {pages.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePage(p.pageNumber);
                        }}
                        className="p-1.5 bg-white/95 hover:bg-white text-red-600 rounded shadow-xs transition-colors"
                        title="Delete Page"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Reorder Arrows + Search within Page Indicator */}
                <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-slate-400">
                  <div className="flex items-center gap-1">
                    <button
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMovePage(idx, idx - 1);
                      }}
                      className="p-1 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none rounded"
                      title="Move Page Up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      disabled={idx === pages.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMovePage(idx, idx + 1);
                      }}
                      className="p-1 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none rounded"
                      title="Move Page Down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSearchWithinPage(p.pageNumber);
                      }}
                      title={
                        hasSearch
                          ? pageMatchCount > 0
                            ? `${pageMatchCount} match${pageMatchCount === 1 ? '' : 'es'} on Page ${p.pageNumber} — search within Page ${p.pageNumber}`
                            : `No matches on Page ${p.pageNumber} — search within Page ${p.pageNumber}`
                          : `Search within Page ${p.pageNumber}`
                      }
                      className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                        hasSearch && pageMatchCount > 0
                          ? 'bg-[#e8f1fb] dark:bg-blue-950/60 text-[#1769bb] dark:text-[#7ca8dc] font-semibold'
                          : 'text-zinc-400 hover:text-[#1769bb] dark:hover:text-[#7ca8dc] hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Search className="w-3 h-3 shrink-0" />
                      {hasSearch && (
                        <span>{pageMatchCount}</span>
                      )}
                    </button>
                    <span className="text-[10px] text-slate-400 font-mono">#{idx + 1}</span>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add Blank Page */}
          <button
            onClick={onAddBlankPage}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 text-slate-600 dark:text-slate-400 hover:text-blue-600 text-xs font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Insert Blank Page
          </button>
          </div>
        </div>
      )}

      {/* Search Tab */}
      {tab === 'search' && (
        <div className="flex-1 flex flex-col p-3 overflow-hidden">
          {scannedPages.length > 0 && onRunOcrAll && (
            <div className="mb-3 p-2.5 rounded-lg border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc] dark:bg-blue-950/30 text-[11px]">
              <p className="text-[#123b70] dark:text-blue-200 font-medium mb-1.5">
                {scannedPages.length} scanned page{scannedPages.length > 1 ? 's' : ''} lack a text layer.
              </p>
              <button
                type="button"
                disabled={isBatchOcrRunning}
                onClick={onRunOcrAll}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#1769bb] hover:bg-[#125599] disabled:opacity-65 text-white font-semibold transition-colors cursor-pointer"
              >
                {isBatchOcrRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      Scanning {batchOcrProgress?.done ?? 0}/{batchOcrProgress?.total ?? scannedPages.length}...
                    </span>
                  </>
                ) : (
                  <>
                    <ScanText className="w-3.5 h-3.5" />
                    <span>Extract Text with OCR</span>
                  </>
                )}
              </button>
            </div>
          )}

          <div className="relative mb-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              ref={findInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={
                searchPageFilter !== null
                  ? `Search within Page ${searchPageFilter}...`
                  : 'Search words in document...'
              }
              className="w-full pl-9 pr-7 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchPageFilter !== null && (
            <div className="mb-2.5 flex items-center justify-between px-2.5 py-1 rounded-md bg-[#eef5fc] dark:bg-blue-950/40 border border-[#d6e0ec] dark:border-blue-900/60 text-[11px]">
              <span className="text-[#123b70] dark:text-blue-200 font-medium">
                Scoped to Page {searchPageFilter}
              </span>
              <button
                type="button"
                onClick={() => setSearchPageFilter(null)}
                className="text-[#1769bb] dark:text-[#7ca8dc] font-semibold hover:underline cursor-pointer"
              >
                All pages
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-2">
            {searchQuery.trim() === '' ? (
              <p className="text-xs text-slate-400 text-center py-8">
                {searchPageFilter !== null
                  ? `Type above to search within Page ${searchPageFilter}.`
                  : 'Type above to locate text across all pages.'}
              </p>
            ) : filteredMatches.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">
                No matching text found{searchPageFilter !== null ? ` on Page ${searchPageFilter}` : ''}.
              </p>
            ) : (
              filteredMatches.map((match) => {
                const isMatchActive = match.index === activeSearchMatchIndex;
                const before = match.lineText.slice(0, match.matchStart);
                const hit = match.lineText.slice(match.matchStart, match.matchEnd);
                const after = match.lineText.slice(match.matchEnd);

                return (
                  <div
                    key={match.id}
                    onClick={() => onSelectSearchMatch(match.index)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      isMatchActive
                        ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/40 ring-1 ring-[#1769bb]'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#2675c8]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#1769bb] dark:text-[#7ca8dc] mb-1">
                      <span>
                        Page {match.pageNumber}
                        {match.isOcr ? ' · OCR' : ''}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        #{match.index + 1}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                      {before}
                      <mark className="bg-amber-300/80 dark:bg-amber-500/40 text-slate-950 dark:text-white px-0.5 rounded-2xs">
                        {hit}
                      </mark>
                      {after}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Comments / Notes Tab */}
      {tab === 'comments' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {comments.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              No sticky note comments yet. Use the Note tool in the toolbar to add comments.
            </p>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                onClick={() => {
                  onSelectPage(c.pageNumber);
                  onSelectAnnotation(c.id);
                }}
                className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 hover:border-amber-400 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 dark:text-amber-300 mb-1">
                  <span>Page {c.pageNumber}</span>
                  <span className="font-normal text-slate-400">{c.createdAt}</span>
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-3">
                  {c.text}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
};
