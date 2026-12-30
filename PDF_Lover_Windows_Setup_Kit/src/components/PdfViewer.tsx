import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import {
  Annotation,
  ToolMode,
  ShapeType,
  ReadingMode,
  TextAnnotation,
  WhiteoutAnnotation,
  RedactionAnnotation,
  HighlightAnnotation,
  DrawingAnnotation,
  ShapeAnnotation,
  SignatureAnnotation,
  DigitalSignatureAnnotation,
  OverlayAnnotation,
  StampAnnotation,
  NoteAnnotation,
  ExtractedTextBlock,
  WatermarkConfig,
  PageNumberConfig,
} from '../types/pdf';
import { PdfEngine } from '../lib/pdfEngine';
import { GlobalSearchMatch } from '../lib/searchUtils';
import { formatFingerprintShort } from '../lib/digitalSignature';
import {
  Trash2,
  Edit3,
  MessageSquare,
  Volume2,
  Play,
  Pause,
  Square,
  X,
  ScanText,
  Loader2,
  Search,
  ChevronUp,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';

interface PdfViewerProps {
  pdfJsDoc: any;
  activePage: number;
  sourcePageNumber?: number;
  numPages: number;
  rotation: number;
  zoom: number;
  toolMode: ToolMode;
  shapeType: ShapeType;
  textColor: string;
  fontSize: number;
  fontFamily: 'Helvetica' | 'Times' | 'Courier';
  isBold: boolean;
  isItalic: boolean;
  strokeWidth: number;
  whiteoutColor: string;
  readingMode: ReadingMode;
  annotations: Annotation[];
  extractedBlocks: ExtractedTextBlock[];
  fullTextByPage?: Record<number, string>;
  isOcrRunning?: boolean;
  isPageScanned?: boolean;
  isPageOcrProcessed?: boolean;
  onRunOcrForPage?: (
    pageNumber: number
  ) => Promise<{ fullText: string; blocks: ExtractedTextBlock[] } | null>;
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onAddAnnotation: (ann: Annotation) => void;
  onAddAnnotationsBatch: (anns: Annotation[]) => void;
  onUpdateAnnotation: (ann: Annotation) => void;
  onDeleteAnnotation: (id: string) => void;
  onSetToolMode: (mode: ToolMode) => void;
  isSearchOpen?: boolean;
  onCloseSearch?: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  searchMatches?: GlobalSearchMatch[];
  activeSearchMatchIndex?: number;
  onNextSearchMatch?: () => void;
  onPrevSearchMatch?: () => void;
  searchFocusTrigger?: number;
  scannedPagesCount?: number;
  isBatchOcrRunning?: boolean;
  onRunOcrAll?: () => void;
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se';

function buildOrderedPageSpeechText(
  blocks: ExtractedTextBlock[],
  fullTextFallback: string | undefined,
  annotations: Annotation[],
  pageNumber: number
): string {
  const pageBlocks = blocks
    .filter((b) => b.pageNumber === pageNumber && b.text.trim())
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > Math.max(5, a.fontSize * 0.45)) return a.y - b.y;
      return a.x - b.x;
    });

  if (pageBlocks.length > 0) {
    const lines: string[] = [];
    let lineParts: string[] = [];
    let prevBlock: ExtractedTextBlock | null = null;

    for (const block of pageBlocks) {
      if (
        prevBlock &&
        Math.abs(block.y - prevBlock.y) > Math.max(5, prevBlock.fontSize * 0.45)
      ) {
        const lineStr = lineParts.join(' ').replace(/\s+/g, ' ').trim();
        if (lineStr) lines.push(lineStr);
        lineParts = [block.text.trim()];
      } else {
        lineParts.push(block.text.trim());
      }
      prevBlock = block;
    }
    const lastLine = lineParts.join(' ').replace(/\s+/g, ' ').trim();
    if (lastLine) lines.push(lastLine);

    const joined = lines.join('\n').trim();
    if (joined) return joined;
  }

  const fallbackFull = fullTextFallback?.trim();
  if (fallbackFull) return fallbackFull;

  const pageTextAnns = annotations
    .filter((a): a is TextAnnotation => a.pageNumber === pageNumber && a.type === 'text')
    .sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x))
    .map((a) => a.text.trim())
    .filter(Boolean);

  return pageTextAnns.join('. ');
}

function splitTextIntoSpeechChunks(text: string, maxLen: number = 200): string[] {
  if (!text) return [];
  const segments = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const seg of segments) {
    if (seg.length <= maxLen) {
      chunks.push(seg);
    } else {
      const words = seg.split(' ');
      let current = '';
      for (const w of words) {
        if ((current + ' ' + w).trim().length > maxLen && current) {
          chunks.push(current.trim());
          current = w;
        } else {
          current = (current + ' ' + w).trim();
        }
      }
      if (current) chunks.push(current.trim());
    }
  }
  return chunks;
}

