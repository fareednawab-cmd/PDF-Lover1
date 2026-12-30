import { pdfjsLib } from './pdfWorker';
import {
  PDFDocument,
  rgb,
  StandardFonts,
  degrees,
  PDFPage,
} from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import {
  Annotation,
  ExtractedTextBlock,
  PageInfo,
  TextAnnotation,
  WhiteoutAnnotation,
  RedactionAnnotation,
  HighlightAnnotation,
  DrawingAnnotation,
  ShapeAnnotation,
  SignatureAnnotation,
  DigitalSignatureAnnotation,
  DigitalSignatureRecord,
  OverlayAnnotation,
  StampAnnotation,
  ImageAnnotation,
  NoteAnnotation,
  WatermarkConfig,
  PageNumberConfig,
  PdfProtectionConfig,
  DocumentReviewState,
} from '../types/pdf';

// Parse hex color into RGB 0-1
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export class PdfEngine {
  // Load document from Uint8Array (pass copy so pdf.js worker doesn't detach the original buffer)
  static async loadPdfJsDocument(bytes: Uint8Array) {
    const dataCopy = new Uint8Array(bytes);
    const isDesktop =
      typeof window !== 'undefined' && Boolean((window as any).pdfLoverDesktop?.isDesktop);
    const loadingTask = pdfjsLib.getDocument({
      data: dataCopy,
      cMapUrl: isDesktop
        ? '/cmaps/'
        : `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/cmaps/`,
      cMapPacked: true,
    });
    return await loadingTask.promise;
  }

  // Render a specific page to an HTML5 canvas
  static async renderPageToCanvas(
    pdfDoc: any,
    pageNumber: number,
    canvas: HTMLCanvasElement,
    scale: number = 1.5,
    rotation: number = 0
  ) {
    const page = await pdfDoc.getPage(pageNumber);
    const totalRotation = (page.rotate + rotation) % 360;
    const viewport = page.getViewport({ scale, rotation: totalRotation });
    const baseViewport = page.getViewport({ scale: 1.0, rotation: totalRotation });

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not get 2D context');

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: context,
      viewport: viewport,
    }).promise;

    return {
      width: viewport.width,
      height: viewport.height,
      originalWidth: baseViewport.width,
      originalHeight: baseViewport.height,
    };
  }

  // Render a specific PDF page offscreen as JPEG base64 for OCR
  static async renderPageToImage(
    pdfDoc: any,
    pageNumber: number,
    scale: number = 2.0,
    rotation: number = 0
  ): Promise<{
    base64: string;
    mimeType: 'image/jpeg';
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
  }> {
    const page = await pdfDoc.getPage(pageNumber);
    const totalRotation = (page.rotate + rotation) % 360;
    const viewport = page.getViewport({ scale, rotation: totalRotation });
    const baseViewport = page.getViewport({ scale: 1.0, rotation: totalRotation });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create 2D canvas context for OCR');

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: context,
      viewport,
    }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const base64 = dataUrl.split(',')[1] || '';

    return {
      base64,
      mimeType: 'image/jpeg',
      width: viewport.width,
      height: viewport.height,
      originalWidth: baseViewport.width,
      originalHeight: baseViewport.height,
    };
  }

  // Render a secondary PDF page as a transparent PNG preview for the Overlay tool
  static async renderOverlayPreview(
    bytes: Uint8Array,
    pageNumber: number = 1,
    scale: number = 1.5
  ): Promise<{
    previewDataUrl: string;
    pageCount: number;
    width: number;
    height: number;
  }> {
    const pdfDoc = await this.loadPdfJsDocument(bytes);
    const clampedPage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const page = await pdfDoc.getPage(clampedPage);
    const viewport = page.getViewport({ scale });
    const baseViewport = page.getViewport({ scale: 1.0 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create 2D canvas context for overlay preview');

    // Keep transparent background so vector letterheads & signatures overlay cleanly
    context.clearRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: context,
      viewport,
    }).promise;

    return {
      previewDataUrl: canvas.toDataURL('image/png'),
      pageCount: pdfDoc.numPages,
      width: baseViewport.width,
      height: baseViewport.height,
    };
  }

  // Extract text elements from all pages for inline editing, Word/Excel export, and search
  static async extractDocumentText(pdfDoc: any): Promise<{
    blocks: ExtractedTextBlock[];
    textByPage: Record<number, string>;
    pageSizes: Record<number, { width: number; height: number }>;
  }> {
    const blocks: ExtractedTextBlock[] = [];
    const textByPage: Record<number, string> = {};
    const pageSizes: Record<number, { width: number; height: number }> = {};

    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const textContent = await page.getTextContent();
      const viewport = page.getViewport({ scale: 1.0 });
      pageSizes[i] = { width: viewport.width, height: viewport.height };

      let pageAccumulator = '';

      for (const item of textContent.items) {
        if ('str' in item && item.str.trim()) {
          const tx = item.transform; // [scaleX, skewY, skewX, scaleY, tx, ty]
          const fontSize = Math.sqrt(tx[0] * tx[0] + tx[1] * tx[1]) || 12;
          const x = tx[4];
          // tx[5] is text baseline from bottom; convert to top-left box top
          const topY = viewport.height - tx[5] - fontSize * 0.85;

          blocks.push({
            text: item.str,
            x,
            y: Math.max(0, topY),
            width: item.width || item.str.length * (fontSize * 0.52),
            height: item.height || fontSize * 1.15,
            fontSize,
            fontName: item.fontName,
            pageNumber: i,
            pageWidth: viewport.width,
            pageHeight: viewport.height,
          });

          pageAccumulator += item.str + (item.hasEOL ? '\n' : ' ');
        }
      }

      textByPage[i] = pageAccumulator.trim();
    }

    return { blocks, textByPage, pageSizes };
  }

  // Generate thumbnail data URL for sidebar preview
  static async renderThumbnail(pdfDoc: any, pageNumber: number): Promise<string> {
    const page = await pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 0.25 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  // Commit current page transformations (reorder, rotate, duplicate, delete) into clean PDF bytes
  static async commitPageStructure(
    originalBytes: Uint8Array,
    pages: PageInfo[]
  ): Promise<Uint8Array> {
    const srcDoc = await PDFDocument.load(originalBytes);
    const newDoc = await PDFDocument.create();
    const pageIndices = pages.map((p) => p.originalIndex);
    const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);

    pages.forEach((pageInfo, newIdx) => {
      const page = copiedPages[newIdx];
      const currentRotation = page.getRotation().angle;
      page.setRotation(degrees((currentRotation + pageInfo.rotation) % 360));
      newDoc.addPage(page);
    });

    return await newDoc.save();
  }

  // Insert a real blank page after a given page index
  static async insertBlankPage(
    originalBytes: Uint8Array,
    pages: PageInfo[],
    afterPageNumber?: number
  ): Promise<Uint8Array> {
    const committedBytes = await this.commitPageStructure(originalBytes, pages);
    const doc = await PDFDocument.load(committedBytes);
    const refPage = doc.getPage(Math.max(0, (afterPageNumber || doc.getPageCount()) - 1));
    const { width, height } = refPage ? refPage.getSize() : { width: 612, height: 792 };
    const insertIdx = afterPageNumber ? Math.min(doc.getPageCount(), afterPageNumber) : doc.getPageCount();
    doc.insertPage(insertIdx, [width, height]);
    return await doc.save();
  }

  // Merge another PDF onto the end of the current PDF
  static async mergePdfs(
    baseBytes: Uint8Array,
    pages: PageInfo[],
    appendBytes: Uint8Array
  ): Promise<Uint8Array> {
    const committedBytes = await this.commitPageStructure(baseBytes, pages);
    const baseDoc = await PDFDocument.load(committedBytes);
    const appendDoc = await PDFDocument.load(appendBytes);
    const indices = appendDoc.getPageIndices();
    const copied = await baseDoc.copyPages(appendDoc, indices);
    copied.forEach((p) => baseDoc.addPage(p));
    return await baseDoc.save();
  }

  // Build a new PDF directly from scanned or imported images
  static async createPdfFromImages(
    images: Array<{ dataUrl: string }>,
    pageSizeMode: 'letter' | 'a4' | 'fit' = 'letter'
  ): Promise<Uint8Array> {
    const newDoc = await PDFDocument.create();
    await this.appendEmbeddedImages(newDoc, images, pageSizeMode);
    return await newDoc.save();
  }

  // Append scanned or imported images as new pages at the end of an existing PDF
  static async appendImagesToPdf(
    originalBytes: Uint8Array,
    pages: PageInfo[],
    images: Array<{ dataUrl: string }>,
    pageSizeMode: 'letter' | 'a4' | 'fit' = 'letter'
  ): Promise<Uint8Array> {
    const committedBytes = await this.commitPageStructure(originalBytes, pages);
    const targetDoc = await PDFDocument.load(committedBytes);
    await this.appendEmbeddedImages(targetDoc, images, pageSizeMode);
    return await targetDoc.save();
  }

  private static async appendEmbeddedImages(
    doc: PDFDocument,
    images: Array<{ dataUrl: string }>,
    pageSizeMode: 'letter' | 'a4' | 'fit'
  ): Promise<void> {
    const margin = 18;
    for (const img of images) {
      const dataUrl = img.dataUrl;
      let embedded;
      if (dataUrl.includes('data:image/png')) {
        const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        embedded = await doc.embedPng(bytes);
      } else {
        const base64 = dataUrl.replace(/^data:image\/[^;]+;base64,/, '');
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        embedded = await doc.embedJpg(bytes);
      }

      const imgDims = embedded.scale(1);
      const isLandscape = imgDims.width > imgDims.height;

      let pageW: number;
      let pageH: number;
      if (pageSizeMode === 'fit') {
        pageW = Math.max(200, imgDims.width);
        pageH = Math.max(200, imgDims.height);
      } else if (pageSizeMode === 'a4') {
        pageW = isLandscape ? 841.89 : 595.28;
        pageH = isLandscape ? 595.28 : 841.89;
      } else {
        pageW = isLandscape ? 792 : 612;
        pageH = isLandscape ? 612 : 792;
      }

      const page = doc.addPage([pageW, pageH]);
      const usableW = pageSizeMode === 'fit' ? pageW : pageW - margin * 2;
      const usableH = pageSizeMode === 'fit' ? pageH : pageH - margin * 2;
      const scale = Math.min(usableW / imgDims.width, usableH / imgDims.height);
      const drawW = imgDims.width * scale;
      const drawH = imgDims.height * scale;

      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  // Save modified PDF with burned annotations, watermarks, page numbers, page reordering, rotations, digital signatures, and optional encryption
  static async burnAndSavePdf(
    originalBytes: Uint8Array,
    pages: PageInfo[],
    annotations: Annotation[],
    watermark?: WatermarkConfig,
    pageNumbers?: PageNumberConfig,
    protection?: PdfProtectionConfig,
    digitalSignatures?: DigitalSignatureRecord[],
    review?: DocumentReviewState
  ): Promise<Uint8Array> {
    const srcDoc = await PDFDocument.load(originalBytes);
    const newDoc = await PDFDocument.create();

    // Standard fonts (all variants)
    const fonts = {
      Helvetica: {
        regular: await newDoc.embedFont(StandardFonts.Helvetica),
        bold: await newDoc.embedFont(StandardFonts.HelveticaBold),
        italic: await newDoc.embedFont(StandardFonts.HelveticaOblique),
        boldItalic: await newDoc.embedFont(StandardFonts.HelveticaBoldOblique),
      },
      Times: {
        regular: await newDoc.embedFont(StandardFonts.TimesRoman),
        bold: await newDoc.embedFont(StandardFonts.TimesRomanBold),
        italic: await newDoc.embedFont(StandardFonts.TimesRomanItalic),
        boldItalic: await newDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
      },
      Courier: {
        regular: await newDoc.embedFont(StandardFonts.Courier),
        bold: await newDoc.embedFont(StandardFonts.CourierBold),
        italic: await newDoc.embedFont(StandardFonts.CourierOblique),
        boldItalic: await newDoc.embedFont(StandardFonts.CourierBoldOblique),
      },
    };

    const redactionsByPage = new Map<number, RedactionAnnotation[]>();
    for (const ann of annotations) {
      if (ann.type === 'redact') {
        const list = redactionsByPage.get(ann.pageNumber) || [];
        list.push(ann as RedactionAnnotation);
        redactionsByPage.set(ann.pageNumber, list);
      }
    }

    const canFlattenInBrowser = typeof document !== 'undefined';
    const hasAnyRedactions = redactionsByPage.size > 0;
    const pdfJsDoc =
      hasAnyRedactions && canFlattenInBrowser
        ? await this.loadPdfJsDocument(originalBytes)
        : null;

    const nonRedactedPages = pages.filter(
      (p) => !(pdfJsDoc && (redactionsByPage.get(p.pageNumber)?.length ?? 0) > 0)
    );
    const copiedNonRedacted =
      nonRedactedPages.length > 0
        ? await newDoc.copyPages(
            srcDoc,
            nonRedactedPages.map((p) => p.originalIndex)
          )
        : [];
    let nonRedactedCursor = 0;

    const pageMap: Record<number, PDFPage> = {};

    for (const pageInfo of pages) {
      const pageRedactions = redactionsByPage.get(pageInfo.pageNumber);

      if (pdfJsDoc && pageRedactions && pageRedactions.length > 0) {
        // Permanently flatten page pixels and paint opaque black bars so zero underlying text/vectors survive
        const pdfJsPage = await pdfJsDoc.getPage(pageInfo.originalIndex + 1);
        const totalRotation = (pdfJsPage.rotate + pageInfo.rotation) % 360;
        const renderScale = 2.5;
        const viewport = pdfJsPage.getViewport({ scale: renderScale, rotation: totalRotation });
        const baseViewport = pdfJsPage.getViewport({ scale: 1.0, rotation: totalRotation });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Could not create 2D canvas context for permanent redaction');
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await pdfJsPage.render({
          canvas,
          canvasContext: ctx,
          viewport,
        }).promise;

        for (const r of pageRedactions) {
          const rx = (r.x / 100) * canvas.width;
          const ry = (r.y / 100) * canvas.height;
          const rw = (r.width / 100) * canvas.width;
          const rh = (r.height / 100) * canvas.height;
          ctx.fillStyle = r.color || '#000000';
          ctx.fillRect(Math.floor(rx), Math.floor(ry), Math.ceil(rw), Math.ceil(rh));
        }

        const dataUrl = canvas.toDataURL('image/png');
        const base64 = dataUrl.split(',')[1] || '';
        const pngBytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const pngImage = await newDoc.embedPng(pngBytes);

        const redactedPage = newDoc.addPage([baseViewport.width, baseViewport.height]);
        redactedPage.drawImage(pngImage, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
        pageMap[pageInfo.pageNumber] = redactedPage;
      } else {
        const page = copiedNonRedacted[nonRedactedCursor++];
        const currentRotation = page.getRotation().angle;
        page.setRotation(degrees((currentRotation + pageInfo.rotation) % 360));
        newDoc.addPage(page);
        pageMap[pageInfo.pageNumber] = page;
      }
    }

    const isPointRedacted = (px: number, py: number, pageNumber: number) => {
      const list = redactionsByPage.get(pageNumber);
      if (!list || list.length === 0) return false;
      return list.some(
        (r) => px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height
      );
    };

    // Burn annotations: whiteout first, normal annotations second, redact bars last
    const typeOrder = (t: Annotation['type']) =>
      t === 'whiteout' ? 0 : t === 'redact' ? 2 : 1;
    const sortedAnnotations = [...annotations].sort(
      (a, b) => typeOrder(a.type) - typeOrder(b.type)
    );

    for (const ann of sortedAnnotations) {
      const targetPage = pageMap[ann.pageNumber];
      if (!targetPage) continue;

      // Skip user-added annotations whose center lies inside a permanent redaction region
      if (ann.type !== 'redact') {
        if (ann.type === 'drawing') {
          const d = ann as DrawingAnnotation;
          if (d.points.some((pt) => isPointRedacted(pt.x, pt.y, ann.pageNumber))) {
            continue;
          }
        } else if ('x' in ann && 'width' in ann) {
          const cx = ann.x + ann.width / 2;
          const cy = ann.y + ann.height / 2;
          if (isPointRedacted(cx, cy, ann.pageNumber)) {
            continue;
          }
        }
      }

      const { width: pWidth, height: pHeight } = targetPage.getSize();
      const toPdfX = (pctX: number) => (pctX / 100) * pWidth;
      const toPdfY = (pctY: number, heightPct: number = 0) =>
        pHeight - ((pctY + heightPct) / 100) * pHeight;

      if (ann.type === 'whiteout') {
        const wAnn = ann as WhiteoutAnnotation;
        const x = toPdfX(wAnn.x);
        const y = toPdfY(wAnn.y, wAnn.height);
        const width = (wAnn.width / 100) * pWidth;
        const height = (wAnn.height / 100) * pHeight;
        const c = hexToRgb(wAnn.color || '#ffffff');

        targetPage.drawRectangle({
          x,
          y,
          width,
          height,
          color: rgb(c.r, c.g, c.b),
        });
      } else if (ann.type === 'redact') {
        const rAnn = ann as RedactionAnnotation;
        const x = toPdfX(rAnn.x);
        const y = toPdfY(rAnn.y, rAnn.height);
        const width = (rAnn.width / 100) * pWidth;
        const height = (rAnn.height / 100) * pHeight;
        const c = hexToRgb(rAnn.color || '#000000');

        targetPage.drawRectangle({
          x,
          y,
          width,
          height,
          color: rgb(c.r, c.g, c.b),
        });
      } else if (ann.type === 'highlight') {
        const hAnn = ann as HighlightAnnotation;
        const x = toPdfX(hAnn.x);
        const y = toPdfY(hAnn.y, hAnn.height);
        const width = (hAnn.width / 100) * pWidth;
        const height = (hAnn.height / 100) * pHeight;
        const c = hexToRgb(hAnn.color || '#facc15');

        targetPage.drawRectangle({
          x,
          y,
          width,
          height,
          color: rgb(c.r, c.g, c.b),
          opacity: hAnn.opacity || 0.35,
        });
      } else if (ann.type === 'text') {
        const tAnn = ann as TextAnnotation;
        const x = toPdfX(tAnn.x);
        const topY = pHeight - (tAnn.y / 100) * pHeight;
        const width = (tAnn.width / 100) * pWidth;
        const height = (tAnn.height / 100) * pHeight;
        const c = hexToRgb(tAnn.color || '#000000');

        const familySet = fonts[tAnn.fontFamily || 'Helvetica'] || fonts.Helvetica;
        const font =
          tAnn.bold && tAnn.italic
            ? familySet.boldItalic
            : tAnn.bold
            ? familySet.bold
            : tAnn.italic
            ? familySet.italic
            : familySet.regular;

        if (tAnn.backgroundColor && tAnn.backgroundColor !== 'transparent') {
          const bg = hexToRgb(tAnn.backgroundColor);
          targetPage.drawRectangle({
            x,
            y: topY - height,
            width,
            height,
            color: rgb(bg.r, bg.g, bg.b),
          });
        }

        const lines = tAnn.text.split('\n');
        const size = tAnn.fontSize || 12;
        const lineHeight = size * 1.25;

        lines.forEach((line, lineIdx) => {
          const baselineY = topY - (lineIdx + 1) * lineHeight + size * 0.25;
          // Sanitize characters outside WinAnsi if needed to prevent pdf-lib encoding crash
          const safeLine = line.replace(/[^\x20-\xFF\u2713\u2715]/g, (ch) => {
            if (ch === '✓' || ch === '✔') return 'v';
            if (ch === '✕' || ch === '✖') return 'X';
            if (ch === '●') return '*';
            return ' ';
          });

          // Draw checkmark/cross nicely if symbol
          if (line.trim() === '✓' || line.trim() === '✔') {
            targetPage.drawLine({
              start: { x: x + 2, y: baselineY + size * 0.35 },
              end: { x: x + size * 0.38, y: baselineY + 1 },
              thickness: Math.max(1.8, size * 0.14),
              color: rgb(c.r, c.g, c.b),
            });
            targetPage.drawLine({
              start: { x: x + size * 0.38, y: baselineY + 1 },
              end: { x: x + size * 0.85, y: baselineY + size * 0.78 },
              thickness: Math.max(1.8, size * 0.14),
              color: rgb(c.r, c.g, c.b),
            });
          } else if (line.trim() === '✕' || line.trim() === '✖') {
            targetPage.drawLine({
              start: { x: x + 2, y: baselineY + size * 0.75 },
              end: { x: x + size * 0.75, y: baselineY + 1 },
              thickness: Math.max(1.8, size * 0.14),
              color: rgb(c.r, c.g, c.b),
            });
            targetPage.drawLine({
              start: { x: x + 2, y: baselineY + 1 },
              end: { x: x + size * 0.75, y: baselineY + size * 0.75 },
              thickness: Math.max(1.8, size * 0.14),
              color: rgb(c.r, c.g, c.b),
            });
          } else if (line.trim() === '●') {
            targetPage.drawCircle({
              x: x + size * 0.4,
              y: baselineY + size * 0.38,
              size: size * 0.3,
              color: rgb(c.r, c.g, c.b),
            });
          } else {
            try {
              targetPage.drawText(safeLine, {
                x: x + 2,
                y: baselineY,
                size,
                font,
                color: rgb(c.r, c.g, c.b),
              });
            } catch {
              const ascii = safeLine.replace(/[^\x20-\x7E]/g, ' ');
              targetPage.drawText(ascii, {
                x: x + 2,
                y: baselineY,
                size,
                font,
                color: rgb(c.r, c.g, c.b),
              });
            }
          }
        });
      } else if (ann.type === 'drawing') {
        const dAnn = ann as DrawingAnnotation;
        if (dAnn.points.length > 1) {
          const c = hexToRgb(dAnn.strokeColor || '#000000');
          for (let i = 0; i < dAnn.points.length - 1; i++) {
            const p1 = dAnn.points[i];
            const p2 = dAnn.points[i + 1];
            targetPage.drawLine({
              start: { x: toPdfX(p1.x), y: pHeight - (p1.y / 100) * pHeight },
              end: { x: toPdfX(p2.x), y: pHeight - (p2.y / 100) * pHeight },
              thickness: dAnn.strokeWidth || 2,
              color: rgb(c.r, c.g, c.b),
            });
          }
        }
      } else if (ann.type === 'shape') {
        const sAnn = ann as ShapeAnnotation;
        const x = toPdfX(sAnn.x);
        const y = toPdfY(sAnn.y, sAnn.height);
        const width = (sAnn.width / 100) * pWidth;
        const height = (sAnn.height / 100) * pHeight;
        const stroke = hexToRgb(sAnn.strokeColor || '#2563eb');
        const fill =
          sAnn.fillColor && sAnn.fillColor !== 'transparent'
            ? hexToRgb(sAnn.fillColor)
            : null;

        if (sAnn.shapeType === 'rect') {
          targetPage.drawRectangle({
            x,
            y,
            width,
            height,
            borderWidth: sAnn.strokeWidth || 2,
            borderColor: rgb(stroke.r, stroke.g, stroke.b),
            color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
            opacity: sAnn.opacity ?? 1,
          });
        } else if (sAnn.shapeType === 'circle') {
          targetPage.drawEllipse({
            x: x + width / 2,
            y: y + height / 2,
            xScale: width / 2,
            yScale: height / 2,
            borderWidth: sAnn.strokeWidth || 2,
            borderColor: rgb(stroke.r, stroke.g, stroke.b),
            color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
            opacity: sAnn.opacity ?? 1,
          });
        } else if (sAnn.shapeType === 'line' || sAnn.shapeType === 'arrow') {
          const startX = x;
          const startY = y + height;
          const endX = x + width;
          const endY = y;
          const thickness = sAnn.strokeWidth || 2;

          targetPage.drawLine({
            start: { x: startX, y: startY },
            end: { x: endX, y: endY },
            thickness,
            color: rgb(stroke.r, stroke.g, stroke.b),
          });

          if (sAnn.shapeType === 'arrow') {
            const angle = Math.atan2(endY - startY, endX - startX);
            const headLen = Math.max(8, thickness * 4);
            targetPage.drawLine({
              start: { x: endX, y: endY },
              end: {
                x: endX - headLen * Math.cos(angle - Math.PI / 6),
                y: endY - headLen * Math.sin(angle - Math.PI / 6),
              },
              thickness,
              color: rgb(stroke.r, stroke.g, stroke.b),
            });
            targetPage.drawLine({
              start: { x: endX, y: endY },
              end: {
                x: endX - headLen * Math.cos(angle + Math.PI / 6),
                y: endY - headLen * Math.sin(angle + Math.PI / 6),
              },
              thickness,
              color: rgb(stroke.r, stroke.g, stroke.b),
            });
          }
        }
      } else if (ann.type === 'stamp') {
        const stAnn = ann as StampAnnotation;
        const x = toPdfX(stAnn.x);
        const y = toPdfY(stAnn.y, stAnn.height);
        const width = (stAnn.width / 100) * pWidth;
        const height = (stAnn.height / 100) * pHeight;
        const c = hexToRgb(stAnn.color || '#dc2626');

        targetPage.drawRectangle({
          x,
          y,
          width,
          height,
          borderWidth: 2,
          borderColor: rgb(c.r, c.g, c.b),
          color: rgb(c.r, c.g, c.b),
          opacity: 0.08,
        });

        const safeLabel = stAnn.text.toUpperCase().replace(/[^\x20-\x7E]/g, ' ');
        if (stAnn.subtitle) {
          const safeSub = stAnn.subtitle.replace(/[^\x20-\x7E]/g, ' ').slice(0, 42);
          targetPage.drawText(safeLabel, {
            x: x + 8,
            y: y + height * 0.54,
            size: 11.5,
            font: fonts.Helvetica.bold,
            color: rgb(c.r, c.g, c.b),
          });
          targetPage.drawText(safeSub, {
            x: x + 8,
            y: y + Math.max(5, height * 0.2),
            size: 7.5,
            font: fonts.Helvetica.regular,
            color: rgb(c.r, c.g, c.b),
          });
        } else {
          targetPage.drawText(safeLabel, {
            x: x + 8,
            y: y + height / 2 - 5,
            size: 13,
            font: fonts.Helvetica.bold,
            color: rgb(c.r, c.g, c.b),
          });
        }
      } else if (ann.type === 'note') {
        const nAnn = ann as NoteAnnotation;
        const x = toPdfX(nAnn.x);
        const y = pHeight - (nAnn.y / 100) * pHeight;
        const c = hexToRgb(nAnn.color || '#f59e0b');
        const noteText = nAnn.text || 'Note';

        targetPage.drawRectangle({
          x,
          y: y - 42,
          width: Math.min(200, Math.max(110, noteText.length * 5.2)),
          height: 42,
          color: rgb(1, 0.98, 0.86),
          borderColor: rgb(c.r, c.g, c.b),
          borderWidth: 1,
        });
        targetPage.drawText(`Note: ${noteText.slice(0, 60)}`, {
          x: x + 6,
          y: y - 16,
          size: 8.5,
          font: fonts.Helvetica.regular,
          color: rgb(0.15, 0.15, 0.15),
        });
      } else if (ann.type === 'signature' || ann.type === 'image') {
        const imgAnn = ann as SignatureAnnotation | ImageAnnotation;
        try {
          const imgData = imgAnn.dataUrl;
          let embeddedImg;
          if (imgData.includes('data:image/png')) {
            const base64 = imgData.replace(/^data:image\/png;base64,/, '');
            const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
            embeddedImg = await newDoc.embedPng(bytes);
          } else if (imgData.includes('data:image/jpeg') || imgData.includes('data:image/jpg')) {
            const base64 = imgData.replace(/^data:image\/jpe?g;base64,/, '');
            const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
            embeddedImg = await newDoc.embedJpg(bytes);
          }

          if (embeddedImg) {
            const x = toPdfX(imgAnn.x);
            const y = toPdfY(imgAnn.y, imgAnn.height);
            const width = (imgAnn.width / 100) * pWidth;
            const height = (imgAnn.height / 100) * pHeight;

            targetPage.drawImage(embeddedImg, {
              x,
              y,
              width,
              height,
            });
          }
        } catch (err) {
          console.warn('Failed to embed image/signature onto PDF:', err);
        }
      } else if (ann.type === 'digitalSignature') {
        const dAnn = ann as DigitalSignatureAnnotation;
        const x = toPdfX(dAnn.x);
        const y = toPdfY(dAnn.y, dAnn.height);
        const width = (dAnn.width / 100) * pWidth;
        const height = (dAnn.height / 100) * pHeight;

        // Crisp digital certificate stamp border & soft slate/blue tint
        targetPage.drawRectangle({
          x,
          y,
          width,
          height,
          color: rgb(0.95, 0.975, 1),
          borderColor: rgb(0.09, 0.41, 0.73),
          borderWidth: 1.25,
        });

        // Header bar inside certificate stamp
        const barH = Math.min(16, Math.max(11, height * 0.24));
        targetPage.drawRectangle({
          x,
          y: y + height - barH,
          width,
          height: barH,
          color: rgb(0.07, 0.23, 0.44),
        });
        targetPage.drawText('DIGITALLY SIGNED · ECDSA P-256', {
          x: x + 6,
          y: y + height - barH + 3.5,
          size: Math.min(7.5, Math.max(5.5, barH * 0.48)),
          font: fonts.Helvetica.bold,
          color: rgb(1, 1, 1),
        });

        let textStartX = x + 7;
        const bodyH = height - barH;

        if (dAnn.visualMarkDataUrl) {
          try {
            const base64 = dAnn.visualMarkDataUrl.replace(/^data:image\/[^;]+;base64,/, '');
            const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
            const embeddedMark = dAnn.visualMarkDataUrl.includes('image/png')
              ? await newDoc.embedPng(bytes)
              : await newDoc.embedJpg(bytes);
            const markBoxW = Math.min(width * 0.34, bodyH * 1.6);
            const markBoxH = Math.max(10, bodyH - 8);
            targetPage.drawImage(embeddedMark, {
              x: x + 6,
              y: y + 4,
              width: markBoxW,
              height: markBoxH,
            });
            textStartX = x + markBoxW + 12;
          } catch {
            // ignore optional ink mark failure
          }
        }

        const safeAscii = (s: string) => s.replace(/[^\x20-\x7E]/g, ' ').trim();
        const shortFp = dAnn.certificateFingerprint.slice(0, 16);
        const signedDate = dAnn.signedAt.replace('T', ' ').slice(0, 19) + ' UTC';
        const lineFontSize = Math.min(8, Math.max(5.5, bodyH * 0.14));
        const topBodyY = y + bodyH - lineFontSize - 4;
        const stepY = lineFontSize * 1.32;

        targetPage.drawText(safeAscii(dAnn.signerName).slice(0, 34), {
          x: textStartX,
          y: topBodyY,
          size: lineFontSize + 0.8,
          font: fonts.Helvetica.bold,
          color: rgb(0.06, 0.1, 0.18),
        });
        targetPage.drawText(safeAscii(`Reason: ${dAnn.reason}`).slice(0, 38), {
          x: textStartX,
          y: topBodyY - stepY,
          size: lineFontSize * 0.9,
          font: fonts.Helvetica.regular,
          color: rgb(0.24, 0.3, 0.4),
        });
        targetPage.drawText(safeAscii(`Date: ${signedDate}`).slice(0, 38), {
          x: textStartX,
          y: topBodyY - stepY * 2,
          size: lineFontSize * 0.85,
          font: fonts.Courier.regular,
          color: rgb(0.28, 0.34, 0.44),
        });
        if (bodyH > 42) {
          targetPage.drawText(safeAscii(`Cert: ${shortFp}`).slice(0, 34), {
            x: textStartX,
            y: topBodyY - stepY * 3,
            size: lineFontSize * 0.82,
            font: fonts.Courier.regular,
            color: rgb(0.09, 0.41, 0.73),
          });
        }
      } else if (ann.type === 'overlay') {
        const oAnn = ann as OverlayAnnotation;
        try {
          const overlaySrc = await PDFDocument.load(oAnn.pdfBytes);
          const pageIdx = Math.max(
            0,
            Math.min(overlaySrc.getPageCount() - 1, (oAnn.sourcePageNumber || 1) - 1)
          );
          const [embeddedOverlay] = await newDoc.embedPdf(overlaySrc, [pageIdx]);
          const x = toPdfX(oAnn.x);
          const y = toPdfY(oAnn.y, oAnn.height);
          const width = (oAnn.width / 100) * pWidth;
          const height = (oAnn.height / 100) * pHeight;

          targetPage.drawPage(embeddedOverlay, {
            x,
            y,
            width,
            height,
            opacity: oAnn.opacity ?? 1,
          });
        } catch (err) {
          console.warn('Failed to embed secondary PDF overlay:', err);
        }
      }
    }

    // Apply Watermark & Page Numbers across all pages
    const allPages = newDoc.getPages();
    const totalPages = allPages.length;

    allPages.forEach((page, idx) => {
      const { width: pWidth, height: pHeight } = page.getSize();

      if (watermark?.enabled && watermark.text.trim()) {
        const wc = hexToRgb(watermark.color || '#64748b');
        const fontSize = watermark.fontSize || 54;
        const textWidth = fonts.Helvetica.bold.widthOfTextAtSize(watermark.text, fontSize);
        page.drawText(watermark.text, {
          x: pWidth / 2 - textWidth * 0.35,
          y: pHeight / 2 - fontSize * 0.3,
          size: fontSize,
          font: fonts.Helvetica.bold,
          color: rgb(wc.r, wc.g, wc.b),
          opacity: watermark.opacity ?? 0.2,
          rotate: degrees(watermark.rotation ?? -45),
        });
      }

      if (pageNumbers?.enabled) {
        const pc = hexToRgb(pageNumbers.color || '#475569');
        const pSize = pageNumbers.fontSize || 10;
        const num = idx + 1;
        const label =
          pageNumbers.format === 'number'
            ? `${num}`
            : pageNumbers.format === 'page-n'
            ? `Page ${num}`
            : `Page ${num} of ${totalPages}`;

        const textW = fonts.Helvetica.regular.widthOfTextAtSize(label, pSize);
        let nx = pWidth / 2 - textW / 2;
        let ny = 24;

        if (pageNumbers.position === 'bottom-left') {
          nx = 36;
          ny = 24;
        } else if (pageNumbers.position === 'bottom-right') {
          nx = pWidth - textW - 36;
          ny = 24;
        } else if (pageNumbers.position === 'top-right') {
          nx = pWidth - textW - 36;
          ny = pHeight - 28;
        }

        page.drawText(label, {
          x: nx,
          y: ny,
          size: pSize,
          font: fonts.Helvetica.regular,
          color: rgb(pc.r, pc.g, pc.b),
        });
      }
    });

    // Attach cryptographic Digital Signature Certificate bundle inside the PDF when signed
    const combinedCerts = [
      ...(digitalSignatures || []),
      ...annotations
        .filter((a): a is DigitalSignatureAnnotation => a.type === 'digitalSignature')
        .filter((a) => !(digitalSignatures || []).some((d) => d.signatureValue === a.signatureValue))
        .map((a) => ({
          id: a.id,
          signerName: a.signerName,
          signerEmail: a.signerEmail,
          organization: a.organization,
          reason: a.reason,
          location: a.location,
          signedAt: a.signedAt,
          algorithm: a.algorithm,
          certificateFingerprint: a.certificateFingerprint,
          documentHash: a.documentHash,
          signatureValue: a.signatureValue,
          publicKeyJwk: a.publicKeyJwk,
          visibleOnPage: a.pageNumber,
        })),
    ];

    if (combinedCerts.length > 0) {
      try {
        const bundleJson = JSON.stringify(
          {
            standard: 'PDF-LOVER-ECDSA-P256-CERTIFICATES-V1',
            exportedAt: new Date().toISOString(),
            signatures: combinedCerts,
          },
          null,
          2
        );
        const bundleBytes = new TextEncoder().encode(bundleJson);
        await newDoc.attach(bundleBytes, 'digital-signature-certificates.json', {
          mimeType: 'application/json',
          description: 'ECDSA P-256 + SHA-256 Digital Signature Certificates',
          creationDate: new Date(),
          modificationDate: new Date(),
        });
        newDoc.setKeywords([
          'Digitally Signed',
          ...combinedCerts.map((c) => `Signer:${c.signerName}`),
          ...combinedCerts.map((c) => `Cert:${c.certificateFingerprint.slice(0, 16)}`),
        ]);
      } catch (err) {
        console.warn('Failed to attach digital signature certificate bundle:', err);
      }
    }

    if (review && review.decisions.length > 0) {
      try {
        const reviewJson = JSON.stringify(
          {
            standard: 'PDF-LOVER-REVIEW-AUDIT-V1',
            status: review.status,
            exportedAt: new Date().toISOString(),
            decisions: review.decisions,
          },
          null,
          2
        );
        await newDoc.attach(new TextEncoder().encode(reviewJson), 'review-audit-trail.json', {
          mimeType: 'application/json',
          description: 'Document Approval & Review Decision History',
          creationDate: new Date(),
          modificationDate: new Date(),
        });
        newDoc.setSubject(`Review Status: ${review.status.toUpperCase()}`);
      } catch (err) {
        console.warn('Failed to attach review audit trail:', err);
      }
    }

    const savedBytes = await newDoc.save();

    if (protection?.enabled && (protection.userPassword || protection.ownerPassword)) {
      return await this.encryptPdf(savedBytes, protection);
    }

    return savedBytes;
  }

  // Encrypt PDF bytes with RC4 128-bit user/owner passwords and document permissions
  static async encryptPdf(
    pdfBytes: Uint8Array,
    protection: PdfProtectionConfig
  ): Promise<Uint8Array> {
    const userPw = protection.userPassword || '';
    const ownerPw = protection.ownerPassword?.trim() || userPw;

    return await encryptPDF(pdfBytes, userPw, {
      ownerPassword: ownerPw,
      allowPrinting: protection.allowPrinting,
      allowCopying: protection.allowCopying,
      allowModifying: protection.allowModifying,
      allowAnnotating: protection.allowAnnotating,
      allowFillingForms: protection.allowModifying || protection.allowAnnotating,
      allowExtraction: protection.allowCopying,
      allowAssembly: protection.allowModifying,
      allowHighQualityPrint: protection.allowPrinting,
    });
  }

  // Create a brand new blank PDF
  static async createBlankPdf(pageCount: number = 1): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pageCount; i++) {
      const page = doc.addPage([612, 792]);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      page.drawText(`PDF Lover Blank Document — Page ${i + 1}`, {
        x: 50,
        y: 740,
        size: 10,
        font,
        color: rgb(0.6, 0.6, 0.6),
      });
    }
    return await doc.save();
  }

  // Compress & optimize PDF using object streams
  static async compressPdf(bytes: Uint8Array): Promise<Uint8Array> {
    const src = await PDFDocument.load(bytes);
    const optimized = await PDFDocument.create();
    const copied = await optimized.copyPages(src, src.getPageIndices());
    copied.forEach((p) => optimized.addPage(p));
    return await optimized.save({ useObjectStreams: true, addDefaultPage: false });
  }
}
