import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  ScanLine,
  Camera,
  Upload,
  RefreshCw,
  RotateCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Check,
  Wifi,
  AlertCircle,
  FilePlus2,
  Layers,
  Sparkles,
} from 'lucide-react';

export type ScanFilterMode = 'original' | 'enhanced' | 'grayscale' | 'bw';

export interface ScannedPageItem {
  id: string;
  rawDataUrl: string;
  processedDataUrl: string;
  filter: ScanFilterMode;
  rotation: number; // 0, 90, 180, 270
  sourceLabel: string;
}

interface DetectedScannerDevice {
  id: string;
  name: string;
  source: 'wia' | 'sane' | 'escl';
  scannerUrl?: string;
}

interface ScanDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  hasActiveDoc: boolean;
  onCompleteScan: (payload: {
    pages: Array<{ dataUrl: string }>;
    mode: 'new' | 'append';
    pageSizeMode: 'letter' | 'a4' | 'fit';
    autoOcr: boolean;
  }) => Promise<void>;
}

async function applyScanImageTransform(
  rawDataUrl: string,
  filter: ScanFilterMode,
  rotation: number
): Promise<string> {
  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const rot = ((rotation % 360) + 360) % 360;
      const swap = rot === 90 || rot === 270;
      const targetW = swap ? img.height : img.width;
      const targetH = swap ? img.width : img.height;

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, targetW);
      canvas.height = Math.max(1, targetH);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();

      if (filter !== 'original') {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          if (filter === 'grayscale') {
            d[i] = lum;
            d[i + 1] = lum;
            d[i + 2] = lum;
          } else if (filter === 'bw') {
            // Crisp document threshold
            const v = lum < 155 ? Math.max(0, (lum - 40) * 0.45) : 255;
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = v;
          } else if (filter === 'enhanced') {
            // Boost contrast & brighten paper background while keeping ink crisp
            const factor = 1.32;
            const nr = Math.min(255, Math.max(0, factor * (r - 128) + 138));
            const ng = Math.min(255, Math.max(0, factor * (g - 128) + 138));
            const nb = Math.min(255, Math.max(0, factor * (b - 128) + 138));
            d[i] = nr;
            d[i + 1] = ng;
            d[i + 2] = nb;
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const ScanDocumentModal: React.FC<ScanDocumentModalProps> = ({
  isOpen,
  onClose,
  hasActiveDoc,
  onCompleteScan,
}) => {
  const [sourceTab, setSourceTab] = useState<'scanner' | 'camera' | 'import'>('scanner');

  // Hardware / eSCL scanner state
  const [devices, setDevices] = useState<DetectedScannerDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [isDetecting, setIsDetecting] = useState(false);
  const [scannerHint, setScannerHint] = useState<string>('');
  const [esclInput, setEsclInput] = useState<string>('');
  const [isConnectingEscl, setIsConnectingEscl] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [dpi, setDpi] = useState<number>(300);
  const [colorMode, setColorMode] = useState<'color' | 'grayscale' | 'bw'>('color');
  const [paperSize, setPaperSize] = useState<'letter' | 'a4'>('letter');
  const [isAcquiring, setIsAcquiring] = useState(false);

  // Camera capture state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStartingCamera, setIsStartingCamera] = useState(false);

  // Scanned page queue & output options
  const [scannedPages, setScannedPages] = useState<ScannedPageItem[]>([]);
  const [defaultFilter, setDefaultFilter] = useState<ScanFilterMode>('enhanced');
  const [pageSizeMode, setPageSizeMode] = useState<'letter' | 'a4' | 'fit'>('letter');
  const [autoOcr, setAutoOcr] = useState<boolean>(true);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const detectLocalScanners = useCallback(async () => {
    setIsDetecting(true);
    setScannerError(null);
    try {
      const res = await fetch('/api/scanner/devices');
      const data = await res.json();
      const found: DetectedScannerDevice[] = Array.isArray(data.devices) ? data.devices : [];
      setDevices((prev) => {
        const esclKept = prev.filter((d) => d.source === 'escl');
        const merged = [...found, ...esclKept];
        if (merged.length > 0 && !selectedDeviceId) {
          setSelectedDeviceId(merged[0].id);
        }
        return merged;
      });
      setScannerHint(data.hint || '');
    } catch {
      setScannerHint('Unable to query local scanner bridge. Use Wi-Fi AirScan (eSCL), Live Camera, or File Import.');
    } finally {
      setIsDetecting(false);
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    if (isOpen) {
      void detectLocalScanners();
    } else {
      stopCameraStream();
    }
  }, [isOpen, detectLocalScanners, stopCameraStream]);

  // Manage live camera lifecycle when switching to/from Camera tab
  useEffect(() => {
    if (!isOpen || sourceTab !== 'camera') {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    async function startCam() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera capture API is unavailable in this browser context.');
        return;
      }
      setIsStartingCamera(true);
      setCameraError(null);
      try {
        stopCameraStream();
        const constraints: MediaStreamConstraints = {
          video: selectedCameraId
            ? { deviceId: { exact: selectedCameraId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        const devs = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) {
          const videoDevs = devs.filter((d) => d.kind === 'videoinput');
          setCameras(videoDevs);
          if (!selectedCameraId && videoDevs[0]) {
            setSelectedCameraId(videoDevs[0].deviceId);
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setCameraError(
            err?.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow camera access or use Import Scan.'
              : err?.message || 'No webcam or document camera detected.'
          );
        }
      } finally {
        if (!cancelled) setIsStartingCamera(false);
      }
    }

    void startCam();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [isOpen, sourceTab, selectedCameraId, stopCameraStream]);

  if (!isOpen) return null;

  const addRawPageToQueue = async (rawDataUrl: string, sourceLabel: string) => {
    const processed = await applyScanImageTransform(rawDataUrl, defaultFilter, 0);
    const item: ScannedPageItem = {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      rawDataUrl,
      processedDataUrl: processed,
      filter: defaultFilter,
      rotation: 0,
      sourceLabel,
    };
    setScannedPages((prev) => [...prev, item]);
  };

  const handleConnectEscl = async () => {
    if (!esclInput.trim()) return;
    setIsConnectingEscl(true);
    setScannerError(null);
    try {
      const res = await fetch('/api/scanner/discover-escl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scannerUrl: esclInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to connect to eSCL network scanner');
      }
      const dev: DetectedScannerDevice = data.device;
      setDevices((prev) => {
        const filtered = prev.filter((d) => d.id !== dev.id);
        return [dev, ...filtered];
      });
      setSelectedDeviceId(dev.id);
      setEsclInput('');
    } catch (err: any) {
      setScannerError(err?.message || 'Could not reach eSCL scanner');
    } finally {
      setIsConnectingEscl(false);
    }
  };

  const handleAcquireFromHardware = async () => {
    const target = devices.find((d) => d.id === selectedDeviceId);
    if (!target) {
      setScannerError('Select a detected scanner or connect an AirScan (eSCL) IP address first.');
      return;
    }

    setIsAcquiring(true);
    setScannerError(null);
    try {
      const res = await fetch('/api/scanner/acquire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: target.source,
          deviceId: target.id,
          scannerUrl: target.scannerUrl,
          dpi,
          colorMode,
          paperSize,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.dataUrl) {
        throw new Error(data.error || 'Scanner acquisition failed');
      }
      await addRawPageToQueue(data.dataUrl, target.name);
    } catch (err: any) {
      setScannerError(err?.message || 'Failed to scan from hardware device');
    } finally {
      setIsAcquiring(false);
    }
  };

  const handleCaptureCameraFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    await addRawPageToQueue(dataUrl, 'Camera Capture');
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve((ev.target?.result as string) || '');
        reader.readAsDataURL(file);
      });
      if (dataUrl) {
        await addRawPageToQueue(dataUrl, file.name);
      }
    }
  };

  const updatePageTransform = async (
    id: string,
    nextFilter: ScanFilterMode,
    nextRotation: number
  ) => {
    const target = scannedPages.find((p) => p.id === id);
    if (!target) return;
    const processed = await applyScanImageTransform(target.rawDataUrl, nextFilter, nextRotation);
    setScannedPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, filter: nextFilter, rotation: nextRotation, processedDataUrl: processed }
          : p
      )
    );
  };

  const applyFilterToAll = async (filter: ScanFilterMode) => {
    setDefaultFilter(filter);
    const updated = await Promise.all(
      scannedPages.map(async (p) => ({
        ...p,
        filter,
        processedDataUrl: await applyScanImageTransform(p.rawDataUrl, filter, p.rotation),
      }))
    );
    setScannedPages(updated);
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= scannedPages.length) return;
    setScannedPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleBuild = async (mode: 'new' | 'append') => {
    if (scannedPages.length === 0) return;
    setIsBuildingPdf(true);
    try {
      await onCompleteScan({
        pages: scannedPages.map((p) => ({ dataUrl: p.processedDataUrl })),
        mode,
        pageSizeMode,
        autoOcr,
      });
      setScannedPages([]);
      onClose();
    } finally {
      setIsBuildingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#eef5fc] dark:bg-blue-950/50 text-[#1769bb] dark:text-[#7ca8dc]">
              <ScanLine className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Direct Scanner & Document Capture
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan directly from USB/WIA/SANE, Wi-Fi AirScan (eSCL), or live document camera into PDF
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Source Tabs */}
        <div className="flex items-center gap-1 p-1.5 mx-6 mt-4 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setSourceTab('scanner')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              sourceTab === 'scanner'
                ? 'bg-white dark:bg-slate-900 text-[#123b70] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            Hardware / Wi-Fi Scanner
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('camera')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              sourceTab === 'camera'
                ? 'bg-white dark:bg-slate-900 text-[#123b70] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Live Camera Scan
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('import')}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              sourceTab === 'import'
                ? 'bg-white dark:bg-slate-900 text-[#123b70] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Import / Mobile Scan
          </button>
        </div>

        {/* Main Workspace Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* TAB 1: HARDWARE / eSCL SCANNER */}
          {sourceTab === 'scanner' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left: Scanner Device Selection + AirScan eSCL */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Scanner Device (WIA · SANE · AirScan)
                  </span>
                  <button
                    type="button"
                    onClick={() => void detectLocalScanners()}
                    disabled={isDetecting}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#1769bb] dark:text-[#7ca8dc] hover:underline cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isDetecting ? 'animate-spin' : ''}`} />
                    {isDetecting ? 'Detecting...' : 'Refresh'}
                  </button>
                </div>

                {devices.length > 0 ? (
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.source.toUpperCase()})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {scannerHint || 'No USB/network scanner selected yet.'}
                  </div>
                )}

                {/* Manual Wi-Fi AirScan (eSCL) IP Entry */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    <Wifi className="w-3.5 h-3.5 text-[#1769bb]" />
                    Connect Wi-Fi / LAN AirScan (eSCL) Scanner IP
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={esclInput}
                      onChange={(e) => setEsclInput(e.target.value)}
                      placeholder="e.g. 192.168.1.45 or http://scanner.local"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleConnectEscl()}
                      disabled={isConnectingEscl || !esclInput.trim()}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {isConnectingEscl ? 'Testing...' : 'Connect'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Scan Quality Settings & Scan Action */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                    Scanner Acquisition Settings
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Resolution</label>
                      <select
                        value={dpi}
                        onChange={(e) => setDpi(Number(e.target.value))}
                        className="w-full px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                      >
                        <option value={150}>150 DPI</option>
                        <option value={200}>200 DPI</option>
                        <option value={300}>300 DPI</option>
                        <option value={600}>600 DPI</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Color Mode</label>
                      <select
                        value={colorMode}
                        onChange={(e) => setColorMode(e.target.value as any)}
                        className="w-full px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        <option value="color">Color</option>
                        <option value="grayscale">Grayscale</option>
                        <option value="bw">B&W Text</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Paper</label>
                      <select
                        value={paperSize}
                        onChange={(e) => setPaperSize(e.target.value as any)}
                        className="w-full px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        <option value="letter">US Letter</option>
                        <option value="a4">A4</option>
                      </select>
                    </div>
                  </div>
                </div>

                {scannerError && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{scannerError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleAcquireFromHardware()}
                    disabled={isAcquiring || devices.length === 0}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {isAcquiring ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ScanLine className="w-4 h-4" />
                    )}
                    {isAcquiring ? 'Scanning Page...' : 'Scan Page from Scanner'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceTab('camera')}
                    className="px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Use Camera
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE CAMERA / DOCUMENT CAMERA */}
          {sourceTab === 'camera' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Camera Device:
                  </span>
                  {cameras.length > 0 ? (
                    <select
                      value={selectedCameraId}
                      onChange={(e) => setSelectedCameraId(e.target.value)}
                      className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      {cameras.map((cam, i) => (
                        <option key={cam.deviceId} value={cam.deviceId}>
                          {cam.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-slate-500">Default Camera</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleCaptureCameraFrame()}
                  disabled={Boolean(cameraError) || isStartingCamera}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Capture Page
                </button>
              </div>

              <div className="relative w-full h-64 bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
                {cameraError ? (
                  <div className="text-center px-6 space-y-2">
                    <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                    <p className="text-xs text-slate-300 max-w-md">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => setSourceTab('import')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1769bb] rounded-lg cursor-pointer"
                    >
                      Import Scan Image Instead
                    </button>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-contain"
                    />
                    {/* Document alignment guide overlay */}
                    <div className="absolute inset-4 border-2 border-dashed border-sky-400/50 rounded-lg pointer-events-none" />
                    {isStartingCamera && (
                      <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center gap-2 text-xs text-white">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Starting camera...
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: IMPORT SCAN FILES / MOBILE CAMERA */}
          {sourceTab === 'import' && (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleImportFiles(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1769bb] rounded-xl cursor-pointer bg-slate-50 dark:bg-slate-950/50 transition-colors"
            >
              <Upload className="w-9 h-9 text-[#1769bb] dark:text-[#7ca8dc] mb-2" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Select Scanned Images or Snap Document Photo
              </span>
              <span className="text-xs text-slate-500 mt-1 text-center">
                Drag & drop PNG, JPG, or WebP scans from your scanner folder, or open mobile camera
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={(e) => {
                  void handleImportFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          )}

          {/* SCANNED PAGES QUEUE & ENHANCEMENT CONTROLS */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Scanned Pages Queue ({scannedPages.length})
                </span>
                <span className="text-[11px] text-slate-500">
                  · Apply document cleanup filters or reorder before saving
                </span>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                {(
                  [
                    { id: 'enhanced', label: 'Crisp Scan' },
                    { id: 'bw', label: 'B&W Text' },
                    { id: 'grayscale', label: 'Grayscale' },
                    { id: 'original', label: 'Original' },
                  ] as Array<{ id: ScanFilterMode; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => void applyFilterToAll(f.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      defaultFilter === f.id
                        ? 'bg-white dark:bg-slate-900 text-[#1769bb] dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {scannedPages.length === 0 ? (
              <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                No scanned pages yet. Acquire a page from your scanner, capture with camera, or import scan images above.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {scannedPages.map((pg, idx) => (
                  <div
                    key={pg.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2 flex flex-col gap-2"
                  >
                    <div className="relative aspect-[3/4] bg-white dark:bg-slate-900 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                      <img
                        src={pg.processedDataUrl}
                        alt={`Scanned page ${idx + 1}`}
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#123b70]/85 text-white rounded">
                        P{idx + 1}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePage(idx, -1)}
                          className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                          title="Move Left"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === scannedPages.length - 1}
                          onClick={() => movePage(idx, 1)}
                          className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                          title="Move Right"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            void updatePageTransform(pg.id, pg.filter, (pg.rotation + 90) % 360)
                          }
                          className="p-1 text-slate-500 hover:text-[#1769bb] cursor-pointer"
                          title="Rotate 90°"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setScannedPages((prev) => prev.filter((item) => item.id !== pg.id))
                          }
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Remove Page"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Page Size:</span>
              <select
                value={pageSizeMode}
                onChange={(e) => setPageSizeMode(e.target.value as any)}
                className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="letter">US Letter (8.5×11")</option>
                <option value="a4">A4 Document</option>
                <option value="fit">Match Scan Dimensions</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoOcr}
                onChange={(e) => setAutoOcr(e.target.checked)}
                className="rounded border-slate-300 text-[#1769bb] focus:ring-[#1769bb]"
              />
              <Sparkles className="w-3.5 h-3.5 text-[#1769bb]" />
              <span>Run OCR automatically (searchable text)</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Cancel
            </button>

            {hasActiveDoc && (
              <button
                type="button"
                disabled={scannedPages.length === 0 || isBuildingPdf}
                onClick={() => void handleBuild('append')}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#123b70] dark:text-white bg-white dark:bg-slate-800 border border-[#d6e0ec] dark:border-slate-700 hover:border-[#1769bb] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#1769bb]" />
                Append to Active PDF
              </button>
            )}

            <button
              type="button"
              disabled={scannedPages.length === 0 || isBuildingPdf}
              onClick={() => void handleBuild('new')}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] disabled:opacity-50 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              {isBuildingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FilePlus2 className="w-3.5 h-3.5" />
              )}
              {isBuildingPdf
                ? 'Creating PDF...'
                : `Create Scanned PDF (${scannedPages.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
