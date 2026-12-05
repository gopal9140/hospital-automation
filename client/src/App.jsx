import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AppShell from './components/AppShell.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPatientPage from './pages/RegisterPatientPage.jsx';
import RoleDashboardOverview from './pages/RoleDashboardOverview.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import AdminOverviewPage from './pages/admin/AdminOverviewPage.jsx';
import AdminStaffPage from './pages/admin/AdminStaffPage.jsx';
import AdminDepartmentsPage from './pages/admin/AdminDepartmentsPage.jsx';
import AdminWardsPage from './pages/admin/AdminWardsPage.jsx';
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage.jsx';
import ReceptionOverviewPage from './pages/reception/ReceptionOverviewPage.jsx';
import ReceptionPatientsPage from './pages/reception/ReceptionPatientsPage.jsx';
import ReceptionAppointmentsPage from './pages/reception/ReceptionAppointmentsPage.jsx';
import DoctorOverviewPage from './pages/doctor/DoctorOverviewPage.jsx';
import DoctorConsultationPage from './pages/doctor/DoctorConsultationPage.jsx';
import DoctorPrescriptionsPage from './pages/doctor/DoctorPrescriptionsPage.jsx';
import WardBedBoardPage from './pages/ipd/WardBedBoardPage.jsx';
import NurseVitalsPage from './pages/ipd/NurseVitalsPage.jsx';
import NurseCareLogPage from './pages/ipd/NurseCareLogPage.jsx';
import LabOverviewPage from './pages/lab/LabOverviewPage.jsx';
import LabOrdersPage from './pages/lab/LabOrdersPage.jsx';
import LabCatalogPage from './pages/lab/LabCatalogPage.jsx';
import PharmacyOverviewPage from './pages/pharmacy/PharmacyOverviewPage.jsx';
import PharmacyPrescriptionsPage from './pages/pharmacy/PharmacyPrescriptionsPage.jsx';
import PharmacyInventoryPage from './pages/pharmacy/PharmacyInventoryPage.jsx';
import BillingOverviewPage from './pages/billing/BillingOverviewPage.jsx';
import BillingInvoicesPage from './pages/billing/BillingInvoicesPage.jsx';
import PatientOverviewPage from './pages/patient/PatientOverviewPage.jsx';
import PatientAppointmentsPage from './pages/patient/PatientAppointmentsPage.jsx';
import PatientRecordsPage from './pages/patient/PatientRecordsPage.jsx';
import PatientBillsPage from './pages/patient/PatientBillsPage.jsx';
import { ROLE_HOME_ROUTES } from './config/roleConfig.js';

function RootRedirect() {
  const { user, loading, isAuthenticated } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME_ROUTES[user.role] || '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPatientPage />} />

          {/* Shared Authenticated Profile & Notifications */}
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>

          {/* Admin Workspace */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            <Route path="staff" element={<AdminStaffPage />} />
            <Route path="departments" element={<AdminDepartmentsPage />} />
            <Route path="wards" element={<AdminWardsPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          </Route>

          {/* Doctor Workspace */}
          <Route
            path="/doctor"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<DoctorOverviewPage />} />
            <Route path="consultations" element={<DoctorConsultationPage />} />
            <Route path="consultations/:appointmentId" element={<DoctorConsultationPage />} />
            <Route path="prescriptions" element={<DoctorPrescriptionsPage />} />
            <Route path="ipd" element={<WardBedBoardPage title="IPD Rounds & Inpatients" />} />
            <Route path="admissions/:admissionId" element={<NurseCareLogPage />} />
            <Route path="vitals" element={<NurseVitalsPage />} />
          </Route>

          {/* Nurse Workspace */}
          <Route
            path="/nurse"
            element={
              <ProtectedRoute allowedRoles={['NURSE']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<WardBedBoardPage title="Nursing Station — Ward & Bed Board" />} />
            <Route path="beds" element={<WardBedBoardPage title="Ward & Bed Board" />} />
            <Route path="vitals" element={<NurseVitalsPage />} />
            <Route path="notes" element={<NurseCareLogPage />} />
            <Route path="admissions/:admissionId" element={<NurseCareLogPage />} />
          </Route>

          {/* Receptionist Workspace */}
          <Route
            path="/reception"
            element={
              <ProtectedRoute allowedRoles={['RECEPTIONIST']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<ReceptionOverviewPage />} />
            <Route path="patients" element={<ReceptionPatientsPage />} />
            <Route path="appointments" element={<ReceptionAppointmentsPage />} />
            <Route path="admissions" element={<WardBedBoardPage title="Ward Admissions & Bed Allocation" />} />
          </Route>

          {/* Pharmacist Workspace */}
          <Route
            path="/pharmacy"
            element={
              <ProtectedRoute allowedRoles={['PHARMACIST']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<PharmacyOverviewPage />} />
            <Route path="prescriptions" element={<PharmacyPrescriptionsPage />} />
            <Route path="inventory" element={<PharmacyInventoryPage />} />
          </Route>

          {/* Lab Technician Workspace */}
          <Route
            path="/lab"
            element={
              <ProtectedRoute allowedRoles={['LAB_TECH']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<LabOverviewPage />} />
            <Route path="orders" element={<LabOrdersPage />} />
            <Route path="catalog" element={<LabCatalogPage />} />
          </Route>

          {/* Billing Officer Workspace */}
          <Route
            path="/billing"
            element={
              <ProtectedRoute allowedRoles={['BILLING']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<BillingOverviewPage />} />
            <Route path="invoices" element={<BillingInvoicesPage />} />
          </Route>

          {/* Patient Portal */}
          <Route
            path="/patient"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<PatientOverviewPage />} />
            <Route path="appointments" element={<PatientAppointmentsPage />} />
            <Route path="records" element={<PatientRecordsPage />} />
            <Route path="bills" element={<PatientBillsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
