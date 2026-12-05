import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, ClipboardCheck, Pill } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { ipdApi } from '../../api/ipdApi.js';
import PageHeader from '../../components/PageHeader.jsx';

export default function NurseCareLogPage() {
  const { admissionId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isDoctor = user?.role === 'DOCTOR';
  const basePath = isDoctor ? '/doctor/admissions' : '/nurse/admissions';
  const backPath = isDoctor ? '/doctor/ipd' : '/nurse/beds';

  const [admissions, setAdmissions] = useState([]);
  const [careLog, setCareLog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  const [noteForm, setNoteForm] = useState({ shift: 'MORNING', note: '' });
  const [marForm, setMarForm] = useState({
    medicationName: '',
    dosage: '',
    route: 'ORAL',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const ovRes = await ipdApi.getOverview();
      let active = ovRes.activeAdmissions || [];
      if (isDoctor) {
        active = active.filter(
          (a) => a.doctorUserId === user?.id || a.admittedByUserId === user?.id
        );
      }
      setAdmissions(active);

      const chosenId = admissionId || (active[0] ? String(active[0].id) : null);
      if (chosenId) {
        const logRes = await ipdApi.getCareLog(chosenId);
        setCareLog(logRes);
      } else {
        setCareLog(null);
      }
    } catch (err) {
      setCareLog(null);
      setError(err.response?.data?.message || 'Unable to load admission care log.');
    } finally {
      setLoading(false);
    }
  }, [admissionId, isDoctor, user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!careLog) return;
    setError('');
    setBanner('');
    try {
      const res = await ipdApi.addNursingNote(careLog.admission.id, noteForm);
      setNoteForm((prev) => ({ ...prev, note: '' }));
      setBanner(res.message || 'Shift note saved.');
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save shift note.');
    }
  };

  const handleAddMar = async (e) => {
    e.preventDefault();
    if (!careLog) return;
    setError('');
    setBanner('');
    try {
      const res = await ipdApi.addMarEntry(careLog.admission.id, marForm);
      setMarForm({ medicationName: '', dosage: '', route: 'ORAL', notes: '' });
      setBanner(res.message || 'Medication dose logged.');
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not log medication dose.');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading IPD care log...</div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="IPD Ward Care Log, Vitals & MAR"
        subtitle={
          isDoctor
            ? 'Review nursing shift notes, bedside vitals, and administered medications for patients under your care.'
            : 'Track bedside nursing handoffs, vitals, and administered inpatient medications.'
        }
        actions={
          <div className="flex items-center gap-2">
            {admissions.length > 0 && (
              <select
                value={careLog?.admission?.id || ''}
                onChange={(e) => navigate(`${basePath}/${e.target.value}`)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {admissions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.patientName} ({a.wardName} — Bed {a.bedNumber})
                  </option>
                ))}
              </select>
            )}
            <Link
              to={backPath}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Back to Ward Board
            </Link>
          </div>
        }
      />

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {!careLog && !error ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          {isDoctor
            ? 'No active IPD admissions assigned to or admitted by you right now.'
            : 'No active IPD admissions right now. Admit a patient from the Ward & Bed Board first.'}
        </div>
      ) : (
        careLog && (
          <>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                    {careLog.admission.admissionCode}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">
                    {careLog.admission.patientName} ({careLog.admission.uhid})
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {careLog.admission.wardName} — Bed {careLog.admission.bedNumber} • Attending
                  Doctor: {careLog.admission.doctorName}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Admission Reason: {careLog.admission.admissionReason}
                </p>
              </div>
              {careLog.admission.allergies && (
                <span className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  Allergies: {careLog.admission.allergies}
                </span>
              )}
            </div>

            {/* Vitals History */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h4 className="font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-5 h-5 text-sky-600" />
                Ward Vitals History
              </h4>
              {careLog.vitals.length === 0 ? (
                <p className="text-xs text-slate-500">No vitals recorded yet for this admission.</p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {careLog.vitals.map((v) => (
                    <div
                      key={v.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs space-y-1"
                    >
                      <div className="flex justify-between text-slate-500">
                        <span>{new Date(v.recordedAt).toLocaleString()}</span>
                        <span>{v.recordedBy}</span>
                      </div>
                      <div className="font-mono font-semibold text-slate-900">
                        {v.bpSystolic ? `BP ${v.bpSystolic}/${v.bpDiastolic} ` : ''}
                        {v.heartRate ? `• HR ${v.heartRate} ` : ''}
                        {v.temperatureC ? `• ${v.temperatureC}°C ` : ''}
                        {v.spo2Percent ? `• SpO2 ${v.spo2Percent}%` : ''}
                      </div>
                      {v.notes && <div className="text-slate-600">{v.notes}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              {/* Shift Notes */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h4 className="font-bold text-slate-900 flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-teal-600" />
                  Shift &amp; Progress Notes
                </h4>
                <form onSubmit={handleAddNote} className="space-y-3">
                  <div className="flex gap-2">
                    <select
                      value={noteForm.shift}
                      onChange={(e) => setNoteForm({ ...noteForm, shift: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                    >
                      <option value="MORNING">Morning Shift</option>
                      <option value="EVENING">Evening Shift</option>
                      <option value="NIGHT">Night Shift</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={noteForm.note}
                      onChange={(e) => setNoteForm({ ...noteForm, note: e.target.value })}
                      placeholder="Clinical / nursing observation..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Add Note
                  </button>
                </form>

                <div className="space-y-2.5 max-h-80 overflow-y-auto pt-2">
                  {careLog.notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-semibold text-slate-700">
                        <span>
                          {n.shift} SHIFT • {n.nurseName}
                        </span>
                        <span className="text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-600">{n.note}</p>
                    </div>
                  ))}
                  {careLog.notes.length === 0 && (
                    <p className="text-xs text-slate-500">No shift notes recorded yet.</p>
                  )}
                </div>
              </div>

              {/* MAR */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h4 className="font-bold text-slate-900 flex items-center gap-2">
                  <Pill className="w-5 h-5 text-rose-600" />
                  Medication Administration Record (MAR)
                </h4>
                <form onSubmit={handleAddMar} className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Medication name *"
                    value={marForm.medicationName}
                    onChange={(e) => setMarForm({ ...marForm, medicationName: e.target.value })}
                    className="col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Dosage (e.g. 500mg) *"
                    value={marForm.dosage}
                    onChange={(e) => setMarForm({ ...marForm, dosage: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <select
                    value={marForm.route}
                    onChange={(e) => setMarForm({ ...marForm, route: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {['ORAL', 'IV', 'IM', 'SC', 'TOPICAL', 'INHALED'].map((r) => (
                      <option key={r} value={r}>
                        Route: {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Notes (optional)"
                    value={marForm.notes}
                    onChange={(e) => setMarForm({ ...marForm, notes: e.target.value })}
                    className="col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <button
                    type="submit"
                    className="col-span-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Log Administered Dose
                  </button>
                </form>

                <div className="space-y-2.5 max-h-80 overflow-y-auto pt-2">
                  {careLog.mar.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span>
                          {m.medicationName} ({m.dosage} • {m.route})
                        </span>
                        <span className="text-slate-400">
                          {new Date(m.administeredAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-slate-500">
                        Given by {m.nurseName}
                        {m.notes ? ` — ${m.notes}` : ''}
                      </div>
                    </div>
                  ))}
                  {careLog.mar.length === 0 && (
                    <p className="text-xs text-slate-500">No MAR doses logged yet.</p>
                  )}
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
