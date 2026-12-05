import { Router } from 'express';
import { z } from 'zod';
import {
  bookMyAppointment,
  cancelMyAppointment,
  getMyBills,
  getMyMedicalRecords,
  getMyQueueStatus,
  getPatientOverview,
  listMyAppointments,
} from '../controllers/patientPortalController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, authorizeRoles('PATIENT', 'ADMIN'));

const bookSchema = z.object({
  doctorUserId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  reason: z.string().max(400).optional().nullable(),
});

router.get('/overview', getPatientOverview);
router.get('/queue-status', getMyQueueStatus);
router.get('/appointments', listMyAppointments);
router.post('/appointments', validateBody(bookSchema), bookMyAppointment);
router.patch('/appointments/:id/cancel', cancelMyAppointment);
router.get('/records', getMyMedicalRecords);
router.get('/bills', getMyBills);

export default router;
