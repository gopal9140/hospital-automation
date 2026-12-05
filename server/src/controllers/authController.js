import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';
import { generateNextSequenceCode } from '../utils/idGenerator.js';
import { sendNotification } from '../utils/notificationService.js';

function signToken(userId, roleCode) {
  return jwt.sign({ sub: userId, role: roleCode }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

async function getHydratedUserById(userId) {
  const [[user]] = await pool.query(
    `SELECT
       u.id, u.full_name, u.email, u.phone, u.avatar_url, u.is_active, u.last_login_at,
       r.code AS role, r.name AS role_name,
       sp.employee_code, sp.department_id, sp.specialization,
       d.name AS department_name,
       p.id AS patient_id, p.uhid, p.blood_group, p.gender, p.date_of_birth
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     LEFT JOIN patients p ON p.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );

  if (!user) return null;

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatar_url,
    role: user.role,
    roleName: user.role_name,
    employeeCode: user.employee_code,
    departmentId: user.department_id,
    departmentName: user.department_name,
    specialization: user.specialization,
    patientId: user.patient_id,
    uhid: user.uhid,
    bloodGroup: user.blood_group,
    gender: user.gender,
    dateOfBirth: user.date_of_birth,
    lastLoginAt: user.last_login_at,
  };
}

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const [[userRow]] = await pool.query(
    `SELECT u.id, u.password_hash, u.is_active, r.code AS role
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE u.email = ?
     LIMIT 1`,
    [email.toLowerCase().trim()]
  );

  if (!userRow) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (!userRow.is_active) {
    throw new AppError('This account is deactivated. Please contact the hospital admin.', 403);
  }

  const isValid = await bcrypt.compare(password, userRow.password_hash);
  if (!isValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  await pool.query('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [userRow.id]);

  const user = await getHydratedUserById(userRow.id);
  const token = signToken(user.id, user.role);

  await logAudit({
    userId: user.id,
    action: 'USER_LOGIN',
    entityType: 'USER',
    entityId: user.id,
    details: { role: user.role },
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    token,
    user,
  });
});

export const registerPatient = asyncHandler(async (req, res) => {
  const { fullName, email, phone, password, gender, dateOfBirth, bloodGroup, address } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const connection = await pool.getConnection();
  let newUserId;
  let uhid;

  try {
    await connection.beginTransaction();

    const [[existing]] = await connection.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
      normalizedEmail,
    ]);
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const [[patientRole]] = await connection.query(
      "SELECT id FROM roles WHERE code = 'PATIENT' LIMIT 1"
    );
    if (!patientRole) {
      throw new AppError('Patient role is not configured in database.', 500);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [userResult] = await connection.query(
      `INSERT INTO users (role_id, full_name, email, phone, password_hash, last_login_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [patientRole.id, fullName.trim(), normalizedEmail, phone.trim(), passwordHash]
    );
    newUserId = userResult.insertId;

    uhid = await generateNextSequenceCode(connection, 'patients', 'HMS');

    await connection.query(
      `INSERT INTO patients (user_id, uhid, full_name, date_of_birth, gender, blood_group, phone, email, address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newUserId,
        uhid,
        fullName.trim(),
        dateOfBirth || null,
        gender || 'OTHER',
        bloodGroup || 'UNKNOWN',
        phone.trim(),
        normalizedEmail,
        address?.trim() || null,
      ]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  const user = await getHydratedUserById(newUserId);
  const token = signToken(user.id, user.role);

  await logAudit({
    userId: newUserId,
    action: 'PATIENT_SELF_REGISTERED',
    entityType: 'PATIENT',
    entityId: uhid,
    details: { email: normalizedEmail },
    ipAddress: req.ip,
  });

  await sendNotification({
    recipientUserId: newUserId,
    recipientRole: 'PATIENT',
    recipientPhone: phone.trim(),
    recipientName: fullName.trim(),
    eventType: 'PATIENT_REGISTERED',
    title: 'Welcome to MedCore HMS',
    message: `Hello ${fullName.trim()}, your patient registration is complete. Your UHID is ${uhid}. You can now book appointments and view prescriptions & lab reports in your portal.`,
  });

  res.status(201).json({
    success: true,
    token,
    user,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getHydratedUserById(req.user.id);
  res.json({ success: true, user });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone } = req.body;

  await pool.query('UPDATE users SET full_name = ?, phone = ? WHERE id = ?', [
    fullName.trim(),
    phone?.trim() || null,
    req.user.id,
  ]);

  if (req.user.patientId) {
    await pool.query('UPDATE patients SET full_name = ?, phone = ? WHERE id = ?', [
      fullName.trim(),
      phone?.trim() || req.user.phone || '',
      req.user.patientId,
    ]);
  }

  const user = await getHydratedUserById(req.user.id);
  await logAudit({
    userId: req.user.id,
    action: 'PROFILE_UPDATED',
    entityType: 'USER',
    entityId: req.user.id,
    ipAddress: req.ip,
  });

  res.json({ success: true, user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const [[userRow]] = await pool.query('SELECT id, password_hash FROM users WHERE id = ? LIMIT 1', [
    req.user.id,
  ]);

  const matches = await bcrypt.compare(currentPassword, userRow.password_hash);
  if (!matches) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);

  await logAudit({
    userId: req.user.id,
    action: 'PASSWORD_CHANGED',
    entityType: 'USER',
    entityId: req.user.id,
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'Password updated successfully.' });
});

export const logout = asyncHandler(async (req, res) => {
  await logAudit({
    userId: req.user.id,
    action: 'USER_LOGOUT',
    entityType: 'USER',
    entityId: req.user.id,
    ipAddress: req.ip,
  });
  res.json({ success: true, message: 'Logged out successfully.' });
});

export const getDemoAccounts = asyncHandler(async (_req, res) => {
  if (env.nodeEnv === 'production') {
    throw new AppError('Demo account directory is disabled in production.', 403);
  }

  const [rows] = await pool.query(
    `SELECT u.full_name AS fullName, u.email, r.code AS role, r.name AS roleName
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE u.email LIKE '%@medcore.hms' AND u.is_active = 1
     ORDER BY r.id ASC, u.id ASC`
  );

  res.json({
    success: true,
    defaultPassword: 'Password@123',
    accounts: rows,
  });
});