interface EditableLineGroup {
  id: string;
  text: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  fontSize: number;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({
  pdfJsDoc,
  activePage,
  sourcePageNumber,
  numPages,
  rotation,
  zoom,
  toolMode,
  shapeType,
  textColor,
  fontSize,
  fontFamily,
  isBold,
  isItalic,
  strokeWidth,
  whiteoutColor,
  readingMode,
  annotations,
  extractedBlocks,
  fullTextByPage,
  isOcrRunning = false,
  isPageScanned = false,
  isPageOcrProcessed = false,
  onRunOcrForPage,
  watermark,
  pageNumbers,
  selectedAnnotationId,
  onSelectAnnotation,
  onAddAnnotation,
  onAddAnnotationsBatch,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onSetToolMode,
  isSearchOpen = false,
  onCloseSearch,
  searchQuery = '',
  onSearchQueryChange,
  searchMatches = [],
  activeSearchMatchIndex = 0,
  onNextSearchMatch,
  onPrevSearchMatch,
  searchFocusTrigger = 0,
  scannedPagesCount = 0,
  isBatchOcrRunning = false,
  onRunOcrAll,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const suppressLineClickRef = useRef(false);
  const globalSearchInputRef = useRef<HTMLInputElement | null>(null);
  const activeMatchRectRef = useRef<HTMLDivElement | null>(null);

  const [pageSize, setPageSize] = useState<{
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
  }>({
    width: 918,
    height: 1188,
    originalWidth: 612,
    originalHeight: 792,
  });
  const [isLoadingPage, setIsLoadingPage] = useState(false);

  // Active creation states
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPoints, setCurrentPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Hand pan states
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null);

  // Moving / Resizing existing annotation
  const [dragAction, setDragAction] = useState<
    | { type: 'move'; id: string; startX: number; startY: number; origX: number; origY: number }
    | {
        type: 'resize';
        id: string;
        handle: ResizeHandle;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        origW: number;
        origH: number;
      }
    | null
  >(null);

  // Inline text / note editing
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [replacedBlockIds, setReplacedBlockIds] = useState<Record<string, boolean>>({});

  // Read Aloud (Web Speech API) state
  const isSpeechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [isAudioPanelOpen, setIsAudioPanelOpen] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [currentChunkIndex, setCurrentChunkIndex] = useState<number>(0);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const speechSessionRef = useRef<number>(0);
  const speechRateRef = useRef<number>(speechRate);
  const selectedVoiceUriRef = useRef<string>(selectedVoiceUri);

  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  useEffect(() => {
    selectedVoiceUriRef.current = selectedVoiceUri;
  }, [selectedVoiceUri]);

  // Load available browser speech voices
  useEffect(() => {
    if (!isSpeechSupported) return;
    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      if (available.length > 0) {
        setVoices(available);
        setSelectedVoiceUri((prev) => {
          if (prev && available.some((v) => v.voiceURI === prev)) return prev;
          const preferred =
            available.find((v) => v.default && v.lang.toLowerCase().startsWith('en')) ||
            available.find((v) => v.lang.toLowerCase().startsWith('en')) ||
            available[0];
          return preferred ? preferred.voiceURI : '';
        });
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isSpeechSupported]);

  // Build ordered readable text for the currently selected page
  const pageSpeechText = useMemo(
    () =>
      buildOrderedPageSpeechText(
        extractedBlocks,
        fullTextByPage?.[activePage],
        annotations,
        activePage
      ),
    [extractedBlocks, fullTextByPage, annotations, activePage]
  );

  // Split text into browser-safe chunks so long pages never cut off mid-utterance
  const speechChunks = useMemo(
    () => splitTextIntoSpeechChunks(pageSpeechText),
    [pageSpeechText]
  );

  const stopReadAloud = useCallback(() => {
    speechSessionRef.current += 1;
    if (isSpeechSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeechStatus('idle');
    setCurrentChunkIndex(0);
    setSpeechNotice(null);
  }, [isSpeechSupported]);

  // Stop speech when switching pages, changing PDF document, or unmounting
  useEffect(() => {
    stopReadAloud();
    return () => {
      speechSessionRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [activePage, pdfJsDoc, stopReadAloud]);

  const speakChunkAt = useCallback(
    (index: number, sessionId: number, chunksList: string[] = speechChunks) => {
      if (!isSpeechSupported || index >= chunksList.length) {
        if (speechSessionRef.current === sessionId) {
          setSpeechStatus('idle');
          setCurrentChunkIndex(0);
        }
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunksList[index]);
      utterance.rate = speechRateRef.current;

      const availableVoices = window.speechSynthesis.getVoices();
      const matchedVoice = availableVoices.find(
        (v) => v.voiceURI === selectedVoiceUriRef.current
      );
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onstart = () => {
        if (speechSessionRef.current !== sessionId) return;
        setCurrentChunkIndex(index);
        setSpeechStatus('speaking');
        setSpeechNotice(null);
      };

      utterance.onend = () => {
        if (speechSessionRef.current !== sessionId) return;
        if (index + 1 < chunksList.length) {
          speakChunkAt(index + 1, sessionId, chunksList);
        } else {
          setSpeechStatus('idle');
          setCurrentChunkIndex(0);
        }
      };

      utterance.onerror = (e) => {
        if (speechSessionRef.current !== sessionId) return;
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        setSpeechStatus('idle');
        setSpeechNotice('Speech playback could not be started on this browser.');
      };

      window.speechSynthesis.speak(utterance);
    },
    [isSpeechSupported, speechChunks]
  );

  const startReadAloudFrom = useCallback(
    async (startIndex: number = 0) => {
      setIsAudioPanelOpen(true);
      if (!isSpeechSupported) {
        setSpeechNotice('Read Aloud is not supported in this browser.');
        return;
      }

      let chunksToSpeak = speechChunks;
      if (chunksToSpeak.length === 0 && onRunOcrForPage && !isPageOcrProcessed) {
        setSpeechNotice(`Running OCR on Page ${activePage} before reading aloud...`);
        const ocrResult = await onRunOcrForPage(activePage);
        if (ocrResult) {
          const orderedOcrText = buildOrderedPageSpeechText(
            ocrResult.blocks,
            ocrResult.fullText,
            annotations,
            activePage
          );
          chunksToSpeak = splitTextIntoSpeechChunks(orderedOcrText);
        }
      }

      if (chunksToSpeak.length === 0) {
        setSpeechNotice(`No readable text found on Page ${activePage}.`);
        return;
      }

      speechSessionRef.current += 1;
      const sessionId = speechSessionRef.current;
      window.speechSynthesis.cancel();
      setSpeechNotice(null);
      setSpeechStatus('speaking');
      setCurrentChunkIndex(startIndex);
      speakChunkAt(startIndex, sessionId, chunksToSpeak);
    },
    [
      isSpeechSupported,
      speechChunks,
      onRunOcrForPage,
      isPageOcrProcessed,
      activePage,
      annotations,
      speakChunkAt,
    ]
  );

  const handleTogglePlayPause = () => {
    if (!isSpeechSupported) {
      setIsAudioPanelOpen(true);
      setSpeechNotice('Read Aloud is not supported in this browser.');
      return;
    }

    if (speechStatus === 'idle') {
      startReadAloudFrom(0);
    } else if (speechStatus === 'speaking') {
      window.speechSynthesis.pause();
      setSpeechStatus('paused');
    } else if (speechStatus === 'paused') {
      window.speechSynthesis.resume();
      setSpeechStatus('speaking');
    }
  };

  const handleRateChange = (newRate: number) => {
    speechRateRef.current = newRate;
    setSpeechRate(newRate);
    if (speechStatus === 'speaking' || speechStatus === 'paused') {
      startReadAloudFrom(currentChunkIndex);
    }
  };

  const handleVoiceChange = (voiceUri: string) => {
    selectedVoiceUriRef.current = voiceUri;
    setSelectedVoiceUri(voiceUri);
    if (speechStatus === 'speaking' || speechStatus === 'paused') {
      startReadAloudFrom(currentChunkIndex);
    }
  };

  // Render PDF Page
  useEffect(() => {
    let isCancelled = false;
    async function render() {
      if (!pdfJsDoc || !canvasRef.current) return;
      try {
        setIsLoadingPage(true);
        const dimensions = await PdfEngine.renderPageToCanvas(
          pdfJsDoc,
          sourcePageNumber ?? activePage,
          canvasRef.current,
          zoom * 1.5,
          rotation
        );
        if (!isCancelled) {
          setPageSize(dimensions);
        }
      } catch (err) {
        console.error('Failed to render PDF page:', err);
      } finally {
        if (!isCancelled) setIsLoadingPage(false);
      }
    }

    render();
    return () => {
      isCancelled = true;
    };
  }, [pdfJsDoc, activePage, sourcePageNumber, rotation, zoom]);

  // Keyboard shortcuts for deleting selected annotation or escaping edit
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable;

      if (e.key === 'Escape') {
        setEditingTextId(null);
        onSelectAnnotation(null);
        return;
      }

      if (!isInput && (e.key === 'Delete' || e.key === 'Backspace') && selectedAnnotationId) {
        e.preventDefault();
        onDeleteAnnotation(selectedAnnotationId);
        onSelectAnnotation(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedAnnotationId, onDeleteAnnotation, onSelectAnnotation]);

  // Group extracted PDF text items on the current page into clickable line segments for "Edit Text" and "Redact" modes
  const editableLines = useMemo<EditableLineGroup[]>(() => {
    if (toolMode !== 'editText' && toolMode !== 'redact') return [];
    const pageBlocks = extractedBlocks
      .filter((b) => b.pageNumber === activePage)
      .sort((a, b) => {
        if (Math.abs(a.y - b.y) > 5) return a.y - b.y;
        return a.x - b.x;
      });

    const groups: EditableLineGroup[] = [];
    let currentGroup: ExtractedTextBlock[] = [];

    const flushGroup = () => {
      if (currentGroup.length === 0) return;
      const first = currentGroup[0];
      const minX = Math.min(...currentGroup.map((g) => g.x));
      const minY = Math.min(...currentGroup.map((g) => g.y));
      const maxX = Math.max(...currentGroup.map((g) => g.x + g.width));
      const maxY = Math.max(...currentGroup.map((g) => g.y + g.height));
      const avgFontSize =
        currentGroup.reduce((sum, g) => sum + g.fontSize, 0) / currentGroup.length;
      const text = currentGroup.map((g) => g.text).join(' ').replace(/\s+/g, ' ').trim();

      if (text && first.pageWidth > 0 && first.pageHeight > 0) {
        groups.push({
          id: `line_${activePage}_${Math.round(minX)}_${Math.round(minY)}`,
          text,
          xPct: Math.max(0, (minX / first.pageWidth) * 100 - 0.3),
          yPct: Math.max(0, (minY / first.pageHeight) * 100 - 0.2),
          wPct: Math.min(100, ((maxX - minX) / first.pageWidth) * 100 + 1.0),
          hPct: Math.min(100, ((maxY - minY) / first.pageHeight) * 100 + 0.5),
          fontSize: Math.max(8, Math.round(avgFontSize)),
        });
      }
      currentGroup = [];
    };

    for (const block of pageBlocks) {
      if (currentGroup.length === 0) {
        currentGroup.push(block);
      } else {
        const prev = currentGroup[currentGroup.length - 1];
        const sameLine = Math.abs(block.y - prev.y) <= Math.max(5, prev.fontSize * 0.45);
        const horizontalGap = block.x - (prev.x + prev.width);
        if (sameLine && horizontalGap < prev.fontSize * 2.5 && horizontalGap > -10) {
          currentGroup.push(block);
        } else {
          flushGroup();
          currentGroup.push(block);
        }
      }
    }
    flushGroup();

    return groups;
  }, [extractedBlocks, activePage, toolMode]);

  const pageAnnotations = annotations.filter((a) => a.pageNumber === activePage);
  const pageSearchMatches = useMemo(
    () => searchMatches.filter((m) => m.pageNumber === activePage),
    [searchMatches, activePage]
  );
  const scaleRatio = pageSize.width / (pageSize.originalWidth || 612);

  // Focus Global Search input whenever opened or Ctrl+F pressed
  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => {
        globalSearchInputRef.current?.focus();
        globalSearchInputRef.current?.select();
      }, 20);
    }
  }, [isSearchOpen, searchFocusTrigger]);

  // Smoothly scroll the active search highlight into view when navigating matches
  useEffect(() => {
    if (!searchQuery.trim() || searchMatches.length === 0) return;
    const activeMatch = searchMatches[activeSearchMatchIndex];
    if (!activeMatch || activeMatch.pageNumber !== activePage) return;
    const timer = setTimeout(() => {
      activeMatchRectRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [activeSearchMatchIndex, activePage, searchMatches, searchQuery, pageSize]);

  // Convert mouse event to percentage coordinates (0 - 100)
  const getCoordinatesPct = (e: React.MouseEvent) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    return {
      x: Math.max(0, Math.min(100, (clientX / rect.width) * 100)),
      y: Math.max(0, Math.min(100, (clientY / rect.height) * 100)),
    };
  };

  // Click existing PDF text line in Edit Text mode -> whiteout + editable text box
  const handleEditExistingLine = (line: EditableLineGroup) => {
    const ts = Date.now();
    const mask: WhiteoutAnnotation = {
      id: `whiteout_edit_${ts}`,
      type: 'whiteout',
      pageNumber: activePage,
      x: line.xPct,
      y: line.yPct,
      width: line.wPct,
      height: line.hPct,
      color: '#ffffff',
    };

    const textBox: TextAnnotation = {
      id: `text_edit_${ts}`,
      type: 'text',
      pageNumber: activePage,
      x: line.xPct,
      y: line.yPct,
      width: Math.max(line.wPct, 18),
      height: Math.max(line.hPct, 4),
      text: line.text,
      fontSize: line.fontSize,
      fontFamily: 'Helvetica',
      color: '#0f172a',
      bold: false,
    };

    setReplacedBlockIds((prev) => ({ ...prev, [line.id]: true }));
    onAddAnnotationsBatch([mask, textBox]);
    onSelectAnnotation(textBox.id);
    setEditingTextId(textBox.id);
    onSetToolMode('select');
  };

  // Click existing PDF text line in Redact mode -> add permanent redaction box over line
  const handleRedactExistingLine = (line: EditableLineGroup) => {
    const rAnn: RedactionAnnotation = {
      id: `redact_${Date.now()}`,
      type: 'redact',
      pageNumber: activePage,
      x: line.xPct,
      y: line.yPct,
      width: line.wPct,
      height: line.hPct,
      color: '#000000',
      label: line.text.slice(0, 48),
    };
    onAddAnnotation(rAnn);
    onSelectAnnotation(rAnn.id);
  };

  // Scroll container mouse down (supports Hand panning)
  const handleScrollMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (toolMode === 'hand' && scrollContainerRef.current) {
      setIsPanning(true);
      setPanStart({
        x: e.clientX,
        y: e.clientY,
        scrollLeft: scrollContainerRef.current.scrollLeft,
        scrollTop: scrollContainerRef.current.scrollTop,
      });
    }
  };

  const handleScrollMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isPanning && panStart && scrollContainerRef.current) {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      scrollContainerRef.current.scrollLeft = panStart.scrollLeft - dx;
      scrollContainerRef.current.scrollTop = panStart.scrollTop - dy;
    }
  };

