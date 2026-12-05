import { http } from './http.js';

export const receptionApi = {
  async getOverview() {
    const { data } = await http.get('/reception/overview');
    return data;
  },
  async getDoctorsAndDepartments() {
    const { data } = await http.get('/reception/doctors-departments');
    return data;
  },
  async getPatients(search = '') {
    const { data } = await http.get('/reception/patients', {
      params: search ? { search } : {},
    });
    return data;
  },
  async getPatientById(id) {
    const { data } = await http.get(`/reception/patients/${id}`);
    return data;
  },
  async registerPatient(payload) {
    const { data } = await http.post('/reception/patients', payload);
    return data;
  },
  async updatePatient(id, payload) {
    const { data } = await http.patch(`/reception/patients/${id}`, payload);
    return data;
  },
  async getAppointments(params = {}) {
    const { data } = await http.get('/reception/appointments', { params });
    return data;
  },
  async createAppointment(payload) {
    const { data } = await http.post('/reception/appointments', payload);
    return data;
  },
  async updateAppointmentStatus(id, status) {
    const { data } = await http.patch(`/reception/appointments/${id}/status`, { status });
    return data;
  },
  async rescheduleAppointment(id, payload) {
    const { data } = await http.patch(`/reception/appointments/${id}/reschedule`, payload);
    return data;
  },
};
