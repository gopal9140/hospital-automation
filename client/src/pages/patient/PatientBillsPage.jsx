import { useEffect, useState } from 'react';
import { Printer, Receipt } from 'lucide-react';
import { patientPortalApi } from '../../api/patientPortalApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import {
  BILL_CATEGORY_LABELS,
  formatCurrency,
  INVOICE_STATUS_LABELS,
} from '../../utils/displayLabels.js';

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
        title="My Hospital Bills & Payment Receipts"
        subtitle="Clear itemized breakdown of doctor fees, lab tests, medicines, and room charges."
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
          No hospital bills generated yet.
        </div>
      ) : (
        <div className="space-y-4">
          {invoices.map((inv) => (
            <div key={inv.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="font-mono text-xs font-bold text-teal-700">
                    Bill #{inv.invoiceNumber}
                  </span>
                  <div className="text-xs text-slate-500">
                    Issued on {new Date(inv.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    Total Bill: {formatCurrency(inv.totalAmount)} •{' '}
                    <span className={inv.balanceDue > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                      Remaining Due: {formatCurrency(inv.balanceDue)}
                    </span>
                  </div>
                  <span className="inline-block mt-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {INVOICE_STATUS_LABELS[inv.status] || inv.status}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Department / Service</th>
                      <th className="py-2 px-3">Item Description</th>
                      <th className="py-2 px-3">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Cost</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inv.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2 px-3 font-medium text-slate-700">
                          {BILL_CATEGORY_LABELS[it.category] || it.category}
                        </td>
                        <td className="py-2 px-3 text-slate-900">{it.description}</td>
                        <td className="py-2 px-3">{it.quantity}</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(it.unitPrice)}</td>
                        <td className="py-2 px-3 text-right font-semibold">
                          {formatCurrency(it.totalPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-slate-600 flex flex-wrap justify-end gap-4">
                <span>Subtotal: {formatCurrency(inv.subtotal)}</span>
                {Number(inv.discountAmount) > 0 && (
                  <span>Discount: -{formatCurrency(inv.discountAmount)}</span>
                )}
                {Number(inv.taxAmount) > 0 && <span>Tax: +{formatCurrency(inv.taxAmount)}</span>}
              </div>

              {inv.payments?.length > 0 && (
                <div className="pt-3 border-t border-slate-100 text-xs text-emerald-700 space-y-1">
                  <div className="font-bold text-slate-700">Payments Received:</div>
                  {inv.payments.map((p) => (
                    <div key={p.id} className="flex justify-between">
                      <span>
                        Receipt #{p.receiptNumber} — Paid via {p.paymentMethod} (
                        {new Date(p.paidAt).toLocaleDateString()})
                      </span>
                      <span className="font-semibold">{formatCurrency(p.amount)}</span>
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
