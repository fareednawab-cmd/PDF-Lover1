import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  FileSpreadsheet,
  Download,
  Check,
  Eye,
  Plus,
  Trash2,
  Copy,
  FileType2,
  Sparkles,
  Lock,
  EyeOff,
  ShieldCheck,
  Presentation,
  FileCode2,
  FileUp,
  ClipboardCheck,
} from 'lucide-react';
import { DocumentState, ExtractedTable } from '../types/pdf';
import { WordConverter } from '../lib/converters/wordConverter';
import { ExcelConverter } from '../lib/converters/excelConverter';
import { PptConverter } from '../lib/converters/pptConverter';
import { PdfExports } from '../lib/converters/pdfExports';
import { PdfEngine } from '../lib/pdfEngine';
import { downloadBlob, downloadUint8Array } from '../lib/downloadHelper';
import { REVIEW_DECISION_META } from './ReviewModal';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  docState: DocumentState;
  activePage: number;
  initialTab?: 'word' | 'excel' | 'pptx' | 'pdf' | 'text' | 'image';
  onOpenProtect?: () => void;
  onOpenConvertToPdf?: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  docState,
  activePage,
  initialTab = 'word',
  onOpenProtect,
  onOpenConvertToPdf,
}) => {
  const [activeTab, setActiveTab] = useState<'word' | 'excel' | 'pptx' | 'pdf' | 'text' | 'image'>(initialTab);
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Word export options
  const [docTitle, setDocTitle] = useState(docState.fileName.replace(/\.pdf$/i, ''));
  const [author, setAuthor] = useState('PDF Lover User');
  const [preservePageBreaks, setPreservePageBreaks] = useState(true);

  // PowerPoint export options
  const [pptLayout, setPptLayout] = useState<'16x9' | '4x3'>('16x9');
  const [pptMode, setPptMode] = useState<'visual' | 'editable'>('visual');

  // Batch image ZIP progress
  const [imageZipProgress, setImageZipProgress] = useState<{ done: number; total: number } | null>(null);

  // Excel state: detected tables and interactive editor
  const [tables, setTables] = useState<ExtractedTable[]>([]);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [excelFormat, setExcelFormat] = useState<'xlsx' | 'csv'>('xlsx');

  // AI table extraction loading
  const [isAiExtracting, setIsAiExtracting] = useState(false);

  // Initialize detected tables and sync initial tab when modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      if (docState.extractedText.length > 0) {
        const detected = ExcelConverter.detectTablesFromBlocks(
          docState.extractedText,
          docState.numPages
        );
        setTables(detected);
        setDocTitle(docState.fileName.replace(/\.pdf$/i, ''));
      }
    }
  }, [isOpen, docState, initialTab]);

  if (!isOpen) return null;

  // Handle Word Export
  const handleExportWord = async () => {
    try {
      setIsExporting(true);
      const blob = await WordConverter.convertPdfToDocx(
        docState.extractedText,
        docState.numPages,
        {
          title: docTitle,
          author,
          preservePageBreaks,
        }
      );
      const outputName = `${docTitle || 'document'}.docx`;
      downloadBlob(blob, outputName);
      setExportSuccess(`Word document "${outputName}" downloaded successfully!`);
      setTimeout(() => setExportSuccess(null), 4000);
    } catch (err: any) {
      console.error('Word export error:', err);
      alert(`Word export failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Handle Excel Export
  const handleExportExcel = () => {
    try {
      setIsExporting(true);
      const blob = ExcelConverter.exportTablesToWorkbookBlob(tables, excelFormat);
      const outputName = `${docTitle || 'spreadsheet'}.${excelFormat}`;
      downloadBlob(blob, outputName);
      setExportSuccess(`Spreadsheet "${outputName}" downloaded successfully!`);
      setTimeout(() => setExportSuccess(null), 4000);
    } catch (err: any) {
      console.error('Excel export error:', err);
      alert(`Excel export failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Handle PDF Export
  const handleExportPdf = async () => {
    if (!docState.fileBytes) return;
    try {
      setIsExporting(true);
      const updatedBytes = await PdfEngine.burnAndSavePdf(
        docState.fileBytes,
        docState.pages,
        docState.annotations,
        docState.watermark,
        docState.pageNumbers,
        docState.protection,
        docState.digitalSignatures,
        docState.review
      );
      const isEncrypted = Boolean(
        docState.protection?.enabled &&
          (docState.protection.userPassword || docState.protection.ownerPassword)
      );
      const outputName = `${docTitle || 'edited'}${isEncrypted ? '_protected' : '_modified'}.pdf`;
      downloadUint8Array(updatedBytes, outputName);
      setExportSuccess(
        isEncrypted
          ? `Encrypted PDF "${outputName}" downloaded!`
          : `Saved PDF "${outputName}" downloaded!`
      );
      setTimeout(() => setExportSuccess(null), 4000);
    } catch (err: any) {
      console.error('PDF burn error:', err);
      alert(`PDF save failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Handle PowerPoint (.pptx) Export
  const handleExportPptx = async () => {
    try {
      setIsExporting(true);
      setExportError(null);
      const blob = await PptConverter.convertPdfToPptx(
        docState.fileBytes,
        docState.pages,
        docState.extractedText,
        docState.fullTextByPage,
        {
          title: docTitle || 'Presentation',
          author,
          layout: pptLayout,
          mode: pptMode,
        }
      );
      const outputName = `${docTitle || 'presentation'}.pptx`;
      downloadBlob(blob, outputName);
      setExportSuccess(`PowerPoint presentation "${outputName}" downloaded successfully!`);
      setTimeout(() => setExportSuccess(null), 4000);
    } catch (err: any) {
      console.error('PPTX export error:', err);
      setExportError(`PowerPoint export failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Handle Image Export (works both from Editor canvas and Home portal via offscreen render)
  const handleExportImage = async (format: 'png' | 'jpeg') => {
    try {
      setIsExporting(true);
      setExportError(null);
      let targetCanvas = document.querySelector('canvas') as HTMLCanvasElement | null;
      if (!targetCanvas && docState.fileBytes) {
        targetCanvas = document.createElement('canvas');
        const pdfDoc = await PdfEngine.loadPdfJsDocument(docState.fileBytes);
        await PdfEngine.renderPageToCanvas(pdfDoc, activePage, targetCanvas, 2.0, 0);
      }
      if (!targetCanvas) {
        return;
      }
      const dataUrl = targetCanvas.toDataURL(`image/${format}`, 0.95);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${docTitle}_page_${activePage}.${format === 'jpeg' ? 'jpg' : 'png'}`;
      a.click();
      setExportSuccess(`Page ${activePage} exported as ${format.toUpperCase()}!`);
      setTimeout(() => setExportSuccess(null), 3000);
    } catch (err: any) {
      console.error('Image export failed:', err);
      setExportError(err?.message || 'Image export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  // Handle All Pages Image ZIP Export
  const handleExportAllImagesZip = async (format: 'png' | 'jpeg') => {
    try {
      setIsExporting(true);
      setExportError(null);
      setImageZipProgress({ done: 0, total: docState.pages.length });
      const zipBlob = await PdfExports.exportAllPagesToImagesZip(
        docState,
        format,
        (done, total) => setImageZipProgress({ done, total })
      );
      const outputName = `${docTitle || 'pages'}_${format === 'jpeg' ? 'jpg' : 'png'}_all.zip`;
      downloadBlob(zipBlob, outputName);
      setExportSuccess(`All ${docState.pages.length} pages exported to "${outputName}"!`);
      setTimeout(() => setExportSuccess(null), 4000);
    } catch (err: any) {
      console.error('Batch image ZIP export failed:', err);
      setExportError(err?.message || 'Failed to export all pages.');
    } finally {
      setIsExporting(false);
      setImageZipProgress(null);
    }
  };

  // AI-Assisted Smart Table Extraction
  const handleAiTableExtract = async () => {
    try {
      setIsAiExtracting(true);
      const fullText = Object.values(docState.fullTextByPage).join('\n\n');
      const res = await fetch('/api/ai/extract-tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contextText: fullText }),
      });
      const data = await res.json();
      if (data.tables && Array.isArray(data.tables) && data.tables.length > 0) {
        setTables(data.tables);
        setSelectedSheetIndex(0);
        setExportSuccess(`AI extracted ${data.tables.length} structured tables successfully!`);
        setTimeout(() => setExportSuccess(null), 4000);
      } else {
        alert('No distinct tables found via AI, preserving heuristic tables.');
      }
    } catch (err: any) {
      console.error('AI Table extract error:', err);
      alert(`AI table extraction error: ${err.message}`);
    } finally {
      setIsAiExtracting(false);
    }
  };

  // Table cell editing
  const handleCellChange = (rowIndex: number, colIndex: number, value: string) => {
    const updated = [...tables];
    const currentTable = updated[selectedSheetIndex];
    if (!currentTable) return;

    const parsedVal = ExcelConverter.parseCellValue(value);
    currentTable.rows[rowIndex][colIndex] = parsedVal;
    setTables(updated);
  };

  // Add Row to Table
  const handleAddRow = () => {
    const updated = [...tables];
    const currentTable = updated[selectedSheetIndex];
    if (!currentTable) return;

    const newRow = new Array(currentTable.headers.length).fill('');
    currentTable.rows.push(newRow);
    setTables(updated);
  };

  // Remove Row from Table
  const handleDeleteRow = (rowIndex: number) => {
    const updated = [...tables];
    const currentTable = updated[selectedSheetIndex];
    if (!currentTable) return;

    currentTable.rows.splice(rowIndex, 1);
    setTables(updated);
  };

  const currentTable = tables[selectedSheetIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Download className="w-5 h-5 text-blue-600" />
              Export & Convert Document
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Convert PDF to Word, Excel, PowerPoint, HTML, Images, or save edited PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenConvertToPdf && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConvertToPdf();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1769bb] dark:text-[#7ca8dc] bg-[#eef5fc] dark:bg-blue-950/40 hover:bg-[#dcebfa] rounded-lg transition-colors cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" />
                Convert Other Files → PDF
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 overflow-x-auto">
          {[
            { id: 'word', label: 'Word (.docx)', icon: FileText, desc: 'Editable Word Doc' },
            { id: 'excel', label: 'Excel (.xlsx)', icon: FileSpreadsheet, desc: 'Spreadsheet & Tables' },
            { id: 'pptx', label: 'PowerPoint (.pptx)', icon: Presentation, desc: 'Presentation Slides' },
            { id: 'pdf', label: 'Save PDF (.pdf)', icon: FileType2, desc: 'Burn All Edits' },
            { id: 'image', label: 'Images (PNG/JPG)', icon: Eye, desc: 'Page Snapshots' },
            { id: 'text', label: 'HTML / MD / Text', icon: FileCode2, desc: 'Web & Plain Text' },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-lg'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Success / Error Alert Banners */}
        {exportSuccess && (
          <div className="flex items-center gap-2 px-6 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{exportSuccess}</span>
          </div>
        )}
        {exportError && (
          <div className="flex items-center justify-between gap-2 px-6 py-2.5 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium">
            <span>{exportError}</span>
            <button type="button" onClick={() => setExportError(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Tab Content Area */}
        <div className="p-6 overflow-y-auto flex-1">
          {/* TAB 1: WORD (.DOCX) */}
          {activeTab === 'word' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Document Title
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Author / Creator
                  </label>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="pagebreaks"
                  checked={preservePageBreaks}
                  onChange={(e) => setPreservePageBreaks(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <label htmlFor="pagebreaks" className="text-xs text-slate-700 dark:text-slate-300 select-none">
                  Preserve original page break markers in Word document
                </label>
              </div>

              {/* Extraction Preview Card */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Document Structure Preview
                  </span>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{docState.numPages} Pages</span>
                    <span aria-hidden="true">·</span>
                    <span>{docState.extractedText.length} Text Blocks Extracted</span>
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto font-mono text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 whitespace-pre-wrap leading-relaxed">
                  {Object.entries(docState.fullTextByPage)
                    .map(([page, txt]) => `[Page ${page}]\n${txt.slice(0, 400)}${txt.length > 400 ? '...' : ''}`)
                    .join('\n\n') || 'No text extracted from PDF.'}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="text-xs text-slate-500">
                  Generates true native .docx format compatible with Microsoft Word, Google Docs & Apple Pages.
                </div>
                <button
                  onClick={handleExportWord}
                  disabled={isExporting}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isExporting ? 'Generating Word File...' : 'Download Word Document (.docx)'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: EXCEL (.XLSX) */}
          {activeTab === 'excel' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sheets Detected:
                  </span>
                  <div className="flex items-center gap-1">
                    {tables.map((t, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedSheetIndex(idx)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                          selectedSheetIndex === idx
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {t.sheetName || `Sheet ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleAiTableExtract}
                    disabled={isAiExtracting}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 rounded-lg border border-indigo-200 dark:border-indigo-800 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    {isAiExtracting ? 'AI Analyzing...' : 'AI Enhance Tables'}
                  </button>
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
                    <button
                      onClick={() => setExcelFormat('xlsx')}
                      className={`px-2 py-1 text-xs font-medium rounded ${
                        excelFormat === 'xlsx' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      .xlsx
                    </button>
                    <button
                      onClick={() => setExcelFormat('csv')}
                      className={`px-2 py-1 text-xs font-medium rounded ${
                        excelFormat === 'csv' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      .csv
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Interactive Table Editor */}
              {currentTable ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 sticky top-0 z-10">
                        <tr>
                          <th className="py-2 px-3 w-10 text-center font-mono text-slate-400">#</th>
                          {currentTable.headers.map((h, colIdx) => (
                            <th key={colIdx} className="py-2 px-3 font-semibold border-l border-slate-200 dark:border-slate-700">
                              {h || `Column ${colIdx + 1}`}
                            </th>
                          ))}
                          <th className="py-2 px-3 w-12 text-center border-l border-slate-200 dark:border-slate-700">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {currentTable.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="py-1.5 px-3 text-center font-mono text-slate-400 tabular-nums">
                              {rIdx + 1}
                            </td>
                            {currentTable.headers.map((_, cIdx) => (
                              <td key={cIdx} className="p-1 border-l border-slate-100 dark:border-slate-800">
                                <input
                                  type="text"
                                  value={row[cIdx] !== undefined ? String(row[cIdx]) : ''}
                                  onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                                  className="w-full px-2 py-1 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 border border-transparent focus:border-blue-500 rounded focus:outline-none tabular-nums"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-2 text-center border-l border-slate-100 dark:border-slate-800">
                              <button
                                onClick={() => handleDeleteRow(rIdx)}
                                className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                                title="Delete row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
                    <button
                      onClick={handleAddRow}
                      className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-blue-600 rounded transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Row
                    </button>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {currentTable.rows.length} rows · {currentTable.headers.length} columns
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs text-slate-500">No tables detected. Click "AI Enhance Tables" to analyze.</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <div className="text-xs text-slate-500">
                  Exports with numbers and formulas preserved for Excel, Google Sheets, or CSV analysis.
                </div>
                <button
                  onClick={handleExportExcel}
                  disabled={isExporting}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isExporting ? 'Generating Excel...' : `Download Excel (${excelFormat.toUpperCase()})`}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2B: POWERPOINT (.PPTX) */}
          {activeTab === 'pptx' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Presentation Title
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Slide Aspect Ratio
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPptLayout('16x9')}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        pptLayout === '16x9'
                          ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/40 text-[#123b70] dark:text-blue-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      16:9 Widescreen
                    </button>
                    <button
                      type="button"
                      onClick={() => setPptLayout('4x3')}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        pptLayout === '4x3'
                          ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/40 text-[#123b70] dark:text-blue-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      4:3 Classic
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPptMode('visual')}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    pptMode === 'visual'
                      ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/35 ring-1 ring-[#1769bb]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    High-Fidelity Visual Slides + Speaker Notes
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Preserves exact PDF charts, tables, and graphics on every slide while embedding extracted text in PowerPoint speaker notes.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPptMode('editable')}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    pptMode === 'editable'
                      ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/35 ring-1 ring-[#1769bb]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Editable Native Text Slides
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Converts PDF text lines into individually editable PowerPoint text boxes positioned proportionally across each slide.
                  </p>
                </button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  Will generate <strong className="font-mono">{docState.pages.length}</strong> PowerPoint slide{docState.pages.length > 1 ? 's' : ''} (.pptx)
                </span>
                <span className="font-mono text-slate-400">
                  {pptLayout === '16x9' ? '10 × 5.625 in' : '10 × 7.5 in'}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="text-xs text-slate-500">
                  Opens cleanly in Microsoft PowerPoint, Google Slides, and Apple Keynote.
                </div>
                <button
                  type="button"
                  onClick={handleExportPptx}
                  disabled={isExporting}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isExporting ? 'Building PowerPoint...' : 'Download PowerPoint (.pptx)'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: SAVE PDF (.PDF) */}
          {activeTab === 'pdf' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 space-y-3">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Modifications Ready to Burn into PDF
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <span className="block text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                      {docState.pages.length}
                    </span>
                    <span className="text-[11px] text-slate-500">Total Pages</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <span className="block text-xl font-bold text-blue-600 font-mono tabular-nums">
                      {docState.annotations.filter((a) => a.type === 'text').length}
                    </span>
                    <span className="text-[11px] text-slate-500">Text Inserts</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <span className="block text-xl font-bold text-red-600 font-mono tabular-nums">
                      {docState.annotations.filter((a) => a.type === 'redact').length}
                    </span>
                    <span className="text-[11px] text-slate-500">Redactions</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <span className="block text-xl font-bold text-purple-600 font-mono tabular-nums">
                      {docState.annotations.length}
                    </span>
                    <span className="text-[11px] text-slate-500">Total Annotations</span>
                  </div>
                </div>
              </div>

              {docState.annotations.some((a) => a.type === 'redact') && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30">
                  <EyeOff className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                    <span className="font-semibold">Permanent Privacy Redaction Active:</span>{' '}
                    Pages containing redaction boxes will have underlying text layers and graphics permanently stripped in the exported PDF so censored content cannot be copied, selected, or searched.
                  </div>
                </div>
              )}

              {(docState.digitalSignatures?.length || 0) > 0 && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc]/70 dark:bg-blue-950/30">
                  <ShieldCheck className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] shrink-0 mt-0.5" />
                  <div className="text-xs text-[#123b70] dark:text-blue-200 leading-relaxed">
                    <span className="font-semibold">
                      {docState.digitalSignatures?.length} Digital Signature Certificate
                      {(docState.digitalSignatures?.length || 0) > 1 ? 's' : ''} Attached:
                    </span>{' '}
                    ECDSA P-256 + SHA-256 certificate metadata and visible signature blocks will be embedded in the exported PDF.
                  </div>
                </div>
              )}

              {docState.review && docState.review.status !== 'pending' && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <ClipboardCheck className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <span className="font-semibold">
                      Review Status: {REVIEW_DECISION_META[docState.review.status].label}
                    </span>{' '}
                    ({docState.review.decisions.length} recorded decision
                    {docState.review.decisions.length > 1 ? 's' : ''}) — review audit trail will be attached inside the saved PDF.
                  </div>
                </div>
              )}

              {/* Password Protection Status */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="flex items-center gap-2.5">
                  <Lock
                    className={`w-4 h-4 ${
                      docState.protection?.enabled
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {docState.protection?.enabled
                        ? 'Password Protection Enabled'
                        : 'Password Protection'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {docState.protection?.enabled
                        ? '128-bit RC4 encryption and permissions will be applied on download.'
                        : 'Optional: require a password or restrict printing & copying.'}
                    </p>
                  </div>
                </div>
                {onOpenProtect && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProtect();
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-[#1769bb] dark:text-[#7ca8dc] bg-[#eef5fc] dark:bg-blue-950/40 hover:bg-[#dcebfa] rounded-lg transition-colors cursor-pointer"
                  >
                    {docState.protection?.enabled ? 'Edit Password' : 'Set Password'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="text-xs text-slate-500">
                  Creates a standard PDF with all text boxes, whiteout redactions, shapes, and signatures flattened into vectors.
                </div>
                <button
                  onClick={handleExportPdf}
                  disabled={isExporting}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isExporting
                    ? 'Saving Document...'
                    : docState.protection?.enabled
                    ? 'Download Encrypted PDF (.pdf)'
                    : 'Download Edited PDF (.pdf)'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: IMAGES */}
          {activeTab === 'image' && (
            <div className="space-y-6">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                  Current Page Snapshot (Page {activePage})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportImage('png')}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left transition-all bg-white dark:bg-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    <span className="block font-semibold text-sm text-slate-900 dark:text-white mb-1">
                      Export Page {activePage} as PNG
                    </span>
                    <span className="text-xs text-slate-500">Lossless crisp quality for diagrams & text</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportImage('jpeg')}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left transition-all bg-white dark:bg-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    <span className="block font-semibold text-sm text-slate-900 dark:text-white mb-1">
                      Export Page {activePage} as JPG
                    </span>
                    <span className="text-xs text-slate-500">Compact file size for web & email attachments</span>
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Batch Export All {docState.pages.length} Page{docState.pages.length > 1 ? 's' : ''} (.zip)
                  </h4>
                  {imageZipProgress && (
                    <span className="text-[11px] font-mono text-[#1769bb] dark:text-[#7ca8dc]">
                      Rendering {imageZipProgress.done}/{imageZipProgress.total}...
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportAllImagesZip('png')}
                    className="p-4 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc]/60 dark:bg-blue-950/25 hover:border-[#1769bb] text-left transition-all cursor-pointer disabled:opacity-50"
                  >
                    <span className="block font-semibold text-sm text-[#123b70] dark:text-blue-200 mb-1">
                      All Pages as PNG Bundle (.zip)
                    </span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Downloads every page as lossless high-res PNG inside a single ZIP
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportAllImagesZip('jpeg')}
                    className="p-4 rounded-xl border border-[#d6e0ec] dark:border-blue-900/60 bg-[#eef5fc]/60 dark:bg-blue-950/25 hover:border-[#1769bb] text-left transition-all cursor-pointer disabled:opacity-50"
                  >
                    <span className="block font-semibold text-sm text-[#123b70] dark:text-blue-200 mb-1">
                      All Pages as JPG Bundle (.zip)
                    </span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Downloads every page as lightweight JPG inside a single ZIP
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: HTML / MARKDOWN / TEXT / JSON */}
          {activeTab === 'text' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Export Document Text, Webpage (HTML), Markdown, or JSON
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const blob = PdfExports.exportPdfToHtmlBlob(docState);
                      downloadBlob(blob, `${docTitle || 'document'}.html`);
                      setExportSuccess(`Exported "${docTitle || 'document'}.html"!`);
                      setTimeout(() => setExportSuccess(null), 3000);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .html
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = PdfExports.exportPdfToTextBlob(docState, 'md');
                      downloadBlob(blob, `${docTitle || 'document'}.md`);
                      setExportSuccess(`Exported "${docTitle || 'document'}.md"!`);
                      setTimeout(() => setExportSuccess(null), 3000);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .md
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = PdfExports.exportPdfToTextBlob(docState, 'txt');
                      downloadBlob(blob, `${docTitle || 'document'}.txt`);
                      setExportSuccess(`Exported "${docTitle || 'document'}.txt"!`);
                      setTimeout(() => setExportSuccess(null), 3000);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .txt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = PdfExports.exportPdfToTextBlob(docState, 'json');
                      downloadBlob(blob, `${docTitle || 'document'}.json`);
                      setExportSuccess(`Exported "${docTitle || 'document'}.json"!`);
                      setTimeout(() => setExportSuccess(null), 3000);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .json
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const full = Object.entries(docState.fullTextByPage)
                        .map(([p, t]) => `## Page ${p}\n\n${t}`)
                        .join('\n\n---\n\n');
                      navigator.clipboard.writeText(full);
                      setExportSuccess('Copied Markdown to clipboard!');
                      setTimeout(() => setExportSuccess(null), 3000);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                value={Object.entries(docState.fullTextByPage)
                  .map(([p, t]) => `## Page ${p}\n\n${t}`)
                  .join('\n\n---\n\n')}
                className="w-full h-64 p-3 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none resize-none leading-relaxed"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
