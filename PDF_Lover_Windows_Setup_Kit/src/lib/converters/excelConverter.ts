import * as XLSX from 'xlsx';
import { ExtractedTable, ExtractedTextBlock } from '../../types/pdf';

export class ExcelConverter {
  // Parse numeric string values to real numbers for Excel calculation
  static parseCellValue(val: string): string | number {
    const trimmed = val.trim();
    if (!trimmed) return '';

    // Check if currency or percentage or pure number
    const cleanNumber = trimmed.replace(/^\$/, '').replace(/,/g, '').replace(/%$/, '');
    if (/^-?\d+(\.\d+)?$/.test(cleanNumber)) {
      const num = parseFloat(cleanNumber);
      if (!isNaN(num)) return num;
    }
    return trimmed;
  }

  // Detect tables automatically from extracted PDF text
  static detectTablesFromBlocks(
    blocks: ExtractedTextBlock[],
    numPages: number
  ): ExtractedTable[] {
    const tables: ExtractedTable[] = [];

    for (let p = 1; p <= numPages; p++) {
      const pageBlocks = blocks.filter((b) => b.pageNumber === p);

      // Group into lines by Y
      const linesMap = new Map<number, ExtractedTextBlock[]>();
      pageBlocks.forEach((b) => {
        // Round Y to nearest 8 pixels
        const roundedY = Math.round(b.y / 8) * 8;
        if (!linesMap.has(roundedY)) {
          linesMap.set(roundedY, []);
        }
        linesMap.get(roundedY)!.push(b);
      });

      // Sort lines top to bottom
      const sortedYs = Array.from(linesMap.keys()).sort((a, b) => a - b);
      const multiColLines: string[][] = [];

      for (const y of sortedYs) {
        const line = linesMap.get(y)!.sort((a, b) => a.x - b.x);
        // Only consider if 2 or more distinct text items
        if (line.length >= 2) {
          multiColLines.push(line.map((item) => item.text.trim()));
        }
      }

      if (multiColLines.length >= 2) {
        // Headers are typically the first line
        const headers = multiColLines[0];
        const rows = multiColLines.slice(1).map((row) =>
          row.map((cell) => this.parseCellValue(cell))
        );

        tables.push({
          sheetName: `Page_${p}_Data`,
          headers: headers,
          rows: rows,
        });
      }
    }

    // Fallback if no clean table is detected: build a general document structured table
    if (tables.length === 0 && blocks.length > 0) {
      const rows = blocks.map((b, idx) => [
        idx + 1,
        b.pageNumber,
        b.text,
        Math.round(b.fontSize),
      ]);
      tables.push({
        sheetName: 'Document_Content',
        headers: ['Index', 'Page', 'Text Snippet', 'Font Size'],
        rows,
      });
    }

    return tables;
  }

  // Export tables directly to an XLSX Blob
  static exportTablesToWorkbookBlob(tables: ExtractedTable[], format: 'xlsx' | 'csv' = 'xlsx'): Blob {
    const wb = XLSX.utils.book_new();

    if (tables.length === 0) {
      // Empty sheet fallback
      const ws = XLSX.utils.aoa_to_sheet([['No tabular data detected in PDF.']]);
      XLSX.utils.book_append_sheet(wb, ws, 'Data');
    } else {
      tables.forEach((tbl, idx) => {
        const cleanSheetName = (tbl.sheetName || `Sheet_${idx + 1}`)
          .replace(/[\\/?*[\]]/g, '')
          .slice(0, 31);

        const dataGrid = [tbl.headers, ...tbl.rows];
        const ws = XLSX.utils.aoa_to_sheet(dataGrid);

        // Auto-fit column widths
        const colWidths = tbl.headers.map((h, colIdx) => {
          let maxLen = (h || '').toString().length;
          tbl.rows.forEach((row) => {
            const cellLen = (row[colIdx] ?? '').toString().length;
            if (cellLen > maxLen) maxLen = cellLen;
          });
          return { wch: Math.min(Math.max(maxLen + 3, 10), 50) };
        });
        ws['!cols'] = colWidths;

        XLSX.utils.book_append_sheet(wb, ws, cleanSheetName);
      });
    }

    if (format === 'csv') {
      const firstSheetName = wb.SheetNames[0] || 'Sheet1';
      const ws = wb.Sheets[firstSheetName];
      const csvStr = XLSX.utils.sheet_to_csv(ws);
      return new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    }

    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }
}
