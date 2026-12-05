import { useState } from "react";
import { Navigate, NavLink, Outlet, Link, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  BookOpen,
  Files,
  ClipboardCheck,
  ChartColumn,
  Settings,
  Search,
  Bell,
  Moon,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { Logo, State, labels, Empty } from "../components/ui";
import { api, session, reset, task, useData } from "../services/api";
import type { Stats } from "../types";
const links = [
  ["/app", "Tổng quan", LayoutDashboard],
  ["/app/classes", "Lớp học", BookOpen],
  ["/app/exams", "Đề thi", Files],
  ["/app/results", "Kết quả thi", ClipboardCheck],
  ["/app/statistics", "Thống kê", ChartColumn],
  ["/app/account", "Tài khoản", Settings],
] as const;
export function Guard() {
  const u = session((s) => s.user);
  return u?.role === "teacher" ? <Outlet /> : <Navigate to="/app" replace />;
}
export function Shell() {
  const { user, ready } = session(),
    nav = useNavigate(),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(""),
    [alerts, setAlerts] = useState(false);
  const q = useData<Stats>("/statistics/" + user?.role, !!user && alerts);
  if (!ready) return <State loading />;
  if (!user) return <Navigate to="/login" replace />;
  const items = links.filter(
    (l) => l[1] !== "Thống kê" || user.role === "teacher",
  );
  return (
    <div className="shell">
      <aside className={"side " + (mobile ? "visible" : "")}>
        <div className="line">
          <Logo />
          <button
            className="mobile"
            onClick={() => setMobile(false)}
            aria-label="Đóng menu"
          >
            <X />
          </button>
        </div>
        <small>KHÔNG GIAN {labels[user.role].toUpperCase()}</small>
        <nav>
          {items.map(([path, label, Icon]) => (
            <NavLink
              end={path === "/app"}
              key={path}
              to={path}
              onClick={() => setMobile(false)}
            >
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
        <footer>
          <small>FOX LABS</small>
          <button
            onClick={() =>
              task(async () => {
                await api.post("/auth/logout");
                reset();
                nav("/");
              }, "Đã đăng xuất")
            }
          >
            <LogOut size={16} />
            Đăng xuất
          </button>
        </footer>
      </aside>
      <div className="workspace">
        <header className="toolbar">
          <button
            className="mobile"
            aria-label="Mở menu"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <div className="search">
            <Search size={16} />
            <input
              placeholder="Tìm trang chức năng…"
              aria-label="Tìm trang chức năng"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <div className="popover">
                {items
                  .filter((i) =>
                    i[1]
                      .toLocaleLowerCase("vi")
                      .includes(search.toLocaleLowerCase("vi")),
                  )
                  .map(([p, l]) => (
                    <Link key={p} to={p} onClick={() => setSearch("")}>
                      {l}
                    </Link>
                  ))}
                {!items.some((i) =>
                  i[1].toLowerCase().includes(search.toLowerCase()),
                ) && "Không tìm thấy trang"}
              </div>
            )}
          </div>
          <div className="actions">
            <button
              aria-label="Chuyển giao diện sáng tối"
              onClick={() => {
                const dark = document.documentElement.classList.toggle("dark");
                localStorage.setItem("fox-theme", dark ? "dark" : "light");
              }}
            >
              <Moon size={17} />
            </button>
            <div className="relative">
              <button
                aria-label="Thông báo hoạt động"
                onClick={() => setAlerts(!alerts)}
              >
                <Bell size={17} />
              </button>
              {alerts && (
                <div className="popover right">
                  <h3>Hoạt động gần đây</h3>
                  <State loading={q.isLoading} error={q.error} />
                  {q.data?.activity.map((a) => (
                    <p key={a._id}>
                      {a.title} · {labels[a.status!]}
                    </p>
                  ))}
                  {q.data && !q.data.activity.length && (
                    <Empty>Chưa có hoạt động.</Empty>
                  )}
                </div>
              )}
            </div>
            <Link
              to="/app/account"
              aria-label="Hồ sơ cá nhân"
              className="avatar"
            >
              {user.fullName.split(" ").at(-1)?.charAt(0)}
            </Link>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
