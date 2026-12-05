import { http } from './http.js';

export const notificationApi = {
  async getNotifications(params = {}) {
    const { data } = await http.get('/notifications', { params });
    return data;
  },
  async markRead(id) {
    const { data } = await http.patch(`/notifications/${id}/read`);
    return data;
  },
  async markAllRead() {
    const { data } = await http.post('/notifications/mark-all-read');
    return data;
  },
  async getWhatsAppSettings() {
    const { data } = await http.get('/notifications/whatsapp-settings');
    return data;
  },
  async updateWhatsAppSettings(payload) {
    const { data } = await http.patch('/notifications/whatsapp-settings', payload);
    return data;
  },
  async sendTest(payload) {
    const { data } = await http.post('/notifications/test', payload);
    return data;
  },
};
