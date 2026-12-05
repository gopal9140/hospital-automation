import { Router } from 'express';
import { z } from 'zod';
import {
  createLabCatalogItem,
  createWalkInLabOrder,
  getLabOverview,
  listLabCatalog,
  listLabOrders,
  submitLabResults,
  updateLabCatalogItem,
  updateLabOrderStatus,
} from '../controllers/labController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, authorizeRoles('LAB_TECH', 'ADMIN'));

const walkInOrderSchema = z.object({
  patientId: z.number().int().positive(),
  testIds: z.array(z.number().int().positive()).min(1, 'Select at least one test'),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
  clinicalNotes: z.string().max(500).optional().nullable(),
});

const statusSchema = z.object({
  status: z.enum(['ORDERED', 'SAMPLE_COLLECTED', 'IN_PROGRESS', 'CANCELLED']),
});

const resultsSchema = z.object({
  markCompleted: z.boolean().optional(),
  items: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        resultValue: z.string().max(120).optional().nullable(),
        isAbnormal: z.boolean().optional(),
        remarks: z.string().max(500).optional().nullable(),
      })
    )
    .min(1),
});

const catalogCreateSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(150),
  category: z.string().min(2).max(80),
  sampleType: z.string().max(60).optional(),
  normalRange: z.string().max(120).optional().nullable(),
  unit: z.string().max(40).optional().nullable(),
  price: z.number().nonnegative(),
});

const catalogUpdateSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  category: z.string().min(2).max(80).optional(),
  sampleType: z.string().max(60).optional(),
  normalRange: z.string().max(120).optional().nullable(),
  unit: z.string().max(40).optional().nullable(),
  price: z.number().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

router.get('/overview', getLabOverview);
router.get('/orders', listLabOrders);
router.post('/orders', validateBody(walkInOrderSchema), createWalkInLabOrder);
router.patch('/orders/:id/status', validateBody(statusSchema), updateLabOrderStatus);
router.post('/orders/:id/results', validateBody(resultsSchema), submitLabResults);

router.get('/catalog', listLabCatalog);
router.post('/catalog', validateBody(catalogCreateSchema), createLabCatalogItem);
router.patch('/catalog/:id', validateBody(catalogUpdateSchema), updateLabCatalogItem);

export default router;
