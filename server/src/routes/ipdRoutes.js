import { Router } from 'express';
import { z } from 'zod';
import {
  addMarEntry,
  addNursingNote,
  admitPatient,
  dischargePatient,
  getAdmissionCareLog,
  getIpdOverview,
  listVitals,
  recordVitals,
  transferBed,
  updateWardBedStatus,
} from '../controllers/ipdController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

const admitSchema = z.object({
  patientId: z.number().int().positive(),
  doctorUserId: z.number().int().positive(),
  bedId: z.number().int().positive(),
  admissionReason: z.string().min(2).max(500),
  appointmentId: z.number().int().positive().optional().nullable(),
  completeAppointment: z.boolean().optional(),
});

const transferSchema = z.object({
  targetBedId: z.number().int().positive(),
});

const dischargeSchema = z.object({
  dischargeSummary: z.string().max(2000).optional().nullable(),
});

const bedStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'CLEANING', 'MAINTENANCE']),
});

const vitalsSchema = z.object({
  patientId: z.number().int().positive(),
  admissionId: z.number().int().positive().optional().nullable(),
  appointmentId: z.number().int().positive().optional().nullable(),
  temperatureC: z.number().optional().nullable(),
  bpSystolic: z.number().int().optional().nullable(),
  bpDiastolic: z.number().int().optional().nullable(),
  heartRate: z.number().int().optional().nullable(),
  respiratoryRate: z.number().int().optional().nullable(),
  spo2Percent: z.number().int().optional().nullable(),
  weightKg: z.number().optional().nullable(),
  heightCm: z.number().optional().nullable(),
  notes: z.string().max(255).optional().nullable(),
});

const noteSchema = z.object({
  shift: z.enum(['MORNING', 'EVENING', 'NIGHT']).optional(),
  note: z.string().min(2).max(2000),
});

const marSchema = z.object({
  medicationName: z.string().min(2).max(150),
  dosage: z.string().min(1).max(80),
  route: z.enum(['ORAL', 'IV', 'IM', 'SC', 'TOPICAL', 'INHALED']).optional(),
  notes: z.string().max(255).optional().nullable(),
});

router.get('/overview', authorizeRoles('NURSE', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'), getIpdOverview);
router.post(
  '/admissions',
  authorizeRoles('NURSE', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  validateBody(admitSchema),
  admitPatient
);
router.patch(
  '/admissions/:id/transfer',
  authorizeRoles('NURSE', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  validateBody(transferSchema),
  transferBed
);
router.patch(
  '/admissions/:id/discharge',
  authorizeRoles('NURSE', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  validateBody(dischargeSchema),
  dischargePatient
);
router.patch(
  '/beds/:bedId/status',
  authorizeRoles('NURSE', 'RECEPTIONIST', 'ADMIN'),
  validateBody(bedStatusSchema),
  updateWardBedStatus
);

router.get('/vitals', authorizeRoles('NURSE', 'DOCTOR', 'ADMIN'), listVitals);
router.post('/vitals', authorizeRoles('NURSE', 'DOCTOR', 'ADMIN'), validateBody(vitalsSchema), recordVitals);

router.get('/admissions/:id/care-log', authorizeRoles('NURSE', 'DOCTOR', 'ADMIN'), getAdmissionCareLog);
router.post(
  '/admissions/:id/notes',
  authorizeRoles('NURSE', 'DOCTOR', 'ADMIN'),
  validateBody(noteSchema),
  addNursingNote
);
router.post(
  '/admissions/:id/mar',
  authorizeRoles('NURSE', 'DOCTOR', 'ADMIN'),
  validateBody(marSchema),
  addMarEntry
);

export default router;
