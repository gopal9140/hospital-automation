import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';

export const getIpdOverview = asyncHandler(async (_req, res) => {
  const [[bedStats]] = await pool.query(`
    SELECT
      COUNT(*) AS totalBeds,
      SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) AS availableBeds,
      SUM(CASE WHEN status = 'OCCUPIED' THEN 1 ELSE 0 END) AS occupiedBeds,
      SUM(CASE WHEN status = 'CLEANING' THEN 1 ELSE 0 END) AS cleaningBeds,
      SUM(CASE WHEN status = 'MAINTENANCE' THEN 1 ELSE 0 END) AS maintenanceBeds
    FROM beds
  `);

  const [[vitalsToday]] = await pool.query(
    'SELECT COUNT(*) AS count FROM vitals WHERE DATE(recorded_at) = CURDATE()'
  );

  const [wards] = await pool.query(`
    SELECT id, code, name, ward_type AS wardType, floor, daily_rate AS dailyRate
    FROM wards
    WHERE is_active = 1
    ORDER BY id ASC
  `);

  const [beds] = await pool.query(`
    SELECT
      b.id, b.ward_id AS wardId, b.bed_number AS bedNumber, b.status,
      a.id AS admissionId, a.admission_code AS admissionCode,
      a.admission_reason AS admissionReason, a.admitted_at AS admittedAt,
      a.admitted_by_user_id AS admittedByUserId,
      p.id AS patientId, p.uhid, p.full_name AS patientName,
      p.gender, p.blood_group AS bloodGroup, p.allergies,
      u.id AS doctorUserId, u.full_name AS doctorName
    FROM beds b
    LEFT JOIN admissions a ON a.bed_id = b.id AND a.status = 'ADMITTED'
    LEFT JOIN patients p ON p.id = a.patient_id
    LEFT JOIN users u ON u.id = a.doctor_user_id
    ORDER BY b.ward_id ASC, b.bed_number ASC
  `);

  const wardMap = new Map(wards.map((w) => [w.id, { ...w, beds: [] }]));
  for (const bed of beds) {
    wardMap.get(bed.wardId)?.beds.push(bed);
  }

  const [activeAdmissions] = await pool.query(`
    SELECT
      a.id, a.admission_code AS admissionCode, a.admission_reason AS admissionReason,
      a.admitted_at AS admittedAt, a.bed_id AS bedId, a.admitted_by_user_id AS admittedByUserId,
      b.bed_number AS bedNumber, w.name AS wardName, w.ward_type AS wardType,
      w.daily_rate AS dailyRate,
      p.id AS patientId, p.uhid, p.full_name AS patientName,
      p.blood_group AS bloodGroup, p.allergies,
      u.id AS doctorUserId, u.full_name AS doctorName
    FROM admissions a
    INNER JOIN beds b ON b.id = a.bed_id
    INNER JOIN wards w ON w.id = b.ward_id
    INNER JOIN patients p ON p.id = a.patient_id
    INNER JOIN users u ON u.id = a.doctor_user_id
    WHERE a.status = 'ADMITTED'
    ORDER BY a.admitted_at DESC
  `);

  res.json({
    success: true,
    kpis: {
      totalBeds: Number(bedStats.totalBeds || 0),
      availableBeds: Number(bedStats.availableBeds || 0),
      occupiedBeds: Number(bedStats.occupiedBeds || 0),
      cleaningBeds: Number(bedStats.cleaningBeds || 0),
      maintenanceBeds: Number(bedStats.maintenanceBeds || 0),
      activeAdmissions: activeAdmissions.length,
      vitalsToday: Number(vitalsToday.count || 0),
    },
    wards: Array.from(wardMap.values()),
    activeAdmissions,
  });
});

