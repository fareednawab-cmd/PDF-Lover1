import express, { Request, Response } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import JSZip from 'jszip';

dotenv.config();

const execFileAsync = promisify(execFile);

const ROOT_DIR = typeof __dirname !== 'undefined' ? __dirname : process.cwd();

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

// Initialize Gemini SDK with server-side API Key
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// AI Endpoint: General document inquiry or chat
app.post('/api/ai/ask', async (req: Request, res: Response) => {
  try {
    const { question, contextText, pageNumber } = req.body;
    if (!question) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please ensure it is set.'
      });
    }

    const prompt = `You are PDF Lover's intelligent assistant.
The user is reviewing a PDF document. Answer the user's question accurately using the document context provided below.
If the answer is found in the text, provide a clear, concise, and helpful response. If page number is relevant, mention it.

Context from PDF (Page ${pageNumber || 'All'}):
"""
${(contextText || '').slice(0, 30000)}
"""

User Question:
${question}
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
    });

    const reply = response.text || 'No response generated.';
    return res.json({ reply });
  } catch (error: any) {
    console.error('AI ask error:', error);
    return res.status(500).json({ error: error.message || 'Failed to analyze PDF with AI' });
  }
});

// AI Endpoint: Summarize Document or Selected Pages
app.post('/api/ai/summarize', async (req: Request, res: Response) => {
  try {
    const { contextText, mode } = req.body; // mode: 'quick' | 'detailed' | 'bullet_points'
    if (!contextText) {
      return res.status(400).json({ error: 'Context text is required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server.'
      });
    }

    const prompt = `You are a professional executive document analyst for PDF Lover.
Analyze the following PDF content and generate a high-clarity summary:
- Document Overview / Purpose
- Key Takeaways & Facts
- Actionable Next Steps or Crucial Data Points
Keep it scannable, high-impact, professional, with natural formatting.

Document Content:
"""
${contextText.slice(0, 32000)}
"""
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
    });

    return res.json({ summary: response.text || 'Unable to generate summary.' });
  } catch (error: any) {
    console.error('AI summarize error:', error);
    return res.status(500).json({ error: error.message || 'Failed to summarize' });
  }
});

// AI Endpoint: Smart Table Extraction to structured JSON for Excel
app.post('/api/ai/extract-tables', async (req: Request, res: Response) => {
  try {
    const { contextText } = req.body;
    if (!contextText) {
      return res.status(400).json({ error: 'Context text is required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server.'
      });
    }

    const prompt = `You are an expert OCR & data tabular extractor for PDF Lover.
Analyze the provided PDF text and detect ANY tables, financial schedules, line item invoices, data lists, or tabular structures.
Convert them into clean structured tabular data.

Return ONLY a valid JSON object matching this schema:
{
  "tables": [
    {
      "sheetName": "string (e.g. Invoices, Financials, Sheet1)",
      "headers": ["Col 1", "Col 2", "Col 3"],
      "rows": [
        ["val1", "val2", 123.45],
        ["val3", "val4", 678.90]
      ]
    }
  ]
}

If no obvious table exists, construct a sensible table of the key entities or structured key-value items found in the document.
Do not wrap in markdown quotes if possible, or return strictly valid JSON.

Document text:
"""
${contextText.slice(0, 30000)}
"""
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
    });

    const raw = response.text || '{}';
    let cleanJson = raw.trim();
    if (cleanJson.startsWith('```json')) {
      cleanJson = cleanJson.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    try {
      const parsed = JSON.parse(cleanJson);
      return res.json(parsed);
    } catch {
      return res.json({ tables: [], rawText: raw });
    }
  } catch (error: any) {
    console.error('AI table extraction error:', error);
    return res.status(500).json({ error: error.message || 'Failed to extract tables' });
  }
});

