import React from 'react';
import {
  Download,
  Sparkles,
  FolderOpen,
  Sun,
  Moon,
  FileText,
  Undo2,
  Redo2,
  Home,
  Search,
  Info,
  ClipboardCheck,
} from 'lucide-react';
import { ReviewStatus } from '../types/pdf';
import { WindowsInstallButton } from './PWAInstallButton';

interface HeaderProps {
  fileName: string;
  numPages: number;
  isDark: boolean;
  toggleDark: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenExport: () => void;
  onOpenAi: () => void;
  onOpenNewDoc: () => void;
  onOpenSearch: () => void;
  onOpenAbout: () => void;
  onOpenReview?: () => void;
  onOpenWindowsSetup?: () => void;
  reviewStatus?: ReviewStatus;
  activeView: 'home' | 'reader' | 'edit' | 'organize';
  setActiveView: (view: 'home' | 'reader' | 'edit' | 'organize') => void;
}

export const Header: React.FC<HeaderProps> = ({
  fileName,
  numPages,
  isDark,
  toggleDark,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenExport,
  onOpenAi,
  onOpenNewDoc,
  onOpenSearch,
  onOpenAbout,
  onOpenReview,
  onOpenWindowsSetup,
  reviewStatus = 'pending',
  activeView,
  setActiveView,
}) => {
  const reviewMeta: Record<ReviewStatus, { label: string; dot: string; pill: string }> = {
    pending: {
      label: 'Review',
      dot: 'bg-slate-300',
      pill: 'text-[#e2edff] hover:text-white hover:bg-white/10',
    },
    'in-review': {
      label: 'In Review',
      dot: 'bg-sky-400',
      pill: 'bg-sky-500/20 text-sky-100 border border-sky-300/30 hover:bg-sky-500/30',
    },
    approved: {
      label: 'Approved',
      dot: 'bg-emerald-400',
      pill: 'bg-emerald-500/20 text-emerald-100 border border-emerald-300/30 hover:bg-emerald-500/30',
    },
    'changes-requested': {
      label: 'Changes Req.',
      dot: 'bg-amber-400',
      pill: 'bg-amber-500/20 text-amber-100 border border-amber-300/30 hover:bg-amber-500/30',
    },
    rejected: {
      label: 'Rejected',
      dot: 'bg-red-400',
      pill: 'bg-red-500/20 text-red-100 border border-red-300/30 hover:bg-red-500/30',
    },
  };
  const activeReviewMeta = reviewMeta[reviewStatus];
  return (
    <header className="h-14 flex items-center justify-between gap-6 px-[3%] bg-[#123b70] text-white sticky top-0 z-30 shrink-0 shadow-sm">
      {/* Zone 1: Brand Wordmark + clean unboxed filename */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          onClick={() => setActiveView('home')}
          className="text-lg font-bold tracking-tight text-white flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
        >
          <FileText className="w-5 h-5 text-[#7ca8dc]" />
          <span>PDF Lover</span>
        </button>

        {fileName && (
          <span className="hidden xl:inline text-xs text-[#b8d0ef] font-mono truncate max-w-[230px]">
            / {fileName} · {numPages}p
          </span>
        )}
      </div>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium text-[#e2edff]">
        <button
          onClick={() => setActiveView('home')}
          className="flex items-center gap-1 py-1 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" />
          Home
        </button>
        <button
          onClick={() => setActiveView('reader')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
            activeView === 'reader'
              ? 'text-white border-white font-semibold'
              : 'border-transparent hover:text-white'
          }`}
        >
          Reader
        </button>
        <button
          onClick={() => setActiveView('edit')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
            activeView === 'edit'
              ? 'text-white border-white font-semibold'
              : 'border-transparent hover:text-white'
          }`}
        >
          Edit PDF
        </button>
        <button
          onClick={() => setActiveView('organize')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
            activeView === 'organize'
              ? 'text-white border-white font-semibold'
              : 'border-transparent hover:text-white'
          }`}
        >
          Organize
        </button>
        <button
          onClick={onOpenAi}
          className="flex items-center gap-1.5 py-1 text-[#e2edff] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#7ca8dc]" />
          AI Assistant
        </button>
        <button
          onClick={onOpenNewDoc}
          className="flex items-center gap-1.5 py-1 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Open File
        </button>
        <button
          onClick={onOpenAbout}
          className="flex items-center gap-1.5 py-1 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Info className="w-3.5 h-3.5" />
          About
        </button>
      </nav>

      {/* Zone 3: History, Theme & Primary Export CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden sm:flex items-center gap-0.5 mr-1">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded-lg text-[#e2edff] hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded-lg text-[#e2edff] hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={onOpenSearch}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#e2edff] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          title="Search Across All Pages (Ctrl+F)"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Find</span>
        </button>

        {onOpenReview && (
          <button
            type="button"
            onClick={onOpenReview}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${activeReviewMeta.pill}`}
            title="Approve, Mark In Review, or Reject Document"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span className={`w-1.5 h-1.5 rounded-full ${activeReviewMeta.dot}`} />
            <span className="hidden sm:inline">{activeReviewMeta.label}</span>
          </button>
        )}

        {onOpenWindowsSetup && (
          <WindowsInstallButton onOpenWindowsSetup={onOpenWindowsSetup} variant="header" />
        )}

        <div
          className="flex items-center bg-white/10 border border-white/15 rounded-lg p-0.5"
          role="group"
          aria-label="Theme mode"
        >
          <button
            type="button"
            onClick={() => isDark && toggleDark()}
            aria-pressed={!isDark}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              !isDark
                ? 'bg-white text-[#123b70] shadow-xs'
                : 'text-[#e2edff] hover:text-white'
            }`}
            title="Switch to Light Mode"
          >
            <Sun className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Light</span>
          </button>
          <button
            type="button"
            onClick={() => !isDark && toggleDark()}
            aria-pressed={isDark}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              isDark
                ? 'bg-[#1769bb] text-white shadow-xs'
                : 'text-[#e2edff] hover:text-white'
            }`}
            title="Switch to Dark Mode"
          >
            <Moon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Dark</span>
          </button>
        </div>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#1769bb] hover:bg-[#1e78d4] rounded-[7px] shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export & Convert
        </button>
      </div>
    </header>
  );
};
