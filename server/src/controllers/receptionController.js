import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';
import {
  ensurePatientNotAdmitted,
  getActiveAdmissionMap,
  getActivePatientAdmission,
} from '../utils/admissionHelpers.js';

export const getReceptionOverview = asyncHandler(async (_req, res) => {
  const [[patientStats]] = await pool.query('SELECT COUNT(*) AS totalPatients FROM patients');

  const [[todayStats]] = await pool.query(`
    SELECT
      COUNT(*) AS totalToday,
      SUM(CASE WHEN status = 'SCHEDULED' THEN 1 ELSE 0 END) AS scheduled,
      SUM(CASE WHEN status = 'CHECKED_IN' THEN 1 ELSE 0 END) AS waiting,
      SUM(CASE WHEN status = 'IN_CONSULTATION' THEN 1 ELSE 0 END) AS inConsultation,
      SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed
    FROM appointments
    WHERE appointment_date = CURDATE()
  `);

  const [[bedStats]] = await pool.query(
    "SELECT COUNT(*) AS availableBeds FROM beds WHERE status = 'AVAILABLE'"
  );

  const [todayQueue] = await pool.query(`
    SELECT
      a.id, a.appointment_code AS appointmentCode, a.appointment_date AS appointmentDate,
      a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
      a.visit_type AS visitType, a.priority, a.status, a.reason,
      p.id AS patientId, p.uhid, p.full_name AS patientName, p.phone AS patientPhone,
      u.id AS doctorUserId, u.full_name AS doctorName,
      d.id AS departmentId, d.name AS departmentName
    FROM appointments a
    INNER JOIN patients p ON p.id = a.patient_id
    INNER JOIN users u ON u.id = a.doctor_user_id
    INNER JOIN departments d ON d.id = a.department_id
    WHERE a.appointment_date = CURDATE()
    ORDER BY
      FIELD(a.status, 'IN_CONSULTATION', 'CHECKED_IN', 'SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'),
      COALESCE(a.token_number, 9999) ASC,
      a.appointment_time ASC
  `);

  res.json({
    success: true,
    kpis: {
      totalPatients: Number(patientStats.totalPatients || 0),
      totalToday: Number(todayStats.totalToday || 0),
      scheduled: Number(todayStats.scheduled || 0),
      waiting: Number(todayStats.waiting || 0),
      inConsultation: Number(todayStats.inConsultation || 0),
      completed: Number(todayStats.completed || 0),
      availableBeds: Number(bedStats.availableBeds || 0),
    },
    todayQueue,
  });
});

export const listDoctorsAndDepartments = asyncHandler(async (_req, res) => {
  const [departments] = await pool.query(`
    SELECT id, code, name, consultation_fee AS consultationFee
    FROM departments
    WHERE is_active = 1
    ORDER BY name ASC
  `);

  const [doctors] = await pool.query(`
    SELECT
      u.id, u.full_name AS fullName, u.email, u.phone,
      sp.department_id AS departmentId, d.name AS departmentName,
      sp.specialization, sp.qualification,
      COALESCE(sp.consultation_fee, d.consultation_fee, 500) AS consultationFee
    FROM users u
    INNER JOIN roles r ON r.id = u.role_id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    LEFT JOIN departments d ON d.id = sp.department_id
    WHERE r.code = 'DOCTOR' AND u.is_active = 1
    ORDER BY u.full_name ASC
  `);

  res.json({ success: true, departments, doctors });
});

export const listPatients = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const params = [];
  let where = '';

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    where = 'WHERE (p.uhid LIKE ? OR p.full_name LIKE ? OR p.phone LIKE ? OR p.email LIKE ?)';
    params.push(term, term, term, term);
  }

  const [patients] = await pool.query(
    `SELECT
       p.id, p.user_id AS userId, p.uhid, p.full_name AS fullName,
       p.date_of_birth AS dateOfBirth, p.gender, p.blood_group AS bloodGroup,
       p.phone, p.email, p.address,
       p.emergency_contact_name AS emergencyContactName,
       p.emergency_contact_phone AS emergencyContactPhone,
       p.allergies, p.chronic_conditions AS chronicConditions,
       p.created_at AS createdAt
     FROM patients p
     ${where}
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT 150`,
    params
  );

  const admissionMap = await getActiveAdmissionMap(
    pool,
    patients.map((p) => p.id)
  );
  const enrichedPatients = patients.map((p) => ({
    ...p,
    activeAdmission: admissionMap.get(p.id) || null,
  }));

  res.json({ success: true, patients: enrichedPatients });
});

