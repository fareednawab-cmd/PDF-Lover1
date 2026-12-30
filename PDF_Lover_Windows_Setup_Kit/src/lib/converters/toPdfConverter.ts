import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from 'pdf-lib';
import { PptConverter } from './pptConverter';

export type ConversionSourceCategory =
  | 'auto'
  | 'word'
  | 'excel'
  | 'ppt'
  | 'image'
  | 'web'
  | 'text';

export interface ToPdfConversionOptions {
  pageSize?: 'letter' | 'a4' | 'fit';
  orientation?: 'auto' | 'portrait' | 'landscape';
  marginMode?: 'none' | 'small' | 'normal';
  includeGridlines?: boolean;
}

export interface ConvertedPdfResult {
  pdfBytes: Uint8Array;
  outputFileName: string;
  pageCount: number;
  summary: string;
}

const PAGE_DIMENSIONS = {
  letter: { w: 612, h: 792 },
  a4: { w: 595.28, h: 841.89 },
};

function getPageDims(
  pageSize: 'letter' | 'a4' = 'letter',
  landscape: boolean = false
): { width: number; height: number } {
  const base = PAGE_DIMENSIONS[pageSize] || PAGE_DIMENSIONS.letter;
  return landscape
    ? { width: base.h, height: base.w }
    : { width: base.w, height: base.h };
}

function sanitizeForWinAnsi(text: string, font?: PDFFont): string {
  const replaced = text
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↑/g, '^')
    .replace(/↓/g, 'v')
    .replace(/✓|✔/g, '[x]')
    .replace(/✗|✘/g, '[ ]')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~=')
    .replace(/…/g, '...')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ');

  if (!font) {
    return replaced.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
  }

  let safe = '';
  for (const ch of replaced) {
    try {
      font.encodeText(ch);
      safe += ch;
    } catch {
      safe += ' ';
    }
  }
  return safe;
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizeForWinAnsi(text, font);
  const rawParagraphs = safe.split(/\r?\n/);
  const result: string[] = [];

  for (const para of rawParagraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      result.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) result.push(current);
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          current = word;
        } else {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) result.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) result.push(current);
  }
  return result;
}

function dataUrlToUint8Array(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mime };
}

