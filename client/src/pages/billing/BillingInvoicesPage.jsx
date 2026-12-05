import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Plus, Printer, Receipt, Search, Sparkles, Trash2 } from 'lucide-react';
import { billingApi } from '../../api/billingApi.js';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';
import {
  BILL_CATEGORY_LABELS,
  INVOICE_STATUS_LABELS,
} from '../../utils/displayLabels.js';

const EMPTY_ITEM = {
  category: 'CONSULTATION',
  description: '',
  quantity: '1',
  unitPrice: '500',
};

export default function BillingInvoicesPage() {
  const [invoices, setInvoices] = useState([]);
  const [patients, setPatients] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  // Create Invoice modal
  const [createModal, setCreateModal] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [items, setItems] = useState([{ ...EMPTY_ITEM }]);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [collectNow, setCollectNow] = useState(false);
  const [payMethod, setPayMethod] = useState('UPI');
  const [payAmount, setPayAmount] = useState('');

  // Record Payment modal
  const [payTarget, setPayTarget] = useState(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMethod: 'CASH',
    referenceNumber: '',
  });

  // Print Invoice modal
  const [printTarget, setPrintTarget] = useState(null);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await billingApi.getInvoices({ status: statusFilter, search });
      setInvoices(res.invoices || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadInvoices, 200);
    return () => clearTimeout(t);
  }, [loadInvoices]);

  useEffect(() => {
    receptionApi.getPatients().then((res) => {
      const list = res.patients || [];
      setPatients(list);
      if (list.length > 0) setPatientId(String(list[0].id));
    });
  }, []);

  const handleAutoLoadCharges = async () => {
    if (!patientId) return;
    const res = await billingApi.getBillableSummary(patientId);
    if (res.suggestedItems?.length > 0) {
      setItems(
        res.suggestedItems.map((it) => ({
          category: it.category,
          description: it.description,
          quantity: String(it.quantity),
          unitPrice: String(it.unitPrice),
        }))
      );
    } else {
      alert('No OPD, Lab, Pharmacy, or IPD charges found for this patient yet.');
    }
  };

  const subtotal = items.reduce(
    (sum, it) => sum + Number(it.quantity || 0) * Number(it.unitPrice || 0),
    0
  );
  const netTotal = Math.max(0, subtotal - Number(discountAmount || 0) + Number(taxAmount || 0));

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    try {
      const res = await billingApi.createInvoice({
        patientId: Number(patientId),
        discountAmount: Number(discountAmount || 0),
        taxAmount: Number(taxAmount || 0),
        notes: notes || null,
        items: items.map((it) => ({
          category: it.category,
          description: it.description,
          quantity: Number(it.quantity || 1),
          unitPrice: Number(it.unitPrice || 0),
        })),
        initialPayment: collectNow
          ? {
              amount: Number(payAmount || netTotal),
              paymentMethod: payMethod,
            }
          : null,
      });
      setBanner(res.message);
      setCreateModal(false);
      setItems([{ ...EMPTY_ITEM }]);
      setDiscountAmount('0');
      setTaxAmount('0');
      setNotes('');
      setCollectNow(false);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadInvoices();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create invoice.');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      const res = await billingApi.recordPayment(payTarget.id, {
        amount: Number(paymentForm.amount),
        paymentMethod: paymentForm.paymentMethod,
        referenceNumber: paymentForm.referenceNumber || null,
      });
      setBanner(res.message);
      setPayTarget(null);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadInvoices();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record payment.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices & Payment Receipts"
        subtitle="Generate consolidated patient bills, collect payments, and print official receipts."
        actions={
          <button
            type="button"
            onClick={() => setCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Invoice
          </button>
        }
      />

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {banner}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, UHID, or patient name..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="PAID">Paid</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Total / Paid / Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    <Receipt className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    No invoices found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-teal-700">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{inv.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{inv.uhid}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-bold text-slate-900">
                        Total: ₹{Number(inv.totalAmount).toLocaleString('en-IN')}
                      </div>
                      <div className="text-slate-500">
                        Paid: ₹{Number(inv.paidAmount).toLocaleString('en-IN')} • Due:{' '}
                        <span className={inv.balanceDue > 0 ? 'text-rose-700 font-semibold' : ''}>
                          ₹{Number(inv.balanceDue).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(inv.status === 'UNPAID' || inv.status === 'PARTIALLY_PAID') && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(inv);
                              setPaymentForm({
                                amount: String(inv.balanceDue),
                                paymentMethod: 'UPI',
                                referenceNumber: '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Collect
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintTarget(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          View / Print
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      <Modal
        open={createModal}
        onClose={() => setCreateModal(false)}
        title="Generate Patient Invoice"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2 items-end">
            <div className="flex-1 w-full">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
              <select
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.uhid})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleAutoLoadCharges}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              Auto-Load Charges
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-600">Line Items</span>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, { ...EMPTY_ITEM }])}
                className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
              >
                + Add Item
              </button>
            </div>

            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={it.category}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, category: e.target.value } : row))
                    )
                  }
                  className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {Object.entries(BILL_CATEGORY_LABELS).map(([c, label]) => (
                    <option key={c} value={c}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Description"
                  value={it.description}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, description: e.target.value } : row
                      )
                    )
                  }
                  className="col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="number"
                  min="1"
                  required
                  value={it.quantity}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row))
                    )
                  }
                  className="col-span-1 px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  required
                  value={it.unitPrice}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, unitPrice: e.target.value } : row
                      )
                    )
                  }
                  className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
                  }
                  className="col-span-1 p-1 text-rose-600 justify-self-end cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Discount (₹)</label>
              <input
                type="number"
                min="0"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tax (₹)</label>
              <input
                type="number"
                min="0"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Net Total</label>
              <div className="px-3 py-1.5 rounded-xl bg-slate-100 font-bold text-slate-900 text-sm">
                ₹{netTotal.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={collectNow}
                onChange={(e) => {
                  setCollectNow(e.target.checked);
                  if (e.target.checked && !payAmount) setPayAmount(String(netTotal));
                }}
              />
              Record immediate payment now
            </label>
            {collectNow && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'INSURANCE'].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  max={netTotal}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={`Amount (₹${netTotal})`}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              Create Invoice
            </button>
          </div>
        </form>
      </Modal>

      {/* Collect Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.invoiceNumber || ''}`}
      >
        {payTarget && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
              Balance Due: <strong>₹{Number(payTarget.balanceDue).toFixed(2)}</strong>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹) *</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                max={payTarget.balanceDue}
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Payment Method *
              </label>
              <select
                value={paymentForm.paymentMethod}
                onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'INSURANCE'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Transaction / Reference #
              </label>
              <input
                type="text"
                value={paymentForm.referenceNumber}
                onChange={(e) =>
                  setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })
                }
                placeholder="UPI Ref / Card Auth / Claim ID"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
              >
                Record Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(printTarget)}
        onClose={() => setPrintTarget(null)}
        title={`Tax Invoice & Receipts — ${printTarget?.invoiceNumber || ''}`}
        maxWidth="max-w-2xl"
      >
        {printTarget && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/images/hospital-logo.jpg"
                  alt="MedCore HMS"
                  className="w-11 h-11 rounded-lg object-contain border border-slate-200 p-1"
                />
                <div>
                  <div className="font-bold text-slate-900">MedCore Hospital</div>
                  <div className="text-xs text-slate-500">Billing &amp; Accounts Department</div>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="font-mono font-bold text-teal-700">{printTarget.invoiceNumber}</div>
                <div className="text-slate-500">
                  {new Date(printTarget.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs flex justify-between">
              <span>
                Patient: <strong>{printTarget.patientName}</strong> ({printTarget.uhid})
              </span>
              <span>
                Status:{' '}
                <strong>{INVOICE_STATUS_LABELS[printTarget.status] || printTarget.status}</strong>
              </span>
            </div>

            <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Department / Service</th>
                  <th className="py-2 px-3">Description</th>
                  <th className="py-2 px-3">Qty</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printTarget.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 px-3 text-[11px] font-medium text-slate-700">
                      {BILL_CATEGORY_LABELS[it.category] || it.category}
                    </td>
                    <td className="py-2 px-3">{it.description}</td>
                    <td className="py-2 px-3">{it.quantity}</td>
                    <td className="py-2 px-3 text-right font-semibold">
                      ₹{Number(it.totalPrice).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="text-xs space-y-1 text-right">
              <div>Subtotal: ₹{Number(printTarget.subtotal).toFixed(2)}</div>
              <div>Discount: -₹{Number(printTarget.discountAmount).toFixed(2)}</div>
              <div>Tax: +₹{Number(printTarget.taxAmount).toFixed(2)}</div>
              <div className="text-base font-bold text-slate-900">
                Total: ₹{Number(printTarget.totalAmount).toFixed(2)} | Paid: ₹
                {Number(printTarget.paidAmount).toFixed(2)}
              </div>
            </div>

            {printTarget.payments?.length > 0 && (
              <div className="pt-2 border-t border-slate-200 text-xs space-y-1">
                <div className="font-bold text-slate-700">Receipts:</div>
                {printTarget.payments.map((p) => (
                  <div key={p.id} className="flex justify-between text-slate-600">
                    <span className="font-mono">
                      {p.receiptNumber} ({p.paymentMethod})
                    </span>
                    <span>₹{Number(p.amount).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Invoice
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
