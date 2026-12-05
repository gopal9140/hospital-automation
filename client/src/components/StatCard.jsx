export default function StatCard({ title, value, subtitle, icon: Icon, tone = 'teal' }) {
  const tones = {
    teal: 'bg-teal-50 text-teal-700 border-teal-100',
    sky: 'bg-sky-50 text-sky-700 border-sky-100',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    rose: 'bg-rose-50 text-rose-700 border-rose-100',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-start justify-between gap-4">
      <div>
        <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">{title}</div>
        <div className="text-2xl font-bold text-slate-900 mt-1.5">{value}</div>
        {subtitle && <div className="text-xs text-slate-500 mt-1">{subtitle}</div>}
      </div>
      {Icon && (
        <div className={`p-3 rounded-xl border ${tones[tone] || tones.teal}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}
