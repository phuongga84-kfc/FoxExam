import { preferences } from "../services/storage";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Moon, Sun, Monitor, Search, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { notice, session, useData } from "../services/api";
import type { Stats } from "../types";
import { State } from "./ui";
import { create } from "zustand";

const system = matchMedia("(prefers-color-scheme: dark)");
const theme = create(() => ({
  mode: preferences.getItem("fox-theme") || "system",
}));
function apply() {
  const { mode } = theme.getState();
  document.documentElement.classList.toggle(
    "dark",
    mode === "dark" || (mode === "system" && system.matches),
  );
}
system.addEventListener("change", apply);
theme.subscribe(apply);
apply();
export function Themes() {
  const { mode } = theme();
  return (
    <div className="segments" role="group" aria-label="Giao diện">
      {(
        [
          ["light", "Sáng", Sun],
          ["dark", "Tối", Moon],
          ["system", "Hệ thống", Monitor],
        ] as const
      ).map(([key, name, I]) => (
        <button
          type="button"
          key={key}
          aria-pressed={mode === key}
          onClick={() => {
            preferences.setItem("fox-theme", key);
            theme.setState({ mode: key });
          }}
        >
          <I size={16} />
          {name}
        </button>
      ))}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const error = notice((s) => (s.error ? s.text : ""));
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector("input")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="studio-dialog"
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="line">
          <h2>{title}</h2>
          <button aria-label="Đóng" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
export function useDelayed(value: string) {
  const [v, set] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => set(value), 250);
    return () => clearTimeout(t);
  }, [value]);
  return v;
}
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .trim();
export function Finder({
  pages,
  close,
}: {
  pages: string[][];
  close: () => void;
}) {
  const role = session((s) => s.user!.role);
  const [term, set] = useState("");
  const nav = useNavigate();
  const q = useData<Stats>("/statistics/" + role);
  const results = [
    ...pages,
    ...(role === "teacher" ? [["/app/exams/new", "Tạo bộ câu hỏi"]] : []),
    ...(q.data?.recentClasses || []).map((r) => [
      "/app/classes/" + r._id,
      "Lớp · " + r.name,
    ]),
    ...(q.data?.recentExams || []).map((r) => [
      "/app/exams/" + r._id,
      "Đề · " + r.title,
    ]),
  ].filter(([, name]) => normalize(name).includes(normalize(term)));
  return (
    <Dialog title="Tìm kiếm nhanh" close={close}>
      <label className="finder">
        <Search size={18} />
        <input
          autoFocus
          aria-label="Tìm kiếm"
          placeholder="Tìm trang, lớp hoặc đề gần đây…"
          value={term}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results.length) {
              nav(results[0][0]);
              close();
            }
          }}
        />
      </label>
      <State loading={q.isLoading} error={q.error} />
      <div className="matches">
        {results.map(([path, label]) => (
          <Link key={path} to={path} onClick={close}>
            {label}
          </Link>
        ))}
        {!results.length && <p>Không tìm thấy kết quả phù hợp.</p>}
      </div>
    </Dialog>
  );
}
export function Status({
  value,
  children,
}: {
  value?: string;
  children: ReactNode;
}) {
  return (
    <span className="tag" data-state={value}>
      {children}
    </span>
  );
}

export const activitySettings = create(() => ({
  enabled: preferences.getItem("fox-activity") !== "off",
}));
export function ActivityPreference() {
  const { enabled } = activitySettings();
  return (
    <section className="panel preferences">
      <div>
        <h2>Thông báo</h2>
        <small>Tùy chọn trên thiết bị này</small>
      </div>
      <label className="reveal">
        <input
          type="checkbox"
          checked={enabled}
          onChange={() => {
            preferences.setItem("fox-activity", enabled ? "off" : "on");
            activitySettings.setState({ enabled: !enabled });
          }}
        />
        Hiện chuông hoạt động trên thanh công cụ
      </label>
    </section>
  );
}
