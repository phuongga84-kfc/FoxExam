import { preferences } from "../services/storage";
import { activitySettings, Finder, Themes } from "../components/Workspace";
import { PanelLeft, ChevronRight, Layers3, SunMoon } from "lucide-react";
import { useLocation } from "react-router-dom";
import { Suspense, useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, Link } from "react-router-dom";
import {
  LayoutDashboard,
  BookOpen,
  Files,
  ClipboardCheck,
  ChartColumn,
  Settings,
  Search,
  Bell,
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
  ["/app/exams", "Bộ câu hỏi", Files],
  ["/app/results", "Kết quả luyện tập", ClipboardCheck],
  ["/app/statistics", "Thống kê", ChartColumn],
  ["/app/history", "Lịch sử học tập", BookOpen],
  ["/app/analytics", "Phân tích học tập", ChartColumn],
  ["/app/account", "Tài khoản", Settings],
] as const;
export function Guard() {
  const u = session((s) => s.user);
  return u?.role === "teacher" ? <Outlet /> : <Navigate to="/app" replace />;
}
export function Shell() {
  const enabled = activitySettings((s) => s.enabled);
  const { user, ready } = session(),
    signedOut = useRef(false),
    [mobile, setMobile] = useState(false),
    [finder, showFinder] = useState(false),
    [compact, fold] = useState(preferences.getItem("fox-fold") === "1"),
    [themes, showThemes] = useState(false),
    pathname = useLocation().pathname.replace(/\/$/, ""),
    [alerts, setAlerts] = useState(false);
  const [accountMenu, setAccountMenu] = useState<"hover" | "click" | null>(
    null,
  );
  const accountRoot = useRef<HTMLDivElement>(null);
  const avatar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      if (!accountRoot.current?.contains(event.target as Node))
        setAccountMenu(null);
    }
    function dismissEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (accountRoot.current?.contains(document.activeElement))
        avatar.current?.focus();
      setAccountMenu(null);
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, []);
  const side = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobile(false);
        setAlerts(false);
        showThemes(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMobile(false);
        showFinder(true);
      }
    };
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".tools")) {
        setAlerts(false);
        showThemes(false);
      }
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("pointerdown", outside);
    };
  }, []);
  useEffect(() => {
    if (!mobile) return;
    side.current?.querySelector("button")?.focus();
    const resize = () => {
      if (innerWidth >= 1024) setMobile(false);
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      trigger.current?.focus();
    };
  }, [mobile]);
  useEffect(() => {
    setAlerts(false);
    showThemes(false);
    setMobile(false);
  }, [pathname]);
  const q = useData<Stats>(
    "/statistics/" + user?.role,
    !!user && enabled && alerts,
  );
  if (!ready) return <State loading />;
  if (!user)
    return <Navigate to={signedOut.current ? "/" : "/login"} replace />;
  const items = links.filter((l) =>
    user.role === "teacher"
      ? !["/app/history", "/app/analytics"].includes(l[0])
      : !["/app/statistics"].includes(l[0]),
  );
  const current = items.find(
    ([path]) =>
      pathname === path || (path !== "/app" && pathname.startsWith(path + "/")),
  );
  return (
    <div className={"shell " + (compact ? "folded" : "")}>
      {finder && (
        <Finder
          close={() => showFinder(false)}
          pages={items.map(([p, l]) => [p, l])}
        />
      )}
      {mobile && <div className="veil" onClick={() => setMobile(false)} />}
      <aside ref={side} className={"side " + (mobile ? "visible" : "")}>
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
        <nav aria-label="Điều hướng chính">
          {items.map(([path, label, Icon]) => (
            <NavLink
              end={path === "/app"}
              className={({ isActive }) =>
                isActive || pathname === path ? "active" : ""
              }
              key={path}
              title={label}
              aria-label={label}
              to={path}
              onClick={() => setMobile(false)}
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <footer>
          <Layers3 size={21} />
          <span>FoxLabs</span>
        </footer>
      </aside>
      <div className="workspace" inert={mobile}>
        <header className="toolbar">
          <button
            className="mobile"
            ref={trigger}
            aria-label="Mở menu"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <button
            className="fold"
            aria-label={compact ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            onClick={() => {
              fold(!compact);
              preferences.setItem("fox-fold", compact ? "0" : "1");
            }}
          >
            <PanelLeft size={19} />
          </button>
          <nav aria-label="Đường dẫn" className="crumb">
            <Link to="/app">FoxExam</Link>
            <ChevronRight size={14} />
            {current && <Link to={current[0]}>{current[1]}</Link>}
            {current && pathname !== current[0] && (
              <>
                {" "}
                /{" "}
                {pathname.endsWith("/new")
                  ? "Tạo mới"
                  : pathname.endsWith("/edit")
                    ? "Chỉnh sửa"
                    : "Chi tiết"}
              </>
            )}
          </nav>
          <button
            className="lookup"
            aria-label="Tìm kiếm… Ctrl K"
            onClick={() => showFinder(true)}
          >
            <Search size={17} />
            <span>Tìm kiếm…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="actions">
            <div className="relative tools">
              <button
                aria-label="Chuyển giao diện sáng tối"
                aria-expanded={themes}
                onClick={() => {
                  showThemes(!themes);
                  setAlerts(false);
                }}
              >
                <SunMoon size={20} />
              </button>
              {themes && (
                <div className="popover right">
                  <Themes />
                </div>
              )}
            </div>
            {enabled && (
              <div className="relative tools">
                <button
                  aria-expanded={alerts}
                  aria-label="Thông báo hoạt động"
                  onClick={() => {
                    showThemes(false);
                    setAlerts(!alerts);
                  }}
                >
                  <Bell size={17} />
                </button>
                {alerts && (
                  <div className="popover right">
                    <h3>Hoạt động gần đây</h3>
                    <State loading={q.isLoading} error={q.error} />
                    {q.data?.activity.map((a) => (
                      <p key={a._id}>
                        {a.name} · {a.title} ·{" "}
                        {a.status === "active"
                          ? "Đang luyện tập"
                          : labels[a.status!]}
                      </p>
                    ))}
                    {q.data && !q.data.activity.length && (
                      <Empty>Chưa có hoạt động.</Empty>
                    )}
                  </div>
                )}
              </div>
            )}
            <div
              ref={accountRoot}
              className="relative"
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") {
                  showThemes(false);
                  setAlerts(false);
                  setAccountMenu((current) => current ?? "hover");
                }
              }}
              onPointerLeave={() => {
                if (!accountRoot.current?.contains(document.activeElement))
                  setAccountMenu((current) =>
                    current === "hover" ? null : current,
                  );
              }}
              onBlur={(event) => {
                if (
                  event.relatedTarget &&
                  !event.currentTarget.contains(event.relatedTarget)
                )
                  setAccountMenu(null);
              }}
            >
              <button
                ref={avatar}
                className="avatar"
                aria-label="Menu tài khoản"
                aria-expanded={!!accountMenu}
                aria-controls={accountMenu ? "account-actions" : undefined}
                onClick={() => {
                  setAlerts(false);
                  setAccountMenu((current) =>
                    current === "click" ? null : "click",
                  );
                }}
              >
                <span
                  aria-hidden
                  className="account-initial"
                  data-letter={user.fullName.split(" ").at(-1)?.charAt(0)}
                />
              </button>
              {accountMenu && (
                <div
                  id="account-actions"
                  className="popover right account-actions"
                >
                  <Link to="/app/account" onClick={() => setAccountMenu(null)}>
                    <Settings size={16} /> Cài đặt
                  </Link>
                  <button
                    onClick={() => {
                      setAccountMenu(null);
                      task(async () => {
                        await api.post("/auth/logout");
                        signedOut.current = true;
                        reset();
                      }, "Đã đăng xuất");
                    }}
                  >
                    <LogOut size={16} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content" key={pathname}>
          <Suspense fallback={<State loading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
