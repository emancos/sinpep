import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Login } from './pages/Login';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { RouteLoadingFallback } from './components/RouteLoadingFallback';
import {
  OCI_READ_PERMISSIONS,
  OCI_WRITE_PERMISSIONS,
  RECEPTION_ACCESS_PERMISSIONS,
  REGULATION_DETAILS_PERMISSIONS,
} from './config/routePermissions';
import { ConfirmProvider } from './contexts/ConfirmContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { FontSizeProvider } from './contexts/FontSizeContext';
import { SocketProvider } from './contexts/SocketContext';
import './App.css';

function lazyNamed<T extends Record<string, ComponentType<any>>, K extends keyof T>(
  factory: () => Promise<T>,
  exportName: K,
) {
  return lazy(() => factory().then((module) => ({ default: module[exportName] })));
}

// Auth & Public pages
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const AboutSystem = lazyNamed(() => import('./pages/Public/AboutSystem'), 'AboutSystem');
const TermsOfUse = lazyNamed(() => import('./pages/Public/TermsOfUse'), 'TermsOfUse');
const PrivacyPolicy = lazyNamed(() => import('./pages/Public/PrivacyPolicy'), 'PrivacyPolicy');

// Dashboard & Profile
const Dashboard = lazyNamed(() => import('./pages/Dashboard'), 'Dashboard');
const UserProfile = lazyNamed(() => import('./pages/Profile'), 'UserProfile');

// Users
const UsersList = lazyNamed(() => import('./pages/Users'), 'UsersList');
const CreateOrEditUser = lazyNamed(() => import('./pages/Users/Create'), 'CreateOrEditUser');
const UserDetails = lazyNamed(() => import('./pages/Users/Details'), 'UserDetails');

// Health Centers
const HealthCentersList = lazyNamed(() => import('./pages/HealthCenters'), 'HealthCentersList');
const CreateOrEditHealthCenter = lazyNamed(
  () => import('./pages/HealthCenters/Create'),
  'CreateOrEditHealthCenter',
);
const HealthCenterDetails = lazyNamed(
  () => import('./pages/HealthCenters/Details'),
  'HealthCenterDetails',
);

// Patients
const PatientsList = lazyNamed(() => import('./pages/Patients'), 'PatientsList');
const CreatePatient = lazyNamed(() => import('./pages/Patients/Create'), 'CreatePatient');
const EditPatient = lazyNamed(() => import('./pages/Patients/Edit'), 'EditPatient');
const PatientDetails = lazyNamed(() => import('./pages/Patients/Details'), 'PatientDetails');

// Doctors & Specialties
const DoctorsList = lazyNamed(() => import('./pages/Doctors'), 'DoctorsList');
const CreateOrEditDoctor = lazyNamed(() => import('./pages/Doctors/Create'), 'CreateOrEditDoctor');
const DoctorDetails = lazyNamed(() => import('./pages/Doctors/Details'), 'DoctorDetails');
const SpecialtiesPage = lazyNamed(() => import('./pages/Specialties'), 'SpecialtiesPage');

// Procedures
const ProceduresList = lazyNamed(() => import('./pages/Procedures'), 'ProceduresList');
const CreateOrEditProcedure = lazyNamed(
  () => import('./pages/Procedures/Create'),
  'CreateOrEditProcedure',
);
const ProcedureDetails = lazyNamed(() => import('./pages/Procedures/Details'), 'ProcedureDetails');

// Medical Records
const MedicalHistory = lazyNamed(() => import('./pages/MedicalRecords/History'), 'MedicalHistory');
const CreateRecord = lazyNamed(
  () => import('./pages/MedicalRecords/CreateRecord'),
  'CreateRecord',
);

// Reports & BPA
const Reports = lazyNamed(() => import('./pages/Reports'), 'Reports');
const BpaPage = lazy(() => import('./pages/BPA'));

// Reception & Rooms
const Reception = lazyNamed(() => import('./pages/Reception'), 'Reception');
const WaitingList = lazyNamed(() => import('./pages/Reception/WaitingList'), 'WaitingList');
const TvPanel = lazyNamed(() => import('./pages/Reception/TvPanel'), 'TvPanel');
const RoomsList = lazyNamed(() => import('./pages/Rooms'), 'RoomsList');

// Medications & Municipalities
const MedicationsList = lazyNamed(() => import('./pages/Medications'), 'MedicationsList');
const MunicipalitiesPage = lazyNamed(
  () => import('./pages/Municipalities'),
  'MunicipalitiesPage',
);

