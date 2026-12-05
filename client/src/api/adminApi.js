import { http } from './http.js';

export const adminApi = {
  async getOverview() {
    const { data } = await http.get('/admin/overview');
    return data;
  },
  async getRoles() {
    const { data } = await http.get('/admin/roles');
    return data;
  },
  async getUsers(params = {}) {
    const { data } = await http.get('/admin/users', { params });
    return data;
  },
  async createUser(payload) {
    const { data } = await http.post('/admin/users', payload);
    return data;
  },
  async updateUser(id, payload) {
    const { data } = await http.patch(`/admin/users/${id}`, payload);
    return data;
  },
  async resetUserPassword(id, newPassword) {
    const { data } = await http.post(`/admin/users/${id}/reset-password`, { newPassword });
    return data;
  },
  async getDepartments() {
    const { data } = await http.get('/admin/departments');
    return data;
  },
  async createDepartment(payload) {
    const { data } = await http.post('/admin/departments', payload);
    return data;
  },
  async updateDepartment(id, payload) {
    const { data } = await http.patch(`/admin/departments/${id}`, payload);
    return data;
  },
  async getSchedules(doctorId) {
    const { data } = await http.get('/admin/schedules', {
      params: doctorId ? { doctorId } : {},
    });
    return data;
  },
  async saveSchedule(payload) {
    const { data } = await http.post('/admin/schedules', payload);
    return data;
  },
  async deleteSchedule(id) {
    const { data } = await http.delete(`/admin/schedules/${id}`);
    return data;
  },
  async getWards() {
    const { data } = await http.get('/admin/wards');
    return data;
  },
  async createWard(payload) {
    const { data } = await http.post('/admin/wards', payload);
    return data;
  },
  async updateWard(id, payload) {
    const { data } = await http.patch(`/admin/wards/${id}`, payload);
    return data;
  },
  async deleteWard(id) {
    const { data } = await http.delete(`/admin/wards/${id}`);
    return data;
  },
  async addBed(wardId, bedNumber) {
    const { data } = await http.post(`/admin/wards/${wardId}/beds`, { bedNumber });
    return data;
  },
  async updateBedStatus(bedId, status) {
    const { data } = await http.patch(`/admin/beds/${bedId}`, { status });
    return data;
  },
  async deleteBed(bedId) {
    const { data } = await http.delete(`/admin/beds/${bedId}`);
    return data;
  },
  async getAuditLogs(params = {}) {
    const { data } = await http.get('/admin/audit-logs', { params });
    return data;
  },
};
