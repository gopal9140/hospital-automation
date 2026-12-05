import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';

async function hydrateLabOrders(orders) {
  if (orders.length === 0) return orders;
  const orderIds = orders.map((o) => o.id);
  const [items] = await pool.query(
    `SELECT
       loi.id, loi.lab_order_id AS labOrderId, loi.lab_test_id AS labTestId,
       loi.result_value AS resultValue, loi.is_abnormal AS isAbnormal,
       loi.remarks, loi.verified_at AS verifiedAt,
       t.code, t.name, t.category, t.sample_type AS sampleType,
       t.normal_range AS normalRange, t.unit, t.price,
       vu.full_name AS verifiedByName
     FROM lab_order_items loi
     INNER JOIN lab_tests_catalog t ON t.id = loi.lab_test_id
     LEFT JOIN users vu ON vu.id = loi.verified_by_user_id
     WHERE loi.lab_order_id IN (?)
     ORDER BY loi.id ASC`,
    [orderIds]
  );

  const map = new Map();
  for (const item of items) {
    if (!map.has(item.labOrderId)) map.set(item.labOrderId, []);
    map.get(item.labOrderId).push(item);
  }
  for (const order of orders) {
    order.items = map.get(order.id) || [];
    order.totalPrice = order.items.reduce((sum, it) => sum + Number(it.price || 0), 0);
  }
  return orders;
}

export const getLabOverview = asyncHandler(async (_req, res) => {
  const [[stats]] = await pool.query(`
    SELECT
      SUM(CASE WHEN status = 'ORDERED' THEN 1 ELSE 0 END) AS pendingCollection,
      SUM(CASE WHEN status IN ('SAMPLE_COLLECTED', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS inProcessing,
      SUM(CASE WHEN status = 'COMPLETED' AND DATE(completed_at) = CURDATE() THEN 1 ELSE 0 END) AS completedToday,
      SUM(CASE WHEN status IN ('ORDERED', 'SAMPLE_COLLECTED', 'IN_PROGRESS') AND priority IN ('URGENT', 'STAT') THEN 1 ELSE 0 END) AS urgentPending
    FROM lab_orders
  `);

  const [[abnormalStats]] = await pool.query(
    'SELECT COUNT(*) AS count FROM lab_order_items WHERE is_abnormal = 1'
  );

  const [activeOrders] = await pool.query(`
    SELECT
      lo.id, lo.order_code AS orderCode, lo.status, lo.priority,
      lo.clinical_notes AS clinicalNotes, lo.ordered_at AS orderedAt, lo.completed_at AS completedAt,
      p.id AS patientId, p.uhid, p.full_name AS patientName, p.gender, p.phone AS patientPhone,
      u.id AS orderedByUserId, u.full_name AS orderedByName
    FROM lab_orders lo
    INNER JOIN patients p ON p.id = lo.patient_id
    INNER JOIN users u ON u.id = lo.ordered_by_user_id
    WHERE lo.status IN ('ORDERED', 'SAMPLE_COLLECTED', 'IN_PROGRESS')
    ORDER BY
      FIELD(lo.priority, 'STAT', 'URGENT', 'ROUTINE'),
      lo.ordered_at ASC
    LIMIT 50
  `);

  await hydrateLabOrders(activeOrders);

  res.json({
    success: true,
    kpis: {
      pendingCollection: Number(stats.pendingCollection || 0),
      inProcessing: Number(stats.inProcessing || 0),
      completedToday: Number(stats.completedToday || 0),
      urgentPending: Number(stats.urgentPending || 0),
      abnormalCount: Number(abnormalStats.count || 0),
    },
    activeOrders,
  });
});

