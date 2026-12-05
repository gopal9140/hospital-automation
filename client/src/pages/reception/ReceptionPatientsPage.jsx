import { useCallback, useEffect, useState } from 'react';
import { Edit3, Eye, Search, UserPlus } from 'lucide-react';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

const EMPTY_PATIENT = {
  fullName: '',
  dateOfBirth: '',
  gender: 'OTHER',
  bloodGroup: 'UNKNOWN',
  phone: '',
  email: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  allergies: '',
  chronicConditions: '',
  createPortalAccount: false,
  portalPassword: 'Password@123',
};

export default function ReceptionPatientsPage() {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PATIENT);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailData, setDetailData] = useState(null);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await receptionApi.getPatients(search);
      setPatients(res.patients || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadPatients, 200);
    return () => clearTimeout(t);
  }, [loadPatients]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_PATIENT);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      fullName: p.fullName || '',
      dateOfBirth: p.dateOfBirth ? String(p.dateOfBirth).slice(0, 10) : '',
      gender: p.gender || 'OTHER',
      bloodGroup: p.bloodGroup || 'UNKNOWN',
      phone: p.phone || '',
      email: p.email || '',
      address: p.address || '',
      emergencyContactName: p.emergencyContactName || '',
      emergencyContactPhone: p.emergencyContactPhone || '',
      allergies: p.allergies || '',
      chronicConditions: p.chronicConditions || '',
      createPortalAccount: false,
      portalPassword: 'Password@123',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openDetails = async (patientId) => {
    const res = await receptionApi.getPatientById(patientId);
    setDetailData(res);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        dateOfBirth: form.dateOfBirth || null,
        email: form.email || null,
        address: form.address || null,
        emergencyContactName: form.emergencyContactName || null,
        emergencyContactPhone: form.emergencyContactPhone || null,
        allergies: form.allergies || null,
        chronicConditions: form.chronicConditions || null,
      };
      if (editing) {
        const res = await receptionApi.updatePatient(editing.id, payload);
        setBanner(res.message);
      } else {
        const res = await receptionApi.registerPatient(payload);
        setBanner(res.message);
      }
      setModalOpen(false);
      loadPatients();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save patient.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Directory & UHID Registration"
        subtitle="Search existing patient records or register new walk-in patients with an instant UHID."
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Register Patient
          </button>
        }
      />

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative max-w-lg">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by UHID (HMS-2026-...), name, phone, or email..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">UHID</th>
                <th className="py-3 px-4">Patient Name</th>
                <th className="py-3 px-4">Gender / Blood</th>
                <th className="py-3 px-4">Phone &amp; Email</th>
                <th className="py-3 px-4">Allergies / Alerts</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading patients...
                  </td>
                </tr>
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No patients matched your search.
                  </td>
                </tr>
              ) : (
                patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-teal-700">
                      {p.uhid}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.fullName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {p.gender} • <span className="font-semibold">{p.bloodGroup}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{p.phone}</div>
                      <div className="text-slate-400">{p.email || 'No email'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {p.allergies ? (
                        <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                          {p.allergies}
                        </span>
                      ) : (
                        <span className="text-slate-400">None reported</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetails(p.id)}
                          title="View record"
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          title="Edit patient"
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register / Edit Patient Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Patient — ${editing.uhid}` : 'Register New Patient'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid sm:grid-cols-2 gap-4">
          {formError && (
            <div className="sm:col-span-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth</label>
            <input
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Blood Group</label>
            <select
              value={form.bloodGroup}
              onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {['UNKNOWN', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Emergency Contact Name
            </label>
            <input
              type="text"
              value={form.emergencyContactName}
              onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Emergency Contact Phone
            </label>
            <input
              type="tel"
              value={form.emergencyContactPhone}
              onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Known Allergies
            </label>
            <input
              type="text"
              value={form.allergies}
              onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              placeholder="e.g. Penicillin, Sulfa"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Chronic Conditions
            </label>
            <input
              type="text"
              value={form.chronicConditions}
              onChange={(e) => setForm({ ...form, chronicConditions: e.target.value })}
              placeholder="e.g. Hypertension, Asthma"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {!editing && (
            <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.createPortalAccount}
                  onChange={(e) => setForm({ ...form, createPortalAccount: e.target.checked })}
                />
                Also create a Patient Portal login account (requires Email above)
              </label>
              {form.createPortalAccount && (
                <input
                  type="text"
                  minLength={8}
                  value={form.portalPassword}
                  onChange={(e) => setForm({ ...form, portalPassword: e.target.value })}
                  placeholder="Initial portal password (min 8 chars)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                />
              )}
            </div>
          )}

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : editing ? 'Save Patient' : 'Register Patient'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Patient Detail Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={
          detailData
            ? `${detailData.patient.fullName} (${detailData.patient.uhid})`
            : 'Patient Details'
        }
        maxWidth="max-w-xl"
      >
        {detailData && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-xs text-slate-500">Phone</div>
                <div className="font-semibold">{detailData.patient.phone}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Blood Group / Gender</div>
                <div className="font-semibold">
                  {detailData.patient.bloodGroup} • {detailData.patient.gender}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Allergies</div>
                <div className="font-medium text-rose-700">
                  {detailData.patient.allergies || 'None'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Emergency Contact</div>
                <div className="font-medium">
                  {detailData.patient.emergencyContactName || '—'}{' '}
                  {detailData.patient.emergencyContactPhone
                    ? `(${detailData.patient.emergencyContactPhone})`
                    : ''}
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-2">Recent Appointments</h4>
              {detailData.appointments.length === 0 ? (
                <p className="text-xs text-slate-500">No appointment history yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailData.appointments.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {a.doctorName} ({a.departmentName})
                        </div>
                        <div className="text-slate-500">
                          {String(a.appointmentDate).slice(0, 10)} at{' '}
                          {String(a.appointmentTime).slice(0, 5)} • {a.appointmentCode}
                        </div>
                      </div>
                      <span className="font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
