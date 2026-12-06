import sharp from 'sharp';
import {
  MAX_IMAGE_BYTES,
  MIN_IMAGE_BYTES,
  isValidPrintResolution,
} from '../models/Photograph.js';

const FORMAT_TO_MIME = {
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const SCREENSHOT_NAME_REGEX = /(screenshot|screen[\s_-]?shot|snip|capture|whatsapp)/i;

/**
 * Computes a simple Laplacian edge standard deviation heuristic on a resized grayscale copy.
 * Lower values suggest softer edges or potential motion blur / upscaling.
 */
async function estimateSharpnessScore(buffer) {
  const { channels } = await sharp(buffer)
    .rotate()
    .resize({ width: 512, withoutEnlargement: true })
    .grayscale()
    .convolve({
      width: 3,
      height: 3,
      kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0],
    })
    .stats();

  return Number((channels?.[0]?.stdev ?? 0).toFixed(2));
}

/**
 * Inspects an uploaded image buffer with Sharp for format, dimensions, corruption,
 * file size, DPI metadata, compression ratio, and sharpness/blur indicators.
 */
export async function inspectImageQuality(buffer, originalFilename = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      status: 'FAILED',
      valid: false,
      errors: ['Uploaded file is empty or invalid.'],
      warnings: [],
      checks: [{ code: 'EMPTY_FILE', level: 'FAILED', message: 'Uploaded file is empty or invalid.' }],
      metadata: null,
    };
  }

  const errors = [];
  const warnings = [];
  const checks = [];

  if (buffer.length < MIN_IMAGE_BYTES || buffer.length > MAX_IMAGE_BYTES) {
    const msg = 'Image file size must be between 1 MB and 10 MB.';
    errors.push(msg);
    checks.push({ code: 'FILE_SIZE', level: 'FAILED', message: msg });
  } else {
    checks.push({
      code: 'FILE_SIZE',
      level: 'PASS',
      message: `File size ${(buffer.length / (1024 * 1024)).toFixed(2)} MB is within 1–10 MB.`,
    });
  }

  let metadata;
  let sharpnessScore = null;

  try {
    const instance = sharp(buffer, { failOn: 'error' });
    metadata = await instance.metadata();
    // Force pixel decode to detect truncated/corrupted image streams
    await sharp(buffer, { failOn: 'error' }).stats();
  } catch {
    const msg = 'Corrupted or unreadable image file. Please upload an intact JPG, JPEG, or PNG.';
    errors.push(msg);
    checks.push({ code: 'CORRUPTED_IMAGE', level: 'FAILED', message: msg });
    return {
      status: 'FAILED',
      valid: false,
      errors,
      warnings,
      checks,
      metadata: null,
    };
  }

  const mimeType = FORMAT_TO_MIME[metadata.format];
  if (!mimeType) {
    const msg = `Unsupported image format (${metadata.format || 'unknown'}). Only JPG, JPEG, and PNG are accepted.`;
    errors.push(msg);
    checks.push({ code: 'FORMAT', level: 'FAILED', message: msg });
  } else {
    checks.push({
      code: 'FORMAT',
      level: 'PASS',
      message: `Verified image format: ${metadata.format.toUpperCase()}.`,
    });
  }

  // Respect EXIF orientation if swapped (orientations 5-8 swap width & height)
  const isRotated90 = metadata.orientation >= 5 && metadata.orientation <= 8;
  const width = isRotated90 ? metadata.height : metadata.width;
  const height = isRotated90 ? metadata.width : metadata.height;

  if (!width || !height || !isValidPrintResolution(width, height)) {
    const msg = 'Image resolution is below the required 2000 × 1500 pixels.';
    errors.push(msg);
    checks.push({ code: 'RESOLUTION', level: 'FAILED', message: msg });
  } else {
    checks.push({
      code: 'RESOLUTION',
      level: 'PASS',
      message: 'Image meets the minimum resolution requirement.',
    });
  }

  // DPI metadata inspection & approximate printable dimensions at 300 DPI
  const density = typeof metadata.density === 'number' && metadata.density > 0 ? metadata.density : null;
  const printWidthInches = width ? Number((width / 300).toFixed(2)) : null;
  const printHeightInches = height ? Number((height / 300).toFixed(2)) : null;
  const meets300DpiEstimate = density !== null ? density >= 300 : null;

  if (density === null) {
    const msg =
      "DPI metadata is missing. Please verify the original photograph's print quality.";
    warnings.push(msg);
    checks.push({ code: 'DPI_METADATA', level: 'WARNING', message: msg });
  } else if (density < 300) {
    const msg = `Image DPI metadata (${density} DPI) is below 300 DPI. At 300 DPI, pixel dimensions print up to ${printWidthInches}" × ${printHeightInches}". Administrator review recommended.`;
    warnings.push(msg);
    checks.push({ code: 'DPI_METADATA', level: 'WARNING', message: msg });
  } else {
    checks.push({
      code: 'DPI_METADATA',
      level: 'PASS',
      message: `DPI metadata reports ${density} DPI (~${printWidthInches}" × ${printHeightInches}" at 300 DPI). Note: DPI metadata alone cannot guarantee physical print quality.`,
    });
  }

  // Compression ratio indicator
  const pixelCount = width && height ? width * height : 0;
  const bytesPerPixel = pixelCount > 0 ? Number((buffer.length / pixelCount).toFixed(3)) : null;
  if (metadata.format === 'jpeg' && bytesPerPixel !== null && bytesPerPixel < 0.12) {
    const msg = `High compression detected (${bytesPerPixel} bytes/pixel). Ensure this is an original camera photograph and not a messaging-app forward.`;
    warnings.push(msg);
    checks.push({ code: 'COMPRESSION', level: 'WARNING', message: msg });
  }

  // Sharpness / blur heuristic (only when format is supported and dimensions exist)
  if (mimeType && width && height) {
    try {
      sharpnessScore = await estimateSharpnessScore(buffer);
      if (sharpnessScore < 3.5) {
        const msg = `Sharpness heuristic is low (${sharpnessScore}). Photograph may be blurred or softly upscaled; flagged for administrator review.`;
        warnings.push(msg);
        checks.push({ code: 'SHARPNESS', level: 'WARNING', message: msg });
      } else {
        checks.push({
          code: 'SHARPNESS',
          level: 'PASS',
          message: `Sharpness heuristic passed (${sharpnessScore}).`,
        });
      }
    } catch {
      // Non-fatal heuristic failure
    }
  }

  // Screenshot / non-original heuristic cue (flagged for review, never claimed with certainty)
  let isScreenshotWarning = false;
  if (SCREENSHOT_NAME_REGEX.test(originalFilename) || (metadata.format === 'png' && !metadata.exif)) {
    isScreenshotWarning = true;
    const msg =
      'File cues (filename or PNG without camera EXIF) suggest a possible screenshot or exported image. Automated checks cannot be certain; flagged for administrator review.';
    warnings.push(msg);
    checks.push({ code: 'SCREENSHOT_CUE', level: 'WARNING', message: msg });
  }

  const valid = errors.length === 0;
  const status = !valid ? 'FAILED' : warnings.length > 0 ? 'WARNING' : 'PASS';

  return {
    status,
    valid,
    errors,
    warnings,
    checks,
    requiresAdminReview: warnings.length > 0,
    isScreenshotWarning,
    metadata: {
      fileSize: buffer.length,
      mimeType: mimeType || null,
      format: metadata.format || null,
      width,
      height,
      sharpnessScore,
      bytesPerPixel,
      dpiMetadata: {
        xDpi: density,
        yDpi: density,
        printWidthInches,
        printHeightInches,
        meets300DpiEstimate,
        advisoryNote:
          'DPI metadata alone cannot guarantee physical print quality; pixel resolution determines actual print detail.',
      },
    },
  };
}
