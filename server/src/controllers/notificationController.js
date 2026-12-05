import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { getWhatsAppSettings, sendNotification } from '../utils/notificationService.js';

function buildRecipientScope(user) {
  if (user.role === 'PATIENT') {
    return {
      clause: 'recipient_user_id = ?',
      params: [user.id],
    };
  }
  return {
    clause: '(recipient_user_id = ? OR (recipient_user_id IS NULL AND recipient_role = ?))',
    params: [user.id, user.role],
  };
}

export const listMyNotifications = asyncHandler(async (req, res) => {
  const { scope = 'mine', unreadOnly } = req.query;
  const settings = await getWhatsAppSettings();
  const recipientScope = buildRecipientScope(req.user);

  if (scope === 'all' && req.user.role === 'ADMIN') {
    const [notifications] = await pool.query(
      `SELECT
         id, recipient_user_id AS recipientUserId, recipient_role AS recipientRole,
         recipient_phone AS recipientPhone, recipient_name AS recipientName,
         event_type AS eventType, title, message, channel,
         delivery_status AS deliveryStatus, provider_response AS providerResponse,
         is_read AS isRead, created_at AS createdAt
       FROM notifications
       ORDER BY created_at DESC, id DESC
       LIMIT 150`
    );

    const [[unreadRow]] = await pool.query(
      `SELECT COUNT(*) AS unreadCount
       FROM notifications
       WHERE is_read = 0 AND ${recipientScope.clause}`,
      recipientScope.params
    );

    return res.json({
      success: true,
      whatsappLiveEnabled: settings.liveEnabled,
      unreadCount: Number(unreadRow.unreadCount || 0),
      notifications,
    });
  }

  const unreadFilter = unreadOnly === 'true' ? 'AND is_read = 0' : '';
  const [notifications] = await pool.query(
    `SELECT
       id, recipient_user_id AS recipientUserId, recipient_role AS recipientRole,
       recipient_phone AS recipientPhone, recipient_name AS recipientName,
       event_type AS eventType, title, message, channel,
       delivery_status AS deliveryStatus, provider_response AS providerResponse,
       is_read AS isRead, created_at AS createdAt
     FROM notifications
     WHERE ${recipientScope.clause}
       ${unreadFilter}
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    recipientScope.params
  );

  const [[unreadRow]] = await pool.query(
    `SELECT COUNT(*) AS unreadCount
     FROM notifications
     WHERE is_read = 0 AND ${recipientScope.clause}`,
    recipientScope.params
  );

  res.json({
    success: true,
    whatsappLiveEnabled: settings.liveEnabled,
    unreadCount: Number(unreadRow.unreadCount || 0),
    notifications,
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const recipientScope = buildRecipientScope(req.user);
  const [result] = await pool.query(
    `UPDATE notifications
     SET is_read = 1
     WHERE id = ? AND ${recipientScope.clause}`,
    [id, ...recipientScope.params]
  );

  if (result.affectedRows === 0) {
    throw new AppError('Notification not found.', 404);
  }

  res.json({ success: true });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const recipientScope = buildRecipientScope(req.user);
  await pool.query(
    `UPDATE notifications
     SET is_read = 1
     WHERE is_read = 0 AND ${recipientScope.clause}`,
    recipientScope.params
  );
  res.json({ success: true, message: 'All messages marked as read.' });
});

export const getWhatsAppConfig = asyncHandler(async (_req, res) => {
  const settings = await getWhatsAppSettings();
  res.json({
    success: true,
    whatsappLiveEnabled: settings.liveEnabled,
    phoneNumberId: settings.phoneNumberId,
    hasAccessToken: Boolean(settings.accessToken),
  });
});

export const updateWhatsAppConfig = asyncHandler(async (req, res) => {
  const { whatsappLiveEnabled, phoneNumberId, accessToken } = req.body;

  const updates = [];
  if (typeof whatsappLiveEnabled === 'boolean') {
    updates.push(['whatsapp_live_enabled', whatsappLiveEnabled ? 'true' : 'false']);
  }
  if (phoneNumberId !== undefined) {
    updates.push(['whatsapp_phone_number_id', phoneNumberId?.trim() || '']);
  }
  if (accessToken !== undefined && accessToken.trim() !== '') {
    updates.push(['whatsapp_access_token', accessToken.trim()]);
  }

  for (const [key, value] of updates) {
    await pool.query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by_user_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         setting_value = VALUES(setting_value),
         updated_by_user_id = VALUES(updated_by_user_id)`,
      [key, value, req.user.id]
    );
  }

  await logAudit({
    userId: req.user.id,
    action: 'WHATSAPP_SETTINGS_UPDATED',
    entityType: 'SYSTEM_SETTING',
    entityId: 'whatsapp_live_enabled',
    details: { whatsappLiveEnabled },
    ipAddress: req.ip,
  });

  const latest = await getWhatsAppSettings();
  res.json({
    success: true,
    whatsappLiveEnabled: latest.liveEnabled,
    phoneNumberId: latest.phoneNumberId,
    hasAccessToken: Boolean(latest.accessToken),
    message: latest.liveEnabled
      ? 'WhatsApp Live Integration is now ENABLED.'
      : 'WhatsApp Live Integration is OFF (Portal Sandbox Mode active).',
  });
});

export const sendTestNotification = asyncHandler(async (req, res) => {
  const { recipientUserId, phone, message } = req.body;

  let targetUser = req.user;
  if (recipientUserId) {
    const [[row]] = await pool.query(
      `SELECT u.id, u.full_name AS fullName, u.phone, r.code AS role
       FROM users u INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? LIMIT 1`,
      [recipientUserId]
    );
    if (!row) throw new AppError('Target user not found.', 404);
    targetUser = row;
  }

  const result = await sendNotification({
    recipientUserId: targetUser.id,
    recipientRole: targetUser.role,
    recipientPhone: phone || targetUser.phone,
    recipientName: targetUser.fullName,
    eventType: 'SYSTEM_TEST',
    title: 'MedCore HMS Test Notification',
    message:
      message?.trim() ||
      `Hello ${targetUser.fullName}, this is a test WhatsApp/Portal notification from MedCore HMS.`,
  });

  res.status(201).json({
    success: true,
    result,
    message:
      result?.channel === 'WHATSAPP_LIVE'
        ? `Live WhatsApp dispatch status: ${result.deliveryStatus}`
        : 'Sandbox message delivered to recipient portal inbox.',
  });
});
