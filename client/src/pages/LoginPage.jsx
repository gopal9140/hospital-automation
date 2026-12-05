import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../api/authApi.js';
import { ROLE_HOME_ROUTES, ROLE_META } from '../config/roleConfig.js';

export default function LoginPage() {
  const { user, isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [demoPassword, setDemoPassword] = useState('Password@123');

  useEffect(() => {
    let mounted = true;
    authApi
      .getDemoAccounts()
      .then((data) => {
        if (mounted && data?.accounts) {
          setDemoAccounts(data.accounts);
          if (data.defaultPassword) setDemoPassword(data.defaultPassword);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  if (isAuthenticated && user) {
    return <Navigate to={ROLE_HOME_ROUTES[user.role] || '/'} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const signedInUser = await login({ email, password });
      navigate(ROLE_HOME_ROUTES[signedInUser.role] || '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoFill = (accountEmail) => {
    setEmail(accountEmail);
    setPassword(demoPassword);
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-2">
      {/* Left Hero Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-900 text-white relative overflow-hidden p-10">
        <img
          src="/images/login-hero.jpg"
          alt="MedCore Hospital Care"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/70 to-teal-950/60" />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src="/images/hospital-logo.jpg"
            alt="MedCore HMS"
            className="w-11 h-11 rounded-xl bg-white p-1 object-contain"
          />
          <div>
            <div className="text-xl font-bold tracking-tight">MedCore HMS</div>
            <div className="text-xs text-teal-200">Integrated Hospital Management Platform</div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-200 text-xs font-semibold">
            8 Role-Based Dashboards
          </span>
          <h2 className="text-3xl font-bold leading-tight">
            Seamless Day-to-Day Hospital Operations Across Every Department
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            Unified clinical EMR, OPD token queues, IPD bed management, laboratory diagnostics,
            pharmacy inventory, billing, and patient self-service in one secure portal.
          </p>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <img
              src="/images/hospital-logo.jpg"
              alt="MedCore HMS"
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white p-1 object-contain"
            />
            <div>
              <div className="font-bold text-slate-900">MedCore HMS</div>
              <div className="text-xs text-slate-500">Hospital Portal</div>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900">Sign in to your workspace</h1>
            <p className="text-sm text-slate-500 mt-1">
              Enter your hospital staff or patient credentials below.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="doctor@medcore.hms"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold text-sm shadow-xs transition cursor-pointer"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="text-center text-sm text-slate-600">
            New patient?{' '}
            <Link to="/register" className="font-semibold text-teal-600 hover:text-teal-700">
              Create a Patient Account
            </Link>
          </div>

          {demoAccounts.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 uppercase tracking-wide">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  Quick Demo Role Switcher
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-mono">
                  <KeyRound className="w-3 h-3" />
                  {demoPassword}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {demoAccounts.map((acc) => {
                  const meta = ROLE_META[acc.role];
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleDemoFill(acc.email)}
                      className="text-left p-2 rounded-lg border border-slate-200 hover:border-teal-400 hover:bg-teal-50/40 transition cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {meta?.label || acc.roleName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{acc.email}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
