import React, { useRef, useState } from 'react';
import {
  MousePointer,
  Hand,
  FileEdit,
  Type,
  Eraser,
  Highlighter,
  PenTool,
  Square,
  Circle,
  ArrowUpRight,
  Minus,
  MessageSquarePlus,
  CheckSquare,
  Image as ImageIcon,
  FileSignature,
  Stamp,
  PanelLeft,
  SlidersHorizontal,
  EyeOff,
  Layers,
  ScanLine,
  ShieldCheck,
  ClipboardCheck,
} from 'lucide-react';
import { ToolMode, ShapeType } from '../types/pdf';

interface LeftToolRailProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  toolMode: ToolMode;
  setToolMode: (mode: ToolMode) => void;
  shapeType: ShapeType;
  setShapeType: (shape: ShapeType) => void;
  onOpenSignatureModal: () => void;
  onOpenDigitalSignatureModal?: () => void;
  onOpenScanModal?: () => void;
  onOpenOverlayModal: () => void;
  onOpenReviewModal?: (decision?: 'approved' | 'in-review' | 'changes-requested' | 'rejected') => void;
  onAddStamp: (stampText: string, color?: string) => void;
  onAddQuickSymbol: (symbol: string) => void;
  onInsertImage: (dataUrl: string) => void;
}

