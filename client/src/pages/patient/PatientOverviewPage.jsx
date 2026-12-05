import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CalendarClock, FileText, FlaskConical, IndianRupee } from 'lucide-react';
import { patientPortalApi } from '../../api/patientPortalApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';
import LiveQueueTracker from '../../components/LiveQueueTracker.jsx';

export default function PatientOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    patientPortalApi
      .getOverview()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading your health home...</div>;
  }

  const { patient, upcomingAppointments = [], latestVitals, stats = {} } = data || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hello, ${patient?.fullName || 'Patient'}`}
        subtitle={`UHID: ${patient?.uhid || '—'} • Blood Group: ${patient?.bloodGroup || '—'}`}
        actions={
          <Link
            to="/patient/appointments"
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            Book Appointment
          </Link>
        }
      />

      <LiveQueueTracker />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Upcoming Visits"
          value={stats.upcomingCount}
          icon={CalendarClock}
          tone="sky"
        />
        <StatCard
          title="Prescriptions"
          value={stats.prescriptionsCount}
          icon={FileText}
          tone="teal"
        />
        <StatCard
          title="Lab Reports"
          value={stats.labOrdersCount}
          icon={FlaskConical}
          tone="indigo"
        />
        <StatCard
          title="Pending Balance"
          value={`₹${Number(stats.pendingBalance || 0).toLocaleString('en-IN')}`}
          icon={IndianRupee}
          tone="amber"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Upcoming Appointments &amp; Tokens</h3>
            <Link
              to="/patient/appointments"
              className="text-xs font-semibold text-teal-600 hover:underline"
            >
              View All
            </Link>
          </div>
          {upcomingAppointments.length === 0 ? (
            <p className="text-sm text-slate-500">
              No upcoming appointments scheduled. Click &ldquo;Book Appointment&rdquo; to schedule a visit.
            </p>
          ) : (
            <div className="space-y-3">
              {upcomingAppointments.map((a) => (
                <div
                  key={a.id}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold text-slate-900 text-sm">
                      {a.doctorName} ({a.departmentName})
                    </div>
                    <div className="text-xs text-slate-500">
                      {a.appointmentDate} at {String(a.appointmentTime).slice(0, 5)} •{' '}
                      {a.appointmentCode}
                    </div>
                  </div>
                  <div className="text-right">
                    {a.tokenNumber && (
                      <div className="text-xs font-bold text-teal-700">Token #{a.tokenNumber}</div>
                    )}
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {a.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-rose-600" />
            Latest Vitals
          </h3>
          {!latestVitals ? (
            <p className="text-xs text-slate-500">No vitals recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between">
                <span>Blood Pressure</span>
                <strong>
                  {latestVitals.bpSystolic
                    ? `${latestVitals.bpSystolic}/${latestVitals.bpDiastolic} mmHg`
                    : '—'}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between">
                <span>Heart Rate / SpO2</span>
                <strong>
                  {latestVitals.heartRate || '—'} bpm • {latestVitals.spo2Percent || '—'}%
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between">
                <span>Temperature / Weight</span>
                <strong>
                  {latestVitals.temperatureC || '—'}°C • {latestVitals.weightKg || '—'} kg
                </strong>
              </div>
            </div>
          )}

          {patient?.allergies && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              <strong>Recorded Allergies:</strong> {patient.allergies}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
