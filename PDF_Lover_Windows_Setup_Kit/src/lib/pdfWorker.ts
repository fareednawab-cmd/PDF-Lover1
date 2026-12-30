import * as pdfjsLib from 'pdfjs-dist';

// Use locally bundled worker so PDF rendering works 100% offline in Windows Desktop (.exe) and PWA builds
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
}

export { pdfjsLib };
