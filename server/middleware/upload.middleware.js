import multer from 'multer';
import { MAX_IMAGE_BYTES } from '../models/Photograph.js';
import { ApiError } from '../utils/ApiError.js';

const memoryStorage = multer.memoryStorage();

/**
 * Multer middleware for photograph uploads (max 2 images, 10 MB each).
 * Real format/dimension validation is performed downstream by Sharp.
 */
export function uploadPhotosMiddleware(maxFiles = 2, fieldName = 'photos') {
  const uploader = multer({
    storage: memoryStorage,
    limits: {
      fileSize: MAX_IMAGE_BYTES,
      files: maxFiles,
    },
  }).array(fieldName, maxFiles);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new ApiError(400, 'Image file size must be between 1 MB and 10 MB.'));
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(
            new ApiError(
              400,
              `Maximum ${maxFiles} ${maxFiles === 1 ? 'photograph is' : 'photographs are'} permitted per upload.`,
            ),
          );
        }
        return next(new ApiError(400, err.message));
      }

      return next(err);
    });
  };
}

/**
 * Multer middleware for single-file document/spreadsheet uploads (.docx, .xlsx, .xls).
 */
export function uploadDocumentMiddleware(maxBytes = 15 * 1024 * 1024, fieldName = 'file') {
  const uploader = multer({
    storage: memoryStorage,
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
  }).single(fieldName);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = Math.round(maxBytes / (1024 * 1024));
          return next(new ApiError(400, `Uploaded file cannot exceed ${maxMb} MB.`));
        }
        return next(new ApiError(400, err.message));
      }

      return next(err);
    });
  };
}
