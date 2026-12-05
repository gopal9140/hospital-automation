# MedCore Hospital Management System (HMS)

A full-stack Hospital Management System built with **React.js**, **Node.js**, **Express.js**, and **MySQL**, featuring role-based dashboards for all hospital departments and patient self-service.

## Roles Supported
- **Admin**: Staff/user management, departments, schedules, wards/beds, audit logs, KPIs
- **Doctor**: OPD queue, patient EMR, consultations, e-prescriptions, lab test orders, IPD rounds
- **Nurse**: Ward & bed board, patient vitals, Medication Administration Record (MAR), shift notes
- **Receptionist**: Patient registration (UHID), appointment booking & check-in tokens, admissions
- **Pharmacist**: Prescription queue, dispensing, medicine inventory & expiry/stock alerts
- **Lab Technician**: Sample tracking, test results entry, abnormal flags, lab test catalog
- **Billing Officer**: Consolidated OPD/IPD/Lab/Pharmacy invoicing, payments, receipts
- **Patient**: Self-service appointment booking, prescriptions, lab reports, and bills

## Quick Setup

### 1. Database (MySQL 8.0)
Start MySQL using Docker (or point `server/.env` to an existing MySQL server):

```bash
docker compose up -d
```

### 2. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 3. Apply Schema & Seed Demo Data
```bash
npm run db:setup
```
Demo password for all seeded role accounts: `Password@123`

### 4. Run Development Servers
```bash
npm run server
npm run client
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/health`

## Testing Guide
See [TESTING_FLOW.md](./TESTING_FLOW.md) for the complete step-by-step startup and end-to-end testing guide across all 8 roles.
