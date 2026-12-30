import { ExtractedTextBlock, PageInfo } from '../types/pdf';

export interface SearchMatchRect {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface GlobalSearchMatch {
  id: string;
  index: number; // 0-based global order across document
  pageNumber: number;
  lineText: string;
  matchStart: number;
  matchEnd: number;
  isOcr: boolean;
  rects: SearchMatchRect[];
}

interface LineSegment {
  text: string;
  start: number;
  end: number;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  isOcr: boolean;
}

interface SearchableLine {
  pageNumber: number;
  lineText: string;
  isOcr: boolean;
  segments: LineSegment[];
}

function buildSearchableLinesForPage(
  pageNumber: number,
  extractedBlocks: ExtractedTextBlock[],
  fullTextByPage: Record<number, string>
): SearchableLine[] {
  const pageBlocks = extractedBlocks
    .filter((b) => b.pageNumber === pageNumber && b.text.trim())
    .sort((a, b) => {
      if (Math.abs(a.y - b.y) > Math.max(5, a.fontSize * 0.45)) return a.y - b.y;
      return a.x - b.x;
    });

  const lines: SearchableLine[] = [];

  if (pageBlocks.length > 0) {
    let currentGroup: ExtractedTextBlock[] = [];

    const flushGroup = () => {
      if (currentGroup.length === 0) return;

      const segments: LineSegment[] = [];
      let cursor = 0;
      const parts: string[] = [];
      let hasOcr = false;

      for (const block of currentGroup) {
        const clean = block.text.replace(/\s+/g, ' ').trim();
        if (!clean || block.pageWidth <= 0 || block.pageHeight <= 0) continue;

        if (block.fontName === 'OCR') hasOcr = true;
        if (parts.length > 0) {
          cursor += 1; // single separating space
        }

        const start = cursor;
        const end = start + clean.length;
        parts.push(clean);
        cursor = end;

        const xPct = Math.max(0, Math.min(100, (block.x / block.pageWidth) * 100));
        const yPct = Math.max(0, Math.min(100, (block.y / block.pageHeight) * 100));
        const wPct = Math.max(0.4, Math.min(100 - xPct, (block.width / block.pageWidth) * 100));
        const hPct = Math.max(0.8, Math.min(100 - yPct, (block.height / block.pageHeight) * 100));

        segments.push({
          text: clean,
          start,
          end,
          xPct,
          yPct,
          wPct,
          hPct,
          isOcr: block.fontName === 'OCR',
        });
      }

      const lineText = parts.join(' ');
      if (lineText && segments.length > 0) {
        lines.push({
          pageNumber,
          lineText,
          isOcr: hasOcr,
          segments,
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
        if (sameLine && horizontalGap < prev.fontSize * 3.0 && horizontalGap > -14) {
          currentGroup.push(block);
        } else {
          flushGroup();
          currentGroup.push(block);
        }
      }
    }
    flushGroup();

    if (lines.length > 0) {
      return lines;
    }
  }

  // Fallback to fullTextByPage if a page has text without positioned blocks
  const fallbackText = fullTextByPage[pageNumber]?.trim();
  if (fallbackText) {
    fallbackText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((lineText) => {
        lines.push({
          pageNumber,
          lineText,
          isOcr: true,
          segments: [],
        });
      });
  }

  return lines;
}

export function findGlobalSearchMatches(
  query: string,
  pages: PageInfo[],
  extractedBlocks: ExtractedTextBlock[],
  fullTextByPage: Record<number, string>,
  ocrPages?: Record<number, boolean>
): { matches: GlobalSearchMatch[]; countByPage: Record<number, number> } {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return { matches: [], countByPage: {} };
  }

  const matches: GlobalSearchMatch[] = [];
  const countByPage: Record<number, number> = {};

  for (const page of pages) {
    const pageLines = buildSearchableLinesForPage(
      page.pageNumber,
      extractedBlocks,
      fullTextByPage
    );

    for (let lineIdx = 0; lineIdx < pageLines.length; lineIdx++) {
      const line = pageLines[lineIdx];
      const lower = line.lineText.toLowerCase();
      let searchFrom = 0;

      while (true) {
        const foundAt = lower.indexOf(normalized, searchFrom);
        if (foundAt === -1) break;

        const matchStart = foundAt;
        const matchEnd = foundAt + normalized.length;
        const rects: SearchMatchRect[] = [];

        for (const seg of line.segments) {
          const overlapStart = Math.max(matchStart, seg.start);
          const overlapEnd = Math.min(matchEnd, seg.end);
          if (overlapEnd > overlapStart && seg.text.length > 0) {
            const fracStart = (overlapStart - seg.start) / seg.text.length;
            const fracEnd = (overlapEnd - seg.start) / seg.text.length;
            const rx = seg.xPct + fracStart * seg.wPct;
            const rw = Math.max(0.5, (fracEnd - fracStart) * seg.wPct);
            rects.push({
              xPct: Math.max(0, rx - 0.15),
              yPct: Math.max(0, seg.yPct - 0.15),
              wPct: Math.min(100 - Math.max(0, rx - 0.15), rw + 0.3),
              hPct: Math.min(100 - Math.max(0, seg.yPct - 0.15), seg.hPct + 0.3),
            });
          }
        }

        const idx = matches.length;
        matches.push({
          id: `match_${page.pageNumber}_${lineIdx}_${matchStart}_${idx}`,
          index: idx,
          pageNumber: page.pageNumber,
          lineText: line.lineText,
          matchStart,
          matchEnd,
          isOcr: line.isOcr || Boolean(ocrPages?.[page.pageNumber]),
          rects,
        });

        countByPage[page.pageNumber] = (countByPage[page.pageNumber] || 0) + 1;
        searchFrom = matchEnd;
      }
    }
  }

  return { matches, countByPage };
}