// AI Endpoint: Translate document text
app.post('/api/ai/translate', async (req: Request, res: Response) => {
  try {
    const { text, targetLanguage } = req.body;
    if (!text || !targetLanguage) {
      return res.status(400).json({ error: 'Text and targetLanguage are required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server.'
      });
    }

    const prompt = `Translate the following text into ${targetLanguage}. Maintain accurate tone, terminology, formatting, and numerical details.

Text to translate:
"""
${text.slice(0, 25000)}
"""
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
    });

    return res.json({ translatedText: response.text || '' });
  } catch (error: any) {
    console.error('AI translation error:', error);
    return res.status(500).json({ error: error.message || 'Failed to translate' });
  }
});

// AI Endpoint: OCR extraction from scanned PDF page image
app.post('/api/ai/ocr', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', pageNumber = 1 } = req.body;
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'imageBase64 is required for OCR' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
    }

    const imagePart = {
      inlineData: {
        mimeType,
        data: imageBase64,
      },
    };

    const textPart = {
      text: `Perform high-accuracy OCR on this scanned PDF document image (Page ${pageNumber}).
Extract ALL visible text in natural top-to-bottom, left-to-right reading order.
For each distinct line of text, provide its exact text string and normalized bounding box coordinates [ymin, xmin, ymax, xmax] scaled from 0 to 1000 relative to the image dimensions.
If the page is completely blank and has no readable text, return empty fullText and an empty lines array.`,
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts: [imagePart, textPart] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fullText: {
              type: Type.STRING,
              description: 'Complete extracted text of the page in natural reading order.',
            },
            lines: {
              type: Type.ARRAY,
              description: 'Line-by-line OCR detections with 0-1000 normalized bounding boxes.',
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING },
                  ymin: { type: Type.NUMBER },
                  xmin: { type: Type.NUMBER },
                  ymax: { type: Type.NUMBER },
                  xmax: { type: Type.NUMBER },
                },
                required: ['text', 'ymin', 'xmin', 'ymax', 'xmax'],
              },
            },
          },
          required: ['fullText', 'lines'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    let cleanJson = raw;
    if (cleanJson.startsWith('```json')) {
      cleanJson = cleanJson.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    const clamp = (val: unknown, fallback: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(0, Math.min(1000, n));
    };

    try {
      const parsed = JSON.parse(cleanJson);
      const rawLines = Array.isArray(parsed.lines) ? parsed.lines : [];
      const lines = rawLines
        .filter((l: any) => l && typeof l.text === 'string' && l.text.trim().length > 0)
        .map((l: any) => {
          const ymin = clamp(l.ymin, 50);
          const xmin = clamp(l.xmin, 50);
          const ymax = Math.max(ymin + 8, clamp(l.ymax, ymin + 25));
          const xmax = Math.max(xmin + 10, clamp(l.xmax, 900));
          return {
            text: String(l.text).trim(),
            ymin,
            xmin,
            ymax,
            xmax,
          };
        });

      const fullText =
        typeof parsed.fullText === 'string' && parsed.fullText.trim()
          ? parsed.fullText.trim()
          : lines.map((l: { text: string }) => l.text).join('\n');

      return res.json({ fullText, lines });
    } catch {
      return res.json({
        fullText: raw.replace(/[{}"]/g, '').trim(),
        lines: [],
      });
    }
  } catch (error: any) {
    console.error('AI OCR error:', error);
    return res.status(500).json({ error: error.message || 'Failed to perform OCR on page' });
  }
});

// Normalize eSCL / AirScan base URL safely
function normalizeEsclBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Scanner URL or IP address is required');
  }
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  const parsed = new URL(withProto);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP/HTTPS eSCL scanner endpoints are supported');
  }
  return `${parsed.protocol}//${parsed.host}`;
}

interface DetectedScannerDevice {
  id: string;
  name: string;
  source: 'wia' | 'sane' | 'escl';
  scannerUrl?: string;
}

// Scanner Endpoint: Discover locally attached scanners (Windows WIA / Linux SANE)
app.get('/api/scanner/devices', async (_req: Request, res: Response) => {
  const platform = process.platform;
  const devices: DetectedScannerDevice[] = [];
  let hint = '';

  try {
    if (platform === 'win32') {
      const psScript = `
        $dm = New-Object -ComObject WIA.DeviceManager
        foreach ($d in $dm.DeviceInfos) {
          if ($d.Type -eq 1) {
            $name = $d.Properties("Name").Value
            Write-Output ($d.DeviceID + "|" + $name)
          }
        }
      `;
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { timeout: 4500 }
      );
      stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((line) => {
          const [id, ...nameParts] = line.split('|');
          if (id) {
            devices.push({
              id: id.trim(),
              name: nameParts.join('|').trim() || 'Windows WIA Scanner',
              source: 'wia',
            });
          }
        });
      if (devices.length === 0) {
        hint = 'No USB/WIA scanner detected on this Windows host. Connect a scanner, enter a Wi-Fi eSCL IP, or use Camera Scan.';
      }
    } else if (platform === 'linux') {
      try {
        const { stdout } = await execFileAsync(
          'scanimage',
          ['-f', '%d|%v %m%n'],
          { timeout: 4000 }
        );
        stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .forEach((line) => {
            const [id, ...nameParts] = line.split('|');
            if (id) {
              devices.push({
                id: id.trim(),
                name: nameParts.join('|').trim() || id.trim(),
                source: 'sane',
              });
            }
          });
        if (devices.length === 0) {
          hint = 'No SANE scanners detected on this server. Use a Wi-Fi AirScan (eSCL) IP, Live Camera Scan, or Scanner File Import.';
        }
      } catch {
        hint = 'Local USB/SANE driver access is unavailable in this environment. Use Wi-Fi AirScan (eSCL), Live Camera Scan, or Import Scan.';
      }
    } else {
      hint = 'Enter your Wi-Fi AirScan (eSCL) scanner IP, or use Live Camera Scan / Scanner File Import.';
    }
  } catch {
    hint = 'Unable to query local hardware drivers. Use Wi-Fi AirScan (eSCL), Live Camera Scan, or Import Scan.';
  }

  return res.json({ platform, devices, hint });
});

