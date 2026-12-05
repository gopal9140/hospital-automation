import { http } from './http.js';

export const billingApi = {
  async getOverview() {
    const { data } = await http.get('/billing/overview');
    return data;
  },
  async getBillableSummary(patientId) {
    const { data } = await http.get(`/billing/patients/${patientId}/billable-summary`);
    return data;
  },
  async getInvoices(params = {}) {
    const { data } = await http.get('/billing/invoices', { params });
    return data;
  },
  async createInvoice(payload) {
    const { data } = await http.post('/billing/invoices', payload);
    return data;
  },
  async recordPayment(invoiceId, payload) {
    const { data } = await http.post(`/billing/invoices/${invoiceId}/payments`, payload);
    return data;
  },
  async cancelInvoice(invoiceId) {
    const { data } = await http.patch(`/billing/invoices/${invoiceId}/cancel`);
    return data;
  },
};
