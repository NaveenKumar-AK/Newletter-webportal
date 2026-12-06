import { api } from './api.js';

export async function fetchUserProfile() {
  const response = await api.get('/users/profile');
  return response.data;
}

export async function updateUserProfile(payload) {
  const response = await api.patch('/users/profile', payload);
  return response.data;
}

export async function fetchUserNotifications(limit = 20) {
  const response = await api.get('/users/notifications', { params: { limit } });
  return response.data;
}

export async function markNotificationRead(notificationId) {
  const response = await api.patch(`/users/notifications/${notificationId}/read`);
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.patch('/users/notifications/read-all');
  return response.data;
}
