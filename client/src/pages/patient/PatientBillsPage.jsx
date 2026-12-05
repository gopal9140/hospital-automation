import { useEffect, useState } from 'react';
import { Printer, Receipt } from 'lucide-react';
import { patientPortalApi } from '../../api/patientPortalApi.js';
import PageHeader from '../../components/PageHeader.jsx';

export default function PatientBillsPage() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    patientPortalApi
      .getBills()
      .then((res) => setInvoices(res.invoices || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Hospital Bills & Receipts"
        subtitle="Review itemized hospital invoices and payment receipts."
        actions={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold no-print cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Statement
          </button>
        }
      />

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading your bills...</div>
      ) : invoices.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          <Receipt className="w-7 h-7 text-slate-300 mx-auto mb-2" />
          No hospital invoices generated yet.
        </div>
      ) : (
        <div className="space-y-4">
          {invoices.map((inv) => (
            <div key={inv.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="font-mono text-xs font-bold text-teal-700">
                    {inv.invoiceNumber}
                  </span>
                  <div className="text-xs text-slate-500">
                    {new Date(inv.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    Total: ₹{Number(inv.totalAmount).toFixed(2)} | Due: ₹
                    {Number(inv.balanceDue).toFixed(2)}
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {inv.status}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                {inv.items.map((it) => (
                  <div key={it.id} className="py-1.5 flex justify-between">
                    <span>
                      {it.description} (x{it.quantity})
                    </span>
                    <span className="font-semibold">₹{Number(it.totalPrice).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              {inv.payments?.length > 0 && (
                <div className="pt-2 border-t border-slate-100 text-xs text-emerald-700 space-y-1">
                  {inv.payments.map((p) => (
                    <div key={p.id} className="flex justify-between">
                      <span>
                        Receipt {p.receiptNumber} ({p.paymentMethod})
                      </span>
                      <span>Paid ₹{Number(p.amount).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
