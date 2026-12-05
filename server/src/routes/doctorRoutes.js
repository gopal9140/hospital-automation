import { Router } from 'express';
import { z } from 'zod';
import {
  callNextPatient,
  getDoctorCatalogs,
  getDoctorOverview,
  getPatientEmr,
  listDoctorPrescriptions,
  startConsultation,
  submitConsultation,
} from '../controllers/doctorController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, authorizeRoles('DOCTOR', 'ADMIN'));

const consultationSchema = z.object({
  appointmentId: z.number().int().positive(),
  chiefComplaint: z.string().min(2, 'Chief complaint is required'),
  clinicalNotes: z.string().optional().nullable(),
  diagnosis: z.string().min(2, 'Diagnosis is required').max(255),
  icdCode: z.string().max(32).optional().nullable(),
  followUpDate: z.string().optional().nullable(),
  advice: z.string().optional().nullable(),
  vitals: z
    .object({
      temperatureC: z.number().optional().nullable(),
      bpSystolic: z.number().int().optional().nullable(),
      bpDiastolic: z.number().int().optional().nullable(),
      heartRate: z.number().int().optional().nullable(),
      spo2Percent: z.number().int().optional().nullable(),
      weightKg: z.number().optional().nullable(),
    })
    .optional()
    .nullable(),
  prescriptionItems: z
    .array(
      z.object({
        medicineId: z.number().int().positive().optional().nullable(),
        medicineName: z.string().min(1),
        dosage: z.string().min(1),
        frequency: z.string().min(1),
        durationDays: z.number().int().positive().optional(),
        quantityPrescribed: z.number().int().positive().optional(),
        instructions: z.string().optional().nullable(),
      })
    )
    .optional(),
  prescriptionNotes: z.string().optional().nullable(),
  labTestIds: z.array(z.number().int().positive()).optional(),
  labPriority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
  labClinicalNotes: z.string().optional().nullable(),
});

router.get('/overview', getDoctorOverview);
router.post('/queue/call-next', callNextPatient);
router.get('/catalogs', getDoctorCatalogs);
router.get('/patients/:patientId/emr', getPatientEmr);
router.patch('/appointments/:appointmentId/start', startConsultation);
router.post('/consultations', validateBody(consultationSchema), submitConsultation);
router.get('/prescriptions', listDoctorPrescriptions);

export default router;
