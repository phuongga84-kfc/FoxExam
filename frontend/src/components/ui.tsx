import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Layers, ChevronLeft, ChevronRight } from "lucide-react";
import { message, notice } from "../services/api";
export function Logo() {
  return (
    <Link to="/" className="brand">
      <svg viewBox="0 0 40 40" width="35" height="35" aria-hidden="true">
        <path fill="var(--brand)" d="M2 4l13 6h10l13-6-4 24-14 9L6 28z" />
        <path fill="#fff" d="m6 14 12 10-5 3zm28 0L22 24l5 3z" />
        <path fill="#1f2937" d="m16 29 4 5 4-5z" />
      </svg>
      Fox<span>Exam</span>
    </Link>
  );
}
export function Toast() {
  const { text, error } = notice();
  return (
    <div
      role={error && text ? "alert" : "status"}
      className={text ? "toast" + (error ? " toast-error" : "") : ""}
    >
      {text}
    </div>
  );
}
export function State({
  loading,
  error,
  retry,
}: {
  loading?: boolean;
  error?: unknown;
  retry?: () => void;
}) {
  if (loading) return <div aria-label="Đang tải" className="skeleton" />;
  if (error)
    return (
      <section role="alert" className="panel">
        {message(error)} {retry && <button onClick={retry}>Thử lại</button>}
      </section>
    );
  return null;
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Layers size={22} />
      <span>{children}</span>
    </div>
  );
}
export function Head({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="pagehead">
      <div>
        {eyebrow && <small>{eyebrow}</small>}
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  );
}
export const labels: Record<string, string> = {
  active: "Đang hoạt động",
  locked: "Đã khóa",
  draft: "Bản nháp",
  published: "Đã xuất bản",
  ongoing: "Đang diễn ra",
  ended: "Đã kết thúc",
  trashed:"Trong thùng rác",
  archived: "Đã lưu trữ",
  submitted: "Đã nộp",
  teacher: "Giáo viên",
  student: "Học sinh",
};
export const date = (s?: string | null) =>
  s ? new Date(s).toLocaleString("vi-VN") : "—";
export function Pager({
  page,
  total,
  set,
}: {
  page: number;
  total: number;
  set: (p: number) => void;
}) {
  return total > 20 ? (
    <footer className="actions">
      <button
        disabled={page === 1}
        onClick={() => set(page - 1)}
        aria-label="Trang trước"
      >
        <ChevronLeft />
      </button>
      {page} / {Math.ceil(total / 20)}
      <button
        disabled={page * 20 >= total}
        onClick={() => set(page + 1)}
        aria-label="Trang sau"
      >
        <ChevronRight />
      </button>
    </footer>
  ) : null;
}
export function Confirm({
  label,
  onConfirm,
  danger = false,
}: {
  label: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  const [open, set] = useState(false),
    [busy, wait] = useState(false);
  return (
    <>
      <button
        className={danger ? "danger" : undefined}
        onClick={() => set(true)}
      >
        {label}
      </button>
      {open && (
        <dialog open aria-modal="true" className="modal">
          <h2>{label}?</h2>
          <div className="actions">
            <button autoFocus disabled={busy} onClick={() => set(false)}>
              Hủy
            </button>
            <button
              className={danger ? "primary danger" : "primary"}
              disabled={busy}
              onClick={async () => {
                wait(true);
                try {
                  await onConfirm();
                } finally {
                  wait(false);
                  set(false);
                }
              }}
            >
              Xác nhận
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
