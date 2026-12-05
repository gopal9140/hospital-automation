import { Router } from 'express';
import { z } from 'zod';
import {
  cancelInvoice,
  createInvoice,
  getBillingOverview,
  getPatientBillableSummary,
  listInvoices,
  recordPayment,
} from '../controllers/billingController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, authorizeRoles('BILLING', 'ADMIN'));

const createInvoiceSchema = z.object({
  patientId: z.number().int().positive(),
  appointmentId: z.number().int().positive().optional().nullable(),
  admissionId: z.number().int().positive().optional().nullable(),
  discountAmount: z.number().nonnegative().optional(),
  taxAmount: z.number().nonnegative().optional(),
  notes: z.string().max(255).optional().nullable(),
  items: z
    .array(
      z.object({
        category: z.enum(['CONSULTATION', 'ROOM_CHARGE', 'LAB_TEST', 'PHARMACY', 'PROCEDURE', 'OTHER']),
        description: z.string().min(2).max(200),
        quantity: z.number().int().positive(),
        unitPrice: z.number().nonnegative(),
      })
    )
    .min(1, 'Add at least one invoice line item'),
  initialPayment: z
    .object({
      amount: z.number().nonnegative(),
      paymentMethod: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'INSURANCE']),
      referenceNumber: z.string().max(80).optional().nullable(),
    })
    .optional()
    .nullable(),
});

const paymentSchema = z.object({
  amount: z.number().positive(),
  paymentMethod: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'INSURANCE']),
  referenceNumber: z.string().max(80).optional().nullable(),
});

router.get('/overview', getBillingOverview);
router.get('/patients/:patientId/billable-summary', getPatientBillableSummary);
router.get('/invoices', listInvoices);
router.post('/invoices', validateBody(createInvoiceSchema), createInvoice);
router.post('/invoices/:id/payments', validateBody(paymentSchema), recordPayment);
router.patch('/invoices/:id/cancel', cancelInvoice);

export default router;
