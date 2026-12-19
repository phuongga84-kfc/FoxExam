import { ConsentGate } from "./legal/Consent";

import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
  Link,
  Navigate,
  Outlet,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { cache, refresh, session } from "./services/api";
import { Toast, State } from "./components/ui";
import { Shell, Guard } from "./layouts/Shell";
const LegalPage = lazy(() => import("./legal/LegalPage"));
const Landing = lazy(() =>
  import("./pages/Public").then((m) => ({ default: m.Landing })),
);
const Auth = lazy(() =>
  import("./pages/Public").then((m) => ({ default: m.Auth })),
);
const Join = lazy(() =>
  import("./pages/Public").then((m) => ({ default: m.Join })),
);
const History = lazy(() =>
  import("./pages/Learning").then((m) => ({ default: m.History })),
);
const Analytics = lazy(() =>
  import("./pages/Learning").then((m) => ({ default: m.Analytics })),
);
const Notebook = lazy(() =>
  import("./pages/Learning").then((m) => ({ default: m.Notebook })),
);
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Classes = lazy(() =>
  import("./pages/Catalog").then((m) => ({ default: m.Classes })),
);
const ClassDetail = lazy(() =>
  import("./pages/Catalog").then((m) => ({ default: m.ClassDetail })),
);
const Exams = lazy(() =>
  import("./pages/Catalog").then((m) => ({ default: m.Exams })),
);
const ExamDetail = lazy(() =>
  import("./pages/Catalog").then((m) => ({ default: m.ExamDetail })),
);
const Editor = lazy(() =>
  import("./pages/Editor").then((m) => ({ default: m.Editor })),
);
const AttemptPage = lazy(() =>
  import("./pages/Attempt").then((m) => ({ default: m.AttemptPage })),
);
const ResultPage = lazy(() =>
  import("./pages/Attempt").then((m) => ({ default: m.ResultPage })),
);
const Results = lazy(() =>
  import("./pages/Account").then((m) => ({ default: m.Results })),
);
const Account = lazy(() =>
  import("./pages/Profile").then((m) => ({ default: m.Account })),
);
const Verify = lazy(() =>
  import("./pages/Profile").then((m) => ({ default: m.Verify })),
);
const ForgotPassword = lazy(() =>
  import("./pages/Profile").then((m) => ({ default: m.ForgotPassword })),
);
import "./styles.css";
import "./workspace.css";
import "./phase2.css";
function Startup() {
  const ready = session((state) => state.ready);
  const [failed, setFailed] = useState(false);
  const legalPage = /^\/(privacy|terms)\/?$/.test(location.pathname);
  useEffect(() => {
    if (!ready && !legalPage && !failed)
      void refresh().catch(() => setFailed(true));
  }, [ready, legalPage, failed]);
  if (ready || legalPage) return <RouterProvider router={router} />;
  return (
    <main className="standalone">
      {failed ? (
        <section className="panel">
          <p role="alert">
            Chưa thể kiểm tra phiên đăng nhập. Vui lòng kiểm tra kết nối.
          </p>
          <button className="primary" onClick={() => setFailed(false)}>
            Thử lại
          </button>
        </section>
      ) : (
        <p role="status">Đang kiểm tra phiên đăng nhập…</p>
      )}
    </main>
  );
}
function Home() {
  const user = session((s) => s.user);
  return user ? <Navigate to="/app" replace /> : <Landing />;
}
const StudentDashboard = lazy(() => import("./pages/Smart"));
function LegacySmart() {
  return (
    <Navigate replace to={{ pathname: "/app", search: location.search }} />
  );
}
function Overview() {
  return session((s) => s.user?.role) === "student" ? (
    <StudentDashboard />
  ) : (
    <Dashboard />
  );
}
function StudentGuard() {
  return session((s) => s.user?.role) === "student" ? (
    <Outlet />
  ) : (
    <Navigate to="/app" replace />
  );
}
const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Auth key="login" />} />
      <Route path="/register" element={<Auth key="register" registering />} />
      <Route path="/verify-email" element={<Verify />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/attempt/:id" element={<AttemptPage />} />
      <Route path="/terms" element={<LegalPage kind="terms" />} />
      <Route path="/privacy" element={<LegalPage kind="privacy" />} />
      <Route element={<ConsentGate />}>
        <Route path="/join/:code?" element={<Join />} />
        <Route path="/result/:id" element={<ResultPage />} />
        <Route path="/app" element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="classes" element={<Classes />} />
          <Route path="classes/:id" element={<ClassDetail />} />
          <Route path="exam" element={<Navigate to="/app/exams" replace />} />
          <Route path="exams" element={<Exams />} />
          <Route path="exams/:id" element={<ExamDetail />} />
          <Route path="results" element={<Results />} />
          <Route element={<StudentGuard />}>
            <Route path="smart" element={<LegacySmart />} />
            <Route path="history" element={<History />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="bookmarks" element={<Notebook />} />
          </Route>
          <Route path="account" element={<Account />} />
          <Route element={<Guard />}>
            <Route path="exams/new" element={<Editor />} />
            <Route path="exams/:id/edit" element={<Editor />} />
            <Route path="statistics" element={<Dashboard stats />} />
          </Route>
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <main className="standalone">
            <h1>Không tìm thấy trang</h1>
            <Link to="/">Về trang chủ</Link>
          </main>
        }
      />
    </>,
  ),
);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <Suspense fallback={<State loading />}>
      <Startup />
    </Suspense>
    <Toast />
  </QueryClientProvider>,
);
