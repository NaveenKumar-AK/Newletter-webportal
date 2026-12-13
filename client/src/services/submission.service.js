import { api } from './api.js';

export async function fetchMySubmissionStats() {
  const response = await api.get('/submissions/stats');
  return response.data;
}

export async function fetchMySubmissions({ page = 1, limit = 5, status = '' } = {}) {
  const params = { page, limit };
  if (status) params.status = status;
  const response = await api.get('/submissions', { params });
  return response.data;
}

export async function fetchSubmissionById(id) {
  const response = await api.get(`/submissions/${id}`);
  return response.data;
}

export async function createSubmissionDraft(payload) {
  const response = await api.post('/submissions', payload);
  return response.data;
}

export async function updateSubmissionDraft(id, payload) {
  const response = await api.patch(`/submissions/${id}`, payload);
  return response.data;
}

export async function addEvent(submissionId, payload) {
  const response = await api.post(`/events/${submissionId}`, payload);
  return response.data;
}

export async function updateEvent(submissionId, itemId, payload) {
  const response = await api.patch(`/events/${submissionId}/${itemId}`, payload);
  return response.data;
}

export async function removeEvent(submissionId, itemId) {
  const response = await api.delete(`/events/${submissionId}/${itemId}`);
  return response.data;
}

export async function addAchievement(submissionId, payload) {
  const response = await api.post(`/achievements/${submissionId}`, payload);
  return response.data;
}

export async function updateAchievement(submissionId, itemId, payload) {
  const response = await api.patch(`/achievements/${submissionId}/${itemId}`, payload);
  return response.data;
}

export async function removeAchievement(submissionId, itemId) {
  const response = await api.delete(`/achievements/${submissionId}/${itemId}`);
  return response.data;
}

const MULTIPART_UPLOAD_OPTIONS = {
  headers: { 'Content-Type': 'multipart/form-data' },
  timeout: 60000,
};

export async function inspectPhotographFile(file) {
  const formData = new FormData();
  formData.append('photo', file);
  const response = await api.post('/photographs/inspect', formData, MULTIPART_UPLOAD_OPTIONS);
  return response.data;
}

// Nested Event & Achievement attachment helpers
export async function uploadNestedPhotograph(
  collection,
  submissionId,
  itemId,
  formData,
  onUploadProgress,
) {
  const response = await api.post(
    `/${collection}/${submissionId}/${itemId}/photographs/upload`,
    formData,
    { ...MULTIPART_UPLOAD_OPTIONS, onUploadProgress },
  );
  return response.data;
}

export async function updateNestedPhotograph(
  collection,
  submissionId,
  itemId,
  photoId,
  formData,
  onUploadProgress,
) {
  const response = await api.patch(
    `/${collection}/${submissionId}/${itemId}/photographs/${photoId}/upload`,
    formData,
    { ...MULTIPART_UPLOAD_OPTIONS, onUploadProgress },
  );
  return response.data;
}

export async function removeNestedPhotograph(collection, submissionId, itemId, photoId) {
  const response = await api.delete(
    `/${collection}/${submissionId}/${itemId}/photographs/${photoId}`,
  );
  return response.data;
}

export async function uploadNestedDocument(
  collection,
  submissionId,
  itemId,
  file,
  title = '',
  onUploadProgress,
) {
  const formData = new FormData();
  formData.append('file', file);
  if (title) formData.append('title', title);
  const response = await api.post(
    `/${collection}/${submissionId}/${itemId}/documents`,
    formData,
    { ...MULTIPART_UPLOAD_OPTIONS, onUploadProgress },
  );
  return response.data;
}

export async function removeNestedDocument(collection, submissionId, itemId, docId) {
  const response = await api.delete(
    `/${collection}/${submissionId}/${itemId}/documents/${docId}`,
  );
  return response.data;
}

