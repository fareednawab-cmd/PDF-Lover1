import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
} from 'docx';
import { ExtractedTextBlock } from '../../types/pdf';

export interface WordExportOptions {
  title?: string;
  author?: string;
  preservePageBreaks?: boolean;
}

export class WordConverter {
  static async convertPdfToDocx(
    blocks: ExtractedTextBlock[],
    numPages: number,
    options: WordExportOptions = {}
  ): Promise<Blob> {
    const docChildren: (Paragraph | Table)[] = [];

    // Document Title Banner
    docChildren.push(
      new Paragraph({
        text: options.title || 'Exported Document',
        heading: HeadingLevel.TITLE,
        spacing: { after: 300 },
      })
    );

    // Group blocks by page
    for (let p = 1; p <= numPages; p++) {
      const pageBlocks = blocks
        .filter((b) => b.pageNumber === p)
        .sort((a, b) => {
          // Sort by Y first (top to bottom), then by X (left to right)
          if (Math.abs(a.y - b.y) > 6) {
            return a.y - b.y;
          }
          return a.x - b.x;
        });

      if (p > 1 && options.preservePageBreaks) {
        docChildren.push(
          new Paragraph({
            text: `--- Page ${p} ---`,
            spacing: { before: 400, after: 200 },
          })
        );
      }

      // Group into lines by similar Y
      const lines: ExtractedTextBlock[][] = [];
      let currentLine: ExtractedTextBlock[] = [];
      let currentY: number | null = null;

      for (const block of pageBlocks) {
        if (currentY === null || Math.abs(block.y - currentY) <= 8) {
          currentLine.push(block);
          currentY = block.y;
        } else {
          lines.push(currentLine.sort((a, b) => a.x - b.x));
          currentLine = [block];
          currentY = block.y;
        }
      }
      if (currentLine.length > 0) {
        lines.push(currentLine.sort((a, b) => a.x - b.x));
      }

      // Identify whether subsequent lines form a table (i.e. multi-column rows)
      let lineIdx = 0;
      while (lineIdx < lines.length) {
        const line = lines[lineIdx];

        // Check if this and next few lines look like a table (>= 2 columns with large gaps)
        const isMultiCol = line.length >= 3;
        const nextIsMultiCol = lineIdx + 1 < lines.length && lines[lineIdx + 1].length >= 2;

        if (isMultiCol && nextIsMultiCol) {
          // Collect table rows
          const tableRowsData: string[][] = [];
          while (lineIdx < lines.length && lines[lineIdx].length >= 2) {
            tableRowsData.push(lines[lineIdx].map((item) => item.text.trim()));
            lineIdx++;
          }

          // Build Word Table
          const maxCols = Math.max(...tableRowsData.map((r) => r.length));
          const docxRows = tableRowsData.map((row, rIdx) => {
            const isHeader = rIdx === 0;
            const cells = [];
            for (let c = 0; c < maxCols; c++) {
              const cellText = row[c] || '';
              cells.push(
                new TableCell({
                  width: { size: Math.floor(9000 / maxCols), type: WidthType.DXA },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: cellText,
                          bold: isHeader,
                          color: isHeader ? '1E293B' : '334155',
                          size: isHeader ? 20 : 18, // half-points
                        }),
                      ],
                    }),
                  ],
                  shading: isHeader ? { fill: 'F1F5F9' } : undefined,
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
                    bottom: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
                    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                  },
                })
              );
            }
            return new TableRow({ children: cells });
          });

          docChildren.push(
            new Table({
              rows: docxRows,
              width: { size: 9000, type: WidthType.DXA },
            })
          );
          docChildren.push(new Paragraph({ text: '', spacing: { after: 150 } }));
          continue;
        }

        // Standard paragraph or heading
        const fullLineText = line.map((b) => b.text).join(' ').trim();
        const maxFontSize = Math.max(...line.map((b) => b.fontSize));

        if (maxFontSize >= 18) {
          docChildren.push(
            new Paragraph({
              text: fullLineText,
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 240, after: 120 },
            })
          );
        } else if (maxFontSize >= 13) {
          docChildren.push(
            new Paragraph({
              text: fullLineText,
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 200, after: 100 },
            })
          );
        } else {
          // Normal prose
          docChildren.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: fullLineText,
                  size: 22, // 11pt
                  color: '1E293B',
                }),
              ],
              spacing: { after: 100 },
              alignment: AlignmentType.LEFT,
            })
          );
        }

        lineIdx++;
      }
    }

    const doc = new Document({
      creator: options.author || 'PDF Lover',
      title: options.title || 'PDF Lover Export',
      sections: [
        {
          properties: {},
          children: docChildren,
        },
      ],
    });

    return await Packer.toBlob(doc);
  }
}
