import { Router } from 'express';
import { z } from 'zod';
import {
  addBed,
  createDepartment,
  createUser,
  createWard,
  deleteBed,
  deleteDoctorSchedule,
  deleteWard,
  getAdminOverview,
  listAuditLogs,
  listDepartments,
  listDoctorSchedules,
  listRoles,
  listUsers,
  listWardsWithBeds,
  resetUserPassword,
  updateBedStatus,
  updateDepartment,
  updateUser,
  updateWard,
  upsertDoctorSchedule,
} from '../controllers/adminController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(authenticate, authorizeRoles('ADMIN'));

const createUserSchema = z.object({
  roleCode: z.enum([
    'ADMIN',
    'DOCTOR',
    'NURSE',
    'RECEPTIONIST',
    'PHARMACIST',
    'LAB_TECH',
    'BILLING',
    'PATIENT',
  ]),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(30).optional().nullable(),
  password: z.string().min(8),
  departmentId: z.number().int().positive().optional().nullable(),
  employeeCode: z.string().max(40).optional().nullable(),
  specialization: z.string().max(120).optional().nullable(),
  qualification: z.string().max(150).optional().nullable(),
  licenseNumber: z.string().max(80).optional().nullable(),
  consultationFee: z.number().nonnegative().optional().nullable(),
});

const updateUserSchema = z.object({
  roleCode: z
    .enum([
      'ADMIN',
      'DOCTOR',
      'NURSE',
      'RECEPTIONIST',
      'PHARMACIST',
      'LAB_TECH',
      'BILLING',
      'PATIENT',
    ])
    .optional(),
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(30).optional().nullable(),
  isActive: z.boolean().optional(),
  departmentId: z.number().int().positive().optional().nullable(),
  specialization: z.string().max(120).optional().nullable(),
  qualification: z.string().max(150).optional().nullable(),
  licenseNumber: z.string().max(80).optional().nullable(),
  consultationFee: z.number().nonnegative().optional().nullable(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

const departmentSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional().nullable(),
  consultationFee: z.number().nonnegative().optional(),
});

const updateDepartmentSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
  consultationFee: z.number().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

const scheduleSchema = z.object({
  doctorUserId: z.number().int().positive(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM format'),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM format'),
  slotDurationMinutes: z.number().int().min(5).max(120).optional(),
  maxPatients: z.number().int().min(1).max(200).optional(),
});

const wardSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(100),
  wardType: z.enum(['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'NICU', 'EMERGENCY', 'MATERNITY']),
  floor: z.string().max(30).optional().nullable(),
  dailyRate: z.number().nonnegative().optional(),
});

const updateWardSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  wardType: z
    .enum(['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'NICU', 'EMERGENCY', 'MATERNITY'])
    .optional(),
  floor: z.string().max(30).optional().nullable(),
  dailyRate: z.number().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

const bedSchema = z.object({
  bedNumber: z.string().min(1).max(30),
});

const bedStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'CLEANING', 'MAINTENANCE']),
});

router.get('/overview', getAdminOverview);
router.get('/roles', listRoles);
router.get('/users', listUsers);
router.post('/users', validateBody(createUserSchema), createUser);
router.patch('/users/:id', validateBody(updateUserSchema), updateUser);
router.post('/users/:id/reset-password', validateBody(resetPasswordSchema), resetUserPassword);

router.get('/departments', listDepartments);
router.post('/departments', validateBody(departmentSchema), createDepartment);
router.patch('/departments/:id', validateBody(updateDepartmentSchema), updateDepartment);

router.get('/schedules', listDoctorSchedules);
router.post('/schedules', validateBody(scheduleSchema), upsertDoctorSchedule);
router.delete('/schedules/:id', deleteDoctorSchedule);

router.get('/wards', listWardsWithBeds);
router.post('/wards', validateBody(wardSchema), createWard);
router.patch('/wards/:id', validateBody(updateWardSchema), updateWard);
router.delete('/wards/:id', deleteWard);
router.post('/wards/:wardId/beds', validateBody(bedSchema), addBed);
router.patch('/beds/:bedId', validateBody(bedStatusSchema), updateBedStatus);
router.delete('/beds/:bedId', deleteBed);

router.get('/audit-logs', listAuditLogs);

export default router;
