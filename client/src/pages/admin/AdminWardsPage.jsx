import { useCallback, useEffect, useState } from 'react';
import { BedDouble, Edit3, Plus, Trash2 } from 'lucide-react';
import { adminApi } from '../../api/adminApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

const BED_BADGES = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OCCUPIED: 'bg-rose-50 text-rose-700 border-rose-200',
  CLEANING: 'bg-amber-50 text-amber-700 border-amber-200',
  MAINTENANCE: 'bg-slate-100 text-slate-600 border-slate-300',
};

const EMPTY_WARD_FORM = {
  code: '',
  name: '',
  wardType: 'GENERAL',
  floor: '1st Floor',
  dailyRate: '1500',
};

export default function AdminWardsPage() {
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [wardModal, setWardModal] = useState(false);
  const [editingWard, setEditingWard] = useState(null);
  const [wardForm, setWardForm] = useState(EMPTY_WARD_FORM);
  const [wardError, setWardError] = useState('');

  const [bedInputs, setBedInputs] = useState({});
  const [addingBedFor, setAddingBedFor] = useState(null);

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

  const openCreateWard = () => {
    setEditingWard(null);
    setWardForm(EMPTY_WARD_FORM);
    setWardError('');
    setWardModal(true);
  };

  const openEditWard = (ward) => {
    setEditingWard(ward);
    setWardForm({
      code: ward.code,
      name: ward.name,
      wardType: ward.wardType,
      floor: ward.floor || '',
      dailyRate: String(ward.dailyRate ?? 1500),
    });
    setWardError('');
    setWardModal(true);
  };

  const handleSaveWard = async (e) => {
    e.preventDefault();
    setWardError('');
    try {
      if (editingWard) {
        await adminApi.updateWard(editingWard.id, {
          name: wardForm.name,
          wardType: wardForm.wardType,
          floor: wardForm.floor || null,
          dailyRate: Number(wardForm.dailyRate || 1500),
        });
        setFeedback({ type: 'success', text: `Ward "${wardForm.name}" updated.` });
      } else {
        await adminApi.createWard({
          ...wardForm,
          dailyRate: Number(wardForm.dailyRate || 1500),
        });
        setFeedback({ type: 'success', text: `Ward "${wardForm.name}" created.` });
      }
      setWardModal(false);
      setWardForm(EMPTY_WARD_FORM);
      loadWards();
    } catch (err) {
      setWardError(err.response?.data?.message || 'Failed to save ward.');
    }
  };

  const handleDeleteWard = async (ward) => {
    if (!window.confirm(`Delete ward "${ward.name}" and all its beds?`)) return;
    setFeedback({ type: '', text: '' });
    try {
      const res = await adminApi.deleteWard(ward.id);
      setFeedback({ type: 'success', text: res.message || 'Ward deleted.' });
      loadWards();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not delete ward.',
      });
    }
  };

  const handleAddBed = async (e, wardId) => {
    e.preventDefault();
    const bedNumber = (bedInputs[wardId] || '').trim();
    if (!bedNumber) {
      setFeedback({ type: 'error', text: 'Please enter a bed number (e.g. G-105).' });
      return;
    }
    setFeedback({ type: '', text: '' });
    setAddingBedFor(wardId);
    try {
      await adminApi.addBed(wardId, bedNumber);
      setBedInputs((prev) => ({ ...prev, [wardId]: '' }));
      setFeedback({ type: 'success', text: `Bed ${bedNumber.toUpperCase()} added.` });
      await loadWards();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not add bed.',
      });
    } finally {
      setAddingBedFor(null);
    }
  };

  const handleBedStatusChange = async (bed, nextStatus) => {
    setFeedback({ type: '', text: '' });
    try {
      await adminApi.updateBedStatus(bed.id, nextStatus);
      loadWards();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not update bed status.',
      });
    }
  };

  const handleDeleteBed = async (bed) => {
    if (!window.confirm(`Remove bed "${bed.bedNumber}"?`)) return;
    setFeedback({ type: '', text: '' });
    try {
      const res = await adminApi.deleteBed(bed.id);
      setFeedback({ type: 'success', text: res.message || `Bed ${bed.bedNumber} removed.` });
      loadWards();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not remove bed.',
      });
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
            onClick={openCreateWard}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Ward
          </button>
        }
      />

      {feedback.text && (
        <div
          className={`p-3.5 rounded-xl text-sm border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading wards and beds...</div>
      ) : (
        <div className="space-y-5">
          {wards.map((ward) => (
            <div key={ward.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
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

                <div className="flex flex-wrap items-center gap-2">
                  <form
                    onSubmit={(e) => handleAddBed(e, ward.id)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={bedInputs[ward.id] || ''}
                      onChange={(e) =>
                        setBedInputs((prev) => ({ ...prev, [ward.id]: e.target.value }))
                      }
                      placeholder="New bed # (e.g. G-105)"
                      className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs w-44"
                    />
                    <button
                      type="submit"
                      disabled={addingBedFor === ward.id}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                    >
                      {addingBedFor === ward.id ? 'Adding...' : '+ Add Bed'}
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => openEditWard(ward)}
                    title="Edit ward"
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteWard(ward)}
                    title="Delete ward"
                    className="p-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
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
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-sm flex items-center gap-1.5">
                        <BedDouble className="w-4 h-4 shrink-0" />
                        {bed.bedNumber}
                      </span>
                      {bed.status !== 'OCCUPIED' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBed(bed)}
                          title={`Remove bed ${bed.bedNumber}`}
                          className="p-1 rounded-md hover:bg-rose-100 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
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

      <Modal
        open={wardModal}
        onClose={() => setWardModal(false)}
        title={editingWard ? `Edit Ward — ${editingWard.name}` : 'Create New Ward'}
      >
        <form onSubmit={handleSaveWard} className="space-y-4">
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
                disabled={Boolean(editingWard)}
                value={wardForm.code}
                onChange={(e) => setWardForm({ ...wardForm, code: e.target.value })}
                placeholder="WARD-MAT"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase disabled:bg-slate-100"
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
              {editingWard ? 'Save Changes' : 'Create Ward'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
