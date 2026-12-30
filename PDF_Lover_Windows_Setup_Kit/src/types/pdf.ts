export type ToolMode =
  | 'select'
  | 'hand'
  | 'editText'
  | 'text'
  | 'whiteout'
  | 'redact'
  | 'highlight'
  | 'draw'
  | 'shape'
  | 'signature'
  | 'overlay'
  | 'stamp'
  | 'note'
  | 'image'
  | 'erase';

export type ShapeType = 'rect' | 'circle' | 'line' | 'arrow';

export interface BaseAnnotation {
  id: string;
  pageNumber: number; // 1-indexed
  x: number; // percentage (0-100)
  y: number; // percentage (0-100)
  width: number; // percentage (0-100)
  height: number; // percentage (0-100)
}

export interface TextAnnotation extends BaseAnnotation {
  type: 'text';
  text: string;
  fontSize: number; // in PDF points (at 100% = 72dpi)
  fontFamily: 'Helvetica' | 'Times' | 'Courier';
  color: string;
  backgroundColor?: string;
  bold?: boolean;
  italic?: boolean;
  textAlign?: 'left' | 'center' | 'right';
}

export interface WhiteoutAnnotation extends BaseAnnotation {
  type: 'whiteout';
  color: string; // #ffffff for whiteout or #0f172a for black redaction
}

export interface RedactionAnnotation extends BaseAnnotation {
  type: 'redact';
  color?: string; // defaults to #000000
  label?: string; // optional preview label before export
}

export interface HighlightAnnotation extends BaseAnnotation {
  type: 'highlight';
  color: string;
  opacity: number;
}

export interface DrawingAnnotation {
  id: string;
  type: 'drawing';
  pageNumber: number;
  points: Array<{ x: number; y: number }>; // normalized percentages 0-100
  strokeColor: string;
  strokeWidth: number;
}

export interface ShapeAnnotation extends BaseAnnotation {
  type: 'shape';
  shapeType: ShapeType;
  strokeColor: string;
  fillColor?: string;
  strokeWidth: number;
  opacity?: number;
}

export interface SignatureAnnotation extends BaseAnnotation {
  type: 'signature';
  dataUrl: string;
}

export interface StampAnnotation extends BaseAnnotation {
  type: 'stamp';
  text: string;
  color: string;
  subtitle?: string;
  rotation?: number;
}

export interface ImageAnnotation extends BaseAnnotation {
  type: 'image';
  dataUrl: string;
}

export interface NoteAnnotation extends BaseAnnotation {
  type: 'note';
  text: string;
  color: string;
  author?: string;
  createdAt?: string;
}

export interface OverlayAnnotation extends BaseAnnotation {
  type: 'overlay';
  pdfBytes: Uint8Array;
  sourceFileName: string;
  sourcePageNumber: number; // 1-indexed page from secondary PDF
  sourcePageCount: number;
  previewDataUrl: string;
  opacity: number; // 0.1 - 1.0
}

export interface DigitalSignatureAnnotation extends BaseAnnotation {
  type: 'digitalSignature';
  signerName: string;
  signerEmail?: string;
  organization?: string;
  reason: string;
  location: string;
  signedAt: string;
  algorithm: 'ECDSA-P256-SHA256';
  certificateFingerprint: string;
  documentHash: string;
  signatureValue: string;
  publicKeyJwk: JsonWebKey;
  visualMarkDataUrl?: string;
}

export interface DigitalSignatureRecord {
  id: string;
  signerName: string;
  signerEmail?: string;
  organization?: string;
  reason: string;
  location: string;
  signedAt: string;
  algorithm: 'ECDSA-P256-SHA256';
  certificateFingerprint: string;
  documentHash: string;
  signatureValue: string;
  publicKeyJwk: JsonWebKey;
  visibleOnPage?: number;
}

export type Annotation =
  | TextAnnotation
  | WhiteoutAnnotation
  | RedactionAnnotation
  | HighlightAnnotation
  | DrawingAnnotation
  | ShapeAnnotation
  | SignatureAnnotation
  | DigitalSignatureAnnotation
  | OverlayAnnotation
  | StampAnnotation
  | ImageAnnotation
  | NoteAnnotation;

export interface PageInfo {
  pageNumber: number; // current sequence 1, 2, 3...
  originalIndex: number; // 0-indexed original position in current fileBytes
  rotation: number; // 0, 90, 180, 270
  width: number; // in points
  height: number; // in points
  thumbnailUrl?: string;
}

export interface ExtractedTextBlock {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName?: string;
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
}

export interface ExtractedTable {
  sheetName: string;
  headers: string[];
  rows: (string | number)[][];
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number; // 0.05 - 0.8
  fontSize: number; // 24 - 96
  rotation: number; // e.g. -45
}

export interface PageNumberConfig {
  enabled: boolean;
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right';
  format: 'number' | 'page-n' | 'page-n-of-total';
  color: string;
  fontSize: number;
}

export interface PdfProtectionConfig {
  enabled: boolean;
  userPassword: string;
  ownerPassword?: string;
  allowPrinting: boolean;
  allowCopying: boolean;
  allowModifying: boolean;
  allowAnnotating: boolean;
}

export type ReviewStatus =
  | 'pending'
  | 'in-review'
  | 'approved'
  | 'changes-requested'
  | 'rejected';

export interface ReviewDecisionEntry {
  id: string;
  decision: Exclude<ReviewStatus, 'pending'>;
  reviewerName: string;
  reviewerRole?: string;
  comment: string;
  timestamp: string;
  pageNumber: number;
  stampAnnotationId?: string;
}

export interface DocumentReviewState {
  status: ReviewStatus;
  decisions: ReviewDecisionEntry[];
}

export interface DocumentState {
  file: File | null;
  fileName: string;
  fileBytes: Uint8Array | null;
  numPages: number;
  pages: PageInfo[];
  annotations: Annotation[];
  digitalSignatures?: DigitalSignatureRecord[];
  extractedText: ExtractedTextBlock[];
  fullTextByPage: Record<number, string>;
  ocrPages?: Record<number, boolean>;
  watermark: WatermarkConfig;
  pageNumbers: PageNumberConfig;
  protection?: PdfProtectionConfig;
  review?: DocumentReviewState;
}

export type ReadingMode = 'default' | 'sepia' | 'dark' | 'contrast';
