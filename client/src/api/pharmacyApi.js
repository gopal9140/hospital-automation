import { http } from './http.js';

export const pharmacyApi = {
  async getOverview() {
    const { data } = await http.get('/pharmacy/overview');
    return data;
  },
  async getPrescriptions(params = {}) {
    const { data } = await http.get('/pharmacy/prescriptions', { params });
    return data;
  },
  async dispensePrescription(id, items) {
    const { data } = await http.post(`/pharmacy/prescriptions/${id}/dispense`, { items });
    return data;
  },
  async cancelPrescription(id) {
    const { data } = await http.patch(`/pharmacy/prescriptions/${id}/cancel`);
    return data;
  },
  async getMedicines(search = '') {
    const { data } = await http.get('/pharmacy/medicines', {
      params: search ? { search } : {},
    });
    return data;
  },
  async createMedicine(payload) {
    const { data } = await http.post('/pharmacy/medicines', payload);
    return data;
  },
  async addBatch(medicineId, payload) {
    const { data } = await http.post(`/pharmacy/medicines/${medicineId}/batches`, payload);
    return data;
  },
};
