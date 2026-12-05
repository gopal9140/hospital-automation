import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';

async function hydrateInvoices(invoices) {
  if (invoices.length === 0) return invoices;
  const invIds = invoices.map((i) => i.id);

  const [items] = await pool.query(
    `SELECT id, invoice_id AS invoiceId, category, description, quantity,
            unit_price AS unitPrice, total_price AS totalPrice
     FROM invoice_items
     WHERE invoice_id IN (?)
     ORDER BY id ASC`,
    [invIds]
  );

  const [payments] = await pool.query(
    `SELECT p.id, p.invoice_id AS invoiceId, p.receipt_number AS receiptNumber,
            p.amount, p.payment_method AS paymentMethod, p.reference_number AS referenceNumber,
            p.paid_at AS paidAt, u.full_name AS receivedByName
     FROM payments p
     INNER JOIN users u ON u.id = p.received_by_user_id
     WHERE p.invoice_id IN (?)
     ORDER BY p.paid_at DESC`,
    [invIds]
  );

  const itemMap = new Map();
  for (const it of items) {
    if (!itemMap.has(it.invoiceId)) itemMap.set(it.invoiceId, []);
    itemMap.get(it.invoiceId).push(it);
  }

  const payMap = new Map();
  for (const p of payments) {
    if (!payMap.has(p.invoiceId)) payMap.set(p.invoiceId, []);
    payMap.get(p.invoiceId).push(p);
  }

  for (const inv of invoices) {
    inv.items = itemMap.get(inv.id) || [];
    inv.payments = payMap.get(inv.id) || [];
    inv.balanceDue = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
  }
  return invoices;
}

export const getBillingOverview = asyncHandler(async (_req, res) => {
  const [[payStats]] = await pool.query(`
    SELECT
      COALESCE(SUM(CASE WHEN DATE(paid_at) = CURDATE() THEN amount ELSE 0 END), 0) AS todayCollection,
      COALESCE(SUM(amount), 0) AS totalCollected
    FROM payments
  `);

  const [[invStats]] = await pool.query(`
    SELECT
      COUNT(*) AS totalInvoices,
      SUM(CASE WHEN status IN ('UNPAID', 'PARTIALLY_PAID') THEN 1 ELSE 0 END) AS unpaidInvoicesCount,
      COALESCE(SUM(CASE WHEN status IN ('UNPAID', 'PARTIALLY_PAID') THEN (total_amount - paid_amount) ELSE 0 END), 0) AS pendingDues
    FROM invoices
  `);

  const [methodBreakdown] = await pool.query(`
    SELECT payment_method AS method, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM payments
    GROUP BY payment_method
    ORDER BY total DESC
  `);

  const [recentInvoices] = await pool.query(`
    SELECT
      i.id, i.invoice_number AS invoiceNumber, i.subtotal, i.discount_amount AS discountAmount,
      i.tax_amount AS taxAmount, i.total_amount AS totalAmount, i.paid_amount AS paidAmount,
      i.status, i.created_at AS createdAt,
      p.id AS patientId, p.uhid, p.full_name AS patientName, p.phone AS patientPhone
    FROM invoices i
    INNER JOIN patients p ON p.id = i.patient_id
    ORDER BY i.created_at DESC, i.id DESC
    LIMIT 15
  `);

  await hydrateInvoices(recentInvoices);

  res.json({
    success: true,
    kpis: {
      todayCollection: Number(payStats.todayCollection || 0),
      totalCollected: Number(payStats.totalCollected || 0),
      totalInvoices: Number(invStats.totalInvoices || 0),
      unpaidInvoicesCount: Number(invStats.unpaidInvoicesCount || 0),
      pendingDues: Number(invStats.pendingDues || 0),
    },
    methodBreakdown,
    recentInvoices,
  });
});

