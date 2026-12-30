import React, { useRef, useState } from 'react';
import {
  FileText,
  CloudUpload,
  Pencil,
  Layers,
  Scissors,
  Minimize2,
  Image as ImageIcon,
  FileSpreadsheet,
  RotateCw,
  Droplets,
  Eye,
  LayoutGrid,
  Sparkles,
  FilePlus2,
  Lock,
  Sun,
  Moon,
  ScanLine,
  ShieldCheck,
  Heart,
  Share2,
  Copy,
  Check,
  Presentation,
  FileUp,
  FileCode2,
  MonitorDown,
} from 'lucide-react';
import { SAMPLE_DOCS, SampleDoc } from '../lib/samplePdfs';
import { WindowsInstallButton } from './PWAInstallButton';

export type HomeToolId =
  | 'edit'
  | 'reader'
  | 'organize'
  | 'merge'
  | 'split'
  | 'compress'
  | 'to-jpg'
  | 'to-word'
  | 'to-excel'
  | 'to-ppt'
  | 'to-html'
  | 'word-to-pdf'
  | 'excel-to-pdf'
  | 'ppt-to-pdf'
  | 'jpg-to-pdf'
  | 'more-to-pdf'
  | 'rotate'
  | 'watermark'
  | 'protect'
  | 'ai'
  | 'scan'
  | 'sign';

interface HomePortalProps {
  currentFileName: string;
  hasCustomFile: boolean;
  onUploadFile: (file: File) => Promise<void>;
  onSelectSample: (sample: SampleDoc) => Promise<void>;
  onCreateBlank: () => Promise<void>;
  onLaunchTool: (tool: HomeToolId) => void;
  onOpenWindowsSetup?: () => void;
  isDark?: boolean;
  toggleDark?: () => void;
}

