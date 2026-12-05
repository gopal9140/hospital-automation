import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { sendNotification } from '../utils/notificationService.js';

async function hydratePrescriptionsWithBatches(prescriptions) {
  if (prescriptions.length === 0) return prescriptions;
  const rxIds = prescriptions.map((r) => r.id);

  const [items] = await pool.query(
    `SELECT
       pi.id, pi.prescription_id AS prescriptionId,
       COALESCE(pi.medicine_id, m.id) AS medicineId,
       pi.medicine_name AS medicineName, pi.dosage, pi.frequency,
       pi.duration_days AS durationDays, pi.quantity_prescribed AS quantityPrescribed,
       pi.quantity_dispensed AS quantityDispensed, pi.instructions,
       m.category AS medicineCategory, m.dosage_form AS dosageForm,
       m.strength, m.unit_price AS unitPrice
     FROM prescription_items pi
     LEFT JOIN medicines m
       ON (m.id = pi.medicine_id OR (pi.medicine_id IS NULL AND LOWER(TRIM(m.name)) = LOWER(TRIM(pi.medicine_name))))
     WHERE pi.prescription_id IN (?)
     ORDER BY pi.id ASC`,
    [rxIds]
  );

  const medIds = [...new Set(items.map((i) => i.medicineId).filter(Boolean))];
  const batchMap = new Map();

  if (medIds.length > 0) {
    const [batches] = await pool.query(
      `SELECT
         id, medicine_id AS medicineId, batch_number AS batchNumber,
         DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiryDate,
         quantity_available AS quantityAvailable, selling_price AS sellingPrice
       FROM medicine_batches
       WHERE medicine_id IN (?) AND quantity_available > 0 AND expiry_date >= CURDATE()
       ORDER BY expiry_date ASC`,
      [medIds]
    );
    for (const b of batches) {
      if (!batchMap.has(b.medicineId)) batchMap.set(b.medicineId, []);
      batchMap.get(b.medicineId).push(b);
    }
  }

  const rxMap = new Map();
  for (const item of items) {
    item.batches = item.medicineId ? batchMap.get(item.medicineId) || [] : [];
    if (!rxMap.has(item.prescriptionId)) rxMap.set(item.prescriptionId, []);
    rxMap.get(item.prescriptionId).push(item);
  }

  for (const rx of prescriptions) {
    rx.items = rxMap.get(rx.id) || [];
  }
  return prescriptions;
}

export const getPharmacyOverview = asyncHandler(async (_req, res) => {
  const [[rxStats]] = await pool.query(`
    SELECT
      SUM(CASE WHEN status IN ('PENDING', 'PARTIALLY_DISPENSED') THEN 1 ELSE 0 END) AS pendingPrescriptions,
      SUM(CASE WHEN status = 'DISPENSED' THEN 1 ELSE 0 END) AS totalDispensed
    FROM prescriptions
  `);

  const [[salesToday]] = await pool.query(`
    SELECT
      COUNT(DISTINCT prescription_id) AS dispensedTodayCount,
      COALESCE(SUM(total_price), 0) AS todayRevenue
    FROM pharmacy_dispenses
    WHERE DATE(dispensed_at) = CURDATE()
  `);

  const [lowStock] = await pool.query(`
    SELECT
      m.id, m.sku, m.name, m.reorder_level AS reorderLevel,
      COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity_available ELSE 0 END), 0) AS stockAvailable
    FROM medicines m
    LEFT JOIN medicine_batches mb ON mb.medicine_id = m.id
    WHERE m.is_active = 1
    GROUP BY m.id, m.sku, m.name, m.reorder_level
    HAVING stockAvailable <= m.reorder_level
    ORDER BY stockAvailable ASC
  `);

  const [expiringSoon] = await pool.query(`
    SELECT
      mb.id, mb.batch_number AS batchNumber,
      DATE_FORMAT(mb.expiry_date, '%Y-%m-%d') AS expiryDate,
      mb.quantity_available AS quantityAvailable,
      m.name AS medicineName, m.sku
    FROM medicine_batches mb
    INNER JOIN medicines m ON m.id = mb.medicine_id
    WHERE mb.quantity_available > 0
      AND mb.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 90 DAY)
    ORDER BY mb.expiry_date ASC
    LIMIT 20
  `);

  const [pendingQueue] = await pool.query(`
    SELECT
      rx.id, rx.rx_code AS rxCode, rx.status, rx.notes, rx.created_at AS createdAt,
      p.id AS patientId, p.uhid, p.full_name AS patientName, p.phone AS patientPhone,
      u.full_name AS doctorName
    FROM prescriptions rx
    INNER JOIN patients p ON p.id = rx.patient_id
    INNER JOIN users u ON u.id = rx.doctor_user_id
    WHERE rx.status IN ('PENDING', 'PARTIALLY_DISPENSED')
    ORDER BY rx.created_at ASC
    LIMIT 30
  `);

  await hydratePrescriptionsWithBatches(pendingQueue);

  res.json({
    success: true,
    kpis: {
      pendingPrescriptions: Number(rxStats.pendingPrescriptions || 0),
      totalDispensed: Number(rxStats.totalDispensed || 0),
      dispensedTodayCount: Number(salesToday.dispensedTodayCount || 0),
      todayRevenue: Number(salesToday.todayRevenue || 0),
      lowStockCount: lowStock.length,
      expiringSoonCount: expiringSoon.length,
    },
    lowStock,
    expiringSoon,
    pendingQueue,
  });
});

