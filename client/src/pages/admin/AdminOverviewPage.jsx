import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BedDouble,
  Building2,
  CalendarClock,
  FlaskConical,
  IndianRupee,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { adminApi } from '../../api/adminApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';

export default function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    adminApi
      .getOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Failed to load hospital overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading hospital KPIs...</div>;
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  const { kpis, roleBreakdown, wardOccupancy, recentLogs } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hospital Control Center"
        subtitle="Real-time clinical capacity, staff roster, and administrative activity."
        actions={
          <>
            <Link
              to="/admin/staff"
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
            >
              Manage Staff
            </Link>
            <Link
              to="/admin/wards"
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              Wards &amp; Beds
            </Link>
          </>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Active Staff"
          value={kpis.activeStaff}
          subtitle={`${kpis.activeDoctors} active doctors • ${kpis.totalStaff} total staff`}
          icon={Stethoscope}
          tone="teal"
        />
        <StatCard
          title="Registered Patients"
          value={kpis.totalPatients}
          subtitle={`${kpis.todayAppointments} appointments today`}
          icon={Users}
          tone="sky"
        />
        <StatCard
          title="Bed Occupancy"
          value={`${kpis.occupiedBeds} / ${kpis.totalBeds}`}
          subtitle={`${kpis.availableBeds} available • ${kpis.unavailableBeds} maintenance/cleaning`}
          icon={BedDouble}
          tone="indigo"
        />
        <StatCard
          title="Today's Revenue"
          value={`₹${kpis.todayRevenue.toLocaleString('en-IN')}`}
          subtitle={`Total collected: ₹${kpis.totalCollected.toLocaleString('en-IN')}`}
          icon={IndianRupee}
          tone="emerald"
        />
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <StatCard
          title="Active Departments"
          value={kpis.activeDepartments}
          icon={Building2}
          tone="teal"
        />
        <StatCard
          title="Today's Completed OPD"
          value={`${kpis.completedToday} / ${kpis.todayAppointments}`}
          icon={CalendarClock}
          tone="sky"
        />
        <StatCard
          title="Pending Lab Orders"
          value={kpis.pendingLabs}
          icon={FlaskConical}
          tone="amber"
        />
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6">
          <h3 className="text-base font-bold text-slate-900 mb-4">Active Accounts by Role</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={roleBreakdown} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="roleCode"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Ward Capacity</h3>
            <Link to="/admin/wards" className="text-xs font-semibold text-teal-600 hover:underline">
              Configure
            </Link>
          </div>
          <div className="space-y-3">
            {wardOccupancy.map((w) => {
              const total = Number(w.totalBeds || 0);
              const occupied = Number(w.occupiedBeds || 0);
              const pct = total > 0 ? Math.round((occupied / total) * 100) : 0;
              return (
                <div key={w.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-800">
                    <span>{w.name}</span>
                    <span className="text-xs text-slate-500">
                      {w.availableBeds} / {total} free
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 mt-2 overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <ShieldCheck className="w-5 h-5 text-teal-600" />
            <h3>Recent Audit Trail</h3>
          </div>
          <Link to="/admin/audit-logs" className="text-xs font-semibold text-teal-600 hover:underline">
            View Full Log
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 pr-4">Time</th>
                <th className="py-2.5 pr-4">Actor</th>
                <th className="py-2.5 pr-4">Action</th>
                <th className="py-2.5">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-4 text-xs text-slate-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-800">
                    {log.actorName || 'System'}{' '}
                    {log.actorRole && (
                      <span className="text-[11px] text-slate-500">({log.actorRole})</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs">
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 text-xs text-slate-600">
                    {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                  </td>
                </tr>
              ))}
              {recentLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500 text-sm">
                    No audit activity recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
