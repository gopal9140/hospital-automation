import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { labApi } from '../../api/labApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

export default function LabCatalogPage() {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'Biochemistry',
    sampleType: 'Serum',
    normalRange: '',
    unit: '',
    price: '500',
  });

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await labApi.getCatalog();
      setTests(res.tests || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await labApi.createCatalogItem({
        ...form,
        price: Number(form.price || 0),
      });
      setModalOpen(false);
      setForm({
        code: '',
        name: '',
        category: 'Biochemistry',
        sampleType: 'Serum',
        normalRange: '',
        unit: '',
        price: '500',
      });
      loadCatalog();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add lab test.');
    }
  };

  const handleToggle = async (t) => {
    await labApi.updateCatalogItem(t.id, { isActive: !t.isActive });
    loadCatalog();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Diagnostic Test Catalog"
        subtitle="Manage laboratory test codes, sample types, normal reference ranges, and pricing."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Lab Test
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Test Name</th>
                <th className="py-3 px-4">Category / Sample</th>
                <th className="py-3 px-4">Reference Range</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading test catalog...
                  </td>
                </tr>
              ) : (
                tests.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-slate-700">
                      {t.code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{t.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {t.category} • {t.sampleType}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {t.normalRange || '—'} {t.unit || ''}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      ₹{Number(t.price).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggle(t)}
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer ${
                          t.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {t.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Diagnostic Test">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Code *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="LAB-TSH"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Price (₹) *</label>
              <input
                type="number"
                required
                min="0"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Test Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Thyroid Stimulating Hormone (TSH)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
              <input
                type="text"
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Sample Type</label>
              <input
                type="text"
                value={form.sampleType}
                onChange={(e) => setForm({ ...form, sampleType: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Normal Range</label>
              <input
                type="text"
                value={form.normalRange}
                onChange={(e) => setForm({ ...form, normalRange: e.target.value })}
                placeholder="0.4 - 4.0 mIU/L"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Unit</label>
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="mIU/L"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              Add Test
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
