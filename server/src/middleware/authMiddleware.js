import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import { AppError, asyncHandler } from '../utils/errors.js';

/**
 * Verifies the Bearer JWT and attaches the live user + role context to req.user.
 */
export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  const token = authHeader.slice(7).trim();
  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError('Session expired or invalid token. Please log in again.', 401);
  }

  const [[user]] = await pool.query(
    `SELECT
       u.id, u.full_name, u.email, u.phone, u.avatar_url, u.is_active, u.last_login_at,
       r.code AS role, r.name AS role_name,
       sp.employee_code, sp.department_id, sp.specialization,
       d.name AS department_name,
       p.id AS patient_id, p.uhid
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN staff_profiles sp ON sp.user_id = u.id
     LEFT JOIN departments d ON d.id = sp.department_id
     LEFT JOIN patients p ON p.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [decoded.sub]
  );

  if (!user) {
    throw new AppError('Account no longer exists.', 401);
  }
  if (!user.is_active) {
    throw new AppError('Your account has been deactivated. Contact the administrator.', 403);
  }

  req.user = {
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
    lastLoginAt: user.last_login_at,
  };

  next();
});

/**
 * Enforces role-based access control on a route.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(`Access denied. Required role: ${allowedRoles.join(' or ')}.`, 403)
      );
    }
    next();
  };
}
