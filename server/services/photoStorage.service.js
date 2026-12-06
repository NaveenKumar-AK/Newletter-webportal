import {
  cleanupGridFsFiles,
  deleteFileFromGridFs,
  getFileFromGridFs,
  uploadBufferToGridFs,
} from './gridfsStorage.service.js';

const PHOTO_BUCKET_NAME = 'photographs';

/**
 * Stores an original photograph buffer in MongoDB GridFS without altering quality.
 */
export async function uploadPhotoToMongo(
  buffer,
  { submissionId, mimeType = 'image/jpeg', originalFileName = 'photograph' } = {},
) {
  const { fileUrl, publicId } = await uploadBufferToGridFs(PHOTO_BUCKET_NAME, buffer, {
    urlPrefix: '/api/photographs/file',
    submissionId,
    mimeType,
    originalFileName,
  });

  return {
    originalFileUrl: fileUrl,
    publicId,
  };
}

export async function getPhotoFromMongo(fileId) {
  return getFileFromGridFs(PHOTO_BUCKET_NAME, fileId);
}

export async function deletePhotoFromMongo(fileId) {
  return deleteFileFromGridFs(PHOTO_BUCKET_NAME, fileId);
}

export async function cleanupMongoPhotos(fileIds = []) {
  return cleanupGridFsFiles(PHOTO_BUCKET_NAME, fileIds);
}
