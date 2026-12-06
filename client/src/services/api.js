import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalizedMessage =
      error?.response?.data?.message ||
      error?.message ||
      'An unexpected network error occurred.';

    return Promise.reject({
      ...error,
      normalizedMessage,
      statusCode: error?.response?.status || 0,
      validationErrors: error?.response?.data?.errors || [],
    });
  },
);

export function resolveApiFileUrl(fileUrl) {
  if (!fileUrl) return '';
  if (/^https?:\/\//i.test(fileUrl) || fileUrl.startsWith('blob:')) {
    return fileUrl;
  }
  if (fileUrl.startsWith('/api/') && /^https?:\/\//i.test(baseURL)) {
    const normalizedBase = baseURL.replace(/\/+$/, '');
    const apiBase = normalizedBase.endsWith('/api') ? normalizedBase : `${normalizedBase}/api`;
    return `${apiBase}${fileUrl.slice(4)}`;
  }
  return fileUrl;
}

export async function fetchApiHealth() {
  const response = await api.get('/health');
  return response.data;
}
