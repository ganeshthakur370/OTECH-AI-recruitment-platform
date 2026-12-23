import { Suspense, lazy, useEffect, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { useAuthStore } from "@/lib/authStore";
import UnsavedChangesGuard from "@/components/UnsavedChangesGuard";

const Splash = lazy(() => import("@/features/splash/Splash"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const JobsPage = lazy(() => import("@/pages/JobsPage"));
const JobDetailPage = lazy(() => import("@/pages/JobDetailPage"));
const CandidatesPage = lazy(() => import("@/pages/CandidatesPage"));
const CandidateDetailPage = lazy(() => import("@/pages/CandidateDetailPage"));
const AIRecruiterPage = lazy(() => import("@/pages/AIRecruiterPage"));
const InterviewsPage = lazy(() => import("@/pages/InterviewsPage"));
const JobPublishingPage = lazy(() => import("@/pages/JobPublishingPage"));
const AnalyticsPage = lazy(() => import("@/pages/AnalyticsPage"));
const NotificationsPage = lazy(() => import("@/pages/NotificationsPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const ResumeIntelligencePage = lazy(
  () => import("@/pages/ResumeIntelligencePage"),
);
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const ShortcutsPage = lazy(() => import("@/pages/ShortcutsPage"));

function LoadingScreen() {
  return (
    <div
      className="min-h-screen grid place-items-center bg-white"
      role="status"
      aria-label="Loading workspace"
    >
      <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

export default function App() {
  const { user, initialized, initialize } = useAuthStore();
  const [showSplash, setShowSplash] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    void initialize();
  }, [initialize]);
  useEffect(() => {
    if (initialized && !user && !sessionStorage.getItem("otech_splash"))
      setShowSplash(true);
  }, [initialized, user, location.pathname]);

  useEffect(() => {
    if (user && showSplash) setShowSplash(false);
  }, [user, showSplash]);

  if (!initialized) return <LoadingScreen />;
  if (showSplash && !user) {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <Splash
          onDone={() => {
            sessionStorage.setItem("otech_splash", "1");
            setShowSplash(false);
            navigate("/login", { replace: true });
          }}
        />
      </Suspense>
    );
  }

  return (
    <>
      <UnsavedChangesGuard />
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route
            path="/login"
            element={!user ? <LoginPage /> : <Navigate to="/" replace />}
          />
          <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
            <Route index element={<DashboardPage />} />
            <Route path="ai-recruiter" element={<AIRecruiterPage />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="jobs/:id" element={<JobDetailPage />} />
            <Route path="candidates" element={<CandidatesPage />} />
            <Route path="candidates/:id" element={<CandidateDetailPage />} />
            <Route
              path="resume-intelligence"
              element={<ResumeIntelligencePage />}
            />
            <Route path="interviews" element={<InterviewsPage />} />
            <Route path="job-publishing" element={<JobPublishingPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="shortcuts" element={<ShortcutsPage />} />
          </Route>
          <Route
            path="*"
            element={<Navigate to={user ? "/" : "/login"} replace />}
          />
        </Routes>
      </Suspense>
    </>
  );
}
