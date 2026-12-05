import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CreditCard, IndianRupee, Receipt } from 'lucide-react';
import { billingApi } from '../../api/billingApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import StatCard from '../../components/StatCard.jsx';

export default function BillingOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    billingApi
      .getOverview()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading billing overview...</div>;
  }

  const kpis = data?.kpis || {};
  const methods = data?.methodBreakdown || [];
  const recent = data?.recentInvoices || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts & Billing Overview"
        subtitle="Track hospital collections across OPD, IPD, Laboratory & Pharmacy, and settle patient dues."
        actions={
          <Link
            to="/billing/invoices"
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            Invoices &amp; Receipts
          </Link>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Today's Collections"
          value={`₹${Number(kpis.todayCollection || 0).toLocaleString('en-IN')}`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          title="Total Collected"
          value={`₹${Number(kpis.totalCollected || 0).toLocaleString('en-IN')}`}
          icon={CreditCard}
          tone="teal"
        />
        <StatCard
          title="Outstanding Dues"
          value={`₹${Number(kpis.pendingDues || 0).toLocaleString('en-IN')}`}
          subtitle={`${kpis.unpaidInvoicesCount} unpaid / partial invoices`}
          icon={AlertCircle}
          tone="rose"
        />
        <StatCard
          title="Total Invoices"
          value={kpis.totalInvoices}
          icon={Receipt}
          tone="sky"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Recent Invoices</h3>
            <Link
              to="/billing/invoices"
              className="text-xs font-semibold text-teal-600 hover:underline"
            >
              Manage All Invoices
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recent.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No invoices created yet.
              </div>
            ) : (
              recent.map((inv) => (
                <div key={inv.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-mono text-xs font-bold text-teal-700">
                      {inv.invoiceNumber}
                    </div>
                    <div className="font-semibold text-slate-900">{inv.patientName}</div>
                    <div className="text-xs text-slate-500">{inv.uhid}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900">
                      ₹{Number(inv.totalAmount).toLocaleString('en-IN')}
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {inv.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h3 className="font-bold text-slate-900">Collections by Payment Mode</h3>
          {methods.length === 0 ? (
            <p className="text-xs text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {methods.map((m) => (
                <div
                  key={m.method}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex justify-between items-center text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-800">{m.method}</div>
                    <div className="text-slate-500">{m.count} transaction(s)</div>
                  </div>
                  <div className="font-bold text-sm text-emerald-700">
                    ₹{Number(m.total).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
