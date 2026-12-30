import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  PenTool,
  Type,
  Image as ImageIcon,
  RotateCcw,
  Check,
  ShieldCheck,
  KeyRound,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { DigitalSignatureRecord } from '../types/pdf';
import {
  StoredDigitalIdentity,
  loadOrCreateDigitalIdentity,
  createDigitalIdentity,
  saveDigitalIdentityProfile,
  signDocumentWithIdentity,
  verifyDigitalSignature,
  formatFingerprintShort,
  buildPublicCertificateBundle,
} from '../lib/digitalSignature';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
  initialMode?: 'draw' | 'type' | 'upload' | 'digital';
  currentPdfBytes?: Uint8Array | null;
  activePage?: number;
  existingDigitalSignatures?: DigitalSignatureRecord[];
  onSaveDigitalSignature?: (payload: {
    record: DigitalSignatureRecord;
    placeVisibleStamp: boolean;
    visualMarkDataUrl?: string;
  }) => void;
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialMode = 'draw',
  currentPdfBytes = null,
  activePage = 1,
  existingDigitalSignatures = [],
  onSaveDigitalSignature,
}) => {
  const [mode, setMode] = useState<'draw' | 'type' | 'upload' | 'digital'>(initialMode);
  const [typedName, setTypedName] = useState('John Doe');
  const [typedFont, setTypedFont] = useState<'cursive' | 'serif' | 'italic'>('cursive');
  const [penColor, setPenColor] = useState('#0f172a');
  const [penWidth, setPenWidth] = useState(3);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Digital Certificate Signature state
  const [identity, setIdentity] = useState<StoredDigitalIdentity | null>(null);
  const [signerName, setSignerName] = useState('John Doe');
  const [signerEmail, setSignerEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [reason, setReason] = useState('I approve this document');
  const [location, setLocation] = useState('Digital Workspace');
  const [placeVisibleStamp, setPlaceVisibleStamp] = useState(true);
  const [includeVisualMark, setIncludeVisualMark] = useState(true);
  const [isSigning, setIsSigning] = useState(false);
  const [digitalError, setDigitalError] = useState<string | null>(null);
  const [verifyResults, setVerifyResults] = useState<
    Record<string, { signatureValid: boolean; fingerprintMatches: boolean }>
  >({});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setDigitalError(null);
      void loadOrCreateDigitalIdentity().then((id) => {
        setIdentity(id);
        setSignerName(id.signerName || 'John Doe');
        setSignerEmail(id.signerEmail || '');
        setOrganization(id.organization || '');
      });
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (isOpen && mode === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasDrawn(false);
      }
    }
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    setHasDrawn(true);

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setHasDrawn(false);
    }
  };

  const renderTypedSignatureDataUrl = (name: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = penColor;
    let fontStyle = 'italic 44px "Brush Script MT", "Caveat", cursive';
    if (typedFont === 'serif') {
      fontStyle = 'italic bold 38px "Playfair Display", Georgia, serif';
    } else if (typedFont === 'italic') {
      fontStyle = 'italic 40px "Snell Roundhand", "Bradley Hand", cursive';
    }
    ctx.font = fontStyle;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name || 'Signature', 200, 80);
    return canvas.toDataURL('image/png');
  };

  const handleApply = async () => {
    if (mode === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) return;
      onSave(canvas.toDataURL('image/png'));
      onClose();
    } else if (mode === 'type') {
      const url = renderTypedSignatureDataUrl(typedName || 'Signature');
      if (url) onSave(url);
      onClose();
    } else if (mode === 'digital') {
      if (!identity || !onSaveDigitalSignature) return;
      if (!signerName.trim()) {
        setDigitalError('Please enter the Signer Full Name.');
        return;
      }
      setIsSigning(true);
      setDigitalError(null);
      try {
        const updatedIdentity: StoredDigitalIdentity = {
          ...identity,
          signerName: signerName.trim(),
          signerEmail: signerEmail.trim(),
          organization: organization.trim(),
        };
        saveDigitalIdentityProfile(updatedIdentity);
        setIdentity(updatedIdentity);

        const record = await signDocumentWithIdentity({
          pdfBytes: currentPdfBytes,
          identity: updatedIdentity,
          signerName,
          signerEmail,
          organization,
          reason,
          location,
          visibleOnPage: placeVisibleStamp ? activePage : undefined,
        });

        const visualMarkDataUrl = includeVisualMark
          ? hasDrawn && canvasRef.current
            ? canvasRef.current.toDataURL('image/png')
            : renderTypedSignatureDataUrl(signerName)
          : undefined;

        onSaveDigitalSignature({
          record,
          placeVisibleStamp,
          visualMarkDataUrl,
        });
        onClose();
      } catch (err: any) {
        setDigitalError(err?.message || 'Failed to generate cryptographic signature.');
      } finally {
        setIsSigning(false);
      }
    }
  };

  const handleRotateKeypair = async () => {
    const fresh = await createDigitalIdentity({
      signerName: signerName || 'Document Signer',
      signerEmail,
      organization,
    });
    setIdentity(fresh);
  };

  const handleDownloadPublicCertificate = () => {
    if (!identity) return;
    const bundle = buildPublicCertificateBundle({
      ...identity,
      signerName: signerName.trim() || identity.signerName,
      signerEmail: signerEmail.trim(),
      organization: organization.trim(),
    });
    const blob = new Blob([bundle], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(signerName || 'signer').replace(/[^a-z0-9_-]/gi, '_')}_public_cert.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleVerifyRecord = async (rec: DigitalSignatureRecord) => {
    const res = await verifyDigitalSignature(rec, currentPdfBytes);
    setVerifyResults((prev) => ({
      ...prev,
      [rec.id]: {
        signatureValid: res.signatureValid,
        fingerprintMatches: res.fingerprintMatches,
      },
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          onSave(event.target.result as string);
          onClose();
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {mode === 'digital' ? 'Digital Certificate Signature' : 'Create Signature'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'digital'
                ? 'Sign with an ECDSA P-256 + SHA-256 cryptographic certificate embedded in PDF'
                : 'Draw, type, upload an ink mark, or sign with a Digital Certificate'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1 p-1.5 mx-6 mt-4 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-all cursor-pointer ${
              mode === 'draw'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            Draw
          </button>
          <button
            type="button"
            onClick={() => setMode('type')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-all cursor-pointer ${
              mode === 'type'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Type
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-all cursor-pointer ${
              mode === 'upload'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Upload
          </button>
          <button
            type="button"
            onClick={() => setMode('digital')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              mode === 'digital'
                ? 'bg-[#1769bb] text-white shadow-xs'
                : 'text-[#1769bb] dark:text-[#7ca8dc] hover:bg-white/60 dark:hover:bg-slate-900/40'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Digital ID
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {mode === 'draw' && (
            <div>
              <div className="relative border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={480}
                  height={180}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                  className="w-full h-[180px] cursor-crosshair"
                />
                <div className="absolute bottom-3 left-4 text-xs text-slate-400 pointer-events-none select-none">
                  Sign above this line
                </div>
                <div className="absolute bottom-7 left-4 right-4 h-px bg-slate-300 dark:bg-slate-700 pointer-events-none" />
              </div>

              <div className="flex items-center justify-between mt-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Color:</span>
                  {[
                    { color: '#0f172a', name: 'Black' },
                    { color: '#1e40af', name: 'Blue' },
                    { color: '#991b1b', name: 'Red' },
                  ].map((c) => (
                    <button
                      type="button"
                      key={c.color}
                      onClick={() => setPenColor(c.color)}
                      className={`w-6 h-6 rounded-full border ${
                        penColor === c.color ? 'ring-2 ring-blue-500 ring-offset-2' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c.color }}
                      title={c.name}
                    />
                  ))}
                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                  <span className="text-xs text-slate-500">Thickness:</span>
                  {[2, 3, 5].map((w) => (
                    <button
                      type="button"
                      key={w}
                      onClick={() => setPenWidth(w)}
                      className={`px-2 py-0.5 text-xs rounded border ${
                        penWidth === w
                          ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-500 text-blue-600 dark:text-blue-400'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>
            </div>
          )}

          {mode === 'type' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Your Full Legal Name
                </label>
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Enter name to sign..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs text-slate-500">Select Signature Style</span>
                {[
                  { id: 'cursive', label: 'Classic Script', fontStyle: 'italic 32px "Brush Script MT", cursive' },
                  { id: 'serif', label: 'Executive Formal', fontStyle: 'italic bold 28px Georgia, serif' },
                  { id: 'italic', label: 'Handwritten Flow', fontStyle: 'italic 28px "Snell Roundhand", cursive' },
                ].map((f) => (
                  <div
                    key={f.id}
                    onClick={() => setTypedFont(f.id as any)}
                    className={`p-3 rounded-lg border cursor-pointer transition-all ${
                      typedFont === f.id
                        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 ring-1 ring-blue-500'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        style={{ fontFamily: f.fontStyle }}
                        className="text-2xl text-slate-900 dark:text-slate-100"
                      >
                        {typedName || 'Signature'}
                      </span>
                      {typedFont === f.id && <Check className="w-4 h-4 text-blue-600" />}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode === 'upload' && (
            <div className="text-center py-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950">
              <ImageIcon className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Upload image of signature
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">PNG, JPG, or transparent image up to 5MB</p>
              <label className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 cursor-pointer shadow-xs transition-colors">
                Browse Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {mode === 'digital' && (
            <div className="space-y-4">
              {/* Signer Certificate Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Signer Full Name *
                  </label>
                  <input
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Full legal name"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Signer Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={signerEmail}
                    onChange={(e) => setSignerEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Organization / Title
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Company or Role"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Signing Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City / Workspace"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Reason for Signing
                </label>
                <div className="flex gap-2">
                  <select
                    value={
                      [
                        'I approve this document',
                        'I have reviewed this document',
                        'I am the author of this document',
                        'Certified true copy',
                      ].includes(reason)
                        ? reason
                        : 'custom'
                    }
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setReason(e.target.value);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="I approve this document">I approve this document</option>
                    <option value="I have reviewed this document">I have reviewed this document</option>
                    <option value="I am the author of this document">I am the author</option>
                    <option value="Certified true copy">Certified true copy</option>
                    <option value="custom">Custom reason</option>
                  </select>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
                  />
                </div>
              </div>

              {/* Placement Options */}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={placeVisibleStamp}
                    onChange={(e) => setPlaceVisibleStamp(e.target.checked)}
                    className="rounded border-slate-300 text-[#1769bb] focus:ring-[#1769bb]"
                  />
                  <span>Place visible certificate stamp on Page {activePage}</span>
                </label>

                {placeVisibleStamp && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeVisualMark}
                      onChange={(e) => setIncludeVisualMark(e.target.checked)}
                      className="rounded border-slate-300 text-[#1769bb] focus:ring-[#1769bb]"
                    />
                    <span>Include handwritten/script mark inside stamp</span>
                  </label>
                )}
              </div>

              {/* Active Cryptographic Identity Card */}
              <div className="p-3.5 rounded-xl border border-[#d6e0ec] dark:border-blue-900/50 bg-[#eef5fc]/60 dark:bg-blue-950/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc]" />
                    <span className="text-xs font-semibold text-[#123b70] dark:text-blue-200">
                      Personal ECDSA P-256 Digital ID
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadPublicCertificate}
                      className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-[#d6e0ec] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Export Cert
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRotateKeypair()}
                      className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-[#d6e0ec] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      New Key
                    </button>
                  </div>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Fingerprint: {identity ? formatFingerprintShort(identity.fingerprint) : 'Initializing...'} · SHA-256
                </div>
              </div>

              {/* Existing Signatures on Document + Live Verification */}
              {existingDigitalSignatures.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Applied Digital Signatures ({existingDigitalSignatures.length})
                  </span>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {existingDigitalSignatures.map((rec) => {
                      const v = verifyResults[rec.id];
                      return (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {rec.signerName} · {rec.reason}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500 truncate">
                              Cert {formatFingerprintShort(rec.certificateFingerprint)} ·{' '}
                              {rec.visibleOnPage ? `Page ${rec.visibleOnPage}` : 'Document-level'}
                            </p>
                          </div>
                          {v ? (
                            <span
                              className={`flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                                v.signatureValid && v.fingerprintMatches
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {v.signatureValid && v.fingerprintMatches ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Verified
                                </>
                              ) : (
                                <>
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Invalid
                                </>
                              )}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleVerifyRecord(rec)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-[#1769bb] dark:text-[#7ca8dc] hover:underline shrink-0 cursor-pointer"
                            >
                              Verify
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {digitalError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{digitalError}</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          {mode !== 'upload' && (
            <button
              type="button"
              onClick={() => void handleApply()}
              disabled={(mode === 'draw' && !hasDrawn) || isSigning}
              className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#1769bb] hover:bg-[#125599] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              {mode === 'digital' && <ShieldCheck className="w-3.5 h-3.5" />}
              {mode === 'digital'
                ? isSigning
                  ? 'Signing Document...'
                  : placeVisibleStamp
                  ? 'Sign & Place Digital Certificate'
                  : 'Apply Invisible Digital Signature'
                : 'Place Signature on Document'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
