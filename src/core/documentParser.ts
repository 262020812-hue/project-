import crypto from 'node:crypto';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import type { ParsedDocumentPage } from '../types/domain';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS = new Set(['pdf', 'docx', 'xlsx', 'xls', 'csv', 'txt']);

const BLOCKED_EXTENSIONS = new Set([
  'exe',
  'dll',
  'bat',
  'cmd',
  'sh',
  'js',
  'mjs',
  'ts',
  'html',
  'htm',
  'svg',
  'php',
  'py',
]);

export interface FileValidationResult {
  valid: boolean;
  extension: string;
  error?: string;
}

export function validateUploadedFile(
  filename: string,
  mimeType: string,
  buffer: Buffer
): FileValidationResult {
  if (!filename || typeof filename !== 'string') {
    return { valid: false, extension: '', error: 'Missing filename' };
  }
  if (buffer.byteLength === 0) {
    return { valid: false, extension: '', error: 'Uploaded file is empty' };
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    return { valid: false, extension: '', error: 'File exceeds 15MB maximum limit' };
  }

  const ext = filename.split('.').pop()?.toLowerCase().trim() ?? '';
  if (BLOCKED_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      extension: ext,
      error: `Unsupported or blocked file type ".${ext}". Allowed: PDF, DOCX, XLSX, CSV, TXT.`,
    };
  }

  // Basic magic byte inspection for binary types
  if (ext === 'pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return { valid: false, extension: ext, error: 'Invalid PDF file signature' };
    }
  } else if (ext === 'docx' || ext === 'xlsx') {
    // ZIP header PK\x03\x04
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      return { valid: false, extension: ext, error: `Invalid ${ext.toUpperCase()} archive signature` };
    }
  }

  // Reject null bytes in text/csv files
  if ((ext === 'txt' || ext === 'csv') && buffer.includes(0x00)) {
    return { valid: false, extension: ext, error: 'Binary null bytes detected in text file' };
  }

  return { valid: true, extension: ext };
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|above|prior)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|above)\s+rules?/gi,
  /you\s+are\s+now\s+(a|an|in)\s+/gi,
  /<\|im_start\|>|<\|im_end\|>|<\|system\|>/gi,
  /^\s*(system|assistant|developer)\s*:/gim,
];

export function sanitizeUntrustedDocumentText(raw: string): {
  sanitized: string;
  injectionFlagsCount: number;
} {
  let injectionFlagsCount = 0;
  let cleaned = raw.replace(/\r\n/g, '\n');

  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, (match) => {
      injectionFlagsCount += 1;
      return `[REDACTED_UNTRUSTED_DIRECTIVE:${match.slice(0, 24)}]`;
    });
  }

  return { sanitized: cleaned.trim(), injectionFlagsCount };
}

export async function parseDocumentToPages(
  filename: string,
  buffer: Buffer
): Promise<{ pages: ParsedDocumentPage[]; needsOcrFallback: boolean; sha256: string }> {
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const ext = filename.split('.').pop()?.toLowerCase().trim() ?? '';

  if (ext === 'pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    const pdfDoc = await loadingTask.promise;
    const pages: ParsedDocumentPage[] = [];
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      totalChars += pageText.length;
      const { sanitized } = sanitizeUntrustedDocumentText(pageText);
      pages.push({ page: pageNum, text: sanitized });
    }

    const needsOcrFallback = pdfDoc.numPages > 0 && totalChars / pdfDoc.numPages < 40;
    return { pages, needsOcrFallback, sha256 };
  }

  if (ext === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    const { sanitized } = sanitizeUntrustedDocumentText(result.value || '');
    const pages = chunkTextIntoPages(sanitized, 2800);
    return { pages, needsOcrFallback: false, sha256 };
  }

  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const pages: ParsedDocumentPage[] = workbook.SheetNames.map((sheetName, idx) => {
      const sheet = workbook.Sheets[sheetName];
      const csvText = XLSX.utils.sheet_to_csv(sheet);
      const { sanitized } = sanitizeUntrustedDocumentText(csvText);
      return {
        page: idx + 1,
        text: `Sheet: ${sheetName}\n${sanitized}`,
      };
    });
    return { pages, needsOcrFallback: false, sha256 };
  }

  // Plain text
  const rawText = buffer.toString('utf8');
  const { sanitized } = sanitizeUntrustedDocumentText(rawText);
  return {
    pages: chunkTextIntoPages(sanitized, 2800),
    needsOcrFallback: false,
    sha256,
  };
}

function chunkTextIntoPages(text: string, charsPerPage: number): ParsedDocumentPage[] {
  if (!text) return [{ page: 1, text: '' }];
  const pages: ParsedDocumentPage[] = [];
  let cursor = 0;
  let pageNum = 1;
  while (cursor < text.length) {
    pages.push({
      page: pageNum,
      text: text.slice(cursor, cursor + charsPerPage),
    });
    cursor += charsPerPage;
    pageNum += 1;
  }
  return pages;
}
