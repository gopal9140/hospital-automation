import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { logAudit } from '../utils/audit.js';

export const getAdminOverview = asyncHandler(async (_req, res) => {
  const [[staffStats]] = await pool.query(`
    SELECT
      COUNT(*) AS totalStaff,
      SUM(CASE WHEN u.is_active = 1 THEN 1 ELSE 0 END) AS activeStaff,
      SUM(CASE WHEN r.code = 'DOCTOR' AND u.is_active = 1 THEN 1 ELSE 0 END) AS activeDoctors
    FROM users u
    INNER JOIN roles r ON r.id = u.role_id
    WHERE r.code <> 'PATIENT'
  `);

  const [[patientStats]] = await pool.query('SELECT COUNT(*) AS totalPatients FROM patients');

  const [[apptStats]] = await pool.query(`
    SELECT
      COUNT(*) AS todayAppointments,
      SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completedToday
    FROM appointments
    WHERE appointment_date = CURDATE()
  `);

  const [[bedStats]] = await pool.query(`
    SELECT
      COUNT(*) AS totalBeds,
      SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) AS availableBeds,
      SUM(CASE WHEN status = 'OCCUPIED' THEN 1 ELSE 0 END) AS occupiedBeds,
      SUM(CASE WHEN status IN ('CLEANING', 'MAINTENANCE') THEN 1 ELSE 0 END) AS unavailableBeds
    FROM beds
  `);

  const [[deptStats]] = await pool.query(
    'SELECT COUNT(*) AS activeDepartments FROM departments WHERE is_active = 1'
  );

  const [[labStats]] = await pool.query(
    "SELECT COUNT(*) AS pendingLabs FROM lab_orders WHERE status IN ('ORDERED', 'SAMPLE_COLLECTED', 'IN_PROGRESS')"
  );

  const [[revenueStats]] = await pool.query(`
    SELECT
      COALESCE(SUM(CASE WHEN DATE(paid_at) = CURDATE() THEN amount ELSE 0 END), 0) AS todayRevenue,
      COALESCE(SUM(amount), 0) AS totalCollected
    FROM payments
  `);

  const [roleBreakdown] = await pool.query(`
    SELECT r.name AS roleName, r.code AS roleCode, COUNT(u.id) AS count
    FROM roles r
    LEFT JOIN users u ON u.role_id = r.id AND u.is_active = 1
    GROUP BY r.id, r.name, r.code
    ORDER BY r.id ASC
  `);

  const [wardOccupancy] = await pool.query(`
    SELECT
      w.id, w.name, w.ward_type AS wardType,
      COUNT(b.id) AS totalBeds,
      SUM(CASE WHEN b.status = 'AVAILABLE' THEN 1 ELSE 0 END) AS availableBeds,
      SUM(CASE WHEN b.status = 'OCCUPIED' THEN 1 ELSE 0 END) AS occupiedBeds
    FROM wards w
    LEFT JOIN beds b ON b.ward_id = w.id
    WHERE w.is_active = 1
    GROUP BY w.id, w.name, w.ward_type
    ORDER BY w.id ASC
  `);

  const [recentLogs] = await pool.query(`
    SELECT
      a.id, a.action, a.entity_type AS entityType, a.entity_id AS entityId,
      a.created_at AS createdAt, u.full_name AS actorName, r.code AS actorRole
    FROM audit_logs a
    LEFT JOIN users u ON u.id = a.user_id
    LEFT JOIN roles r ON r.id = u.role_id
    ORDER BY a.created_at DESC
    LIMIT 8
  `);

  res.json({
    success: true,
    kpis: {
      totalStaff: Number(staffStats.totalStaff || 0),
      activeStaff: Number(staffStats.activeStaff || 0),
      activeDoctors: Number(staffStats.activeDoctors || 0),
      totalPatients: Number(patientStats.totalPatients || 0),
      todayAppointments: Number(apptStats.todayAppointments || 0),
      completedToday: Number(apptStats.completedToday || 0),
      totalBeds: Number(bedStats.totalBeds || 0),
      availableBeds: Number(bedStats.availableBeds || 0),
      occupiedBeds: Number(bedStats.occupiedBeds || 0),
      unavailableBeds: Number(bedStats.unavailableBeds || 0),
      activeDepartments: Number(deptStats.activeDepartments || 0),
      pendingLabs: Number(labStats.pendingLabs || 0),
      todayRevenue: Number(revenueStats.todayRevenue || 0),
      totalCollected: Number(revenueStats.totalCollected || 0),
    },
    roleBreakdown,
    wardOccupancy,
    recentLogs,
  });
});

