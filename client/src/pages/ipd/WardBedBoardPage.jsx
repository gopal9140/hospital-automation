import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRightLeft,
  BedDouble,
  CheckCircle2,
  LogOut,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { ipdApi } from '../../api/ipdApi.js';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';
import Modal from '../../components/Modal.jsx';

const BED_STYLES = {
  AVAILABLE: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  OCCUPIED: 'bg-rose-50 border-rose-200 text-rose-950',
  CLEANING: 'bg-amber-50 border-amber-200 text-amber-900',
  MAINTENANCE: 'bg-slate-100 border-slate-300 text-slate-700',
};

export default function WardBedBoardPage({ title = 'Ward & Bed Occupancy Board' }) {
  const { user } = useAuth();
  const isDoctor = user?.role === 'DOCTOR';
  const canViewCareLog = user?.role === 'NURSE' || isDoctor || user?.role === 'ADMIN';
  const canCleanBed = !isDoctor;
  const careLogBasePath = isDoctor ? '/doctor/admissions' : '/nurse/admissions';
  const vitalsPath = isDoctor ? '/doctor/vitals' : '/nurse/vitals';
  const [onlyMyPatients, setOnlyMyPatients] = useState(false);

  const [data, setData] = useState(null);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  // Admit modal
  const [admitModal, setAdmitModal] = useState(false);
  const [admitForm, setAdmitForm] = useState({
    patientId: '',
    doctorUserId: '',
    bedId: '',
    admissionReason: '',
  });
  const [admitError, setAdmitError] = useState('');

  // Transfer modal
  const [transferTarget, setTransferTarget] = useState(null);
  const [targetBedId, setTargetBedId] = useState('');

  // Discharge modal
  const [dischargeTarget, setDischargeTarget] = useState(null);
  const [dischargeSummary, setDischargeSummary] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, ptsRes, docRes] = await Promise.all([
        ipdApi.getOverview(),
        receptionApi.getPatients(),
        receptionApi.getDoctorsAndDepartments(),
      ]);
      setData(ovRes);
      const ptList = ptsRes.patients || [];
      const docList = docRes.doctors || [];
      setPatients(ptList);
      setDoctors(docList);

      const firstFreeBed = (ovRes.wards || [])
        .flatMap((w) => w.beds)
        .find((b) => b.status === 'AVAILABLE');

      setAdmitForm((prev) => ({
        ...prev,
        patientId: prev.patientId || (ptList[0] ? String(ptList[0].id) : ''),
        doctorUserId: prev.doctorUserId || (docList[0] ? String(docList[0].id) : ''),
        bedId: firstFreeBed ? String(firstFreeBed.id) : '',
      }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const availableBeds = (data?.wards || []).flatMap((w) =>
    w.beds
      .filter((b) => b.status === 'AVAILABLE')
      .map((b) => ({ id: b.id, label: `${w.name} — Bed ${b.bedNumber}` }))
  );

  const handleAdmit = async (e) => {
    e.preventDefault();
    setAdmitError('');
    try {
      const res = await ipdApi.admitPatient({
        patientId: Number(admitForm.patientId),
        doctorUserId: Number(admitForm.doctorUserId),
        bedId: Number(admitForm.bedId),
        admissionReason: admitForm.admissionReason,
      });
      setBanner(res.message);
      setAdmitModal(false);
      setAdmitForm((prev) => ({ ...prev, admissionReason: '' }));
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadAll();
    } catch (err) {
      setAdmitError(err.response?.data?.message || 'Could not admit patient.');
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    try {
      const res = await ipdApi.transferBed(transferTarget.admissionId, Number(targetBedId));
      setBanner(res.message);
      setTransferTarget(null);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Transfer failed.');
    }
  };

  const handleDischarge = async (e) => {
    e.preventDefault();
    try {
      const res = await ipdApi.dischargePatient(dischargeTarget.admissionId, dischargeSummary);
      setBanner(res.message);
      setDischargeTarget(null);
      setDischargeSummary('');
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Discharge failed.');
    }
  };

  const handleMarkAvailable = async (bedId) => {
    await ipdApi.updateBedStatus(bedId, 'AVAILABLE');
    loadAll();
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading IPD ward board...</div>;
  }

  const kpis = data?.kpis || {};
  const wards = data?.wards || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle="Manage inpatient admissions, live bed status, transfers, and discharges."
        actions={
          <>
            {isDoctor && (
              <button
                type="button"
                onClick={() => setOnlyMyPatients((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  onlyMyPatients
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {onlyMyPatients ? 'Showing: My Admitted Patients' : 'Showing: All Wards'}
              </button>
            )}
            {canViewCareLog && (
              <Link
                to={vitalsPath}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
              >
                <Activity className="w-4 h-4" />
                Record Vitals
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setAdmitError('');
                setAdmitModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Admit Patient
            </button>
          </>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Available Beds"
          value={kpis.availableBeds}
          subtitle={`Out of ${kpis.totalBeds} total beds`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Occupied / Active IPD"
          value={kpis.occupiedBeds}
          subtitle={`${kpis.activeAdmissions} admitted patients`}
          icon={BedDouble}
          tone="rose"
        />
        <StatCard
          title="Cleaning / Maintenance"
          value={(kpis.cleaningBeds || 0) + (kpis.maintenanceBeds || 0)}
          subtitle={`${kpis.cleaningBeds} cleaning • ${kpis.maintenanceBeds} maintenance`}
          icon={Sparkles}
          tone="amber"
        />
        <StatCard
          title="Vitals Recorded Today"
          value={kpis.vitalsToday}
          icon={Users}
          tone="teal"
        />
      </div>

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <div className="space-y-5">
        {wards.map((ward) => (
          <div key={ward.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {ward.name}{' '}
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 ml-2">
                    {ward.wardType}
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  {ward.floor || 'Ground Floor'} • Daily Rate: ₹
                  {Number(ward.dailyRate).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-xs font-semibold text-slate-600">
                {ward.beds.filter((b) => b.status === 'AVAILABLE').length} / {ward.beds.length}{' '}
                available
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {ward.beds
                .filter((bed) => {
                  if (!isDoctor || !onlyMyPatients) return true;
                  return (
                    bed.status === 'OCCUPIED' &&
                    (bed.doctorUserId === user?.id || bed.admittedByUserId === user?.id)
                  );
                })
                .map((bed) => {
                  const isMyPatient =
                    bed.doctorUserId === user?.id || bed.admittedByUserId === user?.id;
                  const canOpenThisCareLog =
                    canViewCareLog && (!isDoctor || isMyPatient);
                  return (
                <div
                  key={bed.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    BED_STYLES[bed.status] || BED_STYLES.AVAILABLE
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm flex items-center gap-1.5">
                      <BedDouble className="w-4 h-4" />
                      {bed.bedNumber}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/80 border border-current/15">
                      {bed.status}
                    </span>
                  </div>

                  {bed.status === 'OCCUPIED' ? (
                    <div className="space-y-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{bed.patientName}</div>
                        <div className="font-mono text-[11px] opacity-80">
                          {bed.uhid} • {bed.admissionCode}
                        </div>
                        <div className="text-[11px] mt-0.5">
                          Dr: {bed.doctorName}{' '}
                          {isDoctor && isMyPatient && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-teal-600 text-white text-[10px] font-semibold">
                              Your Patient
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {canOpenThisCareLog && (
                          <Link
                            to={`${careLogBasePath}/${bed.admissionId}`}
                            className="px-2.5 py-1 rounded-lg bg-white text-slate-800 border border-slate-300 font-semibold text-[11px] hover:bg-slate-50"
                          >
                            Care Log
                          </Link>
                        )}
                        {(!isDoctor || isMyPatient) && (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferTarget(bed);
                              setTargetBedId(availableBeds[0] ? String(availableBeds[0].id) : '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-slate-800 border border-slate-300 font-semibold text-[11px] hover:bg-slate-50 cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            Transfer
                          </button>
                        )}
                        {(!isDoctor || isMyPatient) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDischargeTarget(bed);
                              setDischargeSummary('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold text-[11px] hover:bg-rose-700 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            Discharge
                          </button>
                        )}
                      </div>
                    </div>
                  ) : bed.status === 'CLEANING' && canCleanBed ? (
                    <button
                      type="button"
                      onClick={() => handleMarkAvailable(bed.id)}
                      className="w-full py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                    >
                      Mark Clean &amp; Available
                    </button>
                  ) : (
                    <div className="text-xs opacity-75">
                      {bed.status === 'AVAILABLE' ? 'Ready for admission' : 'Unavailable'}
                    </div>
                  )}
                </div>
                  );
                })}
            </div>
          </div>
        ))}
      </div>

      {/* Admit Patient Modal */}
      <Modal open={admitModal} onClose={() => setAdmitModal(false)} title="Admit Patient to IPD Bed">
        <form onSubmit={handleAdmit} className="space-y-4">
          {admitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {admitError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
            <select
              required
              value={admitForm.patientId}
              onChange={(e) => setAdmitForm({ ...admitForm, patientId: e.target.value })}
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Attending Doctor *
            </label>
            <select
              required
              value={admitForm.doctorUserId}
              onChange={(e) => setAdmitForm({ ...admitForm, doctorUserId: e.target.value })}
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Available Bed *
            </label>
            <select
              required
              value={admitForm.bedId}
              onChange={(e) => setAdmitForm({ ...admitForm, bedId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {availableBeds.length === 0 ? (
                <option value="">No beds available</option>
              ) : (
                availableBeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Admission Reason / Diagnosis *
            </label>
            <textarea
              rows={2}
              required
              value={admitForm.admissionReason}
              onChange={(e) => setAdmitForm({ ...admitForm, admissionReason: e.target.value })}
              placeholder="e.g. Post-operative observation / High fever monitoring"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdmitModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={availableBeds.length === 0}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              Confirm Admission
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`Transfer Bed — ${transferTarget?.patientName || ''}`}
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div className="text-xs text-slate-600">
            Current Bed: <strong>{transferTarget?.bedNumber}</strong>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Target Bed *</label>
            <select
              required
              value={targetBedId}
              onChange={(e) => setTargetBedId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {availableBeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTransferTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold"
            >
              Confirm Transfer
            </button>
          </div>
        </form>
      </Modal>

      {/* Discharge Modal */}
      <Modal
        open={Boolean(dischargeTarget)}
        onClose={() => setDischargeTarget(null)}
        title={`Discharge Patient — ${dischargeTarget?.patientName || ''}`}
      >
        <form onSubmit={handleDischarge} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Discharge Summary &amp; Instructions
            </label>
            <textarea
              rows={3}
              value={dischargeSummary}
              onChange={(e) => setDischargeSummary(e.target.value)}
              placeholder="Summary of inpatient course, medications on discharge, follow-up date..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDischargeTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold"
            >
              Complete Discharge
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
