import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Sun,
  Moon,
  Palette,
  LayoutGrid,
} from 'lucide-react';
import { ReadingMode } from '../types/pdf';

interface BottomDockProps {
  activePage: number;
  numPages: number;
  onPageChange: (p: number) => void;
  zoom: number;
  onZoomChange: (z: number) => void;
  readingMode: ReadingMode;
  setReadingMode: (m: ReadingMode) => void;
  onOpenOrganize: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activePage,
  numPages,
  onPageChange,
  zoom,
  onZoomChange,
  readingMode,
  setReadingMode,
  onOpenOrganize,
}) => {
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/95 dark:bg-[#16171C]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-[0_8px_30px_rgba(0,0,0,0.12)] text-xs select-none">
      {/* Page Navigation */}
      <div className="flex items-center gap-1">
        <button
          disabled={activePage <= 1}
          onClick={() => onPageChange(activePage - 1)}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none text-zinc-700 dark:text-zinc-300 transition-colors"
          title="Previous Page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-mono tabular-nums text-zinc-800 dark:text-zinc-200 px-1.5 font-medium">
          {activePage} / {numPages || 1}
        </span>
        <button
          disabled={activePage >= numPages}
          onClick={() => onPageChange(activePage + 1)}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none text-zinc-700 dark:text-zinc-300 transition-colors"
          title="Next Page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

      {/* Zoom Controls */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => onZoomChange(Math.max(0.5, Number((zoom - 0.15).toFixed(2))))}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="font-mono tabular-nums text-zinc-800 dark:text-zinc-200 min-w-10 text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={() => onZoomChange(Math.min(2.5, Number((zoom + 0.15).toFixed(2))))}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onZoomChange(1.0)}
          className="px-2 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors"
          title="Fit Page (100%)"
        >
          Fit
        </button>
      </div>

      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

      {/* Eye Comfort Mode */}
      <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
        {[
          { id: 'default', label: 'Daylight', icon: Sun },
          { id: 'sepia', label: 'Warm Paper', icon: Palette },
          { id: 'dark', label: 'Night Ink', icon: Moon },
        ].map((m) => {
          const Icon = m.icon;
          const isSel = readingMode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setReadingMode(m.id as ReadingMode)}
              className={`p-1.5 rounded-md transition-colors ${
                isSel
                  ? 'bg-white dark:bg-zinc-900 text-[#1769bb] shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
              title={m.label}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>

      <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

      {/* Organize Grid Button */}
      <button
        onClick={onOpenOrganize}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium transition-colors whitespace-nowrap"
        title="Organize All Pages in Grid View"
      >
        <LayoutGrid className="w-3.5 h-3.5 text-[#1769bb]" />
        <span className="hidden sm:inline">Pages Grid</span>
      </button>
    </div>
  );
};
