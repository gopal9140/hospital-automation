import { useCallback, useEffect, useState } from 'react';
import { Activity, Plus } from 'lucide-react';
import { ipdApi } from '../../api/ipdApi.js';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';

export default function NurseVitalsPage() {
  const [vitals, setVitals] = useState([]);
  const [patients, setPatients] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const [form, setForm] = useState({
    patientId: '',
    admissionId: '',
    temperatureC: '',
    bpSystolic: '',
    bpDiastolic: '',
    heartRate: '',
    respiratoryRate: '',
    spo2Percent: '',
    weightKg: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vitRes, ptsRes, ovRes] = await Promise.all([
        ipdApi.getVitals(),
        receptionApi.getPatients(),
        ipdApi.getOverview(),
      ]);
      setVitals(vitRes.vitals || []);
      const ptList = ptsRes.patients || [];
      setPatients(ptList);
      setAdmissions(ovRes.activeAdmissions || []);
      if (ptList.length > 0) {
        setForm((prev) => ({ ...prev, patientId: prev.patientId || String(ptList[0].id) }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBanner('');
    try {
      const matchingAdm = admissions.find((a) => String(a.patientId) === String(form.patientId));
      const res = await ipdApi.recordVitals({
        patientId: Number(form.patientId),
        admissionId: matchingAdm ? matchingAdm.id : null,
        temperatureC: form.temperatureC !== '' ? Number(form.temperatureC) : null,
        bpSystolic: form.bpSystolic !== '' ? Number(form.bpSystolic) : null,
        bpDiastolic: form.bpDiastolic !== '' ? Number(form.bpDiastolic) : null,
        heartRate: form.heartRate !== '' ? Number(form.heartRate) : null,
        respiratoryRate: form.respiratoryRate !== '' ? Number(form.respiratoryRate) : null,
        spo2Percent: form.spo2Percent !== '' ? Number(form.spo2Percent) : null,
        weightKg: form.weightKg !== '' ? Number(form.weightKg) : null,
        notes: form.notes || null,
      });
      setBanner(
        res.alerts?.length
          ? `${res.message} Alert sent to doctor: ${res.alerts.join(', ')}`
          : res.message
      );
      setForm((prev) => ({
        ...prev,
        temperatureC: '',
        bpSystolic: '',
        bpDiastolic: '',
        heartRate: '',
        respiratoryRate: '',
        spo2Percent: '',
        weightKg: '',
        notes: '',
      }));
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record vitals.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Vitals & Triage"
        subtitle="Record OPD triage or IPD bedside vitals. Critical readings automatically alert the attending doctor."
      />

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {banner}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4"
      >
        <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
          <Plus className="w-4 h-4 text-teal-600" />
          Record New Vitals Reading
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
            <select
              required
              value={form.patientId}
              onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.uhid})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Temp (°C)</label>
            <input
              type="number"
              step="0.1"
              placeholder="37.0"
              value={form.temperatureC}
              onChange={(e) => setForm({ ...form, temperatureC: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">SpO2 (%)</label>
            <input
              type="number"
              placeholder="98"
              value={form.spo2Percent}
              onChange={(e) => setForm({ ...form, spo2Percent: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              BP Systolic (mmHg)
            </label>
            <input
              type="number"
              placeholder="120"
              value={form.bpSystolic}
              onChange={(e) => setForm({ ...form, bpSystolic: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              BP Diastolic (mmHg)
            </label>
            <input
              type="number"
              placeholder="80"
              value={form.bpDiastolic}
              onChange={(e) => setForm({ ...form, bpDiastolic: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Heart Rate (bpm)
            </label>
            <input
              type="number"
              placeholder="76"
              value={form.heartRate}
              onChange={(e) => setForm({ ...form, heartRate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              placeholder="68.5"
              value={form.weightKg}
              onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-4 flex gap-3">
            <input
              type="text"
              placeholder="Nursing observations / triage notes..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
            >
              Save Vitals
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2 font-bold text-slate-900">
          <Activity className="w-5 h-5 text-teal-600" />
          <h3>Recent Vitals Readings</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">BP / HR</th>
                <th className="py-3 px-4">Temp / SpO2</th>
                <th className="py-3 px-4">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading vitals...
                  </td>
                </tr>
              ) : vitals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No vitals recorded yet.
                  </td>
                </tr>
              ) : (
                vitals.map((v) => {
                  const isAlert =
                    (v.spo2Percent && v.spo2Percent < 92) ||
                    (v.temperatureC && Number(v.temperatureC) >= 39) ||
                    (v.bpSystolic && v.bpSystolic >= 160);
                  return (
                    <tr key={v.id} className={isAlert ? 'bg-rose-50/40' : ''}>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(v.recordedAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{v.patientName}</div>
                        <div className="text-xs font-mono text-slate-500">{v.uhid}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        {v.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic} mmHg` : '—'} •{' '}
                        {v.heartRate ? `${v.heartRate} bpm` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        {v.temperatureC ? `${v.temperatureC}°C` : '—'} •{' '}
                        <span className={v.spo2Percent && v.spo2Percent < 92 ? 'text-rose-700 font-bold' : ''}>
                          {v.spo2Percent ? `SpO2 ${v.spo2Percent}%` : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{v.recordedBy}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