// Regulation
const SolicitorInbox = lazyNamed(
  () => import('./pages/Regulation/SolicitorInbox'),
  'SolicitorInbox',
);
const CreateRegulationRequest = lazyNamed(
  () => import('./pages/Regulation/CreateRegulationRequest'),
  'CreateRegulationRequest',
);
const OperatorInbox = lazyNamed(() => import('./pages/Regulation/OperatorInbox'), 'OperatorInbox');
const WaitingListPage = lazyNamed(
  () => import('./pages/Regulation/WaitingListPage'),
  'WaitingListPage',
);
const AutoSchedulingRulesPage = lazyNamed(
  () => import('./pages/Regulation/AutoSchedulingRulesPage'),
  'AutoSchedulingRulesPage',
);
const EsusImportPage = lazyNamed(
  () => import('./pages/Regulation/EsusImportPage'),
  'EsusImportPage',
);
const ChangeProcedurePage = lazyNamed(
  () => import('./pages/Regulation/ChangeProcedurePage'),
  'ChangeProcedurePage',
);
const RequestDetailsPage = lazyNamed(
  () => import('./pages/Regulation/RequestDetailsPage'),
  'RequestDetailsPage',
);

// Schedules
const SchedulesPage = lazyNamed(() => import('./pages/Schedules'), 'SchedulesPage');
const CreateOrEditSchedule = lazyNamed(
  () => import('./pages/Schedules/CreateOrEditSchedule'),
  'CreateOrEditSchedule',
);

// OCI & Docs
const OciListPage = lazyNamed(() => import('./pages/Oci/OciListPage'), 'OciListPage');
const CreateOciEpisodePage = lazyNamed(
  () => import('./pages/Oci/CreateOciEpisodePage'),
  'CreateOciEpisodePage',
);
const OciEpisodeDetailPage = lazyNamed(
  () => import('./pages/Oci/OciEpisodeDetailPage'),
  'OciEpisodeDetailPage',
);
const OciIndicatorsPage = lazyNamed(
  () => import('./pages/Oci/OciIndicatorsPage'),
  'OciIndicatorsPage',
);
const EditOciEpisodePage = lazyNamed(
  () => import('./pages/Oci/EditOciEpisodePage'),
  'EditOciEpisodePage',
);
const DocsPage = lazyNamed(() => import('./pages/Docs/DocsPage'), 'DocsPage');

