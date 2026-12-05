import { useCallback, useEffect, useState } from 'react';
import { PackagePlus, Plus, Search } from 'lucide-react';
import { pharmacyApi } from '../../api/pharmacyApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

export default function PharmacyInventoryPage() {
  const [medicines, setMedicines] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const [medModal, setMedModal] = useState(false);
  const [medForm, setMedForm] = useState({
    sku: '',
    name: '',
    genericName: '',
    category: 'Antibiotic',
    dosageForm: 'TABLET',
    strength: '',
    unitPrice: '10',
    reorderLevel: '25',
  });

  const [batchTarget, setBatchTarget] = useState(null);
  const [batchForm, setBatchForm] = useState({
    batchNumber: '',
    expiryDate: '2028-12-31',
    quantityAvailable: '100',
    costPrice: '6',
    sellingPrice: '10',
  });

  const loadMedicines = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pharmacyApi.getMedicines(search);
      setMedicines(res.medicines || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadMedicines, 200);
    return () => clearTimeout(t);
  }, [loadMedicines]);

  const handleCreateMedicine = async (e) => {
    e.preventDefault();
    try {
      const res = await pharmacyApi.createMedicine({
        ...medForm,
        unitPrice: Number(medForm.unitPrice),
        reorderLevel: Number(medForm.reorderLevel),
      });
      setBanner(res.message);
      setMedModal(false);
      setMedForm({
        sku: '',
        name: '',
        genericName: '',
        category: 'Antibiotic',
        dosageForm: 'TABLET',
        strength: '',
        unitPrice: '10',
        reorderLevel: '25',
      });
      loadMedicines();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not add medicine.');
    }
  };

  const handleAddBatch = async (e) => {
    e.preventDefault();
    try {
      const res = await pharmacyApi.addBatch(batchTarget.id, {
        batchNumber: batchForm.batchNumber,
        expiryDate: batchForm.expiryDate,
        quantityAvailable: Number(batchForm.quantityAvailable),
        costPrice: Number(batchForm.costPrice),
        sellingPrice: Number(batchForm.sellingPrice),
      });
      setBanner(res.message);
      setBatchTarget(null);
      loadMedicines();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not add batch.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medicine Inventory & Batch Stock"
        subtitle="Manage pharmacy catalog, receive supplier batches, and track expiry dates."
        actions={
          <button
            type="button"
            onClick={() => setMedModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Medicine
          </button>
        }
      />

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, medicine name, generic, or category..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading medicine stock...</div>
        ) : (
          medicines.map((m) => {
            const isLow = Number(m.totalStock) <= Number(m.reorderLevel);
            return (
              <div key={m.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {m.sku}
                      </span>
                      <h3 className="font-bold text-slate-900">{m.name}</h3>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          isLow
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        Stock: {m.totalStock} {isLow ? '(Low)' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {m.category} • {m.dosageForm} • Unit Price: ₹{m.unitPrice} • Reorder Level:{' '}
                      {m.reorderLevel}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setBatchTarget(m);
                      setBatchForm({
                        batchNumber: '',
                        expiryDate: '2028-12-31',
                        quantityAvailable: '100',
                        costPrice: String(Number(m.unitPrice) * 0.65),
                        sellingPrice: String(m.unitPrice),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer self-start"
                  >
                    <PackagePlus className="w-4 h-4" />
                    Receive Stock Batch
                  </button>
                </div>

                {m.batches.length > 0 && (
                  <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-2">
                    {m.batches.map((b) => (
                      <div
                        key={b.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 text-xs"
                      >
                        <div className="font-mono font-bold text-slate-800">{b.batchNumber}</div>
                        <div className="text-slate-600 mt-0.5">
                          Qty: <strong>{b.quantityAvailable}</strong> • ₹{b.sellingPrice}
                        </div>
                        <div className="text-slate-500">Exp: {b.expiryDate}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Medicine Modal */}
      <Modal open={medModal} onClose={() => setMedModal(false)} title="Add Medicine to Catalog">
        <form onSubmit={handleCreateMedicine} className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">SKU *</label>
            <input
              type="text"
              required
              value={medForm.sku}
              onChange={(e) => setMedForm({ ...medForm, sku: e.target.value })}
              placeholder="MED-AZIT-500"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Dosage Form</label>
            <select
              value={medForm.dosageForm}
              onChange={(e) => setMedForm({ ...medForm, dosageForm: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {['TABLET', 'CAPSULE', 'SYRUP', 'INJECTION', 'OINTMENT', 'DROPS', 'INHALER', 'OTHER'].map(
                (f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                )
              )}
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Medicine Name *
            </label>
            <input
              type="text"
              required
              value={medForm.name}
              onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
              placeholder="Azithromycin 500mg"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
            <input
              type="text"
              required
              value={medForm.category}
              onChange={(e) => setMedForm({ ...medForm, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Strength</label>
            <input
              type="text"
              value={medForm.strength}
              onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })}
              placeholder="500mg"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Unit Price (₹)</label>
            <input
              type="number"
              required
              min="0"
              step="0.5"
              value={medForm.unitPrice}
              onChange={(e) => setMedForm({ ...medForm, unitPrice: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Reorder Level
            </label>
            <input
              type="number"
              required
              min="0"
              value={medForm.reorderLevel}
              onChange={(e) => setMedForm({ ...medForm, reorderLevel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMedModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Add Medicine
            </button>
          </div>
        </form>
      </Modal>

      {/* Receive Batch Modal */}
      <Modal
        open={Boolean(batchTarget)}
        onClose={() => setBatchTarget(null)}
        title={`Receive Stock Batch — ${batchTarget?.name || ''}`}
      >
        <form onSubmit={handleAddBatch} className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Batch Number *
            </label>
            <input
              type="text"
              required
              value={batchForm.batchNumber}
              onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })}
              placeholder="BATCH-2026-B1"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Expiry Date *
            </label>
            <input
              type="date"
              required
              value={batchForm.expiryDate}
              onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity *</label>
            <input
              type="number"
              required
              min="1"
              value={batchForm.quantityAvailable}
              onChange={(e) => setBatchForm({ ...batchForm, quantityAvailable: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Selling Price (₹)
            </label>
            <input
              type="number"
              required
              min="0"
              step="0.5"
              value={batchForm.sellingPrice}
              onChange={(e) => setBatchForm({ ...batchForm, sellingPrice: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBatchTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Add Batch
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
