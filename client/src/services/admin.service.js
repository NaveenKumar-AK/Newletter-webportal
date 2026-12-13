import { api } from './api.js';

export async function fetchAdminStats(params = {}) {
  const response = await api.get('/admin/stats', { params });
  return response.data;
}

export async function fetchAdminUsers(params = {}) {
  const response = await api.get('/admin/users', { params });
  return response.data;
}

export async function updateAdminUserStatus(userId, accountStatus) {
  const response = await api.patch(`/admin/users/${userId}/status`, { accountStatus });
  return response.data;
}

export async function fetchAdminSubmissions(params = {}) {
  const response = await api.get('/admin/submissions', { params });
  return response.data;
}

export async function fetchAdminSubmissionById(submissionId) {
  const response = await api.get(`/admin/submissions/${submissionId}`);
  return response.data;
}

export async function fetchAdminSubmissionLogs(submissionId) {
  const response = await api.get(`/admin/submissions/${submissionId}/logs`);
  return response.data;
}

export async function fetchAdminSubmissionVersions(submissionId) {
  const response = await api.get(`/admin/submissions/${submissionId}/versions`);
  return response.data;
}

export async function fetchAdminReportSummary(params = 2026) {
  const query = typeof params === 'object' ? params : { reportingYear: params };
  const response = await api.get('/reports/summary', { params: query });
  return response.data;
}

export async function fetchAdminCategoryReport(params = 2026) {
  const query = typeof params === 'object' ? params : { reportingYear: params };
  const response = await api.get('/reports/by-category', { params: query });
  return response.data;
}

export async function fetchAdminAnalytics(params = {}) {
  const response = await api.get('/reports/analytics', { params });
  return response.data;
}

export async function fetchAdminNewsletterSummary(params = {}) {
  const response = await api.get('/reports/newsletter-summary', { params });
  return response.data;
}

export async function downloadAdminReportExport(format, params = {}) {
  const response = await api.get(`/reports/export/${format}`, {
    params,
    responseType: 'blob',
  });
  return response.data;
}

export async function fetchAdminAuthorizedDownload(
  submissionId,
  assetType,
  { itemId, slot, parentType, parentId } = {},
) {
  const params = {};
  if (itemId) params.itemId = itemId;
  if (slot !== undefined) params.slot = slot;
  if (parentType) params.parentType = parentType;
  if (parentId) params.parentId = parentId;
  const response = await api.get(`/documents/${submissionId}/download/${assetType}`, { params });
  return response.data;
}

export async function submitAdminReviewDecision(submissionId, { newStatus, remarks = '' }) {
  const response = await api.patch(`/admin/submissions/${submissionId}/review`, {
    newStatus,
    remarks,
  });
  return response.data;
}
