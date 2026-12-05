import { http } from './http.js';

export const doctorApi = {
  async getOverview() {
    const { data } = await http.get('/doctor/overview');
    return data;
  },
  async callNextPatient(completeCurrent = false) {
    const { data } = await http.post('/doctor/queue/call-next', { completeCurrent });
    return data;
  },
  async getCatalogs() {
    const { data } = await http.get('/doctor/catalogs');
    return data;
  },
  async getPatientEmr(patientId) {
    const { data } = await http.get(`/doctor/patients/${patientId}/emr`);
    return data;
  },
  async startConsultation(appointmentId) {
    const { data } = await http.patch(`/doctor/appointments/${appointmentId}/start`);
    return data;
  },
  async submitConsultation(payload) {
    const { data } = await http.post('/doctor/consultations', payload);
    return data;
  },
  async getPrescriptions() {
    const { data } = await http.get('/doctor/prescriptions');
    return data;
  },
};