  const handleScrollMouseUp = () => {
    setIsPanning(false);
    setPanStart(null);
  };

  // Page canvas Mouse Down
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (toolMode === 'hand' || toolMode === 'editText') return;

    if (toolMode === 'select') {
      // Clicking empty canvas deselects
      onSelectAnnotation(null);
      setEditingTextId(null);
      return;
    }

    const { x, y } = getCoordinatesPct(e);

    if (toolMode === 'text') {
      const newText: TextAnnotation = {
        id: `text_${Date.now()}`,
        type: 'text',
        pageNumber: activePage,
        x,
        y,
        width: 24,
        height: 5,
        text: 'Type text here...',
        fontSize,
        fontFamily,
        color: textColor,
        bold: isBold,
        italic: isItalic,
      };
      onAddAnnotation(newText);
      onSelectAnnotation(newText.id);
      setEditingTextId(newText.id);
      onSetToolMode('select');
      return;
    }

    if (toolMode === 'note') {
      const newNote: NoteAnnotation = {
        id: `note_${Date.now()}`,
        type: 'note',
        pageNumber: activePage,
        x,
        y,
        width: 4,
        height: 4,
        text: 'Add comment...',
        color: '#f59e0b',
        author: 'Editor',
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      onAddAnnotation(newNote);
      onSelectAnnotation(newNote.id);
      setEditingTextId(newNote.id);
      onSetToolMode('select');
      return;
    }

    if (toolMode === 'draw') {
      setIsDrawing(true);
      setCurrentPoints([{ x, y }]);
      return;
    }

    if (
      toolMode === 'whiteout' ||
      toolMode === 'redact' ||
      toolMode === 'highlight' ||
      toolMode === 'shape'
    ) {
      suppressLineClickRef.current = false;
      setIsDrawing(true);
      setDragStart({ x, y });
      setDragCurrent({ x, y });
    }
  };

  // Page canvas Mouse Move
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { x, y } = getCoordinatesPct(e);

    if (isDrawing && toolMode === 'draw') {
      setCurrentPoints((prev) => [...prev, { x, y }]);
      return;
    }

    if (isDrawing && dragStart) {
      setDragCurrent({ x, y });
      return;
    }