export const admitPatient = asyncHandler(async (req, res) => {
  const {
    patientId,
    doctorUserId,
    bedId,
    admissionReason,
    appointmentId = null,
    completeAppointment = false,
  } = req.body;

  const connection = await pool.getConnection();
  let admissionId;
  let admissionCode;
  let patientInfo;
  let doctorInfo;
  let bedInfo;

  try {
    await connection.beginTransaction();

    const [[patient]] = await connection.query(
      'SELECT id, user_id AS userId, full_name AS fullName, phone, uhid FROM patients WHERE id = ? LIMIT 1',
      [patientId]
    );
    if (!patient) throw new AppError('Patient not found.', 404);
    patientInfo = patient;

    const [[existingAdm]] = await connection.query(
      "SELECT id, admission_code AS code FROM admissions WHERE patient_id = ? AND status = 'ADMITTED' LIMIT 1",
      [patientId]
    );
    if (existingAdm) {
      throw new AppError(
        `Patient is already admitted (${existingAdm.code}). Transfer or discharge first.`,
        409
      );
    }

    const [[doctor]] = await connection.query(
      `SELECT u.id, u.full_name AS fullName, u.phone FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND r.code = 'DOCTOR' AND u.is_active = 1 LIMIT 1`,
      [doctorUserId]
    );
    if (!doctor) throw new AppError('Attending doctor not found or inactive.', 400);
    doctorInfo = doctor;

    const [[bed]] = await connection.query(
      `SELECT b.id, b.bed_number AS bedNumber, b.status, w.name AS wardName, w.daily_rate AS dailyRate
       FROM beds b
       INNER JOIN wards w ON w.id = b.ward_id
       WHERE b.id = ? FOR UPDATE`,
      [bedId]
    );
    if (!bed) throw new AppError('Bed not found.', 404);
    if (bed.status !== 'AVAILABLE') {
      throw new AppError(`Bed ${bed.bedNumber} is currently ${bed.status} and cannot be assigned.`, 409);
    }
    bedInfo = bed;

    admissionCode = await generateNextSequenceCode(connection, 'admissions', 'ADM');

    const [admRes] = await connection.query(
      `INSERT INTO admissions
       (admission_code, patient_id, doctor_user_id, bed_id, admitted_by_user_id, admission_reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ADMITTED')`,
      [admissionCode, patientId, doctorUserId, bedId, req.user.id, admissionReason.trim()]
    );
    admissionId = admRes.insertId;

    await connection.query("UPDATE beds SET status = 'OCCUPIED' WHERE id = ?", [bedId]);

    if (appointmentId && completeAppointment) {
      await connection.query(
        `UPDATE appointments
         SET status = 'COMPLETED'
         WHERE id = ? AND patient_id = ? AND status IN ('SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION')`,
        [appointmentId, patientId]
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
    action: 'PATIENT_ADMITTED',
    entityType: 'ADMISSION',
    entityId: admissionCode,
    details: { patientId, bedId, doctorUserId },
    ipAddress: req.ip,
  });

  await Promise.all([
    sendNotification({
      recipientUserId: patientInfo.userId,
      recipientRole: 'PATIENT',
      recipientPhone: patientInfo.phone,
      recipientName: patientInfo.fullName,
      eventType: 'BED_ASSIGNED',
      title: `Bed Assigned: ${bedInfo.wardName} — Bed ${bedInfo.bedNumber}`,
      message: `Hello ${patientInfo.fullName} (${patientInfo.uhid}), your admission (${admissionCode}) is confirmed in ${bedInfo.wardName}, Bed ${bedInfo.bedNumber} under ${doctorInfo.fullName}.`,
    }),
    sendNotification({
      recipientUserId: doctorInfo.id,
      recipientRole: 'DOCTOR',
      recipientPhone: doctorInfo.phone,
      recipientName: doctorInfo.fullName,
      eventType: 'BED_ASSIGNED',
      title: `IPD Admission: ${patientInfo.fullName}`,
      message: `${patientInfo.fullName} (${patientInfo.uhid}) admitted to ${bedInfo.wardName}, Bed ${bedInfo.bedNumber} (${admissionCode}). Reason: ${admissionReason.trim()}.`,
    }),
    sendNotification({
      recipientUserId: null,
      recipientRole: 'NURSE',
      recipientName: 'Nursing Station',
      eventType: 'BED_ASSIGNED',
      title: `New Bed Assignment: ${bedInfo.bedNumber}`,
      message: `${patientInfo.fullName} (${patientInfo.uhid}) assigned to ${bedInfo.wardName}, Bed ${bedInfo.bedNumber} under ${doctorInfo.fullName}. Please record initial IPD vitals.`,
    }),
  ]);

  res.status(201).json({
    success: true,
    id: admissionId,
    admissionCode,
    message: `Patient admitted (${admissionCode}) to ${bedInfo.wardName} — Bed ${bedInfo.bedNumber}.`,
  });
});

export const transferBed = asyncHandler(async (req, res) => {
  const admissionId = Number(req.params.id);
  const { targetBedId } = req.body;

  const connection = await pool.getConnection();
  let details;

  try {
    await connection.beginTransaction();

    const [[adm]] = await connection.query(
      `SELECT
         a.id, a.admission_code AS admissionCode, a.bed_id AS oldBedId, a.status,
         a.doctor_user_id AS doctorUserId, a.admitted_by_user_id AS admittedByUserId,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid,
         ob.bed_number AS oldBedNumber, ow.name AS oldWardName
       FROM admissions a
       INNER JOIN patients p ON p.id = a.patient_id
       INNER JOIN beds ob ON ob.id = a.bed_id
       INNER JOIN wards ow ON ow.id = ob.ward_id
       WHERE a.id = ? FOR UPDATE`,
      [admissionId]
    );
    if (!adm) throw new AppError('Admission not found.', 404);
    if (
      req.user.role === 'DOCTOR' &&
      adm.doctorUserId !== req.user.id &&
      adm.admittedByUserId !== req.user.id
    ) {
      throw new AppError('You can only transfer patients admitted under your care.', 403);
    }
    if (adm.status !== 'ADMITTED') {
      throw new AppError('Only active admissions can be transferred.', 400);
    }
    if (adm.oldBedId === Number(targetBedId)) {
      throw new AppError('Target bed must be different from current bed.', 400);
    }

    const [[newBed]] = await connection.query(
      `SELECT b.id, b.bed_number AS bedNumber, b.status, w.name AS wardName
       FROM beds b INNER JOIN wards w ON w.id = b.ward_id
       WHERE b.id = ? FOR UPDATE`,
      [targetBedId]
    );
    if (!newBed) throw new AppError('Target bed not found.', 404);
    if (newBed.status !== 'AVAILABLE') {
      throw new AppError(`Bed ${newBed.bedNumber} is ${newBed.status}.`, 409);
    }

    await connection.query("UPDATE beds SET status = 'CLEANING' WHERE id = ?", [adm.oldBedId]);
    await connection.query("UPDATE beds SET status = 'OCCUPIED' WHERE id = ?", [targetBedId]);
    await connection.query('UPDATE admissions SET bed_id = ? WHERE id = ?', [targetBedId, admissionId]);

    details = { adm, newBed };
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await Promise.all([
    sendNotification({
      recipientUserId: details.adm.patientUserId,
      recipientRole: 'PATIENT',
      recipientPhone: details.adm.patientPhone,
      recipientName: details.adm.patientName,
      eventType: 'BED_TRANSFERRED',
      title: `Bed Transfer: ${details.newBed.wardName} — Bed ${details.newBed.bedNumber}`,
      message: `Hello ${details.adm.patientName}, you have been moved from ${details.adm.oldWardName} (${details.adm.oldBedNumber}) to ${details.newBed.wardName}, Bed ${details.newBed.bedNumber}.`,
    }),
    sendNotification({
      recipientUserId: null,
      recipientRole: 'NURSE',
      recipientName: 'Nursing Station',
      eventType: 'BED_TRANSFERRED',
      title: `Bed Transfer (${details.adm.admissionCode})`,
      message: `${details.adm.patientName} (${details.adm.uhid}) transferred to ${details.newBed.wardName} Bed ${details.newBed.bedNumber}. Bed ${details.adm.oldBedNumber} marked CLEANING.`,
    }),
  ]);

  res.json({
    success: true,
    message: `Transferred to ${details.newBed.wardName} — Bed ${details.newBed.bedNumber}.`,
  });
});

export const dischargePatient = asyncHandler(async (req, res) => {
  const admissionId = Number(req.params.id);
  const { dischargeSummary } = req.body;

  const connection = await pool.getConnection();
  let admInfo;

  try {
    await connection.beginTransaction();

    const [[adm]] = await connection.query(
      `SELECT
         a.id, a.admission_code AS admissionCode, a.bed_id AS bedId, a.status,
         b.bed_number AS bedNumber, w.name AS wardName,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid
       FROM admissions a
       INNER JOIN beds b ON b.id = a.bed_id
       INNER JOIN wards w ON w.id = b.ward_id
       INNER JOIN patients p ON p.id = a.patient_id
       WHERE a.id = ? FOR UPDATE`,
      [admissionId]
    );
    if (!adm) throw new AppError('Admission not found.', 404);
    if (adm.status !== 'ADMITTED') {
      throw new AppError('Patient is already discharged.', 400);
    }

    await connection.query(
      `UPDATE admissions
       SET status = 'DISCHARGED', discharged_at = CURRENT_TIMESTAMP, discharge_summary = ?
       WHERE id = ?`,
      [dischargeSummary?.trim() || 'Discharged in stable condition.', admissionId]
    );
    await connection.query("UPDATE beds SET status = 'CLEANING' WHERE id = ?", [adm.bedId]);

    admInfo = adm;
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'PATIENT_DISCHARGED',
    entityType: 'ADMISSION',
    entityId: admInfo.admissionCode,
    ipAddress: req.ip,
  });

  await Promise.all([
    sendNotification({
      recipientUserId: admInfo.patientUserId,
      recipientRole: 'PATIENT',
      recipientPhone: admInfo.patientPhone,
      recipientName: admInfo.patientName,
      eventType: 'PATIENT_DISCHARGED',
      title: `Discharge Completed (${admInfo.admissionCode})`,
      message: `Hello ${admInfo.patientName}, your discharge from ${admInfo.wardName} (Bed ${admInfo.bedNumber}) is complete. Please collect your final bill & summary at the Billing Desk.`,
    }),
    sendNotification({
      recipientUserId: null,
      recipientRole: 'BILLING',
      recipientName: 'Billing Desk',
      eventType: 'PATIENT_DISCHARGED',
      title: `IPD Discharge Ready for Billing: ${admInfo.admissionCode}`,
      message: `${admInfo.patientName} (${admInfo.uhid}) discharged from ${admInfo.wardName} Bed ${admInfo.bedNumber}. Prepare final room & IPD invoice.`,
    }),
  ]);

  res.json({
    success: true,
    message: `Patient discharged (${admInfo.admissionCode}). Bed ${admInfo.bedNumber} set to CLEANING.`,
  });
});

export const updateWardBedStatus = asyncHandler(async (req, res) => {
  const bedId = Number(req.params.bedId);
  const { status } = req.body;

  const [[bed]] = await pool.query('SELECT id, status FROM beds WHERE id = ? LIMIT 1', [bedId]);
  if (!bed) throw new AppError('Bed not found.', 404);
  if (bed.status === 'OCCUPIED') {
    throw new AppError('Cannot change status of an occupied bed until patient is discharged.', 400);
  }

  await pool.query('UPDATE beds SET status = ? WHERE id = ?', [status, bedId]);
  res.json({ success: true, message: `Bed status updated to ${status}.` });
});

export const listVitals = asyncHandler(async (req, res) => {
  const { patientId } = req.query;
  const where = patientId ? 'WHERE v.patient_id = ?' : '';
  const params = patientId ? [Number(patientId)] : [];

  const [vitals] = await pool.query(
    `SELECT
       v.id, v.patient_id AS patientId, v.admission_id AS admissionId,
       v.temperature_c AS temperatureC, v.bp_systolic AS bpSystolic,
       v.bp_diastolic AS bpDiastolic, v.heart_rate AS heartRate,
       v.respiratory_rate AS respiratoryRate, v.spo2_percent AS spo2Percent,
       v.weight_kg AS weightKg, v.height_cm AS heightCm, v.notes,
       v.recorded_at AS recordedAt,
       p.uhid, p.full_name AS patientName,
       u.full_name AS recordedBy
     FROM vitals v
     INNER JOIN patients p ON p.id = v.patient_id
     INNER JOIN users u ON u.id = v.recorded_by_user_id
     ${where}
     ORDER BY v.recorded_at DESC
     LIMIT 100`,
    params
  );

  res.json({ success: true, vitals });
});

export const recordVitals = asyncHandler(async (req, res) => {
  const {
    patientId,
    admissionId,
    appointmentId,
    temperatureC,
    bpSystolic,
    bpDiastolic,
    heartRate,
    respiratoryRate,
    spo2Percent,
    weightKg,
    heightCm,
    notes,
  } = req.body;

  const [[patient]] = await pool.query(
    'SELECT id, uhid, full_name AS fullName FROM patients WHERE id = ? LIMIT 1',
    [patientId]
  );
  if (!patient) throw new AppError('Patient not found.', 404);

  const [result] = await pool.query(
    `INSERT INTO vitals
     (patient_id, appointment_id, admission_id, recorded_by_user_id,
      temperature_c, bp_systolic, bp_diastolic, heart_rate, respiratory_rate,
      spo2_percent, weight_kg, height_cm, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      patientId,
      appointmentId || null,
      admissionId || null,
      req.user.id,
      temperatureC ?? null,
      bpSystolic ?? null,
      bpDiastolic ?? null,
      heartRate ?? null,
      respiratoryRate ?? null,
      spo2Percent ?? null,
      weightKg ?? null,
      heightCm ?? null,
      notes?.trim() || null,
    ]
  );

  // Check for critical vitals alert
  const alerts = [];
  if (spo2Percent && Number(spo2Percent) < 92) alerts.push(`Low SpO2 (${spo2Percent}%)`);
  if (temperatureC && Number(temperatureC) >= 39.0) alerts.push(`High Fever (${temperatureC}°C)`);
  if (bpSystolic && Number(bpSystolic) >= 160) alerts.push(`High BP (${bpSystolic}/${bpDiastolic || '-'})`);

  if (alerts.length > 0 && admissionId) {
    const [[adm]] = await pool.query(
      `SELECT u.id AS doctorUserId, u.full_name AS doctorName, u.phone AS doctorPhone,
              b.bed_number AS bedNumber, w.name AS wardName
       FROM admissions a
       INNER JOIN users u ON u.id = a.doctor_user_id
       INNER JOIN beds b ON b.id = a.bed_id
       INNER JOIN wards w ON w.id = b.ward_id
       WHERE a.id = ? LIMIT 1`,
      [admissionId]
    );
    if (adm) {
      await sendNotification({
        recipientUserId: adm.doctorUserId,
        recipientRole: 'DOCTOR',
        recipientPhone: adm.doctorPhone,
        recipientName: adm.doctorName,
        eventType: 'CRITICAL_VITALS_ALERT',
        title: `Critical Vitals Alert: ${patient.fullName}`,
        message: `${patient.fullName} (${patient.uhid}) in ${adm.wardName} Bed ${adm.bedNumber} recorded abnormal vitals: ${alerts.join(', ')}.`,
      });
    }
  }

  res.status(201).json({
    success: true,
    id: result.insertId,
    alerts,
    message: 'Patient vitals recorded.',
  });
});

export const getAdmissionCareLog = asyncHandler(async (req, res) => {
  const admissionId = Number(req.params.id);

  const [[admission]] = await pool.query(
    `SELECT
       a.id, a.admission_code AS admissionCode, a.admission_reason AS admissionReason,
       a.status, a.admitted_at AS admittedAt, a.discharged_at AS dischargedAt,
       a.discharge_summary AS dischargeSummary,
       a.doctor_user_id AS doctorUserId, a.admitted_by_user_id AS admittedByUserId,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.gender,
       p.blood_group AS bloodGroup, p.allergies,
       b.bed_number AS bedNumber, w.name AS wardName, u.full_name AS doctorName
     FROM admissions a
     INNER JOIN patients p ON p.id = a.patient_id
     INNER JOIN beds b ON b.id = a.bed_id
     INNER JOIN wards w ON w.id = b.ward_id
     INNER JOIN users u ON u.id = a.doctor_user_id
     WHERE a.id = ? LIMIT 1`,
    [admissionId]
  );
  if (!admission) throw new AppError('Admission not found.', 404);
  if (
    req.user.role === 'DOCTOR' &&
    admission.doctorUserId !== req.user.id &&
    admission.admittedByUserId !== req.user.id
  ) {
    throw new AppError('You can only view the care log for patients admitted under your care.', 403);
  }

  const [vitals] = await pool.query(
    `SELECT
       v.id, v.temperature_c AS temperatureC, v.bp_systolic AS bpSystolic,
       v.bp_diastolic AS bpDiastolic, v.heart_rate AS heartRate,
       v.spo2_percent AS spo2Percent, v.weight_kg AS weightKg, v.notes,
       v.recorded_at AS recordedAt, u.full_name AS recordedBy
     FROM vitals v
     INNER JOIN users u ON u.id = v.recorded_by_user_id
     WHERE v.admission_id = ? OR v.patient_id = ?
     ORDER BY v.recorded_at DESC
     LIMIT 25`,
    [admissionId, admission.patientId]
  );

  const [notes] = await pool.query(
    `SELECT n.id, n.shift, n.note, n.created_at AS createdAt, u.full_name AS nurseName
     FROM nursing_notes n
     INNER JOIN users u ON u.id = n.nurse_user_id
     WHERE n.admission_id = ?
     ORDER BY n.created_at DESC, n.id DESC`,
    [admissionId]
  );

  const [mar] = await pool.query(
    `SELECT m.id, m.medication_name AS medicationName, m.dosage, m.route,
            m.administered_at AS administeredAt, m.notes, u.full_name AS nurseName
     FROM medication_administrations m
     INNER JOIN users u ON u.id = m.nurse_user_id
     WHERE m.admission_id = ?
     ORDER BY m.administered_at DESC, m.id DESC`,
    [admissionId]
  );

  res.json({ success: true, admission, vitals, notes, mar });
});

export const addNursingNote = asyncHandler(async (req, res) => {
  const admissionId = Number(req.params.id);
  const { shift, note } = req.body;

  const [[adm]] = await pool.query('SELECT id, patient_id AS patientId FROM admissions WHERE id = ? LIMIT 1', [
    admissionId,
  ]);
  if (!adm) throw new AppError('Admission not found.', 404);

  const [result] = await pool.query(
    `INSERT INTO nursing_notes (admission_id, patient_id, nurse_user_id, shift, note)
     VALUES (?, ?, ?, ?, ?)`,
    [admissionId, adm.patientId, req.user.id, shift || 'MORNING', note.trim()]
  );

  res.status(201).json({ success: true, id: result.insertId, message: 'Nursing note saved.' });
});

export const addMarEntry = asyncHandler(async (req, res) => {
  const admissionId = Number(req.params.id);
  const { medicationName, dosage, route, notes } = req.body;

  const [[adm]] = await pool.query('SELECT id, patient_id AS patientId FROM admissions WHERE id = ? LIMIT 1', [
    admissionId,
  ]);
  if (!adm) throw new AppError('Admission not found.', 404);

  const [result] = await pool.query(
    `INSERT INTO medication_administrations
     (admission_id, patient_id, nurse_user_id, medication_name, dosage, route, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [admissionId, adm.patientId, req.user.id, medicationName.trim(), dosage.trim(), route || 'ORAL', notes?.trim() || null]
  );

  res.status(201).json({ success: true, id: result.insertId, message: 'Medication administration recorded.' });
});
