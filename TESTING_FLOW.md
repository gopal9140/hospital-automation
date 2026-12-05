# MedCore Hospital Management System — Startup & End-to-End Testing Flow

This guide walks through starting the database, backend, and frontend locally, then testing the complete hospital day-to-day workflow across all **8 roles** (`Admin`, `Receptionist`, `Patient`, `Doctor`, `Lab Technician`, `Pharmacist`, `Nurse`, and `Billing Officer`).

---

## Part 1: How to Start the Application

### 1. Start MySQL 8.0
If you are using the included Docker Compose setup:
```powershell
docker compose up -d
```
*(Or ensure your local MySQL 8.0 server is running and matches `server/.env`.)*

### 2. Install Dependencies & Initialize Database (First Time Only)
```powershell
npm --prefix server install
npm --prefix client install
npm run db:setup
```
*(If the database was already created earlier and you only pulled new schema changes, run `npm run db:migrate`.)*

### 3. Run Backend & Frontend in Separate Terminals
- **Terminal 1 (Backend API — auto-restarts on file edits):**
  ```powershell
  npm run server
  ```
- **Terminal 2 (React Website — instant HMR live reload):**
  ```powershell
  npm run client
  ```

### 4. Open in Browser
- **Website**: `http://localhost:5173`
- **API Health Check**: `http://localhost:5000/api/health` (should show `"status": "ok"` and `"database": "connected"`)

---

## Part 2: Seeded Demo Accounts

All seeded demo accounts use the password **`Password@123`** (or click any role card in the **Quick Demo Role Switcher** on `/login`):

| Role | Email | Workspace URL |
| :--- | :--- | :--- |
| **Administrator** | `admin@medcore.hms` | `/admin` |
| **Doctor (Cardiology)** | `doctor@medcore.hms` | `/doctor` |
| **Doctor (General Medicine)** | `doctor2@medcore.hms` | `/doctor` |
| **Nurse** | `nurse@medcore.hms` | `/nurse` |
| **Receptionist** | `reception@medcore.hms` | `/reception` |
| **Pharmacist** | `pharmacy@medcore.hms` | `/pharmacy` |
| **Lab Technician** | `lab@medcore.hms` | `/lab` |
| **Billing Officer** | `billing@medcore.hms` | `/billing` |
| **Patient (`HMS-2026-0001`)** | `patient@medcore.hms` | `/patient` |

*(Tip: Open a regular browser window for Staff and an Incognito/Private window for the Patient Portal so you can watch real-time notifications and the Live Queue Tracker update simultaneously!)*

---

## Part 3: Step-by-Step End-to-End Testing Flow

### Step 1 — Admin Setup & WhatsApp Sandbox Toggle (`admin@medcore.hms`)
1. Log in as **Administrator** (`admin@medcore.hms`).
2. **Hospital Control Center (`/admin`)**: Verify KPI cards, active accounts bar chart, ward capacity bars, and audit trail.
3. **Staff & Users (`/admin/staff`)**: Create or edit a staff member, toggle active status, or test password reset.
4. **Departments & Schedules (`/admin/departments`)**: Review consultation fees and add/remove a doctor duty slot.
5. **Wards & Beds Setup (`/admin/wards`)**:
   - Type a bed number (e.g., `G-105`) in the quick-add box and press **Enter** or click **`+ Add Bed`**.
   - Test removing an unoccupied bed via its trash icon or editing a ward.
6. **Messages & WhatsApp (`/notifications`)**:
   - Verify the mode banner shows **WhatsApp Sandbox Mode: IN-PORTAL DELIVERY ONLY**.
   - Click **Send Test** to confirm a sandbox notification lands in the inbox.
   - *(Optional)* Toggle **Live WhatsApp: ON** to test saving Meta Cloud API credentials, then switch back **OFF** for sandbox testing.

---

### Step 2 — Receptionist Registration, Appointments & Tokens (`reception@medcore.hms`)
1. Log in as **Receptionist** (`reception@medcore.hms`).
2. **Patients & UHID (`/reception/patients`)**:
   - Click **Register Patient** to create a new walk-in patient (verify auto-generated `HMS-2026-XXXX` UHID).
   - Check the **Also create a Patient Portal login account** box if you want that patient to log in to their own portal.