    if (dragAction) {
      const ann = annotations.find((a) => a.id === dragAction.id);
      if (!ann || !('x' in ann)) return;

      if (dragAction.type === 'move') {
        const dx = x - dragAction.startX;
        const dy = y - dragAction.startY;
        const newX = Math.max(0, Math.min(100 - ann.width, dragAction.origX + dx));
        const newY = Math.max(0, Math.min(100 - ann.height, dragAction.origY + dy));
        onUpdateAnnotation({ ...ann, x: newX, y: newY } as Annotation);
      } else if (dragAction.type === 'resize') {
        const dx = x - dragAction.startX;
        const dy = y - dragAction.startY;
        let newX = dragAction.origX;
        let newY = dragAction.origY;
        let newW = dragAction.origW;
        let newH = dragAction.origH;

        if (dragAction.handle.includes('e')) {
          newW = Math.max(2, dragAction.origW + dx);
        }
        if (dragAction.handle.includes('s')) {
          newH = Math.max(2, dragAction.origH + dy);
        }
        if (dragAction.handle.includes('w')) {
          const maxShift = dragAction.origW - 2;
          const shift = Math.min(maxShift, dx);
          newX = Math.max(0, dragAction.origX + shift);
          newW = dragAction.origW - (newX - dragAction.origX);
        }
        if (dragAction.handle.includes('n')) {
          const maxShift = dragAction.origH - 2;
          const shift = Math.min(maxShift, dy);
          newY = Math.max(0, dragAction.origY + shift);
          newH = dragAction.origH - (newY - dragAction.origY);
        }

        onUpdateAnnotation({
          ...ann,
          x: newX,
          y: newY,
          width: Math.min(100 - newX, newW),
          height: Math.min(100 - newY, newH),
        } as Annotation);
      }
    }
  };

  // Page canvas Mouse Up
  const handleMouseUp = () => {
    if (isDrawing && toolMode === 'draw' && currentPoints.length > 1) {
      const newDrawing: DrawingAnnotation = {
        id: `draw_${Date.now()}`,
        type: 'drawing',
        pageNumber: activePage,
        points: currentPoints,
        strokeColor: textColor,
        strokeWidth: strokeWidth,
      };
      onAddAnnotation(newDrawing);
      setCurrentPoints([]);
    }

    if (isDrawing && dragStart && dragCurrent) {
      const dx = Math.abs(dragCurrent.x - dragStart.x);
      const dy = Math.abs(dragCurrent.y - dragStart.y);
      const minX = Math.min(dragStart.x, dragCurrent.x);
      const minY = Math.min(dragStart.y, dragCurrent.y);
      const width = Math.max(2, dx);
      const height = Math.max(1.5, dy);

      if (toolMode === 'redact') {
        // Only treat as an area drag if the pointer moved meaningfully; quick clicks hit line targets cleanly
        if (dx >= 0.8 || dy >= 0.8) {
          suppressLineClickRef.current = true;
          const rAnn: RedactionAnnotation = {
            id: `redact_${Date.now()}`,
            type: 'redact',
            pageNumber: activePage,
            x: minX,
            y: minY,
            width,
            height,
            color: '#000000',
          };
          onAddAnnotation(rAnn);
          onSelectAnnotation(rAnn.id);
        }
      } else if (toolMode === 'whiteout') {
        const wAnn: WhiteoutAnnotation = {
          id: `whiteout_${Date.now()}`,
          type: 'whiteout',
          pageNumber: activePage,
          x: minX,
          y: minY,
          width,
          height,
          color: whiteoutColor || '#ffffff',
        };
        onAddAnnotation(wAnn);
        onSelectAnnotation(wAnn.id);
      } else if (toolMode === 'highlight') {
        const hAnn: HighlightAnnotation = {
          id: `highlight_${Date.now()}`,
          type: 'highlight',
          pageNumber: activePage,
          x: minX,
          y: minY,
          width,
          height,
          color: textColor || '#facc15',
          opacity: 0.35,
        };
        onAddAnnotation(hAnn);
        onSelectAnnotation(hAnn.id);
      } else if (toolMode === 'shape') {
        const sAnn: ShapeAnnotation = {
          id: `shape_${Date.now()}`,
          type: 'shape',
          shapeType,
          pageNumber: activePage,
          x: minX,
          y: minY,
          width,
          height,
          strokeColor: textColor || '#2563eb',
          strokeWidth,
        };
        onAddAnnotation(sAnn);
        onSelectAnnotation(sAnn.id);
      }
      setDragStart(null);
      setDragCurrent(null);
    }

    setIsDrawing(false);
    setDragAction(null);
  };

  // Start moving an annotation directly by dragging it
  const startMove = (e: React.MouseEvent, ann: Annotation & { x: number; y: number }) => {
    if (toolMode !== 'select' || editingTextId === ann.id) return;
    e.stopPropagation();
    onSelectAnnotation(ann.id);
    const { x, y } = getCoordinatesPct(e);
    setDragAction({
      type: 'move',
      id: ann.id,
      startX: x,
      startY: y,
      origX: ann.x,
      origY: ann.y,
    });
  };

  // Start resizing an annotation via corner handle
  const startResize = (
    e: React.MouseEvent,
    ann: Annotation & { x: number; y: number; width: number; height: number },
    handle: ResizeHandle
  ) => {
    e.stopPropagation();
    const { x, y } = getCoordinatesPct(e);
    setDragAction({
      type: 'resize',
      id: ann.id,
      handle,
      startX: x,
      startY: y,
      origX: ann.x,
      origY: ann.y,
      origW: ann.width,
      origH: ann.height,
    });
  };

  const renderResizeHandles = (
    ann: Annotation & { x: number; y: number; width: number; height: number }
  ) => {
    const handles: { pos: ResizeHandle; cls: string }[] = [
      { pos: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
      { pos: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
      { pos: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
      { pos: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
    ];
    return handles.map((h) => (
      <div
        key={h.pos}
        onMouseDown={(e) => startResize(e, ann, h.pos)}
        className={`absolute w-3 h-3 bg-white border-2 border-[#1769bb] rounded-xs shadow-xs z-40 ${h.cls}`}
      />
    ));
  };

  // Reading Mode filter
  const getFilterStyle = () => {
    if (readingMode === 'sepia') return 'sepia(0.4) contrast(0.95) brightness(0.98)';
    if (readingMode === 'dark') return 'invert(0.9) hue-rotate(180deg) contrast(1.1)';
    if (readingMode === 'contrast') return 'contrast(1.35) brightness(1.02)';
    return 'none';
  };

  const pageNumberLabel =
    pageNumbers.format === 'number'
      ? `${activePage}`
      : pageNumbers.format === 'page-n'
      ? `Page ${activePage}`
      : `Page ${activePage} of ${numPages}`;

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Global Multi-Page & OCR Search Bar */}
      {isSearchOpen && (
        <div className="shrink-0 bg-white dark:bg-[#141519] border-b border-[#d6e0ec] dark:border-zinc-800 px-3 py-2 flex flex-wrap items-center gap-2 z-30 shadow-xs">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2 pointer-events-none" />
            <input
              ref={globalSearchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange?.(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.shiftKey) {
                    onPrevSearchMatch?.();
                  } else {
                    onNextSearchMatch?.();
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onCloseSearch?.();
                }
              }}
              placeholder="Find across all pages (including OCR text)..."
              className="w-full pl-8 pr-7 py-1 text-xs border border-zinc-300 dark:border-zinc-700 rounded-lg bg-[#f4f7fb] dark:bg-zinc-900 text-[#1c2b40] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#1769bb] focus:bg-white dark:focus:bg-zinc-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange?.('')}
                className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                title="Clear search query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Match Counter & Navigation Controls */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-300 px-2 min-w-[76px] text-center">
              {!searchQuery.trim()
                ? 'Type to find'
                : searchMatches.length === 0
                ? '0 results'
                : `${activeSearchMatchIndex + 1} of ${searchMatches.length}`}
            </span>
            <button
              type="button"
              disabled={searchMatches.length === 0}
              onClick={() => onPrevSearchMatch?.()}
              className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Previous Match (Shift+Enter)"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={searchMatches.length === 0}
              onClick={() => onNextSearchMatch?.()}
              className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Next Match (Enter)"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {scannedPagesCount > 0 && onRunOcrAll && (
            <button
              type="button"
              disabled={isBatchOcrRunning}
              onClick={onRunOcrAll}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#eef5fc] dark:bg-blue-950/40 hover:bg-[#dcebfb] text-[#1769bb] dark:text-[#7ca8dc] border border-[#d6e0ec] dark:border-blue-900/60 text-[11px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              title="Run OCR on unscanned pages so their text becomes searchable"
            >
              {isBatchOcrRunning ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <ScanText className="w-3 h-3" />
              )}
              <span>
                {isBatchOcrRunning
                  ? 'Scanning OCR...'
                  : `OCR ${scannedPagesCount} unscanned page${scannedPagesCount > 1 ? 's' : ''}`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onCloseSearch?.()}
            className="ml-auto p-1.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close Find Bar (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stage Wrapper */}
      <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Floating OCR & Read Aloud Controller */}
      <div className="absolute top-3 right-4 z-20 flex flex-col items-end gap-2">
        {!isAudioPanelOpen && speechStatus === 'idle' ? (
          <div className="flex items-center gap-2">
            {(isPageScanned || isOcrRunning) && onRunOcrForPage && (
              <button
                type="button"
                disabled={isOcrRunning}
                onClick={() => void onRunOcrForPage(activePage)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1769bb] hover:bg-[#125599] disabled:opacity-75 text-white shadow-md text-xs font-semibold transition-colors cursor-pointer"
                title={`Run OCR on Page ${activePage} to extract text for Search, Edit & Read Aloud`}
              >
                {isOcrRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ScanText className="w-3.5 h-3.5" />
                )}
                <span>{isOcrRunning ? 'Scanning OCR...' : 'Scan Text (OCR)'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isOcrRunning}
              onClick={() => void startReadAloudFrom(0)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/95 dark:bg-[#16171C]/95 backdrop-blur-md border border-[#d6e0ec] dark:border-zinc-700 shadow-md text-xs font-semibold text-[#1c2b40] dark:text-zinc-100 hover:border-[#2675c8] hover:text-[#1769bb] dark:hover:text-[#7ca8dc] disabled:opacity-60 transition-colors cursor-pointer"
              title={`Read Page ${activePage} Aloud`}
            >
              <Volume2 className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
              <span>Read Aloud</span>
            </button>
          </div>
        ) : (
          <div className="bg-white/95 dark:bg-[#16171C]/95 backdrop-blur-md border border-[#d6e0ec] dark:border-zinc-700 rounded-xl shadow-lg p-2.5 w-72 sm:w-80 text-xs text-[#1c2b40] dark:text-zinc-100">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#123b70] dark:text-zinc-100">
                <Volume2 className="w-3.5 h-3.5 text-[#1769bb] dark:text-[#7ca8dc]" />
                <span>
                  Read Aloud · Page {activePage}
                  {isPageOcrProcessed ? ' (OCR)' : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopReadAloud();
                  setIsAudioPanelOpen(false);
                }}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Close Read Aloud"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isOcrRunning}
                onClick={handleTogglePlayPause}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1769bb] hover:bg-[#125599] disabled:opacity-60 text-white font-semibold transition-colors cursor-pointer"
                title={
                  speechStatus === 'speaking'
                    ? 'Pause'
                    : speechStatus === 'paused'
                    ? 'Resume'
                    : 'Play Page'
                }
              >
                {isOcrRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>OCR...</span>
                  </>
                ) : speechStatus === 'speaking' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>{speechStatus === 'paused' ? 'Resume' : 'Play'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={stopReadAloud}
                disabled={speechStatus === 'idle'}
                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                title="Stop Reading"
              >
                <Square className="w-3.5 h-3.5" />
              </button>

              {/* Speed Selector */}
              <div className="flex items-center gap-0.5 ml-auto bg-[#f4f7fb] dark:bg-zinc-800/80 p-0.5 rounded-lg border border-[#e5ebf2] dark:border-zinc-700">
                {[0.75, 1, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRateChange(r)}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                      speechRate === r
                        ? 'bg-[#1769bb] text-white font-semibold'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-[#123b70] dark:hover:text-white'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>

            {voices.length > 0 && (
              <div className="mt-2">
                <select
                  value={selectedVoiceUri}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] rounded-md border border-[#e5ebf2] dark:border-zinc-700 bg-[#f4f7fb] dark:bg-zinc-900 text-[#1c2b40] dark:text-zinc-200 focus:outline-none focus:border-[#2675c8]"
                  aria-label="Speech Voice"
                >
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {speechNotice ? (
              <p className="mt-2 text-[11px] text-[#1769bb] dark:text-[#7ca8dc] flex items-center gap-1.5">
                {isOcrRunning && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                <span>{speechNotice}</span>
              </p>
            ) : speechChunks.length > 0 ? (
              <div className="mt-2 pt-1.5 border-t border-[#e5ebf2] dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] text-[#718096] dark:text-zinc-400">
                <span className="truncate">
                  {speechStatus === 'idle'
                    ? `${speechChunks.length} section${speechChunks.length > 1 ? 's' : ''} ready`
                    : speechChunks[currentChunkIndex] || ''}
                </span>
                {speechStatus !== 'idle' && (
                  <span className="font-mono tabular-nums shrink-0 text-[#1769bb] dark:text-[#7ca8dc]">
                    {currentChunkIndex + 1}/{speechChunks.length}
                  </span>
                )}
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#718096] dark:text-zinc-400">
                <span>No text layer on Page {activePage}.</span>
                {onRunOcrForPage && !isPageOcrProcessed && (
                  <button
                    type="button"
                    disabled={isOcrRunning}
                    onClick={() => void onRunOcrForPage(activePage)}
                    className="text-[#1769bb] dark:text-[#7ca8dc] font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Run OCR
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        ref={scrollContainerRef}
        onMouseDown={handleScrollMouseDown}
        onMouseMove={handleScrollMouseMove}
        onMouseUp={handleScrollMouseUp}
        onMouseLeave={handleScrollMouseUp}
        className={`flex-1 studio-desk overflow-auto p-6 sm:p-10 pb-24 flex items-start justify-center min-h-full ${
          toolMode === 'hand' ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        className="relative bg-white shadow-[0_18px_50px_-12px_rgba(0,0,0,0.22)] rounded-xs select-none border border-zinc-300/80 dark:border-zinc-800 shrink-0"
        style={{
          width: pageSize.width,
          height: pageSize.height,
          cursor:
            toolMode === 'hand'
              ? isPanning
                ? 'grabbing'
                : 'grab'
              : toolMode === 'text'
              ? 'text'
              : toolMode === 'select' || toolMode === 'editText'
              ? 'default'
              : 'crosshair',
        }}
      >
        {/* PDF Page Canvas */}
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          style={{ filter: getFilterStyle() }}
        />

        {/* Global Search Highlight Overlay (Native & OCR matches on current page) */}
        {searchQuery.trim() !== '' && pageSearchMatches.length > 0 && (
          <div className="absolute inset-0 pointer-events-none z-15">
            {pageSearchMatches.map((match) => {
              const isActiveMatch = match.index === activeSearchMatchIndex;
              return match.rects.map((rect, rectIdx) => (
                <div
                  key={`${match.id}_r_${rectIdx}`}
                  ref={isActiveMatch && rectIdx === 0 ? activeMatchRectRef : undefined}
                  className={`absolute rounded-[2px] transition-all ${
                    isActiveMatch
                      ? 'bg-orange-400/55 ring-2 ring-[#1769bb] border border-orange-600 shadow-xs z-10'
                      : 'bg-amber-300/45 border border-amber-500/70'
                  }`}
                  style={{
                    left: `${rect.xPct}%`,
                    top: `${rect.yPct}%`,
                    width: `${rect.wPct}%`,
                    height: `${rect.hPct}%`,
                  }}
                />
              ));
            })}
          </div>
        )}

        {/* Live Watermark Preview */}
        {watermark.enabled && watermark.text.trim() && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-10">
            <span
              className="font-bold uppercase tracking-widest select-none whitespace-nowrap"
              style={{
                color: watermark.color,
                opacity: watermark.opacity,
                fontSize: `${watermark.fontSize * scaleRatio}px`,
                transform: `rotate(${watermark.rotation}deg)`,
              }}
            >
              {watermark.text}
            </span>
          </div>
        )}

        {/* Live Page Number Preview */}
        {pageNumbers.enabled && (
          <div
            className="absolute pointer-events-none z-10 font-sans"
            style={{
              color: pageNumbers.color,
              fontSize: `${pageNumbers.fontSize * scaleRatio}px`,
              bottom: pageNumbers.position.startsWith('bottom') ? `${20 * scaleRatio}px` : undefined,
              top: pageNumbers.position === 'top-right' ? `${20 * scaleRatio}px` : undefined,
              left:
                pageNumbers.position === 'bottom-left'
                  ? `${36 * scaleRatio}px`
                  : pageNumbers.position === 'bottom-center'
                  ? '50%'
                  : undefined,
              right:
                pageNumbers.position === 'bottom-right' || pageNumbers.position === 'top-right'
                  ? `${36 * scaleRatio}px`
                  : undefined,
              transform: pageNumbers.position === 'bottom-center' ? 'translateX(-50%)' : undefined,
            }}
          >
            {pageNumberLabel}
          </div>
        )}

        {/* Loading Spinner */}
        {isLoadingPage && (
          <div className="absolute inset-0 bg-white/40 dark:bg-slate-900/40 backdrop-blur-2xs flex items-center justify-center z-30">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {/* SVG Overlay for Freehand Drawings, Arrows, Lines & Drag Previews */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-15"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {/* Committed Freehand Drawings */}
          {pageAnnotations
            .filter((a) => a.type === 'drawing')
            .map((draw) => {
              const d = draw as DrawingAnnotation;
              const pointsStr = d.points.map((p) => `${p.x},${p.y}`).join(' ');
              return (
                <polyline
                  key={d.id}
                  points={pointsStr}
                  fill="none"
                  stroke={d.strokeColor}
                  strokeWidth={d.strokeWidth * 0.35}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

          {/* In-Progress Freehand Stroke */}
          {isDrawing && currentPoints.length > 1 && (
            <polyline
              points={currentPoints.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={textColor}
              strokeWidth={strokeWidth * 0.35}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Drag Box / Shape Preview */}
          {isDrawing && dragStart && dragCurrent && (
            <rect
              x={Math.min(dragStart.x, dragCurrent.x)}
              y={Math.min(dragStart.y, dragCurrent.y)}
              width={Math.abs(dragCurrent.x - dragStart.x)}
              height={Math.abs(dragCurrent.y - dragStart.y)}
              fill={
                toolMode === 'redact'
                  ? '#000000'
                  : toolMode === 'whiteout'
                  ? whiteoutColor || '#ffffff'
                  : toolMode === 'highlight'
                  ? textColor || '#facc15'
                  : 'none'
              }
              fillOpacity={
                toolMode === 'redact'
                  ? 0.78
                  : toolMode === 'highlight'
                  ? 0.35
                  : toolMode === 'whiteout'
                  ? 1.0
                  : 0
              }
              stroke={
                toolMode === 'redact'
                  ? '#dc2626'
                  : toolMode === 'shape'
                  ? textColor || '#2563eb'
                  : '#3b82f6'
              }
              strokeWidth="0.4"
              strokeDasharray={toolMode === 'shape' ? undefined : '1.5,1.5'}
            />
          )}
        </svg>

        {/* EDIT TEXT & REDACT MODES: Clickable existing PDF text overlays */}
        {(toolMode === 'editText' || toolMode === 'redact') && (
          <div className="absolute inset-0 z-25 pointer-events-none">
            {editableLines
              .filter((line) => {
                if (toolMode === 'editText') return !replacedBlockIds[line.id];
                const cx = line.xPct + line.wPct / 2;
                const cy = line.yPct + line.hPct / 2;
                return !pageAnnotations.some(
                  (a) =>
                    a.type === 'redact' &&
                    cx >= a.x &&
                    cx <= a.x + a.width &&
                    cy >= a.y &&
                    cy <= a.y + a.height
                );
              })
              .map((line) => (
                <button
                  key={line.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (toolMode === 'redact') {
                      if (suppressLineClickRef.current) {
                        suppressLineClickRef.current = false;
                        return;
                      }
                      handleRedactExistingLine(line);
                    } else {
                      handleEditExistingLine(line);
                    }
                  }}
                  title={
                    toolMode === 'redact'
                      ? `Click to permanently redact: "${line.text}"`
                      : `Click to edit: "${line.text}"`
                  }
                  className={`pointer-events-auto absolute border border-dashed rounded-2xs transition-colors text-left ${
                    toolMode === 'redact'
                      ? 'border-red-500/70 bg-red-500/10 hover:bg-red-600/25 hover:border-red-600 cursor-crosshair'
                      : 'border-blue-400/70 bg-blue-500/5 hover:bg-blue-500/15 hover:border-blue-600 cursor-text'
                  }`}
                  style={{
                    left: `${line.xPct}%`,
                    top: `${line.yPct}%`,
                    width: `${line.wPct}%`,
                    height: `${line.hPct}%`,
                  }}
                />
              ))}
          </div>
        )}

        {/* HTML Annotations Interactive Layer */}
        <div className="absolute inset-0 z-20 pointer-events-auto">
          {pageAnnotations.map((ann) => {
            const isSelected = selectedAnnotationId === ann.id;
            if (ann.type === 'drawing') return null;

            // PERMANENT REDACTION
            if (ann.type === 'redact') {
              const r = ann as RedactionAnnotation;
              return (
                <div
                  key={r.id}
                  onMouseDown={(e) => {
                    if (toolMode === 'redact') {
                      e.stopPropagation();
                      return;
                    }
                    startMove(e, r);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(r.id);
                  }}
                  title="Permanent Redaction (content stripped on PDF export)"
                  className={`absolute flex items-center justify-center overflow-visible transition-shadow ${
                    toolMode === 'select' ? 'cursor-move' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'ring-2 ring-red-500 ring-offset-1 z-30'
                      : 'border border-red-500/70 hover:border-red-400'
                  }`}
                  style={{
                    left: `${r.x}%`,
                    top: `${r.y}%`,
                    width: `${r.width}%`,
                    height: `${r.height}%`,
                    backgroundColor: r.color || '#000000',
                  }}
                >
                  {r.height > 2.2 && r.width > 6 && (
                    <span className="text-[9px] font-mono font-bold tracking-widest text-red-400/90 uppercase select-none pointer-events-none truncate px-1">
                      REDACTED
                    </span>
                  )}
                  {isSelected && (
                    <>
                      {renderResizeHandles(r)}
                      <div className="absolute -top-7 left-0 flex items-center gap-1 bg-slate-900 text-white px-1.5 py-0.5 rounded shadow-lg text-[10px] z-40">
                        <span className="text-red-300 font-semibold px-0.5">Redact</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAnnotation(r.id);
                          }}
                          className="p-0.5 text-red-400 hover:text-red-300"
                          title="Remove Redaction"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            }

            // WHITEOUT
            if (ann.type === 'whiteout') {
              const w = ann as WhiteoutAnnotation;
              return (
                <div
                  key={w.id}
                  onMouseDown={(e) => startMove(e, w)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(w.id);
                  }}
                  className={`absolute cursor-move transition-shadow ${
                    isSelected ? 'ring-2 ring-blue-500 z-30' : 'hover:ring-1 hover:ring-slate-400'
                  }`}
                  style={{
                    left: `${w.x}%`,
                    top: `${w.y}%`,
                    width: `${w.width}%`,
                    height: `${w.height}%`,
                    backgroundColor: w.color || '#ffffff',
                  }}
                >
                  {isSelected && renderResizeHandles(w)}
                </div>
              );
            }

            // HIGHLIGHT
            if (ann.type === 'highlight') {
              const h = ann as HighlightAnnotation;
              return (
                <div
                  key={h.id}
                  onMouseDown={(e) => startMove(e, h)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(h.id);
                  }}
                  className={`absolute cursor-move transition-shadow ${
                    isSelected ? 'ring-2 ring-blue-500 z-30' : 'hover:ring-1 hover:ring-amber-400'
                  }`}
                  style={{
                    left: `${h.x}%`,
                    top: `${h.y}%`,
                    width: `${h.width}%`,
                    height: `${h.height}%`,
                    backgroundColor: h.color || '#facc15',
                    opacity: h.opacity || 0.35,
                  }}
                >
                  {isSelected && renderResizeHandles(h)}
                </div>
              );
            }

            // TEXT ANNOTATION
            if (ann.type === 'text') {
              const t = ann as TextAnnotation;
              const isEditing = editingTextId === t.id;
              const scaledFontPx = (t.fontSize || 12) * scaleRatio;

              return (
                <div
                  key={t.id}
                  onMouseDown={(e) => startMove(e, t)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(t.id);
                  }}
                  className={`absolute cursor-move select-text rounded-2xs transition-all ${
                    isSelected
                      ? 'ring-2 ring-blue-500 bg-blue-50/20 z-30'
                      : 'hover:ring-1 hover:ring-blue-300'
                  }`}
                  style={{
                    left: `${t.x}%`,
                    top: `${t.y}%`,
                    width: `${t.width}%`,
                    minHeight: `${t.height}%`,
                    fontFamily:
                      t.fontFamily === 'Times'
                        ? 'Georgia, "Times New Roman", serif'
                        : t.fontFamily === 'Courier'
                        ? '"JetBrains Mono", monospace'
                        : 'Helvetica, Arial, sans-serif',
                    fontSize: `${scaledFontPx}px`,
                    fontWeight: t.bold ? 'bold' : 'normal',
                    fontStyle: t.italic ? 'italic' : 'normal',
                    color: t.color || '#000000',
                    backgroundColor: t.backgroundColor || 'transparent',
                  }}
                >
                  {isEditing ? (
                    <textarea
                      autoFocus
                      defaultValue={t.text}
                      onMouseDown={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        onUpdateAnnotation({ ...t, text: e.target.value });
                        setEditingTextId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingTextId(null);
                        }
                      }}
                      className="w-full h-full bg-white text-slate-900 border border-blue-500 rounded p-0.5 focus:outline-none resize-none leading-tight"
                      style={{
                        fontSize: `${scaledFontPx}px`,
                        fontFamily: 'inherit',
                        fontWeight: t.bold ? 'bold' : 'normal',
                        fontStyle: t.italic ? 'italic' : 'normal',
                      }}
                      rows={Math.max(1, t.text.split('\n').length)}
                    />
                  ) : (
                    <div
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingTextId(t.id);
                      }}
                      className="whitespace-pre-wrap leading-tight px-0.5"
                    >
                      {t.text}
                    </div>
                  )}

                  {isSelected && !isEditing && (
                    <>
                      {renderResizeHandles(t)}
                      <div className="absolute -top-7 left-0 flex items-center gap-1 bg-slate-900 text-white px-1.5 py-0.5 rounded shadow-lg text-[10px] z-40">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTextId(t.id);
                          }}
                          className="p-0.5 hover:text-blue-400 flex items-center gap-1"
                          title="Edit Text (or double click)"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAnnotation(t.id);
                          }}
                          className="p-0.5 text-red-400 hover:text-red-300"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            }

            // SHAPES (RECTANGLE, CIRCLE, LINE, ARROW)
            if (ann.type === 'shape') {
              const s = ann as ShapeAnnotation;
              const isLineOrArrow = s.shapeType === 'line' || s.shapeType === 'arrow';

              return (
                <div
                  key={s.id}
                  onMouseDown={(e) => startMove(e, s)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(s.id);
                  }}
                  className={`absolute cursor-move ${
                    isSelected ? 'ring-2 ring-blue-500 ring-offset-1 z-30' : ''
                  }`}
                  style={{
                    left: `${s.x}%`,
                    top: `${s.y}%`,
                    width: `${s.width}%`,
                    height: `${s.height}%`,
                    borderWidth: isLineOrArrow ? 0 : `${s.strokeWidth}px`,
                    borderStyle: 'solid',
                    borderColor: s.strokeColor,
                    borderRadius: s.shapeType === 'circle' ? '9999px' : '0px',
                    backgroundColor: !isLineOrArrow && s.fillColor ? s.fillColor : 'transparent',
                  }}
                >
                  {isLineOrArrow && (
                    <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                      {s.shapeType === 'arrow' && (
                        <defs>
                          <marker
                            id={`arrow_${s.id}`}
                            markerWidth="6"
                            markerHeight="6"
                            refX="5"
                            refY="3"
                            orient="auto"
                          >
                            <path d="M0,0 L6,3 L0,6 Z" fill={s.strokeColor} />
                          </marker>
                        </defs>
                      )}
                      <line
                        x1="0"
                        y1="0"
                        x2="100"
                        y2="100"
                        stroke={s.strokeColor}
                        strokeWidth={Math.max(2, s.strokeWidth * 1.5)}
                        vectorEffect="non-scaling-stroke"
                        markerEnd={s.shapeType === 'arrow' ? `url(#arrow_${s.id})` : undefined}
                      />
                    </svg>
                  )}
                  {isSelected && renderResizeHandles(s)}
                </div>
              );
            }

            // SIGNATURE & IMAGES
            if (ann.type === 'signature' || ann.type === 'image') {
              const img = ann as SignatureAnnotation;
              return (
                <div
                  key={img.id}
                  onMouseDown={(e) => startMove(e, img)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(img.id);
                  }}
                  className={`absolute cursor-move ${
                    isSelected ? 'ring-2 ring-blue-500 ring-offset-1 z-30' : 'hover:ring-1 hover:ring-blue-400'
                  }`}
                  style={{
                    left: `${img.x}%`,
                    top: `${img.y}%`,
                    width: `${img.width}%`,
                    height: `${img.height}%`,
                  }}
                >
                  <img
                    src={img.dataUrl}
                    alt={ann.type === 'signature' ? 'Signature' : 'Inserted image'}
                    className="w-full h-full object-contain pointer-events-none"
                  />
                  {isSelected && renderResizeHandles(img)}
                </div>
              );
            }

            // CRYPTOGRAPHIC DIGITAL SIGNATURE CERTIFICATE STAMP
            if (ann.type === 'digitalSignature') {
              const dsig = ann as DigitalSignatureAnnotation;
              return (
                <div
                  key={dsig.id}
                  onMouseDown={(e) => startMove(e, dsig)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(dsig.id);
                  }}
                  title={`Digitally signed by ${dsig.signerName} (${dsig.algorithm})`}
                  className={`absolute cursor-move rounded-md overflow-hidden bg-[#f2f7ff]/95 border border-[#1769bb] shadow-xs flex flex-col select-none ${
                    isSelected ? 'ring-2 ring-[#1769bb] ring-offset-1 z-30' : 'hover:ring-1 hover:ring-[#2675c8]'
                  }`}
                  style={{
                    left: `${dsig.x}%`,
                    top: `${dsig.y}%`,
                    width: `${dsig.width}%`,
                    height: `${dsig.height}%`,
                  }}
                >
                  <div className="bg-[#123b70] text-white px-2 py-0.5 flex items-center justify-between gap-1 shrink-0">
                    <span className="flex items-center gap-1 text-[9px] font-bold tracking-wide truncate">
                      <ShieldCheck className="w-3 h-3 text-emerald-300 shrink-0" />
                      DIGITALLY SIGNED
                    </span>
                    <span className="text-[8px] font-mono text-[#b8d0ef] shrink-0">
                      ECDSA P-256
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 p-1.5 flex items-center gap-2 overflow-hidden">
                    {dsig.visualMarkDataUrl && (
                      <img
                        src={dsig.visualMarkDataUrl}
                        alt="Signer mark"
                        className="h-full w-1/3 object-contain pointer-events-none shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="text-[11px] font-bold text-[#123b70] truncate">
                        {dsig.signerName}
                      </p>
                      <p className="text-[9px] text-[#24364d] truncate">
                        {dsig.reason}
                      </p>
                      <p className="text-[8px] font-mono text-slate-600 truncate">
                        {dsig.signedAt.replace('T', ' ').slice(0, 19)} UTC
                      </p>
                      <p className="text-[8px] font-mono text-[#1769bb] truncate">
                        Cert: {formatFingerprintShort(dsig.certificateFingerprint)}
                      </p>
                    </div>
                  </div>
                  {isSelected && renderResizeHandles(dsig)}
                </div>
              );
            }

            // SECONDARY PDF OVERLAY (LETTERHEAD / SIGNATURE PDF)
            if (ann.type === 'overlay') {
              const ov = ann as OverlayAnnotation;
              return (
                <div
                  key={ov.id}
                  onMouseDown={(e) => startMove(e, ov)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(ov.id);
                  }}
                  title={`${ov.sourceFileName} (Page ${ov.sourcePageNumber})`}
                  className={`absolute cursor-move ${
                    isSelected
                      ? 'ring-2 ring-[#1769bb] ring-offset-1 z-30'
                      : 'hover:ring-1 hover:ring-[#2675c8]/70'
                  }`}
                  style={{
                    left: `${ov.x}%`,
                    top: `${ov.y}%`,
                    width: `${ov.width}%`,
                    height: `${ov.height}%`,
                  }}
                >
                  <img
                    src={ov.previewDataUrl}
                    alt={`PDF Overlay: ${ov.sourceFileName}`}
                    className="w-full h-full object-fill pointer-events-none"
                    style={{ opacity: ov.opacity ?? 1 }}
                  />
                  {isSelected && (
                    <>
                      {renderResizeHandles(ov)}
                      <div className="absolute top-1 left-1 flex items-center gap-1.5 bg-[#123b70] text-white px-2 py-0.5 rounded shadow-lg text-[10px] z-40">
                        <span className="truncate max-w-[140px]">
                          Overlay · {ov.sourceFileName} (p.{ov.sourcePageNumber})
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAnnotation(ov.id);
                          }}
                          className="p-0.5 text-red-300 hover:text-red-200"
                          title="Delete Overlay"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            }

            // STAMPS
            if (ann.type === 'stamp') {
              const st = ann as StampAnnotation;
              return (
                <div
                  key={st.id}
                  onMouseDown={(e) => startMove(e, st)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(st.id);
                  }}
                  className={`absolute cursor-move select-none flex flex-col items-center justify-center border-2 font-bold tracking-widest text-xs uppercase px-2 py-1 rounded-sm rotate-[-8deg] shadow-xs ${
                    isSelected ? 'ring-2 ring-blue-500 z-30' : 'hover:ring-1 hover:ring-slate-400'
                  }`}
                  style={{
                    left: `${st.x}%`,
                    top: `${st.y}%`,
                    width: `${st.width}%`,
                    height: `${st.height}%`,
                    borderColor: st.color,
                    color: st.color,
                    backgroundColor: `${st.color}15`,
                  }}
                >
                  <span className="truncate leading-tight">{st.text}</span>
                  {st.subtitle && (
                    <span className="truncate text-[9px] font-medium tracking-normal normal-case opacity-90 leading-tight mt-0.5 max-w-full">
                      {st.subtitle}
                    </span>
                  )}
                  {isSelected && renderResizeHandles(st)}
                </div>
              );
            }

            // STICKY NOTE / COMMENT
            if (ann.type === 'note') {
              const n = ann as NoteAnnotation;
              const isEditingNote = editingTextId === n.id;

              return (
                <div
                  key={n.id}
                  onMouseDown={(e) => startMove(e, n)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAnnotation(n.id);
                  }}
                  className={`absolute cursor-move z-30`}
                  style={{
                    left: `${n.x}%`,
                    top: `${n.y}%`,
                  }}
                >
                  <div
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingTextId(n.id);
                    }}
                    className={`w-7 h-7 rounded-lg shadow-md flex items-center justify-center text-white transition-transform ${
                      isSelected ? 'scale-110 ring-2 ring-blue-500' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: n.color || '#f59e0b' }}
                    title={n.text}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </div>

                  {/* Popover when selected or editing */}
                  {(isSelected || isEditingNote) && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute left-8 top-0 w-56 bg-amber-50 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg shadow-xl p-2.5 z-40"
                    >
                      <div className="flex items-center justify-between text-[10px] text-amber-800 dark:text-amber-300 font-semibold mb-1">
                        <span>Comment · {n.createdAt || 'Now'}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAnnotation(n.id);
                          }}
                          className="text-red-500 hover:text-red-700"
                          title="Delete Comment"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <textarea
                        autoFocus={isEditingNote}
                        value={n.text}
                        onChange={(e) => onUpdateAnnotation({ ...n, text: e.target.value })}
                        placeholder="Write note..."
                        rows={3}
                        className="w-full text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-amber-200 dark:border-slate-700 rounded p-1.5 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                      />
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>
      </div>
    </div>
    </div>
    </div>
  );
};
