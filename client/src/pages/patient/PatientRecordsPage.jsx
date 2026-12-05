import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FlaskConical, Pill, Printer, Stethoscope } from 'lucide-react';
import { patientPortalApi } from '../../api/patientPortalApi.js';
import PageHeader from '../../components/PageHeader.jsx';
import { formatCurrency, LAB_STATUS_LABELS, RX_STATUS_LABELS } from '../../utils/displayLabels.js';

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
        title="My Medicines, Lab Reports & Visit Summaries"
        subtitle="Clear breakdown of prescribed medicines, medicine categories, estimated costs, and full diagnostic test reports."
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

      <div className="flex flex-wrap gap-2 no-print">
        {[
          ['prescriptions', `Medicines & Prescriptions (${records.prescriptions?.length || 0})`],
          ['labs', `Detailed Lab Test Reports (${records.labOrders?.length || 0})`],
          ['consultations', `Doctor Visit Summaries (${records.consultations?.length || 0})`],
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
        <div className="space-y-5">
          {/* PRESCRIPTIONS TAB */}
          {tab === 'prescriptions' &&
            (records.prescriptions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No prescriptions recorded yet.
              </div>
            ) : (
              records.prescriptions.map((rx) => (
                <div key={rx.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                  <div className="flex flex-wrap justify-between items-start gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Pill className="w-4 h-4 text-teal-600" />
                        <span className="font-mono text-xs font-bold text-teal-700">{rx.rxCode}</span>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs text-slate-500">
                          Prescribed on {new Date(rx.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {rx.doctorName}
                        {rx.departmentName && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            — {rx.departmentName} Department
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                        {RX_STATUS_LABELS[rx.status] || rx.status}
                      </span>
                      <div className="text-xs font-bold text-slate-900 mt-1.5">
                        Estimated Medicine Cost: {formatCurrency(rx.totalEstimatedCost)}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Medicine &amp; Type</th>
                          <th className="py-2 px-3">Medicine Category / Use</th>
                          <th className="py-2 px-3">How to Take</th>
                          <th className="py-2 px-3">Quantity</th>
                          <th className="py-2 px-3 text-right">Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rx.items.map((it) => (
                          <tr key={it.id}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{it.medicineName}</div>
                              {(it.genericName || it.dosageForm || it.strength) && (
                                <div className="text-[11px] text-slate-500">
                                  {[it.genericName, it.dosageForm, it.strength]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                {it.medicineCategory || 'General Medication'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <div>
                                {it.dosage} — {it.frequency} ({it.durationDays} days)
                              </div>
                              {it.instructions && (
                                <div className="text-[11px] text-teal-700">{it.instructions}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              {it.quantityPrescribed} prescribed
                              {it.quantityDispensed > 0 && (
                                <div className="text-[11px] text-emerald-700">
                                  {it.quantityDispensed} issued by Pharmacy
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                              {it.estimatedCost > 0 ? (
                                <>
                                  <div>{formatCurrency(it.estimatedCost)}</div>
                                  <div className="text-[10px] font-normal text-slate-500">
                                    ({formatCurrency(it.unitPrice)} / unit)
                                  </div>
                                </>
                              ) : (
                                <span className="text-slate-400">See Pharmacy Bill</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {rx.notes && (
                    <div className="text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 text-slate-700">
                      <strong>Doctor&apos;s Note for Pharmacy:</strong> {rx.notes}
                    </div>
                  )}
                </div>
              ))
            ))}

          {/* DETAILED LAB REPORTS TAB */}
          {tab === 'labs' &&
            (records.labOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No laboratory tests ordered yet.
              </div>
            ) : (
              records.labOrders.map((lo) => (
                <div key={lo.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                  <div className="flex flex-wrap justify-between items-start gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <FlaskConical className="w-4 h-4 text-violet-600" />
                        <span className="font-mono text-xs font-bold text-violet-700">
                          {lo.orderCode}
                        </span>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs text-slate-500">
                          Ordered: {new Date(lo.orderedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        Ordered by {lo.orderedByName}
                        {lo.departmentName && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            — {lo.departmentName} Department
                          </span>
                        )}
                      </div>
                      {lo.completedAt && (
                        <div className="text-xs text-emerald-700 mt-0.5">
                          Report Published: {new Date(lo.completedAt).toLocaleString()}
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                        {LAB_STATUS_LABELS[lo.status] || lo.status}
                      </span>
                      <div className="text-xs font-bold text-slate-900 mt-1.5">
                        Total Lab Test Cost: {formatCurrency(lo.totalCost)}
                      </div>
                    </div>
                  </div>

                  {lo.clinicalNotes && (
                    <div className="text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 text-slate-700">
                      <strong>Test Instructions:</strong> {lo.clinicalNotes}
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Test Name &amp; Lab Department</th>
                          <th className="py-2 px-3">Sample Type</th>
                          <th className="py-2 px-3">Your Result</th>
                          <th className="py-2 px-3">Healthy / Normal Range</th>
                          <th className="py-2 px-3">Result Status &amp; Remarks</th>
                          <th className="py-2 px-3 text-right">Test Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lo.items.map((it) => (
                          <tr key={it.id} className={it.isAbnormal ? 'bg-rose-50/45' : ''}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{it.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {it.testCategory} Lab ({it.testCode})
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{it.sampleType}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                              {it.resultValue
                                ? `${it.resultValue} ${it.unit || ''}`
                                : 'Result Pending'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {it.normalRange || '—'} {it.unit || ''}
                            </td>
                            <td className="py-2.5 px-3">
                              {!it.resultValue ? (
                                <span className="text-slate-400">Waiting for lab report</span>
                              ) : it.isAbnormal ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                                  <AlertTriangle className="w-3 h-3" />
                                  Outside Normal Range (Consult Doctor)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Within Normal Range
                                </span>
                              )}
                              {it.remarks && (
                                <div className="text-[11px] text-slate-600 mt-1">
                                  Lab Note: {it.remarks}
                                </div>
                              )}
                              {it.verifiedByName && (
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  Verified by {it.verifiedByName}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                              {formatCurrency(it.price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            ))}

          {/* CONSULTATION SUMMARIES TAB */}
          {tab === 'consultations' &&
            (records.consultations.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No doctor visit summaries recorded yet.
              </div>
            ) : (
              records.consultations.map((c) => (
                <div
                  key={c.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-sm"
                >
                  <div className="flex flex-wrap justify-between items-start gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <Stethoscope className="w-4 h-4 text-teal-600" />
                        <span>{c.diagnosis}</span>
                        {c.icdCode && (
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            Code: {c.icdCode}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {c.doctorName}
                        {c.departmentName ? ` (${c.departmentName} Department)` : ''} •{' '}
                        {new Date(c.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="text-xs font-semibold text-slate-700">
                      Consultation Fee: {formatCurrency(c.consultationFee)}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="font-semibold text-slate-700 mb-0.5">Main Symptoms</div>
                      <div className="text-slate-600">{c.chiefComplaint}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-200">
                      <div className="font-semibold text-teal-900 mb-0.5">Doctor&apos;s Advice</div>
                      <div className="text-teal-800">{c.advice || 'Follow prescribed medicines.'}</div>
                    </div>
                  </div>

                  {c.followUpDate && (
                    <div className="text-xs text-slate-600">
                      Recommended Follow-Up Date: <strong>{c.followUpDate}</strong>
                    </div>
                  )}
                </div>
              ))
            ))}
        </div>
      )}
    </div>
  );
}