3. **Appointments & Queue (`/reception/appointments`)**:
   - Book two appointments for **today** under **Dr. Ananya Sharma (`doctor@medcore.hms`)**:
     - First: an existing or walk-in patient (e.g., `Sunita Devi`, **uncheck** immediate check-in or check in to get Token `#1`).
     - Second: **`Aarav Patel` (`HMS-2026-0001`)**, with **Check in immediately** enabled so Aarav receives the next OPD token (e.g., Token `#2`).
4. On **Front Desk Overview (`/reception`)**, verify both patients appear in **Today's Live OPD Queue** with sequential token numbers. If Sunita wasn't checked in yet, click **Check In**.

---

### Step 3 — Patient Self-Service & Live Queue Tracker (`patient@medcore.hms`)
1. In an Incognito window, log in as **Patient — Aarav Patel** (`patient@medcore.hms`).
2. **My Health Home (`/patient`) & My Appointments (`/patient/appointments`)**:
   - Verify the **Live OPD Waiting Queue** card is displayed at the top.
   - Confirm Aarav sees how many patients are ahead of him (e.g., *"After 1 Patient, Next Is Yours"*), **In Cabin Now**, **Your Token**, and the **Live Queue Sequence** strip.
3. **Messages & WhatsApp (`/notifications`)**:
   - Verify Aarav received his appointment confirmation & token notification.
   - **Privacy check**: Confirm Aarav does **not** see notifications belonging to Sunita Devi or any other patient.

---

### Step 4 — Doctor Cabin Queue, EMR, Consultation & Orders (`doctor@medcore.hms`)
1. Log in as **Doctor — Dr. Ananya Sharma** (`doctor@medcore.hms`).
2. **OPD Queue & Overview (`/doctor`)**:
   - In the **Cabin Queue Control** card at the top, click **`Allow Next Patient Into Cabin`**.
   - Verify the first waiting patient (`Sunita Devi`) moves to `IN_CONSULTATION`.
   - Switch to **Aarav's** Patient Portal window (or wait ~10s for auto-refresh): Aarav's tracker updates to **`GET READY — YOU ARE NEXT!`** and he receives a *"Get Ready — You Are Next!"* alert in `/notifications`.
3. Click **Open Active Consult** (or **Start Consult**) to complete the first patient's consultation, OR call Aarav next:
   - In **Consultation & Patient EMR (`/doctor/consultations/:appointmentId`)**:
     - Inspect the **Patient EMR History** panel (Visits, Vitals, Rx, Labs) and Allergy alert banner.
     - Enter optional vitals, **Chief Complaint**, **Diagnosis** (e.g., `Acute Bronchitis`), **Advice**, and **Follow-Up Date**.
     - Under **E-Prescription**, add `Amoxicillin 500mg` and `Paracetamol 500mg` (note category & unit price are shown).
     - Under **Order Diagnostic Lab Tests**, select `Complete Blood Count (CBC)` and `Lipid Profile`.
     - Click **Complete & Issue Orders**.
4. **Issued E-Prescriptions (`/doctor/prescriptions`)**:
   - Click **View & Print** on the new `RX-2026-XXXX` prescription to verify medicine categories, quantities, and estimated cost (`₹`).
