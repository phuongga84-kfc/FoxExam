import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
  Link,
  Navigate,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { cache, refresh, session } from "./services/api";
import { Toast, State } from "./components/ui";
import { Shell, Guard } from "./layouts/Shell";
const Landing = lazy(() =>
  import("./pages/Public").then((m) => ({ default: m.Landing })),
);
const Auth = lazy(() =>
  import("./pages/Public").then((m) => ({ default: m.Auth })),
);
const Join = lazy(() =>
  import("./pages/Public").then((m) => ({ default: m.Join })),
);
import { Dashboard } from "./pages/Dashboard";
import { Classes, ClassDetail, Exams, ExamDetail } from "./pages/Catalog";
const Editor = lazy(() =>
  import("./pages/Editor").then((m) => ({ default: m.Editor })),
);
import { AttemptPage, ResultPage } from "./pages/Attempt";
import { Results } from "./pages/Account";
import { Account, Verify, ForgotPassword } from "./pages/Profile";
import "./styles.css";
document.documentElement.classList.toggle(
  "dark",
  localStorage.getItem("fox-theme") === "dark",
);
await refresh().catch(() => {});
function Home() {
  const user = session((s) => s.user);
  return user ? <Navigate to="/app" replace /> : <Landing />;
}
const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Auth key="login" />} />
      <Route path="/register" element={<Auth key="register" registering />} />
      <Route path="/verify-email" element={<Verify />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/join/:code?" element={<Join />} />
      <Route path="/attempt/:id" element={<AttemptPage />} />
      <Route path="/result/:id" element={<ResultPage />} />
      <Route path="/app" element={<Shell />}>
        <Route index element={<Dashboard />} />
        <Route path="classes" element={<Classes />} />
        <Route path="classes/:id" element={<ClassDetail />} />
        <Route path="exam" element={<Navigate to="/app/exams" replace />} />
        <Route path="exams" element={<Exams />} />
        <Route path="exams/:id" element={<ExamDetail />} />
        <Route path="results" element={<Results />} />
        <Route path="account" element={<Account />} />
        <Route element={<Guard />}>
          <Route path="exams/new" element={<Editor />} />
          <Route path="exams/:id/edit" element={<Editor />} />
          <Route path="statistics" element={<Dashboard stats />} />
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
      <RouterProvider router={router} />
    </Suspense>
    <Toast />
  </QueryClientProvider>,
);