// Scanner Endpoint: Inspect AirScan / Mopria eSCL network scanner capabilities
app.post('/api/scanner/discover-escl', async (req: Request, res: Response) => {
  try {
    const { scannerUrl } = req.body;
    const baseUrl = normalizeEsclBaseUrl(String(scannerUrl || ''));
    const capUrl = `${baseUrl}/eSCL/ScannerCapabilities`;

    const response = await fetch(capUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return res.status(502).json({
        error: `Scanner responded with HTTP ${response.status} at ${capUrl}`,
      });
    }

    const xml = await response.text();
    const makeMatch = xml.match(/<pwg:MakeAndModel>([^<]+)<\/pwg:MakeAndModel>/i)
      || xml.match(/<MakeAndModel>([^<]+)<\/MakeAndModel>/i);
    const modelName = makeMatch ? makeMatch[1].trim() : `Network eSCL Scanner (${baseUrl})`;

    return res.json({
      device: {
        id: `escl:${baseUrl}`,
        name: modelName,
        source: 'escl',
        scannerUrl: baseUrl,
      },
    });
  } catch (err: any) {
    return res.status(502).json({
      error: err?.message || 'Could not reach eSCL / AirScan scanner on the network.',
    });
  }
});

// Scanner Endpoint: Acquire a page image directly from WIA, SANE, or eSCL scanner
app.post('/api/scanner/acquire', async (req: Request, res: Response) => {
  try {
    const {
      source,
      deviceId,
      scannerUrl,
      dpi = 300,
      colorMode = 'color',
      paperSize = 'letter',
    } = req.body as {
      source: 'wia' | 'sane' | 'escl';
      deviceId?: string;
      scannerUrl?: string;
      dpi?: number;
      colorMode?: 'color' | 'grayscale' | 'bw';
      paperSize?: 'letter' | 'a4';
    };

    const safeDpi = [150, 200, 300, 600].includes(Number(dpi)) ? Number(dpi) : 300;

    if (source === 'escl') {
      const baseUrl = normalizeEsclBaseUrl(String(scannerUrl || deviceId?.replace(/^escl:/, '') || ''));
      const esclColor =
        colorMode === 'bw'
          ? 'BlackAndWhite1'
          : colorMode === 'grayscale'
          ? 'Grayscale8'
          : 'RGB24';
      // eSCL coordinates are in 1/300ths of an inch
      const width300 = paperSize === 'a4' ? 2480 : 2550;
      const height300 = paperSize === 'a4' ? 3508 : 3300;

      const scanSettingsXml = `<?xml version="1.0" encoding="UTF-8"?>
<scan:ScanSettings xmlns:scan="http://schemas.hp.com/imaging/escl/2011/05/03" xmlns:pwg="http://www.pwg.org/schemas/2010/12/sm">
  <pwg:Version>2.0</pwg:Version>
  <scan:Intent>Document</scan:Intent>
  <pwg:ScanRegions>
    <pwg:ScanRegion>
      <pwg:ContentRegionUnits>escl:ThreeHundredthsOfInches</pwg:ContentRegionUnits>
      <pwg:XOffset>0</pwg:XOffset>
      <pwg:YOffset>0</pwg:YOffset>
      <pwg:Width>${width300}</pwg:Width>
      <pwg:Height>${height300}</pwg:Height>
    </pwg:ScanRegion>
  </pwg:ScanRegions>
  <pwg:InputSource>Platen</pwg:InputSource>
  <scan:ColorMode>${esclColor}</scan:ColorMode>
  <scan:DocumentFormatExt>image/jpeg</scan:DocumentFormatExt>
  <scan:XResolution>${safeDpi}</scan:XResolution>
  <scan:YResolution>${safeDpi}</scan:YResolution>
</scan:ScanSettings>`;

      const jobRes = await fetch(`${baseUrl}/eSCL/ScanJobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml' },
        body: scanSettingsXml,
        signal: AbortSignal.timeout(15000),
      });

      if (!jobRes.ok) {
        return res.status(502).json({
          error: `Scanner rejected ScanJob (HTTP ${jobRes.status}). Verify paper is ready and eSCL is enabled.`,
        });
      }

      const location = jobRes.headers.get('location');
      if (!location) {
        return res.status(502).json({ error: 'Scanner did not return a ScanJob Location header.' });
      }

      const jobUrl = location.startsWith('http') ? location : `${baseUrl}${location.startsWith('/') ? '' : '/'}${location}`;
      const docRes = await fetch(`${jobUrl.replace(/\/$/, '')}/NextDocument`, {
        method: 'GET',
        signal: AbortSignal.timeout(45000),
      });

      if (!docRes.ok) {
        return res.status(502).json({ error: `Failed to download scanned page (HTTP ${docRes.status}).` });
      }

      const contentType = docRes.headers.get('content-type') || 'image/jpeg';
      const mimeType = contentType.includes('png') ? 'image/png' : 'image/jpeg';
      const arrBuf = await docRes.arrayBuffer();
      const base64 = Buffer.from(arrBuf).toString('base64');
      return res.json({ dataUrl: `data:${mimeType};base64,${base64}`, mimeType });
    }

    if (source === 'wia') {
      if (process.platform !== 'win32') {
        return res.status(400).json({ error: 'Windows WIA scanning is only available when running on Windows.' });
      }
      if (!deviceId) {
        return res.status(400).json({ error: 'A WIA device ID is required.' });
      }

      const tmpFile = path.join(os.tmpdir(), `pdf_lover_scan_${Date.now()}.jpg`);
      const wiaIntent = colorMode === 'bw' ? 4 : colorMode === 'grayscale' ? 2 : 1;
      const safeDeviceId = deviceId.replace(/'/g, "''");
      const safeTmpFile = tmpFile.replace(/'/g, "''");

      const psAcquire = `
        $dm = New-Object -ComObject WIA.DeviceManager
        $info = $dm.DeviceInfos | Where-Object { $_.DeviceID -eq '${safeDeviceId}' } | Select-Object -First 1
        if (-not $info) { throw 'Scanner device not found' }
        $dev = $info.Connect()
        $item = $dev.Items[1]
        try { $item.Properties("6146").Value = ${wiaIntent} } catch {}
        try { $item.Properties("6147").Value = ${safeDpi} } catch {}
        try { $item.Properties("6148").Value = ${safeDpi} } catch {}
        $img = $item.Transfer("{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}")
        $img.SaveFile('${safeTmpFile}')
      `;

      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psAcquire],
        { timeout: 60000 }
      );

      const buf = await fs.readFile(tmpFile);
      await fs.unlink(tmpFile).catch(() => {});
      const base64 = buf.toString('base64');
      return res.json({ dataUrl: `data:image/jpeg;base64,${base64}`, mimeType: 'image/jpeg' });
    }

    if (source === 'sane') {
      if (!deviceId) {
        return res.status(400).json({ error: 'A SANE device ID is required.' });
      }
      const saneMode = colorMode === 'bw' ? 'Lineart' : colorMode === 'grayscale' ? 'Gray' : 'Color';
      const { stdout } = await execFileAsync(
        'scanimage',
        ['-d', deviceId, '--resolution', String(safeDpi), '--mode', saneMode, '--format=png'],
        { encoding: 'buffer', maxBuffer: 25 * 1024 * 1024, timeout: 60000 }
      );
      const base64 = Buffer.from(stdout).toString('base64');
      return res.json({ dataUrl: `data:image/png;base64,${base64}`, mimeType: 'image/png' });
    }

    return res.status(400).json({ error: 'Unsupported scanner source.' });
  } catch (err: any) {
    console.error('Scanner acquire error:', err);
    return res.status(502).json({
      error: err?.message || 'Failed to acquire scanned page from scanner.',
    });
  }
});

// Windows Desktop Setup Kit (.zip) export endpoint
async function addDirToZip(zip: JSZip, fsDir: string, zipPrefix: string, ignoreSet: Set<string>) {
  const entries = await fs.readdir(fsDir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (ignoreSet.has(entry.name)) continue;
    const fullPath = path.join(fsDir, entry.name);
    const relPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await addDirToZip(zip, fullPath, relPath, ignoreSet);
    } else if (entry.isFile()) {
      const content = await fs.readFile(fullPath);
      zip.file(relPath, content);
    }
  }
}

app.get('/api/windows/download-kit', async (_req: Request, res: Response) => {
  try {
    const zip = new JSZip();
    const projectRoot = process.cwd();
    const ignoreNames = new Set(['node_modules', '.git', 'release', '.DS_Store']);

    const rootFiles = [
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'index.html',
      'server.ts',
      'metadata.json',
      '.env.example',
      'electron-builder.yml',
      'Setup_Windows.bat',
      'Run_PDF_Lover_Windows.bat',
    ];

    for (const file of rootFiles) {
      const p = path.join(projectRoot, file);
      const data = await fs.readFile(p).catch(() => null);
      if (data) {
        if (file.endsWith('.bat')) {
          const crlf = data.toString('utf8').replace(/\r?\n/g, '\r\n');
          zip.file(file, crlf);
        } else {
          zip.file(file, data);
        }
      }
    }

    const dirs = ['src', 'public', 'electron', '.github'];
    for (const dir of dirs) {
      const p = path.join(projectRoot, dir);
      await addDirToZip(zip, p, dir, ignoreNames);
    }

    // Include desktop manifest without any local desktop/node_modules or build artifacts
    const desktopPkg = await fs
      .readFile(path.join(projectRoot, 'desktop', 'package.json'))
      .catch(() => null);
    if (desktopPkg) {
      zip.file('desktop/package.json', desktopPkg);
    }

    zip.file(
      'WINDOWS_SETUP_README.txt',
      [
        'PDF LOVER — WINDOWS DESKTOP SETUP KIT',
        '======================================',
        '',
        'Option 1: Build Windows Setup Installer (.exe)',
        '  1. Install Node.js 20+ LTS (https://nodejs.org/) if not already installed.',
        '  2. Double-click Setup_Windows.bat',
        '  3. Wait for the build to complete. Your Windows executables will appear in release\\:',
        '     - release\\PDF Lover Setup 1.0.0.exe    (NSIS Setup Wizard + Start Menu + Desktop Shortcut + .pdf File Association)',
        '     - release\\PDF Lover Portable 1.0.0.exe (Standalone portable executable)',
        '',
        'Option 2: Run Immediately on Windows (Local App Window + USB Scanner Support)',
        '  1. Double-click Run_PDF_Lover_Windows.bat',
        '  2. Opens PDF Lover locally in standalone Microsoft Edge App mode.',
        '',
        'Option 3: Build Automatically in the Cloud (No Local Node.js Needed)',
        '  1. Push this folder to a GitHub repository.',
        '  2. Open the Actions tab and run "Build Windows Setup Installer (.exe)".',
        '  3. Download the compiled PDF-Lover-Windows-Setup artifact (.exe files).',
        '',
        'Offline PDF Rendering:',
        '  PDF.js worker (public/pdf.worker.min.mjs) is bundled locally, and Setup_Windows.bat',
        '  also packages offline CMaps so PDF viewing, editing, signing & exporting work offline.',
        '',
        'Optional AI Features:',
        '  Create a .env file in this folder with GEMINI_API_KEY=your_key to enable AI Summary & OCR.',
      ].join('\r\n')
    );

    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="PDF_Lover_Windows_Setup_Kit.zip"');
    res.send(zipBuffer);
  } catch (err: any) {
    console.error('Failed to package Windows setup kit:', err);
    res.status(500).json({ error: err?.message || 'Failed to package Windows setup kit.' });
  }
});

// Setup Vite or static serving
export async function startServer(options?: {
  port?: number;
  host?: string;
  distDir?: string;
  isProd?: boolean;
}): Promise<{ port: number; server: ReturnType<typeof app.listen> }> {
  const isProd = options?.isProd ?? process.env.NODE_ENV === 'production';
  const listenPort = options?.port ?? DEFAULT_PORT;
  const listenHost = options?.host ?? '0.0.0.0';
  const resolvedDistDir = options?.distDir ?? path.resolve(ROOT_DIR, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(resolvedDistDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(resolvedDistDir, 'index.html'));
    });
  }

  return await new Promise((resolve) => {
    const server = app.listen(listenPort, listenHost, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : listenPort;
      console.log(`PDF Lover server running at http://${listenHost}:${actualPort}`);
      resolve({ port: actualPort, server });
    });
  });
}

const isMainCli =
  typeof require !== 'undefined'
    ? require.main === module
    : Boolean(process.argv[1] && path.basename(process.argv[1]).startsWith('server'));

if (isMainCli) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

