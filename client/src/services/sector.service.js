import { api } from './api.js';

export async function fetchSectorStats() {
  const response = await api.get('/sector/stats');
  return response.data;
}

export async function fetchSectorSubmissions(params = {}) {
  const response = await api.get('/sector/submissions', { params });
  return response.data;
}

export async function fetchSectorSubmission(id) {
  const response = await api.get(`/sector/submissions/${id}`);
  return response.data;
}

export async function fetchSectorSubmissionVersions(id) {
  const response = await api.get(`/sector/submissions/${id}/versions`);
  return response.data;
}

export async function updateSectorSubmission(id, payload) {
  const response = await api.patch(`/sector/submissions/${id}`, payload);
  return response.data;
}

export async function updateSectorSubItem(submissionId, collection, itemId, payload) {
  const response = await api.patch(`/${collection}/${submissionId}/${itemId}`, payload);
  return response.data;
}

export async function submitSectorReviewAction(id, action, remarks = '') {
  const response = await api.post(`/sector/submissions/${id}/review`, { action, remarks });
  return response.data;
}