export const listRoles = asyncHandler(async (_req, res) => {
  const [roles] = await pool.query(
    'SELECT id, code, name, description FROM roles ORDER BY id ASC'
  );
  res.json({ success: true, roles });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { role, search, status } = req.query;
  const conditions = [];
  const params = [];

  if (role && role !== 'ALL') {
    conditions.push('r.code = ?');
    params.push(role);
  }
  if (status === 'ACTIVE') {
    conditions.push('u.is_active = 1');
  } else if (status === 'INACTIVE') {
    conditions.push('u.is_active = 0');
  }
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR sp.employee_code LIKE ?)');
    params.push(term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [users] = await pool.query(
    `SELECT
       u.id, u.full_name AS fullName, u.email, u.phone, u.is_active AS isActive,
       u.last_login_at AS lastLoginAt, u.created_at AS createdAt,
       r.id AS roleId, r.code AS role, r.name AS roleName,
       sp.employee_code AS employeeCode, sp.department_id AS departmentId,
       d.name AS departmentName, sp.specialization, sp.qualification,
       sp.license_number AS licenseNumber, sp.consultation_fee AS consultationFee,
       sp.joined_date AS joinedDate
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     ${whereClause}
     ORDER BY u.created_at DESC, u.id DESC`,
    params
  );

  res.json({ success: true, users });
});

