import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Play,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { doctorApi } from '../../api/doctorApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';

const STATUS_BADGE = {
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  CHECKED_IN: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_CONSULTATION: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function DoctorOverviewPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [callingNext, setCallingNext] = useState(false);
  const [queueMsg, setQueueMsg] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await doctorApi.getOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleStartConsult = async (appt) => {
    try {
      await doctorApi.startConsultation(appt.id);
      navigate(`/doctor/consultations/${appt.id}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Could not start consultation.');
    }
  };

  const handleCallNext = async (completeCurrent = false) => {
    setCallingNext(true);
    setQueueMsg('');
    try {
      const res = await doctorApi.callNextPatient(completeCurrent);
      setQueueMsg(res.message);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      await loadOverview();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not call next patient.');
    } finally {
      setCallingNext(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading OPD queue...</div>;
  }

  const kpis = data?.kpis || {};
  const queue = data?.queue || [];
  const currentInCabin = queue.find((q) => q.status === 'IN_CONSULTATION') || null;
  const nextWaiting = queue.find((q) => q.status === 'CHECKED_IN') || null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctor OPD Queue & Clinical Desk"
        subtitle="Call checked-in patients, inspect EMR history, and issue prescriptions & lab orders."
        actions={
          <Link
            to="/doctor/prescriptions"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
          >
            <FileText className="w-4 h-4" />
            Issued E-Prescriptions
          </Link>
        }
      />

      {/* Doctor Cabin Queue Control */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-teal-900 rounded-2xl p-6 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-sm">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-300">
            <BellRing className="w-4 h-4" />
            Cabin Queue Control
          </div>
          {currentInCabin ? (
            <div>
              <div className="text-lg font-bold">
                Currently in Cabin:{' '}
                {currentInCabin.tokenNumber ? `Token #${currentInCabin.tokenNumber} — ` : ''}
                {currentInCabin.patientName}
              </div>
              <div className="text-xs text-slate-300">
                {currentInCabin.uhid} • {currentInCabin.reason || 'OPD Consultation'}
              </div>
            </div>
          ) : (
            <div>
              <div className="text-lg font-bold">Cabin is Ready for Next Patient</div>
              <div className="text-xs text-slate-300">
                {nextWaiting
                  ? `Up next: ${nextWaiting.tokenNumber ? `Token #${nextWaiting.tokenNumber} — ` : ''}${nextWaiting.patientName}`
                  : 'No checked-in patients waiting right now.'}
              </div>
            </div>
          )}
          {queueMsg && <div className="text-xs text-emerald-300 font-medium pt-1">{queueMsg}</div>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {currentInCabin && (
            <Link
              to={`/doctor/consultations/${currentInCabin.id}`}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold"
            >
              Open Active Consult
            </Link>
          )}
          {nextWaiting && !currentInCabin && (
            <button
              type="button"
              disabled={callingNext}
              onClick={() => handleCallNext(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-sm font-bold cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              {callingNext
                ? 'Calling...'
                : `Allow Next Patient Into Cabin (${nextWaiting.tokenNumber ? `#${nextWaiting.tokenNumber}` : nextWaiting.patientName})`}
            </button>
          )}
          {nextWaiting && currentInCabin && (
            <button
              type="button"
              disabled={callingNext}
              onClick={() => handleCallNext(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              {callingNext
                ? 'Calling...'
                : `Close Current & Call Next (#${nextWaiting.tokenNumber || 'Next'})`}
            </button>
          )}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Waiting in Queue"
          value={kpis.waiting}
          subtitle={`${kpis.scheduled} scheduled later today`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="In Consultation"
          value={kpis.inConsultation}
          icon={Stethoscope}
          tone="indigo"
        />
        <StatCard
          title="Completed Today"
          value={kpis.completedToday}
          subtitle={`${kpis.totalToday} total appointments today`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Total Consultations"
          value={kpis.totalConsultations}
          subtitle={`${kpis.totalPrescriptions} e-prescriptions issued`}
          icon={ClipboardList}
          tone="teal"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Activity className="w-5 h-5 text-teal-600" />
            <h3>Today&apos;s Patient Queue</h3>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
          >
            Refresh Queue
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient &amp; Alerts</th>
                <th className="py-3 px-4">Reason / Type</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No appointments on your queue for today.
                  </td>
                </tr>
              ) : (
                queue.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      {appt.tokenNumber ? (
                        <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-teal-600 text-white font-bold text-sm">
                          #{appt.tokenNumber}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 font-mono">Not Checked In</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{appt.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {appt.uhid} • {appt.gender} • {appt.bloodGroup}
                      </div>
                      {appt.allergies && (
                        <div className="text-[11px] font-semibold text-rose-600 mt-0.5">
                          Allergy: {appt.allergies}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">{appt.reason || 'General OPD'}</div>
                      <div>
                        {appt.visitType} • {appt.priority}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {String(appt.appointmentTime).slice(0, 5)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_BADGE[appt.status] || STATUS_BADGE.SCHEDULED
                        }`}
                      >
                        {appt.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {appt.status === 'COMPLETED' ? (
                        <Link
                          to={`/doctor/consultations/${appt.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                        >
                          View EMR
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartConsult(appt)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {appt.status === 'IN_CONSULTATION' ? 'Resume Consult' : 'Start Consult'}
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
    </div>
  );
}
