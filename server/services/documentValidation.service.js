import JSZip from 'jszip';
import path from 'node:path';
import { DOCX_MIME, EXCEL_MIMES, PDF_MIME } from '../models/Submission.js';

export const MAX_DOCX_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_EXCEL_BYTES = 15 * 1024 * 1024;

// A4 in OOXML twips (210mm x 297mm ≈ 11906 x 16838 twips)
const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const A4_TOLERANCE_TWIPS = 400;

const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

function hasValidExtension(filename, allowedExtensions) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  return allowedExtensions.includes(ext);
}

/**
 * Validates and inspects a .docx Word document buffer using ZIP/OOXML structure checks.
 */
export async function inspectDocxDocument(buffer, originalFilename = '', mimeType = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, errors: ['Uploaded Word document is empty.'], warnings: [], metadata: null };
  }

  const errors = [];
  const warnings = [];

  if (!hasValidExtension(originalFilename, ['.docx'])) {
    errors.push('Invalid file extension. Only .docx Word documents are accepted.');
  }

  if (mimeType && mimeType !== DOCX_MIME) {
    errors.push('Invalid MIME type. Please upload a valid .docx Word document.');
  }

  if (buffer.length > MAX_DOCX_BYTES) {
    errors.push('Word document file size cannot exceed 10 MB.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, metadata: null };
  }

  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return {
      valid: false,
      errors: ['Corrupted or invalid .docx file. Unable to read Word document structure.'],
      warnings,
      metadata: null,
    };
  }

  const hasContentTypes = Boolean(zip.file('[Content_Types].xml'));
  const documentEntry = zip.file('word/document.xml');
  if (!hasContentTypes || !documentEntry) {
    return {
      valid: false,
      errors: ['File is not a valid Word (.docx) document archive.'],
      warnings,
      metadata: null,
    };
  }

  let pageCount = null;
  const appXmlEntry = zip.file('docProps/app.xml');
  if (appXmlEntry) {
    const appXml = await appXmlEntry.async('text');
    const pagesMatch = appXml.match(/<Pages>(\d+)<\/Pages>/i);
    if (pagesMatch) {
      pageCount = Number(pagesMatch[1]);
    }
  }

  if (pageCount === null) {
    warnings.push(
      'Page count metadata is unavailable; verify that the document fits on one A4 page.',
    );
  } else if (pageCount !== 1) {
    warnings.push(
      `Document metadata reports ${pageCount} pages. Guidelines require one A4-page Word document.`,
    );
  }

  const documentXml = await documentEntry.async('text');
  let isA4Size = null;
  const pgSzMatch = documentXml.match(/<w:pgSz[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/i);
  if (pgSzMatch) {
    const w = Number(pgSzMatch[1]);
    const h = Number(pgSzMatch[2]);
    const matchesPortrait =
      Math.abs(w - A4_WIDTH_TWIPS) <= A4_TOLERANCE_TWIPS &&
      Math.abs(h - A4_HEIGHT_TWIPS) <= A4_TOLERANCE_TWIPS;
    const matchesLandscape =
      Math.abs(w - A4_HEIGHT_TWIPS) <= A4_TOLERANCE_TWIPS &&
      Math.abs(h - A4_WIDTH_TWIPS) <= A4_TOLERANCE_TWIPS;
    isA4Size = matchesPortrait || matchesLandscape;
    if (!isA4Size) {
      warnings.push(
        'Document page dimensions do not match standard A4 size (210 × 297 mm). Please verify layout.',
      );
    }
  }

  return {
    valid: true,
    errors: [],
    warnings,
    metadata: {
      originalFileName: originalFilename,
      mimeType: DOCX_MIME,
      fileSize: buffer.length,
      pageCount,
      isA4Size,
    },
  };
}

/**
 * Validates an Excel workbook (.xlsx or .xls) using extension, MIME, size, and binary structure.
 */
