import { http } from './http.js';

export const authApi = {
  async login(credentials) {
    const { data } = await http.post('/auth/login', credentials);
    return data;
  },
  async registerPatient(payload) {
    const { data } = await http.post('/auth/register', payload);
    return data;
  },
  async getMe() {
    const { data } = await http.get('/auth/me');
    return data;
  },
  async updateProfile(payload) {
    const { data } = await http.patch('/auth/profile', payload);
    return data;
  },
  async changePassword(payload) {
    const { data } = await http.post('/auth/change-password', payload);
    return data;
  },
  async logout() {
    const { data } = await http.post('/auth/logout');
    return data;
  },
  async getDemoAccounts() {
    const { data } = await http.get('/auth/demo-accounts');
    return data;
  },
};