export const LeftToolRail: React.FC<LeftToolRailProps> = ({
  isSidebarOpen,
  onToggleSidebar,
  isInspectorOpen,
  onToggleInspector,
  toolMode,
  setToolMode,
  shapeType,
  setShapeType,
  onOpenSignatureModal,
  onOpenDigitalSignatureModal,
  onOpenScanModal,
  onOpenOverlayModal,
  onOpenReviewModal,
  onAddStamp,
  onAddQuickSymbol,
  onInsertImage,
}) => {
  const [openFlyout, setOpenFlyout] = useState<'shapes' | 'fill' | 'stamps' | null>(null);
  const [customStampText, setCustomStampText] = useState('');
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        onInsertImage(ev.target.result as string);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const selectTool = (mode: ToolMode) => {
    setOpenFlyout(null);
    setToolMode(mode);
  };

  const railBtnClass = (active: boolean, accent?: boolean) =>
    `w-10 h-10 rounded-lg flex items-center justify-center transition-all relative group ${
      active
        ? 'bg-[#1769bb] text-white shadow-xs'
        : accent
        ? 'bg-[#eef5fc] dark:bg-blue-950/40 text-[#1769bb] dark:text-blue-400 hover:bg-[#dcebfb] dark:hover:bg-blue-900/50'
        : 'text-[#24364d] dark:text-slate-300 hover:bg-[#f4f7fb] dark:hover:bg-slate-800 hover:text-[#123b70] dark:hover:text-white'
    }`;

  return (
    <aside className="w-14 bg-white dark:bg-[#141519] border-r border-zinc-200 dark:border-zinc-800 flex flex-col items-center py-2.5 gap-1 shrink-0 z-30 select-none relative">
      {/* Pages Drawer Toggle */}
      <button
        onClick={onToggleSidebar}
        className={railBtnClass(isSidebarOpen)}
        title="Pages, Find & Notes Drawer"
      >
        <PanelLeft className="w-4 h-4" />
      </button>

      <div className="w-6 h-px bg-zinc-200 dark:bg-zinc-800 my-1" />

      {/* Select & Pan */}
      <button
        onClick={() => selectTool('select')}
        className={railBtnClass(toolMode === 'select')}
        title="Select, Move & Resize (V)"
      >
        <MousePointer className="w-4 h-4" />
      </button>

      <button
        onClick={() => selectTool('hand')}
        className={railBtnClass(toolMode === 'hand')}
        title="Hand Pan Scroll (H)"
      >
        <Hand className="w-4 h-4" />
      </button>

      <div className="w-6 h-px bg-zinc-200 dark:bg-zinc-800 my-1" />

      {/* Edit Existing PDF Text */}
      <button
        onClick={() => selectTool('editText')}
        className={railBtnClass(toolMode === 'editText', true)}
        title="Edit Existing PDF Text"
      >
        <FileEdit className="w-4 h-4" />
      </button>

      {/* Add Text */}
      <button
        onClick={() => selectTool('text')}
        className={railBtnClass(toolMode === 'text')}
        title="Insert New Text Box (T)"
      >
        <Type className="w-4 h-4" />
      </button>

      {/* Whiteout */}
      <button
        onClick={() => selectTool('whiteout')}
        className={railBtnClass(toolMode === 'whiteout')}
        title="Whiteout / Cover Content"
      >
        <Eraser className="w-4 h-4" />
      </button>

      {/* Permanent Redact */}
      <button
        onClick={() => selectTool('redact')}
        className={railBtnClass(toolMode === 'redact')}
        title="Permanent Redact (Censor text or areas on export)"
      >
        <EyeOff className="w-4 h-4" />
      </button>

      {/* Highlight */}
      <button
        onClick={() => selectTool('highlight')}
        className={railBtnClass(toolMode === 'highlight')}
        title="Highlight Marker"
      >
        <Highlighter className="w-4 h-4" />
      </button>

      {/* Draw */}
      <button
        onClick={() => selectTool('draw')}
        className={railBtnClass(toolMode === 'draw')}
        title="Freehand Pen"
      >
        <PenTool className="w-4 h-4" />
      </button>

      {/* Shapes Flyout */}
      <div className="relative">
        <button
          onClick={() => {
            setToolMode('shape');
            setOpenFlyout(openFlyout === 'shapes' ? null : 'shapes');
          }}
          className={railBtnClass(toolMode === 'shape')}
          title="Shapes & Arrows"
        >
          {shapeType === 'rect' ? (
            <Square className="w-4 h-4" />
          ) : shapeType === 'circle' ? (
            <Circle className="w-4 h-4" />
          ) : shapeType === 'arrow' ? (
            <ArrowUpRight className="w-4 h-4" />
          ) : (
            <Minus className="w-4 h-4" />
          )}
        </button>

        {openFlyout === 'shapes' && (
          <div className="absolute left-full top-0 ml-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-1.5 flex flex-col gap-0.5 w-40 z-50">
            <span className="px-2 py-1 text-[11px] font-semibold text-zinc-400">
              Insert Shape
            </span>
            {[
              { id: 'rect', label: 'Rectangle', icon: Square },
              { id: 'circle', label: 'Circle / Oval', icon: Circle },
              { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
              { id: 'line', label: 'Straight Line', icon: Minus },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    setShapeType(s.id as ShapeType);
                    setToolMode('shape');
                    setOpenFlyout(null);
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg text-left transition-colors ${
                    shapeType === s.id
                      ? 'bg-[#e8f1fb] dark:bg-[#123b70]/40 text-[#1769bb] dark:text-[#7ca8dc] font-medium'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {s.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Note */}
      <button
        onClick={() => selectTool('note')}
        className={railBtnClass(toolMode === 'note')}
        title="Add Sticky Note Comment"
      >
        <MessageSquarePlus className="w-4 h-4" />
      </button>

      <div className="w-6 h-px bg-zinc-200 dark:bg-zinc-800 my-1" />

      {/* Quick Form Fill Symbols */}
      <div className="relative">
        <button
          onClick={() => setOpenFlyout(openFlyout === 'fill' ? null : 'fill')}
          className={railBtnClass(openFlyout === 'fill')}
          title="Fill Form Symbols (✓, ✕, ●, Date)"
        >
          <CheckSquare className="w-4 h-4" />
        </button>

        {openFlyout === 'fill' && (
          <div className="absolute left-full top-0 ml-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-1.5 flex flex-col gap-0.5 w-44 z-50">
            <span className="px-2 py-1 text-[11px] font-semibold text-zinc-400">
              Form Fill Symbols
            </span>
            {[
              { label: '✓  Checkmark', val: '✓' },
              { label: '✕  Cross Mark', val: '✕' },
              { label: '●  Filled Dot', val: '●' },
              {
                label: 'Today’s Date',
                val: new Date().toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                }),
              },
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => {
                  onAddQuickSymbol(item.val);
                  setOpenFlyout(null);
                }}
                className="px-2.5 py-1.5 text-xs text-left rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Insert Image */}
      <button
        onClick={() => {
          setOpenFlyout(null);
          imageInputRef.current?.click();
        }}
        className={railBtnClass(false)}
        title="Insert Image or Logo"
      >
        <ImageIcon className="w-4 h-4" />
      </button>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleImageFile}
        className="hidden"
      />

      {/* Handwritten / Visual Signature */}
      <button
        onClick={() => {
          setOpenFlyout(null);
          onOpenSignatureModal();
        }}
        className={railBtnClass(false)}
        title="Add Handwritten or Typed Signature"
      >
        <FileSignature className="w-4 h-4" />
      </button>

      {/* Cryptographic Digital Signature */}
      {onOpenDigitalSignatureModal && (
        <button
          onClick={() => {
            setOpenFlyout(null);
            onOpenDigitalSignatureModal();
          }}
          className={railBtnClass(false, true)}
          title="Digital Signature Certificate (ECDSA P-256)"
        >
          <ShieldCheck className="w-4 h-4" />
        </button>
      )}

      {/* Scan from Scanner */}
      {onOpenScanModal && (
        <button
          onClick={() => {
            setOpenFlyout(null);
            onOpenScanModal();
          }}
          className={railBtnClass(false)}
          title="Scan Directly from Scanner or Camera"
        >
          <ScanLine className="w-4 h-4" />
        </button>
      )}

      {/* Secondary PDF Overlay */}
      <button
        onClick={() => {
          setOpenFlyout(null);
          onOpenOverlayModal();
        }}
        className={railBtnClass(toolMode === 'overlay')}
        title="Overlay Secondary PDF (Letterhead / Signature PDF)"
      >
        <Layers className="w-4 h-4" />
      </button>

      {/* Document Review & Approval */}
      {onOpenReviewModal && (
        <button
          onClick={() => {
            setOpenFlyout(null);
            onOpenReviewModal('approved');
          }}
          className={railBtnClass(false, true)}
          title="Approve, Review or Reject Document"
        >
          <ClipboardCheck className="w-4 h-4" />
        </button>
      )}

      {/* Stamp Flyout */}
      <div className="relative">
        <button
          onClick={() => setOpenFlyout(openFlyout === 'stamps' ? null : 'stamps')}
          className={railBtnClass(openFlyout === 'stamps')}
          title="Insert Stamp"
        >
          <Stamp className="w-4 h-4" />
        </button>

        {openFlyout === 'stamps' && (
          <div className="absolute left-full bottom-0 ml-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-2 flex flex-col gap-1 w-48 z-50">
            <span className="px-2 py-0.5 text-[11px] font-semibold text-zinc-400">
              Document Stamps
            </span>
            {[
              { text: 'APPROVED', color: '#16a34a' },
              { text: 'UNDER REVIEW', color: '#1769bb' },
              { text: 'CHANGES REQUESTED', color: '#ea580c' },
              { text: 'REJECTED', color: '#dc2626' },
              { text: 'CONFIDENTIAL', color: '#dc2626' },
              { text: 'DRAFT', color: '#64748b' },
              { text: 'PAID', color: '#2563eb' },
              { text: 'VOID', color: '#9333ea' },
              { text: 'URGENT', color: '#ea580c' },
            ].map((st) => (
              <button
                key={st.text}
                onClick={() => {
                  onAddStamp(st.text, st.color);
                  setOpenFlyout(null);
                }}
                className="px-2.5 py-1.5 text-xs font-bold rounded-lg text-left tracking-wider hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                style={{ color: st.color }}
              >
                {st.text}
              </button>
            ))}
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-1.5 mt-1 flex gap-1">
              <input
                type="text"
                value={customStampText}
                onChange={(e) => setCustomStampText(e.target.value)}
                placeholder="Custom stamp..."
                className="flex-1 min-w-0 px-2 py-1 text-xs border border-zinc-300 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white focus:outline-none"
              />
              <button
                onClick={() => {
                  if (customStampText.trim()) {
                    onAddStamp(customStampText.trim().toUpperCase(), '#dc2626');
                    setCustomStampText('');
                    setOpenFlyout(null);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-[#1769bb] text-white rounded-md hover:bg-[#125599]"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom: Inspector Toggle */}
      <div className="mt-auto pt-2 border-t border-zinc-200 dark:border-zinc-800">
        <button
          onClick={onToggleInspector}
          className={railBtnClass(isInspectorOpen)}
          title="Toggle Properties Inspector"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
