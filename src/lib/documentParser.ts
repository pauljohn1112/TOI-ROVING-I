import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import readXlsxFile from 'read-excel-file/browser';
import { LensId } from '../types/investigation';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export const SUPPORTED_DOCUMENT_ACCEPT =
  '.pdf,.docx,.xlsx,.csv,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain,text/markdown';

const MAX_LOCAL_FILE_BYTES = 30 * 1024 * 1024; // 30 MB local parse ceiling
const MAX_STORED_TEXT_CHARS = 120_000;
const MAX_PDF_PAGES = 250;
const MAX_SPREADSHEET_ROWS_PER_SHEET = 600;

export interface ParsedUploadedDocument {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText: string;
  pdfBase64?: string;
  formatLabel: 'PDF' | 'Word (.docx)' | 'Excel (.xlsx)' | 'CSV' | 'Text';
  pageOrSheetCount?: number;
  isScannedPdf?: boolean;
  truncated?: boolean;
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function clampExtractedText(raw: string): { text: string; truncated: boolean } {
  const cleaned = normalizeWhitespace(raw);
  if (cleaned.length <= MAX_STORED_TEXT_CHARS) {
    return { text: cleaned, truncated: false };
  }
  return {
    text: cleaned.slice(0, MAX_STORED_TEXT_CHARS),
    truncated: true,
  };
}

function formatCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
  }
  return String(cell).replace(/\s+/g, ' ').trim();
}

function parseCsvText(rawCsv: string): string {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i++) {
    const ch = rawCsv[i];
    const next = rawCsv[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
      if (rows.length >= MAX_SPREADSHEET_ROWS_PER_SHEET) break;
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows.map((r) => r.join(' | ')).join('\n');
}

async function extractTextFromPdfBytes(bytes: Uint8Array): Promise<{
  text: string;
  pageCount: number;
  isScannedPdf: boolean;
  truncated: boolean;
}> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const pagesToRead = Math.min(totalPages, MAX_PDF_PAGES);
  const parts: string[] = [];
  let totalLen = 0;
  let truncated = totalPages > MAX_PDF_PAGES;

  for (let p = 1; p <= pagesToRead; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = (content.items as Array<{ str?: string }>)
      .map((item) => item.str || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      const block = `[Page ${p}] ${pageText}`;
      parts.push(block);
      totalLen += block.length;
      if (totalLen >= MAX_STORED_TEXT_CHARS) {
        truncated = true;
        break;
      }
    }
  }

  const clamped = clampExtractedText(parts.join('\n\n'));
  return {
    text: clamped.text,
    pageCount: totalPages,
    isScannedPdf: clamped.text.length < 40,
    truncated: truncated || clamped.truncated,
  };
}

export async function extractTextFromPdfBase64(base64: string): Promise<{
  text: string;
  pageCount: number;
  isScannedPdf: boolean;
  truncated: boolean;
}> {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return extractTextFromPdfBytes(bytes);
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.split(',')[1] || '');
    };
    reader.onerror = () => reject(new Error('Could not read file contents.'));
    reader.readAsDataURL(file);
  });
}

