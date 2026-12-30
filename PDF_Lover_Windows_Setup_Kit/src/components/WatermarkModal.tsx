import React, { useState, useEffect } from 'react';
import { X, Droplets, Hash, Check, Trash2 } from 'lucide-react';
import { WatermarkConfig, PageNumberConfig } from '../types/pdf';

interface WatermarkModalProps {
  isOpen: boolean;
  onClose: () => void;
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
  onApply: (watermark: WatermarkConfig, pageNumbers: PageNumberConfig) => void;
}

export const WatermarkModal: React.FC<WatermarkModalProps> = ({
  isOpen,
  onClose,
  watermark,
  pageNumbers,
  onApply,
}) => {
  const [tab, setTab] = useState<'watermark' | 'pageNumbers'>('watermark');
  const [wm, setWm] = useState<WatermarkConfig>(watermark);
  const [pn, setPn] = useState<PageNumberConfig>(pageNumbers);

  useEffect(() => {
    if (isOpen) {
      setWm(watermark);
      setPn(pageNumbers);
    }
  }, [isOpen, watermark, pageNumbers]);

  if (!isOpen) return null;

  const handleSave = () => {
    onApply(wm, pn);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Watermark & Page Numbers
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Apply document-wide stamps or page numbering across every page
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 p-2 mx-6 mt-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            onClick={() => setTab('watermark')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-all ${
              tab === 'watermark'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            Watermark
          </button>
          <button
            onClick={() => setTab('pageNumbers')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-all ${
              tab === 'pageNumbers'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Hash className="w-3.5 h-3.5" />
            Page Numbers
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {tab === 'watermark' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Enable Document Watermark
                </label>
                <input
                  type="checkbox"
                  checked={wm.enabled}
                  onChange={(e) => setWm({ ...wm, enabled: e.target.checked })}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Watermark Text
                </label>
                <input
                  type="text"
                  value={wm.text}
                  onChange={(e) => setWm({ ...wm, text: e.target.value, enabled: true })}
                  placeholder="e.g. CONFIDENTIAL, DRAFT, DO NOT COPY"
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['CONFIDENTIAL', 'DRAFT', 'APPROVED', 'INTERNAL ONLY', 'COPY'].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setWm({ ...wm, text: preset, enabled: true })}
                      className="px-2 py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Opacity ({Math.round(wm.opacity * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0.05"
                    max="0.7"
                    step="0.05"
                    value={wm.opacity}
                    onChange={(e) => setWm({ ...wm, opacity: parseFloat(e.target.value), enabled: true })}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Font Size ({wm.fontSize}px)
                  </label>
                  <input
                    type="range"
                    min="24"
                    max="96"
                    step="4"
                    value={wm.fontSize}
                    onChange={(e) => setWm({ ...wm, fontSize: parseInt(e.target.value, 10), enabled: true })}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Color
                </span>
                <div className="flex items-center gap-2">
                  {['#64748b', '#dc2626', '#2563eb', '#0f172a', '#d97706'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setWm({ ...wm, color: c, enabled: true })}
                      className={`w-6 h-6 rounded-full border ${
                        wm.color === c ? 'ring-2 ring-blue-500 ring-offset-2' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'pageNumbers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Show Page Numbers on All Pages
                </label>
                <input
                  type="checkbox"
                  checked={pn.enabled}
                  onChange={(e) => setPn({ ...pn, enabled: e.target.checked })}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Position
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'bottom-center', label: 'Bottom Center' },
                    { id: 'bottom-right', label: 'Bottom Right' },
                    { id: 'bottom-left', label: 'Bottom Left' },
                    { id: 'top-right', label: 'Top Right' },
                  ].map((pos) => (
                    <button
                      key={pos.id}
                      onClick={() => setPn({ ...pn, position: pos.id as any, enabled: true })}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                        pn.position === pos.id
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'number', label: '1, 2, 3' },
                    { id: 'page-n', label: 'Page 1' },
                    { id: 'page-n-of-total', label: 'Page 1 of 5' },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      onClick={() => setPn({ ...pn, format: fmt.id as any, enabled: true })}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-center transition-colors ${
                        pn.format === fmt.id
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => {
              onApply(
                { ...wm, enabled: false },
                { ...pn, enabled: false }
              );
              onClose();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove All
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Apply Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