export const HomePortal: React.FC<HomePortalProps> = ({
  currentFileName,
  hasCustomFile,
  onUploadFile,
  onSelectSample,
  onCreateBlank,
  onLaunchTool,
  onOpenWindowsSetup,
  isDark = false,
  toggleDark,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [toolFilter, setToolFilter] = useState<'all' | 'to-pdf' | 'from-pdf' | 'edit'>('all');
  const [selectedLabel, setSelectedLabel] = useState<string>(
    hasCustomFile ? `Selected: ${currentFileName}` : ''
  );

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleShareApp = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'PDF Lover — All-in-One PDF Workspace',
          text: 'Edit, redact, scan, sign, and convert PDFs with PDF Lover. Share with Love.',
          url: window.location.origin,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopyShareLink();
  };

  const handleFileChange = async (file?: File | null) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      return;
    }
    setSelectedLabel(`Selected: ${file.name}`);
    await onUploadFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    await handleFileChange(file);
  };

  const tools: Array<{
    id: HomeToolId;
    category: 'to-pdf' | 'from-pdf' | 'edit';
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    desc: string;
  }> = [
    {
      id: 'edit',
      category: 'edit',
      icon: Pencil,
      title: 'Edit PDF',
      desc: 'Edit PDF text, redact, add shapes & sign',
    },
    {
      id: 'word-to-pdf',
      category: 'to-pdf',
      icon: FileText,
      title: 'Word to PDF',
      desc: 'Convert .docx, .doc & .rtf into PDF',
    },
    {
      id: 'excel-to-pdf',
      category: 'to-pdf',
      icon: FileSpreadsheet,
      title: 'Excel to PDF',
      desc: 'Convert .xlsx, .xls & .csv tables to PDF',
    },
    {
      id: 'ppt-to-pdf',
      category: 'to-pdf',
      icon: Presentation,
      title: 'PPT to PDF',
      desc: 'Convert PowerPoint .pptx & .ppt to PDF',
    },
    {
      id: 'jpg-to-pdf',
      category: 'to-pdf',
      icon: ImageIcon,
      title: 'JPG / Images to PDF',
      desc: 'Combine JPG, PNG, WebP & GIF into PDF',
    },
    {
      id: 'more-to-pdf',
      category: 'to-pdf',
      icon: FileCode2,
      title: 'HTML / MD / Text to PDF',
      desc: 'Convert HTML, Markdown, TXT & JSON to PDF',
    },
    {
      id: 'to-word',
      category: 'from-pdf',
      icon: FileText,
      title: 'PDF to Word',
      desc: 'Export editable Word (.docx)',
    },
    {
      id: 'to-excel',
      category: 'from-pdf',
      icon: FileSpreadsheet,
      title: 'PDF to Excel',
      desc: 'Extract tables to Excel (.xlsx / .csv)',
    },
    {
      id: 'to-ppt',
      category: 'from-pdf',
      icon: Presentation,
      title: 'PDF to PPT',
      desc: 'Convert PDF pages to PowerPoint (.pptx)',
    },
    {
      id: 'to-jpg',
      category: 'from-pdf',
      icon: ImageIcon,
      title: 'PDF to JPG / PNG',
      desc: 'Export single page or all pages ZIP',
    },
    {
      id: 'to-html',
      category: 'from-pdf',
      icon: FileCode2,
      title: 'PDF to HTML / Text',
      desc: 'Export clean HTML, Markdown, TXT & JSON',
    },
    {
      id: 'merge',
      category: 'edit',
      icon: Layers,
      title: 'Merge PDF',
      desc: 'Combine multiple PDFs into one',
    },
    {
      id: 'split',
      category: 'edit',
      icon: Scissors,
      title: 'Split PDF',
      desc: 'Separate or extract PDF pages',
    },
    {
      id: 'compress',
      category: 'edit',
      icon: Minimize2,
      title: 'Compress PDF',
      desc: 'Optimize & reduce file size',
    },
    {
      id: 'rotate',
      category: 'edit',
      icon: RotateCw,
      title: 'Rotate PDF',
      desc: 'Rotate PDF pages cleanly',
    },
    {
      id: 'watermark',
      category: 'edit',
      icon: Droplets,
      title: 'Watermark & #',
      desc: 'Add watermarks & page numbers',
    },
    {
      id: 'protect',
      category: 'edit',
      icon: Lock,
      title: 'Protect PDF',
      desc: 'Set password & permissions lock',
    },
    {
      id: 'reader',
      category: 'edit',
      icon: Eye,
      title: 'View PDF',
      desc: 'Read PDF with Day, Sepia & Night',
    },
    {
      id: 'organize',
      category: 'edit',
      icon: LayoutGrid,
      title: 'Organize PDF',
      desc: 'Rearrange, duplicate & delete pages',
    },
    {
      id: 'scan',
      category: 'to-pdf',
      icon: ScanLine,
      title: 'Scan to PDF',
      desc: 'Scan directly from scanner or camera',
    },
    {
      id: 'sign',
      category: 'edit',
      icon: ShieldCheck,
      title: 'Digital Signature',
      desc: 'Sign with ink or cryptographic cert',
    },
    {
      id: 'ai',
      category: 'edit',
      icon: Sparkles,
      title: 'AI PDF Assistant',
      desc: 'Summarize, translate & ask PDF',
    },
  ];

  const visibleTools =
    toolFilter === 'all'
      ? tools
      : tools.filter((t) => t.category === toolFilter);

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7fb] dark:bg-[#0d1522] text-[#1c2b40] dark:text-slate-100 transition-colors">
      {/* Header matching exact #123b70 design */}
      <header className="bg-[#123b70] text-white px-[6%] py-[18px] flex items-center justify-between gap-4">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-[25px] font-bold flex items-center gap-2.5 text-white no-underline whitespace-nowrap shrink-0"
        >
          <FileText className="w-6 h-6 text-[#7ca8dc]" />
          <span>PDF Lover</span>
        </a>

        <div className="flex items-center gap-4">
          <nav className="hidden md:flex items-center gap-6 text-[15px]">
            <a href="#top" className="text-white hover:text-[#e2edff] transition-colors">
              Home
            </a>
            <a href="#tools" className="text-white hover:text-[#e2edff] transition-colors">
              PDF Tools
            </a>
            <a href="#about" className="text-white hover:text-[#e2edff] transition-colors">
              About
            </a>
          </nav>

          {toggleDark && (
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
          )}

          {onOpenWindowsSetup && (
            <WindowsInstallButton onOpenWindowsSetup={onOpenWindowsSetup} variant="portal" />
          )}

          <button
            onClick={() => onLaunchTool('edit')}
            className="px-4 py-2 rounded-[7px] bg-[#1769bb] hover:bg-[#1e78d4] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            Open Editor
          </button>
        </div>
      </header>

      {/* Hero Section matching linear-gradient(120deg,#123b70,#2675c8) */}
      <section
        id="top"
        className="text-white text-center px-5 py-16"
        style={{ background: 'linear-gradient(120deg, #123b70, #2675c8)' }}
      >
        <h1 className="text-[29px] md:text-[38px] font-bold m-0 mb-3.5 text-balance">
          Your All-in-One PDF Workspace
        </h1>
        <p className="text-[#e2edff] text-base max-w-xl mx-auto">
          Edit, convert, merge and manage your PDF files easily.
        </p>

        {/* White Dashed Upload Box */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`bg-white dark:bg-slate-900 text-[#24364d] dark:text-slate-100 max-w-[650px] mx-auto mt-[30px] p-10 rounded-[14px] border-2 border-dashed transition-all cursor-pointer shadow-lg ${
            isDragging ? 'border-[#1769bb] bg-[#f0f7ff] dark:bg-slate-800' : 'border-[#7ca8dc] dark:border-blue-800/70'
          }`}
        >
          <CloudUpload className="w-12 h-12 mx-auto text-[#1769bb] dark:text-[#7ca8dc] mb-2" />
          <h3 className="text-lg font-bold m-0 mb-1.5">Upload Your PDF File</h3>
          <p className="text-sm text-[#718096] dark:text-slate-400 mb-5">
            Drag & drop or click below to select your document
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="bg-[#1769bb] hover:bg-[#125599] text-white border-0 px-[26px] py-[13px] rounded-[7px] cursor-pointer font-bold text-sm transition-colors"
            >
              Select PDF File
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCreateBlank();
              }}
              className="bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e5ebf2] dark:hover:bg-slate-700 text-[#1c2b40] dark:text-slate-100 border border-[#d6e0ec] dark:border-slate-700 px-4 py-[13px] rounded-[7px] cursor-pointer font-semibold text-sm transition-colors flex items-center gap-1.5"
            >
              <FilePlus2 className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc]" />
              Blank PDF
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLaunchTool('scan');
              }}
              className="bg-[#eef5fc] dark:bg-blue-950/50 hover:bg-[#dcebfb] dark:hover:bg-blue-900/60 text-[#123b70] dark:text-blue-200 border border-[#7ca8dc]/70 dark:border-blue-800 px-4 py-[13px] rounded-[7px] cursor-pointer font-semibold text-sm transition-colors flex items-center gap-1.5"
            >
              <ScanLine className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc]" />
              Scan from Scanner
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLaunchTool('more-to-pdf');
              }}
              className="bg-[#f4f7fb] dark:bg-slate-800 hover:bg-[#e5ebf2] dark:hover:bg-slate-700 text-[#1c2b40] dark:text-slate-100 border border-[#d6e0ec] dark:border-slate-700 px-4 py-[13px] rounded-[7px] cursor-pointer font-semibold text-sm transition-colors flex items-center gap-1.5"
            >
              <FileUp className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc]" />
              Convert Files → PDF
            </button>
          </div>

          {selectedLabel && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-[13px] font-semibold text-[#1769bb]">
              <span>{selectedLabel}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLaunchTool('edit');
                }}
                className="underline hover:text-[#123b70]"
              >
                Open in PDF Editor →
              </button>
            </div>
          )}

          {/* Quick Sample Switcher */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-5 pt-4 border-t border-[#e5ebf2] flex flex-wrap items-center justify-center gap-2 text-xs text-[#718096]"
          >
            <span>Or try with a sample PDF:</span>
            {SAMPLE_DOCS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={async () => {
                  setSelectedLabel(`Loaded Sample: ${sample.fileName}`);
                  await onSelectSample(sample);
                  onLaunchTool('edit');
                }}
                className="text-[#1769bb] hover:underline font-medium cursor-pointer"
              >
                {sample.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Popular PDF Tools 4-Column Grid */}
      <main id="tools" className="max-w-[1150px] w-full mx-auto my-[45px] px-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-[20px]">
          <div>
            <h2 className="text-2xl font-bold text-[#1c2b40] dark:text-white m-0">Popular PDF Tools</h2>
            <span className="text-xs text-[#718096] dark:text-slate-400">
              Active document: <strong className="text-[#1c2b40] dark:text-slate-200">{currentFileName}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-slate-900 border border-[#d6e0ec] dark:border-slate-800 p-1 rounded-lg">
            {[
              { id: 'all', label: `All Tools (${tools.length})` },
              { id: 'to-pdf', label: 'Convert to PDF' },
              { id: 'from-pdf', label: 'Convert from PDF' },
              { id: 'edit', label: 'Edit & Security' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setToolFilter(tab.id as any)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  toolFilter === tab.id
                    ? 'bg-[#1769bb] text-white'
                    : 'text-[#4a5568] dark:text-slate-300 hover:bg-[#f4f7fb] dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-[18px]">
          {visibleTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onLaunchTool(tool.id)}
                className="bg-white dark:bg-slate-900 px-[15px] py-[25px] rounded-[12px] text-center shadow-[0_3px_15px_rgba(28,43,64,0.06)] cursor-pointer transition-all duration-200 border border-[#e5ebf2] dark:border-slate-800 hover:-translate-y-1 hover:border-[#2675c8] dark:hover:border-[#7ca8dc] flex flex-col items-center group"
              >
                <div className="mb-3 text-[#1769bb] dark:text-[#7ca8dc] group-hover:scale-110 transition-transform">
                  <Icon className="w-8 h-8" />
                </div>
                <h3 className="text-[16px] font-bold text-[#1c2b40] dark:text-slate-100 m-0 mb-1.5">
                  {tool.title}
                </h3>
                <p className="text-[12px] text-[#718096] dark:text-slate-400 m-0 leading-relaxed">
                  {tool.desc}
                </p>
              </button>
            );
          })}
        </div>
      </main>

      {/* About Section */}
      <section id="about" className="max-w-[1150px] w-full mx-auto mb-[45px] px-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center bg-white dark:bg-slate-900 border border-[#e5ebf2] dark:border-slate-800 rounded-[14px] p-6 md:p-8 shadow-[0_3px_15px_rgba(28,43,64,0.06)]">
          <div className="md:col-span-2">
            <h2 className="text-2xl font-bold text-[#1c2b40] dark:text-white mb-2.5">
              About PDF Lover
            </h2>
            <p className="text-[#4a5568] dark:text-slate-300 text-sm md:text-base max-w-2xl leading-relaxed">
              Everything you need to manage your PDF documents in one simple and professional workspace.
              Edit existing text directly, redact sensitive details, scan from your scanner, apply digital
              signatures, merge or reorder pages, and export seamlessly to Word (.docx) or Excel (.xlsx).
            </p>
            {onOpenWindowsSetup && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={onOpenWindowsSetup}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#123b70] dark:text-blue-200 bg-[#eef5fc] dark:bg-blue-950/50 border border-[#d6e0ec] dark:border-blue-900/60 hover:bg-[#dcebfb] rounded-lg transition-colors cursor-pointer"
                >
                  <MonitorDown className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc]" />
                  Install on Windows (Desktop App / Setup.exe Kit)
                </button>
              </div>
            )}
          </div>

          <div className="p-5 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc] dark:bg-blue-950/35 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[#1769bb] text-white shrink-0">
                <Heart className="w-4 h-4 fill-current" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#123b70] dark:text-white m-0">
                  Share with Love
                </h3>
                <p className="text-[11px] text-[#4a5568] dark:text-slate-300 m-0">
                  Pass PDF Lover on to someone who needs it
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShareApp}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#123b70] dark:text-slate-200 bg-white dark:bg-slate-800 border border-[#d6e0ec] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                {linkCopied ? (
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
        </div>
      </section>

      {/* Footer matching exact #123b70 design */}
      <footer className="bg-[#123b70] text-white text-center px-6 py-[25px] mt-auto">
        <h3 className="text-lg font-bold m-0 mb-1">PDF Lover</h3>
        <p className="text-sm text-[#e2edff] m-0 mb-2">Your documents, made simple.</p>
        <small className="text-xs text-[#b8d0ef]">
          © 2026 PDF Lover. All Rights Reserved.
        </small>
      </footer>
    </div>
  );
};
