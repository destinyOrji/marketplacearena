/**
import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from './components/DashboardLayout';
import SubscriptionGuard from './components/SubscriptionGuard';
import FeatureGuard from './components/FeatureGuard';

// ─── Lazy-loaded pages ────────────────────────────────────────────────────────
const DashboardHome        = lazy(() => import('./pages/DashboardHome'));
const ProfileOnboarding    = lazy(() => import('./pages/ProfileOnboarding'));
const MyServices           = lazy(() => import('./pages/MyServices'));
const BrowseJobs           = lazy(() => import('./pages/BrowseJobs'));
const MyApplications       = lazy(() => import('./pages/MyApplications'));
const ApprovedJobs         = lazy(() => import('./pages/ApprovedJobs'));
const Appointments         = lazy(() => import('./pages/Appointments'));
const ScheduleAvailability = lazy(() => import('./pages/ScheduleAvailability'));
const PaymentsEarnings     = lazy(() => import('./pages/PaymentsEarnings'));
const Analytics            = lazy(() => import('./pages/Analytics'));
const Settings             = lazy(() => import('./pages/Settings'));
const Notifications        = lazy(() => import('./pages/Notifications'));
const PatientRecords       = lazy(() => import('./pages/PatientRecords'));
const VideoCall            = lazy(() => import('./pages/VideoCall'));
const Subscription         = lazy(() => import('./pages/Subscription'));

const LoadingFallback = () => (
  <div className="flex items-center justify-center h-screen bg-gray-50">
    <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent" />
  </div>
);

// ─── Wrappers ─────────────────────────────────────────────────────────────────
const Gated: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <SubscriptionGuard>{children}</SubscriptionGuard>
);

// Feature-gated: requires subscription AND the specific feature flag
const Feat: React.FC<{ feature: string; name: string; children: React.ReactNode }> = ({ feature, name, children }) => (
  <SubscriptionGuard>
    <FeatureGuard feature={feature} featureName={name}>
      {children}
    </FeatureGuard>
  </SubscriptionGuard>
);

const ProfessionalRoutes: React.FC = () => {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route path="/" element={<Navigate to="/professional/dashboard" replace />} />

        <Route element={<DashboardLayout />}>
          {/* ── Always accessible ── */}
          <Route path="/dashboard"     element={<DashboardHome />} />
          <Route path="/profile"       element={<ProfileOnboarding />} />
          <Route path="/settings"      element={<Settings />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/subscription"  element={<Subscription />} />

          {/* ── Feature-gated routes ── */}
          <Route path="/services"        element={<Feat feature="canCreateService"      name="My Services">       <MyServices />           </Feat>} />
          <Route path="/jobs"            element={<Feat feature="canApplyForJobs"       name="Browse Jobs">       <BrowseJobs />           </Feat>} />
          <Route path="/applications"    element={<Feat feature="canApplyForJobs"       name="My Applications">   <MyApplications />       </Feat>} />
          <Route path="/approved-jobs"   element={<Feat feature="canApplyForJobs"       name="Approved Jobs">     <ApprovedJobs />         </Feat>} />
          <Route path="/appointments"    element={<Feat feature="canAcceptAppointments" name="Appointments">      <Appointments />         </Feat>} />
          <Route path="/schedule"        element={<Feat feature="canManageSchedule"     name="Schedule">          <ScheduleAvailability /> </Feat>} />
          <Route path="/payments"        element={<Feat feature="canReceivePayments"    name="Payments & Earnings"><PaymentsEarnings />    </Feat>} />
          <Route path="/analytics"       element={<Feat feature="canViewAnalytics"      name="Analytics">         <Analytics />            </Feat>} />
          <Route path="/patient-records" element={<Feat feature="canViewPatientRecords" name="Patient Records">   <PatientRecords />       </Feat>} />
        </Route>

        {/* Video call is full-screen — outside DashboardLayout */}
        <Route path="/video-call/:appointmentId"
          element={<Feat feature="canVideoCall" name="Video Call"><VideoCall /></Feat>} />

        <Route path="*" element={<Navigate to="/professional/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};
