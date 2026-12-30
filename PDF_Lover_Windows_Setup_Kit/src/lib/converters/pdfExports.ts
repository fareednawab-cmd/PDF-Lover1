import JSZip from 'jszip';
import { DocumentState } from '../../types/pdf';
import { PdfEngine } from '../pdfEngine';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class PdfExports {
  static exportPdfToHtmlBlob(docState: DocumentState): Blob {
    const title = docState.fileName.replace(/\.pdf$/i, '') || 'PDF Document';
    const pageSections = docState.pages
      .map((p) => {
        const text = (docState.fullTextByPage[p.pageNumber] || '').trim();
        const paragraphs = text
          ? text
              .split(/\r?\n+/)
              .map((line) => `<p>${escapeHtml(line.trim())}</p>`)
              .join('\n')
          : '<p><em>(No extracted text on this page)</em></p>';
        return `<section class="page"><h2>Page ${p.pageNumber}</h2>${paragraphs}</section>`;
      })
      .join('\n');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f4f7fb; color: #1c2b40; margin: 0; padding: 32px 16px; line-height: 1.6; }
    main { max-width: 820px; margin: 0 auto; }
    header { margin-bottom: 24px; border-bottom: 2px solid #123b70; padding-bottom: 12px; }
    h1 { margin: 0; font-size: 24px; color: #123b70; }
    .meta { font-size: 13px; color: #64748b; margin-top: 4px; }
    .page { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 24px; margin-bottom: 20px; box-shadow: 0 2px 10px rgba(28,43,64,0.05); }
    .page h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #1769bb; margin-top: 0; }
    p { margin: 0 0 10px; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">${docState.numPages} page(s) · Exported from PDF Lover</div>
    </header>
    ${pageSections}
  </main>
</body>
</html>`;

    return new Blob([html], { type: 'text/html;charset=utf-8' });
  }

  static exportPdfToTextBlob(
    docState: DocumentState,
    format: 'txt' | 'md' | 'json'
  ): Blob {
    if (format === 'json') {
      const payload = {
        fileName: docState.fileName,
        numPages: docState.numPages,
        exportedAt: new Date().toISOString(),
        pages: docState.pages.map((p) => ({
          pageNumber: p.pageNumber,
          rotation: p.rotation,
          text: docState.fullTextByPage[p.pageNumber] || '',
        })),
      };
      return new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
    }

    if (format === 'md') {
      const md = docState.pages
        .map(
          (p) =>
            `## Page ${p.pageNumber}\n\n${(docState.fullTextByPage[p.pageNumber] || '').trim()}`
        )
        .join('\n\n---\n\n');
      return new Blob([md], { type: 'text/markdown;charset=utf-8' });
    }

    const txt = docState.pages
      .map(
        (p) =>
          `=== Page ${p.pageNumber} ===\n\n${(docState.fullTextByPage[p.pageNumber] || '').trim()}`
      )
      .join('\n\n');
    return new Blob([txt], { type: 'text/plain;charset=utf-8' });
  }

  static async exportAllPagesToImagesZip(
    docState: DocumentState,
    format: 'png' | 'jpeg',
    onProgress?: (done: number, total: number) => void
  ): Promise<Blob> {
    if (!docState.fileBytes) {
      throw new Error('No PDF document loaded');
    }

    const pdfDoc = await PdfEngine.loadPdfJsDocument(docState.fileBytes);
    const zip = new JSZip();
    const total = docState.pages.length;
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const canvas = document.createElement('canvas');

    for (let i = 0; i < total; i++) {
      const p = docState.pages[i];
      const sourcePage = p.originalIndex + 1;
      await PdfEngine.renderPageToCanvas(pdfDoc, sourcePage, canvas, 2.0, p.rotation || 0);
      const dataUrl = canvas.toDataURL(`image/${format}`, 0.94);
      const base64 = dataUrl.split(',')[1];
      const padded = String(p.pageNumber).padStart(2, '0');
      zip.file(`page_${padded}.${ext}`, base64, { base64: true });
      onProgress?.(i + 1, total);
    }

    return await zip.generateAsync({ type: 'blob' });
  }
}
