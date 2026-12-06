import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

function getGridFsBucket(bucketName) {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new ApiError(500, 'MongoDB connection is not ready for file storage');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName,
  });
}

/**
 * Uploads a binary buffer into a MongoDB GridFS bucket and returns its URL and file ID.
 */
export async function uploadBufferToGridFs(
  bucketName,
  buffer,
  {
    urlPrefix,
    submissionId,
    subfolder = null,
    mimeType = 'application/octet-stream',
    originalFileName = 'file',
  } = {},
) {
  const bucket = getGridFsBucket(bucketName);
  const safeName = String(originalFileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(safeName, {
      contentType: mimeType,
      metadata: {
        submissionId: submissionId ? String(submissionId) : null,
        subfolder,
        mimeType,
        originalFileName: safeName,
      },
    });

    uploadStream.on('error', (error) => {
      reject(new ApiError(500, error?.message || 'Failed to store file in MongoDB'));
    });

    uploadStream.on('finish', () => {
      const fileId = String(uploadStream.id);
      resolve({
        fileUrl: `${urlPrefix}/${fileId}`,
        publicId: fileId,
      });
    });

    Readable.from(buffer).pipe(uploadStream);
  });
}

/**
 * Fetches GridFS file metadata and opens a download stream by file ID.
 */
export async function getFileFromGridFs(bucketName, fileId) {
  if (!fileId || !mongoose.isValidObjectId(fileId)) {
    throw new ApiError(404, 'Requested file not found');
  }

  const bucket = getGridFsBucket(bucketName);
  const objectId = new mongoose.Types.ObjectId(fileId);
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  const file = files[0];

  if (!file) {
    throw new ApiError(404, 'Requested file not found');
  }

  return {
    file,
    stream: bucket.openDownloadStream(objectId),
  };
}

/**
 * Deletes a stored file from MongoDB GridFS by file ID.
 */
export async function deleteFileFromGridFs(bucketName, fileId) {
  if (!fileId || !mongoose.isValidObjectId(fileId)) {
    return { deleted: false };
  }

  try {
    const bucket = getGridFsBucket(bucketName);
    await bucket.delete(new mongoose.Types.ObjectId(fileId));
    return { deleted: true };
  } catch (error) {
    console.warn(`MongoDB GridFS cleanup warning for ${bucketName}/${fileId}:`, error.message);
    return { deleted: false, error: error.message };
  }
}

/**
 * Best-effort cleanup helper for rolling back uploaded GridFS files when a DB write fails.
 */
export async function cleanupGridFsFiles(bucketName, fileIds = []) {
  const uniqueIds = [...new Set(fileIds.filter(Boolean).map(String))];
  await Promise.all(uniqueIds.map((id) => deleteFileFromGridFs(bucketName, id)));
}

/**
 * Streams a GridFS file to an Express HTTP response with proper headers and error handling.
 */
export function streamGridFsFileToResponse(
  req,
  res,
  next,
  { file, stream, defaultName = 'file', defaultDisposition = 'inline' },
) {
  const mimeType = file.metadata?.mimeType || file.contentType || 'application/octet-stream';
  const safeName = String(file.metadata?.originalFileName || file.filename || defaultName).replace(
    /["\r\n]/g,
    '_',
  );
  const wantAttachment = req.query.download === '1' || req.query.download === 'true';
  const disposition = wantAttachment ? 'attachment' : defaultDisposition;

  res.setHeader('Content-Type', mimeType);
  if (typeof file.length === 'number') {
    res.setHeader('Content-Length', String(file.length));
  }
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, max-age=3600');

  stream.on('error', (err) => {
    if (!res.headersSent) {
      next(err);
    } else {
      res.destroy(err);
    }
  });

  stream.pipe(res);
}
