import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export interface SampleDoc {
  id: string;
  title: string;
  category: string;
  description: string;
  fileName: string;
  generate: () => Promise<Uint8Array>;
}

export const SAMPLE_DOCS: SampleDoc[] = [
  {
    id: 'invoice',
    title: 'Consulting Services Invoice',
    category: 'Finance & Invoices',
    description: 'Structured commercial invoice with line items, tax calculations, and terms — ideal for Excel & Word export.',
    fileName: 'TechNova_Consulting_Invoice_INV-8492.pdf',
    generate: async () => {
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([612, 792]); // Standard US Letter
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      // Colors
      const brandDark = rgb(0.09, 0.12, 0.18);
      const accent = rgb(0.2, 0.45, 0.9);
      const slateMuted = rgb(0.4, 0.45, 0.55);
      const lineGray = rgb(0.85, 0.88, 0.92);

      // Header Brand
      page.drawText('TECHNOVA SOLUTIONS INC.', {
        x: 50,
        y: 720,
        size: 18,
        font: helveticaBold,
        color: brandDark,
      });
      page.drawText('Enterprise Cloud Architecture & Data Systems', {
        x: 50,
        y: 704,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });
      page.drawText('100 Montgomery St, Suite 1400, San Francisco, CA 94104', {
        x: 50,
        y: 692,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });

      // Invoice Badge / Meta on Right
      page.drawText('INVOICE', {
        x: 430,
        y: 720,
        size: 22,
        font: helveticaBold,
        color: accent,
      });
      page.drawText('Invoice No: INV-2026-8492', {
        x: 430,
        y: 700,
        size: 9,
        font: helveticaBold,
        color: brandDark,
      });
      page.drawText('Date: November 11, 2026', {
        x: 430,
        y: 688,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });
      page.drawText('Due Date: December 11, 2026', {
        x: 430,
        y: 676,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });

      // Divider
      page.drawLine({
        start: { x: 50, y: 655 },
        end: { x: 562, y: 655 },
        thickness: 1,
        color: lineGray,
      });

      // Bill To
      page.drawText('BILLED TO:', {
        x: 50,
        y: 635,
        size: 9,
        font: helveticaBold,
        color: slateMuted,
      });
      page.drawText('Apex Global Logistics Corp.', {
        x: 50,
        y: 620,
        size: 11,
        font: helveticaBold,
        color: brandDark,
      });
      page.drawText('Attn: Accounts Payable / Marcus Vance', {
        x: 50,
        y: 606,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page.drawText('550 W Adams St, Chicago, IL 60661', {
        x: 50,
        y: 594,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });
      page.drawText('marcus.vance@apexlogistics.io', {
        x: 50,
        y: 582,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });

      // Table Header
      const tableTop = 540;
      page.drawRectangle({
        x: 50,
        y: tableTop - 20,
        width: 512,
        height: 24,
        color: rgb(0.95, 0.96, 0.98),
      });

      page.drawText('Item Description', { x: 60, y: tableTop - 13, size: 9, font: helveticaBold, color: brandDark });
      page.drawText('Qty / Hours', { x: 310, y: tableTop - 13, size: 9, font: helveticaBold, color: brandDark });
      page.drawText('Unit Rate ($)', { x: 390, y: tableTop - 13, size: 9, font: helveticaBold, color: brandDark });
      page.drawText('Amount ($)', { x: 490, y: tableTop - 13, size: 9, font: helveticaBold, color: brandDark });

      // Table Rows
      const rows = [
        { desc: 'Cloud Infrastructure Architecture & VPC Migration', qty: '45.0', rate: '175.00', amount: '7875.00' },
        { desc: 'PostgreSQL High-Availability Cluster Deployment', qty: '32.0', rate: '185.00', amount: '5920.00' },
        { desc: 'Kubernetes Workload Orchestration & Helm Charts', qty: '28.5', rate: '165.00', amount: '4702.50' },
        { desc: 'Zero-Trust IAM Policy Implementation & Audit', qty: '18.0', rate: '190.00', amount: '3420.00' },
        { desc: 'Enterprise Data Pipeline ETL Automation Scripting', qty: '22.0', rate: '150.00', amount: '3300.00' },
      ];

      let currentY = tableTop - 45;
      rows.forEach((r, idx) => {
        // Subtle row separator
        page.drawLine({
          start: { x: 50, y: currentY - 8 },
          end: { x: 562, y: currentY - 8 },
          thickness: 0.5,
          color: lineGray,
        });

        page.drawText(`${idx + 1}. ${r.desc}`, { x: 60, y: currentY, size: 8.5, font: helvetica, color: brandDark });
        page.drawText(r.qty, { x: 320, y: currentY, size: 8.5, font: helvetica, color: brandDark });
        page.drawText(`$${r.rate}`, { x: 395, y: currentY, size: 8.5, font: helvetica, color: brandDark });
        page.drawText(`$${r.amount}`, { x: 495, y: currentY, size: 8.5, font: helveticaBold, color: brandDark });

        currentY -= 28;
      });

      // Summary section
      const summaryY = currentY - 20;
      page.drawText('Subtotal:', { x: 380, y: summaryY, size: 9, font: helvetica, color: slateMuted });
      page.drawText('$25,217.50', { x: 485, y: summaryY, size: 9, font: helveticaBold, color: brandDark });

      page.drawText('Sales Tax (8.5%):', { x: 380, y: summaryY - 18, size: 9, font: helvetica, color: slateMuted });
      page.drawText('$2,143.49', { x: 485, y: summaryY - 18, size: 9, font: helveticaBold, color: brandDark });

      page.drawLine({
        start: { x: 370, y: summaryY - 28 },
        end: { x: 562, y: summaryY - 28 },
        thickness: 1,
        color: brandDark,
      });

      page.drawText('Total Due (USD):', { x: 370, y: summaryY - 44, size: 11, font: helveticaBold, color: brandDark });
      page.drawText('$27,360.99', { x: 475, y: summaryY - 44, size: 12, font: helveticaBold, color: accent });

      // Payment Details & Notes
      page.drawText('PAYMENT TERMS & WIRE DETAILS', { x: 50, y: summaryY - 60, size: 9, font: helveticaBold, color: slateMuted });
      page.drawText('Bank: Silicon Valley Bank, N.A.', { x: 50, y: summaryY - 76, size: 8.5, font: helvetica, color: brandDark });
      page.drawText('Routing / ABA: 121140399', { x: 50, y: summaryY - 90, size: 8.5, font: helvetica, color: brandDark });
      page.drawText('Account Number: 8492-9102-3901', { x: 50, y: summaryY - 104, size: 8.5, font: helvetica, color: brandDark });
      page.drawText('Payment is due within 30 days of issuance. Thank you for your business!', {
        x: 50,
        y: summaryY - 124,
        size: 8,
        font: helvetica,
        color: slateMuted,
      });

      return await pdfDoc.save();
    },
  },
  {
    id: 'contract',
    title: 'Mutual Non-Disclosure Agreement',
    category: 'Contracts & Legal',
    description: 'Two-page legal agreement with standard legal clauses, sign-off blocks, and date fields.',
    fileName: 'Mutual_Non_Disclosure_Agreement_2026.pdf',
    generate: async () => {
      const pdfDoc = await PDFDocument.create();
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const brandDark = rgb(0.1, 0.12, 0.15);
      const slateMuted = rgb(0.35, 0.4, 0.48);

      // Page 1
      const page1 = pdfDoc.addPage([612, 792]);
      page1.drawText('MUTUAL NON-DISCLOSURE AGREEMENT', {
        x: 130,
        y: 720,
        size: 16,
        font: helveticaBold,
        color: brandDark,
      });

      page1.drawText('This Mutual Non-Disclosure Agreement ("Agreement") is entered into as of November 11, 2026 ("Effective Date"),', {
        x: 50,
        y: 680,
        size: 9.5,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('by and between Alpha Innovations LLC, a Delaware corporation ("Disclosing Party"), and', {
        x: 50,
        y: 665,
        size: 9.5,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('Partner Technologies Group Inc., a California corporation ("Receiving Party").', {
        x: 50,
        y: 650,
        size: 9.5,
        font: helvetica,
        color: brandDark,
      });

      // Section 1
      page1.drawText('1. Purpose of Disclosure', { x: 50, y: 615, size: 11, font: helveticaBold, color: brandDark });
      page1.drawText('The parties wish to explore a potential business collaboration relating to artificial intelligence, document', {
        x: 50,
        y: 598,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('processing pipelines, and secure cloud storage solutions ("Purpose"). In connection with the Purpose, each party', {
        x: 50,
        y: 584,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('may disclose confidential and proprietary technical and commercial information to the other.', {
        x: 50,
        y: 570,
        size: 9,
        font: helvetica,
        color: brandDark,
      });

      // Section 2
      page1.drawText('2. Definition of Confidential Information', { x: 50, y: 535, size: 11, font: helveticaBold, color: brandDark });
      page1.drawText('"Confidential Information" means all information disclosed by or on behalf of a party to the other party,', {
        x: 50,
        y: 518,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('whether orally, electronically, or in writing, including source code, specifications, product roadmaps,', {
        x: 50,
        y: 504,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('financial forecasts, customer lists, and proprietary algorithms, marked or reasonably understood to be confidential.', {
        x: 50,
        y: 490,
        size: 9,
        font: helvetica,
        color: brandDark,
      });

      // Section 3
      page1.drawText('3. Obligations & Standard of Care', { x: 50, y: 455, size: 11, font: helveticaBold, color: brandDark });
      page1.drawText('The Receiving Party agrees to protect the Confidential Information of the Disclosing Party with the same', {
        x: 50,
        y: 438,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('degree of care that it uses to protect its own confidential information of like kind, but no less than', {
        x: 50,
        y: 424,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('reasonable care. Receiving Party shall not disclose Confidential Information to any third party without consent.', {
        x: 50,
        y: 410,
        size: 9,
        font: helvetica,
        color: brandDark,
      });

      // Section 4
      page1.drawText('4. Term and Termination', { x: 50, y: 375, size: 11, font: helveticaBold, color: brandDark });
      page1.drawText('This Agreement shall remain in effect for a period of three (3) years from the Effective Date, whereupon', {
        x: 50,
        y: 358,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page1.drawText('the duty to maintain confidentiality shall survive for an additional period of two (2) years.', {
        x: 50,
        y: 344,
        size: 9,
        font: helvetica,
        color: brandDark,
      });

      page1.drawText('Page 1 of 2 — Confidential', { x: 250, y: 50, size: 8, font: helvetica, color: slateMuted });

      // Page 2
      const page2 = pdfDoc.addPage([612, 792]);
      page2.drawText('5. Governing Law and Jurisdiction', { x: 50, y: 720, size: 11, font: helveticaBold, color: brandDark });
      page2.drawText('This Agreement shall be governed by and construed in accordance with the laws of the State of Delaware,', {
        x: 50,
        y: 703,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page2.drawText('without regard to its conflict of law principles.', {
        x: 50,
        y: 689,
        size: 9,
        font: helvetica,
        color: brandDark,
      });

      // Signature Block
      page2.drawText('IN WITNESS WHEREOF, the parties hereto have executed this Agreement as of the Effective Date.', {
        x: 50,
        y: 620,
        size: 9.5,
        font: helvetica,
        color: brandDark,
      });

      // Disclosing Party Block
      page2.drawText('DISCLOSING PARTY:', { x: 50, y: 560, size: 10, font: helveticaBold, color: brandDark });
      page2.drawText('Alpha Innovations LLC', { x: 50, y: 545, size: 9, font: helvetica, color: brandDark });
      page2.drawLine({ start: { x: 50, y: 490 }, end: { x: 240, y: 490 }, thickness: 1, color: brandDark });
      page2.drawText('Authorized Signature: [Place Signature Here]', { x: 50, y: 475, size: 8, font: helvetica, color: slateMuted });
      page2.drawText('Name: Sarah Jenkins, VP Operations', { x: 50, y: 458, size: 8.5, font: helvetica, color: brandDark });
      page2.drawText('Date: November 11, 2026', { x: 50, y: 442, size: 8.5, font: helvetica, color: brandDark });

      // Receiving Party Block
      page2.drawText('RECEIVING PARTY:', { x: 330, y: 560, size: 10, font: helveticaBold, color: brandDark });
      page2.drawText('Partner Technologies Group Inc.', { x: 330, y: 545, size: 9, font: helvetica, color: brandDark });
      page2.drawLine({ start: { x: 330, y: 490 }, end: { x: 520, y: 490 }, thickness: 1, color: brandDark });
      page2.drawText('Authorized Signature: [Place Signature Here]', { x: 330, y: 475, size: 8, font: helvetica, color: slateMuted });
      page2.drawText('Name: David R. Lin, Chief Technology Officer', { x: 330, y: 458, size: 8.5, font: helvetica, color: brandDark });
      page2.drawText('Date: ________________________', { x: 330, y: 442, size: 8.5, font: helvetica, color: brandDark });

      page2.drawText('Page 2 of 2 — Confidential', { x: 250, y: 50, size: 8, font: helvetica, color: slateMuted });

      return await pdfDoc.save();
    },
  },
  {
    id: 'report',
    title: 'Q3 Enterprise Analytics & KPI Report',
    category: 'Business & Analytics',
    description: 'Executive quarterly report with regional metrics, revenue breakdown tables, and analysis.',
    fileName: 'Q3_Global_Performance_Report.pdf',
    generate: async () => {
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([612, 792]);
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const brandDark = rgb(0.08, 0.1, 0.15);
      const emerald = rgb(0.05, 0.55, 0.35);
      const slateMuted = rgb(0.4, 0.45, 0.52);

      page.drawText('GLOBAL PERFORMANCE GROUP', { x: 50, y: 720, size: 14, font: helveticaBold, color: emerald });
      page.drawText('Q3 Financial & Operational Review', { x: 50, y: 700, size: 20, font: helveticaBold, color: brandDark });
      page.drawText('Period Ended September 30, 2026 | Prepared for Executive Board', {
        x: 50,
        y: 684,
        size: 9,
        font: helvetica,
        color: slateMuted,
      });

      // Executive Summary
      page.drawText('1. Executive Overview', { x: 50, y: 645, size: 11, font: helveticaBold, color: brandDark });
      page.drawText('Total consolidated revenue for Q3 reached $48.6M, representing a 22.4% year-over-year increase.', {
        x: 50,
        y: 628,
        size: 9,
        font: helvetica,
        color: brandDark,
      });
      page.drawText('Gross margin expanded by 180 basis points to 68.2%, driven by enterprise cloud renewals and international growth.', {
        x: 50,
        y: 614,
        size: 9,
        font: helvetica,
        color: brandDark,
      });

      // Table 1: Regional Revenue Breakdown
      page.drawText('2. Regional Revenue Performance ($ Millions)', { x: 50, y: 575, size: 11, font: helveticaBold, color: brandDark });

      const tableTop = 550;
      page.drawRectangle({ x: 50, y: tableTop - 18, width: 512, height: 22, color: rgb(0.92, 0.95, 0.94) });
      page.drawText('Operating Region', { x: 60, y: tableTop - 12, size: 8.5, font: helveticaBold, color: brandDark });
      page.drawText('Q3 2025 ($M)', { x: 220, y: tableTop - 12, size: 8.5, font: helveticaBold, color: brandDark });
      page.drawText('Q3 2026 ($M)', { x: 330, y: tableTop - 12, size: 8.5, font: helveticaBold, color: brandDark });
      page.drawText('YoY Growth (%)', { x: 450, y: tableTop - 12, size: 8.5, font: helveticaBold, color: brandDark });

      const regionalData = [
        { region: 'North America Enterprise', prev: '21.4', curr: '26.8', growth: '+25.2%' },
        { region: 'EMEA Commercial', prev: '11.2', curr: '13.5', growth: '+20.5%' },
        { region: 'Asia Pacific & Japan', prev: '5.8', curr: '7.1', growth: '+22.4%' },
        { region: 'Latin America Emerging', prev: '1.3', curr: '1.2', growth: '-7.6%' },
      ];

      let rowY = tableTop - 38;
      regionalData.forEach((row) => {
        page.drawText(row.region, { x: 60, y: rowY, size: 8.5, font: helvetica, color: brandDark });
        page.drawText(row.prev, { x: 235, y: rowY, size: 8.5, font: helvetica, color: brandDark });
        page.drawText(row.curr, { x: 345, y: rowY, size: 8.5, font: helveticaBold, color: brandDark });
        page.drawText(row.growth, { x: 465, y: rowY, size: 8.5, font: helveticaBold, color: row.growth.startsWith('+') ? emerald : rgb(0.8, 0.2, 0.2) });
        rowY -= 22;
      });

      // Key Metrics Strip
      const kpiY = rowY - 30;
      page.drawRectangle({ x: 50, y: kpiY - 45, width: 512, height: 50, color: rgb(0.97, 0.98, 0.99) });
      page.drawText('ANNUAL RUN RATE', { x: 70, y: kpiY - 14, size: 7.5, font: helveticaBold, color: slateMuted });
      page.drawText('$194.4M', { x: 70, y: kpiY - 34, size: 14, font: helveticaBold, color: brandDark });

      page.drawText('NET RETENTION RATE', { x: 230, y: kpiY - 14, size: 7.5, font: helveticaBold, color: slateMuted });
      page.drawText('119.4%', { x: 230, y: kpiY - 34, size: 14, font: helveticaBold, color: emerald });

      page.drawText('FREE CASH FLOW', { x: 390, y: kpiY - 14, size: 7.5, font: helveticaBold, color: slateMuted });
      page.drawText('$12.8M', { x: 390, y: kpiY - 34, size: 14, font: helveticaBold, color: brandDark });

      // Strategic Notes
      page.drawText('3. Forward Outlook & Next Steps', { x: 50, y: kpiY - 75, size: 11, font: helveticaBold, color: brandDark });
      page.drawText('• Launch next-gen AI processing cluster in Frankfurt data center by Q4 2026.', { x: 60, y: kpiY - 95, size: 8.5, font: helvetica, color: brandDark });
      page.drawText('• Target 15% reduction in customer onboarding latency via automated PDF document workflows.', { x: 60, y: kpiY - 110, size: 8.5, font: helvetica, color: brandDark });
      page.drawText('• Expand strategic system integration partnerships across EMEA and APAC channels.', { x: 60, y: kpiY - 125, size: 8.5, font: helvetica, color: brandDark });

      return await pdfDoc.save();
    },
  },
  {
    id: 'scanned-memo',
    title: 'Scanned Facility Audit (OCR)',
    category: 'Scanned PDF · OCR',
    description: 'Image-only scanned inspection memo with zero embedded text layer — ideal for testing OCR, Search & Read Aloud.',
    fileName: 'Scanned_Facility_Safety_Audit_2026.pdf',
    generate: async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1224;
      canvas.height = 1584;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#fcfbf7';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Subtle scan border frame
        ctx.strokeStyle = '#d4d0c5';
        ctx.lineWidth = 3;
        ctx.strokeRect(64, 64, canvas.width - 128, canvas.height - 128);

        ctx.fillStyle = '#123b70';
        ctx.font = 'bold 42px Georgia, serif';
        ctx.fillText('MERIDIAN LOGISTICS — FACILITY SAFETY AUDIT', 110, 160);

        ctx.fillStyle = '#475569';
        ctx.font = '24px monospace';
        ctx.fillText('DOC REF: SCANNED-2026-0419   |   STATUS: FIELD COPY', 110, 212);

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(110, 240);
        ctx.lineTo(1114, 240);
        ctx.stroke();

        const lines = [
          'INSPECTION DATE: November 12, 2026',
          'SITE LOCATION: Building 4 Cold Storage & West Loading Dock',
          'INSPECTOR: Elena Vance, Senior Compliance Engineer',
          '',
          '1. SUMMARY OF FINDINGS',
          'All emergency exit corridors in Sector B were clear and properly',
          'illuminated during the unannounced walkthrough. Backup generator',
          'transfer switch tested under load for twenty minutes with zero faults.',
          '',
          '2. CORRECTIVE ACTIONS REQUIRED',
          '- Replace expired pressure gauge on Fire Riser Valve #3 by Friday.',
          '- Re-stripe pedestrian walkway adjacent to Forklift Lane 2.',
          '- Upload signed calibration certificates for sensors 104 and 109.',
          '',
          '3. CERTIFICATION',
          'This scanned field report contains rasterized page imagery only.',
          'Use PDF Lover OCR to extract searchable text and Read Aloud audio.',
        ];

        let y = 320;
        for (const line of lines) {
          if (line.startsWith('1.') || line.startsWith('2.') || line.startsWith('3.')) {
            ctx.fillStyle = '#123b70';
            ctx.font = 'bold 28px Arial, sans-serif';
          } else {
            ctx.fillStyle = '#1e293b';
            ctx.font = '26px Arial, sans-serif';
          }
          if (line) {
            ctx.fillText(line, 110, y);
          }
          y += line ? 46 : 26;
        }
      }

      const dataUrl = canvas.toDataURL('image/png');
      const base64 = dataUrl.split(',')[1] || '';
      const bin = atob(base64);
      const pngBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        pngBytes[i] = bin.charCodeAt(i);
      }

      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([612, 792]);
      const embeddedPng = await pdfDoc.embedPng(pngBytes);
      page.drawImage(embeddedPng, { x: 0, y: 0, width: 612, height: 792 });
      return await pdfDoc.save();
    },
  },
];