export const getPatientBillableSummary = asyncHandler(async (req, res) => {
  const patientId = Number(req.params.patientId);

  const [[patient]] = await pool.query('SELECT id, uhid, full_name AS fullName FROM patients WHERE id = ? LIMIT 1', [
    patientId,
  ]);
  if (!patient) throw new AppError('Patient not found.', 404);

  const suggestedItems = [];

  // Latest OPD appointment fee
  const [appts] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS code,
       DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS date,
       u.full_name AS doctorName, d.name AS deptName,
       COALESCE(sp.consultation_fee, d.consultation_fee, 500) AS fee
     FROM appointments a
     INNER JOIN users u ON u.id = a.doctor_user_id
     INNER JOIN departments d ON d.id = a.department_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     WHERE a.patient_id = ? AND a.status IN ('CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED')
     ORDER BY a.appointment_date DESC
     LIMIT 5`,
    [patientId]
  );
  for (const a of appts) {
    suggestedItems.push({
      category: 'CONSULTATION',
      description: `OPD Consultation — ${a.doctorName} (${a.deptName}, ${a.code})`,
      quantity: 1,
      unitPrice: Number(a.fee),
    });
  }

  // Completed / ordered lab tests
  const [labs] = await pool.query(
    `SELECT lo.order_code AS orderCode, t.name, t.price
     FROM lab_orders lo
     INNER JOIN lab_order_items loi ON loi.lab_order_id = lo.id
     INNER JOIN lab_tests_catalog t ON t.id = loi.lab_test_id
     WHERE lo.patient_id = ? AND lo.status <> 'CANCELLED'
     ORDER BY lo.ordered_at DESC
     LIMIT 20`,
    [patientId]
  );
  for (const l of labs) {
    suggestedItems.push({
      category: 'LAB_TEST',
      description: `${l.name} (${l.orderCode})`,
      quantity: 1,
      unitPrice: Number(l.price),
    });
  }

  // Pharmacy dispenses
  const [dispenses] = await pool.query(
    `SELECT
       rx.rx_code AS rxCode, pi.medicine_name AS medicineName,
       pd.quantity, pd.unit_price AS unitPrice
     FROM pharmacy_dispenses pd
     INNER JOIN prescriptions rx ON rx.id = pd.prescription_id
     INNER JOIN prescription_items pi ON pi.id = pd.prescription_item_id
     WHERE rx.patient_id = ?
     ORDER BY pd.dispensed_at DESC
     LIMIT 20`,
    [patientId]
  );
  for (const d of dispenses) {
    suggestedItems.push({
      category: 'PHARMACY',
      description: `${d.medicineName} (${d.rxCode})`,
      quantity: Number(d.quantity),
      unitPrice: Number(d.unitPrice),
    });
  }

  // IPD admissions room charges
  const [admissions] = await pool.query(
    `SELECT
       a.admission_code AS code, w.name AS wardName, w.daily_rate AS dailyRate,
       GREATEST(1, TIMESTAMPDIFF(DAY, a.admitted_at, COALESCE(a.discharged_at, CURRENT_TIMESTAMP)) + 1) AS days
     FROM admissions a
     INNER JOIN beds b ON b.id = a.bed_id
     INNER JOIN wards w ON w.id = b.ward_id
     WHERE a.patient_id = ?
     ORDER BY a.admitted_at DESC
     LIMIT 5`,
    [patientId]
  );
  for (const adm of admissions) {
    suggestedItems.push({
      category: 'ROOM_CHARGE',
      description: `IPD Bed Charge — ${adm.wardName} (${adm.code})`,
      quantity: Number(adm.days),
      unitPrice: Number(adm.dailyRate),
    });
  }

  res.json({ success: true, patient, suggestedItems });
});

export const listInvoices = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const conditions = [];
  const params = [];

  if (status && status !== 'ALL') {
    conditions.push('i.status = ?');
    params.push(status);
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(i.invoice_number LIKE ? OR p.uhid LIKE ? OR p.full_name LIKE ?)');
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [invoices] = await pool.query(
    `SELECT
       i.id, i.invoice_number AS invoiceNumber, i.subtotal, i.discount_amount AS discountAmount,
       i.tax_amount AS taxAmount, i.total_amount AS totalAmount, i.paid_amount AS paidAmount,
       i.status, i.notes, i.created_at AS createdAt,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.phone AS patientPhone
     FROM invoices i
     INNER JOIN patients p ON p.id = i.patient_id
     ${where}
     ORDER BY i.created_at DESC, i.id DESC
     LIMIT 120`,
    params
  );

  await hydrateInvoices(invoices);
  res.json({ success: true, invoices });
});

export const createInvoice = asyncHandler(async (req, res) => {
  const {
    patientId,
    appointmentId,
    admissionId,
    items,
    discountAmount = 0,
    taxAmount = 0,
    notes,
    initialPayment,
  } = req.body;

  const connection = await pool.getConnection();
  let invoiceId;
  let invoiceNumber;
  let patientInfo;
  let totalAmount = 0;
  let paidAmount = 0;
  let status = 'UNPAID';

  try {
    await connection.beginTransaction();

    const [[patient]] = await connection.query(
      'SELECT id, user_id AS userId, full_name AS fullName, phone, uhid FROM patients WHERE id = ? LIMIT 1',
      [patientId]
    );
    if (!patient) throw new AppError('Patient not found.', 404);
    patientInfo = patient;

    const subtotal = items.reduce(
      (sum, it) => sum + Number(it.quantity) * Number(it.unitPrice),
      0
    );
    const discount = Number(discountAmount || 0);
    const tax = Number(taxAmount || 0);
    totalAmount = Math.max(0, subtotal - discount + tax);

    if (initialPayment && Number(initialPayment.amount) > 0) {
      paidAmount = Math.min(totalAmount, Number(initialPayment.amount));
      status = paidAmount >= totalAmount ? 'PAID' : 'PARTIALLY_PAID';
    }

    invoiceNumber = await generateNextSequenceCode(connection, 'invoices', 'INV');

    const [invRes] = await connection.query(
      `INSERT INTO invoices
       (invoice_number, patient_id, appointment_id, admission_id, created_by_user_id,
        subtotal, discount_amount, tax_amount, total_amount, paid_amount, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        invoiceNumber,
        patientId,
        appointmentId || null,
        admissionId || null,
        req.user.id,
        subtotal,
        discount,
        tax,
        totalAmount,
        paidAmount,
        status,
        notes?.trim() || null,
      ]
    );
    invoiceId = invRes.insertId;

    for (const it of items) {
      const qty = Number(it.quantity);
      const unitPrice = Number(it.unitPrice);
      await connection.query(
        `INSERT INTO invoice_items (invoice_id, category, description, quantity, unit_price, total_price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [invoiceId, it.category || 'OTHER', it.description.trim(), qty, unitPrice, qty * unitPrice]
      );
    }

    if (paidAmount > 0) {
      const receiptNumber = await generateNextSequenceCode(connection, 'payments', 'RCPT');
      await connection.query(
        `INSERT INTO payments (receipt_number, invoice_id, received_by_user_id, amount, payment_method, reference_number)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          receiptNumber,
          invoiceId,
          req.user.id,
          paidAmount,
          initialPayment.paymentMethod || 'CASH',
          initialPayment.referenceNumber?.trim() || null,
        ]
      );
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'INVOICE_CREATED',
    entityType: 'INVOICE',
    entityId: invoiceNumber,
    details: { totalAmount, paidAmount, status },
    ipAddress: req.ip,
  });

  await sendNotification({
    recipientUserId: patientInfo.userId,
    recipientRole: 'PATIENT',
    recipientPhone: patientInfo.phone,
    recipientName: patientInfo.fullName,
    eventType: 'INVOICE_GENERATED',
    title: `Hospital Invoice ${invoiceNumber} (₹${totalAmount.toFixed(2)})`,
    message: `Hello ${patientInfo.fullName} (${patientInfo.uhid}), invoice ${invoiceNumber} for ₹${totalAmount.toFixed(2)} has been generated (${status}). View & print anytime in your Patient Portal.`,
  });

  res.status(201).json({
    success: true,
    id: invoiceId,
    invoiceNumber,
    status,
    message: `Invoice ${invoiceNumber} created (${status}).`,
  });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const invoiceId = Number(req.params.id);
  const { amount, paymentMethod, referenceNumber } = req.body;

  const connection = await pool.getConnection();
  let receiptNumber;
  let invInfo;
  let nextStatus;

  try {
    await connection.beginTransaction();

    const [[inv]] = await connection.query(
      `SELECT
         i.id, i.invoice_number AS invoiceNumber, i.total_amount AS totalAmount,
         i.paid_amount AS paidAmount, i.status,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid
       FROM invoices i
       INNER JOIN patients p ON p.id = i.patient_id
       WHERE i.id = ? FOR UPDATE`,
      [invoiceId]
    );
    if (!inv) throw new AppError('Invoice not found.', 404);
    if (inv.status === 'CANCELLED' || inv.status === 'PAID') {
      throw new AppError(`Invoice is already ${inv.status.toLowerCase()}.`, 400);
    }

    const balance = Number(inv.totalAmount) - Number(inv.paidAmount);
    const payAmount = Number(amount);
    if (payAmount <= 0 || payAmount > balance + 0.01) {
      throw new AppError(`Payment amount must be between ₹1 and remaining balance ₹${balance.toFixed(2)}.`, 400);
    }

    receiptNumber = await generateNextSequenceCode(connection, 'payments', 'RCPT');
    await connection.query(
      `INSERT INTO payments (receipt_number, invoice_id, received_by_user_id, amount, payment_method, reference_number)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [receiptNumber, invoiceId, req.user.id, payAmount, paymentMethod, referenceNumber?.trim() || null]
    );

    const newPaid = Number(inv.paidAmount) + payAmount;
    nextStatus = newPaid >= Number(inv.totalAmount) - 0.01 ? 'PAID' : 'PARTIALLY_PAID';
    await connection.query('UPDATE invoices SET paid_amount = ?, status = ? WHERE id = ?', [
      newPaid,
      nextStatus,
      invoiceId,
    ]);

    invInfo = inv;
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'PAYMENT_RECORDED',
    entityType: 'PAYMENT',
    entityId: receiptNumber,
    details: { invoiceNumber: invInfo.invoiceNumber, amount, paymentMethod },
    ipAddress: req.ip,
  });

  await sendNotification({
    recipientUserId: invInfo.patientUserId,
    recipientRole: 'PATIENT',
    recipientPhone: invInfo.patientPhone,
    recipientName: invInfo.patientName,
    eventType: 'PAYMENT_RECEIVED',
    title: `Payment Receipt ${receiptNumber} (₹${Number(amount).toFixed(2)})`,
    message: `Thank you ${invInfo.patientName}! Payment of ₹${Number(amount).toFixed(2)} via ${paymentMethod} received against ${invInfo.invoiceNumber} (Status: ${nextStatus}).`,
  });

  res.status(201).json({
    success: true,
    receiptNumber,
    status: nextStatus,
    message: `Payment ${receiptNumber} recorded (${nextStatus}).`,
  });
});

export const cancelInvoice = asyncHandler(async (req, res) => {
  const invoiceId = Number(req.params.id);
  const [[inv]] = await pool.query('SELECT id, paid_amount AS paidAmount, status FROM invoices WHERE id = ? LIMIT 1', [
    invoiceId,
  ]);
  if (!inv) throw new AppError('Invoice not found.', 404);
  if (Number(inv.paidAmount) > 0) {
    throw new AppError('Cannot cancel an invoice that already has recorded payments.', 400);
  }
  await pool.query("UPDATE invoices SET status = 'CANCELLED' WHERE id = ?", [invoiceId]);
  res.json({ success: true, message: 'Invoice cancelled.' });
});
