import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';
import { getActivePatientAdmission } from '../utils/admissionHelpers.js';

export const getDoctorOverview = asyncHandler(async (req, res) => {
  const doctorId = req.user.id;
  const isAdmin = req.user.role === 'ADMIN';
  const doctorFilter = isAdmin ? '' : 'AND a.doctor_user_id = ?';
  const params = isAdmin ? [] : [doctorId];

  const [[stats]] = await pool.query(
    `SELECT
       COUNT(*) AS totalToday,
       SUM(CASE WHEN a.status = 'SCHEDULED' THEN 1 ELSE 0 END) AS scheduled,
       SUM(CASE WHEN a.status = 'CHECKED_IN' THEN 1 ELSE 0 END) AS waiting,
       SUM(CASE WHEN a.status = 'IN_CONSULTATION' THEN 1 ELSE 0 END) AS inConsultation,
       SUM(CASE WHEN a.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completedToday
     FROM appointments a
     WHERE a.appointment_date = CURDATE() ${doctorFilter}`,
    params
  );

  const [[totals]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM consultations c ${isAdmin ? '' : 'WHERE c.doctor_user_id = ?'}) AS totalConsultations,
       (SELECT COUNT(*) FROM prescriptions rx ${isAdmin ? '' : 'WHERE rx.doctor_user_id = ?'}) AS totalPrescriptions`,
    isAdmin ? [] : [doctorId, doctorId]
  );

  const [queue] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS appointmentCode,
       DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointmentDate,
       a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
       a.visit_type AS visitType, a.priority, a.status, a.reason,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.gender,
       p.blood_group AS bloodGroup, p.phone AS patientPhone, p.allergies,
       d.name AS departmentName,
       a.doctor_user_id AS doctorUserId,
       u.full_name AS doctorName,
       c.id AS consultationId
     FROM appointments a
     INNER JOIN patients p ON p.id = a.patient_id
     INNER JOIN departments d ON d.id = a.department_id
     INNER JOIN users u ON u.id = a.doctor_user_id
     LEFT JOIN consultations c ON c.appointment_id = a.id
     WHERE a.appointment_date = CURDATE()
       AND a.status NOT IN ('CANCELLED', 'NO_SHOW')
       ${doctorFilter}
     ORDER BY
       FIELD(a.status, 'IN_CONSULTATION', 'CHECKED_IN', 'SCHEDULED', 'COMPLETED'),
       COALESCE(a.token_number, 9999) ASC,
       a.appointment_time ASC`,
    params
  );

  res.json({
    success: true,
    kpis: {
      totalToday: Number(stats.totalToday || 0),
      scheduled: Number(stats.scheduled || 0),
      waiting: Number(stats.waiting || 0),
      inConsultation: Number(stats.inConsultation || 0),
      completedToday: Number(stats.completedToday || 0),
      totalConsultations: Number(totals.totalConsultations || 0),
      totalPrescriptions: Number(totals.totalPrescriptions || 0),
    },
    queue,
  });
});

export const getDoctorCatalogs = asyncHandler(async (_req, res) => {
  const [medicines] = await pool.query(`
    SELECT
      m.id, m.sku, m.name, m.generic_name AS genericName, m.category,
      m.dosage_form AS dosageForm, m.strength, m.unit_price AS unitPrice,
      COALESCE(SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity_available ELSE 0 END), 0) AS stockAvailable
    FROM medicines m
    LEFT JOIN medicine_batches mb ON mb.medicine_id = m.id
    WHERE m.is_active = 1
    GROUP BY m.id, m.sku, m.name, m.generic_name, m.category, m.dosage_form, m.strength, m.unit_price
    ORDER BY m.name ASC
  `);

  const [labTests] = await pool.query(`
    SELECT id, code, name, category, sample_type AS sampleType, normal_range AS normalRange, unit, price
    FROM lab_tests_catalog
    WHERE is_active = 1
    ORDER BY category ASC, name ASC
  `);

  res.json({ success: true, medicines, labTests });
});