export const listPrescriptions = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const conditions = [];
  const params = [];

  if (status && status !== 'ALL') {
    conditions.push('rx.status = ?');
    params.push(status);
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(rx.rx_code LIKE ? OR p.uhid LIKE ? OR p.full_name LIKE ?)');
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [prescriptions] = await pool.query(
    `SELECT
       rx.id, rx.rx_code AS rxCode, rx.status, rx.notes, rx.created_at AS createdAt,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.phone AS patientPhone,
       u.full_name AS doctorName
     FROM prescriptions rx
     INNER JOIN patients p ON p.id = rx.patient_id
     INNER JOIN users u ON u.id = rx.doctor_user_id
     ${where}
     ORDER BY rx.created_at DESC, rx.id DESC
     LIMIT 120`,
    params
  );

  await hydratePrescriptionsWithBatches(prescriptions);
  res.json({ success: true, prescriptions });
});

export const dispensePrescription = asyncHandler(async (req, res) => {
  const rxId = Number(req.params.id);
  const { items } = req.body;

  const connection = await pool.getConnection();
  let rxInfo;
  let nextStatus;
  let totalBilled = 0;
  const lowStockAlerts = [];

  try {
    await connection.beginTransaction();

    const [[rx]] = await connection.query(
      `SELECT
         rx.id, rx.rx_code AS rxCode, rx.status,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid
       FROM prescriptions rx
       INNER JOIN patients p ON p.id = rx.patient_id
       WHERE rx.id = ? FOR UPDATE`,
      [rxId]
    );
    if (!rx) throw new AppError('Prescription not found.', 404);
    if (rx.status === 'CANCELLED' || rx.status === 'DISPENSED') {
      throw new AppError(`Prescription is already ${rx.status.toLowerCase()}.`, 400);
    }
    rxInfo = rx;

    for (const entry of items) {
      const qty = Number(entry.quantity);
      if (qty <= 0) continue;

      const [[rxItem]] = await connection.query(
        `SELECT id, medicine_id AS medicineId, medicine_name AS medicineName,
                quantity_prescribed AS quantityPrescribed, quantity_dispensed AS quantityDispensed
         FROM prescription_items
         WHERE id = ? AND prescription_id = ? FOR UPDATE`,
        [Number(entry.prescriptionItemId), rxId]
      );
      if (!rxItem) {
        throw new AppError(`Prescription item #${entry.prescriptionItemId} not found.`, 404);
      }

      const remainingToDispense = rxItem.quantityPrescribed - rxItem.quantityDispensed;
      if (qty > remainingToDispense) {
        throw new AppError(
          `Cannot dispense ${qty} of ${rxItem.medicineName}; only ${remainingToDispense} remaining.`,
          400
        );
      }

      const [[batch]] = await connection.query(
        `SELECT id, medicine_id AS medicineId, batch_number AS batchNumber,
                expiry_date AS expiryDate, quantity_available AS quantityAvailable,
                selling_price AS sellingPrice
         FROM medicine_batches
         WHERE id = ? FOR UPDATE`,
        [Number(entry.batchId)]
      );
      if (!batch) throw new AppError('Selected batch not found.', 404);
      if (rxItem.medicineId && batch.medicineId !== rxItem.medicineId) {
        throw new AppError('Selected batch does not match prescribed medicine.', 400);
      }
      if (new Date(batch.expiryDate) < new Date(new Date().toDateString())) {
        throw new AppError(`Batch ${batch.batchNumber} is expired.`, 400);
      }
      if (batch.quantityAvailable < qty) {
        throw new AppError(
          `Insufficient stock in batch ${batch.batchNumber} (${batch.quantityAvailable} available).`,
          409
        );
      }

      const unitPrice = Number(batch.sellingPrice);
      const lineTotal = unitPrice * qty;
      totalBilled += lineTotal;

      await connection.query(
        'UPDATE medicine_batches SET quantity_available = quantity_available - ? WHERE id = ?',
        [qty, batch.id]
      );

      await connection.query(
        'UPDATE prescription_items SET medicine_id = COALESCE(medicine_id, ?), quantity_dispensed = quantity_dispensed + ? WHERE id = ?',
        [batch.medicineId, qty, rxItem.id]
      );

      await connection.query(
        `INSERT INTO pharmacy_dispenses
         (prescription_id, prescription_item_id, batch_id, dispensed_by_user_id, quantity, unit_price, total_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [rxId, rxItem.id, batch.id, req.user.id, qty, unitPrice, lineTotal]
      );

      // Check reorder threshold after deduction
      const [[stockCheck]] = await connection.query(
        `SELECT m.name, m.reorder_level AS reorderLevel,
                COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity_available ELSE 0 END), 0) AS totalStock
         FROM medicines m
         LEFT JOIN medicine_batches mb ON mb.medicine_id = m.id
         WHERE m.id = ?
         GROUP BY m.id, m.name, m.reorder_level`,
        [batch.medicineId]
      );
      if (stockCheck && Number(stockCheck.totalStock) <= Number(stockCheck.reorderLevel)) {
        lowStockAlerts.push(`${stockCheck.name} (${stockCheck.totalStock} left)`);
      }
    }

    const [allItems] = await connection.query(
      'SELECT quantity_prescribed AS prescribed, quantity_dispensed AS dispensed FROM prescription_items WHERE prescription_id = ?',
      [rxId]
    );
    const allComplete = allItems.every((it) => it.dispensed >= it.prescribed);
    const anyDispensed = allItems.some((it) => it.dispensed > 0);
    nextStatus = allComplete ? 'DISPENSED' : anyDispensed ? 'PARTIALLY_DISPENSED' : rx.status;

    await connection.query('UPDATE prescriptions SET status = ? WHERE id = ?', [nextStatus, rxId]);

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'PRESCRIPTION_DISPENSED',
    entityType: 'PRESCRIPTION',
    entityId: rxInfo.rxCode,
    details: { status: nextStatus, totalBilled },
    ipAddress: req.ip,
  });

  const tasks = [
    sendNotification({
      recipientUserId: rxInfo.patientUserId,
      recipientRole: 'PATIENT',
      recipientPhone: rxInfo.patientPhone,
      recipientName: rxInfo.patientName,
      eventType: 'PRESCRIPTION_DISPENSED',
      title: `Medicines Dispensed (${rxInfo.rxCode})`,
      message: `Hello ${rxInfo.patientName}, your medicines for prescription ${rxInfo.rxCode} have been dispensed (Amount: ₹${totalBilled.toFixed(2)}).`,
    }),
    sendNotification({
      recipientUserId: null,
      recipientRole: 'BILLING',
      recipientName: 'Billing Desk',
      eventType: 'PRESCRIPTION_DISPENSED',
      title: `Pharmacy Dispense Ready for Billing: ${rxInfo.rxCode}`,
      message: `${rxInfo.patientName} (${rxInfo.uhid}) dispensed ${rxInfo.rxCode} totaling ₹${totalBilled.toFixed(2)}.`,
    }),
  ];

  if (lowStockAlerts.length > 0) {
    tasks.push(
      sendNotification({
        recipientUserId: null,
        recipientRole: 'PHARMACIST',
        recipientName: 'Pharmacy Inventory',
        eventType: 'LOW_STOCK_ALERT',
        title: 'Low Medicine Stock Alert',
        message: `Reorder threshold reached: ${lowStockAlerts.join(', ')}.`,
      })
    );
  }

  await Promise.all(tasks);

  res.json({
    success: true,
    status: nextStatus,
    totalBilled,
    message: `Prescription ${rxInfo.rxCode} updated (${nextStatus}). Total: ₹${totalBilled.toFixed(2)}.`,
  });
});

export const cancelPrescription = asyncHandler(async (req, res) => {
  const rxId = Number(req.params.id);
  const [[rx]] = await pool.query('SELECT id, status FROM prescriptions WHERE id = ? LIMIT 1', [
    rxId,
  ]);
  if (!rx) throw new AppError('Prescription not found.', 404);
  if (rx.status !== 'PENDING') {
    throw new AppError('Only pending prescriptions can be cancelled.', 400);
  }
  await pool.query("UPDATE prescriptions SET status = 'CANCELLED' WHERE id = ?", [rxId]);
  res.json({ success: true, message: 'Prescription cancelled.' });
});

export const listMedicines = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const params = [];
  let where = '';
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where = 'WHERE (m.sku LIKE ? OR m.name LIKE ? OR m.generic_name LIKE ? OR m.category LIKE ?)';
    params.push(term, term, term, term);
  }

  const [medicines] = await pool.query(
    `SELECT
       m.id, m.sku, m.name, m.generic_name AS genericName, m.category,
       m.dosage_form AS dosageForm, m.strength, m.manufacturer,
       m.unit_price AS unitPrice, m.reorder_level AS reorderLevel, m.is_active AS isActive,
       COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity_available ELSE 0 END), 0) AS totalStock
     FROM medicines m
     LEFT JOIN medicine_batches mb ON mb.medicine_id = m.id
     ${where}
     GROUP BY m.id, m.sku, m.name, m.generic_name, m.category, m.dosage_form, m.strength,
              m.manufacturer, m.unit_price, m.reorder_level, m.is_active
     ORDER BY m.name ASC`,
    params
  );

  if (medicines.length > 0) {
    const medIds = medicines.map((m) => m.id);
    const [batches] = await pool.query(
      `SELECT
         id, medicine_id AS medicineId, batch_number AS batchNumber,
         DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiryDate,
         quantity_available AS quantityAvailable, cost_price AS costPrice,
         selling_price AS sellingPrice, DATE_FORMAT(received_at, '%Y-%m-%d') AS receivedAt
       FROM medicine_batches
       WHERE medicine_id IN (?)
       ORDER BY expiry_date ASC`,
      [medIds]
    );
    const map = new Map();
    for (const b of batches) {
      if (!map.has(b.medicineId)) map.set(b.medicineId, []);
      map.get(b.medicineId).push(b);
    }
    for (const m of medicines) {
      m.batches = map.get(m.id) || [];
    }
  }

  res.json({ success: true, medicines });
});

export const createMedicine = asyncHandler(async (req, res) => {
  const {
    sku,
    name,
    genericName,
    category,
    dosageForm,
    strength,
    manufacturer,
    unitPrice,
    reorderLevel,
  } = req.body;

  const upperSku = sku.trim().toUpperCase();
  const [[dup]] = await pool.query('SELECT id FROM medicines WHERE sku = ? LIMIT 1', [upperSku]);
  if (dup) throw new AppError(`Medicine SKU "${upperSku}" already exists.`, 409);

  const [result] = await pool.query(
    `INSERT INTO medicines
     (sku, name, generic_name, category, dosage_form, strength, manufacturer, unit_price, reorder_level)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      upperSku,
      name.trim(),
      genericName?.trim() || null,
      category.trim(),
      dosageForm || 'TABLET',
      strength?.trim() || null,
      manufacturer?.trim() || null,
      Number(unitPrice || 0),
      Number(reorderLevel ?? 20),
    ]
  );

  res.status(201).json({ success: true, id: result.insertId, message: 'Medicine added to catalog.' });
});

