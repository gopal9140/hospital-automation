import { useCallback, useEffect, useState } from 'react';
import { Pill, Search } from 'lucide-react';
import { pharmacyApi } from '../../api/pharmacyApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';
import { RX_STATUS_LABELS } from '../../utils/displayLabels.js';

export default function PharmacyPrescriptionsPage() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const [dispenseTarget, setDispenseTarget] = useState(null);
  const [dispenseRows, setDispenseRows] = useState([]);
  const [dispensing, setDispensing] = useState(false);

  const loadPrescriptions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pharmacyApi.getPrescriptions({ status: statusFilter, search });
      setPrescriptions(res.prescriptions || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadPrescriptions, 200);
    return () => clearTimeout(t);
  }, [loadPrescriptions]);

  const openDispenseModal = (rx) => {
    setDispenseTarget(rx);
    setDispenseRows(
      rx.items
        .filter((it) => it.quantityPrescribed > it.quantityDispensed)
        .map((it) => {
          const remaining = it.quantityPrescribed - it.quantityDispensed;
          const firstBatch = it.batches?.[0];
          const maxQty = firstBatch ? Math.min(remaining, firstBatch.quantityAvailable) : 0;
          return {
            prescriptionItemId: it.id,
            medicineName: it.medicineName,
            dosage: it.dosage,
            remaining,
            batches: it.batches || [],
            batchId: firstBatch ? String(firstBatch.id) : '',
            quantity: maxQty > 0 ? String(maxQty) : '0',
          };
        })
    );
  };

  const handleDispenseSubmit = async (e) => {
    e.preventDefault();
    const validItems = dispenseRows
      .filter((r) => r.batchId && Number(r.quantity) > 0)
      .map((r) => ({
        prescriptionItemId: r.prescriptionItemId,
        batchId: Number(r.batchId),
        quantity: Number(r.quantity),
      }));

    if (validItems.length === 0) {
      alert('Select at least one available batch and quantity > 0.');
      return;
    }

    setDispensing(true);
    try {
      const res = await pharmacyApi.dispensePrescription(dispenseTarget.id, validItems);
      setBanner(res.message);
      setDispenseTarget(null);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadPrescriptions();
    } catch (err) {
      alert(err.response?.data?.message || 'Dispensing failed.');
    } finally {
      setDispensing(false);
    }
  };

  const computedTotal = dispenseRows.reduce((sum, row) => {
    const batch = row.batches.find((b) => String(b.id) === String(row.batchId));
    return sum + (batch ? Number(batch.sellingPrice) * Number(row.quantity || 0) : 0);
  }, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prescription Dispensing Queue"
        subtitle="Dispense medicines against FEFO batches, auto-deduct stock, and notify patients & billing."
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
            placeholder="Search Rx code, patient name, or UHID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="PARTIALLY_DISPENSED">Partially Dispensed</option>
          <option value="DISPENSED">Dispensed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Rx Code</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Prescribed Medicines</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading prescriptions...
                  </td>
                </tr>
              ) : prescriptions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    <Pill className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    No prescriptions found.
                  </td>
                </tr>
              ) : (
                prescriptions.map((rx) => (
                  <tr key={rx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-teal-700">
                      {rx.rxCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{rx.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {rx.uhid} • {rx.doctorName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {rx.items.map((it) => (
                        <div key={it.id}>
                          <strong>{it.medicineName}</strong>
                          {it.medicineCategory ? ` [${it.medicineCategory}]` : ''} —{' '}
                          {it.quantityDispensed}/{it.quantityPrescribed} issued
                          {it.unitPrice ? ` (₹${it.unitPrice}/unit)` : ''}
                        </div>
                      ))}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {RX_STATUS_LABELS[rx.status] || rx.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {(rx.status === 'PENDING' || rx.status === 'PARTIALLY_DISPENSED') && (
                        <button
                          type="button"
                          onClick={() => openDispenseModal(rx)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Dispense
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

      {/* Dispense Modal */}
      <Modal
        open={Boolean(dispenseTarget)}
        onClose={() => setDispenseTarget(null)}
        title={`Dispense Medicines — ${dispenseTarget?.rxCode || ''}`}
        maxWidth="max-w-2xl"
      >
        {dispenseTarget && (
          <form onSubmit={handleDispenseSubmit} className="space-y-4">
            <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
              Patient: <strong>{dispenseTarget.patientName}</strong> ({dispenseTarget.uhid})
            </div>

            <div className="space-y-3">
              {dispenseRows.map((row, idx) => (
                <div
                  key={row.prescriptionItemId}
                  className="p-3.5 rounded-xl border border-slate-200 space-y-2"
                >
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-slate-900">
                      {row.medicineName} ({row.dosage})
                    </span>
                    <span className="text-slate-500">Remaining: {row.remaining}</span>
                  </div>
                  {row.batches.length === 0 ? (
                    <div className="text-xs text-rose-600 font-semibold">
                      No active non-expired stock batch found for &ldquo;{row.medicineName}&rdquo;.
                      Check Medicine Inventory or add a new batch.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                      <select
                        value={row.batchId}
                        onChange={(e) =>
                          setDispenseRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, batchId: e.target.value } : r))
                          )
                        }
                        className="col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        {row.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batchNumber} • Exp {b.expiryDate} • Qty {b.quantityAvailable} • ₹
                            {b.sellingPrice}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        max={row.remaining}
                        value={row.quantity}
                        onChange={(e) =>
                          setDispenseRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                          )
                        }
                        className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <div className="text-sm font-bold text-slate-900">
                Dispense Total: ₹{computedTotal.toFixed(2)}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDispenseTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dispensing}
                  className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
                >
                  {dispensing ? 'Dispensing...' : 'Confirm Dispense'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
