import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, FlaskConical, Plus, Printer, Search } from 'lucide-react';
import { labApi } from '../../api/labApi.js';
import { receptionApi } from '../../api/receptionApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

export default function LabOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [patients, setPatients] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  // Walk-in Order modal
  const [orderModal, setOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({
    patientId: '',
    priority: 'ROUTINE',
    clinicalNotes: '',
    testIds: [],
  });

  // Result Entry modal
  const [resultTarget, setResultTarget] = useState(null);
  const [resultRows, setResultRows] = useState([]);
  const [markCompleted, setMarkCompleted] = useState(true);
  const [savingResults, setSavingResults] = useState(false);

  // Printable Report modal
  const [reportTarget, setReportTarget] = useState(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await labApi.getOrders({ status: statusFilter, search });
      setOrders(res.orders || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 200);
    return () => clearTimeout(t);
  }, [loadOrders]);

  useEffect(() => {
    Promise.all([receptionApi.getPatients(), labApi.getCatalog()]).then(([ptsRes, catRes]) => {
      const ptList = ptsRes.patients || [];
      setPatients(ptList);
      setCatalog((catRes.tests || []).filter((t) => t.isActive));
      if (ptList.length > 0) {
        setOrderForm((prev) => ({ ...prev, patientId: String(ptList[0].id) }));
      }
    });
  }, []);

  const toggleOrderTest = (testId) => {
    setOrderForm((prev) => ({
      ...prev,
      testIds: prev.testIds.includes(testId)
        ? prev.testIds.filter((id) => id !== testId)
        : [...prev.testIds, testId],
    }));
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (orderForm.testIds.length === 0) {
      alert('Please select at least one lab test.');
      return;
    }
    try {
      const res = await labApi.createWalkInOrder({
        patientId: Number(orderForm.patientId),
        testIds: orderForm.testIds,
        priority: orderForm.priority,
        clinicalNotes: orderForm.clinicalNotes || null,
      });
      setBanner(res.message);
      setOrderModal(false);
      setOrderForm((prev) => ({ ...prev, testIds: [], clinicalNotes: '' }));
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create lab order.');
    }
  };

  const openResultEntry = (order) => {
    setResultTarget(order);
    setResultRows(
      order.items.map((it) => ({
        itemId: it.id,
        name: it.name,
        normalRange: it.normalRange,
        unit: it.unit,
        resultValue: it.resultValue || '',
        isAbnormal: Boolean(it.isAbnormal),
        remarks: it.remarks || '',
      }))
    );
    setMarkCompleted(true);
  };

  const handleSaveResults = async (e) => {
    e.preventDefault();
    setSavingResults(true);
    try {
      const res = await labApi.submitResults(resultTarget.id, {
        markCompleted,
        items: resultRows.map((r) => ({
          itemId: r.itemId,
          resultValue: r.resultValue,
          isAbnormal: r.isAbnormal,
          remarks: r.remarks || null,
        })),
      });
      setBanner(res.message);
      setResultTarget(null);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save lab results.');
    } finally {
      setSavingResults(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lab Orders & Diagnostic Reports"
        subtitle="Collect samples, enter structured test results, flag abnormal findings, and print reports."
        actions={
          <button
            type="button"
            onClick={() => setOrderModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Walk-In Lab Order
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
            placeholder="Search by order code (LAB-...), UHID, or patient name..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="ORDERED">Ordered</option>
          <option value="SAMPLE_COLLECTED">Sample Collected</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Order</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Tests &amp; Price</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading lab orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    <FlaskConical className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    No lab orders found.
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const hasAbnormal = o.items.some((it) => it.isAbnormal);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-bold text-violet-700">
                          {o.orderCode}
                        </div>
                        <div className="text-[11px] text-slate-500">{o.priority}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{o.patientName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {o.uhid} • {o.orderedByName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{o.items.map((it) => it.name).join(', ')}</div>
                        <div className="font-semibold text-slate-800 mt-0.5">
                          ₹{Number(o.totalPrice).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                            {o.status}
                          </span>
                          {hasAbnormal && (
                            <span
                              title="Contains abnormal result"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              Abnormal
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {o.status !== 'CANCELLED' && (
                            <button
                              type="button"
                              onClick={() => openResultEntry(o)}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              {o.status === 'COMPLETED' ? 'Edit Results' : 'Enter Results'}
                            </button>
                          )}
                          {o.status === 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => setReportTarget(o)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Report
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Walk-In Lab Order Modal */}
      <Modal
        open={orderModal}
        onClose={() => setOrderModal(false)}
        title="New Walk-In Diagnostic Order"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Patient *</label>
              <select
                required
                value={orderForm.patientId}
                onChange={(e) => setOrderForm({ ...orderForm, patientId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.uhid})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
              <select
                value={orderForm.priority}
                onChange={(e) => setOrderForm({ ...orderForm, priority: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
                <option value="STAT">STAT</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            <label className="block text-xs font-semibold text-slate-600">Select Tests *</label>
            {catalog.map((t) => {
              const checked = orderForm.testIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer ${
                    checked ? 'bg-violet-50 border-violet-300' : 'border-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOrderTest(t.id)}
                    />
                    <span className="font-semibold">{t.name}</span>
                  </span>
                  <span>₹{t.price}</span>
                </label>
              );
            })}
          </div>

          <input
            type="text"
            value={orderForm.clinicalNotes}
            onChange={(e) => setOrderForm({ ...orderForm, clinicalNotes: e.target.value })}
            placeholder="Notes / fasting status (optional)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOrderModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              Create Lab Order
            </button>
          </div>
        </form>
      </Modal>

      {/* Enter Results Modal */}
      <Modal
        open={Boolean(resultTarget)}
        onClose={() => setResultTarget(null)}
        title={`Enter Lab Results — ${resultTarget?.orderCode || ''}`}
        maxWidth="max-w-2xl"
      >
        {resultTarget && (
          <form onSubmit={handleSaveResults} className="space-y-4">
            <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
              Patient: <strong>{resultTarget.patientName}</strong> ({resultTarget.uhid})
            </div>

            <div className="space-y-3">
              {resultRows.map((row, idx) => (
                <div
                  key={row.itemId}
                  className="p-3.5 rounded-xl border border-slate-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-sm text-slate-900">{row.name}</div>
                    <div className="text-xs text-slate-500">
                      Ref: {row.normalRange || '—'} {row.unit || ''}
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2.5 items-center">
                    <input
                      type="text"
                      required
                      placeholder={`Observed value (${row.unit || 'value'})`}
                      value={row.resultValue}
                      onChange={(e) =>
                        setResultRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, resultValue: e.target.value } : r
                          )
                        )
                      }
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Pathologist remarks"
                      value={row.remarks}
                      onChange={(e) =>
                        setResultRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, remarks: e.target.value } : r))
                        )
                      }
                      className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                    <label className="flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.isAbnormal}
                        onChange={(e) =>
                          setResultRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, isAbnormal: e.target.checked } : r
                            )
                          )
                        }
                      />
                      Flag Abnormal
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
              />
              Mark order COMPLETED &amp; send WhatsApp/Portal report alerts to Patient, Doctor &amp; Billing
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResultTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingResults}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
              >
                {savingResults ? 'Saving...' : 'Save & Publish'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Report Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={`Diagnostic Lab Report — ${reportTarget?.orderCode || ''}`}
        maxWidth="max-w-2xl"
      >
        {reportTarget && (
          <div className="space-y-5 text-sm">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/images/hospital-logo.jpg"
                  alt="MedCore HMS"
                  className="w-11 h-11 rounded-lg object-contain border border-slate-200 p-1"
                />
                <div>
                  <div className="font-bold text-slate-900 text-base">
                    MedCore Diagnostics Laboratory
                  </div>
                  <div className="text-xs text-slate-500">
                    Ordered by: {reportTarget.orderedByName}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="font-mono font-bold text-violet-700">{reportTarget.orderCode}</div>
                <div className="text-slate-500">
                  {reportTarget.completedAt
                    ? new Date(reportTarget.completedAt).toLocaleString()
                    : ''}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500">Patient:</span>{' '}
                <strong>{reportTarget.patientName}</strong> ({reportTarget.uhid})
              </div>
              <div>
                <span className="text-slate-500">Priority:</span>{' '}
                <strong>{reportTarget.priority}</strong>
              </div>
            </div>

            <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Test &amp; Department</th>
                  <th className="py-2 px-3">Sample</th>
                  <th className="py-2 px-3">Observed Result</th>
                  <th className="py-2 px-3">Normal Range</th>
                  <th className="py-2 px-3">Status &amp; Remarks</th>
                  <th className="py-2 px-3 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportTarget.items.map((it) => (
                  <tr key={it.id} className={it.isAbnormal ? 'bg-rose-50/50' : ''}>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{it.name}</div>
                      <div className="text-[11px] text-slate-500">{it.category} Lab</div>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{it.sampleType}</td>
                    <td className="py-2 px-3 font-mono font-bold">
                      {it.resultValue || '—'} {it.unit || ''}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{it.normalRange || '—'}</td>
                    <td className="py-2 px-3">
                      {it.isAbnormal ? (
                        <span className="font-bold text-rose-700">Outside Normal Range</span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Within Normal Range</span>
                      )}
                      {it.remarks && (
                        <div className="text-[11px] text-slate-600 mt-0.5">{it.remarks}</div>
                      )}
                      {it.verifiedByName && (
                        <div className="text-[10px] text-slate-400">
                          Verified by {it.verifiedByName}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold">
                      ₹{Number(it.price || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="text-xs font-bold text-right text-slate-900">
              Total Diagnostic Test Cost: ₹{Number(reportTarget.totalPrice || 0).toFixed(2)}
            </div>

            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Lab Report
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
