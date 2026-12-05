import { pool } from '../config/db.js';
import { env } from '../config/env.js';

function normalizePhoneForWhatsApp(rawPhone) {
  if (!rawPhone) return '';
  const digits = String(rawPhone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `${env.whatsapp.defaultCountryCode}${digits}`;
  }
  return digits;
}

/**
 * Reads WhatsApp integration settings from system_settings with .env fallbacks.
 */
export async function getWhatsAppSettings() {
  const [rows] = await pool.query(
    `SELECT setting_key, setting_value
     FROM system_settings
     WHERE setting_key IN ('whatsapp_live_enabled', 'whatsapp_phone_number_id', 'whatsapp_access_token')`
  );
  const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));

  const liveEnabled = map.whatsapp_live_enabled === 'true';
  const phoneNumberId = map.whatsapp_phone_number_id || env.whatsapp.phoneNumberId || '';
  const accessToken = map.whatsapp_access_token || env.whatsapp.accessToken || '';

  return {
    liveEnabled,
    phoneNumberId,
    accessToken,
    hasCredentials: Boolean(phoneNumberId && accessToken),
  };
}

/**
 * Persists a portal notification for every recipient and optionally dispatches a live WhatsApp message
 * when Admin has toggled WhatsApp Live Integration ON.
 */
export async function sendNotification({
  recipientUserId = null,
  recipientRole = null,
  recipientPhone = null,
  recipientName = null,
  eventType,
  title,
  message,
}) {
  try {
    const settings = await getWhatsAppSettings();
    let channel = 'WHATSAPP_SANDBOX';
    let deliveryStatus = 'DELIVERED_TO_PORTAL';
    let providerResponse = {
      mode: 'SANDBOX',
      note: 'WhatsApp Live toggle is OFF — message delivered to recipient portal inbox.',
    };

    const normalizedPhone = normalizePhoneForWhatsApp(recipientPhone);

    if (settings.liveEnabled) {
      if (!normalizedPhone) {
        channel = 'PORTAL';
        deliveryStatus = 'DELIVERED_TO_PORTAL';
        providerResponse = {
          mode: 'LIVE_SKIPPED_NO_PHONE',
          note: 'No phone number on file; delivered to portal inbox.',
        };
      } else if (!settings.hasCredentials) {
        channel = 'WHATSAPP_LIVE';
        deliveryStatus = 'FAILED';
        providerResponse = {
          mode: 'LIVE_MISSING_CREDENTIALS',
          error: 'WhatsApp Phone Number ID or Access Token is not configured.',
        };
      } else {
        channel = 'WHATSAPP_LIVE';
        try {
          const endpoint = `https://graph.facebook.com/${env.whatsapp.apiVersion}/${settings.phoneNumberId}/messages`;
          const resp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${settings.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: normalizedPhone,
              type: 'text',
              text: { body: `${title}\n\n${message}` },
            }),
          });
          const respBody = await resp.json().catch(() => ({}));
          if (resp.ok) {
            deliveryStatus = 'SENT_LIVE';
            providerResponse = { mode: 'LIVE', to: normalizedPhone, response: respBody };
          } else {
            deliveryStatus = 'FAILED';
            providerResponse = { mode: 'LIVE', status: resp.status, error: respBody };
          }
        } catch (networkErr) {
          deliveryStatus = 'FAILED';
          providerResponse = { mode: 'LIVE', error: networkErr.message };
        }
      }
    }

    const [insertRes] = await pool.query(
      `INSERT INTO notifications
       (recipient_user_id, recipient_role, recipient_phone, recipient_name,
        event_type, title, message, channel, delivery_status, provider_response)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        recipientUserId,
        recipientRole,
        recipientPhone || null,
        recipientName || null,
        eventType,
        title,
        message,
        channel,
        deliveryStatus,
        JSON.stringify(providerResponse),
      ]
    );

    return {
      id: insertRes.insertId,
      channel,
      deliveryStatus,
    };
  } catch (err) {
    console.warn(`[Notification] Failed to dispatch ${eventType}: ${err.message}`);
    return null;
  }
}
