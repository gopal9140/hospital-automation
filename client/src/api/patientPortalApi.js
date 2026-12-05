import { http } from './http.js';

export const patientPortalApi = {
  async getOverview() {
    const { data } = await http.get('/patient-portal/overview');
    return data;
  },
  async getQueueStatus() {
    const { data } = await http.get('/patient-portal/queue-status');
    return data;
  },
  async getAppointments() {
    const { data } = await http.get('/patient-portal/appointments');
    return data;
  },
  async bookAppointment(payload) {
    const { data } = await http.post('/patient-portal/appointments', payload);
    return data;
  },
  async cancelAppointment(id) {
    const { data } = await http.patch(`/patient-portal/appointments/${id}/cancel`);
    return data;
  },
  async getRecords() {
    const { data } = await http.get('/patient-portal/records');
    return data;
  },
  async getBills() {
    const { data } = await http.get('/patient-portal/bills');
    return data;
  },
};
