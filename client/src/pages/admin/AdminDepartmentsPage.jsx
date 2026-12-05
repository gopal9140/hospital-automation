import { useCallback, useEffect, useState } from 'react';
import { Building2, CalendarClock, Plus, Trash2 } from 'lucide-react';
import { adminApi } from '../../api/adminApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);

  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    description: '',
    consultationFee: '500',
  });
  const [deptError, setDeptError] = useState('');

  const [schedModalOpen, setSchedModalOpen] = useState(false);
  const [schedForm, setSchedForm] = useState({
    doctorUserId: '',
    dayOfWeek: '1',
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: '15',
    maxPatients: '24',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [deptsRes, docsRes, schedRes] = await Promise.all([
        adminApi.getDepartments(),
        adminApi.getUsers({ role: 'DOCTOR', status: 'ACTIVE' }),
        adminApi.getSchedules(),
      ]);
      setDepartments(deptsRes.departments || []);
      const docList = docsRes.users || [];
      setDoctors(docList);
      setSchedules(schedRes.schedules || []);
      if (docList.length > 0) {
        setSchedForm((prev) => ({
          ...prev,
          doctorUserId: prev.doctorUserId || String(docList[0].id),
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateDept = async (e) => {
    e.preventDefault();
    setDeptError('');
    try {
      await adminApi.createDepartment({
        ...deptForm,
        consultationFee: Number(deptForm.consultationFee || 500),
      });
      setDeptModalOpen(false);
      setDeptForm({ code: '', name: '', description: '', consultationFee: '500' });
      loadAll();
    } catch (err) {
      setDeptError(err.response?.data?.message || 'Failed to create department.');
    }
  };

  const handleToggleDept = async (dept) => {
    await adminApi.updateDepartment(dept.id, { isActive: !dept.isActive });
    loadAll();
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    await adminApi.saveSchedule({
      doctorUserId: Number(schedForm.doctorUserId),
      dayOfWeek: Number(schedForm.dayOfWeek),
      startTime: schedForm.startTime,
      endTime: schedForm.endTime,
      slotDurationMinutes: Number(schedForm.slotDurationMinutes),
      maxPatients: Number(schedForm.maxPatients),
    });
    setSchedModalOpen(false);
    loadAll();
  };

  const handleDeleteSchedule = async (id) => {
    await adminApi.deleteSchedule(id);
    loadAll();
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Departments & Doctor Duty Schedules"
        subtitle="Configure hospital clinical departments, base fees, and doctor OPD hours."
        actions={
          <>
            <button
              type="button"
              onClick={() => setDeptModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Department
            </button>
            <button
              type="button"
              onClick={() => setSchedModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              <CalendarClock className="w-4 h-4" />
              Add Doctor Slot
            </button>
          </>
        }
      />

      {/* Departments Grid */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <Building2 className="w-5 h-5 text-teal-600" />
          <h3>Clinical Departments</h3>
        </div>
        {loading ? (
          <div className="text-sm text-slate-500">Loading departments...</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((d) => (
              <div
                key={d.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {d.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleDept(d)}
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer ${
                        d.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {d.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                  <h4 className="font-bold text-slate-900 mt-3">{d.name}</h4>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                    {d.description || 'No description provided.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{d.staffCount} assigned staff</span>
                  <span className="font-semibold text-slate-900">
                    OPD Fee: ₹{Number(d.consultationFee).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Doctor Schedules Table */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <CalendarClock className="w-5 h-5 text-sky-600" />
          <h3>Doctor Weekly OPD Roster</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4">Doctor</th>
                <th className="py-2.5 px-4">Department</th>
                <th className="py-2.5 px-4">Day</th>
                <th className="py-2.5 px-4">Hours</th>
                <th className="py-2.5 px-4">Slot / Max</th>
                <th className="py-2.5 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{s.doctorName}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{s.departmentName || '—'}</td>
                  <td className="py-2.5 px-4 text-slate-700">{DAYS[s.dayOfWeek]}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                    {String(s.startTime).slice(0, 5)} – {String(s.endTime).slice(0, 5)}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    {s.slotDurationMinutes} min • max {s.maxPatients}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteSchedule(s.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete schedule slot"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {schedules.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500 text-sm">
                    No schedules configured.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* New Department Modal */}
      <Modal
        open={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title="Create Department"
      >
        <form onSubmit={handleCreateDept} className="space-y-4">
          {deptError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {deptError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Code *</label>
              <input
                type="text"
                required
                value={deptForm.code}
                onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                placeholder="NEURO"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                OPD Fee (₹) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={deptForm.consultationFee}
                onChange={(e) => setDeptForm({ ...deptForm, consultationFee: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
            <input
              type="text"
              required
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              placeholder="Neurology"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <textarea
              rows={2}
              value={deptForm.description}
              onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeptModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Schedule Modal */}
      <Modal
        open={schedModalOpen}
        onClose={() => setSchedModalOpen(false)}
        title="Add / Update Doctor Duty Slot"
      >
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Doctor *</label>
            <select
              required
              value={schedForm.doctorUserId}
              onChange={(e) => setSchedForm({ ...schedForm, doctorUserId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.fullName} ({doc.departmentName || 'General'})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Day</label>
              <select
                value={schedForm.dayOfWeek}
                onChange={(e) => setSchedForm({ ...schedForm, dayOfWeek: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {DAYS.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Start</label>
              <input
                type="time"
                required
                value={schedForm.startTime}
                onChange={(e) => setSchedForm({ ...schedForm, startTime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">End</label>
              <input
                type="time"
                required
                value={schedForm.endTime}
                onChange={(e) => setSchedForm({ ...schedForm, endTime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Slot Duration (min)
              </label>
              <input
                type="number"
                min="5"
                value={schedForm.slotDurationMinutes}
                onChange={(e) =>
                  setSchedForm({ ...schedForm, slotDurationMinutes: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Max Patients
              </label>
              <input
                type="number"
                min="1"
                value={schedForm.maxPatients}
                onChange={(e) => setSchedForm({ ...schedForm, maxPatients: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSchedModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Save Slot
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