export const getPatientById = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [[patient]] = await pool.query(
    `SELECT
       p.id, p.user_id AS userId, p.uhid, p.full_name AS fullName,
       p.date_of_birth AS dateOfBirth, p.gender, p.blood_group AS bloodGroup,
       p.phone, p.email, p.address,
       p.emergency_contact_name AS emergencyContactName,
       p.emergency_contact_phone AS emergencyContactPhone,
       p.allergies, p.chronic_conditions AS chronicConditions,
       p.created_at AS createdAt
     FROM patients p
     WHERE p.id = ?
     LIMIT 1`,
    [id]
  );

  if (!patient) throw new AppError('Patient not found.', 404);

  const [appointments] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS appointmentCode, a.appointment_date AS appointmentDate,
       a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
       a.visit_type AS visitType, a.status, u.full_name AS doctorName, d.name AS departmentName
     FROM appointments a
     INNER JOIN users u ON u.id = a.doctor_user_id
     INNER JOIN departments d ON d.id = a.department_id
     WHERE a.patient_id = ?
     ORDER BY a.appointment_date DESC, a.appointment_time DESC
     LIMIT 20`,
    [id]
  );

  const activeAdmission = await getActivePatientAdmission(pool, id);

  res.json({ success: true, patient, appointments, activeAdmission });
});

export const registerPatientByDesk = asyncHandler(async (req, res) => {
  const {
    fullName,
    dateOfBirth,
    gender,
    bloodGroup,
    phone,
    email,
    address,
    emergencyContactName,
    emergencyContactPhone,
    allergies,
    chronicConditions,
    createPortalAccount,
    portalPassword,
  } = req.body;

  const normalizedEmail = email?.trim() ? email.trim().toLowerCase() : null;
  const connection = await pool.getConnection();
  let patientId;
  let uhid;
  let linkedUserId = null;

  try {
    await connection.beginTransaction();

    if (createPortalAccount) {
      if (!normalizedEmail) {
        throw new AppError('Email is required to create a patient portal login.', 400);
      }
      const [[existingUser]] = await connection.query(
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [normalizedEmail]
      );
      if (existingUser) {
        throw new AppError('A user account with this email already exists.', 409);
      }
      const [[patientRole]] = await connection.query(
        "SELECT id FROM roles WHERE code = 'PATIENT' LIMIT 1"
      );
      const hash = await bcrypt.hash(portalPassword || 'Password@123', 10);
      const [uRes] = await connection.query(
        `INSERT INTO users (role_id, full_name, email, phone, password_hash)
         VALUES (?, ?, ?, ?, ?)`,
        [patientRole.id, fullName.trim(), normalizedEmail, phone.trim(), hash]
      );
      linkedUserId = uRes.insertId;
    }

    uhid = await generateNextSequenceCode(connection, 'patients', 'HMS');

    const [pRes] = await connection.query(
      `INSERT INTO patients
       (user_id, uhid, full_name, date_of_birth, gender, blood_group, phone, email, address,
        emergency_contact_name, emergency_contact_phone, allergies, chronic_conditions)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        linkedUserId,
        uhid,
        fullName.trim(),
        dateOfBirth || null,
        gender || 'OTHER',
        bloodGroup || 'UNKNOWN',
        phone.trim(),
        normalizedEmail,
        address?.trim() || null,
        emergencyContactName?.trim() || null,
        emergencyContactPhone?.trim() || null,
        allergies?.trim() || null,
        chronicConditions?.trim() || null,
      ]
    );
    patientId = pRes.insertId;

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'PATIENT_REGISTERED',
    entityType: 'PATIENT',
    entityId: uhid,
    details: { fullName: fullName.trim(), phone: phone.trim() },
    ipAddress: req.ip,
  });

  await sendNotification({
    recipientUserId: linkedUserId,
    recipientRole: 'PATIENT',
    recipientPhone: phone.trim(),
    recipientName: fullName.trim(),
    eventType: 'PATIENT_REGISTERED',
    title: 'Patient Registration Confirmed',
    message: `Welcome ${fullName.trim()}! You are registered at MedCore Hospital with UHID ${uhid}.`,
  });

  res.status(201).json({
    success: true,
    patientId,
    uhid,
    message: `Patient registered with UHID ${uhid}.`,
  });
});