function App() {
  return (
    <ThemeProvider>
      <FontSizeProvider>
        <ConfirmProvider>
          <SocketProvider>
            <BrowserRouter>
              <Suspense fallback={<RouteLoadingFallback fullScreen />}>
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password" element={<ResetPassword />} />

                  {/* Rotas Públicas Institucionais */}
                  <Route path="/about" element={<AboutSystem />} />
                  <Route path="/sobre" element={<AboutSystem />} />
                  <Route path="/terms" element={<TermsOfUse />} />
                  <Route path="/termos" element={<TermsOfUse />} />
                  <Route path="/privacy" element={<PrivacyPolicy />} />
                  <Route path="/privacidade" element={<PrivacyPolicy />} />

                  {/* Protected Fullscreen TV Panel (outside sidebar Layout) */}
                  <Route element={<ProtectedRoute requiredAnyPermission={RECEPTION_ACCESS_PERMISSIONS} />}>
                    <Route path="/reception/tv" element={<TvPanel />} />
                  </Route>

                  {/* Protected routes wrapped in Layout */}
                  <Route element={<ProtectedRoute />}>
                    <Route element={<Layout />}>
                      <Route path="/" element={<Dashboard />} />
                      <Route path="/profile" element={<UserProfile />} />
                      <Route element={<ProtectedRoute requiredPermission="reports:read" />}>
                        <Route path="/reports" element={<Reports />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="bpa:access" />}>
                        <Route path="/bpa" element={<BpaPage />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredAnyPermission={RECEPTION_ACCESS_PERMISSIONS} />}>
                        <Route path="/reception" element={<Reception />} />
                        <Route path="/reception/queue" element={<WaitingList />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredAnyPermission={OCI_READ_PERMISSIONS} />}>
                        <Route path="/oci" element={<OciListPage />} />
                        <Route path="/oci/indicators" element={<OciIndicatorsPage />} />
                        <Route path="/oci/docs" element={<Navigate to="/docs/fluxo-oci" replace />} />
                        <Route path="/oci/:id" element={<OciEpisodeDetailPage />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredAnyPermission={OCI_WRITE_PERMISSIONS} />}>
                        <Route path="/oci/new" element={<CreateOciEpisodePage />} />
                        <Route path="/oci/:id/edit" element={<EditOciEpisodePage />} />
                      </Route>

                      <Route path="/docs" element={<DocsPage />} />
                      <Route path="/docs/:slug" element={<DocsPage />} />

                      <Route element={<ProtectedRoute requiredPermission="regulation-solicitor:read" />}>
                        <Route path="/regulation/solicitor" element={<SolicitorInbox />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="regulation-solicitor:write" />}>
                        <Route path="/regulation/solicitor/new" element={<CreateRegulationRequest />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="regulation-operator:read" />}>
                        <Route path="/regulation/inbox" element={<OperatorInbox />} />
                        <Route path="/regulation/waiting-list" element={<WaitingListPage />} />
                        <Route path="/regulation/auto-scheduling/rules" element={<AutoSchedulingRulesPage />} />
                        <Route path="/regulation/esus-import" element={<EsusImportPage />} />
                        <Route path="/regulation/requests/:id/change-procedure" element={<ChangeProcedurePage />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredAnyPermission={REGULATION_DETAILS_PERMISSIONS} />}>
                        <Route path="/regulation/requests/:id" element={<RequestDetailsPage />} />
                      </Route>

                      {/* Agendas & Escalas de Atendimento */}
                      <Route element={<ProtectedRoute requiredPermission="schedules:read" />}>
                        <Route path="/schedules" element={<SchedulesPage />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="schedules:write" />}>
                        <Route path="/schedules/new" element={<CreateOrEditSchedule />} />
                        <Route path="/schedules/:id/edit" element={<CreateOrEditSchedule />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="rooms:read" />}>
                        <Route path="/rooms" element={<RoomsList />} />
                      </Route>

                      {/* Admin Only Routes */}
                      <Route element={<ProtectedRoute requiredPermission="admin:access" />}>
                        <Route path="/users" element={<UsersList />} />
                        <Route path="/users/:id" element={<UserDetails />} />
                        <Route path="/users/create" element={<CreateOrEditUser />} />
                        <Route path="/users/:id/edit" element={<CreateOrEditUser />} />
                        <Route path="/medications" element={<MedicationsList />} />
                        <Route path="/municipalities" element={<MunicipalitiesPage />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="health-centers:read" />}>
                        <Route path="/health-centers" element={<HealthCentersList />} />
                        <Route path="/health-centers/:id" element={<HealthCenterDetails />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="health-centers:write" />}>
                        <Route path="/health-centers/create" element={<CreateOrEditHealthCenter />} />
                        <Route path="/health-centers/:id/edit" element={<CreateOrEditHealthCenter />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="doctors:read" />}>
                        <Route path="/doctors" element={<DoctorsList />} />
                        <Route path="/doctors/:id" element={<DoctorDetails />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="doctors:write" />}>
                        <Route path="/doctors/new" element={<CreateOrEditDoctor />} />
                        <Route path="/doctors/:id/edit" element={<CreateOrEditDoctor />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="procedure-groups:read" />}>
                        <Route path="/specialties" element={<SpecialtiesPage />} />
                        <Route path="/auxiliary-tables" element={<Navigate to="/specialties" replace />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="procedures:read" />}>
                        <Route path="/procedures" element={<ProceduresList />} />
                        <Route path="/procedures/:id" element={<ProcedureDetails />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="procedures:write" />}>
                        <Route path="/procedures/create" element={<CreateOrEditProcedure />} />
                        <Route path="/procedures/:id/edit" element={<CreateOrEditProcedure />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="patients:read" />}>
                        <Route path="/patients" element={<PatientsList />} />
                        <Route path="/patients/:id" element={<PatientDetails />} />
                      </Route>
                      <Route element={<ProtectedRoute requiredPermission="patients:write" />}>
                        <Route path="/patients/create" element={<CreatePatient />} />
                        <Route path="/patients/:id/edit" element={<EditPatient />} />
                      </Route>

                      <Route element={<ProtectedRoute requiredPermission="medical-records:read" />}>
                        <Route path="/medical-records" element={<Navigate to="/patients" replace />} />
                        <Route path="/medical-records/:id" element={<MedicalHistory />} />
                        <Route path="/medical-records/:id/new" element={<CreateRecord />} />
                      </Route>
                    </Route>
                  </Route>

                  {/* Fallback */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </SocketProvider>
          <Toaster position="top-right" richColors />
        </ConfirmProvider>
      </FontSizeProvider>
    </ThemeProvider>
  );
}

export default App;
