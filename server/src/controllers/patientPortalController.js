import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';
import {
  ensurePatientNotAdmitted,
  getActivePatientAdmission,
} from '../utils/admissionHelpers.js';

async function resolvePatientIdForUser(req) {
  if (req.user.patientId) return req.user.patientId;
  throw new AppError('No linked patient medical record found for this account.', 404);
}

export const getPatientOverview = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);

  const [[patient]] = await pool.query(
    `SELECT id, uhid, full_name AS fullName,
            DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS dateOfBirth,
            gender, blood_group AS bloodGroup, phone, email, address,
            allergies, chronic_conditions AS chronicConditions
     FROM patients WHERE id = ? LIMIT 1`,
    [patientId]
  );

  const [upcomingAppointments] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS appointmentCode,
       DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointmentDate,
       a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
       a.visit_type AS visitType, a.status,
       u.full_name AS doctorName, d.name AS departmentName
     FROM appointments a
     INNER JOIN users u ON u.id = a.doctor_user_id
     INNER JOIN departments d ON d.id = a.department_id
     WHERE a.patient_id = ? AND a.appointment_date >= CURDATE() AND a.status <> 'CANCELLED'
     ORDER BY a.appointment_date ASC, a.appointment_time ASC
     LIMIT 10`,
    [patientId]
  );

  const [[counts]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM prescriptions WHERE patient_id = ?) AS prescriptionsCount,
       (SELECT COUNT(*) FROM lab_orders WHERE patient_id = ?) AS labOrdersCount,
       (SELECT COALESCE(SUM(total_amount - paid_amount), 0) FROM invoices WHERE patient_id = ? AND status IN ('UNPAID', 'PARTIALLY_PAID')) AS pendingBalance`,
    [patientId, patientId, patientId]
  );

  const [[latestVitals]] = await pool.query(
    `SELECT temperature_c AS temperatureC, bp_systolic AS bpSystolic, bp_diastolic AS bpDiastolic,
            heart_rate AS heartRate, spo2_percent AS spo2Percent, weight_kg AS weightKg, recorded_at AS recordedAt
     FROM vitals WHERE patient_id = ? ORDER BY recorded_at DESC LIMIT 1`,
    [patientId]
  );

  const activeAdmission = await getActivePatientAdmission(pool, patientId);

  res.json({
    success: true,
    patient,
    activeAdmission,
    upcomingAppointments,
    latestVitals: latestVitals || null,
    stats: {
      upcomingCount: upcomingAppointments.length,
      prescriptionsCount: Number(counts.prescriptionsCount || 0),
      labOrdersCount: Number(counts.labOrdersCount || 0),
      pendingBalance: Number(counts.pendingBalance || 0),
    },
  });
});

