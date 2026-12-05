import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Plus, RefreshCw, Search } from 'lucide-react';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

const todayISO = () => new Date().toISOString().slice(0, 10);

const STATUS_STYLES = {
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  CHECKED_IN: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_CONSULTATION: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  NO_SHOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function ReceptionAppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [dateFilter, setDateFilter] = useState(todayISO());
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const [bookModal, setBookModal] = useState(false);
  const [bookForm, setBookForm] = useState({
    patientId: '',
    departmentId: '',
    doctorUserId: '',
    appointmentDate: todayISO(),
    appointmentTime: '10:00',
    visitType: 'OPD',
    priority: 'NORMAL',
    reason: '',
    autoCheckIn: true,
  });
  const [bookError, setBookError] = useState('');
  const [saving, setSaving] = useState(false);

  const [reschedTarget, setReschedTarget] = useState(null);
  const [reschedForm, setReschedForm] = useState({ appointmentDate: todayISO(), appointmentTime: '10:30' });

  const selectedPatient = patients.find((p) => String(p.id) === String(bookForm.patientId)) || null;
  const selectedPatientAdmission = selectedPatient?.activeAdmission || null;

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await receptionApi.getAppointments({
        date: dateFilter || undefined,
        status: statusFilter,
        search,
      });
      setAppointments(res.appointments || []);
    } finally {
      setLoading(false);
    }
  }, [dateFilter, statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadAppointments, 200);
    return () => clearTimeout(t);
  }, [loadAppointments]);

  const loadLookups = useCallback(async () => {
    const [ptsRes, docDeptRes] = await Promise.all([
      receptionApi.getPatients(),
      receptionApi.getDoctorsAndDepartments(),
    ]);
    const ptList = ptsRes.patients || [];
    const docList = docDeptRes.doctors || [];
    const deptList = docDeptRes.departments || [];
    setPatients(ptList);
    setDoctors(docList);
    setDepartments(deptList);
    setBookForm((prev) => ({
      ...prev,
      patientId: prev.patientId || (ptList[0] ? String(ptList[0].id) : ''),
      doctorUserId: prev.doctorUserId || (docList[0] ? String(docList[0].id) : ''),
      departmentId:
        prev.departmentId ||
        (docList[0]?.departmentId
          ? String(docList[0].departmentId)
          : deptList[0]
          ? String(deptList[0].id)
          : ''),
    }));
  }, []);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  const handleDoctorChange = (doctorId) => {
    const doc = doctors.find((d) => String(d.id) === String(doctorId));
    setBookForm((prev) => ({
      ...prev,
      doctorUserId: doctorId,
      departmentId: doc?.departmentId ? String(doc.departmentId) : prev.departmentId,
    }));
  };

  const handleBookSubmit = async (e) => {
    e.preventDefault();
    setBookError('');
    setSaving(true);
    try {
      const res = await receptionApi.createAppointment({
        ...bookForm,
        patientId: Number(bookForm.patientId),
        doctorUserId: Number(bookForm.doctorUserId),
        departmentId: Number(bookForm.departmentId),
      });
      setBanner(res.message);
      setBookModal(false);
      setDateFilter(bookForm.appointmentDate);
      loadAppointments();
    } catch (err) {
      setBookError(err.response?.data?.message || 'Failed to book appointment.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (id, status) => {
    try {
      const res = await receptionApi.updateAppointmentStatus(id, status);
      setBanner(res.message);
      loadAppointments();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update status.');
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    try {
      await receptionApi.rescheduleAppointment(reschedTarget.id, reschedForm);
      setBanner('Appointment rescheduled.');
      setReschedTarget(null);
      loadAppointments();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not reschedule.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointments & OPD Token Queue"
        subtitle="Schedule visits, check patients in with sequential doctor tokens, and manage reschedules."
        actions={
          <button
            type="button"
            onClick={() => {
              setBookError('');
              loadLookups();
              setBookModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Book Appointment
          </button>
        }
      />

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search UHID, patient name, or appointment code..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              All Dates
            </button>
          )}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="CHECKED_IN">Checked In</option>
          <option value="IN_CONSULTATION">In Consultation</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Code / Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Doctor &amp; Dept</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading appointments...
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    <CalendarClock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    No appointments found for the selected filter.
                  </td>
                </tr>
              ) : (
                appointments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-semibold text-slate-700">
                        {a.appointmentCode}
                      </div>
                      {a.tokenNumber && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-teal-600 text-white text-[11px] font-bold">
                          Token #{a.tokenNumber}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{a.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{a.uhid}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{a.doctorName}</div>
                      <div className="text-xs text-slate-500">{a.departmentName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div className="font-mono">{a.appointmentDate}</div>
                      <div>
                        {String(a.appointmentTime).slice(0, 5)} • {a.visitType}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_STYLES[a.status] || STATUS_STYLES.SCHEDULED
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {a.status === 'SCHEDULED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(a.id, 'CHECKED_IN')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Check In
                          </button>
                        )}
                        {(a.status === 'SCHEDULED' || a.status === 'CHECKED_IN') && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setReschedTarget(a);
                                setReschedForm({
                                  appointmentDate: a.appointmentDate,
                                  appointmentTime: String(a.appointmentTime).slice(0, 5),
                                });
                              }}
                              title="Reschedule"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusUpdate(a.id, 'CANCELLED')}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs text-rose-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Book Appointment Modal */}
      <Modal
        open={bookModal}
        onClose={() => setBookModal(false)}
        title="Book OPD / Follow-Up Appointment"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleBookSubmit} className="grid sm:grid-cols-2 gap-4">
          {bookError && (
            <div className="sm:col-span-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {bookError}
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
            <select
              required
              value={bookForm.patientId}
              onChange={(e) => {
                setBookError('');
                setBookForm({ ...bookForm, patientId: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.uhid}) — {p.phone}
                  {p.activeAdmission
                    ? ` [Admitted: ${p.activeAdmission.wardName} / Bed ${p.activeAdmission.bedNumber}]`
                    : ''}
                </option>
              ))}
            </select>
            {selectedPatientAdmission && (
              <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <strong>Appointment Unavailable:</strong> {selectedPatient?.fullName} is currently admitted to{' '}
                <strong>
                  {selectedPatientAdmission.wardName} — Bed {selectedPatientAdmission.bedNumber}
                </strong>{' '}
                ({selectedPatientAdmission.admissionCode}). Discharge the patient before booking a new OPD appointment.
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Doctor *</label>
            <select
              required
              value={bookForm.doctorUserId}
              onChange={(e) => handleDoctorChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.departmentName || 'General'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Department *</label>
            <select
              required
              value={bookForm.departmentId}
              onChange={(e) => setBookForm({ ...bookForm, departmentId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} (₹{dept.consultationFee})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
            <input
              type="date"
              required
              value={bookForm.appointmentDate}
              onChange={(e) => setBookForm({ ...bookForm, appointmentDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Time *</label>
            <input
              type="time"
              required
              value={bookForm.appointmentTime}
              onChange={(e) => setBookForm({ ...bookForm, appointmentTime: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Visit Type</label>
            <select
              value={bookForm.visitType}
              onChange={(e) => setBookForm({ ...bookForm, visitType: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="OPD">OPD Consultation</option>
              <option value="FOLLOW_UP">Follow-Up</option>
              <option value="EMERGENCY">Emergency</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
            <select
              value={bookForm.priority}
              onChange={(e) => setBookForm({ ...bookForm, priority: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="NORMAL">Normal</option>
              <option value="URGENT">Urgent</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Reason / Chief Complaint
            </label>
            <input
              type="text"
              value={bookForm.reason}
              onChange={(e) => setBookForm({ ...bookForm, reason: e.target.value })}
              placeholder="e.g. Fever & cough for 3 days"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={bookForm.autoCheckIn}
              onChange={(e) => setBookForm({ ...bookForm, autoCheckIn: e.target.checked })}
            />
            Check in immediately &amp; assign OPD queue token (walk-in)
          </label>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBookModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || Boolean(selectedPatientAdmission)}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Booking...' : 'Confirm Appointment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(reschedTarget)}
        onClose={() => setReschedTarget(null)}
        title={`Reschedule — ${reschedTarget?.appointmentCode || ''}`}
      >
        <form onSubmit={handleReschedule} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">New Date</label>
              <input
                type="date"
                required
                value={reschedForm.appointmentDate}
                onChange={(e) =>
                  setReschedForm({ ...reschedForm, appointmentDate: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">New Time</label>
              <input
                type="time"
                required
                value={reschedForm.appointmentTime}
                onChange={(e) =>
                  setReschedForm({ ...reschedForm, appointmentTime: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReschedTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Save Reschedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
