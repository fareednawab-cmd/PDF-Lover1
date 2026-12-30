import { ExtractedTextBlock } from '../types/pdf';
import { PdfEngine } from './pdfEngine';

interface OcrLineResult {
  text: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export class OcrEngine {
  static async ocrPdfPage(
    pdfDoc: any,
    pageNumber: number,
    rotation: number = 0
  ): Promise<{ fullText: string; blocks: ExtractedTextBlock[] }> {
    const rendered = await PdfEngine.renderPageToImage(pdfDoc, pageNumber, 2.0, rotation);

    const response = await fetch('/api/ai/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: rendered.base64,
        mimeType: rendered.mimeType,
        pageNumber,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `OCR failed for page ${pageNumber}`);
    }

    const rawLines: OcrLineResult[] = Array.isArray(data.lines) ? data.lines : [];
    const fullText: string =
      typeof data.fullText === 'string' && data.fullText.trim()
        ? data.fullText.trim()
        : rawLines
            .map((l) => l.text)
            .join('\n')
            .trim();

    let blocks: ExtractedTextBlock[] = rawLines
      .filter((l) => l && typeof l.text === 'string' && l.text.trim())
      .map((l) => {
        const x = (l.xmin / 1000) * rendered.originalWidth;
        const y = (l.ymin / 1000) * rendered.originalHeight;
        const w = Math.max(12, ((l.xmax - l.xmin) / 1000) * rendered.originalWidth);
        const h = Math.max(10, ((l.ymax - l.ymin) / 1000) * rendered.originalHeight);
        const fontSize = Math.max(8, Math.min(44, Math.round(h * 0.78)));

        return {
          text: l.text.trim(),
          x,
          y,
          width: w,
          height: h,
          fontSize,
          fontName: 'OCR',
          pageNumber,
          pageWidth: rendered.originalWidth,
          pageHeight: rendered.originalHeight,
        };
      });

    // Fallback: synthesize positioned blocks if server returned fullText without line boxes
    if (blocks.length === 0 && fullText) {
      const textLines = fullText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const stepY = Math.min(24, (rendered.originalHeight - 100) / Math.max(1, textLines.length));

      blocks = textLines.map((line, idx) => ({
        text: line,
        x: 48,
        y: 50 + idx * stepY,
        width: rendered.originalWidth - 96,
        height: 14,
        fontSize: 11,
        fontName: 'OCR',
        pageNumber,
        pageWidth: rendered.originalWidth,
        pageHeight: rendered.originalHeight,
      }));
    }

    return { fullText, blocks };
  }
}