export const listMyAppointments = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);

  const [appointments] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS appointmentCode,
       DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointmentDate,
       a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
       a.visit_type AS visitType, a.status, a.reason,
       u.full_name AS doctorName, d.name AS departmentName
     FROM appointments a
     INNER JOIN users u ON u.id = a.doctor_user_id
     INNER JOIN departments d ON d.id = a.department_id
     WHERE a.patient_id = ?
     ORDER BY a.appointment_date DESC, a.appointment_time DESC
     LIMIT 50`,
    [patientId]
  );

  const activeAdmission = await getActivePatientAdmission(pool, patientId);

  res.json({ success: true, appointments, activeAdmission });
});

export const bookMyAppointment = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);
  const { doctorUserId, departmentId, appointmentDate, appointmentTime, reason } = req.body;

  const connection = await pool.getConnection();
  let appointmentCode;
  let patientInfo;
  let doctorInfo;
  let deptInfo;

  try {
    await connection.beginTransaction();

    const [[patient]] = await connection.query(
      'SELECT id, user_id AS userId, full_name AS fullName, phone, uhid FROM patients WHERE id = ? LIMIT 1',
      [patientId]
    );
    patientInfo = patient;

    await ensurePatientNotAdmitted(connection, patientId, { selfService: true });

    const [[doctor]] = await connection.query(
      `SELECT u.id, u.full_name AS fullName, u.phone FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND r.code = 'DOCTOR' AND u.is_active = 1 LIMIT 1`,
      [doctorUserId]
    );
    if (!doctor) throw new AppError('Selected doctor is not active.', 400);
    doctorInfo = doctor;

    const [[dept]] = await connection.query('SELECT id, name FROM departments WHERE id = ? LIMIT 1', [
      departmentId,
    ]);
    deptInfo = dept;

    appointmentCode = await generateNextSequenceCode(connection, 'appointments', 'APT');

    await connection.query(
      `INSERT INTO appointments
       (appointment_code, patient_id, doctor_user_id, department_id, appointment_date, appointment_time,
        visit_type, priority, status, reason, booked_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, 'OPD', 'NORMAL', 'SCHEDULED', ?, ?)`,
      [
        appointmentCode,
        patientId,
        doctorUserId,
        departmentId,
        appointmentDate,
        appointmentTime,
        reason?.trim() || null,
        req.user.id,
      ]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await Promise.all([
    sendNotification({
      recipientUserId: patientInfo.userId,
      recipientRole: 'PATIENT',
      recipientPhone: patientInfo.phone,
      recipientName: patientInfo.fullName,
      eventType: 'APPOINTMENT_BOOKED',
      title: `Appointment Booked (${appointmentCode})`,
      message: `Hello ${patientInfo.fullName}, your OPD appointment with ${doctorInfo.fullName} (${deptInfo?.name || 'OPD'}) is scheduled for ${appointmentDate} at ${appointmentTime}.`,
    }),
    sendNotification({
      recipientUserId: doctorInfo.id,
      recipientRole: 'DOCTOR',
      recipientPhone: doctorInfo.phone,
      recipientName: doctorInfo.fullName,
      eventType: 'APPOINTMENT_BOOKED',
      title: `Self-Booked Appointment: ${patientInfo.fullName}`,
      message: `${patientInfo.fullName} (${patientInfo.uhid}) booked an appointment for ${appointmentDate} at ${appointmentTime}.`,
    }),
  ]);

  res.status(201).json({
    success: true,
    appointmentCode,
    message: `Appointment ${appointmentCode} scheduled!`,
  });
});

export const cancelMyAppointment = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);
  const id = Number(req.params.id);

  const [[appt]] = await pool.query(
    'SELECT id, status FROM appointments WHERE id = ? AND patient_id = ? LIMIT 1',
    [id, patientId]
  );
  if (!appt) throw new AppError('Appointment not found.', 404);
  if (appt.status !== 'SCHEDULED') {
    throw new AppError('Only scheduled appointments can be cancelled online.', 400);
  }

  await pool.query("UPDATE appointments SET status = 'CANCELLED' WHERE id = ?", [id]);
  res.json({ success: true, message: 'Appointment cancelled.' });
});

export const getMyMedicalRecords = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);

  const [consultations] = await pool.query(
    `SELECT c.id, c.chief_complaint AS chiefComplaint, c.clinical_notes AS clinicalNotes,
            c.diagnosis, c.icd_code AS icdCode, c.advice,
            DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS followUpDate,
            c.created_at AS createdAt, u.full_name AS doctorName,
            d.name AS departmentName, sp.specialization,
            COALESCE(sp.consultation_fee, d.consultation_fee, 500) AS consultationFee
     FROM consultations c
     INNER JOIN users u ON u.id = c.doctor_user_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     WHERE c.patient_id = ?
     ORDER BY c.created_at DESC`,
    [patientId]
  );

  const [prescriptions] = await pool.query(
    `SELECT rx.id, rx.rx_code AS rxCode, rx.status, rx.notes, rx.created_at AS createdAt,
            u.full_name AS doctorName, d.name AS departmentName, sp.specialization
     FROM prescriptions rx
     INNER JOIN users u ON u.id = rx.doctor_user_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     WHERE rx.patient_id = ?
     ORDER BY rx.created_at DESC`,
    [patientId]
  );

  if (prescriptions.length > 0) {
    const ids = prescriptions.map((r) => r.id);
    const [items] = await pool.query(
      `SELECT
         pi.id, pi.prescription_id AS prescriptionId, pi.medicine_name AS medicineName,
         pi.dosage, pi.frequency, pi.duration_days AS durationDays,
         pi.quantity_prescribed AS quantityPrescribed, pi.quantity_dispensed AS quantityDispensed,
         pi.instructions,
         m.category AS medicineCategory, m.generic_name AS genericName,
         m.dosage_form AS dosageForm, m.strength, m.unit_price AS unitPrice,
         COALESCE(SUM(pd.total_price), 0) AS dispensedCost
       FROM prescription_items pi
       LEFT JOIN medicines m ON m.id = pi.medicine_id
       LEFT JOIN pharmacy_dispenses pd ON pd.prescription_item_id = pi.id
       WHERE pi.prescription_id IN (?)
       GROUP BY pi.id, pi.prescription_id, pi.medicine_name, pi.dosage, pi.frequency,
                pi.duration_days, pi.quantity_prescribed, pi.quantity_dispensed, pi.instructions,
                m.category, m.generic_name, m.dosage_form, m.strength, m.unit_price`,
      [ids]
    );
    const map = new Map();
    for (const it of items) {
      const unitPrice = Number(it.unitPrice || 0);
      const estimatedCost =
        Number(it.dispensedCost) > 0
          ? Number(it.dispensedCost)
          : unitPrice * Number(it.quantityPrescribed || 0);
      it.unitPrice = unitPrice;
      it.estimatedCost = estimatedCost;
      if (!map.has(it.prescriptionId)) map.set(it.prescriptionId, []);
      map.get(it.prescriptionId).push(it);
    }
    for (const rx of prescriptions) {
      rx.items = map.get(rx.id) || [];
      rx.totalEstimatedCost = rx.items.reduce((sum, it) => sum + Number(it.estimatedCost || 0), 0);
    }
  }

  const [labOrders] = await pool.query(
    `SELECT lo.id, lo.order_code AS orderCode, lo.status, lo.priority,
            lo.clinical_notes AS clinicalNotes,
            lo.ordered_at AS orderedAt, lo.completed_at AS completedAt,
            u.full_name AS orderedByName, d.name AS departmentName
     FROM lab_orders lo
     INNER JOIN users u ON u.id = lo.ordered_by_user_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     WHERE lo.patient_id = ?
     ORDER BY lo.ordered_at DESC`,
    [patientId]
  );

  if (labOrders.length > 0) {
    const ids = labOrders.map((l) => l.id);
    const [items] = await pool.query(
      `SELECT
         loi.id, loi.lab_order_id AS labOrderId,
         t.code AS testCode, t.name, t.category AS testCategory, t.sample_type AS sampleType,
         t.normal_range AS normalRange, t.unit, t.price,
         loi.result_value AS resultValue, loi.is_abnormal AS isAbnormal,
         loi.remarks, loi.verified_at AS verifiedAt, vu.full_name AS verifiedByName
       FROM lab_order_items loi
       INNER JOIN lab_tests_catalog t ON t.id = loi.lab_test_id
       LEFT JOIN users vu ON vu.id = loi.verified_by_user_id
       WHERE loi.lab_order_id IN (?)
       ORDER BY loi.id ASC`,
      [ids]
    );
    const map = new Map();
    for (const it of items) {
      if (!map.has(it.labOrderId)) map.set(it.labOrderId, []);
      map.get(it.labOrderId).push(it);
    }
    for (const lo of labOrders) {
      lo.items = map.get(lo.id) || [];
      lo.totalCost = lo.items.reduce((sum, it) => sum + Number(it.price || 0), 0);
    }
  }

  res.json({ success: true, consultations, prescriptions, labOrders });
});

export const getMyBills = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);

  const [invoices] = await pool.query(
    `SELECT id, invoice_number AS invoiceNumber, subtotal, discount_amount AS discountAmount,
            tax_amount AS taxAmount, total_amount AS totalAmount, paid_amount AS paidAmount,
            status, notes, created_at AS createdAt
     FROM invoices
     WHERE patient_id = ?
     ORDER BY created_at DESC`,
    [patientId]
  );

  if (invoices.length > 0) {
    const invIds = invoices.map((i) => i.id);
    const [items] = await pool.query(
      `SELECT id, invoice_id AS invoiceId, category, description, quantity, unit_price AS unitPrice, total_price AS totalPrice
       FROM invoice_items WHERE invoice_id IN (?)`,
      [invIds]
    );
    const [payments] = await pool.query(
      `SELECT id, invoice_id AS invoiceId, receipt_number AS receiptNumber, amount, payment_method AS paymentMethod, paid_at AS paidAt
       FROM payments WHERE invoice_id IN (?)`,
      [invIds]
    );
    const im = new Map();
    const pm = new Map();
    for (const it of items) {
      if (!im.has(it.invoiceId)) im.set(it.invoiceId, []);
      im.get(it.invoiceId).push(it);
    }
    for (const p of payments) {
      if (!pm.has(p.invoiceId)) pm.set(p.invoiceId, []);
      pm.get(p.invoiceId).push(p);
    }
    for (const inv of invoices) {
      inv.items = im.get(inv.id) || [];
      inv.payments = pm.get(inv.id) || [];
      inv.balanceDue = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
    }
  }

  res.json({ success: true, invoices });
});

export const getMyQueueStatus = asyncHandler(async (req, res) => {
  const patientId = await resolvePatientIdForUser(req);

  const [myToday] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS appointmentCode, a.doctor_user_id AS doctorUserId,
       DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointmentDate,
       a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
       a.visit_type AS visitType, a.status,
       u.full_name AS doctorName, d.name AS departmentName
     FROM appointments a
     INNER JOIN users u ON u.id = a.doctor_user_id
     INNER JOIN departments d ON d.id = a.department_id
     WHERE a.patient_id = ?
       AND a.appointment_date = CURDATE()
       AND a.status IN ('SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION')
     ORDER BY FIELD(a.status, 'IN_CONSULTATION', 'CHECKED_IN', 'SCHEDULED'), a.appointment_time ASC`,
    [patientId]
  );

  const activeQueues = [];

  for (const appt of myToday) {
    const [doctorQueue] = await pool.query(
      `SELECT id, token_number AS tokenNumber, status
       FROM appointments
       WHERE doctor_user_id = ?
         AND appointment_date = CURDATE()
         AND status IN ('IN_CONSULTATION', 'CHECKED_IN')
       ORDER BY
         FIELD(status, 'IN_CONSULTATION', 'CHECKED_IN'),
         COALESCE(token_number, 9999) ASC,
         appointment_time ASC`,
      [appt.doctorUserId]
    );

    const inCabin = doctorQueue.find((q) => q.status === 'IN_CONSULTATION') || null;
    const myIndex = doctorQueue.findIndex((q) => q.id === appt.id);

    let patientsAhead = 0;
    if (appt.status === 'IN_CONSULTATION') {
      patientsAhead = 0;
    } else if (appt.status === 'CHECKED_IN') {
      patientsAhead = myIndex >= 0 ? myIndex : doctorQueue.length;
    } else {
      // SCHEDULED but not checked in yet
      patientsAhead = doctorQueue.length;
    }

    activeQueues.push({
      appointmentId: appt.id,
      appointmentCode: appt.appointmentCode,
      doctorName: appt.doctorName,
      departmentName: appt.departmentName,
      appointmentTime: appt.appointmentTime,
      myToken: appt.tokenNumber,
      status: appt.status,
      currentCabinToken: inCabin ? inCabin.tokenNumber : null,
      patientsAhead,
      estimatedWaitMinutes: patientsAhead * 12,
      queueStrip: doctorQueue.slice(0, 8).map((q) => ({
        tokenNumber: q.tokenNumber,
        status: q.status,
        isMine: q.id === appt.id,
      })),
    });
  }

  res.json({
    success: true,
    activeQueues,
    refreshedAt: new Date().toISOString(),
  });
});
