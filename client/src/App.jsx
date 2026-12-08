import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PaymentProvider } from './context/PaymentContext';
import PublicLayout from './components/layout/PublicLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import ErrorBoundary from './components/layout/ErrorBoundary';
import { RequireRole, GuestOnly, FullScreenLoader } from './components/layout/Guards';
import { PageSkeleton } from './components/ui';
import { useApi } from './hooks/useApi';
import Home from './pages/public/Home';

// '/fit-core' on GitHub Pages, root everywhere else.
const ROUTER_BASE = import.meta.env.BASE_URL === '/' ? undefined : import.meta.env.BASE_URL.slice(0, -1);

// Code-split every area so visitors never download dashboards and vice versa.
const lz = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const pub = () => import('./pages/public/Explore');
const info = () => import('./pages/public/Info');
const auth = () => import('./pages/public/Auth');
const guestPage = () => import('./pages/public/Guest');
const sa = () => import('./pages/super/SuperPages');
const ad = () => import('./pages/admin/AdminCore');
const ao = () => import('./pages/admin/AdminOps');
const tr = () => import('./pages/trainer/TrainerPages');
const tw = () => import('./pages/trainer/WorkoutBuilder');
const mb = () => import('./pages/member/MemberPages');
const mb2 = () => import('./pages/member/MemberMore');
const shared = () => import('./components/shared/Shared');

const P = {
  Gyms: lz(pub, 'Gyms'), GymDetail: lz(pub, 'GymDetail'), Trainers: lz(pub, 'Trainers'), TrainerDetail: lz(pub, 'TrainerDetail'), Classes: lz(pub, 'Classes'),
  About: lz(info, 'About'), Pricing: lz(info, 'Pricing'), Contact: lz(info, 'Contact'), NotFound: lz(info, 'NotFound'),
  Login: lz(auth, 'Login'), Register: lz(auth, 'Register'), ForgotPassword: lz(auth, 'ForgotPassword'), ResetPassword: lz(auth, 'ResetPassword'), AcceptInvite: lz(auth, 'AcceptInvite'), Guest: lz(guestPage, 'Guest'),
  Messages: lz(shared, 'MessagesPage'), Notifications: lz(shared, 'NotificationsPage'), Support: lz(shared, 'SupportPage'),
};
const SA = Object.fromEntries(['Dashboard', 'Gyms', 'Users', 'Trainers', 'Subscriptions', 'Payments', 'Analytics', 'Settings', 'AuditLogs'].map((n) => [n, lz(sa, n)]));
const AD = { Onboarding: lz(ad, 'Onboarding'), Dashboard: lz(ad, 'Dashboard'), Members: lz(ad, 'Members'), Trainers: lz(ad, 'Trainers'), ...Object.fromEntries(['Classes', 'Memberships', 'Bookings', 'Attendance', 'Payments', 'Expenses', 'Reports', 'Branches', 'Settings'].map((n) => [n, lz(ao, n)])) };
const TR = { ...Object.fromEntries(['Dashboard', 'Profile', 'Classes', 'Schedule', 'Members', 'Exercises', 'Nutrition', 'Progress', 'Earnings'].map((n) => [n, lz(tr, n)])), Workouts: lz(tw, 'Workouts') };
const MB = { ...Object.fromEntries(['Dashboard', 'FindTrainers', 'Classes', 'Bookings', 'Workouts'].map((n) => [n, lz(mb, n)])), ...Object.fromEntries(['Nutrition', 'Progress', 'Membership', 'Payments', 'Attendance', 'Profile'].map((n) => [n, lz(mb2, n)])) };

function Lazy({ children, dark }) {
  return <Suspense fallback={dark ? <div className="min-h-screen bg-ink" /> : <PageSkeleton />}>{children}</Suspense>;
}

// Gym owners must finish onboarding (create gym → approval → plan) before using the dashboard.
function AdminGate({ children }) {
  const { pathname } = useLocation();
  const { data, loading } = useApi('/admin/onboarding', { p: pathname === '/admin/onboarding' ? 1 : 0 });
  if (loading) return <PageSkeleton />;
  const free = ['/admin/onboarding', '/admin/settings', '/admin/support'].some((p) => pathname.startsWith(p));
  if (data && data.step !== 'DONE' && !free) return <Navigate to="/admin/onboarding" replace />;
  return children;
}