async function notifyNextWaitingPatient(doctorUserId, doctorName) {
  const [[nextWaiting]] = await pool.query(
    `SELECT
       a.id, a.token_number AS tokenNumber,
       p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone
     FROM appointments a
     INNER JOIN patients p ON p.id = a.patient_id
     WHERE a.doctor_user_id = ?
       AND a.appointment_date = CURDATE()
       AND a.status = 'CHECKED_IN'
     ORDER BY COALESCE(a.token_number, 9999) ASC, a.appointment_time ASC
     LIMIT 1`,
    [doctorUserId]
  );

  if (nextWaiting) {
    await sendNotification({
      recipientUserId: nextWaiting.patientUserId,
      recipientRole: 'PATIENT',
      recipientPhone: nextWaiting.patientPhone,
      recipientName: nextWaiting.patientName,
      eventType: 'QUEUE_UP_NEXT',
      title: `Get Ready — You Are Next!${nextWaiting.tokenNumber ? ` (Token #${nextWaiting.tokenNumber})` : ''}`,
      message: `Hello ${nextWaiting.patientName}, you are next in line for ${doctorName}. Please proceed near the consultation cabin.`,
    });
  }
}

export const startConsultation = asyncHandler(async (req, res) => {
  const apptId = Number(req.params.appointmentId);

  const [[appt]] = await pool.query(
    `SELECT
       a.id, a.doctor_user_id AS doctorUserId, a.status, a.token_number AS tokenNumber,
       p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone,
       u.full_name AS doctorName
     FROM appointments a
     INNER JOIN patients p ON p.id = a.patient_id
     INNER JOIN users u ON u.id = a.doctor_user_id
     WHERE a.id = ? LIMIT 1`,
    [apptId]
  );

  if (!appt) throw new AppError('Appointment not found.', 404);
  if (req.user.role !== 'ADMIN' && appt.doctorUserId !== req.user.id) {
    throw new AppError('This appointment is assigned to another doctor.', 403);
  }
  if (appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') {
    throw new AppError(`Cannot start a ${appt.status.toLowerCase()} appointment.`, 400);
  }

  if (appt.status !== 'COMPLETED' && appt.status !== 'IN_CONSULTATION') {
    await pool.query("UPDATE appointments SET status = 'IN_CONSULTATION' WHERE id = ?", [apptId]);

    await sendNotification({
      recipientUserId: appt.patientUserId,
      recipientRole: 'PATIENT',
      recipientPhone: appt.patientPhone,
      recipientName: appt.patientName,
      eventType: 'CONSULTATION_STARTED',
      title: `Your Turn Now — Enter Cabin${appt.tokenNumber ? ` (Token #${appt.tokenNumber})` : ''}`,
      message: `Hello ${appt.patientName}, ${appt.doctorName} is calling you into the cabin now. Please enter the consultation room.`,
    });

    await notifyNextWaitingPatient(appt.doctorUserId, appt.doctorName);
  }

  res.json({ success: true, message: 'Consultation started.' });
});

export const callNextPatient = asyncHandler(async (req, res) => {
  const doctorId = req.user.id;
  const completeCurrent = Boolean(req.body?.completeCurrent);

  const connection = await pool.getConnection();
  let nextAppt;
  let doctorName = req.user.fullName;

  try {
    await connection.beginTransaction();

    const [[currentInCabin]] = await connection.query(
      `SELECT id, token_number AS tokenNumber
       FROM appointments
       WHERE doctor_user_id = ? AND appointment_date = CURDATE() AND status = 'IN_CONSULTATION'
       LIMIT 1 FOR UPDATE`,
      [doctorId]
    );

    if (currentInCabin) {
      if (!completeCurrent) {
        throw new AppError(
          `Token #${currentInCabin.tokenNumber || ''} is currently inside your cabin. Finish their consultation first or confirm to close & call next.`,
          409
        );
      }
      await connection.query("UPDATE appointments SET status = 'COMPLETED' WHERE id = ?", [
        currentInCabin.id,
      ]);
    }

    const [[nextRow]] = await connection.query(
      `SELECT
         a.id, a.appointment_code AS appointmentCode, a.token_number AS tokenNumber,
         p.id AS patientId, p.user_id AS patientUserId, p.full_name AS patientName,
         p.phone AS patientPhone, p.uhid,
         u.full_name AS doctorName
       FROM appointments a
       INNER JOIN patients p ON p.id = a.patient_id
       INNER JOIN users u ON u.id = a.doctor_user_id
       WHERE a.doctor_user_id = ?
         AND a.appointment_date = CURDATE()
         AND a.status = 'CHECKED_IN'
       ORDER BY COALESCE(a.token_number, 9999) ASC, a.appointment_time ASC
       LIMIT 1 FOR UPDATE`,
      [doctorId]
    );

    if (!nextRow) {
      throw new AppError('No checked-in patients are currently waiting in your queue.', 404);
    }

    await connection.query("UPDATE appointments SET status = 'IN_CONSULTATION' WHERE id = ?", [
      nextRow.id,
    ]);

    nextAppt = nextRow;
    doctorName = nextRow.doctorName;
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await sendNotification({
    recipientUserId: nextAppt.patientUserId,
    recipientRole: 'PATIENT',
    recipientPhone: nextAppt.patientPhone,
    recipientName: nextAppt.patientName,
    eventType: 'CABIN_CALLED',
    title: `Your Turn Now — Enter Cabin${nextAppt.tokenNumber ? ` (Token #${nextAppt.tokenNumber})` : ''}`,
    message: `Hello ${nextAppt.patientName} (${nextAppt.uhid}), ${doctorName} has invited you into the cabin now.`,
  });

  await notifyNextWaitingPatient(doctorId, doctorName);

  res.json({
    success: true,
    appointment: nextAppt,
    message: `Called ${nextAppt.patientName}${nextAppt.tokenNumber ? ` (Token #${nextAppt.tokenNumber})` : ''} into your cabin.`,
  });
});

export const getPatientEmr = asyncHandler(async (req, res) => {
  const patientId = Number(req.params.patientId);

  const [[patient]] = await pool.query(
    `SELECT
       id, uhid, full_name AS fullName,
       DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS dateOfBirth,
       gender, blood_group AS bloodGroup, phone, email, address,
       allergies, chronic_conditions AS chronicConditions
     FROM patients
     WHERE id = ? LIMIT 1`,
    [patientId]
  );
  if (!patient) throw new AppError('Patient not found.', 404);

  const [vitals] = await pool.query(
    `SELECT
       v.id, v.temperature_c AS temperatureC, v.bp_systolic AS bpSystolic,
       v.bp_diastolic AS bpDiastolic, v.heart_rate AS heartRate,
       v.respiratory_rate AS respiratoryRate, v.spo2_percent AS spo2Percent,
       v.weight_kg AS weightKg, v.height_cm AS heightCm, v.notes,
       v.recorded_at AS recordedAt, u.full_name AS recordedBy
     FROM vitals v
     INNER JOIN users u ON u.id = v.recorded_by_user_id
     WHERE v.patient_id = ?
     ORDER BY v.recorded_at DESC
     LIMIT 15`,
    [patientId]
  );

  const [consultations] = await pool.query(
    `SELECT
       c.id, c.appointment_id AS appointmentId, c.chief_complaint AS chiefComplaint,
       c.clinical_notes AS clinicalNotes, c.diagnosis, c.icd_code AS icdCode,
       DATE_FORMAT(c.follow_up_date, '%Y-%m-%d') AS followUpDate, c.advice,
       c.created_at AS createdAt, u.full_name AS doctorName, d.name AS departmentName
     FROM consultations c
     INNER JOIN users u ON u.id = c.doctor_user_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     WHERE c.patient_id = ?
     ORDER BY c.created_at DESC
     LIMIT 25`,
    [patientId]
  );

  const [prescriptions] = await pool.query(
    `SELECT
       rx.id, rx.rx_code AS rxCode, rx.status, rx.notes, rx.created_at AS createdAt,
       u.full_name AS doctorName
     FROM prescriptions rx
     INNER JOIN users u ON u.id = rx.doctor_user_id
     WHERE rx.patient_id = ?
     ORDER BY rx.created_at DESC
     LIMIT 20`,
    [patientId]
  );

  if (prescriptions.length > 0) {
    const rxIds = prescriptions.map((r) => r.id);
    const [rxItems] = await pool.query(
      `SELECT id, prescription_id AS prescriptionId, medicine_name AS medicineName,
              dosage, frequency, duration_days AS durationDays,
              quantity_prescribed AS quantityPrescribed, quantity_dispensed AS quantityDispensed,
              instructions
       FROM prescription_items
       WHERE prescription_id IN (?)`,
      [rxIds]
    );
    const itemMap = new Map();
    for (const item of rxItems) {
      if (!itemMap.has(item.prescriptionId)) itemMap.set(item.prescriptionId, []);
      itemMap.get(item.prescriptionId).push(item);
    }
    for (const rx of prescriptions) {
      rx.items = itemMap.get(rx.id) || [];
    }
  }

  const [labOrders] = await pool.query(
    `SELECT
       lo.id, lo.order_code AS orderCode, lo.status, lo.priority,
       lo.ordered_at AS orderedAt, lo.completed_at AS completedAt,
       u.full_name AS orderedByName
     FROM lab_orders lo
     INNER JOIN users u ON u.id = lo.ordered_by_user_id
     WHERE lo.patient_id = ?
     ORDER BY lo.ordered_at DESC
     LIMIT 20`,
    [patientId]
  );

  if (labOrders.length > 0) {
    const loIds = labOrders.map((l) => l.id);
    const [loItems] = await pool.query(
      `SELECT loi.id, loi.lab_order_id AS labOrderId, t.code, t.name,
              t.normal_range AS normalRange, t.unit,
              loi.result_value AS resultValue, loi.is_abnormal AS isAbnormal, loi.remarks
       FROM lab_order_items loi
       INNER JOIN lab_tests_catalog t ON t.id = loi.lab_test_id
       WHERE loi.lab_order_id IN (?)`,
      [loIds]
    );
    const loMap = new Map();
    for (const item of loItems) {
      if (!loMap.has(item.labOrderId)) loMap.set(item.labOrderId, []);
      loMap.get(item.labOrderId).push(item);
    }
    for (const lo of labOrders) {
      lo.items = loMap.get(lo.id) || [];
    }
  }

  const activeAdmission = await getActivePatientAdmission(pool, patientId);

  res.json({
    success: true,
    patient,
    activeAdmission,
    vitals,
    consultations,
    prescriptions,
    labOrders,
  });
});

export const submitConsultation = asyncHandler(async (req, res) => {
  const {
    appointmentId,
    chiefComplaint,
    clinicalNotes,
    diagnosis,
    icdCode,
    followUpDate,
    advice,
    vitals,
    prescriptionItems = [],
    prescriptionNotes,
    labTestIds = [],
    labPriority = 'ROUTINE',
    labClinicalNotes,
  } = req.body;

  const connection = await pool.getConnection();
  let consultationId;
  let rxCode = null;
  let labOrderCode = null;
  let patientInfo;
  let doctorName;

  try {
    await connection.beginTransaction();

    const [[appt]] = await connection.query(
      `SELECT
         a.id, a.appointment_code AS appointmentCode, a.patient_id AS patientId,
         a.doctor_user_id AS doctorUserId, a.status,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid,
         u.full_name AS doctorName
       FROM appointments a
       INNER JOIN patients p ON p.id = a.patient_id
       INNER JOIN users u ON u.id = a.doctor_user_id
       WHERE a.id = ? LIMIT 1`,
      [appointmentId]
    );

    if (!appt) throw new AppError('Appointment not found.', 404);
    if (req.user.role !== 'ADMIN' && appt.doctorUserId !== req.user.id) {
      throw new AppError('Cannot submit consultation for another doctor’s appointment.', 403);
    }
    if (appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') {
      throw new AppError('Cannot consult on a cancelled or no-show appointment.', 400);
    }

    const [[existingConsult]] = await connection.query(
      'SELECT id FROM consultations WHERE appointment_id = ? LIMIT 1',
      [appointmentId]
    );
    if (existingConsult) {
      throw new AppError('A consultation has already been submitted for this appointment.', 409);
    }

    patientInfo = {
      id: appt.patientId,
      userId: appt.patientUserId,
      fullName: appt.patientName,
      phone: appt.patientPhone,
      uhid: appt.uhid,
    };
    doctorName = appt.doctorName;

    // 1. Optional vitals recorded during consultation
    if (
      vitals &&
      Object.values(vitals).some((v) => v !== null && v !== undefined && v !== '')
    ) {
      await connection.query(
        `INSERT INTO vitals
         (patient_id, appointment_id, recorded_by_user_id, temperature_c, bp_systolic, bp_diastolic,
          heart_rate, spo2_percent, weight_kg)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          appt.patientId,
          appointmentId,
          req.user.id,
          vitals.temperatureC ?? null,
          vitals.bpSystolic ?? null,
          vitals.bpDiastolic ?? null,
          vitals.heartRate ?? null,
          vitals.spo2Percent ?? null,
          vitals.weightKg ?? null,
        ]
      );
    }

    // 2. Insert Consultation
    const [cRes] = await connection.query(
      `INSERT INTO consultations
       (appointment_id, patient_id, doctor_user_id, chief_complaint, clinical_notes,
        diagnosis, icd_code, follow_up_date, advice)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        appointmentId,
        appt.patientId,
        appt.doctorUserId,
        chiefComplaint.trim(),
        clinicalNotes?.trim() || null,
        diagnosis.trim(),
        icdCode?.trim() || null,
        followUpDate || null,
        advice?.trim() || null,
      ]
    );
    consultationId = cRes.insertId;

    // 3. Optional E-Prescription
    if (prescriptionItems.length > 0) {
      rxCode = await generateNextSequenceCode(connection, 'prescriptions', 'RX');
      const [rxRes] = await connection.query(
        `INSERT INTO prescriptions (rx_code, consultation_id, patient_id, doctor_user_id, status, notes)
         VALUES (?, ?, ?, ?, 'PENDING', ?)`,
        [rxCode, consultationId, appt.patientId, appt.doctorUserId, prescriptionNotes?.trim() || null]
      );
      const rxId = rxRes.insertId;

      for (const item of prescriptionItems) {
        let resolvedMedId = item.medicineId || null;
        if (!resolvedMedId) {
          const [[matchedMed]] = await connection.query(
            'SELECT id FROM medicines WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1',
            [item.medicineName]
          );
          if (matchedMed) resolvedMedId = matchedMed.id;
        }
        await connection.query(
          `INSERT INTO prescription_items
           (prescription_id, medicine_id, medicine_name, dosage, frequency, duration_days, quantity_prescribed, instructions)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rxId,
            resolvedMedId,
            item.medicineName.trim(),
            item.dosage.trim(),
            item.frequency.trim(),
            Number(item.durationDays || 5),
            Number(item.quantityPrescribed || 1),
            item.instructions?.trim() || null,
          ]
        );
      }
    }

    // 4. Optional Lab Orders
    if (labTestIds.length > 0) {
      labOrderCode = await generateNextSequenceCode(connection, 'lab_orders', 'LAB');
      const [loRes] = await connection.query(
        `INSERT INTO lab_orders
         (order_code, consultation_id, patient_id, ordered_by_user_id, status, priority, clinical_notes)
         VALUES (?, ?, ?, ?, 'ORDERED', ?, ?)`,
        [
          labOrderCode,
          consultationId,
          appt.patientId,
          appt.doctorUserId,
          labPriority || 'ROUTINE',
          labClinicalNotes?.trim() || null,
        ]
      );
      const labOrderId = loRes.insertId;

      for (const testId of labTestIds) {
        await connection.query(
          'INSERT INTO lab_order_items (lab_order_id, lab_test_id) VALUES (?, ?)',
          [labOrderId, Number(testId)]
        );
      }
    }

    // 5. Mark appointment COMPLETED
    await connection.query("UPDATE appointments SET status = 'COMPLETED' WHERE id = ?", [
      appointmentId,
    ]);

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'CONSULTATION_COMPLETED',
    entityType: 'CONSULTATION',
    entityId: consultationId,
    details: { appointmentId, rxCode, labOrderCode },
    ipAddress: req.ip,
  });

  // Dispatch WhatsApp / Portal notifications
  const extras = [];
  if (rxCode) extras.push(`E-Prescription: ${rxCode}`);
  if (labOrderCode) extras.push(`Lab Order: ${labOrderCode}`);

  const notifTasks = [
    sendNotification({
      recipientUserId: patientInfo.userId,
      recipientRole: 'PATIENT',
      recipientPhone: patientInfo.phone,
      recipientName: patientInfo.fullName,
      eventType: 'CONSULTATION_COMPLETED',
      title: `Consultation Completed (${doctorName})`,
      message: `Hello ${patientInfo.fullName} (${patientInfo.uhid}), your consultation with ${doctorName} is complete. Diagnosis: ${diagnosis.trim()}.${extras.length ? ` ${extras.join(' | ')}.` : ''}`,
    }),
  ];

  if (rxCode) {
    notifTasks.push(
      sendNotification({
        recipientUserId: null,
        recipientRole: 'PHARMACIST',
        recipientName: 'Pharmacy Desk',
        eventType: 'PRESCRIPTION_ISSUED',
        title: `New E-Prescription: ${rxCode}`,
        message: `${doctorName} issued ${rxCode} for ${patientInfo.fullName} (${patientInfo.uhid}) with ${prescriptionItems.length} medicine(s). Ready for dispensing.`,
      })
    );
  }

  if (labOrderCode) {
    notifTasks.push(
      sendNotification({
        recipientUserId: null,
        recipientRole: 'LAB_TECH',
        recipientName: 'Diagnostics Lab',
        eventType: 'LAB_ORDER_CREATED',
        title: `New Lab Order: ${labOrderCode} (${labPriority})`,
        message: `${doctorName} ordered ${labTestIds.length} test(s) for ${patientInfo.fullName} (${patientInfo.uhid}). Ready for sample collection.`,
      })
    );
  }

  await Promise.all(notifTasks);

  res.status(201).json({
    success: true,
    consultationId,
    rxCode,
    labOrderCode,
    message: 'Consultation completed and orders dispatched.',
  });
});

export const listDoctorPrescriptions = asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === 'ADMIN';
  const where = isAdmin ? '' : 'WHERE rx.doctor_user_id = ?';
  const params = isAdmin ? [] : [req.user.id];

  const [prescriptions] = await pool.query(
    `SELECT
       rx.id, rx.rx_code AS rxCode, rx.status, rx.notes, rx.created_at AS createdAt,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.gender, p.phone AS patientPhone,
       u.full_name AS doctorName, sp.qualification, sp.license_number AS licenseNumber,
       d.name AS departmentName, c.diagnosis
     FROM prescriptions rx
     INNER JOIN patients p ON p.id = rx.patient_id
     INNER JOIN users u ON u.id = rx.doctor_user_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     LEFT JOIN consultations c ON c.id = rx.consultation_id
     ${where}
     ORDER BY rx.created_at DESC
     LIMIT 100`,
    params
  );

  if (prescriptions.length > 0) {
    const ids = prescriptions.map((r) => r.id);
    const [items] = await pool.query(
      `SELECT pi.id, pi.prescription_id AS prescriptionId, pi.medicine_name AS medicineName,
              pi.dosage, pi.frequency, pi.duration_days AS durationDays,
              pi.quantity_prescribed AS quantityPrescribed, pi.quantity_dispensed AS quantityDispensed,
              pi.instructions, m.category AS medicineCategory, m.dosage_form AS dosageForm,
              m.strength, m.unit_price AS unitPrice
       FROM prescription_items pi
       LEFT JOIN medicines m ON m.id = pi.medicine_id
       WHERE pi.prescription_id IN (?)`,
      [ids]
    );
    const map = new Map();
    for (const it of items) {
      if (!map.has(it.prescriptionId)) map.set(it.prescriptionId, []);
      map.get(it.prescriptionId).push(it);
    }
    for (const rx of prescriptions) {
      rx.items = map.get(rx.id) || [];
    }
  }

  res.json({ success: true, prescriptions });
});