export const listLabOrders = asyncHandler(async (req, res) => {
  const { status, priority, search } = req.query;
  const conditions = [];
  const params = [];

  if (status && status !== 'ALL') {
    conditions.push('lo.status = ?');
    params.push(status);
  }
  if (priority && priority !== 'ALL') {
    conditions.push('lo.priority = ?');
    params.push(priority);
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(lo.order_code LIKE ? OR p.uhid LIKE ? OR p.full_name LIKE ?)');
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [orders] = await pool.query(
    `SELECT
       lo.id, lo.order_code AS orderCode, lo.status, lo.priority,
       lo.clinical_notes AS clinicalNotes, lo.ordered_at AS orderedAt, lo.completed_at AS completedAt,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.gender, p.phone AS patientPhone,
       u.id AS orderedByUserId, u.full_name AS orderedByName
     FROM lab_orders lo
     INNER JOIN patients p ON p.id = lo.patient_id
     INNER JOIN users u ON u.id = lo.ordered_by_user_id
     ${where}
     ORDER BY lo.ordered_at DESC, lo.id DESC
     LIMIT 120`,
    params
  );

  await hydrateLabOrders(orders);
  res.json({ success: true, orders });
});

export const createWalkInLabOrder = asyncHandler(async (req, res) => {
  const { patientId, testIds, priority, clinicalNotes } = req.body;

  const connection = await pool.getConnection();
  let orderId;
  let orderCode;
  let patientInfo;

  try {
    await connection.beginTransaction();

    const [[patient]] = await connection.query(
      'SELECT id, user_id AS userId, full_name AS fullName, phone, uhid FROM patients WHERE id = ? LIMIT 1',
      [patientId]
    );
    if (!patient) throw new AppError('Patient not found.', 404);
    patientInfo = patient;

    orderCode = await generateNextSequenceCode(connection, 'lab_orders', 'LAB');
    const [loRes] = await connection.query(
      `INSERT INTO lab_orders
       (order_code, patient_id, ordered_by_user_id, status, priority, clinical_notes)
       VALUES (?, ?, ?, 'ORDERED', ?, ?)`,
      [orderCode, patientId, req.user.id, priority || 'ROUTINE', clinicalNotes?.trim() || null]
    );
    orderId = loRes.insertId;

    for (const testId of testIds) {
      await connection.query(
        'INSERT INTO lab_order_items (lab_order_id, lab_test_id) VALUES (?, ?)',
        [orderId, Number(testId)]
      );
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await sendNotification({
    recipientUserId: patientInfo.userId,
    recipientRole: 'PATIENT',
    recipientPhone: patientInfo.phone,
    recipientName: patientInfo.fullName,
    eventType: 'LAB_ORDER_CREATED',
    title: `Lab Order Created (${orderCode})`,
    message: `Hello ${patientInfo.fullName} (${patientInfo.uhid}), your lab order ${orderCode} (${testIds.length} test(s)) has been registered.`,
  });

  res.status(201).json({
    success: true,
    id: orderId,
    orderCode,
    message: `Lab order ${orderCode} created.`,
  });
});

export const updateLabOrderStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  const [[order]] = await pool.query(
    `SELECT
       lo.id, lo.order_code AS orderCode, lo.status,
       p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone
     FROM lab_orders lo
     INNER JOIN patients p ON p.id = lo.patient_id
     WHERE lo.id = ? LIMIT 1`,
    [id]
  );
  if (!order) throw new AppError('Lab order not found.', 404);

  await pool.query('UPDATE lab_orders SET status = ? WHERE id = ?', [status, id]);

  if (status === 'SAMPLE_COLLECTED') {
    await sendNotification({
      recipientUserId: order.patientUserId,
      recipientRole: 'PATIENT',
      recipientPhone: order.patientPhone,
      recipientName: order.patientName,
      eventType: 'LAB_SAMPLE_COLLECTED',
      title: `Sample Collected (${order.orderCode})`,
      message: `Hello ${order.patientName}, your specimen for lab order ${order.orderCode} has been collected and is being processed.`,
    });
  }

  res.json({ success: true, message: `Order ${order.orderCode} marked ${status}.` });
});

export const submitLabResults = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { items, markCompleted = true } = req.body;

  const connection = await pool.getConnection();
  let orderDetails;
  let abnormalCount = 0;

  try {
    await connection.beginTransaction();

    const [[order]] = await connection.query(
      `SELECT
         lo.id, lo.order_code AS orderCode, lo.ordered_by_user_id AS orderedByUserId,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid,
         u.full_name AS doctorName, u.phone AS doctorPhone
       FROM lab_orders lo
       INNER JOIN patients p ON p.id = lo.patient_id
       INNER JOIN users u ON u.id = lo.ordered_by_user_id
       WHERE lo.id = ? FOR UPDATE`,
      [id]
    );
    if (!order) throw new AppError('Lab order not found.', 404);
    orderDetails = order;

    for (const item of items) {
      if (item.isAbnormal) abnormalCount += 1;
      await connection.query(
        `UPDATE lab_order_items
         SET
           result_value = ?,
           is_abnormal = ?,
           remarks = ?,
           verified_by_user_id = ?,
           verified_at = CURRENT_TIMESTAMP
         WHERE id = ? AND lab_order_id = ?`,
        [
          item.resultValue?.trim() || null,
          item.isAbnormal ? 1 : 0,
          item.remarks?.trim() || null,
          req.user.id,
          Number(item.itemId),
          id,
        ]
      );
    }

    if (markCompleted) {
      await connection.query(
        "UPDATE lab_orders SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP WHERE id = ?",
        [id]
      );
    } else {
      await connection.query("UPDATE lab_orders SET status = 'IN_PROGRESS' WHERE id = ?", [id]);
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
    action: markCompleted ? 'LAB_REPORT_COMPLETED' : 'LAB_RESULTS_UPDATED',
    entityType: 'LAB_ORDER',
    entityId: orderDetails.orderCode,
    details: { abnormalCount, itemCount: items.length },
    ipAddress: req.ip,
  });

  if (markCompleted) {
    const abnormalText =
      abnormalCount > 0 ? ` (${abnormalCount} abnormal result(s) flagged)` : '';

    await Promise.all([
      sendNotification({
        recipientUserId: orderDetails.patientUserId,
        recipientRole: 'PATIENT',
        recipientPhone: orderDetails.patientPhone,
        recipientName: orderDetails.patientName,
        eventType: 'LAB_REPORT_READY',
        title: `Lab Report Ready (${orderDetails.orderCode})`,
        message: `Hello ${orderDetails.patientName} (${orderDetails.uhid}), your diagnostic report ${orderDetails.orderCode} is now ready in your Patient Portal.`,
      }),
      sendNotification({
        recipientUserId: orderDetails.orderedByUserId,
        recipientRole: 'DOCTOR',
        recipientPhone: orderDetails.doctorPhone,
        recipientName: orderDetails.doctorName,
        eventType: 'LAB_REPORT_READY',
        title: `Lab Results Ready: ${orderDetails.patientName}${abnormalText}`,
        message: `Lab order ${orderDetails.orderCode} for ${orderDetails.patientName} (${orderDetails.uhid}) is completed${abnormalText}.`,
      }),
      sendNotification({
        recipientUserId: null,
        recipientRole: 'BILLING',
        recipientName: 'Billing Desk',
        eventType: 'LAB_REPORT_READY',
        title: `Lab Order Completed: ${orderDetails.orderCode}`,
        message: `${orderDetails.patientName} (${orderDetails.uhid}) completed lab order ${orderDetails.orderCode}. Ready for billing reconciliation.`,
      }),
    ]);
  }

  res.json({
    success: true,
    message: markCompleted
      ? `Lab report ${orderDetails.orderCode} published and notifications sent.`
      : `Partial results saved for ${orderDetails.orderCode}.`,
  });
});

