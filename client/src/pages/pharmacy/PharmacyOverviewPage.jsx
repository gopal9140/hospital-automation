import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, IndianRupee, Pill } from 'lucide-react';
import { pharmacyApi } from '../../api/pharmacyApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';

export default function PharmacyOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    pharmacyApi
      .getOverview()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading pharmacy desk...</div>;
  }

  const kpis = data?.kpis || {};
  const pendingQueue = data?.pendingQueue || [];
  const lowStock = data?.lowStock || [];
  const expiringSoon = data?.expiringSoon || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pharmacy & Dispensing Desk"
        subtitle="Fulfill doctor e-prescriptions, monitor FEFO medicine batches, and track stock alerts."
        actions={
          <>
            <Link
              to="/pharmacy/prescriptions"
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
            >
              Dispense Queue
            </Link>
            <Link
              to="/pharmacy/inventory"
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              Inventory &amp; Batches
            </Link>
          </>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Pending Prescriptions"
          value={kpis.pendingPrescriptions}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Dispensed Today"
          value={kpis.dispensedTodayCount}
          subtitle={`${kpis.totalDispensed} total completed`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Today's Pharmacy Sales"
          value={`₹${Number(kpis.todayRevenue || 0).toLocaleString('en-IN')}`}
          icon={IndianRupee}
          tone="teal"
        />
        <StatCard
          title="Stock & Expiry Alerts"
          value={(kpis.lowStockCount || 0) + (kpis.expiringSoonCount || 0)}
          subtitle={`${kpis.lowStockCount} low stock • ${kpis.expiringSoonCount} expiring`}
          icon={AlertTriangle}
          tone="rose"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Pill className="w-5 h-5 text-emerald-600" />
              <h3>Pending E-Prescriptions</h3>
            </div>
            <Link
              to="/pharmacy/prescriptions"
              className="text-xs font-semibold text-teal-600 hover:underline"
            >
              Open Dispense Desk
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingQueue.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No pending prescriptions in the queue.
              </div>
            ) : (
              pendingQueue.map((rx) => (
                <div key={rx.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-teal-700">{rx.rxCode}</span>
                      <span className="font-semibold text-sm text-slate-900">{rx.patientName}</span>
                      <span className="text-xs text-slate-500">({rx.uhid})</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {rx.doctorName} • {rx.items.length} medicine(s) • {rx.status}
                    </div>
                  </div>
                  <Link
                    to="/pharmacy/prescriptions"
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold shrink-0"
                  >
                    Dispense
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            Inventory Alerts
          </h3>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase text-slate-500">Low Stock</div>
            {lowStock.length === 0 ? (
              <p className="text-xs text-slate-500">All medicines above reorder threshold.</p>
            ) : (
              lowStock.map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs flex justify-between"
                >
                  <span className="font-semibold text-rose-900">{m.name}</span>
                  <span className="font-mono text-rose-700">{m.stockAvailable} left</span>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-xs font-semibold uppercase text-slate-500">
              Expiring Within 90 Days
            </div>
            {expiringSoon.length === 0 ? (
              <p className="text-xs text-slate-500">No batches expiring within 90 days.</p>
            ) : (
              expiringSoon.map((b) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs flex justify-between"
                >
                  <div>
                    <div className="font-semibold text-amber-900">{b.medicineName}</div>
                    <div className="text-[11px] text-amber-700">Batch {b.batchNumber}</div>
                  </div>
                  <span className="font-mono text-amber-800">{b.expiryDate}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
