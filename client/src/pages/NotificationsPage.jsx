import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  Settings2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { notificationApi } from '../api/notificationApi.js';
import PageHeader from '../components/PageHeader.jsx';

const CHANNEL_BADGES = {
  WHATSAPP_SANDBOX: 'bg-teal-50 text-teal-700 border-teal-200',
  WHATSAPP_LIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PORTAL: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [scope, setScope] = useState(isAdmin ? 'all' : 'mine');
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  // Admin WhatsApp config state
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [hasAccessToken, setHasAccessToken] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState('');
  const [testPhone, setTestPhone] = useState(user?.phone || '');
  const [sendingTest, setSendingTest] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationApi.getNotifications({ scope });
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
      setLiveEnabled(Boolean(res.whatsappLiveEnabled));
    } finally {
      setLoading(false);
    }
  }, [scope]);

  const loadAdminConfig = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await notificationApi.getWhatsAppSettings();
      setLiveEnabled(Boolean(res.whatsappLiveEnabled));
      setPhoneNumberId(res.phoneNumberId || '');
      setHasAccessToken(Boolean(res.hasAccessToken));
    } catch {
      // Ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    loadNotifications();
    loadAdminConfig();
  }, [loadNotifications, loadAdminConfig]);

  const handleMarkRead = async (id) => {
    await notificationApi.markRead(id);
    window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await notificationApi.markAllRead();
    window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
    loadNotifications();
  };

  const handleToggleLive = async () => {
    setSavingConfig(true);
    setConfigMsg('');
    try {
      const res = await notificationApi.updateWhatsAppSettings({
        whatsappLiveEnabled: !liveEnabled,
      });
      setLiveEnabled(Boolean(res.whatsappLiveEnabled));
      setConfigMsg(res.message);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
    } catch (err) {
      setConfigMsg(err.response?.data?.message || 'Failed to toggle WhatsApp mode.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveCredentials = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigMsg('');
    try {
      const res = await notificationApi.updateWhatsAppSettings({
        phoneNumberId,
        ...(accessToken.trim() ? { accessToken } : {}),
      });
      setHasAccessToken(Boolean(res.hasAccessToken));
      setAccessToken('');
      setConfigMsg('WhatsApp Cloud API credentials saved.');
    } catch (err) {
      setConfigMsg(err.response?.data?.message || 'Failed to save credentials.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    setConfigMsg('');
    try {
      const res = await notificationApi.sendTest({ phone: testPhone || null });
      setConfigMsg(res.message);
      window.dispatchEvent(new CustomEvent('hms:notifications-updated'));
      loadNotifications();
    } catch (err) {
      setConfigMsg(err.response?.data?.message || 'Failed to dispatch test notification.');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Portal Messages & WhatsApp Notifications"
        subtitle="Real-time alerts for appointments, check-ins, bed assignments, labs, pharmacy, and billing."
        actions={
          <>
            <button
              type="button"
              onClick={loadNotifications}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                Mark All Read ({unreadCount})
              </button>
            )}
          </>
        }
      />

      {/* Mode Banner */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
          liveEnabled
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-teal-50 border-teal-200 text-teal-900'
        }`}
      >
        <div className="flex items-start gap-3">
          <MessageSquare className="w-5 h-5 mt-0.5 shrink-0" />
          <div>
            <div className="font-bold text-sm">
              {liveEnabled
                ? 'WhatsApp Live Integration: ACTIVE'
                : 'WhatsApp Sandbox Mode: IN-PORTAL DELIVERY ONLY'}
            </div>
            <p className="text-xs opacity-85 mt-0.5">
              {liveEnabled
                ? 'Important hospital alerts are sent to recipient WhatsApp numbers via Meta Cloud API and mirrored in their portal inbox.'
                : 'Live WhatsApp API is switched OFF until go-live. Every WhatsApp notification is stored and visible directly inside each role’s portal inbox.'}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold px-3 py-1 rounded-full bg-white/80 border border-current/20 self-start sm:self-center">
          {liveEnabled ? 'LIVE MODE' : 'SANDBOX MODE'}
        </span>
      </div>

      {/* Admin WhatsApp Toggle & Config */}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <Settings2 className="w-5 h-5 text-teal-600" />
              <div>
                <h3 className="font-bold text-slate-900">Admin WhatsApp Live Switch</h3>
                <p className="text-xs text-slate-500">
                  Toggle live WhatsApp Cloud API delivery ON when ready to go live.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={savingConfig}
              onClick={handleToggleLive}
              className={`relative inline-flex items-center gap-3 px-4 py-2 rounded-xl font-semibold text-xs border transition cursor-pointer ${
                liveEnabled
                  ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                  : 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  liveEnabled ? 'bg-white' : 'bg-slate-400'
                }`}
              />
              {liveEnabled ? 'Live WhatsApp: ON (Click to Pause)' : 'Live WhatsApp: OFF (Click to Enable)'}
            </button>
          </div>

          {configMsg && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              {configMsg}
            </div>
          )}

          <div className="grid lg:grid-cols-2 gap-6">
            <form onSubmit={handleSaveCredentials} className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Meta WhatsApp Cloud API Credentials
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Phone Number ID
                </label>
                <input
                  type="text"
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Access Token {hasAccessToken && <span className="text-emerald-600">(Configured)</span>}
                </label>
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={hasAccessToken ? 'Leave blank to keep existing token' : 'Paste Meta Graph API token'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={savingConfig}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Save WhatsApp Config
              </button>
            </form>

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Test Dispatch
              </div>
              <p className="text-xs text-slate-500">
                Send a sample notification using the current mode ({liveEnabled ? 'Live WhatsApp' : 'Portal Sandbox'}).
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="Phone number (e.g. 9800000001)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={handleSendTest}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingTest ? 'Sending...' : 'Send Test'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Scope Tabs */}
      {isAdmin && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              scope === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            All Hospital Dispatch Log
          </button>
          <button
            type="button"
            onClick={() => setScope('mine')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              scope === 'mine'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            My Inbox ({unreadCount} unread)
          </button>
        </div>
      )}

      {/* Messages List */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading messages...</div>
        ) : notifications.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            <Bell className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            No notifications received yet. Book an appointment or trigger a hospital event to see
            messages here.
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 ${
                !n.isRead && scope === 'mine' ? 'bg-teal-50/35' : ''
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      CHANNEL_BADGES[n.channel] || CHANNEL_BADGES.PORTAL
                    }`}
                  >
                    {n.channel === 'WHATSAPP_SANDBOX'
                      ? 'WhatsApp (Sandbox -> Portal)'
                      : n.channel === 'WHATSAPP_LIVE'
                      ? `WhatsApp Live (${n.deliveryStatus})`
                      : 'Portal'}
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {n.eventType}
                  </span>
                  {isAdmin && scope === 'all' && (
                    <span className="text-xs text-slate-500">
                      To: <strong className="text-slate-700">{n.recipientName || n.recipientRole}</strong>{' '}
                      {n.recipientRole ? `(${n.recipientRole})` : ''}
                    </span>
                  )}
                </div>

                <h4 className="font-bold text-slate-900 text-sm">{n.title}</h4>
                <p className="text-sm text-slate-600 leading-relaxed">{n.message}</p>

                <div className="flex items-center gap-4 text-xs text-slate-400 pt-1">
                  <span>{new Date(n.createdAt).toLocaleString()}</span>
                  {n.recipientPhone && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3" />
                      {n.recipientPhone}
                    </span>
                  )}
                </div>
              </div>

              {!n.isRead && (n.recipientUserId === user?.id || (!n.recipientUserId && n.recipientRole === user?.role)) && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(n.id)}
                  className="self-start px-3 py-1.5 rounded-lg border border-teal-200 bg-white hover:bg-teal-50 text-teal-700 text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