export const updatePatient = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const {
    fullName,
    dateOfBirth,
    gender,
    bloodGroup,
    phone,
    email,
    address,
    emergencyContactName,
    emergencyContactPhone,
    allergies,
    chronicConditions,
  } = req.body;

  const [[patient]] = await pool.query('SELECT id FROM patients WHERE id = ? LIMIT 1', [id]);
  if (!patient) throw new AppError('Patient not found.', 404);

  await pool.query(
    `UPDATE patients
     SET
       full_name = COALESCE(?, full_name),
       date_of_birth = ?,
       gender = COALESCE(?, gender),
       blood_group = COALESCE(?, blood_group),
       phone = COALESCE(?, phone),
       email = ?,
       address = ?,
       emergency_contact_name = ?,
       emergency_contact_phone = ?,
       allergies = ?,
       chronic_conditions = ?
     WHERE id = ?`,
    [
      fullName?.trim() || null,
      dateOfBirth || null,
      gender || null,
      bloodGroup || null,
      phone?.trim() || null,
      email?.trim() ? email.trim().toLowerCase() : null,
      address?.trim() || null,
      emergencyContactName?.trim() || null,
      emergencyContactPhone?.trim() || null,
      allergies?.trim() || null,
      chronicConditions?.trim() || null,
      id,
    ]
  );

  await logAudit({
    userId: req.user.id,
    action: 'PATIENT_UPDATED',
    entityType: 'PATIENT',
    entityId: id,
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'Patient details updated.' });
});

