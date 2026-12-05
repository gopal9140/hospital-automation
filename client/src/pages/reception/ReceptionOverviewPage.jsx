import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BedDouble,
  CalendarClock,
  CheckCircle2,
  Clock,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';

const STATUS_STYLES = {
  SCHEDULED: 'bg-sky-50 text-sky-700 border-sky-200',
  CHECKED_IN: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_CONSULTATION: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  NO_SHOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function ReceptionOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await receptionApi.getOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleStatusChange = async (apptId, status) => {
    try {
      const res = await receptionApi.updateAppointmentStatus(apptId, status);
      setMessage(res.message || 'Status updated.');
      loadOverview();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update status.');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading front desk...</div>;
  }

  const kpis = data?.kpis || {};
  const queue = data?.todayQueue || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Front Desk & OPD Token Queue"
        subtitle="Manage today's arrivals, issue queue tokens, and register walk-in patients."
        actions={
          <>
            <Link
              to="/reception/patients"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
            >
              <UserPlus className="w-4 h-4" />
              Register Patient
            </Link>
            <Link
              to="/reception/appointments"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              <CalendarClock className="w-4 h-4" />
              Book Appointment
            </Link>
          </>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Registered Patients" value={kpis.totalPatients} icon={Users} tone="teal" />
        <StatCard
          title="Today's Appointments"
          value={kpis.totalToday}
          subtitle={`${kpis.scheduled} scheduled • ${kpis.completed} completed`}
          icon={CalendarClock}
          tone="sky"
        />
        <StatCard
          title="Waiting / In Consultation"
          value={`${kpis.waiting} / ${kpis.inConsultation}`}
          subtitle="Checked-in vs active consultations"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Available IPD Beds"
          value={kpis.availableBeds}
          icon={BedDouble}
          tone="emerald"
        />
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <UserCheck className="w-5 h-5 text-teal-600" />
            <h3>Today&apos;s Live OPD Queue</h3>
          </div>
          <Link
            to="/reception/appointments"
            className="text-xs font-semibold text-teal-600 hover:underline"
          >
            All Appointments
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Doctor &amp; Dept</th>
                <th className="py-3 px-4">Time / Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Desk Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No appointments scheduled for today yet. Book one from Appointments &amp; Queue.
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      {item.tokenNumber ? (
                        <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-teal-600 text-white font-bold text-sm">
                          #{item.tokenNumber}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 font-mono">Pending</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{item.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {item.uhid} • {item.patientPhone}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{item.doctorName}</div>
                      <div className="text-xs text-slate-500">{item.departmentName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div className="font-mono">{String(item.appointmentTime).slice(0, 5)}</div>
                      <div>{item.visitType}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_STYLES[item.status] || STATUS_STYLES.SCHEDULED
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {item.status === 'SCHEDULED' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'CHECKED_IN')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Check In
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'NO_SHOW')}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs text-slate-600 cursor-pointer"
                          >
                            No-Show
                          </button>
                        </div>
                      )}
                      {item.status === 'CHECKED_IN' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(item.id, 'CANCELLED')}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs text-rose-600 cursor-pointer"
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
    </div>
  );
}