export async function addNestedChart(
  collection,
  submissionId,
  itemId,
  formData,
  onUploadProgress,
) {
  const response = await api.post(
    `/${collection}/${submissionId}/${itemId}/charts`,
    formData,
    { ...MULTIPART_UPLOAD_OPTIONS, onUploadProgress },
  );
  return response.data;
}

export async function removeNestedChart(collection, submissionId, itemId, chartId) {
  const response = await api.delete(
    `/${collection}/${submissionId}/${itemId}/charts/${chartId}`,
  );
  return response.data;
}

// Legacy global photo/document exports retained for compatibility with older modules/tests
export async function uploadPhotographEntry(submissionId, formData, onUploadProgress) {
  const response = await api.post(`/photographs/${submissionId}/upload`, formData, {
    ...MULTIPART_UPLOAD_OPTIONS,
    onUploadProgress,
  });
  return response.data;
}

export async function updatePhotographEntry(submissionId, itemId, formData, onUploadProgress) {
  const response = await api.patch(`/photographs/${submissionId}/${itemId}/upload`, formData, {
    ...MULTIPART_UPLOAD_OPTIONS,
    onUploadProgress,
  });
  return response.data;
}

export async function removePhotographEntry(submissionId, itemId) {
  const response = await api.delete(`/photographs/${submissionId}/${itemId}`);
  return response.data;
}

export async function uploadWordDocument(submissionId, file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post(`/documents/${submissionId}/word`, formData, {
    ...MULTIPART_UPLOAD_OPTIONS,
    onUploadProgress,
  });
  return response.data;
}

export async function removeWordDocument(submissionId) {
  const response = await api.delete(`/documents/${submissionId}/word`);
  return response.data;
}

export async function updateSupportingDataOption(submissionId, supportingDataOption) {
  const response = await api.put(`/documents/${submissionId}/supporting-option`, {
    supportingDataOption,
  });
  return response.data;
}

export async function addStatisticalRow(submissionId, payload) {
  const response = await api.post(`/documents/${submissionId}/statistical-rows`, payload);
  return response.data;
}

export async function removeStatisticalRow(submissionId, rowId) {
  const response = await api.delete(`/documents/${submissionId}/statistical-rows/${rowId}`);
  return response.data;
}

export async function uploadStatisticalFile(submissionId, file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post(`/documents/${submissionId}/statistical-file`, formData, {
    ...MULTIPART_UPLOAD_OPTIONS,
    onUploadProgress,
  });
  return response.data;
}

export async function removeStatisticalFile(submissionId) {
  const response = await api.delete(`/documents/${submissionId}/statistical-file`);
  return response.data;
}

export async function addChartEntry(submissionId, formData, onUploadProgress) {
  const response = await api.post(`/documents/${submissionId}/charts`, formData, {
    ...MULTIPART_UPLOAD_OPTIONS,
    onUploadProgress,
  });
  return response.data;
}

export async function removeChartEntry(submissionId, chartId) {
  const response = await api.delete(`/documents/${submissionId}/charts/${chartId}`);
  return response.data;
}

export async function fetchDocumentDownloadInfo(
  submissionId,
  assetType,
  itemId,
  { parentType, parentId, slot } = {},
) {
  const params = {};
  if (itemId) params.itemId = itemId;
  if (parentType) params.parentType = parentType;
  if (parentId) params.parentId = parentId;
  if (slot !== undefined) params.slot = slot;
  const response = await api.get(`/documents/${submissionId}/download/${assetType}`, {
    params: Object.keys(params).length > 0 ? params : undefined,
  });
  return response.data;
}

export async function submitFinalSubmission(submissionId, payload = {}) {
  const { verificationConfirmed = false, idempotencyKey } = payload;
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
  const response = await api.post(
    `/submissions/${submissionId}/submit`,
    { verificationConfirmed, ...(idempotencyKey ? { idempotencyKey } : {}) },
    headers ? { headers } : undefined,
  );
  return response.data;
}

export async function fetchSubmissionLogs(submissionId) {
  const response = await api.get(`/submissions/${submissionId}/logs`);
  return response.data;
}
