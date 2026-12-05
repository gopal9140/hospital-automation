import { useEffect, useState } from 'react';
import { Activity, Database, ShieldCheck, Stethoscope } from 'lucide-react';
import axios from 'axios';

export default function App() {
  const [health, setHealth] = useState({ status: 'checking', database: 'checking' });

  useEffect(() => {
    let active = true;
    axios
      .get('/api/health')
      .then((res) => {
        if (active) setHealth(res.data);
      })
      .catch(() => {
        if (active) setHealth({ status: 'unreachable', database: 'disconnected' });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/images/hospital-logo.jpg"
              alt="MedCore HMS Logo"
              className="h-10 w-10 rounded-lg object-contain border border-slate-200 bg-white p-1"
            />
            <div>
              <h1 className="text-lg font-bold text-slate-900">MedCore HMS</h1>
              <p className="text-xs text-slate-500">Hospital Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-medium">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${
                health.status === 'ok'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              API: {health.status}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${
                health.database === 'connected'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              MySQL: {health.database}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid md:grid-cols-2 gap-8 items-center">
        <div className="space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold border border-teal-200">
            <ShieldCheck className="w-4 h-4" />
            Branch 1: Foundation &amp; MySQL Schema Ready
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 leading-tight">
            Unified Clinical, Operational &amp; Financial Hospital Operations
          </h2>
          <p className="text-slate-600 leading-relaxed">
            Built with React, Node.js, Express, and MySQL. Role-based dashboards for Admin,
            Doctor, Nurse, Receptionist, Pharmacist, Lab Technician, Billing Officer, and Patient
            are ready for the upcoming feature branches.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <Stethoscope className="w-5 h-5 text-teal-600 mb-2" />
              <div className="font-semibold text-sm text-slate-900">8 Clinical &amp; Ops Roles</div>
              <div className="text-xs text-slate-500 mt-1">
                Complete RBAC workflows across OPD, IPD, Lab &amp; Pharmacy
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <Database className="w-5 h-5 text-sky-600 mb-2" />
              <div className="font-semibold text-sm text-slate-900">MySQL 8.0 Schema</div>
              <div className="text-xs text-slate-500 mt-1">
                Normalized tables with automated migrations &amp; seed data
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <img
            src="/images/login-hero.jpg"
            alt="Hospital Management Illustration"
            className="w-full h-72 md:h-80 object-cover"
          />
          <div className="p-4 border-t border-slate-100 bg-slate-50/60">
            <img
              src="/images/medical-banner.jpg"
              alt="Medical Banner"
              className="w-full h-16 object-cover rounded-lg"
            />
          </div>
        </div>
      </main>
    </div>
  );
}