async function normalizeImageFileToDataUrl(
  file: File
): Promise<{ dataUrl: string; mime: 'image/png' | 'image/jpeg' }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read image ${file.name}`));
    reader.readAsDataURL(file);
  });

  if (
    rawDataUrl.startsWith('data:image/png;base64,') ||
    rawDataUrl.startsWith('data:image/jpeg;base64,') ||
    rawDataUrl.startsWith('data:image/jpg;base64,')
  ) {
    return {
      dataUrl: rawDataUrl.replace('data:image/jpg;', 'data:image/jpeg;'),
      mime: rawDataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
    };
  }

  // Convert WEBP, GIF, BMP, SVG, ICO, etc. cleanly via canvas
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1000;
      canvas.height = img.naturalHeight || 800;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      resolve({
        dataUrl: canvas.toDataURL('image/png'),
        mime: 'image/png',
      });
    };
    img.onerror = () => reject(new Error(`Unsupported or corrupt image: ${file.name}`));
    img.src = rawDataUrl;
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function markdownToSimpleHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inCode = false;
  let inUl = false;
  let inOl = false;
  let tableRows: string[][] = [];

  const flushLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  const flushTable = () => {
    if (tableRows.length === 0) return;
    htmlParts.push('<table>');
    tableRows.forEach((cells, rIdx) => {
      const tag = rIdx === 0 ? 'th' : 'td';
      htmlParts.push(
        `<tr>${cells.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join('')}</tr>`
      );
    });
    htmlParts.push('</table>');
    tableRows = [];
  };

  for (const rawLine of lines) {
    const line = rawLine;
    if (line.trim().startsWith('```')) {
      flushLists();
      flushTable();
      if (!inCode) {
        htmlParts.push('<pre><code>');
        inCode = true;
      } else {
        htmlParts.push('</code></pre>');
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      htmlParts.push(escapeHtml(line) + '\n');
      continue;
    }

    const trimmed = line.trim();

    if (/^\|.*\|$/.test(trimmed)) {
      flushLists();
      const isSeparator = /^\|[\s:-]+(\|[\s:-]+)+\|?$/.test(trimmed);
      if (!isSeparator) {
        const cells = trimmed
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        tableRows.push(cells);
      }
      continue;
    } else {
      flushTable();
    }

    if (!trimmed) {
      flushLists();
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushLists();
      htmlParts.push('<hr />');
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushLists();
      const level = headingMatch[1].length;
      htmlParts.push(`<h${level}>${escapeHtml(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushLists();
      htmlParts.push(`<blockquote>${escapeHtml(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.*)$/);
    if (ulMatch) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${escapeHtml(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${escapeHtml(olMatch[1])}</li>`);
      continue;
    }

    flushLists();
    const cleaned = trimmed
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
    htmlParts.push(`<p>${escapeHtml(cleaned)}</p>`);
  }

  flushLists();
  flushTable();
  if (inCode) htmlParts.push('</code></pre>');

  return htmlParts.join('\n');
}

function rtfToPlainText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '    ')
    .replace(/\\'[0-9a-fA-F]{2}/g, ' ')
    .replace(/\{\\\*[^}]*\}/g, '')
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export class ToPdfConverter {
  // Core structured HTML -> multi-page vector PDF engine
  static async renderHtmlDocumentToPdf(
    html: string,
    title: string,
    options: ToPdfConversionOptions = {}
  ): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(title);
    pdfDoc.setCreator('PDF Lover');

    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
    const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

    const pageSize = options.pageSize === 'a4' ? 'a4' : 'letter';
    const isLandscape = options.orientation === 'landscape';
    const { width: pageW, height: pageH } = getPageDims(pageSize, isLandscape);
    const margin = options.marginMode === 'small' ? 32 : options.marginMode === 'none' ? 20 : 50;
    const contentW = pageW - margin * 2;

    let page: PDFPage = pdfDoc.addPage([pageW, pageH]);
    let cursorY = margin;

    const ensureSpace = (neededHeight: number) => {
      if (cursorY + neededHeight > pageH - margin - 18) {
        page = pdfDoc.addPage([pageW, pageH]);
        cursorY = margin;
      }
    };

    const drawTextBlock = (
      text: string,
      opts: {
        font?: PDFFont;
        size?: number;
        color?: ReturnType<typeof rgb>;
        indent?: number;
        lineSpacing?: number;
        spaceBefore?: number;
        spaceAfter?: number;
        leftBarColor?: ReturnType<typeof rgb>;
        boxFillColor?: ReturnType<typeof rgb>;
      } = {}
    ) => {
      const font = opts.font || fontRegular;
      const size = opts.size || 11;
      const color = opts.color || rgb(0.11, 0.17, 0.25);
      const indent = opts.indent || 0;
      const lineSpacing = opts.lineSpacing || size * 1.42;
      const maxWidth = Math.max(80, contentW - indent - (opts.boxFillColor ? 16 : 0));

      const lines = wrapText(text, font, size, maxWidth);
      if (lines.length === 0) return;

      cursorY += opts.spaceBefore || 0;

      for (let i = 0; i < lines.length; i++) {
        ensureSpace(lineSpacing);
        const line = lines[i];

        if (opts.boxFillColor) {
          page.drawRectangle({
            x: margin + indent,
            y: pageH - cursorY - lineSpacing + 2,
            width: contentW - indent,
            height: lineSpacing,
            color: opts.boxFillColor,
          });
        }

        if (opts.leftBarColor) {
          page.drawRectangle({
            x: margin + Math.max(0, indent - 10),
            y: pageH - cursorY - lineSpacing + 3,
            width: 3,
            height: lineSpacing - 2,
            color: opts.leftBarColor,
          });
        }

        if (line) {
          page.drawText(line, {
            x: margin + indent + (opts.boxFillColor ? 8 : 0),
            y: pageH - cursorY - size,
            size,
            font,
            color,
          });
        }
        cursorY += lineSpacing;
      }

      cursorY += opts.spaceAfter ?? 6;
    };

    const drawTableElement = (tableEl: Element) => {
      const trs = Array.from(tableEl.querySelectorAll('tr'));
      if (trs.length === 0) return;

      const rowsData = trs.map((tr) =>
        Array.from(tr.children)
          .filter((c) => c.tagName === 'TD' || c.tagName === 'TH')
          .map((cell) => ({
            text: (cell.textContent || '').replace(/\s+/g, ' ').trim(),
            isHeader: cell.tagName === 'TH',
          }))
      );

      const maxCols = Math.max(1, ...rowsData.map((r) => r.length));
      const colW = contentW / maxCols;
      cursorY += 4;

      for (let rIdx = 0; rIdx < rowsData.length; rIdx++) {
        const row = rowsData[rIdx];
        const isHeaderRow = rIdx === 0 && row.some((c) => c.isHeader);
        const font = isHeaderRow ? fontBold : fontRegular;
        const size = 9.5;
        const cellLineH = 13;

        const wrappedCells = [];
        let maxLines = 1;
        for (let c = 0; c < maxCols; c++) {
          const cellText = row[c]?.text || '';
          const lines = wrapText(cellText, font, size, Math.max(24, colW - 10));
          wrappedCells.push(lines);
          if (lines.length > maxLines) maxLines = lines.length;
        }

        const rowHeight = Math.max(22, maxLines * cellLineH + 10);
        ensureSpace(rowHeight);

        for (let c = 0; c < maxCols; c++) {
          const cellX = margin + c * colW;
          const cellY = pageH - cursorY - rowHeight;

          page.drawRectangle({
            x: cellX,
            y: cellY,
            width: colW,
            height: rowHeight,
            color: isHeaderRow
              ? rgb(0.07, 0.23, 0.44)
              : rIdx % 2 === 1
              ? rgb(0.97, 0.98, 0.99)
              : rgb(1, 1, 1),
            borderColor: rgb(0.84, 0.88, 0.93),
            borderWidth: 0.75,
          });

          const lines = wrappedCells[c];
          lines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: cellX + 5,
              y: pageH - cursorY - 5 - size - lIdx * cellLineH,
              size,
              font,
              color: isHeaderRow ? rgb(1, 1, 1) : rgb(0.11, 0.17, 0.25),
            });
          });
        }
        cursorY += rowHeight;
      }
      cursorY += 10;
    };

    const drawEmbeddedImage = async (src: string) => {
      const parsed = dataUrlToUint8Array(src);
      if (!parsed) return;
      try {
        const embedded = parsed.mime.includes('png')
          ? await pdfDoc.embedPng(parsed.bytes)
          : await pdfDoc.embedJpg(parsed.bytes);
        const dims = embedded.scale(1);
        const maxW = contentW;
        const maxH = pageH - margin * 2 - 40;
        const scale = Math.min(1, maxW / dims.width, maxH / dims.height);
        const drawW = dims.width * scale;
        const drawH = dims.height * scale;

        ensureSpace(drawH + 12);
        page.drawImage(embedded, {
          x: margin,
          y: pageH - cursorY - drawH,
          width: drawW,
          height: drawH,
        });
        cursorY += drawH + 12;
      } catch {
        // Ignore images with non-embedded external URLs or unsupported formats
      }
    };

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript, svg').forEach((el) => el.remove());

    const walkElement = async (el: Element) => {
      const tag = el.tagName.toLowerCase();

      if (tag === 'h1') {
        drawTextBlock(el.textContent || '', {
          font: fontBold,
          size: 20,
          color: rgb(0.07, 0.23, 0.44),
          spaceBefore: 8,
          spaceAfter: 8,
        });
        return;
      }
      if (tag === 'h2') {
        drawTextBlock(el.textContent || '', {
          font: fontBold,
          size: 16,
          color: rgb(0.09, 0.28, 0.52),
          spaceBefore: 8,
          spaceAfter: 6,
        });
        return;
      }
      if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
        drawTextBlock(el.textContent || '', {
          font: fontBold,
          size: 13,
          color: rgb(0.12, 0.2, 0.32),
          spaceBefore: 6,
          spaceAfter: 4,
        });
        return;
      }
      if (tag === 'hr') {
        ensureSpace(14);
        page.drawLine({
          start: { x: margin, y: pageH - cursorY - 6 },
          end: { x: pageW - margin, y: pageH - cursorY - 6 },
          thickness: 0.8,
          color: rgb(0.84, 0.88, 0.93),
        });
        cursorY += 14;
        return;
      }
      if (tag === 'table') {
        drawTableElement(el);
        return;
      }
      if (tag === 'pre') {
        drawTextBlock(el.textContent || '', {
          font: fontMono,
          size: 9.5,
          color: rgb(0.15, 0.2, 0.28),
          boxFillColor: rgb(0.96, 0.97, 0.99),
          lineSpacing: 13.5,
          spaceBefore: 4,
          spaceAfter: 8,
        });
        return;
      }
      if (tag === 'blockquote') {
        drawTextBlock(el.textContent || '', {
          font: fontItalic,
          size: 10.5,
          color: rgb(0.29, 0.36, 0.45),
          indent: 14,
          leftBarColor: rgb(0.09, 0.41, 0.73),
          spaceBefore: 4,
          spaceAfter: 8,
        });
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === 'li');
        for (let i = 0; i < items.length; i++) {
          const prefix = tag === 'ol' ? `${i + 1}.` : '*';
          drawTextBlock(`${prefix} ${(items[i].textContent || '').trim()}`, {
            font: fontRegular,
            size: 10.8,
            indent: 14,
            spaceAfter: 4,
          });
        }
        cursorY += 4;
        return;
      }
      if (tag === 'img') {
        const src = el.getAttribute('src');
        if (src) await drawEmbeddedImage(src);
        return;
      }
      if (tag === 'p') {
        const imgs = Array.from(el.querySelectorAll('img'));
        const txt = (el.textContent || '').trim();
        if (txt) {
          drawTextBlock(txt, {
            font: fontRegular,
            size: 11,
            spaceAfter: 7,
          });
        }
        for (const img of imgs) {
          const src = img.getAttribute('src');
          if (src) await drawEmbeddedImage(src);
        }
        return;
      }

      if (el.children.length > 0) {
        for (const child of Array.from(el.children)) {
          await walkElement(child);
        }
      } else {
        const txt = (el.textContent || '').trim();
        if (txt) {
          drawTextBlock(txt, { font: fontRegular, size: 11, spaceAfter: 6 });
        }
      }
    };

    const bodyChildren = Array.from(doc.body.children);
    if (bodyChildren.length > 0) {
      for (const child of bodyChildren) {
        await walkElement(child);
      }
    } else {
      const plain = (doc.body.textContent || '').trim();
      drawTextBlock(plain || title, { font: fontRegular, size: 11 });
    }

    // Add subtle footer page numbers
    const allPages = pdfDoc.getPages();
    allPages.forEach((p, idx) => {
      const label = `Page ${idx + 1} of ${allPages.length}`;
      const w = fontRegular.widthOfTextAtSize(label, 8.5);
      p.drawText(label, {
        x: (p.getWidth() - w) / 2,
        y: 16,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.45, 0.52, 0.6),
      });
    });

    return await pdfDoc.save();
  }

  // Word (.docx / .doc / .rtf) -> PDF
  static async convertWordToPdf(
    file: File,
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    const lower = file.name.toLowerCase();
    const baseName = file.name.replace(/\.[^.]+$/, '');
    let html = '';

    if (lower.endsWith('.docx')) {
      const buffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
      html = result.value || '<p>(Empty Word document)</p>';
    } else if (lower.endsWith('.rtf')) {
      const text = rtfToPlainText(await file.text());
      html = text
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p)}</p>`)
        .join('');
    } else {
      // Legacy .doc fallback text extraction
      const bytes = new Uint8Array(await file.arrayBuffer());
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const chunks = decoded.match(/[A-Za-z0-9][A-Za-z0-9 ,.;:!?'"()\-/\n]{6,}/g) || [];
      html =
        chunks.map((c) => `<p>${escapeHtml(c.trim())}</p>`).join('') ||
        `<p>Converted ${escapeHtml(file.name)}.</p>`;
    }

    const pdfBytes = await this.renderHtmlDocumentToPdf(html, baseName, options);
    const loaded = await PDFDocument.load(pdfBytes);
    return {
      pdfBytes,
      outputFileName: `${baseName}.pdf`,
      pageCount: loaded.getPageCount(),
      summary: `Converted Word document "${file.name}" into ${loaded.getPageCount()} PDF page(s).`,
    };
  }

  // Excel / CSV / Spreadsheet (.xlsx / .xls / .csv / .tsv / .ods) -> PDF
  static async convertSpreadsheetToPdf(
    file: File,
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(baseName);
    pdfDoc.setCreator('PDF Lover');

    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pageSize = options.pageSize === 'a4' ? 'a4' : 'letter';
    const margin = options.marginMode === 'small' ? 24 : 36;
    const includeGridlines = options.includeGridlines !== false;

    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
      const nonEmptyRows = rows.filter((r) =>
        Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
      );

      const maxCols = Math.max(
        1,
        ...nonEmptyRows.map((r) => (Array.isArray(r) ? r.length : 1))
      );

      const landscape =
        options.orientation === 'landscape'
          ? true
          : options.orientation === 'portrait'
          ? false
          : maxCols > 5;

      const { width: pageW, height: pageH } = getPageDims(pageSize, landscape);
      const usableW = pageW - margin * 2;

      // Compute proportional column widths
      const rawWeights = new Array(maxCols).fill(6);
      nonEmptyRows.slice(0, 60).forEach((row) => {
        for (let c = 0; c < maxCols; c++) {
          const len = String(row[c] ?? '').trim().length;
          rawWeights[c] = Math.min(36, Math.max(rawWeights[c], len + 2));
        }
      });
      const weightSum = rawWeights.reduce((a, b) => a + b, 0) || maxCols;
      const colWidths = rawWeights.map((w) => (w / weightSum) * usableW);

      let page = pdfDoc.addPage([pageW, pageH]);
      let cursorY = margin;

      const drawSheetTitle = () => {
        page.drawText(sanitizeForWinAnsi(`${baseName} — ${sheetName}`, fontBold), {
          x: margin,
          y: pageH - cursorY - 14,
          size: 13,
          font: fontBold,
          color: rgb(0.07, 0.23, 0.44),
        });
        cursorY += 24;
      };

      drawSheetTitle();

      if (nonEmptyRows.length === 0) {
        page.drawText('(Empty worksheet)', {
          x: margin,
          y: pageH - cursorY - 11,
          size: 10.5,
          font: fontRegular,
          color: rgb(0.45, 0.52, 0.6),
        });
        continue;
      }

      const headerRow = nonEmptyRows[0] || [];
      const fontSize = maxCols > 9 ? 7.5 : maxCols > 6 ? 8.5 : 9.5;
      const lineH = fontSize * 1.35;

      const drawRow = (row: any[], isHeader: boolean, rowIdx: number) => {
        const wrappedPerCol = [];
        let maxLines = 1;
        const font = isHeader ? fontBold : fontRegular;

        for (let c = 0; c < maxCols; c++) {
          const text = String(row[c] ?? '').trim();
          const wrapped = wrapText(text, font, fontSize, Math.max(16, colWidths[c] - 8));
          wrappedPerCol.push(wrapped);
          if (wrapped.length > maxLines) maxLines = wrapped.length;
        }

        const rowH = Math.max(20, maxLines * lineH + 8);
        if (cursorY + rowH > pageH - margin - 20) {
          page = pdfDoc.addPage([pageW, pageH]);
          cursorY = margin;
          drawSheetTitle();
          if (!isHeader) {
            drawRow(headerRow, true, 0);
          }
        }

        let xOffset = margin;
        for (let c = 0; c < maxCols; c++) {
          const cw = colWidths[c];
          const cy = pageH - cursorY - rowH;

          page.drawRectangle({
            x: xOffset,
            y: cy,
            width: cw,
            height: rowH,
            color: isHeader
              ? rgb(0.07, 0.23, 0.44)
              : rowIdx % 2 === 0
              ? rgb(0.97, 0.98, 0.99)
              : rgb(1, 1, 1),
            borderColor: includeGridlines ? rgb(0.84, 0.88, 0.93) : undefined,
            borderWidth: includeGridlines ? 0.6 : 0,
          });

          const lines = wrappedPerCol[c];
          lines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: xOffset + 4,
              y: pageH - cursorY - 4 - fontSize - lIdx * lineH,
              size: fontSize,
              font,
              color: isHeader ? rgb(1, 1, 1) : rgb(0.11, 0.17, 0.25),
            });
          });

          xOffset += cw;
        }

        cursorY += rowH;
      };

      nonEmptyRows.forEach((row, idx) => {
        drawRow(row, idx === 0, idx);
      });
    }

    const pages = pdfDoc.getPages();
    pages.forEach((p, idx) => {
      const label = `Page ${idx + 1} of ${pages.length}`;
      const w = fontRegular.widthOfTextAtSize(label, 8.5);
      p.drawText(label, {
        x: (p.getWidth() - w) / 2,
        y: 14,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.45, 0.52, 0.6),
      });
    });

    const pdfBytes = await pdfDoc.save();
    return {
      pdfBytes,
      outputFileName: `${baseName}.pdf`,
      pageCount: pages.length,
      summary: `Converted ${wb.SheetNames.length} worksheet(s) from "${file.name}" into ${pages.length} PDF page(s).`,
    };
  }

  // Images (JPG, PNG, WEBP, GIF, BMP, SVG) -> PDF
  static async convertImagesToPdf(
    files: File[],
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    if (files.length === 0) {
      throw new Error('Select at least one image file.');
    }

    const pdfDoc = await PDFDocument.create();
    const pageSizeMode = options.pageSize || 'letter';
    const margin =
      options.marginMode === 'none' ? 0 : options.marginMode === 'small' ? 16 : 28;

    for (const file of files) {
      const normalized = await normalizeImageFileToDataUrl(file);
      const decoded = dataUrlToUint8Array(normalized.dataUrl);
      if (!decoded) continue;

      const embedded =
        normalized.mime === 'image/png'
          ? await pdfDoc.embedPng(decoded.bytes)
          : await pdfDoc.embedJpg(decoded.bytes);

      const dims = embedded.scale(1);
      let pageW: number;
      let pageH: number;

      if (pageSizeMode === 'fit') {
        pageW = Math.max(200, dims.width + margin * 2);
        pageH = Math.max(200, dims.height + margin * 2);
      } else {
        const isLandscape =
          options.orientation === 'landscape'
            ? true
            : options.orientation === 'portrait'
            ? false
            : dims.width > dims.height;
        const pageDims = getPageDims(pageSizeMode === 'a4' ? 'a4' : 'letter', isLandscape);
        pageW = pageDims.width;
        pageH = pageDims.height;
      }

      const page = pdfDoc.addPage([pageW, pageH]);
      const usableW = Math.max(40, pageW - margin * 2);
      const usableH = Math.max(40, pageH - margin * 2);
      const scale = Math.min(usableW / dims.width, usableH / dims.height);
      const drawW = dims.width * scale;
      const drawH = dims.height * scale;

      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    const firstBase = files[0].name.replace(/\.[^.]+$/, '');
    const outName = files.length === 1 ? `${firstBase}.pdf` : `${firstBase}_bundle.pdf`;
    const pdfBytes = await pdfDoc.save();
    return {
      pdfBytes,
      outputFileName: outName,
      pageCount: pdfDoc.getPageCount(),
      summary: `Combined ${files.length} image(s) into ${pdfDoc.getPageCount()} PDF page(s).`,
    };
  }

  // HTML -> PDF
  static async convertHtmlToPdf(
    file: File,
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const html = await file.text();
    const pdfBytes = await this.renderHtmlDocumentToPdf(html, baseName, options);
    const loaded = await PDFDocument.load(pdfBytes);
    return {
      pdfBytes,
      outputFileName: `${baseName}.pdf`,
      pageCount: loaded.getPageCount(),
      summary: `Converted HTML file "${file.name}" into ${loaded.getPageCount()} PDF page(s).`,
    };
  }

  // Markdown -> PDF
  static async convertMarkdownToPdf(
    file: File,
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const md = await file.text();
    const html = markdownToSimpleHtml(md);
    const pdfBytes = await this.renderHtmlDocumentToPdf(html, baseName, options);
    const loaded = await PDFDocument.load(pdfBytes);
    return {
      pdfBytes,
      outputFileName: `${baseName}.pdf`,
      pageCount: loaded.getPageCount(),
      summary: `Converted Markdown "${file.name}" into ${loaded.getPageCount()} PDF page(s).`,
    };
  }

  // Plain Text / JSON / XML / Code -> PDF
  static async convertTextToPdf(
    file: File,
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    let text = await file.text();
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.json')) {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Keep raw text if invalid JSON
      }
    }

    const isCodeLike = /\.(json|xml|log|js|ts|tsx|jsx|css|yaml|yml)$/i.test(lower);
    const html = isCodeLike
      ? `<h2>${escapeHtml(file.name)}</h2><pre><code>${escapeHtml(text)}</code></pre>`
      : `<h2>${escapeHtml(file.name)}</h2>${text
          .split(/\r?\n\r?\n/)
          .map((p) => `<p>${escapeHtml(p)}</p>`)
          .join('')}`;

    const pdfBytes = await this.renderHtmlDocumentToPdf(html, baseName, options);
    const loaded = await PDFDocument.load(pdfBytes);
    return {
      pdfBytes,
      outputFileName: `${baseName}.pdf`,
      pageCount: loaded.getPageCount(),
      summary: `Converted "${file.name}" into ${loaded.getPageCount()} PDF page(s).`,
    };
  }

  // Unified router for any supported file(s) -> PDF
  static async convertFilesToPdf(
    files: File[],
    options: ToPdfConversionOptions = {}
  ): Promise<ConvertedPdfResult> {
    if (files.length === 0) {
      throw new Error('Please choose a file to convert.');
    }

    const isImageFile = (f: File) =>
      f.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(f.name);

    // If multiple files and all are images, combine cleanly into a multi-page PDF
    if (files.every(isImageFile)) {
      return this.convertImagesToPdf(files, options);
    }

    const file = files[0];
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) {
      const buf = await file.arrayBuffer();
      const { pdfBytes, slideCount } = await PptConverter.convertPptxToPdf(buf, file.name);
      return {
        pdfBytes,
        outputFileName: `${file.name.replace(/\.[^.]+$/, '')}.pdf`,
        pageCount: slideCount,
        summary: `Converted PowerPoint "${file.name}" (${slideCount} slide(s)) to PDF.`,
      };
    }

    if (lower.endsWith('.docx') || lower.endsWith('.doc') || lower.endsWith('.rtf')) {
      return this.convertWordToPdf(file, options);
    }

    if (/\.(xlsx|xls|csv|tsv|ods)$/i.test(lower)) {
      return this.convertSpreadsheetToPdf(file, options);
    }

    if (/\.(html?|xhtml)$/i.test(lower)) {
      return this.convertHtmlToPdf(file, options);
    }

    if (/\.(md|markdown)$/i.test(lower)) {
      return this.convertMarkdownToPdf(file, options);
    }

    if (/\.(txt|json|xml|log|js|ts|tsx|jsx|css|yaml|yml|ini|conf)$/i.test(lower)) {
      return this.convertTextToPdf(file, options);
    }

    if (lower.endsWith('.pdf')) {
      const pdfBytes = new Uint8Array(await file.arrayBuffer());
      const loaded = await PDFDocument.load(pdfBytes);
      return {
        pdfBytes,
        outputFileName: file.name,
        pageCount: loaded.getPageCount(),
        summary: `"${file.name}" is already a PDF (${loaded.getPageCount()} pages).`,
      };
    }

    // Generic plain text fallback for unknown text-based formats
    return this.convertTextToPdf(file, options);
  }
}