export const listAppointments = asyncHandler(async (req, res) => {
  const { date, status, doctorId, search } = req.query;
  const conditions = [];
  const params = [];

  if (date) {
    conditions.push('a.appointment_date = ?');
    params.push(date);
  }
  if (status && status !== 'ALL') {
    conditions.push('a.status = ?');
    params.push(status);
  }
  if (doctorId) {
    conditions.push('a.doctor_user_id = ?');
    params.push(Number(doctorId));
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(p.uhid LIKE ? OR p.full_name LIKE ? OR a.appointment_code LIKE ?)');
    params.push(term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [appointments] = await pool.query(
    `SELECT
       a.id, a.appointment_code AS appointmentCode,
       DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointmentDate,
       a.appointment_time AS appointmentTime, a.token_number AS tokenNumber,
       a.visit_type AS visitType, a.priority, a.status, a.reason,
       p.id AS patientId, p.uhid, p.full_name AS patientName, p.phone AS patientPhone,
       u.id AS doctorUserId, u.full_name AS doctorName,
       d.id AS departmentId, d.name AS departmentName
     FROM appointments a
     INNER JOIN patients p ON p.id = a.patient_id
     INNER JOIN users u ON u.id = a.doctor_user_id
     INNER JOIN departments d ON d.id = a.department_id
     ${where}
     ORDER BY a.appointment_date DESC, COALESCE(a.token_number, 9999) ASC, a.appointment_time ASC
     LIMIT 200`,
    params
  );

  res.json({ success: true, appointments });
});

export const createAppointment = asyncHandler(async (req, res) => {
  const {
    patientId,
    doctorUserId,
    departmentId,
    appointmentDate,
    appointmentTime,
    visitType,
    priority,
    reason,
    autoCheckIn,
  } = req.body;

  const connection = await pool.getConnection();
  let appointmentId;
  let appointmentCode;
  let tokenNumber = null;
  let patientInfo;
  let doctorInfo;
  let deptInfo;

  try {
    await connection.beginTransaction();

    const [[patient]] = await connection.query(
      'SELECT id, user_id AS userId, full_name AS fullName, phone, uhid FROM patients WHERE id = ? LIMIT 1',
      [patientId]
    );
    if (!patient) throw new AppError('Patient not found.', 404);
    patientInfo = patient;

    await ensurePatientNotAdmitted(connection, patientId);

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

    let status = 'SCHEDULED';
    if (autoCheckIn) {
      status = 'CHECKED_IN';
      const [[tokenRow]] = await connection.query(
        `SELECT COALESCE(MAX(token_number), 0) + 1 AS nextToken
         FROM appointments
         WHERE doctor_user_id = ? AND appointment_date = ?`,
        [doctorUserId, appointmentDate]
      );
      tokenNumber = Number(tokenRow.nextToken);
    }

    const [resInsert] = await connection.query(
      `INSERT INTO appointments
       (appointment_code, patient_id, doctor_user_id, department_id, appointment_date, appointment_time,
        token_number, visit_type, priority, status, reason, booked_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        appointmentCode,
        patientId,
        doctorUserId,
        departmentId,
        appointmentDate,
        appointmentTime,
        tokenNumber,
        visitType || 'OPD',
        priority || 'NORMAL',
        status,
        reason?.trim() || null,
        req.user.id,
      ]
    );
    appointmentId = resInsert.insertId;

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'APPOINTMENT_BOOKED',
    entityType: 'APPOINTMENT',
    entityId: appointmentCode,
    details: { patientId, doctorUserId, appointmentDate, tokenNumber },
    ipAddress: req.ip,
  });

  const tokenText = tokenNumber ? ` Token #${tokenNumber} assigned (Checked In).` : '';
  await Promise.all([
    sendNotification({
      recipientUserId: patientInfo.userId,
      recipientRole: 'PATIENT',
      recipientPhone: patientInfo.phone,
      recipientName: patientInfo.fullName,
      eventType: 'APPOINTMENT_BOOKED',
      title: `Appointment Confirmed (${appointmentCode})`,
      message: `Hello ${patientInfo.fullName} (${patientInfo.uhid}), your appointment with ${doctorInfo.fullName} (${deptInfo?.name || 'OPD'}) is confirmed for ${appointmentDate} at ${appointmentTime}.${tokenText}`,
    }),
    sendNotification({
      recipientUserId: doctorInfo.id,
      recipientRole: 'DOCTOR',
      recipientPhone: doctorInfo.phone,
      recipientName: doctorInfo.fullName,
      eventType: 'APPOINTMENT_BOOKED',
      title: `New Appointment: ${patientInfo.fullName}`,
      message: `${patientInfo.fullName} (${patientInfo.uhid}) booked for ${appointmentDate} at ${appointmentTime} (${visitType || 'OPD'}).${tokenText}`,
    }),
  ]);

  res.status(201).json({
    success: true,
    id: appointmentId,
    appointmentCode,
    tokenNumber,
    message: tokenNumber
      ? `Appointment ${appointmentCode} booked & checked in (Token #${tokenNumber}).`
      : `Appointment ${appointmentCode} scheduled.`,
  });
});

export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  const connection = await pool.getConnection();
  let assignedToken = null;

  try {
    await connection.beginTransaction();

    const [[appt]] = await connection.query(
      `SELECT id, doctor_user_id AS doctorUserId,
              DATE_FORMAT(appointment_date, '%Y-%m-%d') AS appointmentDate,
              token_number AS tokenNumber, status
       FROM appointments WHERE id = ? LIMIT 1`,
      [id]
    );
    if (!appt) throw new AppError('Appointment not found.', 404);

    assignedToken = appt.tokenNumber;
    if (status === 'CHECKED_IN' && !appt.tokenNumber) {
      const [[tokenRow]] = await connection.query(
        `SELECT COALESCE(MAX(token_number), 0) + 1 AS nextToken
         FROM appointments
         WHERE doctor_user_id = ? AND appointment_date = ?`,
        [appt.doctorUserId, appt.appointmentDate]
      );
      assignedToken = Number(tokenRow.nextToken);
    }

    await connection.query(
      'UPDATE appointments SET status = ?, token_number = ? WHERE id = ?',
      [status, assignedToken, id]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    userId: req.user.id,
    action: 'APPOINTMENT_STATUS_UPDATED',
    entityType: 'APPOINTMENT',
    entityId: id,
    details: { status, tokenNumber: assignedToken },
    ipAddress: req.ip,
  });

  if (status === 'CHECKED_IN' || status === 'CANCELLED') {
    const [[apptDetails]] = await pool.query(
      `SELECT
         a.appointment_code AS appointmentCode,
         DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointmentDate,
         a.appointment_time AS appointmentTime,
         p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone, p.uhid,
         u.id AS doctorUserId, u.full_name AS doctorName, u.phone AS doctorPhone
       FROM appointments a
       INNER JOIN patients p ON p.id = a.patient_id
       INNER JOIN users u ON u.id = a.doctor_user_id
       WHERE a.id = ? LIMIT 1`,
      [id]
    );

    if (apptDetails) {
      if (status === 'CHECKED_IN') {
        await Promise.all([
          sendNotification({
            recipientUserId: apptDetails.patientUserId,
            recipientRole: 'PATIENT',
            recipientPhone: apptDetails.patientPhone,
            recipientName: apptDetails.patientName,
            eventType: 'APPOINTMENT_CHECKED_IN',
            title: `Checked In — Token #${assignedToken}`,
            message: `Hello ${apptDetails.patientName}, you are checked in for ${apptDetails.doctorName}. Your OPD Token Number is #${assignedToken}.`,
          }),
          sendNotification({
            recipientUserId: apptDetails.doctorUserId,
            recipientRole: 'DOCTOR',
            recipientPhone: apptDetails.doctorPhone,
            recipientName: apptDetails.doctorName,
            eventType: 'APPOINTMENT_CHECKED_IN',
            title: `Patient Ready: Token #${assignedToken}`,
            message: `${apptDetails.patientName} (${apptDetails.uhid}) has checked in at Reception (Token #${assignedToken}).`,
          }),
        ]);
      } else {
        await sendNotification({
          recipientUserId: apptDetails.patientUserId,
          recipientRole: 'PATIENT',
          recipientPhone: apptDetails.patientPhone,
          recipientName: apptDetails.patientName,
          eventType: 'APPOINTMENT_CANCELLED',
          title: `Appointment Cancelled (${apptDetails.appointmentCode})`,
          message: `Your appointment with ${apptDetails.doctorName} on ${apptDetails.appointmentDate} at ${String(apptDetails.appointmentTime).slice(0, 5)} has been cancelled.`,
        });
      }
    }
  }

  res.json({
    success: true,
    tokenNumber: assignedToken,
    message:
      status === 'CHECKED_IN'
        ? `Patient checked in — Token #${assignedToken}.`
        : `Appointment marked ${status}.`,
  });
});

export const rescheduleAppointment = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { appointmentDate, appointmentTime, doctorUserId, departmentId } = req.body;

  const [[appt]] = await pool.query('SELECT id, status FROM appointments WHERE id = ? LIMIT 1', [id]);
  if (!appt) throw new AppError('Appointment not found.', 404);
  if (appt.status === 'COMPLETED' || appt.status === 'CANCELLED') {
    throw new AppError(`Cannot reschedule a ${appt.status.toLowerCase()} appointment.`, 400);
  }

  await pool.query(
    `UPDATE appointments
     SET
       appointment_date = ?,
       appointment_time = ?,
       doctor_user_id = COALESCE(?, doctor_user_id),
       department_id = COALESCE(?, department_id),
       token_number = NULL,
       status = 'SCHEDULED'
     WHERE id = ?`,
    [appointmentDate, appointmentTime, doctorUserId || null, departmentId || null, id]
  );

  await logAudit({
    userId: req.user.id,
    action: 'APPOINTMENT_RESCHEDULED',
    entityType: 'APPOINTMENT',
    entityId: id,
    details: { appointmentDate, appointmentTime },
    ipAddress: req.ip,
  });

  const [[apptDetails]] = await pool.query(
    `SELECT
       a.appointment_code AS appointmentCode,
       p.user_id AS patientUserId, p.full_name AS patientName, p.phone AS patientPhone,
       u.id AS doctorUserId, u.full_name AS doctorName, u.phone AS doctorPhone
     FROM appointments a
     INNER JOIN patients p ON p.id = a.patient_id
     INNER JOIN users u ON u.id = a.doctor_user_id
     WHERE a.id = ? LIMIT 1`,
    [id]
  );

  if (apptDetails) {
    await Promise.all([
      sendNotification({
        recipientUserId: apptDetails.patientUserId,
        recipientRole: 'PATIENT',
        recipientPhone: apptDetails.patientPhone,
        recipientName: apptDetails.patientName,
        eventType: 'APPOINTMENT_RESCHEDULED',
        title: `Appointment Rescheduled (${apptDetails.appointmentCode})`,
        message: `Hello ${apptDetails.patientName}, your appointment with ${apptDetails.doctorName} has been rescheduled to ${appointmentDate} at ${appointmentTime}.`,
      }),
      sendNotification({
        recipientUserId: apptDetails.doctorUserId,
        recipientRole: 'DOCTOR',
        recipientPhone: apptDetails.doctorPhone,
        recipientName: apptDetails.doctorName,
        eventType: 'APPOINTMENT_RESCHEDULED',
        title: `Appointment Rescheduled (${apptDetails.appointmentCode})`,
        message: `${apptDetails.patientName}'s visit was rescheduled to ${appointmentDate} at ${appointmentTime}.`,
      }),
    ]);
  }

  res.json({ success: true, message: 'Appointment rescheduled.' });
});