export async function parseUploadedDocument(file: File): Promise<ParsedUploadedDocument> {
  if (file.size > MAX_LOCAL_FILE_BYTES) {
    throw new Error(
      `File "${file.name}" exceeds the 30 MB local indexing limit. Please split or compress the file first.`
    );
  }

  const lower = file.name.toLowerCase();

  if (lower.endsWith('.doc') && !lower.endsWith('.docx')) {
    throw new Error(
      'Legacy Word 97–2003 (.doc) files cannot be parsed directly in the browser. Save the file as .docx or .pdf and upload again.'
    );
  }

  if (lower.endsWith('.xls') && !lower.endsWith('.xlsx')) {
    throw new Error(
      'Legacy Excel 97–2003 (.xls) files cannot be parsed directly in the browser. Save the spreadsheet as .xlsx or .csv and upload again.'
    );
  }

  // 1. PDF (.pdf) — extract searchable text locally so we never have to re-upload multi-MB PDFs
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let extracted = { text: '', pageCount: 0, isScannedPdf: true, truncated: false };
    try {
      extracted = await extractTextFromPdfBytes(bytes);
    } catch {
      extracted = { text: '', pageCount: 0, isScannedPdf: true, truncated: false };
    }
    // Only keep raw pdfBase64 if it is a scanned PDF without an extractable text layer (and <= 10 MB)
    let pdfBase64: string | undefined;
    if (extracted.isScannedPdf && file.size <= 10 * 1024 * 1024) {
      pdfBase64 = await fileToBase64(file);
    }
    return {
      fileName: file.name,
      mimeType: 'application/pdf',
      fileSizeBytes: file.size,
      extractedText: extracted.text,
      pdfBase64,
      formatLabel: 'PDF',
      pageOrSheetCount: extracted.pageCount || undefined,
      isScannedPdf: extracted.isScannedPdf,
      truncated: extracted.truncated,
    };
  }

  // 2. Word (.docx)
  if (
    lower.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const clamped = clampExtractedText(result.value || '');
    if (!clamped.text) {
      throw new Error(`No readable text was found inside Word document "${file.name}".`);
    }
    return {
      fileName: file.name,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      fileSizeBytes: file.size,
      extractedText: clamped.text,
      formatLabel: 'Word (.docx)',
      truncated: clamped.truncated,
    };
  }

  // 3. Excel (.xlsx)
  if (
    lower.endsWith('.xlsx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    const sheets = await readXlsxFile(file);
    const sheetBlocks: string[] = [];
    let truncated = false;

    for (const s of sheets.slice(0, 20)) {
      const rows = (s.data || []).slice(0, MAX_SPREADSHEET_ROWS_PER_SHEET);
      if ((s.data || []).length > MAX_SPREADSHEET_ROWS_PER_SHEET) truncated = true;
      const lines = rows
        .map((row) => row.map(formatCellValue).join(' | ').trim())
        .filter((line) => line.replace(/\|/g, '').trim().length > 0);
      if (lines.length > 0) {
        sheetBlocks.push(`=== Sheet: ${s.sheet} ===\n${lines.join('\n')}`);
      }
    }

    const clamped = clampExtractedText(sheetBlocks.join('\n\n'));
    if (!clamped.text) {
      throw new Error(`Spreadsheet "${file.name}" contained no readable cell data.`);
    }
    return {
      fileName: file.name,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileSizeBytes: file.size,
      extractedText: clamped.text,
      formatLabel: 'Excel (.xlsx)',
      pageOrSheetCount: sheets.length,
      truncated: truncated || clamped.truncated,
    };
  }

  // 4. CSV (.csv)
  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const raw = await file.text();
    const formatted = parseCsvText(raw);
    const clamped = clampExtractedText(formatted);
    if (!clamped.text) {
      throw new Error(`CSV file "${file.name}" is empty.`);
    }
    return {
      fileName: file.name,
      mimeType: 'text/csv',
      fileSizeBytes: file.size,
      extractedText: clamped.text,
      formatLabel: 'CSV',
      truncated: clamped.truncated,
    };
  }

  // 5. Plain Text / Markdown (.txt, .md)
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    file.type === 'text/plain' ||
    file.type === 'text/markdown'
  ) {
    const raw = await file.text();
    const clamped = clampExtractedText(raw);
    if (!clamped.text) {
      throw new Error(`Text file "${file.name}" is empty.`);
    }
    return {
      fileName: file.name,
      mimeType: lower.endsWith('.md') ? 'text/markdown' : 'text/plain',
      fileSizeBytes: file.size,
      extractedText: clamped.text,
      formatLabel: 'Text',
      truncated: clamped.truncated,
    };
  }

  throw new Error(
    `Unsupported file format for "${file.name}". Supported formats: PDF, Word (.docx), Excel (.xlsx), CSV (.csv), Text (.txt), and Markdown (.md).`
  );
}

/**
 * Smartly suggests investigative lenses based on document filename/title keywords
 * so uploaded Acts do not accidentally pile onto Lens 01 (Tender Auditor).
 */
export function suggestLensesForDocument(title: string, textSample = ''): LensId[] {
  const hay = `${title} ${textSample.slice(0, 1200)}`.toLowerCase();
  const matched = new Set<LensId>();

  if (/\b(bns|bharatiya nyaya sanhita|ipc|public nuisance|mischief|270|285|290)\b/.test(hay)) {
    matched.add('bns-violations');
  }
  if (/\b(school bus|ais-?063|cbse|ncpcr|m\.?c\.?\s*mehta|student safety|school safety)\b/.test(hay)) {
    matched.add('school-safety');
  }
  if (/\b(motor vehicles|mv act|driving regulations|helmet|triple riding|zebra|traffic|compounding)\b/.test(hay)) {
    matched.add('traffic-violations');
  }
  if (/\b(cmvr|rule 93|overload|protruding|commercial vehicle|goods carrier|hsrp|ais-?053|ais-?090|permit)\b/.test(hay)) {
    matched.add('road-transport');
  }
  if (/\b(cpcb|c&d|construction and demolition|bocw|dust|grap|caqm|air act|pollution|scaffolding)\b/.test(hay)) {
    matched.add('env-safety');
  }
  if (/\b(eci|model code|mcc|127a|representation of the people|defacement|hoarding|outdoor advertising)\b/.test(hay)) {
    matched.add('election-mcc');
  }
  if (/\b(nfsa|pds|fair price|ration|pm poshan|mid-?day meal|iphs|bio-?medical|phc|clinic)\b/.test(hay)) {
    matched.add('public-services');
  }
  if (/\b(tender|morth|irc:|cpwd|cpheeo|road|bitumen|resurfacing|drain|water supply|pipeline|community hall|boq|gcc|sbd)\b/.test(hay)) {
    matched.add('tender-audit');
    matched.add('before-after');
  }
  if (/\b(fire|extinguisher|nbc|national building code|is\s*2190|is-?2190|is\s*15683|sprinkler|hydrant|fire exit|fire noc|fire services|building bylaw|life safety)\b/.test(hay)) {
    matched.add('fire-safety');
  }

  return Array.from(matched);
}
