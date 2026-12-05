import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  Pill,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { doctorApi } from '../../api/doctorApi.js';
import { ipdApi } from '../../api/ipdApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

const EMPTY_RX_ROW = {
  medicineId: '',
  medicineName: '',
  dosage: '1 tab',
  frequency: '1-0-1 (After food)',
  durationDays: '5',
  quantityPrescribed: '10',
  instructions: '',
};

export default function DoctorConsultationPage() {
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [queue, setQueue] = useState([]);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [emr, setEmr] = useState(null);
  const [emrTab, setEmrTab] = useState('consultations');
  const [catalogs, setCatalogs] = useState({ medicines: [], labTests: [] });
  const [loading, setLoading] = useState(true);

  // Consultation form state
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [icdCode, setIcdCode] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [advice, setAdvice] = useState('');

  const [vitals, setVitals] = useState({
    temperatureC: '',
    bpSystolic: '',
    bpDiastolic: '',
    heartRate: '',
    spo2Percent: '',
    weightKg: '',
  });

  const [rxItems, setRxItems] = useState([]);
  const [prescriptionNotes, setPrescriptionNotes] = useState('');
  const [selectedLabIds, setSelectedLabIds] = useState([]);
  const [labPriority, setLabPriority] = useState('ROUTINE');
  const [labClinicalNotes, setLabClinicalNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resultBanner, setResultBanner] = useState(null);

  // Ward admission modal state
  const [admitModal, setAdmitModal] = useState(false);
  const [wards, setWards] = useState([]);
  const [admitLoadingBeds, setAdmitLoadingBeds] = useState(false);
  const [admitForm, setAdmitForm] = useState({
    wardId: '',
    bedId: '',
    admissionReason: '',
    completeAppointment: false,
  });
  const [admitSubmitting, setAdmitSubmitting] = useState(false);
  const [admitError, setAdmitError] = useState('');
  const [admissionBanner, setAdmissionBanner] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, catRes] = await Promise.all([
        doctorApi.getOverview(),
        doctorApi.getCatalogs(),
      ]);
      const q = ovRes.queue || [];
      setQueue(q);
      setCatalogs({
        medicines: catRes.medicines || [],
        labTests: catRes.labTests || [],
      });

      let chosen = null;
      if (appointmentId) {
        chosen = q.find((item) => String(item.id) === String(appointmentId)) || null;
      } else {
        chosen =
          q.find((item) => item.status === 'IN_CONSULTATION' || item.status === 'CHECKED_IN') ||
          q[0] ||
          null;
      }

      setSelectedAppt(chosen);
      if (chosen) {
        setChiefComplaint(chosen.reason || '');
        const emrRes = await doctorApi.getPatientEmr(chosen.patientId);
        setEmr(emrRes);
      } else {
        setEmr(null);
      }
    } finally {
      setLoading(false);
    }
  }, [appointmentId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSelectAppointment = (id) => {
    setResultBanner(null);
    setAdmissionBanner('');
    setError('');
    navigate(`/doctor/consultations/${id}`);
  };

  const openAdmitModal = async () => {
    if (!selectedAppt || !emr) return;
    setAdmitError('');
    setAdmitModal(true);
    setAdmitLoadingBeds(true);
    try {
      const ipdRes = await ipdApi.getOverview();
      const wardList = ipdRes.wards || [];
      setWards(wardList);

      const preferredWard =
        wardList.find((w) => (w.beds || []).some((b) => b.status === 'AVAILABLE')) ||
        wardList[0] ||
        null;
      const firstFreeBed =
        preferredWard?.beds?.find((b) => b.status === 'AVAILABLE') || null;

      setAdmitForm({
        wardId: preferredWard ? String(preferredWard.id) : '',
        bedId: firstFreeBed ? String(firstFreeBed.id) : '',
        admissionReason:
          diagnosis.trim() || chiefComplaint.trim() || selectedAppt.reason || '',
        completeAppointment: false,
      });
    } catch (err) {
      setAdmitError(err.response?.data?.message || 'Could not load wards and available beds.');
    } finally {
      setAdmitLoadingBeds(false);
    }
  };

  const handleWardChange = (wardId) => {
    const ward = wards.find((w) => String(w.id) === String(wardId));
    const firstFreeBed = ward?.beds?.find((b) => b.status === 'AVAILABLE') || null;
    setAdmitForm((prev) => ({
      ...prev,
      wardId,
      bedId: firstFreeBed ? String(firstFreeBed.id) : '',
    }));
  };

  const handleAdmitSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAppt || !emr) return;
    setAdmitError('');
    setAdmitSubmitting(true);
    try {
      const res = await ipdApi.admitPatient({
        patientId: emr.patient.id,
        doctorUserId: Number(selectedAppt.doctorUserId || user?.id),
        bedId: Number(admitForm.bedId),
        admissionReason: admitForm.admissionReason.trim(),
        appointmentId: selectedAppt.id,
        completeAppointment: Boolean(admitForm.completeAppointment),
      });

      setAdmissionBanner(res.message);
      setAdmitModal(false);

      const emrRes = await doctorApi.getPatientEmr(selectedAppt.patientId);
      setEmr(emrRes);

      if (admitForm.completeAppointment) {
        setSelectedAppt((prev) => (prev ? { ...prev, status: 'COMPLETED' } : prev));
        setQueue((prev) =>
          prev.map((q) => (q.id === selectedAppt.id ? { ...q, status: 'COMPLETED' } : q))
        );
      }

      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
    } catch (err) {
      setAdmitError(err.response?.data?.message || 'Could not admit patient to ward.');
    } finally {
      setAdmitSubmitting(false);
    }
  };

  const addRxRow = () => {
    const firstMed = catalogs.medicines[0];
    setRxItems((prev) => [
      ...prev,
      {
        ...EMPTY_RX_ROW,
        medicineId: firstMed ? String(firstMed.id) : '',
        medicineName: firstMed ? firstMed.name : '',
      },
    ]);
  };

  const updateRxRow = (idx, key, value) => {
    setRxItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (key === 'medicineId') {
          const med = catalogs.medicines.find((m) => String(m.id) === String(value));
          return {
            ...row,
            medicineId: value,
            medicineName: med ? med.name : row.medicineName,
          };
        }
        return { ...row, [key]: value };
      })
    );
  };

  const removeRxRow = (idx) => {
    setRxItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleLabTest = (testId) => {
    setSelectedLabIds((prev) =>
      prev.includes(testId) ? prev.filter((id) => id !== testId) : [...prev, testId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAppt) return;
    setError('');
    setSubmitting(true);
    try {
      const cleanedVitals = {
        temperatureC: vitals.temperatureC !== '' ? Number(vitals.temperatureC) : null,
        bpSystolic: vitals.bpSystolic !== '' ? Number(vitals.bpSystolic) : null,
        bpDiastolic: vitals.bpDiastolic !== '' ? Number(vitals.bpDiastolic) : null,
        heartRate: vitals.heartRate !== '' ? Number(vitals.heartRate) : null,
        spo2Percent: vitals.spo2Percent !== '' ? Number(vitals.spo2Percent) : null,
        weightKg: vitals.weightKg !== '' ? Number(vitals.weightKg) : null,
      };

      const res = await doctorApi.submitConsultation({
        appointmentId: selectedAppt.id,
        chiefComplaint,
        clinicalNotes: clinicalNotes || null,
        diagnosis,
        icdCode: icdCode || null,
        followUpDate: followUpDate || null,
        advice: advice || null,
        vitals: cleanedVitals,
        prescriptionItems: rxItems
          .filter((r) => r.medicineName.trim())
          .map((r) => ({
            medicineId: r.medicineId ? Number(r.medicineId) : null,
            medicineName: r.medicineName,
            dosage: r.dosage,
            frequency: r.frequency,
            durationDays: Number(r.durationDays || 5),
            quantityPrescribed: Number(r.quantityPrescribed || 1),
            instructions: r.instructions || null,
          })),
        prescriptionNotes: prescriptionNotes || null,
        labTestIds: selectedLabIds,
        labPriority,
        labClinicalNotes: labClinicalNotes || null,
      });

      setResultBanner(res);
      const emrRes = await doctorApi.getPatientEmr(selectedAppt.patientId);
      setEmr(emrRes);
      setRxItems([]);
      setSelectedLabIds([]);
      setSelectedAppt((prev) => (prev ? { ...prev, status: 'COMPLETED' } : prev));
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save consultation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading consultation workspace &amp; patient EMR...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consultation & Patient EMR"
        subtitle="Review medical history, record clinical findings, issue e-prescriptions, and order lab tests."
        actions={
          <div className="flex items-center gap-2">
            {queue.length > 0 && (
              <select
                value={selectedAppt?.id || ''}
                onChange={(e) => handleSelectAppointment(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {queue.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.tokenNumber ? `#${q.tokenNumber} ` : ''}
                    {q.patientName} ({q.status})
                  </option>
                ))}
              </select>
            )}
            <Link
              to="/doctor"
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
            >
              Back to Queue
            </Link>
          </div>
        }
      />

      {!selectedAppt || !emr ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="font-semibold text-slate-900">No active patient appointment selected</div>
          <p className="text-sm text-slate-500">
            Ask Reception to book &amp; check in a patient for today, then start consultation from your OPD queue.
          </p>
        </div>
      ) : (
        <>
          {/* Patient Summary Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 font-semibold">
                  {emr.patient.uhid}
                </span>
                <h3 className="text-lg font-bold text-slate-900">{emr.patient.fullName}</h3>
                <span className="text-xs text-slate-500">
                  {emr.patient.gender} • Blood: <strong>{emr.patient.bloodGroup}</strong>
                  {emr.patient.dateOfBirth ? ` • DOB: ${emr.patient.dateOfBirth}` : ''}
                </span>
              </div>
              {emr.patient.chronicConditions && (
                <p className="text-xs text-slate-600 mt-1">
                  Chronic Conditions: <strong>{emr.patient.chronicConditions}</strong>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {emr.patient.allergies && (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Allergies: {emr.patient.allergies}
                </div>
              )}

              {emr.activeAdmission ? (
                <Link
                  to="/ipd/beds"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold hover:bg-indigo-100"
                >
                  <BedDouble className="w-4 h-4 shrink-0" />
                  Admitted: {emr.activeAdmission.wardName} — Bed {emr.activeAdmission.bedNumber} (
                  {emr.activeAdmission.admissionCode})
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={openAdmitModal}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <BedDouble className="w-4 h-4 shrink-0" />
                  Admit to Ward
                </button>
              )}
            </div>
          </div>

          {admissionBanner && (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <BedDouble className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="text-sm font-semibold">{admissionBanner}</div>
              </div>
              <Link
                to="/ipd/beds"
                className="px-3.5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-semibold shrink-0"
              >
                Open Ward &amp; Bed Board
              </Link>
            </div>
          )}

          {resultBanner && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <div className="font-bold">{resultBanner.message}</div>
                  <div className="text-xs mt-0.5">
                    {resultBanner.rxCode && `Rx: ${resultBanner.rxCode} • `}
                    {resultBanner.labOrderCode && `Lab Order: ${resultBanner.labOrderCode} • `}
                    Notifications dispatched to Patient, Pharmacy &amp; Lab.
                  </div>
                </div>
              </div>
              <Link
                to="/doctor/prescriptions"
                className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold shrink-0"
              >
                Print E-Prescription
              </Link>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid xl:grid-cols-3 gap-6 items-start">
            {/* Left/Main Consultation Form */}
            <form
              onSubmit={handleSubmit}
              className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-6"
            >
              {selectedAppt.status === 'COMPLETED' && !resultBanner && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  This appointment is already completed. View the recorded consultation in the EMR Timeline panel.
                </div>
              )}

              {/* Quick Vitals */}
              <div>
                <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  Vitals (Optional)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Temp (°C)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="37.0"
                      value={vitals.temperatureC}
                      onChange={(e) => setVitals({ ...vitals, temperatureC: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      BP Systolic
                    </label>
                    <input
                      type="number"
                      placeholder="120"
                      value={vitals.bpSystolic}
                      onChange={(e) => setVitals({ ...vitals, bpSystolic: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      BP Diastolic
                    </label>
                    <input
                      type="number"
                      placeholder="80"
                      value={vitals.bpDiastolic}
                      onChange={(e) => setVitals({ ...vitals, bpDiastolic: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Pulse (bpm)
                    </label>
                    <input
                      type="number"
                      placeholder="76"
                      value={vitals.heartRate}
                      onChange={(e) => setVitals({ ...vitals, heartRate: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      SpO2 (%)
                    </label>
                    <input
                      type="number"
                      placeholder="98"
                      value={vitals.spo2Percent}
                      onChange={(e) => setVitals({ ...vitals, spo2Percent: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="68.5"
                      value={vitals.weightKg}
                      onChange={(e) => setVitals({ ...vitals, weightKg: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Clinical Findings */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Chief Complaint *
                  </label>
                  <input
                    type="text"
                    required
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="Patient symptoms & duration"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Diagnosis *
                  </label>
                  <input
                    type="text"
                    required
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Viral Upper Respiratory Infection"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ICD-10 Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={icdCode}
                    onChange={(e) => setIcdCode(e.target.value)}
                    placeholder="e.g. J06.9"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Clinical Examination Notes
                  </label>
                  <textarea
                    rows={2}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="Physical exam findings, observations..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medical Advice / Diet
                  </label>
                  <input
                    type="text"
                    value={advice}
                    onChange={(e) => setAdvice(e.target.value)}
                    placeholder="Rest, hydration, avoid cold beverages..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              {/* E-Prescription Builder */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-emerald-600" />
                    E-Prescription ({rxItems.length} medicine{rxItems.length === 1 ? '' : 's'})
                  </h4>
                  <button
                    type="button"
                    onClick={addRxRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Medicine
                  </button>
                </div>

                {rxItems.map((row, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        Medicine #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRxRow(idx)}
                        title="Remove medicine"
                        className="inline-flex items-center gap-1 px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-12 gap-2.5 items-start">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Medicine Name *
                        </label>
                        <select
                          value={row.medicineId}
                          onChange={(e) => updateRxRow(idx, 'medicineId', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="">Custom Medicine (Type Name)</option>
                          {catalogs.medicines.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} [{m.category}] — ₹{m.unitPrice} (Stock: {m.stockAvailable})
                            </option>
                          ))}
                        </select>
                        {!row.medicineId && (
                          <input
                            type="text"
                            required
                            placeholder="Type medicine name"
                            value={row.medicineName}
                            onChange={(e) => updateRxRow(idx, 'medicineName', e.target.value)}
                            className="w-full mt-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                          />
                        )}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Dose per Intake *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 1 tab"
                          value={row.dosage}
                          onChange={(e) => updateRxRow(idx, 'dosage', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Frequency / Timing *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. 1-0-1 (After food)"
                          value={row.frequency}
                          onChange={(e) => updateRxRow(idx, 'frequency', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Days *
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          placeholder="5"
                          value={row.durationDays}
                          onChange={(e) => updateRxRow(idx, 'durationDays', e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                          title="Number of days to take this medicine"
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Total Qty *
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          placeholder="10"
                          value={row.quantityPrescribed}
                          onChange={(e) => updateRxRow(idx, 'quantityPrescribed', e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                          title="Total tablets/units for Pharmacy to issue"
                        />
                      </div>

                      <div className="sm:col-span-12">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Special Instructions (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Take with warm water after meals"
                          value={row.instructions}
                          onChange={(e) => updateRxRow(idx, 'instructions', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}

                {rxItems.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Notes for Pharmacist (Optional)
                    </label>
                    <input
                      type="text"
                      value={prescriptionNotes}
                      onChange={(e) => setPrescriptionNotes(e.target.value)}
                      placeholder="Any overall instructions for the pharmacy..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Lab Orders */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-violet-600" />
                    Order Diagnostic Lab Tests ({selectedLabIds.length} selected)
                  </h4>
                  <select
                    value={labPriority}
                    onChange={(e) => setLabPriority(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="ROUTINE">Priority: Routine</option>
                    <option value="URGENT">Priority: Urgent</option>
                    <option value="STAT">Priority: STAT</option>
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                  {catalogs.labTests.map((t) => {
                    const checked = selectedLabIds.includes(t.id);
                    return (
                      <label
                        key={t.id}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                          checked
                            ? 'bg-violet-50 border-violet-300 text-violet-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLabTest(t.id)}
                          />
                          <span className="font-semibold">{t.name}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">₹{t.price}</span>
                      </label>
                    );
                  })}
                </div>

                {selectedLabIds.length > 0 && (
                  <input
                    type="text"
                    value={labClinicalNotes}
                    onChange={(e) => setLabClinicalNotes(e.target.value)}
                    placeholder="Lab clinical notes / fasting requirement..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                {!emr.activeAdmission && (
                  <button
                    type="button"
                    onClick={openAdmitModal}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-semibold cursor-pointer"
                  >
                    <BedDouble className="w-4 h-4" />
                    Admit to Ward
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting || selectedAppt.status === 'COMPLETED'}
                  className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting ? 'Saving Consultation...' : 'Complete & Issue Orders'}
                </button>
              </div>
            </form>

            {/* Right EMR Timeline Panel */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h4 className="font-bold text-slate-900">Patient EMR History</h4>
              <div className="flex gap-1.5 flex-wrap">
                {[
                  ['consultations', `Visits (${emr.consultations.length})`],
                  ['vitals', `Vitals (${emr.vitals.length})`],
                  ['prescriptions', `Rx (${emr.prescriptions.length})`],
                  ['labs', `Labs (${emr.labOrders.length})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEmrTab(key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      emrTab === key
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1 text-xs">
                {emrTab === 'consultations' &&
                  (emr.consultations.length === 0 ? (
                    <p className="text-slate-500">No prior consultations recorded.</p>
                  ) : (
                    emr.consultations.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl border border-slate-200 space-y-1">
                        <div className="font-semibold text-slate-900">{c.diagnosis}</div>
                        <div className="text-slate-500">
                          {c.doctorName} • {new Date(c.createdAt).toLocaleDateString()}
                        </div>
                        <div className="text-slate-600">CC: {c.chiefComplaint}</div>
                        {c.advice && <div className="text-teal-700">Advice: {c.advice}</div>}
                      </div>
                    ))
                  ))}

                {emrTab === 'vitals' &&
                  (emr.vitals.length === 0 ? (
                    <p className="text-slate-500">No vitals recorded yet.</p>
                  ) : (
                    emr.vitals.map((v) => (
                      <div key={v.id} className="p-3 rounded-xl border border-slate-200 space-y-1">
                        <div className="text-slate-500">
                          {new Date(v.recordedAt).toLocaleString()} ({v.recordedBy})
                        </div>
                        <div className="font-mono text-slate-800">
                          {v.bpSystolic ? `BP ${v.bpSystolic}/${v.bpDiastolic} ` : ''}
                          {v.heartRate ? `• HR ${v.heartRate} ` : ''}
                          {v.temperatureC ? `• ${v.temperatureC}°C ` : ''}
                          {v.spo2Percent ? `• SpO2 ${v.spo2Percent}%` : ''}
                        </div>
                      </div>
                    ))
                  ))}

                {emrTab === 'prescriptions' &&
                  (emr.prescriptions.length === 0 ? (
                    <p className="text-slate-500">No prior prescriptions.</p>
                  ) : (
                    emr.prescriptions.map((rx) => (
                      <div key={rx.id} className="p-3 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span className="font-mono text-teal-700">{rx.rxCode}</span>
                          <span>{rx.status}</span>
                        </div>
                        <ul className="list-disc pl-4 text-slate-600">
                          {rx.items.map((it) => (
                            <li key={it.id}>
                              {it.medicineName} — {it.dosage}, {it.frequency} ({it.durationDays}d)
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  ))}

                {emrTab === 'labs' &&
                  (emr.labOrders.length === 0 ? (
                    <p className="text-slate-500">No prior lab orders.</p>
                  ) : (
                    emr.labOrders.map((lo) => (
                      <div key={lo.id} className="p-3 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span className="font-mono text-violet-700">{lo.orderCode}</span>
                          <span>{lo.status}</span>
                        </div>
                        <ul className="list-disc pl-4 text-slate-600">
                          {lo.items.map((it) => (
                            <li key={it.id}>
                              {it.name}
                              {it.resultValue ? `: ${it.resultValue} ${it.unit || ''}` : ' (Pending)'}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  ))}
              </div>
            </div>
          </div>

          <Modal
            open={admitModal}
            onClose={() => setAdmitModal(false)}
            title="Admit Patient to Ward / Bed"
          >
            <form onSubmit={handleAdmitSubmit} className="space-y-4">
              {admitError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
                  {admitError}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div>
                  Patient:{' '}
                  <strong>
                    {emr.patient.fullName} ({emr.patient.uhid})
                  </strong>
                </div>
                <div>
                  Attending Doctor: <strong>{selectedAppt.doctorName || user?.fullName}</strong>
                </div>
              </div>

              {admitLoadingBeds ? (
                <div className="py-6 text-center text-sm text-slate-500">
                  Loading hospital wards and available beds...
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Select Ward *
                    </label>
                    <select
                      required
                      value={admitForm.wardId}
                      onChange={(e) => handleWardChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {wards.length === 0 ? (
                        <option value="">No active wards configured</option>
                      ) : (
                        wards.map((w) => {
                          const freeCount = (w.beds || []).filter(
                            (b) => b.status === 'AVAILABLE'
                          ).length;
                          return (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.wardType} • Floor {w.floor} • ₹{w.dailyRate}/day) —{' '}
                              {freeCount} bed{freeCount === 1 ? '' : 's'} free
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Available Bed *
                    </label>
                    {(() => {
                      const selectedWard = wards.find(
                        (w) => String(w.id) === String(admitForm.wardId)
                      );
                      const freeBeds = (selectedWard?.beds || []).filter(
                        (b) => b.status === 'AVAILABLE'
                      );
                      return (
                        <select
                          required
                          value={admitForm.bedId}
                          onChange={(e) =>
                            setAdmitForm((prev) => ({ ...prev, bedId: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                        >
                          {freeBeds.length === 0 ? (
                            <option value="">No available beds in this ward</option>
                          ) : (
                            freeBeds.map((b) => (
                              <option key={b.id} value={b.id}>
                                Bed {b.bedNumber}
                              </option>
                            ))
                          )}
                        </select>
                      );
                    })()}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Admission Reason / Diagnosis *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={admitForm.admissionReason}
                      onChange={(e) =>
                        setAdmitForm((prev) => ({ ...prev, admissionReason: e.target.value }))
                      }
                      placeholder="e.g. Severe dehydration / IV observation"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  {selectedAppt.status !== 'COMPLETED' && (
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={admitForm.completeAppointment}
                        onChange={(e) =>
                          setAdmitForm((prev) => ({
                            ...prev,
                            completeAppointment: e.target.checked,
                          }))
                        }
                        className="mt-0.5"
                      />
                      <span>
                        <strong className="block">
                          Mark current OPD visit as Completed
                        </strong>
                        <span className="text-slate-500">
                          Leave unchecked if you still want to finish writing diagnosis,
                          medicines, or lab tests on this page.
                        </span>
                      </span>
                    </label>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setAdmitModal(false)}
                      className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={admitSubmitting || !admitForm.bedId}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                    >
                      {admitSubmitting ? 'Admitting...' : 'Confirm Ward Admission'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </Modal>
        </>
      )}
    </div>
  );
}
