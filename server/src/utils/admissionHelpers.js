import { AppError } from './errors.js';

/**
 * Fetch the currently active ('ADMITTED') IPD admission for a single patient, if any.
 */
export async function getActivePatientAdmission(executor, patientId) {
  if (!patientId) return null;

  const [[admission]] = await executor.query(
    `SELECT
       a.id,
       a.patient_id AS patientId,
       a.admission_code AS admissionCode,
       a.admission_reason AS admissionReason,
       a.admitted_at AS admittedAt,
       a.bed_id AS bedId,
       b.bed_number AS bedNumber,
       w.id AS wardId,
       w.name AS wardName,
       w.ward_type AS wardType,
       u.id AS doctorUserId,
       u.full_name AS doctorName
     FROM admissions a
     INNER JOIN beds b ON b.id = a.bed_id
     INNER JOIN wards w ON w.id = b.ward_id
     INNER JOIN users u ON u.id = a.doctor_user_id
     WHERE a.patient_id = ? AND a.status = 'ADMITTED'
     ORDER BY a.admitted_at DESC
     LIMIT 1`,
    [patientId]
  );

  return admission || null;
}

/**
 * Fetch active ('ADMITTED') admissions keyed by patientId for enriching patient lists.
 */
export async function getActiveAdmissionMap(executor, patientIds) {
  const map = new Map();
  if (!Array.isArray(patientIds) || patientIds.length === 0) return map;

  const [rows] = await executor.query(
    `SELECT
       a.id,
       a.patient_id AS patientId,
       a.admission_code AS admissionCode,
       a.admitted_at AS admittedAt,
       b.bed_number AS bedNumber,
       w.name AS wardName,
       w.ward_type AS wardType
     FROM admissions a
     INNER JOIN beds b ON b.id = a.bed_id
     INNER JOIN wards w ON w.id = b.ward_id
     WHERE a.patient_id IN (?) AND a.status = 'ADMITTED'`,
    [patientIds]
  );

  for (const row of rows) {
    if (!map.has(row.patientId)) {
      map.set(row.patientId, row);
    }
  }
  return map;
}

/**
 * Throw 409 Conflict if the patient currently occupies an IPD bed.
 */
export async function ensurePatientNotAdmitted(executor, patientId, { selfService = false } = {}) {
  const active = await getActivePatientAdmission(executor, patientId);
  if (!active) return;

  if (selfService) {
    throw new AppError(
      `You are currently admitted in ${active.wardName} — Bed ${active.bedNumber} (${active.admissionCode}). New OPD appointments cannot be booked while admitted.`,
      409
    );
  }

  throw new AppError(
    `Cannot book OPD appointment: patient is already admitted to ${active.wardName} — Bed ${active.bedNumber} (${active.admissionCode}). Discharge the patient first.`,
    409
  );
}
