import { useEffect, useState } from 'react';
import { FileText, Printer, Search } from 'lucide-react';
import { doctorApi } from '../../api/doctorApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import Modal from '../../components/Modal.jsx';

export default function DoctorPrescriptionsPage() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedRx, setSelectedRx] = useState(null);

  useEffect(() => {
    doctorApi
      .getPrescriptions()
      .then((res) => setPrescriptions(res.prescriptions || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = prescriptions.filter((rx) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      rx.rxCode.toLowerCase().includes(q) ||
      rx.patientName.toLowerCase().includes(q) ||
      rx.uhid.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Issued E-Prescriptions"
        subtitle="View digital prescriptions sent to Pharmacy and print signed copies for patients."
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Rx code, patient name, or UHID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Rx Code</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Diagnosis</th>
                <th className="py-3 px-4">Medicines</th>
                <th className="py-3 px-4">Pharmacy Status</th>
                <th className="py-3 px-4 text-right">Print / View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading prescriptions...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    <FileText className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    No prescriptions found.
                  </td>
                </tr>
              ) : (
                filtered.map((rx) => (
                  <tr key={rx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-teal-700">
                      {rx.rxCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{rx.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{rx.uhid}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{rx.diagnosis || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {rx.items.length} item{rx.items.length === 1 ? '' : 's'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {rx.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedRx(rx)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        View &amp; Print
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Prescription Modal */}
      <Modal
        open={Boolean(selectedRx)}
        onClose={() => setSelectedRx(null)}
        title={`E-Prescription — ${selectedRx?.rxCode || ''}`}
        maxWidth="max-w-2xl"
      >
        {selectedRx && (
          <div className="space-y-5 text-sm">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/images/hospital-logo.jpg"
                  alt="MedCore HMS"
                  className="w-11 h-11 rounded-lg object-contain border border-slate-200 p-1"
                />
                <div>
                  <div className="font-bold text-slate-900 text-base">MedCore Hospital</div>
                  <div className="text-xs text-slate-500">
                    {selectedRx.doctorName} • {selectedRx.departmentName || 'OPD'}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="font-mono font-bold text-teal-700">{selectedRx.rxCode}</div>
                <div className="text-slate-500">
                  {new Date(selectedRx.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500">Patient:</span>{' '}
                <strong>{selectedRx.patientName}</strong> ({selectedRx.uhid})
              </div>
              <div>
                <span className="text-slate-500">Diagnosis:</span>{' '}
                <strong>{selectedRx.diagnosis || '—'}</strong>
              </div>
            </div>

            <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Medicine &amp; Category</th>
                  <th className="py-2 px-3">Dosage &amp; Schedule</th>
                  <th className="py-2 px-3">Days / Qty</th>
                  <th className="py-2 px-3 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedRx.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{it.medicineName}</div>
                      {it.medicineCategory && (
                        <div className="text-[11px] text-slate-500">
                          {it.medicineCategory}
                          {it.dosageForm ? ` • ${it.dosageForm}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {it.dosage} — {it.frequency}
                    </td>
                    <td className="py-2 px-3">
                      {it.durationDays}d / {it.quantityPrescribed} units
                    </td>
                    <td className="py-2 px-3 text-right font-semibold">
                      {it.unitPrice
                        ? `₹${(Number(it.unitPrice) * Number(it.quantityPrescribed)).toFixed(2)}`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {selectedRx.notes && (
              <p className="text-xs text-slate-600">
                <strong>Notes:</strong> {selectedRx.notes}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Prescription
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
