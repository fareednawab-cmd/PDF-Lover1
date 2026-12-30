import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, PDFFont } from 'pdf-lib';
import { ExtractedTextBlock, PageInfo } from '../../types/pdf';
import { PdfEngine } from '../pdfEngine';

export interface PptExportOptions {
  title?: string;
  author?: string;
  layout?: '16x9' | '4x3' | 'match';
  mode?: 'visual' | 'editable';
}

export interface PptxToPdfOptions {
  fallbackTitle?: string;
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

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizeForWinAnsi(text, font).trim();
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function parseHexRgb(hex: string | null | undefined): { r: number; g: number; b: number } | null {
  if (!hex || !/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  return { r, g, b };
}

function resolveZipPath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (baseDir ? `${baseDir}/${target}` : target).split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

async function rasterizeImageBytesToPng(bytes: Uint8Array, mimeType: string): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: mimeType,
    });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 800;
        canvas.height = img.naturalHeight || 600;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((outBlob) => {
          URL.revokeObjectURL(url);
          if (!outBlob) {
            resolve(null);
            return;
          }
          outBlob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)));
        }, 'image/png');
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export class PptConverter {
  // Convert PDF document to native PowerPoint (.pptx)
  static async convertPdfToPptx(
    fileBytes: Uint8Array | null,
    pages: PageInfo[],
    blocks: ExtractedTextBlock[],
    fullTextByPage: Record<number, string>,
    options: PptExportOptions = {}
  ): Promise<Blob> {
    const pptx = new PptxGenJS();
    pptx.title = options.title || 'PDF Lover Presentation';
    pptx.author = options.author || 'PDF Lover User';
    pptx.company = 'PDF Lover';

    const layout = options.layout || '16x9';
    if (layout === '4x3') {
      pptx.layout = 'LAYOUT_4x3';
    } else {
      pptx.layout = 'LAYOUT_16x9';
    }

    const slideW = layout === '4x3' ? 10 : 10;
    const slideH = layout === '4x3' ? 7.5 : 5.625;

    const totalPages = Math.max(1, pages.length);
    const mode = options.mode || 'visual';

    let pdfJsDoc: any = null;
    if (mode === 'visual' && fileBytes) {
      pdfJsDoc = await PdfEngine.loadPdfJsDocument(fileBytes);
    }

    for (let idx = 0; idx < totalPages; idx++) {
      const pageInfo = pages[idx];
      const pageNum = pageInfo?.pageNumber ?? idx + 1;
      const sourcePage = pageInfo ? pageInfo.originalIndex + 1 : pageNum;
      const rotation = pageInfo?.rotation || 0;
      const slide = pptx.addSlide();
      const pageText = (fullTextByPage[pageNum] || '').trim();

      if (mode === 'visual' && pdfJsDoc) {
        const rendered = await PdfEngine.renderPageToImage(pdfJsDoc, sourcePage, 2.0, rotation);
        const imgAspect = rendered.originalWidth / Math.max(1, rendered.originalHeight);
        const slideAspect = slideW / slideH;

        let drawW = slideW;
        let drawH = slideH;
        if (imgAspect > slideAspect) {
          drawW = slideW;
          drawH = slideW / imgAspect;
        } else {
          drawH = slideH;
          drawW = slideH * imgAspect;
        }

        const x = (slideW - drawW) / 2;
        const y = (slideH - drawH) / 2;

        slide.background = { color: 'F4F7FB' };
        slide.addImage({
          data: `data:${rendered.mimeType};base64,${rendered.base64}`,
          x,
          y,
          w: drawW,
          h: drawH,
        });

        if (pageText) {
          slide.addNotes(pageText);
        }
      } else {
        // Editable native PowerPoint text frames grouped by line
        slide.background = { color: 'FFFFFF' };

        const pageBlocks = blocks
          .filter((b) => b.pageNumber === pageNum && b.text.trim())
          .sort((a, b) => (Math.abs(a.y - b.y) > 6 ? a.y - b.y : a.x - b.x));

        if (pageBlocks.length === 0) {
          slide.addText(pageText || `Slide ${pageNum}`, {
            x: 0.6,
            y: 0.6,
            w: slideW - 1.2,
            h: slideH - 1.2,
            fontSize: 14,
            color: '1C2B40',
            valign: 'top',
          });
        } else {
          // Group nearby horizontal blocks into lines
          const lines: ExtractedTextBlock[][] = [];
          let currentLine: ExtractedTextBlock[] = [];
          let currentY: number | null = null;

          for (const b of pageBlocks) {
            if (currentY === null || Math.abs(b.y - currentY) <= Math.max(6, b.fontSize * 0.45)) {
              currentLine.push(b);
              currentY = b.y;
            } else {
              lines.push(currentLine.sort((a, c) => a.x - c.x));
              currentLine = [b];
              currentY = b.y;
            }
          }
          if (currentLine.length > 0) {
            lines.push(currentLine.sort((a, c) => a.x - c.x));
          }

          const refW = pageBlocks[0]?.pageWidth || 612;
          const refH = pageBlocks[0]?.pageHeight || 792;

          for (const line of lines) {
            const minX = Math.min(...line.map((b) => b.x));
            const minY = Math.min(...line.map((b) => b.y));
            const maxX = Math.max(...line.map((b) => b.x + b.width));
            const maxFont = Math.max(...line.map((b) => b.fontSize));
            const lineText = line.map((b) => b.text.trim()).join(' ').trim();
            if (!lineText) continue;

            const boxX = Math.max(0.2, (minX / refW) * slideW);
            const boxY = Math.max(0.2, (minY / refH) * slideH);
            const boxW = Math.min(slideW - boxX - 0.15, Math.max(1.2, ((maxX - minX) / refW) * slideW + 0.4));
            const scaledFont = Math.max(9, Math.min(34, Math.round(maxFont * 0.85)));

            slide.addText(lineText, {
              x: boxX,
              y: boxY,
              w: boxW,
              h: Math.max(0.32, (scaledFont / 72) * 1.6),
              fontSize: scaledFont,
              bold: maxFont >= 14,
              color: maxFont >= 16 ? '123B70' : '1E293B',
              margin: 0,
            });
          }
        }
      }
    }

    const out = (await pptx.write({ outputType: 'blob' })) as Blob;
    return out;
  }

  // Convert PowerPoint (.pptx / .ppt) into a real vector PDF
  static async convertPptxToPdf(
    arrayBuffer: ArrayBuffer,
    fileName: string,
    _options: PptxToPdfOptions = {}
  ): Promise<{ pdfBytes: Uint8Array; slideCount: number }> {
    const lowerName = fileName.toLowerCase();
    if (lowerName.endsWith('.ppt') && !lowerName.endsWith('.pptx')) {
      return this.convertLegacyBinaryPptFallback(arrayBuffer, fileName);
    }

    const zip = await JSZip.loadAsync(arrayBuffer);
    const parser = new DOMParser();

    // Determine slide dimensions from ppt/presentation.xml (default 16:9 widescreen 960x540 pt)
    let pageW = 960;
    let pageH = 540;
    const orderedSlidePaths: string[] = [];

    const presFile = zip.file('ppt/presentation.xml');
    const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels');

    if (presFile) {
      const presXmlStr = await presFile.async('string');
      const presDoc = parser.parseFromString(presXmlStr, 'application/xml');
      const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
      if (sldSz) {
        const cx = Number(sldSz.getAttribute('cx'));
        const cy = Number(sldSz.getAttribute('cy'));
        if (cx > 0 && cy > 0) {
          pageW = Math.round((cx / 12700) * 100) / 100;
          pageH = Math.round((cy / 12700) * 100) / 100;
        }
      }

      if (presRelsFile) {
        const relsStr = await presRelsFile.async('string');
        const relsDoc = parser.parseFromString(relsStr, 'application/xml');
        const relMap = new Map<string, string>();
        const relNodes = Array.from(relsDoc.getElementsByTagName('Relationship'));
        for (const rel of relNodes) {
          const id = rel.getAttribute('Id');
          const target = rel.getAttribute('Target');
          if (id && target) {
            relMap.set(id, resolveZipPath('ppt', target));
          }
        }

        const sldIds = Array.from(presDoc.getElementsByTagNameNS('*', 'sldId'));
        for (const sldId of sldIds) {
          const rId =
            sldId.getAttribute('r:id') ||
            sldId.getAttributeNS(
              'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
              'id'
            );
          if (rId && relMap.has(rId)) {
            orderedSlidePaths.push(relMap.get(rId)!);
          }
        }
      }
    }

    if (orderedSlidePaths.length === 0) {
      const slideKeys = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort((a, b) => {
          const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
          const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
          return na - nb;
        });
      orderedSlidePaths.push(...slideKeys);
    }

    if (orderedSlidePaths.length === 0) {
      throw new Error('No slides were found inside this PowerPoint file.');
    }

    const pdfDoc = await PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

    for (const slidePath of orderedSlidePaths) {
      const slideFile = zip.file(slidePath);
      if (!slideFile) continue;

      const page = pdfDoc.addPage([pageW, pageH]);
      const slideXmlStr = await slideFile.async('string');
      const slideDoc = parser.parseFromString(slideXmlStr, 'application/xml');

      // Load slide relationships for embedded images
      const slideFileName = slidePath.split('/').pop() || '';
      const slideDir = slidePath.slice(0, slidePath.lastIndexOf('/'));
      const relPath = `${slideDir}/_rels/${slideFileName}.rels`;
      const slideRelMap = new Map<string, string>();
      const slideRelsFile = zip.file(relPath);
      if (slideRelsFile) {
        const relsDoc = parser.parseFromString(
          await slideRelsFile.async('string'),
          'application/xml'
        );
        for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
          const id = rel.getAttribute('Id');
          const target = rel.getAttribute('Target');
          if (id && target) {
            slideRelMap.set(id, resolveZipPath(slideDir, target));
          }
        }
      }

      // Optional solid slide background
      const bgNode = slideDoc.getElementsByTagNameNS('*', 'bg')[0];
      if (bgNode) {
        const srgb = bgNode.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
        const parsed = parseHexRgb(srgb);
        if (parsed) {
          page.drawRectangle({
            x: 0,
            y: 0,
            width: pageW,
            height: pageH,
            color: rgb(parsed.r, parsed.g, parsed.b),
          });
        }
      }

      const spTree = slideDoc.getElementsByTagNameNS('*', 'spTree')[0];
      const children = spTree ? Array.from(spTree.children) : [];

      for (const node of children) {
        const localName = node.localName;

        // Embedded picture (<p:pic>)
        if (localName === 'pic') {
          const xfrm = node.getElementsByTagNameNS('*', 'xfrm')[0];
          const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
          const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];
          const blip = node.getElementsByTagNameNS('*', 'blip')[0];
          const embedId =
            blip?.getAttribute('r:embed') ||
            blip?.getAttributeNS(
              'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
              'embed'
            );

          if (off && ext && embedId && slideRelMap.has(embedId)) {
            const mediaPath = slideRelMap.get(embedId)!;
            const mediaFile = zip.file(mediaPath);
            if (mediaFile) {
              const x = Number(off.getAttribute('x') || 0) / 12700;
              const yTop = Number(off.getAttribute('y') || 0) / 12700;
              const w = Number(ext.getAttribute('cx') || 0) / 12700;
              const h = Number(ext.getAttribute('cy') || 0) / 12700;

              if (w > 1 && h > 1) {
                try {
                  const mediaBytes = await mediaFile.async('uint8array');
                  const extLower = mediaPath.split('.').pop()?.toLowerCase() || '';
                  let embeddedImg = null;
                  if (extLower === 'png') {
                    embeddedImg = await pdfDoc.embedPng(mediaBytes);
                  } else if (extLower === 'jpg' || extLower === 'jpeg') {
                    embeddedImg = await pdfDoc.embedJpg(mediaBytes);
                  } else {
                    const mime =
                      extLower === 'svg'
                        ? 'image/svg+xml'
                        : extLower === 'webp'
                        ? 'image/webp'
                        : 'image/gif';
                    const pngBytes = await rasterizeImageBytesToPng(mediaBytes, mime);
                    if (pngBytes) {
                      embeddedImg = await pdfDoc.embedPng(pngBytes);
                    }
                  }

                  if (embeddedImg) {
                    page.drawImage(embeddedImg, {
                      x,
                      y: pageH - yTop - h,
                      width: w,
                      height: h,
                    });
                  }
                } catch (imgErr) {
                  console.warn('Skipped unsupported PPTX image:', mediaPath, imgErr);
                }
              }
            }
          }
        }

        // Shape / Text box (<p:sp>)
        if (localName === 'sp') {
          const spPr = node.getElementsByTagNameNS('*', 'spPr')[0];
          const xfrm = spPr?.getElementsByTagNameNS('*', 'xfrm')[0];
          const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
          const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];

          const x = off ? Number(off.getAttribute('x') || 0) / 12700 : 48;
          const yTop = off ? Number(off.getAttribute('y') || 0) / 12700 : 48;
          const w = ext ? Math.max(80, Number(ext.getAttribute('cx') || 0) / 12700) : pageW - 96;
          const h = ext ? Math.max(24, Number(ext.getAttribute('cy') || 0) / 12700) : 120;

          // Shape background fill if explicitly specified inside spPr
          if (spPr) {
            const directFill = Array.from(spPr.children).find((c) => c.localName === 'solidFill');
            const fillHex = directFill?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
            const parsedFill = parseHexRgb(fillHex);
            if (parsedFill) {
              page.drawRectangle({
                x,
                y: pageH - yTop - h,
                width: w,
                height: h,
                color: rgb(parsedFill.r, parsedFill.g, parsedFill.b),
              });
            }
          }

          const txBody = node.getElementsByTagNameNS('*', 'txBody')[0];
          if (!txBody) continue;

          const paragraphs = Array.from(txBody.children).filter((c) => c.localName === 'p');
          let cursorY = yTop + 6;
          const boxMaxX = Math.max(60, w - 12);

          for (const para of paragraphs) {
            const pPr = para.getElementsByTagNameNS('*', 'pPr')[0];
            const algn = pPr?.getAttribute('algn') || 'l';
            const hasBullet =
              Boolean(pPr?.getElementsByTagNameNS('*', 'buChar')[0]) ||
              Boolean(pPr?.getElementsByTagNameNS('*', 'buAutoNum')[0]);

            const runs = Array.from(para.children).filter(
              (c) => c.localName === 'r' || c.localName === 'fld'
            );

            let paraText = '';
            let fontSizePt = 16;
            let isBold = false;
            let isItalic = false;
            let textColor = rgb(0.11, 0.17, 0.25);

            for (const run of runs) {
              const rPr = run.getElementsByTagNameNS('*', 'rPr')[0];
              const tNode = run.getElementsByTagNameNS('*', 't')[0];
              const chunk = tNode?.textContent || '';
              if (!chunk) continue;
              paraText += chunk;

              if (rPr) {
                const szAttr = rPr.getAttribute('sz');
                if (szAttr) {
                  fontSizePt = Math.max(8, Math.min(54, Number(szAttr) / 100));
                }
                if (rPr.getAttribute('b') === '1') isBold = true;
                if (rPr.getAttribute('i') === '1') isItalic = true;
                const runFill = rPr.getElementsByTagNameNS('*', 'solidFill')[0];
                const hexVal = runFill?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
                const parsed = parseHexRgb(hexVal);
                if (parsed) {
                  textColor = rgb(parsed.r, parsed.g, parsed.b);
                }
              }
            }

            if (!paraText.trim()) {
              cursorY += fontSizePt * 0.7;
              continue;
            }

            if (hasBullet) {
              paraText = `* ${paraText}`;
            }

            const font = isBold ? fontBold : isItalic ? fontItalic : fontRegular;
            const wrapped = wrapTextToWidth(paraText, font, fontSizePt, boxMaxX);
            const lineHeight = fontSizePt * 1.28;

            for (const line of wrapped) {
              if (cursorY + lineHeight > pageH - 10) break;
              const lineWidth = font.widthOfTextAtSize(line, fontSizePt);
              let drawX = x + 6;
              if (algn === 'ctr') {
                drawX = x + Math.max(6, (w - lineWidth) / 2);
              } else if (algn === 'r') {
                drawX = x + Math.max(6, w - lineWidth - 6);
              }
              page.drawText(line, {
                x: drawX,
                y: pageH - cursorY - fontSizePt,
                size: fontSizePt,
                font,
                color: textColor,
              });
              cursorY += lineHeight;
            }
            cursorY += fontSizePt * 0.25;
          }
        }

        // PowerPoint Table (<p:graphicFrame> -> <a:tbl>)
        if (localName === 'graphicFrame') {
          const tbl = node.getElementsByTagNameNS('*', 'tbl')[0];
          if (!tbl) continue;

          const xfrm = node.getElementsByTagNameNS('*', 'xfrm')[0];
          const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
          const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];

          const tblX = off ? Number(off.getAttribute('x') || 0) / 12700 : 48;
          const tblYTop = off ? Number(off.getAttribute('y') || 0) / 12700 : 80;
          const tblW = ext ? Math.max(180, Number(ext.getAttribute('cx') || 0) / 12700) : pageW - 96;

          const rows = Array.from(tbl.getElementsByTagNameNS('*', 'tr'));
          let rowTop = tblYTop;

          rows.forEach((tr, rIdx) => {
            const cells = Array.from(tr.getElementsByTagNameNS('*', 'tc'));
            const colCount = Math.max(1, cells.length);
            const cellW = tblW / colCount;
            const cellH = 26;

            cells.forEach((tc, cIdx) => {
              const cellTexts = Array.from(tc.getElementsByTagNameNS('*', 't'))
                .map((n) => n.textContent || '')
                .join(' ')
                .trim();

              const cx = tblX + cIdx * cellW;
              const cy = pageH - rowTop - cellH;

              page.drawRectangle({
                x: cx,
                y: cy,
                width: cellW,
                height: cellH,
                color: rIdx === 0 ? rgb(0.07, 0.23, 0.44) : rIdx % 2 === 0 ? rgb(0.96, 0.97, 0.99) : rgb(1, 1, 1),
                borderColor: rgb(0.84, 0.88, 0.93),
                borderWidth: 0.75,
              });

              const font = rIdx === 0 ? fontBold : fontRegular;
              const lines = wrapTextToWidth(cellTexts, font, 10, cellW - 8);
              if (lines[0]) {
                page.drawText(lines[0], {
                  x: cx + 4,
                  y: cy + 8,
                  size: 10,
                  font,
                  color: rIdx === 0 ? rgb(1, 1, 1) : rgb(0.11, 0.17, 0.25),
                });
              }
            });

            rowTop += cellH;
          });
        }
      }
    }

    const pdfBytes = await pdfDoc.save();
    return { pdfBytes, slideCount: orderedSlidePaths.length };
  }

  // Fallback text extractor for legacy binary .ppt files
  private static async convertLegacyBinaryPptFallback(
    arrayBuffer: ArrayBuffer,
    fileName: string
  ): Promise<{ pdfBytes: Uint8Array; slideCount: number }> {
    const bytes = new Uint8Array(arrayBuffer);
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const segments = decoded.match(/[A-Za-z0-9][A-Za-z0-9 ,.;:!?'"()\-/]{5,}/g) || [];
    const uniqueLines = Array.from(new Set(segments.map((s) => s.trim()))).slice(0, 180);

    const pdfDoc = await PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pageW = 612;
    const pageH = 792;
    const margin = 48;
    let page = pdfDoc.addPage([pageW, pageH]);
    let cursorY = margin;

    page.drawText(sanitizeForWinAnsi(fileName, fontBold), {
      x: margin,
      y: pageH - cursorY - 16,
      size: 16,
      font: fontBold,
      color: rgb(0.07, 0.23, 0.44),
    });
    cursorY += 32;

    for (const seg of uniqueLines.length ? uniqueLines : ['Legacy .ppt binary file converted. For full slide layout fidelity, save as .pptx first.']) {
      const wrapped = wrapTextToWidth(seg, fontRegular, 11, pageW - margin * 2);
      for (const line of wrapped) {
        if (cursorY + 18 > pageH - margin) {
          page = pdfDoc.addPage([pageW, pageH]);
          cursorY = margin;
        }
        page.drawText(line, {
          x: margin,
          y: pageH - cursorY - 11,
          size: 11,
          font: fontRegular,
          color: rgb(0.11, 0.17, 0.25),
        });
        cursorY += 16;
      }
    }

    const pdfBytes = await pdfDoc.save();
    return { pdfBytes, slideCount: pdfDoc.getPageCount() };
  }
}
