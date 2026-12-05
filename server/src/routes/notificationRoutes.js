import { Router } from 'express';
import { z } from 'zod';
import {
  getWhatsAppConfig,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  sendTestNotification,
  updateWhatsAppConfig,
} from '../controllers/notificationController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

const updateSettingsSchema = z.object({
  whatsappLiveEnabled: z.boolean().optional(),
  phoneNumberId: z.string().max(120).optional().nullable(),
  accessToken: z.string().max(500).optional(),
});

const testNotificationSchema = z.object({
  recipientUserId: z.number().int().positive().optional(),
  phone: z.string().max(30).optional().nullable(),
  message: z.string().max(500).optional(),
});

router.get('/', listMyNotifications);
router.patch('/:id/read', markNotificationRead);
router.post('/mark-all-read', markAllNotificationsRead);

router.get('/whatsapp-settings', authorizeRoles('ADMIN'), getWhatsAppConfig);
router.patch(
  '/whatsapp-settings',
  authorizeRoles('ADMIN'),
  validateBody(updateSettingsSchema),
  updateWhatsAppConfig
);
router.post(
  '/test',
  authorizeRoles('ADMIN'),
  validateBody(testNotificationSchema),
  sendTestNotification
);

export default router;
