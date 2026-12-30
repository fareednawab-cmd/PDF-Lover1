import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  DocumentState,
  ToolMode,
  ShapeType,
  ReadingMode,
  Annotation,
  PageInfo,
  ExtractedTextBlock,
  WatermarkConfig,
  PageNumberConfig,
  PdfProtectionConfig,
  DigitalSignatureRecord,
  ReviewStatus,
  ReviewDecisionEntry,
  DocumentReviewState,
} from './types/pdf';
import { SAMPLE_DOCS, SampleDoc } from './lib/samplePdfs';
import { PdfEngine } from './lib/pdfEngine';
import { OcrEngine } from './lib/ocrEngine';
import { findGlobalSearchMatches } from './lib/searchUtils';
import { downloadUint8Array } from './lib/downloadHelper';
import { HomePortal, HomeToolId } from './components/HomePortal';
import { Header } from './components/Header';
import { LeftToolRail } from './components/LeftToolRail';
import { ThumbnailSidebar } from './components/ThumbnailSidebar';
import { PdfViewer } from './components/PdfViewer';
import { RightInspector } from './components/RightInspector';
import { BottomDock } from './components/BottomDock';
import { PageOrganizerGrid } from './components/PageOrganizerGrid';
import { ExportModal } from './components/ExportModal';
import { SignatureModal } from './components/SignatureModal';
import { AiAssistantModal } from './components/AiAssistantModal';
import { NewDocModal } from './components/NewDocModal';
import { WatermarkModal } from './components/WatermarkModal';
import { ProtectPdfModal } from './components/ProtectPdfModal';
import { OverlayPdfModal, OverlayPlacementPayload } from './components/OverlayPdfModal';
import { ScanDocumentModal } from './components/ScanDocumentModal';
import { AboutModal } from './components/AboutModal';
import { ConvertToPdfModal } from './components/ConvertToPdfModal';
import { ReviewModal, REVIEW_DECISION_META } from './components/ReviewModal';
import { WindowsSetupModal } from './components/WindowsSetupModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ConversionSourceCategory } from './lib/converters/toPdfConverter';
import { CheckCircle2 } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';

const DEFAULT_WATERMARK: WatermarkConfig = {
  enabled: false,
  text: 'CONFIDENTIAL',
  color: '#64748b',
  opacity: 0.2,
  fontSize: 54,
  rotation: -45,
};

const DEFAULT_PAGE_NUMBERS: PageNumberConfig = {
  enabled: false,
  position: 'bottom-center',
  format: 'page-n-of-total',
  color: '#475569',
  fontSize: 10,
};

const DEFAULT_PROTECTION: PdfProtectionConfig = {
  enabled: false,
  userPassword: '',
  ownerPassword: '',
  allowPrinting: true,
  allowCopying: true,
  allowModifying: true,
  allowAnnotating: true,
};

