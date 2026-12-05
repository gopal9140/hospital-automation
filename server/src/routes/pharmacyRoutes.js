import { Router } from 'express';
import { z } from 'zod';
import {
  addMedicineBatch,
  cancelPrescription,
  createMedicine,
  dispensePrescription,
  getPharmacyOverview,
  listMedicines,
  listPrescriptions,
} from '../controllers/pharmacyController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, authorizeRoles('PHARMACIST', 'ADMIN'));

const dispenseSchema = z.object({
  items: z
    .array(
      z.object({
        prescriptionItemId: z.number().int().positive(),
        batchId: z.number().int().positive(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1, 'Select at least one medicine batch to dispense'),
});

const createMedicineSchema = z.object({
  sku: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  genericName: z.string().max(150).optional().nullable(),
  category: z.string().min(2).max(80),
  dosageForm: z
    .enum(['TABLET', 'CAPSULE', 'SYRUP', 'INJECTION', 'OINTMENT', 'DROPS', 'INHALER', 'OTHER'])
    .optional(),
  strength: z.string().max(60).optional().nullable(),
  manufacturer: z.string().max(120).optional().nullable(),
  unitPrice: z.number().nonnegative(),
  reorderLevel: z.number().int().nonnegative().optional(),
});

const batchSchema = z.object({
  batchNumber: z.string().min(2).max(60),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD expiry date'),
  quantityAvailable: z.number().int().positive(),
  costPrice: z.number().nonnegative().optional(),
  sellingPrice: z.number().nonnegative().optional(),
});

router.get('/overview', getPharmacyOverview);
router.get('/prescriptions', listPrescriptions);
router.post('/prescriptions/:id/dispense', validateBody(dispenseSchema), dispensePrescription);
router.patch('/prescriptions/:id/cancel', cancelPrescription);

router.get('/medicines', listMedicines);
router.post('/medicines', validateBody(createMedicineSchema), createMedicine);
router.post('/medicines/:id/batches', validateBody(batchSchema), addMedicineBatch);

export default router;
