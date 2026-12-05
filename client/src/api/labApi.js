import { http } from './http.js';

export const labApi = {
  async getOverview() {
    const { data } = await http.get('/lab/overview');
    return data;
  },
  async getOrders(params = {}) {
    const { data } = await http.get('/lab/orders', { params });
    return data;
  },
  async createWalkInOrder(payload) {
    const { data } = await http.post('/lab/orders', payload);
    return data;
  },
  async updateOrderStatus(id, status) {
    const { data } = await http.patch(`/lab/orders/${id}/status`, { status });
    return data;
  },
  async submitResults(id, payload) {
    const { data } = await http.post(`/lab/orders/${id}/results`, payload);
    return data;
  },
  async getCatalog() {
    const { data } = await http.get('/lab/catalog');
    return data;
  },
  async createCatalogItem(payload) {
    const { data } = await http.post('/lab/catalog', payload);
    return data;
  },
  async updateCatalogItem(id, payload) {
    const { data } = await http.patch(`/lab/catalog/${id}`, payload);
    return data;
  },
};
