import { http } from './http.js';

export const ipdApi = {
  async getOverview() {
    const { data } = await http.get('/ipd/overview');
    return data;
  },
  async admitPatient(payload) {
    const { data } = await http.post('/ipd/admissions', payload);
    return data;
  },
  async transferBed(admissionId, targetBedId) {
    const { data } = await http.patch(`/ipd/admissions/${admissionId}/transfer`, { targetBedId });
    return data;
  },
  async dischargePatient(admissionId, dischargeSummary) {
    const { data } = await http.patch(`/ipd/admissions/${admissionId}/discharge`, {
      dischargeSummary,
    });
    return data;
  },
  async updateBedStatus(bedId, status) {
    const { data } = await http.patch(`/ipd/beds/${bedId}/status`, { status });
    return data;
  },
  async getVitals(patientId) {
    const { data } = await http.get('/ipd/vitals', {
      params: patientId ? { patientId } : {},
    });
    return data;
  },
  async recordVitals(payload) {
    const { data } = await http.post('/ipd/vitals', payload);
    return data;
  },
  async getCareLog(admissionId) {
    const { data } = await http.get(`/ipd/admissions/${admissionId}/care-log`);
    return data;
  },
  async addNursingNote(admissionId, payload) {
    const { data } = await http.post(`/ipd/admissions/${admissionId}/notes`, payload);
    return data;
  },
  async addMarEntry(admissionId, payload) {
    const { data } = await http.post(`/ipd/admissions/${admissionId}/mar`, payload);
    return data;
  },
};