export async function inspectExcelWorkbook(buffer, originalFilename = '', mimeType = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, errors: ['Uploaded Excel file is empty.'], warnings: [], metadata: null };
  }

  const ext = path.extname(String(originalFilename || '')).toLowerCase();
  const errors = [];

  if (!['.xlsx', '.xls'].includes(ext)) {
    errors.push('Invalid file extension. Only .xlsx or .xls Excel files are accepted.');
  }

  if (mimeType && !EXCEL_MIMES.includes(mimeType)) {
    errors.push('Invalid MIME type. Please upload a valid Excel (.xlsx or .xls) file.');
  }

  if (buffer.length > MAX_EXCEL_BYTES) {
    errors.push('Excel file size cannot exceed 15 MB.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings: [], metadata: null };
  }

  if (ext === '.xlsx') {
    try {
      const zip = await JSZip.loadAsync(buffer);
      if (!zip.file('[Content_Types].xml') || !zip.file('xl/workbook.xml')) {
        return {
          valid: false,
          errors: ['File is not a valid Excel (.xlsx) workbook archive.'],
          warnings: [],
          metadata: null,
        };
      }
    } catch {
      return {
        valid: false,
        errors: ['Corrupted or invalid .xlsx workbook file.'],
        warnings: [],
        metadata: null,
      };
    }
  } else if (buffer.length < 8 || !buffer.subarray(0, 8).equals(OLE2_MAGIC)) {
    return {
      valid: false,
      errors: ['Corrupted or invalid legacy .xls workbook file.'],
      warnings: [],
      metadata: null,
    };
  }

  return {
    valid: true,
    errors: [],
    warnings: [],
    metadata: {
      originalFileName: originalFilename,
      mimeType: ext === '.xlsx' ? EXCEL_MIMES[0] : EXCEL_MIMES[1],
      fileSize: buffer.length,
    },
  };
}

/**
 * Validates an editable Word (.docx) or Excel (.xlsx / .xls) statistical table file.
 */
export async function inspectStatisticalSourceFile(buffer, originalFilename = '', mimeType = '') {
  const ext = path.extname(String(originalFilename || '')).toLowerCase();
  if (ext === '.docx') {
    return inspectDocxDocument(buffer, originalFilename, mimeType);
  }
  if (ext === '.xlsx' || ext === '.xls') {
    return inspectExcelWorkbook(buffer, originalFilename, mimeType);
  }
  return {
    valid: false,
    errors: ['Unsupported statistical file format. Upload an editable .docx, .xlsx, or .xls file.'],
    warnings: [],
    metadata: null,
  };
}

/**
 * Validates a PDF (.pdf) buffer using extension, MIME, size, and %PDF- signature.
 */
export async function inspectPdfDocument(buffer, originalFilename = '', mimeType = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, errors: ['Uploaded PDF document is empty.'], warnings: [], metadata: null };
  }

  const errors = [];
  if (!hasValidExtension(originalFilename, ['.pdf'])) {
    errors.push('Invalid file extension. Only .pdf files are accepted for PDF uploads.');
  }
  if (mimeType && mimeType !== PDF_MIME) {
    errors.push('Invalid MIME type. Please upload a valid PDF document.');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    errors.push('PDF document file size cannot exceed 10 MB.');
  }
  if (errors.length === 0 && !buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    errors.push('Corrupted or invalid PDF file. Missing PDF header.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings: [], metadata: null };
  }

  return {
    valid: true,
    errors: [],
    warnings: [],
    metadata: {
      originalFileName: originalFilename,
      mimeType: PDF_MIME,
      fileSize: buffer.length,
      pageCount: null,
      isA4Size: null,
    },
  };
}

/**
 * Validates related documents attached to an Event or Achievement (.docx, .xlsx, .xls, .pdf).
 */
export async function inspectRelatedDocument(buffer, originalFilename = '', mimeType = '') {
  const ext = path.extname(String(originalFilename || '')).toLowerCase();
  if (ext === '.docx') {
    return inspectDocxDocument(buffer, originalFilename, mimeType);
  }
  if (ext === '.xlsx' || ext === '.xls') {
    return inspectExcelWorkbook(buffer, originalFilename, mimeType);
  }
  if (ext === '.pdf') {
    return inspectPdfDocument(buffer, originalFilename, mimeType);
  }
  return {
    valid: false,
    errors: ['Unsupported document format. Accepted formats: .docx, .xlsx, .xls, or .pdf.'],
    warnings: [],
    metadata: null,
  };
}
