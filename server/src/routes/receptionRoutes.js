import { Router } from 'express';
import { z } from 'zod';
import {
  createAppointment,
  getPatientById,
  getReceptionOverview,
  listAppointments,
  listDoctorsAndDepartments,
  listPatients,
  registerPatientByDesk,
  rescheduleAppointment,
  updateAppointmentStatus,
  updatePatient,
} from '../controllers/receptionController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

const patientSchema = z.object({
  fullName: z.string().min(2).max(120),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  bloodGroup: z
    .enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN'])
    .optional(),
  phone: z.string().min(7).max(30),
  email: z.string().email().optional().nullable().or(z.literal('')),
  address: z.string().max(400).optional().nullable(),
  emergencyContactName: z.string().max(120).optional().nullable(),
  emergencyContactPhone: z.string().max(30).optional().nullable(),
  allergies: z.string().max(400).optional().nullable(),
  chronicConditions: z.string().max(400).optional().nullable(),
  createPortalAccount: z.boolean().optional(),
  portalPassword: z.string().min(8).optional(),
});

const appointmentSchema = z.object({
  patientId: z.number().int().positive(),
  doctorUserId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date'),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM time'),
  visitType: z.enum(['OPD', 'FOLLOW_UP', 'EMERGENCY']).optional(),
  priority: z.enum(['NORMAL', 'URGENT', 'CRITICAL']).optional(),
  reason: z.string().max(500).optional().nullable(),
  autoCheckIn: z.boolean().optional(),
});

const statusSchema = z.object({
  status: z.enum(['SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW']),
});

const rescheduleSchema = z.object({
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  doctorUserId: z.number().int().positive().optional(),
  departmentId: z.number().int().positive().optional(),
});

router.get('/overview', authorizeRoles('RECEPTIONIST', 'ADMIN'), getReceptionOverview);
router.get(
  '/doctors-departments',
  authorizeRoles('RECEPTIONIST', 'ADMIN', 'DOCTOR', 'NURSE', 'PATIENT'),
  listDoctorsAndDepartments
);

router.get(
  '/patients',
  authorizeRoles('RECEPTIONIST', 'ADMIN', 'DOCTOR', 'NURSE', 'LAB_TECH', 'PHARMACIST', 'BILLING'),
  listPatients
);
router.get(
  '/patients/:id',
  authorizeRoles('RECEPTIONIST', 'ADMIN', 'DOCTOR', 'NURSE'),
  getPatientById
);
router.post(
  '/patients',
  authorizeRoles('RECEPTIONIST', 'ADMIN'),
  validateBody(patientSchema),
  registerPatientByDesk
);
router.patch(
  '/patients/:id',
  authorizeRoles('RECEPTIONIST', 'ADMIN'),
  validateBody(patientSchema.partial()),
  updatePatient
);

router.get(
  '/appointments',
  authorizeRoles('RECEPTIONIST', 'ADMIN', 'DOCTOR', 'NURSE'),
  listAppointments
);
router.post(
  '/appointments',
  authorizeRoles('RECEPTIONIST', 'ADMIN'),
  validateBody(appointmentSchema),
  createAppointment
);
router.patch(
  '/appointments/:id/status',
  authorizeRoles('RECEPTIONIST', 'ADMIN', 'DOCTOR', 'NURSE'),
  validateBody(statusSchema),
  updateAppointmentStatus
);
router.patch(
  '/appointments/:id/reschedule',
  authorizeRoles('RECEPTIONIST', 'ADMIN'),
  validateBody(rescheduleSchema),
  rescheduleAppointment
);

export default router;
