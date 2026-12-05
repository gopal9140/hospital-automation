import { useCallback, useEffect, useState } from 'react';
import { BellRing, Clock, RefreshCw, Sparkles, Stethoscope } from 'lucide-react';
import { patientPortalApi } from '../api/patientPortalApi.js';

export default function LiveQueueTracker() {
  const [queues, setQueues] = useState([]);
  const [refreshedAt, setRefreshedAt] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    try {
      const res = await patientPortalApi.getQueueStatus();
      setQueues(res.activeQueues || []);
      setRefreshedAt(res.refreshedAt || new Date().toISOString());
    } catch {
      // Ignore transient poll errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
    const interval = setInterval(loadQueue, 10000);
    return () => clearInterval(interval);
  }, [loadQueue]);

  if (loading || queues.length === 0) return null;

  return (
    <div className="space-y-4">
      {queues.map((q) => {
        const isYourTurn = q.status === 'IN_CONSULTATION';
        const isNextUp = !isYourTurn && q.status === 'CHECKED_IN' && q.patientsAhead <= 1;
        const isScheduledOnly = q.status === 'SCHEDULED';

        const cardStyle = isYourTurn
          ? 'from-emerald-600 via-emerald-700 to-teal-800 border-emerald-500'
          : isNextUp
          ? 'from-amber-500 via-orange-500 to-amber-600 border-amber-400'
          : 'from-slate-900 via-slate-800 to-teal-900 border-slate-700';

        return (
          <div
            key={q.appointmentId}
            className={`rounded-2xl bg-gradient-to-br ${cardStyle} text-white p-6 shadow-md border space-y-5`}
          >
            {/* Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/90">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                </span>
                Live OPD Waiting Queue • {q.departmentName}
              </div>

              <button
                type="button"
                onClick={loadQueue}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Live{refreshedAt ? ` • ${new Date(refreshedAt).toLocaleTimeString()}` : ''}
              </button>
            </div>

            {/* Main Status Display */}
            <div className="grid md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2 space-y-2">
                {isYourTurn ? (
                  <>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-emerald-800 text-xs font-bold">
                      <BellRing className="w-3.5 h-3.5" />
                      YOUR TURN NOW
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-extrabold">
                      Please Enter {q.doctorName}&apos;s Cabin Now
                    </h3>
                    <p className="text-sm text-white/90">
                      The doctor has allowed your token into the consultation room.
                    </p>
                  </>
                ) : isNextUp ? (
                  <>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-amber-800 text-xs font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      GET READY — YOU ARE NEXT!
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-extrabold">
                      {q.patientsAhead === 0
                        ? `You Are Next Up for ${q.doctorName}`
                        : `Only 1 Patient Ahead of You`}
                    </h3>
                    <p className="text-sm text-white/90">
                      Please proceed near {q.doctorName}&apos;s cabin. Estimated wait:{' '}
                      <strong>~{Math.max(5, q.estimatedWaitMinutes)} mins</strong>.
                    </p>
                  </>
                ) : isScheduledOnly ? (
                  <>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Scheduled Today ({String(q.appointmentTime).slice(0, 5)})
                    </div>
                    <h3 className="text-2xl font-bold">
                      {q.patientsAhead} Patient{q.patientsAhead === 1 ? '' : 's'} Currently in Queue
                    </h3>
                    <p className="text-sm text-white/80">
                      Check in at the Reception Desk upon arrival to receive your live OPD Token #.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/30 border border-teal-300/40 text-teal-100 text-xs font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Live Token Waiting Tracker
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-extrabold">
                      After {q.patientsAhead} Patient{q.patientsAhead === 1 ? '' : 's'}, Next Is Yours
                    </h3>
                    <p className="text-sm text-white/85">
                      Doctor: <strong>{q.doctorName}</strong> • Estimated wait:{' '}
                      <strong>~{q.estimatedWaitMinutes} mins</strong> — you&apos;ll get a
                      notification as soon as your turn arrives.
                    </p>
                  </>
                )}
              </div>

              {/* Token Tiles */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/15 backdrop-blur-xs p-3.5 text-center border border-white/15">
                  <div className="text-[11px] uppercase tracking-wide text-white/80">
                    In Cabin Now
                  </div>
                  <div className="text-2xl font-black mt-1">
                    {q.currentCabinToken ? `#${q.currentCabinToken}` : 'Ready'}
                  </div>
                </div>
                <div className="rounded-xl bg-white text-slate-900 p-3.5 text-center shadow-xs">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
                    Your Token
                  </div>
                  <div className="text-2xl font-black text-teal-700 mt-1">
                    {q.myToken ? `#${q.myToken}` : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Visual Queue Pipeline Strip */}
            {q.queueStrip?.length > 0 && (
              <div className="pt-3 border-t border-white/15">
                <div className="text-[11px] uppercase tracking-wide text-white/75 mb-2 flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5" />
                  Live Queue Sequence
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {q.queueStrip.map((slot, idx) => (
                    <div
                      key={`${slot.tokenNumber}-${idx}`}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        slot.isMine
                          ? 'bg-white text-teal-800 border-white shadow-xs'
                          : slot.status === 'IN_CONSULTATION'
                          ? 'bg-emerald-400/25 text-white border-emerald-300/50'
                          : 'bg-white/10 text-white/85 border-white/15'
                      }`}
                    >
                      {slot.tokenNumber ? `#${slot.tokenNumber}` : 'Walk-in'}
                      {slot.status === 'IN_CONSULTATION'
                        ? slot.isMine
                          ? ' (You — In Cabin)'
                          : ' (In Cabin)'
                        : slot.isMine
                        ? ' (You)'
                        : ''}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
