import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, MessageSquare, UserCog, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_HOME_ROUTES, ROLE_META } from '../config/roleConfig.js';
import { notificationApi } from '../api/notificationApi.js';

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [waLive, setWaLive] = useState(false);

  const meta = ROLE_META[user?.role] || ROLE_META.PATIENT;
  const homeRoute = ROLE_HOME_ROUTES[user?.role] || '/';

  const fetchNotifSummary = useCallback(async () => {
    try {
      const res = await notificationApi.getNotifications({ scope: 'mine', unreadOnly: 'true' });
      setUnreadCount(res.unreadCount || 0);
      setWaLive(Boolean(res.whatsappLiveEnabled));
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  useEffect(() => {
    fetchNotifSummary();
    const interval = setInterval(fetchNotifSummary, 20000);
    const onUpdated = () => fetchNotifSummary();
    window.addEventListener('hms:notifications-updated', onUpdated);
    return () => {
      clearInterval(interval);
      window.removeEventListener('hms:notifications-updated', onUpdated);
    };
  }, [fetchNotifSummary]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-slate-200 flex items-center justify-between">
        <Link to={homeRoute} className="flex items-center gap-3">
          <img
            src="/images/hospital-logo.jpg"
            alt="MedCore HMS"
            className="w-10 h-10 rounded-xl object-contain border border-slate-200 bg-white p-1"
          />
          <div>
            <div className="font-bold text-slate-900 leading-tight">MedCore HMS</div>
            <div className="text-[11px] text-slate-500 font-medium">Hospital Operations</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.badgeClass}`}
        >
          {meta.label}
        </span>
      </div>

      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {meta.nav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === homeRoute}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-teal-50 text-teal-700 border border-teal-200/80'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.branch && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                  Soon
                </span>
              )}
            </NavLink>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-200 space-y-1">
          <NavLink
            to="/notifications"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                isActive
                  ? 'bg-teal-50 text-teal-700 border border-teal-200/80'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <span className="flex items-center gap-3">
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Messages &amp; WhatsApp</span>
            </span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </NavLink>
          <NavLink
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                isActive
                  ? 'bg-teal-50 text-teal-700 border border-teal-200/80'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <UserCog className="w-4 h-4 shrink-0" />
            <span>Profile &amp; Password</span>
          </NavLink>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <div className="mb-3">
          <div className="text-sm font-semibold text-slate-900 truncate">{user?.fullName}</div>
          <div className="text-xs text-slate-500 truncate">{user?.email}</div>
          {(user?.employeeCode || user?.uhid) && (
            <div className="text-[11px] font-mono text-teal-700 mt-0.5">
              {user.employeeCode || user.uhid}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 bg-white border-r border-slate-200 shrink-0">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-xl z-10">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                {meta.label} Workspace
              </h1>
              {user?.departmentName && (
                <p className="text-xs text-slate-500">{user.departmentName} Department</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/notifications"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                waLive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-teal-50 text-teal-700 border-teal-200'
              }`}
              title="WhatsApp Notification Mode"
            >
              <MessageSquare className="w-3 h-3" />
              {waLive ? 'WA Live' : 'WA Sandbox'}
            </Link>

            <Link
              to="/notifications"
              className="relative p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
              title="View Portal & WhatsApp Messages"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </Link>

            <Link
              to="/profile"
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 transition"
            >
              <UserCog className="w-3.5 h-3.5" />
              Account
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
