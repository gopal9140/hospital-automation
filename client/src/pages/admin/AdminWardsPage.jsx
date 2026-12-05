import { useCallback, useEffect, useState } from 'react';
import { BedDouble, Plus } from 'lucide-react';
import { adminApi } from '../../api/adminApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

const BED_BADGES = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OCCUPIED: 'bg-rose-50 text-rose-700 border-rose-200',
  CLEANING: 'bg-amber-50 text-amber-700 border-amber-200',
  MAINTENANCE: 'bg-slate-100 text-slate-600 border-slate-300',
};

export default function AdminWardsPage() {
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);

  const [wardModal, setWardModal] = useState(false);
  const [wardForm, setWardForm] = useState({
    code: '',
    name: '',
    wardType: 'GENERAL',
    floor: '1st Floor',
    dailyRate: '1500',
  });
  const [wardError, setWardError] = useState('');

  const [bedInputs, setBedInputs] = useState({});

  const loadWards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getWards();
      setWards(res.wards || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWards();
  }, [loadWards]);

  const handleCreateWard = async (e) => {
    e.preventDefault();
    setWardError('');
    try {
      await adminApi.createWard({
        ...wardForm,
        dailyRate: Number(wardForm.dailyRate || 1500),
      });
      setWardModal(false);
      setWardForm({ code: '', name: '', wardType: 'GENERAL', floor: '1st Floor', dailyRate: '1500' });
      loadWards();
    } catch (err) {
      setWardError(err.response?.data?.message || 'Failed to create ward.');
    }
  };

  const handleAddBed = async (wardId) => {
    const bedNumber = (bedInputs[wardId] || '').trim();
    if (!bedNumber) return;
    try {
      await adminApi.addBed(wardId, bedNumber);
      setBedInputs((prev) => ({ ...prev, [wardId]: '' }));
      loadWards();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not add bed.');
    }
  };

  const handleBedStatusChange = async (bed, nextStatus) => {
    try {
      await adminApi.updateBedStatus(bed.id, nextStatus);
      loadWards();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update bed status.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wards & Beds Configuration"
        subtitle="Configure hospital inpatient wards, daily room tariffs, and individual bed availability."
        actions={
          <button
            type="button"
            onClick={() => setWardModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Ward
          </button>
        }
      />

      {loading ? (
        <div className="text-sm text-slate-500">Loading wards and beds...</div>
      ) : (
        <div className="space-y-5">
          {wards.map((ward) => (
            <div key={ward.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {ward.code}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900">{ward.name}</h3>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                      {ward.wardType}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {ward.floor || 'Ground Floor'} • Daily Rate: ₹
                    {Number(ward.dailyRate).toLocaleString('en-IN')} • {ward.beds.length} beds
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={bedInputs[ward.id] || ''}
                    onChange={(e) => setBedInputs((prev) => ({ ...prev, [ward.id]: e.target.value }))}
                    placeholder="New bed # (e.g. G-105)"
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs w-44"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddBed(ward.id)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    + Add Bed
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {ward.beds.map((bed) => (
                  <div
                    key={bed.id}
                    className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
                      BED_BADGES[bed.status] || BED_BADGES.AVAILABLE
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm flex items-center gap-1.5">
                        <BedDouble className="w-4 h-4" />
                        {bed.bedNumber}
                      </span>
                    </div>
                    {bed.status === 'OCCUPIED' ? (
                      <span className="text-[11px] font-semibold">OCCUPIED (IPD)</span>
                    ) : (
                      <select
                        value={bed.status}
                        onChange={(e) => handleBedStatusChange(bed, e.target.value)}
                        className="text-[11px] font-semibold bg-white/80 border border-current/20 rounded-lg px-1.5 py-1"
                      >
                        <option value="AVAILABLE">AVAILABLE</option>
                        <option value="CLEANING">CLEANING</option>
                        <option value="MAINTENANCE">MAINTENANCE</option>
                      </select>
                    )}
                  </div>
                ))}
                {ward.beds.length === 0 && (
                  <p className="col-span-full text-xs text-slate-500">
                    No beds configured in this ward yet.
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={wardModal} onClose={() => setWardModal(false)} title="Create New Ward">
        <form onSubmit={handleCreateWard} className="space-y-4">
          {wardError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {wardError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ward Code *</label>
              <input
                type="text"
                required
                value={wardForm.code}
                onChange={(e) => setWardForm({ ...wardForm, code: e.target.value })}
                placeholder="WARD-MAT"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ward Type *</label>
              <select
                value={wardForm.wardType}
                onChange={(e) => setWardForm({ ...wardForm, wardType: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'NICU', 'EMERGENCY', 'MATERNITY'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Ward Name *</label>
            <input
              type="text"
              required
              value={wardForm.name}
              onChange={(e) => setWardForm({ ...wardForm, name: e.target.value })}
              placeholder="Maternity Care Wing"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Floor</label>
              <input
                type="text"
                value={wardForm.floor}
                onChange={(e) => setWardForm({ ...wardForm, floor: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Daily Rate (₹) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={wardForm.dailyRate}
                onChange={(e) => setWardForm({ ...wardForm, dailyRate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setWardModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Create Ward
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