5. Now click **`Allow Next Patient Into Cabin`** again on `/doctor` for **Aarav Patel**:
   - Watch Aarav's Patient Portal Live Queue Tracker turn **emerald green**: **`YOUR TURN NOW — Please Enter Dr. Ananya Sharma's Cabin Now`**, and verify Aarav receives the *"Your Turn Now — Enter Cabin"* notification!
   - Complete Aarav's consultation with an e-prescription and lab test order as well so Aarav's portal records populate cleanly.

---

### Step 5 — Diagnostics Laboratory (`lab@medcore.hms`)
1. Log in as **Lab Technician** (`lab@medcore.hms`).
2. **Laboratory Overview (`/lab`)**:
   - In **Active Lab Worklist**, click **Collect Sample** -> **Start Test** for the new `LAB-2026-XXXX` order.
3. **Lab Orders & Reports (`/lab/orders`)**:
   - Click **Enter Results**, enter observed values against the reference ranges, check **Flag Abnormal** on one test, add pathologist remarks, keep **Mark order COMPLETED & send alerts** checked, and click **Save & Publish**.
   - Click **Report** to preview and print the full Diagnostic Lab Report (department, sample type, observed value, normal range, remarks, verifier, and cost `₹`).
4. **Test Catalog (`/lab/catalog`)**:
   - Optionally add a new test or toggle an existing test active/inactive.

---

### Step 6 — Pharmacy Dispensing & Batch Inventory (`pharmacy@medcore.hms`)
1. Log in as **Pharmacist** (`pharmacy@medcore.hms`).
2. **Pharmacy Desk (`/pharmacy`)**:
   - Check KPIs, pending e-prescriptions, low-stock alerts, and 90-day expiring batch alerts.
3. **Medicine Inventory (`/pharmacy/inventory`)**:
   - Verify current batches or click **Receive Stock Batch** to add a new supplier batch.
4. **Prescription Queue (`/pharmacy/prescriptions`)**:
   - Click **Dispense** on the pending `RX-2026-XXXX` prescription.
   - Verify each medicine (including category & unit cost) shows its active FEFO batch, adjust quantity if testing partial dispense, check **Dispense Total (₹)**, and click **Confirm Dispense**.
   - Confirm stock decrements in `/pharmacy/inventory` and alerts are sent to Patient & Billing.

---

### Step 7 — Nursing Station & IPD Ward Flow (`nurse@medcore.hms` & `doctor@medcore.hms`)
1. Log in as **Nurse** (`nurse@medcore.hms`).
2. **Ward & Bed Board (`/nurse`)**:
   - Click **Admit Patient**, choose `Aarav Patel (HMS-2026-0001)`, Attending Doctor `Dr. Ananya Sharma`, an `AVAILABLE` bed, and enter an admission reason.
   - Confirm the bed turns `OCCUPIED` and notifications go to Aarav, Dr. Ananya, and Nursing Station.
3. **Vitals & Triage (`/nurse/vitals`)**:
   - Record vitals for Aarav. *(Tip: try `SpO2 = 89` or `Temp = 39.5` to verify a **Critical Vitals Alert** is sent to Dr. Ananya!)*
4. **Shift Notes & MAR (`/nurse/notes`)**:
   - Select Aarav's admission and add a **Shift Note** (`MORNING`/`EVENING`/`NIGHT`) and log **Medication Administration (MAR)** doses. Confirm each entry appears immediately with a green confirmation banner.
5. **Doctor IPD Care Log & Ward Transfer (`doctor@medcore.hms`)**:
   - Log in as `doctor@medcore.hms` and open **IPD Rounds (`/doctor/ipd`)**.
   - Verify **all wards and all beds** are visible, and **Care Log / Transfer / Discharge** buttons appear only on patients admitted under Dr. Ananya (not another doctor's patients).
   - Click **Care Log** to verify Ward Vitals History, Shift Notes, and MAR entries.
   - Click **Transfer** to move Aarav to a bed in another ward (e.g., Private Suites); verify old bed becomes `CLEANING` and new bed becomes `OCCUPIED`.
   - Click **Discharge** and enter a discharge summary; then log back in as Nurse (`nurse@medcore.hms`) and click **Mark Clean & Available** on the `CLEANING` bed.

---

### Step 8 — Billing Officer & Patient Portal Final Check (`billing@medcore.hms` & `patient@medcore.hms`)
1. Log in as **Billing Officer** (`billing@medcore.hms`).
2. **Invoices & Receipts (`/billing/invoices`)**:
   - Click **New Invoice**, select `Aarav Patel (HMS-2026-0001)`, and click **`Auto-Load Charges`** to pull OPD consultation, lab tests, dispensed pharmacy items, and IPD bed charges automatically.
   - Click **Create Invoice** (leave unpaid or record a partial payment).
   - Click **Collect** on the invoice to record a payment (`UPI`, `CARD`, `CASH`, etc.) and click **View / Print** to verify the itemized Tax Invoice & Payment Receipt.
3. Log in as **Patient — Aarav Patel** (`patient@medcore.hms`):
   - **Medicines & Prescriptions (`/patient/records`)**: Verify medicine categories, dosage instructions, quantities, unit/total costs (`₹`), **Detailed Lab Test Reports**, and **Doctor Visit Summaries**.
   - **My Bills (`/patient/bills`)**: Verify itemized department charges, payment receipts, and remaining due.
   - **Messages & WhatsApp (`/notifications`)**: Confirm all appointment, token, bed, lab, pharmacy, and billing notifications appear cleanly.