export default function App() {
  // Theme state (persisted manual choice with system fallback)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pdf-lover-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore storage errors
    }
    return (
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  const toggleDark = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pdf-lover-theme', next ? 'dark' : 'light');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Active workspace mode: 'home' | 'reader' | 'edit' | 'organize'
  const [activeView, setActiveView] = useState<'home' | 'reader' | 'edit' | 'organize'>('home');
  const [hasCustomFile, setHasCustomFile] = useState(false);

  // Document state
  const [docState, setDocState] = useState<DocumentState>({
    file: null,
    fileName: 'TechNova_Consulting_Invoice.pdf',
    fileBytes: null,
    numPages: 1,
    pages: [],
    annotations: [],
    digitalSignatures: [],
    extractedText: [],
    fullTextByPage: {},
    ocrPages: {},
    watermark: DEFAULT_WATERMARK,
    pageNumbers: DEFAULT_PAGE_NUMBERS,
    protection: DEFAULT_PROTECTION,
    review: { status: 'pending', decisions: [] },
  });

  // Undo / Redo history for annotations
  const [pastAnnotations, setPastAnnotations] = useState<Annotation[][]>([]);
  const [futureAnnotations, setFutureAnnotations] = useState<Annotation[][]>([]);

  const [pdfJsDoc, setPdfJsDoc] = useState<any>(null);
  const [activePage, setActivePage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1.0);
  const [readingMode, setReadingMode] = useState<ReadingMode>('default');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(true);

  // Active Tool & Selection state
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [shapeType, setShapeType] = useState<ShapeType>('rect');
  const [textColor, setTextColor] = useState<string>('#0f172a');
  const [fontSize, setFontSize] = useState<number>(14);
  const [fontFamily, setFontFamily] = useState<'Helvetica' | 'Times' | 'Courier'>('Helvetica');
  const [isBold, setIsBold] = useState<boolean>(false);
  const [isItalic, setIsItalic] = useState<boolean>(false);
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [whiteoutColor, setWhiteoutColor] = useState<string>('#ffffff');

  // Modals & Status
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<
    'word' | 'excel' | 'pptx' | 'pdf' | 'text' | 'image'
  >('word');
  const [isConvertToPdfOpen, setIsConvertToPdfOpen] = useState(false);
  const [convertInitialCategory, setConvertInitialCategory] =
    useState<ConversionSourceCategory>('auto');
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [signatureModalMode, setSignatureModalMode] = useState<'draw' | 'type' | 'upload' | 'digital'>('draw');
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isNewDocModalOpen, setIsNewDocModalOpen] = useState(false);
  const [isWatermarkModalOpen, setIsWatermarkModalOpen] = useState(false);
  const [isProtectModalOpen, setIsProtectModalOpen] = useState(false);
  const [isOverlayModalOpen, setIsOverlayModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isWindowsSetupOpen, setIsWindowsSetupOpen] = useState(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewInitialDecision, setReviewInitialDecision] =
    useState<Exclude<ReviewStatus, 'pending'>>('approved');
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [ocrRunningPages, setOcrRunningPages] = useState<Record<number, boolean>>({});
  const [isBatchOcrRunning, setIsBatchOcrRunning] = useState(false);
  const [batchOcrProgress, setBatchOcrProgress] = useState<{ done: number; total: number } | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [activeSearchMatchIndex, setActiveSearchMatchIndex] = useState(0);
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const homeMergeInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  }, []);

  // Load PDF Bytes into PdfJs and initialize DocumentState
  const loadPdfBytes = useCallback(
    async (
      bytes: Uint8Array,
      name: string,
      preserveAnnotations?: Annotation[],
      preserveWatermark?: WatermarkConfig,
      preservePageNumbers?: PageNumberConfig
    ) => {
      try {
        const pdf = await PdfEngine.loadPdfJsDocument(bytes);
        setPdfJsDoc(pdf);

        const { blocks, textByPage, pageSizes } = await PdfEngine.extractDocumentText(pdf);

        const pagesInfo: PageInfo[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const thumb = await PdfEngine.renderThumbnail(pdf, i);
          const sz = pageSizes[i] || { width: 612, height: 792 };
          pagesInfo.push({
            pageNumber: i,
            originalIndex: i - 1,
            rotation: 0,
            width: sz.width,
            height: sz.height,
            thumbnailUrl: thumb,
          });
        }

        setDocState((prev) => ({
          file: null,
          fileName: name,
          fileBytes: bytes,
          numPages: pdf.numPages,
          pages: pagesInfo,
          annotations: preserveAnnotations ?? [],
          digitalSignatures: preserveAnnotations ? prev.digitalSignatures ?? [] : [],
          extractedText: blocks,
          fullTextByPage: textByPage,
          ocrPages: {},
          watermark: preserveWatermark ?? prev.watermark ?? DEFAULT_WATERMARK,
          pageNumbers: preservePageNumbers ?? prev.pageNumbers ?? DEFAULT_PAGE_NUMBERS,
          protection: preserveAnnotations ? prev.protection ?? DEFAULT_PROTECTION : DEFAULT_PROTECTION,
          review: preserveAnnotations
            ? prev.review ?? { status: 'pending', decisions: [] }
            : { status: 'pending', decisions: [] },
        }));

        if (!preserveAnnotations) {
          setPastAnnotations([]);
          setFutureAnnotations([]);
          setSelectedAnnotationId(null);
          setActivePage(1);
          setGlobalSearchQuery('');
          setActiveSearchMatchIndex(0);
        }

        const emptyPages: number[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          if (!textByPage[i]?.trim() && !blocks.some((b) => b.pageNumber === i && b.text.trim())) {
            emptyPages.push(i);
          }
        }
        return { pdf, pagesInfo, emptyPages };
      } catch (err) {
        console.error('Failed to load PDF bytes:', err);
        showToast('Unable to read PDF file. Please try another document.');
        return null;
      }
    },
    [showToast]
  );

  // Register PWA offline Service Worker + Windows Desktop / File Handler integration
  useEffect(() => {
    try {
      registerSW({ immediate: true });
    } catch {
      // ignore registration issues in restricted environments
    }

    const openDesktopPath = async (filePath: string) => {
      if (!window.pdfLoverDesktop) return;
      try {
        const res = await window.pdfLoverDesktop.readLocalFile(filePath);
        if (res && res.bytes) {
          await loadPdfBytes(
            new Uint8Array(res.bytes),
            res.fileName,
            undefined,
            DEFAULT_WATERMARK,
            DEFAULT_PAGE_NUMBERS
          );
          setHasCustomFile(true);
          setActiveView('edit');
          setIsInspectorOpen(true);
          showToast(`Opened "${res.fileName}"`);
        }
      } catch (err) {
        console.error('Failed to open desktop PDF path:', err);
      }
    };

    let unsubscribeOpenFile: (() => void) | undefined;
    if (window.pdfLoverDesktop?.isDesktop) {
      void window.pdfLoverDesktop.getPendingFile().then((pending) => {
        if (pending) void openDesktopPath(pending);
      });
      unsubscribeOpenFile = window.pdfLoverDesktop.onOpenFile((filePath) => {
        void openDesktopPath(filePath);
      });
    }

    if (typeof window !== 'undefined' && window.launchQueue?.setConsumer) {
      window.launchQueue.setConsumer(async (launchParams) => {
        const firstHandle = launchParams.files?.[0];
        if (!firstHandle) return;
        try {
          const file = await firstHandle.getFile();
          const buf = new Uint8Array(await file.arrayBuffer());
          await loadPdfBytes(buf, file.name, undefined, DEFAULT_WATERMARK, DEFAULT_PAGE_NUMBERS);
          setHasCustomFile(true);
          setActiveView('edit');
          setIsInspectorOpen(true);
          showToast(`Opened "${file.name}"`);
        } catch (err) {
          console.error('LaunchQueue file error:', err);
        }
      });
    }

    return () => {
      unsubscribeOpenFile?.();
    };
  }, [loadPdfBytes, showToast]);

  // Scanned pages currently lacking an extracted or OCR'd text layer
  const scannedPageNumbers = useMemo(() => {
    const missing: number[] = [];
    for (let i = 1; i <= docState.numPages; i++) {
      const hasFull = Boolean(docState.fullTextByPage[i]?.trim());
      const hasBlock = docState.extractedText.some((b) => b.pageNumber === i && b.text.trim());
      const isOcred = Boolean(docState.ocrPages?.[i]);
      if (!hasFull && !hasBlock && !isOcred) {
        missing.push(i);
      }
    }
    return missing;
  }, [docState.numPages, docState.fullTextByPage, docState.extractedText, docState.ocrPages]);

  // Global multi-page search (scans native PDF text + OCR layers)
  const { matches: globalSearchMatches, countByPage: matchCountByPage } = useMemo(
    () =>
      findGlobalSearchMatches(
        globalSearchQuery,
        docState.pages,
        docState.extractedText,
        docState.fullTextByPage,
        docState.ocrPages
      ),
    [
      globalSearchQuery,
      docState.pages,
      docState.extractedText,
      docState.fullTextByPage,
      docState.ocrPages,
    ]
  );

  const safeActiveMatchIndex =
    globalSearchMatches.length > 0
      ? Math.min(activeSearchMatchIndex, globalSearchMatches.length - 1)
      : 0;

  const handleGlobalSearchQueryChange = useCallback(
    (q: string) => {
      setGlobalSearchQuery(q);
      if (!q.trim()) {
        setActiveSearchMatchIndex(0);
        return;
      }
      const nextResult = findGlobalSearchMatches(
        q,
        docState.pages,
        docState.extractedText,
        docState.fullTextByPage,
        docState.ocrPages
      );
      if (nextResult.matches.length === 0) {
        setActiveSearchMatchIndex(0);
        return;
      }
      const onCurrentPage = nextResult.matches.find((m) => m.pageNumber === activePage);
      if (onCurrentPage) {
        setActiveSearchMatchIndex(onCurrentPage.index);
      } else {
        setActiveSearchMatchIndex(0);
        setActivePage(nextResult.matches[0].pageNumber);
      }
    },
    [docState.pages, docState.extractedText, docState.fullTextByPage, docState.ocrPages, activePage]
  );

  const handleSelectSearchMatch = useCallback(
    (matchIndex: number) => {
      const target = globalSearchMatches[matchIndex];
      if (!target) return;
      setActiveSearchMatchIndex(matchIndex);
      setActivePage(target.pageNumber);
    },
    [globalSearchMatches]
  );

  const handleNextSearchMatch = useCallback(() => {
    if (globalSearchMatches.length === 0) return;
    const nextIdx = (safeActiveMatchIndex + 1) % globalSearchMatches.length;
    handleSelectSearchMatch(nextIdx);
  }, [globalSearchMatches.length, safeActiveMatchIndex, handleSelectSearchMatch]);

  const handlePrevSearchMatch = useCallback(() => {
    if (globalSearchMatches.length === 0) return;
    const prevIdx =
      (safeActiveMatchIndex - 1 + globalSearchMatches.length) % globalSearchMatches.length;
    handleSelectSearchMatch(prevIdx);
  }, [globalSearchMatches.length, safeActiveMatchIndex, handleSelectSearchMatch]);

  const handleOpenGlobalSearch = useCallback(() => {
    if (activeView === 'organize') {
      setActiveView('reader');
    }
    setIsGlobalSearchOpen(true);
    setSearchFocusTrigger((n) => n + 1);
  }, [activeView]);

  // Run server-side OCR on a single PDF page
  const runOcrForPage = useCallback(
    async (
      pageNumber: number,
      docOverride?: any,
      pagesOverride?: PageInfo[]
    ): Promise<{ fullText: string; blocks: ExtractedTextBlock[] } | null> => {
      const targetDoc = docOverride || pdfJsDoc;
      if (!targetDoc) return null;
      if (ocrRunningPages[pageNumber]) return null;

      setOcrRunningPages((prev) => ({ ...prev, [pageNumber]: true }));
      try {
        const pageList = pagesOverride || docState.pages;
        const pageInfo = pageList.find((p) => p.pageNumber === pageNumber);
        const sourcePage = pageInfo ? pageInfo.originalIndex + 1 : pageNumber;
        const rawResult = await OcrEngine.ocrPdfPage(
          targetDoc,
          sourcePage,
          pageInfo?.rotation || 0
        );
        const result = {
          fullText: rawResult.fullText,
          blocks: rawResult.blocks.map((b) => ({ ...b, pageNumber })),
        };

        setDocState((prev) => {
          const withoutOldPageBlocks = prev.extractedText.filter(
            (b) => b.pageNumber !== pageNumber
          );
          return {
            ...prev,
            extractedText: [...withoutOldPageBlocks, ...result.blocks],
            fullTextByPage: {
              ...prev.fullTextByPage,
              [pageNumber]: result.fullText,
            },
            ocrPages: {
              ...(prev.ocrPages || {}),
              [pageNumber]: true,
            },
          };
        });

        if (result.fullText.trim()) {
          showToast(`OCR extracted text from Page ${pageNumber}`);
        } else {
          showToast(`No readable text detected on Page ${pageNumber}`);
        }
        return result;
      } catch (err: any) {
        console.error('OCR failed:', err);
        showToast(err?.message || `OCR failed for Page ${pageNumber}`);
        return null;
      } finally {
        setOcrRunningPages((prev) => {
          const next = { ...prev };
          delete next[pageNumber];
          return next;
        });
      }
    },
    [pdfJsDoc, ocrRunningPages, docState.pages, showToast]
  );

  // Batch OCR all scanned pages lacking a text layer
  const runOcrForAllScannedPages = useCallback(async () => {
    if (!pdfJsDoc || isBatchOcrRunning || scannedPageNumbers.length === 0) return;
    setIsBatchOcrRunning(true);
    setBatchOcrProgress({ done: 0, total: scannedPageNumbers.length });
    try {
      let done = 0;
      for (const pageNum of scannedPageNumbers) {
        await runOcrForPage(pageNum);
        done += 1;
        setBatchOcrProgress({ done, total: scannedPageNumbers.length });
      }
      showToast(`Completed OCR on ${scannedPageNumbers.length} scanned page(s)`);
    } finally {
      setIsBatchOcrRunning(false);
      setBatchOcrProgress(null);
    }
  }, [pdfJsDoc, isBatchOcrRunning, scannedPageNumbers, runOcrForPage, showToast]);

  // Initialize with sample invoice on startup
  useEffect(() => {
    async function init() {
      const defaultSample = SAMPLE_DOCS[0];
      const bytes = await defaultSample.generate();
      await loadPdfBytes(bytes, defaultSample.fileName);
    }
    init();
  }, [loadPdfBytes]);

  // History-tracked annotation updater
  const commitAnnotations = useCallback((updater: (prev: Annotation[]) => Annotation[]) => {
    setDocState((prev) => {
      const next = updater(prev.annotations);
      setPastAnnotations((p) => [...p.slice(-30), prev.annotations]);
      setFutureAnnotations([]);
      return { ...prev, annotations: next };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPastAnnotations((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setDocState((curr) => {
        setFutureAnnotations((f) => [curr.annotations, ...f]);
        return { ...curr, annotations: previous };
      });
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFutureAnnotations((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setDocState((curr) => {
        setPastAnnotations((p) => [...p, curr.annotations]);
        return { ...curr, annotations: next };
      });
      return future.slice(1);
    });
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && activeView !== 'home') {
        e.preventDefault();
        handleOpenGlobalSearch();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !isTyping) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleOpenGlobalSearch, activeView]);

  // Document loaders
  const handleSelectSample = async (sample: SampleDoc) => {
    const bytes = await sample.generate();
    const loaded = await loadPdfBytes(
      bytes,
      sample.fileName,
      undefined,
      DEFAULT_WATERMARK,
      DEFAULT_PAGE_NUMBERS
    );
    setHasCustomFile(true);
    if (loaded && loaded.emptyPages.includes(1)) {
      showToast(`Loaded "${sample.title}" — running OCR on scanned Page 1...`);
      void runOcrForPage(1, loaded.pdf, loaded.pagesInfo);
    } else {
      showToast(`Loaded "${sample.title}"`);
    }
  };

  const handleCreateBlank = async () => {
    const bytes = await PdfEngine.createBlankPdf(1);
    await loadPdfBytes(bytes, 'Untitled_Document.pdf', undefined, DEFAULT_WATERMARK, DEFAULT_PAGE_NUMBERS);
    setHasCustomFile(true);
    setActiveView('edit');
    setIsInspectorOpen(true);
    showToast('Created blank PDF document');
  };

  const handleUploadFile = async (file: File) => {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const loaded = await loadPdfBytes(
      bytes,
      file.name,
      undefined,
      DEFAULT_WATERMARK,
      DEFAULT_PAGE_NUMBERS
    );
    setHasCustomFile(true);
    if (loaded && loaded.emptyPages.includes(1)) {
      showToast(`Opened "${file.name}" — scanned page detected, running OCR...`);
      void runOcrForPage(1, loaded.pdf, loaded.pagesInfo);
    } else {
      showToast(`Opened "${file.name}"`);
    }
  };

  // Annotation handlers
  const handleAddAnnotation = (ann: Annotation) => {
    commitAnnotations((prev) => [...prev, ann]);
  };

  const handleAddAnnotationsBatch = (anns: Annotation[]) => {
    commitAnnotations((prev) => [...prev, ...anns]);
  };

  const handleUpdateAnnotation = (ann: Annotation) => {
    setDocState((prev) => ({
      ...prev,
      annotations: prev.annotations.map((a) => (a.id === ann.id ? ann : a)),
    }));
  };

  const handleDeleteAnnotation = (id: string) => {
    commitAnnotations((prev) => prev.filter((a) => a.id !== id));
    setDocState((prev) => ({
      ...prev,
      digitalSignatures: (prev.digitalSignatures || []).filter((d) => d.id !== id),
    }));
    if (selectedAnnotationId === id) {
      setSelectedAnnotationId(null);
    }
  };

  const handleDuplicateAnnotation = (ann: Annotation) => {
    const cloned = {
      ...ann,
      id: `${ann.type}_${Date.now()}`,
      ...(ann.type === 'overlay' ? { pdfBytes: new Uint8Array(ann.pdfBytes) } : {}),
      ...('x' in ann ? { x: Math.min(90, ann.x + 3), y: Math.min(90, ann.y + 3) } : {}),
    } as Annotation;
    handleAddAnnotation(cloned);
    setSelectedAnnotationId(cloned.id);
  };

  const openSignatureModal = useCallback(
    (mode: 'draw' | 'type' | 'upload' | 'digital' = 'draw') => {
      setSignatureModalMode(mode);
      setIsSignatureModalOpen(true);
    },
    []
  );

  // Signature placement
  const handleSaveSignature = (dataUrl: string) => {
    const sigAnn: Annotation = {
      id: `sig_${Date.now()}`,
      type: 'signature',
      pageNumber: activePage,
      x: 35,
      y: 55,
      width: 25,
      height: 10,
      dataUrl,
    };
    handleAddAnnotation(sigAnn);
    setSelectedAnnotationId(sigAnn.id);
    setToolMode('select');
    showToast('Signature placed — drag to move or resize corners');
  };

  // Cryptographic Digital Signature placement
  const handleSaveDigitalSignature = (payload: {
    record: DigitalSignatureRecord;
    placeVisibleStamp: boolean;
    visualMarkDataUrl?: string;
  }) => {
    const { record, placeVisibleStamp, visualMarkDataUrl } = payload;

    setDocState((prev) => ({
      ...prev,
      digitalSignatures: [...(prev.digitalSignatures || []), record],
    }));

    if (placeVisibleStamp) {
      const dsigAnn: Annotation = {
        id: record.id,
        type: 'digitalSignature',
        pageNumber: activePage,
        x: 28,
        y: 68,
        width: 42,
        height: 13,
        signerName: record.signerName,
        signerEmail: record.signerEmail,
        organization: record.organization,
        reason: record.reason,
        location: record.location,
        signedAt: record.signedAt,
        algorithm: record.algorithm,
        certificateFingerprint: record.certificateFingerprint,
        documentHash: record.documentHash,
        signatureValue: record.signatureValue,
        publicKeyJwk: record.publicKeyJwk,
        visualMarkDataUrl,
      };
      handleAddAnnotation(dsigAnn);
      setSelectedAnnotationId(dsigAnn.id);
      setToolMode('select');
      showToast(`Digitally signed by ${record.signerName} — drag certificate box to position`);
    } else {
      showToast(`Applied invisible ECDSA P-256 digital signature for ${record.signerName}`);
    }
  };

  // Build New PDF or Append Pages from Direct Scanner Studio
  const handleCompleteScan = async (payload: {
    pages: Array<{ dataUrl: string }>;
    mode: 'new' | 'append';
    pageSizeMode: 'letter' | 'a4' | 'fit';
    autoOcr: boolean;
  }) => {
    try {
      if (payload.mode === 'append' && docState.fileBytes) {
        const startPage = docState.pages.length + 1;
        const appendedBytes = await PdfEngine.appendImagesToPdf(
          docState.fileBytes,
          docState.pages,
          payload.pages,
          payload.pageSizeMode
        );
        const loaded = await loadPdfBytes(
          appendedBytes,
          docState.fileName,
          docState.annotations,
          docState.watermark,
          docState.pageNumbers
        );
        setActivePage(startPage);
        setActiveView('edit');
        setIsInspectorOpen(true);
        showToast(`Appended ${payload.pages.length} scanned page(s) to ${docState.fileName}`);

        if (payload.autoOcr && loaded) {
          for (let i = 0; i < payload.pages.length; i++) {
            await runOcrForPage(startPage + i, loaded.pdf, loaded.pagesInfo);
          }
        }
      } else {
        const bytes = await PdfEngine.createPdfFromImages(payload.pages, payload.pageSizeMode);
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const scannedName = `Scanned_Document_${stamp}.pdf`;
        const loaded = await loadPdfBytes(
          bytes,
          scannedName,
          undefined,
          DEFAULT_WATERMARK,
          DEFAULT_PAGE_NUMBERS
        );
        setHasCustomFile(true);
        setActiveView('edit');
        setIsInspectorOpen(true);
        showToast(`Created "${scannedName}" from ${payload.pages.length} scanned page(s)`);

        if (payload.autoOcr && loaded) {
          for (let p = 1; p <= payload.pages.length; p++) {
            await runOcrForPage(p, loaded.pdf, loaded.pagesInfo);
          }
        }
      }
    } catch (err) {
      console.error('Failed to process scanned pages:', err);
      showToast('Failed to build PDF from scanned pages.');
    }
  };

  // Secondary PDF Overlay placement across target pages
  const handlePlaceOverlay = (payload: OverlayPlacementPayload) => {
    const ts = Date.now();
    const isFull = payload.placementMode === 'full-page';
    const boxW = isFull ? 100 : 34;
    const boxH = isFull
      ? 100
      : Math.max(10, Math.min(60, Math.round((boxW / Math.max(0.25, payload.aspectRatio)) * (612 / 792))));
    const boxX = isFull ? 0 : 33;
    const boxY = isFull ? 0 : 60;

    const newOverlays: Annotation[] = payload.targetPages.map((pg, idx) => ({
      id: `overlay_${ts}_${pg}_${idx}`,
      type: 'overlay',
      pageNumber: pg,
      x: boxX,
      y: boxY,
      width: boxW,
      height: boxH,
      pdfBytes: new Uint8Array(payload.pdfBytes),
      sourceFileName: payload.sourceFileName,
      sourcePageNumber: payload.sourcePageNumber,
      sourcePageCount: payload.sourcePageCount,
      previewDataUrl: payload.previewDataUrl,
      opacity: payload.opacity,
    }));

    handleAddAnnotationsBatch(newOverlays);
    const firstOnActive = newOverlays.find((o) => o.pageNumber === activePage) || newOverlays[0];
    if (firstOnActive) {
      setActivePage(firstOnActive.pageNumber);
      setSelectedAnnotationId(firstOnActive.id);
    }
    setToolMode('select');
    showToast(
      `Placed "${payload.sourceFileName}" overlay on ${newOverlays.length} page${newOverlays.length > 1 ? 's' : ''}`
    );
  };

  // Stamp placement
  const handleAddStamp = (stampText: string, customColor?: string) => {
    const colors: Record<string, string> = {
      APPROVED: '#16a34a',
      'UNDER REVIEW': '#1769bb',
      'CHANGES REQUESTED': '#ea580c',
      REJECTED: '#dc2626',
      CONFIDENTIAL: '#dc2626',
      DRAFT: '#64748b',
      PAID: '#2563eb',
      VOID: '#9333ea',
      URGENT: '#ea580c',
    };
    const stampAnn: Annotation = {
      id: `stamp_${Date.now()}`,
      type: 'stamp',
      pageNumber: activePage,
      x: 38,
      y: 16,
      width: 24,
      height: 7,
      text: stampText,
      color: customColor || colors[stampText] || '#dc2626',
    };
    handleAddAnnotation(stampAnn);
    setSelectedAnnotationId(stampAnn.id);
    setToolMode('select');
  };

  // Document Review & Approval (Approve, In Review, Request Changes, Reject)
  const openReviewModal = useCallback(
    (decision: Exclude<ReviewStatus, 'pending'> = 'approved') => {
      setReviewInitialDecision(decision);
      setIsReviewModalOpen(true);
    },
    []
  );

  const handleSubmitReviewDecision = (payload: {
    decision: Exclude<ReviewStatus, 'pending'>;
    reviewerName: string;
    reviewerRole?: string;
    comment: string;
    stampOnPage: boolean;
  }) => {
    const meta = REVIEW_DECISION_META[payload.decision];
    const nowIso = new Date().toISOString();
    const dateLabel = nowIso.slice(0, 10);
    let stampAnnotationId: string | undefined;

    if (payload.stampOnPage) {
      const existingStampsOnPage = docState.annotations.filter(
        (a) => a.type === 'stamp' && a.pageNumber === activePage
      ).length;
      stampAnnotationId = `stamp_review_${Date.now()}`;
      const stampAnn: Annotation = {
        id: stampAnnotationId,
        type: 'stamp',
        pageNumber: activePage,
        x: 62,
        y: Math.min(82, 8 + existingStampsOnPage * 11),
        width: 30,
        height: 9,
        text: meta.stampLabel,
        subtitle: `${payload.reviewerName} · ${dateLabel}`,
        color: meta.color,
      };
      handleAddAnnotation(stampAnn);
      setSelectedAnnotationId(stampAnn.id);
      setToolMode('select');
    }

    const entry: ReviewDecisionEntry = {
      id: `rev_${Date.now()}`,
      decision: payload.decision,
      reviewerName: payload.reviewerName,
      reviewerRole: payload.reviewerRole,
      comment: payload.comment,
      timestamp: nowIso,
      pageNumber: activePage,
      stampAnnotationId,
    };

    setDocState((prev) => {
      const currentReview: DocumentReviewState = prev.review || { status: 'pending', decisions: [] };
      return {
        ...prev,
        review: {
          status: payload.decision,
          decisions: [entry, ...currentReview.decisions],
        },
      };
    });

    showToast(
      `Document marked "${meta.label}" by ${payload.reviewerName}${
        payload.stampOnPage ? ` (stamped on Page ${activePage})` : ''
      }`
    );
  };

  const handleClearReviewDecision = (decisionId: string) => {
    const existingEntry = (docState.review?.decisions || []).find((d) => d.id === decisionId);
    if (existingEntry?.stampAnnotationId) {
      commitAnnotations((prev) => prev.filter((a) => a.id !== existingEntry.stampAnnotationId));
      if (selectedAnnotationId === existingEntry.stampAnnotationId) {
        setSelectedAnnotationId(null);
      }
    }
    setDocState((prev) => {
      const remaining = (prev.review?.decisions || []).filter((d) => d.id !== decisionId);
      const nextStatus: ReviewStatus = remaining.length > 0 ? remaining[0].decision : 'pending';
      return {
        ...prev,
        review: {
          status: nextStatus,
          decisions: remaining,
        },
      };
    });
    showToast('Removed review decision entry');
  };

  // Fill & Sign quick symbol placement
  const handleAddQuickSymbol = (symbol: string) => {
    const isDate = symbol.length > 2;
    const symAnn: Annotation = {
      id: `text_sym_${Date.now()}`,
      type: 'text',
      pageNumber: activePage,
      x: 42,
      y: 42,
      width: isDate ? 18 : 5,
      height: 4,
      text: symbol,
      fontSize: isDate ? 12 : 18,
      fontFamily: 'Helvetica',
      color: '#0f172a',
      bold: !isDate,
    };
    handleAddAnnotation(symAnn);
    setSelectedAnnotationId(symAnn.id);
    setToolMode('select');
  };

  // Insert Image placement
  const handleInsertImage = (dataUrl: string) => {
    const imgAnn: Annotation = {
      id: `img_${Date.now()}`,
      type: 'image',
      pageNumber: activePage,
      x: 30,
      y: 30,
      width: 30,
      height: 20,
      dataUrl,
    };
    handleAddAnnotation(imgAnn);
    setSelectedAnnotationId(imgAnn.id);
    setToolMode('select');
    showToast('Image inserted — drag to position or resize');
  };

  // Page manipulation handlers
  const handleRotatePage = (pageNumber: number) => {
    setDocState((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.pageNumber === pageNumber
          ? { ...p, rotation: (p.rotation + 90) % 360 }
          : p
      ),
    }));
  };

  const handleDuplicatePage = (pageNumber: number) => {
    setDocState((prev) => {
      const targetPage = prev.pages.find((p) => p.pageNumber === pageNumber);
      if (!targetPage) return prev;
      const targetIdx = prev.pages.indexOf(targetPage);

      const newPage: PageInfo = {
        ...targetPage,
        pageNumber: prev.pages.length + 1,
      };

      const newPages = [...prev.pages];
      newPages.splice(targetIdx + 1, 0, newPage);
      const reindexed = newPages.map((p, idx) => ({ ...p, pageNumber: idx + 1 }));

      return {
        ...prev,
        numPages: reindexed.length,
        pages: reindexed,
      };
    });
    showToast(`Duplicated Page ${pageNumber}`);
  };

  const handleDeletePage = (pageNumber: number) => {
    if (docState.pages.length <= 1) {
      showToast('Cannot delete the only page in the document.');
      return;
    }
    setDocState((prev) => {
      const filtered = prev.pages
        .filter((p) => p.pageNumber !== pageNumber)
        .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
      return {
        ...prev,
        numPages: filtered.length,
        pages: filtered,
        annotations: prev.annotations
          .filter((a) => a.pageNumber !== pageNumber)
          .map((a) =>
            a.pageNumber > pageNumber ? { ...a, pageNumber: a.pageNumber - 1 } : a
          ),
      };
    });
    if (activePage >= docState.pages.length) {
      setActivePage(Math.max(1, docState.pages.length - 1));
    }
    showToast(`Deleted Page ${pageNumber}`);
  };

  const handleMovePage = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      fromIndex >= docState.pages.length ||
      toIndex < 0 ||
      toIndex >= docState.pages.length
    ) {
      return;
    }

    const oldToNewPageMap: Record<number, number> = {};
    const nextPages = [...docState.pages];
    const [movedPage] = nextPages.splice(fromIndex, 1);
    nextPages.splice(toIndex, 0, movedPage);
    nextPages.forEach((p, idx) => {
      oldToNewPageMap[p.pageNumber] = idx + 1;
    });

    setDocState((prev) => {
      const reordered = [...prev.pages];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      const pageMap: Record<number, number> = {};
      const reindexed = reordered.map((p, idx) => {
        const newNum = idx + 1;
        pageMap[p.pageNumber] = newNum;
        return { ...p, pageNumber: newNum };
      });

      const remappedFullText: Record<number, string> = {};
      Object.entries(prev.fullTextByPage).forEach(([k, val]) => {
        const mapped = pageMap[Number(k)];
        if (mapped) remappedFullText[mapped] = val;
      });

      const remappedOcrPages: Record<number, boolean> = {};
      if (prev.ocrPages) {
        Object.entries(prev.ocrPages).forEach(([k, val]) => {
          const mapped = pageMap[Number(k)];
          if (mapped) remappedOcrPages[mapped] = val;
        });
      }

      return {
        ...prev,
        pages: reindexed,
        annotations: prev.annotations.map((a) => ({
          ...a,
          pageNumber: pageMap[a.pageNumber] ?? a.pageNumber,
        })),
        extractedText: prev.extractedText.map((b) => ({
          ...b,
          pageNumber: pageMap[b.pageNumber] ?? b.pageNumber,
        })),
        fullTextByPage: remappedFullText,
        ocrPages: remappedOcrPages,
        digitalSignatures: (prev.digitalSignatures || []).map((sig) => ({
          ...sig,
          visibleOnPage: sig.visibleOnPage
            ? pageMap[sig.visibleOnPage] ?? sig.visibleOnPage
            : sig.visibleOnPage,
        })),
      };
    });

    setActivePage((curr) => oldToNewPageMap[curr] ?? curr);
    showToast(`Moved Page ${fromIndex + 1} to Position ${toIndex + 1}`);
  };

  // True Blank Page insertion via pdf-lib
  const handleAddBlankPage = async () => {
    if (!docState.fileBytes) return;
    try {
      const updatedBytes = await PdfEngine.insertBlankPage(
        docState.fileBytes,
        docState.pages,
        docState.pages.length
      );
      await loadPdfBytes(
        updatedBytes,
        docState.fileName,
        docState.annotations,
        docState.watermark,
        docState.pageNumbers
      );
      setActivePage(docState.pages.length + 1);
      showToast('Inserted blank page');
    } catch (err) {
      console.error('Failed to insert blank page:', err);
      showToast('Failed to insert blank page');
    }
  };

  // Merge another PDF file into current document
  const handleMergePdfFile = async (file: File) => {
    if (!docState.fileBytes) return;
    try {
      const appendBytes = new Uint8Array(await file.arrayBuffer());
      const mergedBytes = await PdfEngine.mergePdfs(
        docState.fileBytes,
        docState.pages,
        appendBytes
      );
      await loadPdfBytes(
        mergedBytes,
        docState.fileName,
        docState.annotations,
        docState.watermark,
        docState.pageNumbers
      );
      showToast(`Merged "${file.name}" into document`);
    } catch (err) {
      console.error('Failed to merge PDF:', err);
      showToast('Could not merge PDF. Make sure the file is a valid PDF.');
    }
  };

  // Extract single page as a standalone PDF
  const handleExtractPage = async (pageNumber: number) => {
    if (!docState.fileBytes) return;
    const targetPage = docState.pages.find((p) => p.pageNumber === pageNumber);
    if (!targetPage) return;

    try {
      const pageAnnotations = docState.annotations
        .filter((a) => a.pageNumber === pageNumber)
        .map((a) => ({ ...a, pageNumber: 1 }));
      const singlePageInfo: PageInfo[] = [{ ...targetPage, pageNumber: 1 }];

      const outBytes = await PdfEngine.burnAndSavePdf(
        docState.fileBytes,
        singlePageInfo,
        pageAnnotations,
        docState.watermark,
        docState.pageNumbers
      );
      const baseName = docState.fileName.replace(/\.pdf$/i, '');
      downloadUint8Array(outBytes, `${baseName}_page_${pageNumber}.pdf`);
      showToast(`Extracted Page ${pageNumber} as standalone PDF`);
    } catch (err) {
      console.error('Extract page error:', err);
      showToast('Failed to extract page');
    }
  };

  // Quick Save Edited PDF
  const handleQuickSavePdf = async () => {
    if (!docState.fileBytes) return;
    try {
      setIsSavingPdf(true);
      const outBytes = await PdfEngine.burnAndSavePdf(
        docState.fileBytes,
        docState.pages,
        docState.annotations,
        docState.watermark,
        docState.pageNumbers,
        docState.protection,
        docState.digitalSignatures,
        docState.review
      );
      const baseName = docState.fileName.replace(/\.pdf$/i, '');
      const isEncrypted = Boolean(
        docState.protection?.enabled &&
          (docState.protection.userPassword || docState.protection.ownerPassword)
      );
      const hasRedactions = docState.annotations.some((a) => a.type === 'redact');
      const outName = `${baseName}${isEncrypted ? '_protected' : hasRedactions ? '_redacted' : '_edited'}.pdf`;
      downloadUint8Array(outBytes, outName);
      showToast(
        hasRedactions
          ? `Saved "${outName}" with permanent redactions applied`
          : `Saved "${outName}"`
      );
    } catch (err) {
      console.error('Quick save error:', err);
      showToast('Failed to save PDF');
    } finally {
      setIsSavingPdf(false);
    }
  };

  // Apply watermark & page numbers
  const handleApplyWatermark = (watermark: WatermarkConfig, pageNumbers: PageNumberConfig) => {
    setDocState((prev) => ({
      ...prev,
      watermark,
      pageNumbers,
    }));
    showToast('Updated document watermark & page numbering');
  };

  // Apply PDF password protection & permissions
  const handleApplyProtection = (protection: PdfProtectionConfig) => {
    setDocState((prev) => ({
      ...prev,
      protection,
    }));
    if (protection.enabled) {
      showToast('Password protection enabled for PDF exports');
    } else {
      showToast('Password protection removed');
    }
  };

  // Compress & optimize active PDF
  const handleCompressPdf = async () => {
    if (!docState.fileBytes) return;
    try {
      const beforeBytes = docState.fileBytes.byteLength;
      const compressedBytes = await PdfEngine.compressPdf(docState.fileBytes);
      const afterBytes = compressedBytes.byteLength;
      await loadPdfBytes(
        compressedBytes,
        docState.fileName,
        docState.annotations,
        docState.watermark,
        docState.pageNumbers
      );
      const baseName = docState.fileName.replace(/\.pdf$/i, '');
      downloadUint8Array(compressedBytes, `${baseName}_compressed.pdf`);
      const beforeKb = Math.max(1, Math.round(beforeBytes / 1024));
      const afterKb = Math.max(1, Math.round(afterBytes / 1024));
      showToast(`Compressed PDF (${beforeKb} KB → ${afterKb} KB) & downloaded`);
    } catch (err) {
      console.error('Compress error:', err);
      showToast('Failed to compress PDF');
    }
  };

  // Launch tools directly from the HomePortal grid
  const handleLaunchTool = (tool: HomeToolId) => {
    switch (tool) {
      case 'edit':
        setActiveView('edit');
        setIsInspectorOpen(true);
        break;
      case 'reader':
        setActiveView('reader');
        setToolMode('select');
        setSelectedAnnotationId(null);
        setIsInspectorOpen(false);
        break;
      case 'organize':
      case 'split':
      case 'rotate':
        setActiveView('organize');
        if (tool === 'split') {
          showToast('Click "Extract" on any page card to split it into a standalone PDF');
        } else if (tool === 'rotate') {
          showToast('Click Rotate on any page card to rotate cleanly');
        }
        break;
      case 'merge':
        homeMergeInputRef.current?.click();
        break;
      case 'compress':
        void handleCompressPdf();
        break;
      case 'to-jpg':
        setExportInitialTab('image');
        setIsExportModalOpen(true);
        break;
      case 'to-word':
        setExportInitialTab('word');
        setIsExportModalOpen(true);
        break;
      case 'to-excel':
        setExportInitialTab('excel');
        setIsExportModalOpen(true);
        break;
      case 'to-ppt':
        setExportInitialTab('pptx');
        setIsExportModalOpen(true);
        break;
      case 'to-html':
        setExportInitialTab('text');
        setIsExportModalOpen(true);
        break;
      case 'word-to-pdf':
        setConvertInitialCategory('word');
        setIsConvertToPdfOpen(true);
        break;
      case 'excel-to-pdf':
        setConvertInitialCategory('excel');
        setIsConvertToPdfOpen(true);
        break;
      case 'ppt-to-pdf':
        setConvertInitialCategory('ppt');
        setIsConvertToPdfOpen(true);
        break;
      case 'jpg-to-pdf':
        setConvertInitialCategory('image');
        setIsConvertToPdfOpen(true);
        break;
      case 'more-to-pdf':
        setConvertInitialCategory('auto');
        setIsConvertToPdfOpen(true);
        break;
      case 'watermark':
        setIsWatermarkModalOpen(true);
        break;
      case 'protect':
        setIsProtectModalOpen(true);
        break;
      case 'scan':
        setIsScanModalOpen(true);
        break;
      case 'sign':
        setActiveView('edit');
        setIsInspectorOpen(true);
        openSignatureModal('digital');
        break;
      case 'ai':
        setIsAiModalOpen(true);
        break;
    }
  };

  const currentPageInfo = docState.pages.find((p) => p.pageNumber === activePage);
  const currentRotation = currentPageInfo?.rotation || 0;
  const selectedAnnotation =
    docState.annotations.find((a) => a.id === selectedAnnotationId) || null;

  return (
    <div
      className={
        activeView === 'home'
          ? 'min-h-screen w-full bg-[#f4f7fb] dark:bg-[#0d1522] text-[#1c2b40] dark:text-slate-100'
          : 'flex flex-col h-screen w-screen overflow-hidden bg-[#f4f7fb] dark:bg-[#141519] text-[#1c2b40] dark:text-zinc-100'
      }
    >
      {/* Hidden input for Merge PDF launched directly from HomePortal */}
      <input
        ref={homeMergeInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            await handleMergePdfFile(file);
            setActiveView('organize');
          }
          e.target.value = '';
        }}
      />

      {activeView === 'home' ? (
        <HomePortal
          currentFileName={docState.fileName}
          hasCustomFile={hasCustomFile}
          onUploadFile={handleUploadFile}
          onSelectSample={handleSelectSample}
          onCreateBlank={handleCreateBlank}
          onLaunchTool={handleLaunchTool}
          onOpenWindowsSetup={() => setIsWindowsSetupOpen(true)}
          isDark={isDark}
          toggleDark={toggleDark}
        />
      ) : (
        <>
          {/* Top Studio Header */}
          <Header
            fileName={docState.fileName}
            numPages={docState.numPages}
            isDark={isDark}
            toggleDark={toggleDark}
            canUndo={pastAnnotations.length > 0}
            canRedo={futureAnnotations.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onOpenExport={() => {
              setExportInitialTab('word');
              setIsExportModalOpen(true);
            }}
            onOpenAi={() => setIsAiModalOpen(true)}
            onOpenNewDoc={() => setIsNewDocModalOpen(true)}
            onOpenSearch={handleOpenGlobalSearch}
            onOpenAbout={() => setIsAboutModalOpen(true)}
            onOpenReview={() => openReviewModal('approved')}
            onOpenWindowsSetup={() => setIsWindowsSetupOpen(true)}
            reviewStatus={docState.review?.status || 'pending'}
            activeView={activeView}
            setActiveView={(v) => {
              setActiveView(v);
              if (v === 'reader') {
                setToolMode('select');
                setSelectedAnnotationId(null);
                setIsInspectorOpen(false);
              } else if (v === 'edit') {
                setIsInspectorOpen(true);
              }
            }}
          />

          {/* Main 3-Column Studio Workbench */}
          <div className="flex flex-1 overflow-hidden relative">
            {activeView === 'organize' ? (
              <PageOrganizerGrid
                pages={docState.pages}
                annotations={docState.annotations}
                activePage={activePage}
                onSelectAndEditPage={(pageNumber) => {
                  setActivePage(pageNumber);
                  setActiveView('edit');
                  setIsInspectorOpen(true);
                }}
                onRotatePage={handleRotatePage}
                onDuplicatePage={handleDuplicatePage}
                onDeletePage={handleDeletePage}
                onExtractPage={handleExtractPage}
                onMovePage={handleMovePage}
                onAddBlankPage={handleAddBlankPage}
                onMergePdfFile={handleMergePdfFile}
                onOpenScanModal={() => setIsScanModalOpen(true)}
              />
            ) : (
              <>
                {/* Left Vertical Tool Rail (shown in Edit Studio) */}
                {activeView === 'edit' && (
                  <LeftToolRail
                    isSidebarOpen={isSidebarOpen}
                    onToggleSidebar={() => setIsSidebarOpen((s) => !s)}
                    isInspectorOpen={isInspectorOpen}
                    onToggleInspector={() => setIsInspectorOpen((s) => !s)}
                    toolMode={toolMode}
                    setToolMode={setToolMode}
                    shapeType={shapeType}
                    setShapeType={setShapeType}
                    onOpenSignatureModal={() => openSignatureModal('draw')}
                    onOpenDigitalSignatureModal={() => openSignatureModal('digital')}
                    onOpenScanModal={() => setIsScanModalOpen(true)}
                    onOpenOverlayModal={() => setIsOverlayModalOpen(true)}
                    onOpenReviewModal={openReviewModal}
                    onAddStamp={handleAddStamp}
                    onAddQuickSymbol={handleAddQuickSymbol}
                    onInsertImage={handleInsertImage}
                  />
                )}

                {/* Left Thumbnail, Find & Notes Drawer */}
                <ThumbnailSidebar
                  isOpen={isSidebarOpen}
                  onClose={() => setIsSidebarOpen(false)}
                  pages={docState.pages}
                  activePage={activePage}
                  annotations={docState.annotations}
                  onSelectPage={setActivePage}
                  onRotatePage={handleRotatePage}
                  onDuplicatePage={handleDuplicatePage}
                  onDeletePage={handleDeletePage}
                  onExtractPage={handleExtractPage}
                  onMovePage={handleMovePage}
                  onAddBlankPage={handleAddBlankPage}
                  onSelectAnnotation={(id) => {
                    setSelectedAnnotationId(id);
                    setToolMode('select');
                  }}
                  extractedBlocks={docState.extractedText}
                  fullTextByPage={docState.fullTextByPage}
                  scannedPages={scannedPageNumbers}
                  isBatchOcrRunning={isBatchOcrRunning}
                  batchOcrProgress={batchOcrProgress}
                  onRunOcrAll={runOcrForAllScannedPages}
                  searchQuery={globalSearchQuery}
                  onSearchQueryChange={handleGlobalSearchQueryChange}
                  globalSearchMatches={globalSearchMatches}
                  matchCountByPage={matchCountByPage}
                  activeSearchMatchIndex={safeActiveMatchIndex}
                  onSelectSearchMatch={handleSelectSearchMatch}
                />

                {/* Center Document Canvas Stage + Floating Bottom Dock */}
                <div className="flex-1 flex flex-col relative overflow-hidden">
                  <PdfViewer
                    pdfJsDoc={pdfJsDoc}
                    activePage={activePage}
                    sourcePageNumber={currentPageInfo ? currentPageInfo.originalIndex + 1 : activePage}
                    numPages={docState.numPages}
                    rotation={currentRotation}
                    zoom={zoom}
                    toolMode={toolMode}
                    shapeType={shapeType}
                    textColor={textColor}
                    fontSize={fontSize}
                    fontFamily={fontFamily}
                    isBold={isBold}
                    isItalic={isItalic}
                    strokeWidth={strokeWidth}
                    whiteoutColor={whiteoutColor}
                    readingMode={readingMode}
                    annotations={docState.annotations}
                    extractedBlocks={docState.extractedText}
                    fullTextByPage={docState.fullTextByPage}
                    isOcrRunning={Boolean(ocrRunningPages[activePage])}
                    isPageScanned={scannedPageNumbers.includes(activePage)}
                    isPageOcrProcessed={Boolean(docState.ocrPages?.[activePage])}
                    onRunOcrForPage={(p) => runOcrForPage(p)}
                    watermark={docState.watermark}
                    pageNumbers={docState.pageNumbers}
                    selectedAnnotationId={selectedAnnotationId}
                    onSelectAnnotation={setSelectedAnnotationId}
                    onAddAnnotation={handleAddAnnotation}
                    onAddAnnotationsBatch={handleAddAnnotationsBatch}
                    onUpdateAnnotation={handleUpdateAnnotation}
                    onDeleteAnnotation={handleDeleteAnnotation}
                    onSetToolMode={setToolMode}
                    isSearchOpen={isGlobalSearchOpen}
                    onCloseSearch={() => setIsGlobalSearchOpen(false)}
                    searchQuery={globalSearchQuery}
                    onSearchQueryChange={handleGlobalSearchQueryChange}
                    searchMatches={globalSearchMatches}
                    activeSearchMatchIndex={safeActiveMatchIndex}
                    onNextSearchMatch={handleNextSearchMatch}
                    onPrevSearchMatch={handlePrevSearchMatch}
                    searchFocusTrigger={searchFocusTrigger}
                    scannedPagesCount={scannedPageNumbers.length}
                    isBatchOcrRunning={isBatchOcrRunning}
                    onRunOcrAll={runOcrForAllScannedPages}
                  />

                  <BottomDock
                    activePage={activePage}
                    numPages={docState.numPages}
                    onPageChange={setActivePage}
                    zoom={zoom}
                    onZoomChange={setZoom}
                    readingMode={readingMode}
                    setReadingMode={setReadingMode}
                    onOpenOrganize={() => setActiveView('organize')}
                  />
                </div>

                {/* Right Contextual Studio Inspector (shown in Edit Studio) */}
                {activeView === 'edit' && (
                  <RightInspector
                    isOpen={isInspectorOpen}
                    onClose={() => setIsInspectorOpen(false)}
                    toolMode={toolMode}
                    selectedAnnotation={selectedAnnotation}
                    onUpdateAnnotation={handleUpdateAnnotation}
                    onDeleteAnnotation={handleDeleteAnnotation}
                    onDuplicateAnnotation={handleDuplicateAnnotation}
                    textColor={textColor}
                    setTextColor={setTextColor}
                    fontSize={fontSize}
                    setFontSize={setFontSize}
                    fontFamily={fontFamily}
                    setFontFamily={setFontFamily}
                    isBold={isBold}
                    setIsBold={setIsBold}
                    isItalic={isItalic}
                    setIsItalic={setIsItalic}
                    strokeWidth={strokeWidth}
                    setStrokeWidth={setStrokeWidth}
                    whiteoutColor={whiteoutColor}
                    setWhiteoutColor={setWhiteoutColor}
                    activePage={activePage}
                    numPages={docState.numPages}
                    annotationsCount={docState.annotations.length}
                    onQuickSavePdf={handleQuickSavePdf}
                    isSavingPdf={isSavingPdf}
                    onOpenExport={() => {
                      setExportInitialTab('word');
                      setIsExportModalOpen(true);
                    }}
                    onOpenWatermarkModal={() => setIsWatermarkModalOpen(true)}
                    onMergePdfFile={handleMergePdfFile}
                    onOpenAi={() => setIsAiModalOpen(true)}
                    onRunOcrPage={() => void runOcrForPage(activePage)}
                    isOcrRunning={Boolean(ocrRunningPages[activePage])}
                    onOpenProtectModal={() => setIsProtectModalOpen(true)}
                    isProtected={Boolean(docState.protection?.enabled)}
                    redactionsCount={docState.annotations.filter((a) => a.type === 'redact').length}
                    onOpenSignatureModal={() => openSignatureModal('draw')}
                    onOpenDigitalSignatureModal={() => openSignatureModal('digital')}
                    onOpenScanModal={() => setIsScanModalOpen(true)}
                    onOpenOverlayModal={() => setIsOverlayModalOpen(true)}
                    digitalSignaturesCount={docState.digitalSignatures?.length || 0}
                    reviewStatus={docState.review?.status || 'pending'}
                    reviewCount={docState.review?.decisions.length || 0}
                    onOpenReviewModal={openReviewModal}
                  />
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* Non-intrusive Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-16 right-6 z-50 flex items-center gap-2 px-4 py-2.5 bg-[#123b70] dark:bg-zinc-800 text-white text-xs font-medium rounded-lg shadow-xl border border-[#2675c8]/40 dark:border-zinc-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Modals */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        docState={docState}
        activePage={activePage}
        initialTab={exportInitialTab}
        onOpenProtect={() => setIsProtectModalOpen(true)}
        onOpenConvertToPdf={() => {
          setConvertInitialCategory('auto');
          setIsConvertToPdfOpen(true);
        }}
      />

      <ConvertToPdfModal
        isOpen={isConvertToPdfOpen}
        onClose={() => setIsConvertToPdfOpen(false)}
        initialCategory={convertInitialCategory}
        onOpenPdfInEditor={async (bytes, fileName) => {
          await loadPdfBytes(bytes, fileName, undefined, DEFAULT_WATERMARK, DEFAULT_PAGE_NUMBERS);
          setHasCustomFile(true);
          setActiveView('edit');
          setIsInspectorOpen(true);
          showToast(`Converted and opened "${fileName}"`);
        }}
      />

      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        onSave={handleSaveSignature}
        initialMode={signatureModalMode}
        currentPdfBytes={docState.fileBytes}
        activePage={activePage}
        existingDigitalSignatures={docState.digitalSignatures || []}
        onSaveDigitalSignature={handleSaveDigitalSignature}
      />

      <ScanDocumentModal
        isOpen={isScanModalOpen}
        onClose={() => setIsScanModalOpen(false)}
        hasActiveDoc={Boolean(docState.fileBytes)}
        onCompleteScan={handleCompleteScan}
      />

      <AiAssistantModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        docState={docState}
        activePage={activePage}
        onOpenExcelExport={() => {
          setExportInitialTab('excel');
          setIsExportModalOpen(true);
        }}
      />

      <NewDocModal
        isOpen={isNewDocModalOpen}
        onClose={() => setIsNewDocModalOpen(false)}
        onSelectSample={async (sample) => {
          await handleSelectSample(sample);
          if (activeView === 'home') {
            setActiveView('edit');
            setIsInspectorOpen(true);
          }
        }}
        onCreateBlank={handleCreateBlank}
        onUploadFile={async (file) => {
          await handleUploadFile(file);
          if (activeView === 'home') {
            setActiveView('edit');
            setIsInspectorOpen(true);
          }
        }}
        onOpenScanModal={() => setIsScanModalOpen(true)}
        onOpenConvertModal={() => {
          setConvertInitialCategory('auto');
          setIsConvertToPdfOpen(true);
        }}
      />

      <WatermarkModal
        isOpen={isWatermarkModalOpen}
        onClose={() => setIsWatermarkModalOpen(false)}
        watermark={docState.watermark}
        pageNumbers={docState.pageNumbers}
        onApply={handleApplyWatermark}
      />

      <ProtectPdfModal
        isOpen={isProtectModalOpen}
        onClose={() => setIsProtectModalOpen(false)}
        docState={docState}
        protection={docState.protection || DEFAULT_PROTECTION}
        onApply={handleApplyProtection}
        onExportProtectedSuccess={(outName) =>
          showToast(`Encrypted & downloaded "${outName}"`)
        }
      />

      <OverlayPdfModal
        isOpen={isOverlayModalOpen}
        onClose={() => setIsOverlayModalOpen(false)}
        activePage={activePage}
        numPages={docState.numPages}
        onPlaceOverlay={handlePlaceOverlay}
      />

      <AboutModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        onNotify={showToast}
        onOpenWindowsSetup={() => setIsWindowsSetupOpen(true)}
      />

      <WindowsSetupModal
        isOpen={isWindowsSetupOpen}
        onClose={() => setIsWindowsSetupOpen(false)}
        onNotify={showToast}
      />

      <OfflineIndicator />

      <ReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        fileName={docState.fileName}
        activePage={activePage}
        reviewState={docState.review || { status: 'pending', decisions: [] }}
        initialDecision={reviewInitialDecision}
        onSubmitDecision={handleSubmitReviewDecision}
        onClearDecision={handleClearReviewDecision}
        onJumpToPage={(pageNum) => {
          setActivePage(pageNum);
          if (activeView === 'organize') setActiveView('edit');
        }}
      />
    </div>
  );
}
