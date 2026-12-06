import { api } from './api.js';

export async function registerUser(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data;
}

export async function loginUser(payload) {
  const response = await api.post('/auth/login', payload);
  return response.data;
}

export async function logoutUser() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function getCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data;
}

export async function requestPasswordReset(officialEmail) {
  const response = await api.post('/auth/forgot-password', { officialEmail });
  return response.data;
}

export async function confirmPasswordReset({ token, newPassword, confirmPassword }) {
  const response = await api.post('/auth/reset-password', {
    token,
    newPassword,
    confirmPassword,
  });
  return response.data;
}
