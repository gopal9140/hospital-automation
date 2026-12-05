import { CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_META } from '../config/roleConfig.js';

export default function RoleDashboardOverview({ sectionTitle }) {
  const { user } = useAuth();
  const meta = ROLE_META[user?.role] || ROLE_META.PATIENT;

  return (
    <div className="space-y-6">
      {/* Hero Banner Card */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="relative h-32 sm:h-40 overflow-hidden">
          <img
            src="/images/medical-banner.jpg"
            alt="Hospital Workspace Banner"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900/80 via-slate-900/55 to-transparent flex items-center px-6 sm:px-8">
            <div className="text-white space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                {sectionTitle || `${meta.label} Dashboard`}
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold">Welcome, {user?.fullName}</h2>
              <p className="text-xs sm:text-sm text-slate-200 max-w-2xl">{meta.summary}</p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid sm:grid-cols-3 gap-4 bg-slate-50/50 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Assigned Role</div>
            <div className="text-sm font-semibold text-slate-900 mt-0.5">{meta.label}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">
              {user?.uhid ? 'Patient UHID' : 'Employee / Staff ID'}
            </div>
            <div className="text-sm font-semibold font-mono text-teal-700 mt-0.5">
              {user?.uhid || user?.employeeCode || `USER-${user?.id}`}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Department / Specialization</div>
            <div className="text-sm font-semibold text-slate-900 mt-0.5">
              {user?.departmentName || user?.specialization || 'Hospital-Wide'}
            </div>
          </div>
        </div>
      </div>

      {/* Role Capabilities & Upcoming Feature Modules */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold">
            <ShieldCheck className="w-5 h-5 text-teal-600" />
            <h3>Daily Responsibilities Enabled for This Role</h3>
          </div>
          <ul className="space-y-3">
            {meta.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-slate-600">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold">
            <Clock className="w-5 h-5 text-sky-600" />
            <h3>Module Roadmap</h3>
          </div>
          <div className="space-y-2.5">
            {meta.nav.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.path}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 text-teal-600" />
                    <span className="text-sm font-medium text-slate-800">{item.label}</span>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      item.active
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {item.active ? 'Active' : item.branch}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