export const listLabCatalog = asyncHandler(async (_req, res) => {
  const [tests] = await pool.query(`
    SELECT id, code, name, category, sample_type AS sampleType,
           normal_range AS normalRange, unit, price, is_active AS isActive
    FROM lab_tests_catalog
    ORDER BY category ASC, name ASC
  `);
  res.json({ success: true, tests });
});

export const createLabCatalogItem = asyncHandler(async (req, res) => {
  const { code, name, category, sampleType, normalRange, unit, price } = req.body;
  const upperCode = code.trim().toUpperCase();

  const [[dup]] = await pool.query('SELECT id FROM lab_tests_catalog WHERE code = ? LIMIT 1', [
    upperCode,
  ]);
  if (dup) throw new AppError(`Lab test code "${upperCode}" already exists.`, 409);

  const [result] = await pool.query(
    `INSERT INTO lab_tests_catalog (code, name, category, sample_type, normal_range, unit, price)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      upperCode,
      name.trim(),
      category.trim(),
      sampleType?.trim() || 'Blood',
      normalRange?.trim() || null,
      unit?.trim() || null,
      Number(price || 0),
    ]
  );

  res.status(201).json({ success: true, id: result.insertId, message: 'Lab test added to catalog.' });
});

export const updateLabCatalogItem = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { name, category, sampleType, normalRange, unit, price, isActive } = req.body;

  const [[existing]] = await pool.query('SELECT id FROM lab_tests_catalog WHERE id = ? LIMIT 1', [
    id,
  ]);
  if (!existing) throw new AppError('Lab test not found.', 404);

  await pool.query(
    `UPDATE lab_tests_catalog
     SET
       name = COALESCE(?, name),
       category = COALESCE(?, category),
       sample_type = COALESCE(?, sample_type),
       normal_range = ?,
       unit = ?,
       price = COALESCE(?, price),
       is_active = COALESCE(?, is_active)
     WHERE id = ?`,
    [
      name?.trim() || null,
      category?.trim() || null,
      sampleType?.trim() || null,
      normalRange !== undefined ? normalRange?.trim() || null : null,
      unit !== undefined ? unit?.trim() || null : null,
      price !== undefined ? Number(price) : null,
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      id,
    ]
  );

  res.json({ success: true, message: 'Lab test updated.' });
});
