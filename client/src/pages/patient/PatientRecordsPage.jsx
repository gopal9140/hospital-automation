import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { patientPortalApi } from '../../api/patientPortalApi.js';
import PageHeader from '../../components/PageHeader.jsx';

export default function PatientRecordsPage() {
  const [records, setRecords] = useState({ consultations: [], prescriptions: [], labOrders: [] });
  const [tab, setTab] = useState('prescriptions');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    patientPortalApi
      .getRecords()
      .then(setRecords)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Prescriptions & Lab Reports"
        subtitle="Access your digital prescriptions, verified diagnostic reports, and visit summaries."
        actions={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold no-print cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Page
          </button>
        }
      />

      <div className="flex gap-2 no-print">
        {[
          ['prescriptions', `Prescriptions (${records.prescriptions?.length || 0})`],
          ['labs', `Lab Reports (${records.labOrders?.length || 0})`],
          ['consultations', `Visits (${records.consultations?.length || 0})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              tab === key
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">Loading your medical records...</div>
      ) : (
        <div className="space-y-4">
          {tab === 'prescriptions' &&
            (records.prescriptions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No prescriptions recorded yet.
              </div>
            ) : (
              records.prescriptions.map((rx) => (
                <div key={rx.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-mono text-xs font-bold text-teal-700">{rx.rxCode}</span>
                      <div className="text-sm font-bold text-slate-900">{rx.doctorName}</div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {rx.status}
                    </span>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                    {rx.items.map((it) => (
                      <li key={it.id}>
                        <strong>{it.medicineName}</strong> — {it.dosage}, {it.frequency} for{' '}
                        {it.durationDays} days
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ))}

          {tab === 'labs' &&
            (records.labOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No lab orders recorded yet.
              </div>
            ) : (
              records.labOrders.map((lo) => (
                <div key={lo.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-mono text-xs font-bold text-violet-700">
                        {lo.orderCode}
                      </span>
                      <div className="text-xs text-slate-500">Ordered by {lo.orderedByName}</div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {lo.status}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {lo.items.map((it) => (
                      <div key={it.id} className="py-2 flex justify-between">
                        <span>{it.name}</span>
                        <span className={it.isAbnormal ? 'text-rose-700 font-bold' : 'font-mono'}>
                          {it.resultValue
                            ? `${it.resultValue} ${it.unit || ''} (Ref: ${it.normalRange || '—'})`
                            : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ))}

          {tab === 'consultations' &&
            (records.consultations.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No consultation summaries recorded yet.
              </div>
            ) : (
              records.consultations.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-1.5 text-sm">
                  <div className="font-bold text-slate-900">{c.diagnosis}</div>
                  <div className="text-xs text-slate-500">
                    {c.doctorName} • {new Date(c.createdAt).toLocaleDateString()}
                  </div>
                  <div className="text-xs text-slate-600">Chief Complaint: {c.chiefComplaint}</div>
                  {c.advice && <div className="text-xs text-teal-700">Advice: {c.advice}</div>}
                </div>
              ))
            ))}
        </div>
      )}
    </div>
  );
}