export const addMedicineBatch = asyncHandler(async (req, res) => {
  const medicineId = Number(req.params.id);
  const { batchNumber, expiryDate, quantityAvailable, costPrice, sellingPrice } = req.body;

  const [[med]] = await pool.query('SELECT id, unit_price AS unitPrice FROM medicines WHERE id = ? LIMIT 1', [
    medicineId,
  ]);
  if (!med) throw new AppError('Medicine not found.', 404);

  const upperBatch = batchNumber.trim().toUpperCase();
  await pool.query(
    `INSERT INTO medicine_batches
     (medicine_id, batch_number, expiry_date, quantity_available, cost_price, selling_price, received_at)
     VALUES (?, ?, ?, ?, ?, ?, CURDATE())
     ON DUPLICATE KEY UPDATE
       quantity_available = quantity_available + VALUES(quantity_available),
       expiry_date = VALUES(expiry_date),
       cost_price = VALUES(cost_price),
       selling_price = VALUES(selling_price)`,
    [
      medicineId,
      upperBatch,
      expiryDate,
      Number(quantityAvailable),
      Number(costPrice ?? 0),
      Number(sellingPrice ?? med.unitPrice),
    ]
  );

  res.status(201).json({ success: true, message: `Batch ${upperBatch} added to stock.` });
});
