import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';

async function seed() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Roles
    const roles = [
      ['ADMIN', 'Hospital Administrator', 'Full hospital configuration, staff, and analytics'],
      ['DOCTOR', 'Doctor', 'OPD consultations, EMR, e-prescriptions, lab orders, IPD rounds'],
      ['NURSE', 'Nurse', 'Ward beds, vitals, MAR, and nursing shift notes'],
      ['RECEPTIONIST', 'Receptionist', 'Patient registration, appointments, token queue, admissions'],
      ['PHARMACIST', 'Pharmacist', 'Prescription dispensing and medicine inventory'],
      ['LAB_TECH', 'Lab Technician', 'Sample tracking, lab results, and test catalog'],
      ['BILLING', 'Billing Officer', 'Invoicing, payments, receipts, and financial reports'],
      ['PATIENT', 'Patient', 'Self-service appointments, prescriptions, reports, and bills'],
    ];

    for (const [code, name, description] of roles) {
      await connection.query(
        `INSERT INTO roles (code, name, description)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)`,
        [code, name, description]
      );
    }

    const [roleRows] = await connection.query('SELECT id, code FROM roles');
    const roleMap = Object.fromEntries(roleRows.map((r) => [r.code, r.id]));

    // 2. Departments
    const departments = [
      ['GEN', 'General Medicine', 'Primary care, internal medicine & fever clinic', 500.0],
      ['CARD', 'Cardiology', 'Heart & vascular diagnostics and care', 900.0],
      ['ORTHO', 'Orthopedics', 'Bone, joint, spine & trauma care', 750.0],
      ['PED', 'Pediatrics', 'Infant, child & adolescent healthcare', 600.0],
      ['EMERG', 'Emergency', '24/7 acute trauma and critical triage', 800.0],
    ];

    for (const [code, name, description, fee] of departments) {
      await connection.query(
        `INSERT INTO departments (code, name, description, consultation_fee)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), consultation_fee = VALUES(consultation_fee)`,
        [code, name, description, fee]
      );
    }

    const [deptRows] = await connection.query('SELECT id, code FROM departments');
    const deptMap = Object.fromEntries(deptRows.map((d) => [d.code, d.id]));

    // 3. Demo Users across all 8 roles (Default Password: Password@123)
    const defaultPasswordHash = await bcrypt.hash('Password@123', 10);

    const demoUsers = [
      { role: 'ADMIN', fullName: 'Dr. Vikram Mehta', email: 'admin@medcore.hms', phone: '9800000001', emp: 'EMP-ADM-01', dept: null, spec: 'Hospital Administration' },
      { role: 'DOCTOR', fullName: 'Dr. Ananya Sharma', email: 'doctor@medcore.hms', phone: '9800000002', emp: 'EMP-DOC-01', dept: 'CARD', spec: 'Senior Cardiologist' },
      { role: 'DOCTOR', fullName: 'Dr. Rohan Kapoor', email: 'doctor2@medcore.hms', phone: '9800000003', emp: 'EMP-DOC-02', dept: 'GEN', spec: 'Consultant Physician' },
      { role: 'NURSE', fullName: 'Nurse Priya Nair', email: 'nurse@medcore.hms', phone: '9800000004', emp: 'EMP-NUR-01', dept: 'EMERG', spec: 'Head Ward Nurse' },
      { role: 'RECEPTIONIST', fullName: 'Aarti Verma', email: 'reception@medcore.hms', phone: '9800000005', emp: 'EMP-REC-01', dept: null, spec: 'Front Desk Coordinator' },
      { role: 'PHARMACIST', fullName: 'Suresh Iyer', email: 'pharmacy@medcore.hms', phone: '9800000006', emp: 'EMP-PHM-01', dept: null, spec: 'Chief Pharmacist' },
      { role: 'LAB_TECH', fullName: 'Neha Kulkarni', email: 'lab@medcore.hms', phone: '9800000007', emp: 'EMP-LAB-01', dept: null, spec: 'Senior Pathologist Tech' },
      { role: 'BILLING', fullName: 'Rajesh Bansal', email: 'billing@medcore.hms', phone: '9800000008', emp: 'EMP-BIL-01', dept: null, spec: 'Accounts Officer' },
      { role: 'PATIENT', fullName: 'Aarav Patel', email: 'patient@medcore.hms', phone: '9800000009', emp: null, dept: null, spec: null },
    ];

    for (const u of demoUsers) {
      await connection.query(
        `INSERT INTO users (role_id, full_name, email, phone, password_hash)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), phone = VALUES(phone)`,
        [roleMap[u.role], u.fullName, u.email, u.phone, defaultPasswordHash]
      );

      const [[userRow]] = await connection.query('SELECT id FROM users WHERE email = ?', [u.email]);

      if (u.emp) {
        await connection.query(
          `INSERT INTO staff_profiles (user_id, department_id, employee_code, specialization, joined_date)
           VALUES (?, ?, ?, ?, CURDATE())
           ON DUPLICATE KEY UPDATE department_id = VALUES(department_id), specialization = VALUES(specialization)`,
          [userRow.id, u.dept ? deptMap[u.dept] : null, u.emp, u.spec]
        );
      }

      if (u.role === 'DOCTOR') {
        for (const day of [1, 2, 3, 4, 5, 6]) {
          await connection.query(
            `INSERT IGNORE INTO doctor_schedules (doctor_user_id, day_of_week, start_time, end_time, slot_duration_minutes, max_patients)
             VALUES (?, ?, '09:00:00', '17:00:00', 15, 24)`,
            [userRow.id, day]
          );
        }
      }
    }

    // 4. Sample Patients
    const [[patientUser]] = await connection.query('SELECT id FROM users WHERE email = ?', ['patient@medcore.hms']);

    await connection.query(
      `INSERT INTO patients (user_id, uhid, full_name, date_of_birth, gender, blood_group, phone, email, address, emergency_contact_name, emergency_contact_phone, allergies)
       VALUES (?, 'HMS-2026-0001', 'Aarav Patel', '1992-05-14', 'MALE', 'O+', '9800000009', 'patient@medcore.hms', '42 Green Park, New Delhi', 'Meera Patel', '9800000099', 'Penicillin')
       ON DUPLICATE KEY UPDATE full_name = VALUES(full_name)`,
      [patientUser.id]
    );

    await connection.query(
      `INSERT INTO patients (user_id, uhid, full_name, date_of_birth, gender, blood_group, phone, email, address, emergency_contact_name, emergency_contact_phone, chronic_conditions)
       VALUES (NULL, 'HMS-2026-0002', 'Sunita Devi', '1968-11-03', 'FEMALE', 'B+', '9811112233', 'sunita.devi@example.com', '18 Lake View Road', 'Ramesh Kumar', '9811112244', 'Type 2 Diabetes, Hypertension')
       ON DUPLICATE KEY UPDATE full_name = VALUES(full_name)`
    );

    // 5. Wards & Beds
    const wards = [
      ['WARD-GEN', 'General Ward A', 'GENERAL', '1st Floor', 1200.0, ['G-101', 'G-102', 'G-103', 'G-104']],
      ['WARD-PRIV', 'Private Suites', 'PRIVATE', '2nd Floor', 4500.0, ['P-201', 'P-202', 'P-203']],
      ['WARD-ICU', 'Intensive Care Unit', 'ICU', '3rd Floor', 8500.0, ['ICU-01', 'ICU-02', 'ICU-03']],
    ];

    for (const [code, name, type, floor, rate, bedNumbers] of wards) {
      await connection.query(
        `INSERT INTO wards (code, name, ward_type, floor, daily_rate)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), daily_rate = VALUES(daily_rate)`,
        [code, name, type, floor, rate]
      );
      const [[wardRow]] = await connection.query('SELECT id FROM wards WHERE code = ?', [code]);
      for (const bedNum of bedNumbers) {
        await connection.query(
          `INSERT IGNORE INTO beds (ward_id, bed_number, status) VALUES (?, ?, 'AVAILABLE')`,
          [wardRow.id, bedNum]
        );
      }
    }

    // 6. Medicines & Initial Batches
    const meds = [
      ['MED-PARA-500', 'Paracetamol 500mg', 'Acetaminophen', 'Analgesic', 'TABLET', '500mg', 2.5, 'BATCH-P26', '2028-06-30', 500],
      ['MED-AMOX-500', 'Amoxicillin 500mg', 'Amoxicillin', 'Antibiotic', 'CAPSULE', '500mg', 8.0, 'BATCH-A26', '2027-12-31', 300],
      ['MED-ATOR-10', 'Atorvastatin 10mg', 'Atorvastatin', 'Cardiovascular', 'TABLET', '10mg', 12.0, 'BATCH-C26', '2028-03-31', 250],
      ['MED-OMEP-20', 'Omeprazole 20mg', 'Omeprazole', 'Gastrointestinal', 'CAPSULE', '20mg', 5.5, 'BATCH-G26', '2027-09-30', 400],
    ];

    for (const [sku, name, generic, cat, form, strength, price, batch, expiry, qty] of meds) {
      await connection.query(
        `INSERT INTO medicines (sku, name, generic_name, category, dosage_form, strength, unit_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE unit_price = VALUES(unit_price)`,
        [sku, name, generic, cat, form, strength, price]
      );
      const [[medRow]] = await connection.query('SELECT id FROM medicines WHERE sku = ?', [sku]);
      await connection.query(
        `INSERT IGNORE INTO medicine_batches (medicine_id, batch_number, expiry_date, quantity_available, cost_price, selling_price, received_at)
         VALUES (?, ?, ?, ?, ?, ?, CURDATE())`,
        [medRow.id, batch, expiry, qty, price * 0.65, price]
      );
    }

    // 7. Lab Tests Catalog
    const labTests = [
      ['LAB-CBC', 'Complete Blood Count (CBC)', 'Hematology', 'Whole Blood (EDTA)', '4.5 - 11.0 x10^9/L', '10^9/L', 350.0],
      ['LAB-LIPID', 'Lipid Profile', 'Biochemistry', 'Serum', 'Total Chol < 200 mg/dL', 'mg/dL', 650.0],
      ['LAB-HBA1C', 'HbA1c (Glycated Hemoglobin)', 'Endocrinology', 'Whole Blood', '4.0 - 5.6 %', '%', 550.0],
      ['LAB-LFT', 'Liver Function Test (LFT)', 'Biochemistry', 'Serum', 'ALT 7 - 56 U/L', 'U/L', 700.0],
      ['LAB-XRAY', 'Chest X-Ray (PA View)', 'Radiology', 'Imaging', 'Normal lung fields', 'Report', 500.0],
    ];

    for (const [code, name, cat, sample, range, unit, price] of labTests) {
      await connection.query(
        `INSERT INTO lab_tests_catalog (code, name, category, sample_type, normal_range, unit, price)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE price = VALUES(price)`,
        [code, name, cat, sample, range, unit, price]
      );
    }

    await connection.commit();
    console.log('[Seed] Initial hospital data seeded successfully.');
    console.log('[Seed] Demo login password for all accounts: Password@123');
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});
