import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  TestTube2,
} from 'lucide-react';
import { labApi } from '../../api/labApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';

const PRIORITY_STYLES = {
  STAT: 'bg-rose-50 text-rose-700 border-rose-200',
  URGENT: 'bg-amber-50 text-amber-700 border-amber-200',
  ROUTINE: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function LabOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await labApi.getOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleStatusUpdate = async (orderId, nextStatus) => {
    try {
      const res = await labApi.updateOrderStatus(orderId, nextStatus);
      setBanner(res.message);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadOverview();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update status.');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading laboratory queue...</div>;
  }

  const kpis = data?.kpis || {};
  const orders = data?.activeOrders || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Diagnostics Laboratory Overview"
        subtitle="Manage sample collection, process tests, and publish verified reports."
        actions={
          <>
            <Link
              to="/lab/orders"
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
            >
              All Lab Orders &amp; Results
            </Link>
            <Link
              to="/lab/catalog"
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              Test Catalog
            </Link>
          </>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Pending Collection"
          value={kpis.pendingCollection}
          subtitle={`${kpis.urgentPending} urgent / STAT`}
          icon={TestTube2}
          tone="amber"
        />
        <StatCard
          title="In Processing"
          value={kpis.inProcessing}
          icon={FlaskConical}
          tone="indigo"
        />
        <StatCard
          title="Completed Today"
          value={kpis.completedToday}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Abnormal Flags"
          value={kpis.abnormalCount}
          icon={AlertTriangle}
          tone="rose"
        />
      </div>

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <ClipboardList className="w-5 h-5 text-violet-600" />
            <h3>Active Lab Worklist</h3>
          </div>
          <Link to="/lab/orders" className="text-xs font-semibold text-teal-600 hover:underline">
            Open Full Queue
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Order / Priority</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Ordered Tests</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Workflow Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No pending lab orders right now.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-violet-700">{o.orderCode}</div>
                      <span
                        className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          PRIORITY_STYLES[o.priority] || PRIORITY_STYLES.ROUTINE
                        }`}
                      >
                        {o.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{o.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {o.uhid} • Dr. {o.orderedByName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {o.items.map((it) => it.name).join(', ')}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {o.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {o.status === 'ORDERED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(o.id, 'SAMPLE_COLLECTED')}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Collect Sample
                          </button>
                        )}
                        {o.status === 'SAMPLE_COLLECTED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusUpdate(o.id, 'IN_PROGRESS')}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Start Test
                          </button>
                        )}
                        <Link
                          to="/lab/orders"
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                        >
                          Enter Results
                        </Link>
                      </div>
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