function TrainerBanner() {
  const { user } = useAuth();
  if (user?.trainerProfile?.status === 'ACTIVE') return null;
  return <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-center text-sm text-amber-800">Your trainer profile is awaiting approval from your gym admin. Complete your profile in the meantime.</div>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter basename={ROUTER_BASE}>
        <ToastProvider>
          <AuthProvider>
            <PaymentProvider>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route index element={<Home />} />
                  <Route path="about" element={<Lazy dark><P.About /></Lazy>} />
                  <Route path="gyms" element={<Lazy dark><P.Gyms /></Lazy>} />
                  <Route path="gyms/:slug" element={<Lazy dark><P.GymDetail /></Lazy>} />
                  <Route path="trainers" element={<Lazy dark><P.Trainers /></Lazy>} />
                  <Route path="trainers/:id" element={<Lazy dark><P.TrainerDetail /></Lazy>} />
                  <Route path="classes" element={<Lazy dark><P.Classes /></Lazy>} />
                  <Route path="pricing" element={<Lazy dark><P.Pricing /></Lazy>} />
                  <Route path="contact" element={<Lazy dark><P.Contact /></Lazy>} />
                  <Route path="guest" element={<GuestOnly><Lazy dark><P.Guest /></Lazy></GuestOnly>} />
                  <Route path="*" element={<Lazy dark><P.NotFound /></Lazy>} />
                </Route>
                <Route path="login" element={<GuestOnly><Lazy dark><P.Login /></Lazy></GuestOnly>} />
                <Route path="register" element={<GuestOnly><Lazy dark><P.Register /></Lazy></GuestOnly>} />
                <Route path="forgot-password" element={<Lazy dark><P.ForgotPassword /></Lazy>} />
                <Route path="reset-password" element={<Lazy dark><P.ResetPassword /></Lazy>} />
                <Route path="accept-invite" element={<GuestOnly><Lazy dark><P.AcceptInvite /></Lazy></GuestOnly>} />

                <Route path="super-admin" element={<RequireRole role="SUPER_ADMIN"><DashboardLayout /></RequireRole>}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<Lazy><SA.Dashboard /></Lazy>} />
                  <Route path="gyms" element={<Lazy><SA.Gyms /></Lazy>} />
                  <Route path="users" element={<Lazy><SA.Users /></Lazy>} />
                  <Route path="trainers" element={<Lazy><SA.Trainers /></Lazy>} />
                  <Route path="subscriptions" element={<Lazy><SA.Subscriptions /></Lazy>} />
                  <Route path="payments" element={<Lazy><SA.Payments /></Lazy>} />
                  <Route path="analytics" element={<Lazy><SA.Analytics /></Lazy>} />
                  <Route path="settings" element={<Lazy><SA.Settings /></Lazy>} />
                  <Route path="audit-logs" element={<Lazy><SA.AuditLogs /></Lazy>} />
                  <Route path="support" element={<Navigate to="/super-admin/settings?tab=support" replace />} />
                </Route>

                <Route path="admin" element={<RequireRole role="GYM_ADMIN"><DashboardLayout /></RequireRole>}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="onboarding" element={<Lazy><AD.Onboarding /></Lazy>} />
                  {[['dashboard', AD.Dashboard], ['members', AD.Members], ['trainers', AD.Trainers], ['classes', AD.Classes], ['memberships', AD.Memberships], ['bookings', AD.Bookings], ['attendance', AD.Attendance], ['payments', AD.Payments], ['expenses', AD.Expenses], ['reports', AD.Reports], ['branches', AD.Branches], ['settings', AD.Settings], ['messages', P.Messages], ['support', P.Support]].map(([path, C]) => (
                    <Route key={path} path={path} element={<AdminGate><Lazy><C /></Lazy></AdminGate>} />
                  ))}
                </Route>

                <Route path="trainer" element={<RequireRole role="TRAINER"><DashboardLayout banner={<TrainerBanner />} /></RequireRole>}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  {[['dashboard', TR.Dashboard], ['profile', TR.Profile], ['classes', TR.Classes], ['schedule', TR.Schedule], ['members', TR.Members], ['workouts', TR.Workouts], ['exercises', TR.Exercises], ['nutrition', TR.Nutrition], ['progress', TR.Progress], ['earnings', TR.Earnings], ['messages', P.Messages], ['notifications', P.Notifications], ['support', P.Support]].map(([path, C]) => (
                    <Route key={path} path={path} element={<Lazy><C /></Lazy>} />
                  ))}
                </Route>

                <Route path="member" element={<RequireRole role="MEMBER"><DashboardLayout /></RequireRole>}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  {[['dashboard', MB.Dashboard], ['find-trainers', MB.FindTrainers], ['classes', MB.Classes], ['bookings', MB.Bookings], ['workouts', MB.Workouts], ['nutrition', MB.Nutrition], ['progress', MB.Progress], ['membership', MB.Membership], ['payments', MB.Payments], ['attendance', MB.Attendance], ['profile', MB.Profile], ['messages', P.Messages], ['notifications', P.Notifications], ['support', P.Support]].map(([path, C]) => (
                    <Route key={path} path={path} element={<Lazy><C /></Lazy>} />
                  ))}
                </Route>
              </Routes>
            </PaymentProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export { FullScreenLoader };
