import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { patientPortalApi } from '../../api/patientPortalApi.js';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';
import LiveQueueTracker from '../../components/LiveQueueTracker.jsx';
import { APPT_STATUS_LABELS, formatCurrency } from '../../utils/displayLabels.js';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function PatientAppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [activeAdmission, setActiveAdmission] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');
  const [bookError, setBookError] = useState('');

  const [bookModal, setBookModal] = useState(false);
  const [form, setForm] = useState({
    doctorUserId: '',
    departmentId: '',
    appointmentDate: todayISO(),
    appointmentTime: '10:30',
    reason: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [apptsRes, docRes] = await Promise.all([
        patientPortalApi.getAppointments(),
        receptionApi.getDoctorsAndDepartments(),
      ]);
      setAppointments(apptsRes.appointments || []);
      setActiveAdmission(apptsRes.activeAdmission || null);
      const docList = docRes.doctors || [];
      const deptList = docRes.departments || [];
      setDoctors(docList);
      setDepartments(deptList);
      setForm((prev) => ({
        ...prev,
        doctorUserId: prev.doctorUserId || (docList[0] ? String(docList[0].id) : ''),
        departmentId:
          prev.departmentId ||
          (docList[0]?.departmentId
            ? String(docList[0].departmentId)
            : deptList[0]
            ? String(deptList[0].id)
            : ''),
      }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBook = async (e) => {
    e.preventDefault();
    if (activeAdmission) return;
    setBookError('');
    try {
      const res = await patientPortalApi.bookAppointment({
        doctorUserId: Number(form.doctorUserId),
        departmentId: Number(form.departmentId),
        appointmentDate: form.appointmentDate,
        appointmentTime: form.appointmentTime,
        reason: form.reason || null,
      });
      setBanner(res.message);
      setBookModal(false);
      setForm((prev) => ({ ...prev, reason: '' }));
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadData();
    } catch (err) {
      setBookError(err.response?.data?.message || 'Could not book appointment.');
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this appointment?')) return;
    await patientPortalApi.cancelAppointment(id);
    loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Appointments"
        subtitle="Book OPD appointments with specialists and track your visit tokens."
        actions={
          <button
            type="button"
            disabled={Boolean(activeAdmission)}
            onClick={() => {
              setBookError('');
              setBookModal(true);
            }}
            title={
              activeAdmission
                ? `Unavailable while admitted to ${activeAdmission.wardName} — Bed ${activeAdmission.bedNumber}`
                : 'Book new OPD appointment'
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Book Appointment
          </button>
        }
      />

      {activeAdmission && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <strong>Currently Admitted to Ward:</strong> You are admitted in{' '}
          <strong>
            {activeAdmission.wardName} — Bed {activeAdmission.bedNumber}
          </strong>{' '}
          ({activeAdmission.admissionCode}). New OPD appointments are unavailable while you are admitted to a hospital bed.
        </div>
      )}

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <LiveQueueTracker />

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Code / Token</th>
                <th className="py-3 px-4">Doctor &amp; Department</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading appointments...
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    <CalendarClock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    No appointments yet.
                  </td>
                </tr>
              ) : (
                appointments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-teal-700">
                        {a.appointmentCode}
                      </div>
                      {a.tokenNumber && (
                        <span className="text-[11px] font-semibold text-slate-600">
                          Token #{a.tokenNumber}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{a.doctorName}</div>
                      <div className="text-xs text-slate-500">{a.departmentName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                      {a.appointmentDate} • {String(a.appointmentTime).slice(0, 5)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {APPT_STATUS_LABELS[a.status] || a.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {a.status === 'SCHEDULED' && (
                        <button
                          type="button"
                          onClick={() => handleCancel(a.id)}
                          className="px-3 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={bookModal} onClose={() => setBookModal(false)} title="Book New OPD Appointment">
        <form onSubmit={handleBook} className="space-y-4">
          {bookError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {bookError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Doctor *</label>
            <select
              required
              value={form.doctorUserId}
              onChange={(e) => {
                const doc = doctors.find((d) => String(d.id) === String(e.target.value));
                setForm({
                  ...form,
                  doctorUserId: e.target.value,
                  departmentId: doc?.departmentId ? String(doc.departmentId) : form.departmentId,
                });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} — {d.departmentName || 'General'} Department (Visit Fee:{' '}
                  {formatCurrency(d.consultationFee)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
            <select
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                min={todayISO()}
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Time *</label>
              <input
                type="time"
                required
                value={form.appointmentTime}
                onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Symptoms / Reason
            </label>
            <input
              type="text"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Reason for visit"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBookModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              Confirm Booking
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
