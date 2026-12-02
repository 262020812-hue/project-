export const CLIENT_MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export const ALLOWED_TENDER_EXTENSIONS = new Set([
  'pdf',
  'docx',
  'xlsx',
  'xls',
  'csv',
  'txt',
]);

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface ClientFileValidationResult {
  valid: boolean;
  extension: string;
  error?: string;
}

export function validateClientTenderFile(file: {
  name: string;
  size: number;
}): ClientFileValidationResult {
  const filename = (file.name || '').trim();
  if (!filename) {
    return { valid: false, extension: '', error: 'Selected file has no filename.' };
  }

  const ext = filename.includes('.') ? (filename.split('.').pop()?.toLowerCase().trim() ?? '') : '';
  if (!ext || !ALLOWED_TENDER_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      extension: ext,
      error: `Unsupported file type "${ext ? `.${ext}` : 'unknown'}". Allowed formats: PDF, DOCX, XLSX, XLS, CSV, TXT.`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      extension: ext,
      error: `File "${filename}" is empty (0 bytes). Please upload a valid tender document.`,
    };
  }

  if (file.size > CLIENT_MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      extension: ext,
      error: `File "${filename}" (${formatFileSize(file.size)}) exceeds the 15 MB maximum file size limit.`,
    };
  }

  return { valid: true, extension: ext };
}