export const createUser = asyncHandler(async (req, res) => {
  const {
    roleCode,
    fullName,
    email,
    phone,
    password,
    departmentId,
    employeeCode,
    specialization,
    qualification,
    licenseNumber,
    consultationFee,
  } = req.body;

  const normalizedEmail = email.toLowerCase().trim();
  const connection = await pool.getConnection();
  let createdUserId;

  try {
    await connection.beginTransaction();

    const [[existingEmail]] = await connection.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );
    if (existingEmail) {
      throw new AppError('A user with this email already exists.', 409);
    }

    const [[roleRow]] = await connection.query('SELECT id, code FROM roles WHERE code = ? LIMIT 1', [
      roleCode,
    ]);
    if (!roleRow) {
      throw new AppError('Invalid role specified.', 400);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [userRes] = await connection.query(
      `INSERT INTO users (role_id, full_name, email, phone, password_hash)
       VALUES (?, ?, ?, ?, ?)`,
      [roleRow.id, fullName.trim(), normalizedEmail, phone?.trim() || null, passwordHash]
    );
    createdUserId = userRes.insertId;

    if (roleRow.code !== 'PATIENT') {
      const generatedEmpCode =
        employeeCode?.trim() ||
        `EMP-${roleRow.code.slice(0, 3)}-${String(createdUserId).padStart(3, '0')}`;

      const [[existingEmp]] = await connection.query(
        'SELECT id FROM staff_profiles WHERE employee_code = ? LIMIT 1',
        [generatedEmpCode]
      );
      if (existingEmp) {
        throw new AppError(`Employee code "${generatedEmpCode}" is already in use.`, 409);
      }

      await connection.query(
        `INSERT INTO staff_profiles
         (user_id, department_id, employee_code, specialization, qualification, license_number, consultation_fee, joined_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE())`,
        [
          createdUserId,
          departmentId || null,
          generatedEmpCode,
          specialization?.trim() || null,
          qualification?.trim() || null,
          licenseNumber?.trim() || null,
          consultationFee ?? null,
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
    action: 'ADMIN_USER_CREATED',
    entityType: 'USER',
    entityId: createdUserId,
    details: { email: normalizedEmail, roleCode },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'User created successfully.',
    userId: createdUserId,
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const userId = Number(req.params.id);
  const {
    roleCode,
    fullName,
    phone,
    isActive,
    departmentId,
    specialization,
    qualification,
    licenseNumber,
    consultationFee,
  } = req.body;

  if (userId === req.user.id && isActive === false) {
    throw new AppError('You cannot deactivate your own administrator account.', 400);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [[target]] = await connection.query(
      `SELECT u.id, r.code AS currentRole
       FROM users u INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? LIMIT 1`,
      [userId]
    );
    if (!target) {
      throw new AppError('User not found.', 404);
    }

    let roleIdUpdate = null;
    let effectiveRole = target.currentRole;
    if (roleCode) {
      const [[roleRow]] = await connection.query('SELECT id, code FROM roles WHERE code = ? LIMIT 1', [
        roleCode,
      ]);
      if (!roleRow) throw new AppError('Invalid role specified.', 400);
      roleIdUpdate = roleRow.id;
      effectiveRole = roleRow.code;
    }

    await connection.query(
      `UPDATE users
       SET
         role_id = COALESCE(?, role_id),
         full_name = COALESCE(?, full_name),
         phone = ?,
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        roleIdUpdate,
        fullName?.trim() || null,
        phone !== undefined ? phone?.trim() || null : null,
        typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
        userId,
      ]
    );

    if (effectiveRole !== 'PATIENT') {
      const [[staffRow]] = await connection.query(
        'SELECT id FROM staff_profiles WHERE user_id = ? LIMIT 1',
        [userId]
      );
      if (staffRow) {
        await connection.query(
          `UPDATE staff_profiles
           SET
             department_id = ?,
             specialization = ?,
             qualification = ?,
             license_number = ?,
             consultation_fee = ?
           WHERE user_id = ?`,
          [
            departmentId || null,
            specialization?.trim() || null,
            qualification?.trim() || null,
            licenseNumber?.trim() || null,
            consultationFee ?? null,
            userId,
          ]
        );
      } else {
        await connection.query(
          `INSERT INTO staff_profiles
           (user_id, department_id, employee_code, specialization, qualification, license_number, consultation_fee, joined_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE())`,
          [
            userId,
            departmentId || null,
            `EMP-${effectiveRole.slice(0, 3)}-${String(userId).padStart(3, '0')}`,
            specialization?.trim() || null,
            qualification?.trim() || null,
            licenseNumber?.trim() || null,
            consultationFee ?? null,
          ]
        );
      }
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
    action: 'ADMIN_USER_UPDATED',
    entityType: 'USER',
    entityId: userId,
    details: { roleCode, isActive },
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'User updated successfully.' });
});

export const resetUserPassword = asyncHandler(async (req, res) => {
  const userId = Number(req.params.id);
  const { newPassword } = req.body;

  const [[user]] = await pool.query('SELECT id FROM users WHERE id = ? LIMIT 1', [userId]);
  if (!user) throw new AppError('User not found.', 404);

  const hash = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, userId]);

  await logAudit({
    userId: req.user.id,
    action: 'ADMIN_PASSWORD_RESET',
    entityType: 'USER',
    entityId: userId,
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'Password reset successfully.' });
});

export const listDepartments = asyncHandler(async (_req, res) => {
  const [departments] = await pool.query(`
    SELECT
      d.id, d.code, d.name, d.description, d.consultation_fee AS consultationFee,
      d.is_active AS isActive,
      COUNT(sp.id) AS staffCount
    FROM departments d
    LEFT JOIN staff_profiles sp ON sp.department_id = d.id
    GROUP BY d.id, d.code, d.name, d.description, d.consultation_fee, d.is_active
    ORDER BY d.name ASC
  `);
  res.json({ success: true, departments });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const { code, name, description, consultationFee } = req.body;
  const upperCode = code.trim().toUpperCase();

  const [[dup]] = await pool.query(
    'SELECT id FROM departments WHERE code = ? OR name = ? LIMIT 1',
    [upperCode, name.trim()]
  );
  if (dup) {
    throw new AppError('A department with this code or name already exists.', 409);
  }

  const [result] = await pool.query(
    `INSERT INTO departments (code, name, description, consultation_fee)
     VALUES (?, ?, ?, ?)`,
    [upperCode, name.trim(), description?.trim() || null, Number(consultationFee ?? 500)]
  );

  await logAudit({
    userId: req.user.id,
    action: 'DEPARTMENT_CREATED',
    entityType: 'DEPARTMENT',
    entityId: result.insertId,
    details: { code: upperCode, name: name.trim() },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, id: result.insertId, message: 'Department created.' });
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { name, description, consultationFee, isActive } = req.body;

  const [[dept]] = await pool.query('SELECT id FROM departments WHERE id = ? LIMIT 1', [id]);
  if (!dept) throw new AppError('Department not found.', 404);

  await pool.query(
    `UPDATE departments
     SET
       name = COALESCE(?, name),
       description = ?,
       consultation_fee = COALESCE(?, consultation_fee),
       is_active = COALESCE(?, is_active)
     WHERE id = ?`,
    [
      name?.trim() || null,
      description !== undefined ? description?.trim() || null : null,
      consultationFee !== undefined ? Number(consultationFee) : null,
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      id,
    ]
  );

  await logAudit({
    userId: req.user.id,
    action: 'DEPARTMENT_UPDATED',
    entityType: 'DEPARTMENT',
    entityId: id,
    ipAddress: req.ip,
  });

  res.json({ success: true, message: 'Department updated.' });
});

export const listDoctorSchedules = asyncHandler(async (req, res) => {
  const { doctorId } = req.query;
  const params = [];
  let where = '';
  if (doctorId) {
    where = 'WHERE ds.doctor_user_id = ?';
    params.push(Number(doctorId));
  }

  const [schedules] = await pool.query(
    `SELECT
       ds.id, ds.doctor_user_id AS doctorUserId, ds.day_of_week AS dayOfWeek,
       ds.start_time AS startTime, ds.end_time AS endTime,
       ds.slot_duration_minutes AS slotDurationMinutes,
       ds.max_patients AS maxPatients, ds.is_active AS isActive,
       u.full_name AS doctorName, d.name AS departmentName
     FROM doctor_schedules ds
     INNER JOIN users u ON u.id = ds.doctor_user_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     ${where}
     ORDER BY u.full_name ASC, ds.day_of_week ASC, ds.start_time ASC`,
    params
  );

  res.json({ success: true, schedules });
});

export const upsertDoctorSchedule = asyncHandler(async (req, res) => {
  const { doctorUserId, dayOfWeek, startTime, endTime, slotDurationMinutes, maxPatients } =
    req.body;

  const [[doctor]] = await pool.query(
    `SELECT u.id FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     WHERE u.id = ? AND r.code = 'DOCTOR' LIMIT 1`,
    [doctorUserId]
  );
  if (!doctor) {
    throw new AppError('Selected user is not an active doctor.', 400);
  }

  await pool.query(
    `INSERT INTO doctor_schedules
     (doctor_user_id, day_of_week, start_time, end_time, slot_duration_minutes, max_patients, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE
       end_time = VALUES(end_time),
       slot_duration_minutes = VALUES(slot_duration_minutes),
       max_patients = VALUES(max_patients),
       is_active = 1`,
    [
      doctorUserId,
      dayOfWeek,
      startTime,
      endTime,
      slotDurationMinutes || 15,
      maxPatients || 24,
    ]
  );

  await logAudit({
    userId: req.user.id,
    action: 'DOCTOR_SCHEDULE_SAVED',
    entityType: 'DOCTOR_SCHEDULE',
    entityId: doctorUserId,
    details: { dayOfWeek, startTime, endTime },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, message: 'Doctor schedule saved.' });
});

export const deleteDoctorSchedule = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [resDel] = await pool.query('DELETE FROM doctor_schedules WHERE id = ?', [id]);
  if (resDel.affectedRows === 0) {
    throw new AppError('Schedule slot not found.', 404);
  }
  res.json({ success: true, message: 'Schedule slot removed.' });
});

export const listWardsWithBeds = asyncHandler(async (_req, res) => {
  const [wards] = await pool.query(
    `SELECT id, code, name, ward_type AS wardType, floor, daily_rate AS dailyRate, is_active AS isActive
     FROM wards
     ORDER BY id ASC`
  );
  const [beds] = await pool.query(
    `SELECT id, ward_id AS wardId, bed_number AS bedNumber, status
     FROM beds
     ORDER BY ward_id ASC, bed_number ASC`
  );

  const wardMap = new Map(wards.map((w) => [w.id, { ...w, beds: [] }]));
  for (const bed of beds) {
    wardMap.get(bed.wardId)?.beds.push(bed);
  }

  res.json({ success: true, wards: Array.from(wardMap.values()) });
});

export const createWard = asyncHandler(async (req, res) => {
  const { code, name, wardType, floor, dailyRate } = req.body;
  const upperCode = code.trim().toUpperCase();

  const [[dup]] = await pool.query('SELECT id FROM wards WHERE code = ? LIMIT 1', [upperCode]);
  if (dup) throw new AppError('Ward code already exists.', 409);

  const [result] = await pool.query(
    `INSERT INTO wards (code, name, ward_type, floor, daily_rate)
     VALUES (?, ?, ?, ?, ?)`,
    [upperCode, name.trim(), wardType, floor?.trim() || null, Number(dailyRate ?? 1500)]
  );

  await logAudit({
    userId: req.user.id,
    action: 'WARD_CREATED',
    entityType: 'WARD',
    entityId: result.insertId,
    details: { code: upperCode, name: name.trim() },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, id: result.insertId, message: 'Ward created.' });
});

export const updateWard = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { name, wardType, floor, dailyRate, isActive } = req.body;

  const [[ward]] = await pool.query('SELECT id FROM wards WHERE id = ? LIMIT 1', [id]);
  if (!ward) throw new AppError('Ward not found.', 404);

  await pool.query(
    `UPDATE wards
     SET
       name = COALESCE(?, name),
       ward_type = COALESCE(?, ward_type),
       floor = ?,
       daily_rate = COALESCE(?, daily_rate),
       is_active = COALESCE(?, is_active)
     WHERE id = ?`,
    [
      name?.trim() || null,
      wardType || null,
      floor !== undefined ? floor?.trim() || null : null,
      dailyRate !== undefined ? Number(dailyRate) : null,
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      id,
    ]
  );

  res.json({ success: true, message: 'Ward updated.' });
});

export const addBed = asyncHandler(async (req, res) => {
  const wardId = Number(req.params.wardId);
  const { bedNumber } = req.body;

  const [[ward]] = await pool.query('SELECT id FROM wards WHERE id = ? LIMIT 1', [wardId]);
  if (!ward) throw new AppError('Ward not found.', 404);

  const normalizedBed = bedNumber.trim().toUpperCase();
  const [[dup]] = await pool.query(
    'SELECT id FROM beds WHERE ward_id = ? AND bed_number = ? LIMIT 1',
    [wardId, normalizedBed]
  );
  if (dup) throw new AppError(`Bed "${normalizedBed}" already exists in this ward.`, 409);

  const [result] = await pool.query(
    "INSERT INTO beds (ward_id, bed_number, status) VALUES (?, ?, 'AVAILABLE')",
    [wardId, normalizedBed]
  );

  await logAudit({
    userId: req.user.id,
    action: 'BED_ADDED',
    entityType: 'BED',
    entityId: result.insertId,
    details: { wardId, bedNumber: normalizedBed },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, id: result.insertId, message: 'Bed added.' });
});

export const updateBedStatus = asyncHandler(async (req, res) => {
  const bedId = Number(req.params.bedId);
  const { status } = req.body;

  const [[bed]] = await pool.query('SELECT id, status FROM beds WHERE id = ? LIMIT 1', [bedId]);
  if (!bed) throw new AppError('Bed not found.', 404);

  if (bed.status === 'OCCUPIED') {
    throw new AppError(
      'Cannot manually override an occupied bed. Discharge or transfer the patient first.',
      400
    );
  }

  await pool.query('UPDATE beds SET status = ? WHERE id = ?', [status, bedId]);
  res.json({ success: true, message: 'Bed status updated.' });
});

export const deleteBed = asyncHandler(async (req, res) => {
  const bedId = Number(req.params.bedId);

  const [[bed]] = await pool.query(
    'SELECT id, ward_id AS wardId, bed_number AS bedNumber, status FROM beds WHERE id = ? LIMIT 1',
    [bedId]
  );
  if (!bed) throw new AppError('Bed not found.', 404);
  if (bed.status === 'OCCUPIED') {
    throw new AppError('Cannot delete an occupied bed. Discharge the patient first.', 400);
  }

  const [[admCount]] = await pool.query(
    'SELECT COUNT(*) AS cnt FROM admissions WHERE bed_id = ?',
    [bedId]
  );
  if (Number(admCount.cnt) > 0) {
    throw new AppError(
      'This bed has historical admission records and cannot be deleted. Set its status to MAINTENANCE instead.',
      400
    );
  }

  await pool.query('DELETE FROM beds WHERE id = ?', [bedId]);

  await logAudit({
    userId: req.user.id,
    action: 'BED_DELETED',
    entityType: 'BED',
    entityId: bedId,
    details: { wardId: bed.wardId, bedNumber: bed.bedNumber },
    ipAddress: req.ip,
  });

  res.json({ success: true, message: `Bed ${bed.bedNumber} removed.` });
});

export const deleteWard = asyncHandler(async (req, res) => {
  const wardId = Number(req.params.id);

  const [[ward]] = await pool.query('SELECT id, code, name FROM wards WHERE id = ? LIMIT 1', [
    wardId,
  ]);
  if (!ward) throw new AppError('Ward not found.', 404);

  const [[occupiedCount]] = await pool.query(
    "SELECT COUNT(*) AS cnt FROM beds WHERE ward_id = ? AND status = 'OCCUPIED'",
    [wardId]
  );
  if (Number(occupiedCount.cnt) > 0) {
    throw new AppError('Cannot delete a ward that has occupied beds.', 400);
  }

  const [[admCount]] = await pool.query(
    `SELECT COUNT(*) AS cnt
     FROM admissions a
     INNER JOIN beds b ON b.id = a.bed_id
     WHERE b.ward_id = ?`,
    [wardId]
  );
  if (Number(admCount.cnt) > 0) {
    throw new AppError(
      'Cannot delete a ward with historical patient admission records. Mark it inactive instead.',
      400
    );
  }

  await pool.query('DELETE FROM wards WHERE id = ?', [wardId]);

  await logAudit({
    userId: req.user.id,
    action: 'WARD_DELETED',
    entityType: 'WARD',
    entityId: wardId,
    details: { code: ward.code, name: ward.name },
    ipAddress: req.ip,
  });

  res.json({ success: true, message: `Ward "${ward.name}" deleted.` });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { action, limit = 50 } = req.query;
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const params = [];
  let where = '';

  if (action && action.trim()) {
    where = 'WHERE a.action LIKE ?';
    params.push(`%${action.trim().toUpperCase()}%`);
  }

  const [logs] = await pool.query(
    `SELECT
       a.id, a.action, a.entity_type AS entityType, a.entity_id AS entityId,
       a.details, a.ip_address AS ipAddress, a.created_at AS createdAt,
       u.full_name AS actorName, u.email AS actorEmail, r.code AS actorRole
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id
     LEFT JOIN roles r ON r.id = u.role_id
     ${where}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ?`,
    [...params, safeLimit]
  );

  res.json({ success: true, logs });
});
