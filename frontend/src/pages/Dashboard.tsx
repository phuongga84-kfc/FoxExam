import { Metrics } from "../components/Metrics";
import { useState } from "react";
import { Insights } from "../components/Insights";
import { FilterSelect } from "./Account";
import {
  ArrowUpRight,
  FileText,
  CalendarDays,
  School,
  PenLine,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Users,
  Files,
  ClipboardCheck,
  ChartColumn,
  Target,
  Plus,
} from "lucide-react";
import { useData, session } from "../services/api";
import { Empty, Head, State, labels } from "../components/ui";
import type { Row, Stats } from "../types";
export function Rows({
  rows,
  to,
  empty,
}: {
  rows: Row[];
  to?: (r: Row) => string;
  empty: string;
}) {
  return rows.length ? (
    <div className="rows">
      {rows.map((r) => (
        <div key={r._id}>
          {to ? (
            <Link to={to(r)}>{r.title || r.fullName || r.name}</Link>
          ) : (
            <strong>{r.title || r.fullName || r.name}</strong>
          )}
          <small>
            {labels[r.state || r.status || ""] || r.email || r.teacherName}
          </small>
        </div>
      ))}
    </div>
  ) : (
    <Empty>{empty}</Empty>
  );
}
export function Dashboard({ stats = false }: { stats?: boolean }) {
  const [scope, filter] = useState("");
  const u = session((s) => s.user)!,
    teacher = u.role === "teacher",
    q = useData<Stats>(
      "/statistics/" + (scope || u.role),
      !scope.endsWith("/"),
    ),
    v = q.data;
  if (stats)
    return (
      <Report
        value={scope.endsWith("/") ? undefined : v}
        loading={q.isLoading}
        error={q.error}
        filter={filter}
        scope={scope}
      />
    );
  if (!v)
    return <State loading={q.isLoading} error={q.error} retry={q.refetch} />;
  const metrics = [
    ["Lớp học", v.classes, BookOpen],
    [
      teacher ? "Học sinh" : "Đề chưa hoàn thành",
      teacher ? v.students : v.unfinished,
      Users,
    ],
    ["Đề thi", v.exams, Files],
    [
      teacher ? "Lượt làm bài" : "Bài đã nộp",
      teacher ? v.count : v.completed,
      ClipboardCheck,
    ],
    ["Điểm trung bình", v.average?.toFixed(2) ?? "—", ChartColumn],
    ["Tỷ lệ hoàn thành", v.completion + "%", Target],
  ] as const;
  return (
    <>
      <header className="welcome">
        <div>
          <small>
            <CalendarDays size={15} />
            {new Date().toLocaleDateString("vi-VN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </small>
          <h1>Xin chào, {u.fullName}!</h1>
          <p>
            {teacher
              ? "Theo dõi lớp học và kết quả thi của học sinh."
              : "Theo dõi bài thi và tiến độ học tập của bạn."}
          </p>
        </div>
        <Link
          className="primary"
          to={teacher ? "/app/exams/new" : "/app/classes"}
        >
          <Plus size={18} />
          {teacher ? "Tạo đề thi" : "Tham gia lớp"}
        </Link>
      </header>
      <h2 className="overview-title">Tổng quan</h2>
      <Metrics metrics={metrics} />
      <div className="bento insights">
        <Insights data={v} />
        {teacher && (
          <>
            <section className="panel">
              <div className="section-title">
                <h2>Đề thi gần đây</h2>
                <Link to="/app/exams">Xem tất cả</Link>
              </div>
              {v.recentExams.length ? (
                v.recentExams.map((r) => (
                  <Link
                    className="recent"
                    key={r._id}
                    to={"/app/exams/" + r._id}
                  >
                    <FileText size={19} />
                    <strong>{r.title}</strong>
                    <small>{labels[r.state || r.status || ""]}</small>
                  </Link>
                ))
              ) : (
                <Empty>
                  Chưa có đề thi.{" "}
                  <Link to="/app/exams/new">Tạo đề đầu tiên</Link>
                </Empty>
              )}
            </section>
            <section className="panel">
              <h2>Thao tác nhanh</h2>
              {(
                [
                  ["classes?create=1", "Tạo lớp học", School],
                  ["exams", "Mở thư viện đề", Files],
                  ["essays", "Chấm bài tự luận", PenLine],
                  ["results", "Xem bảng điểm", ClipboardCheck],
                ] as const
              ).map(([path, name, I]) => (
                <Link className="quick" key={path} to={"/app/" + path}>
                  <I size={18} />
                  {name}
                  <ArrowUpRight size={15} />
                </Link>
              ))}
            </section>
          </>
        )}
        {[
          [teacher ? "Lớp gần đây" : "Lớp của tôi", v.recentClasses, "classes"],
          ...(!teacher ? [["Đề được giao", v.recentExams, "exams"]] : []),
          ...(!teacher
            ? [
                ["Bài thi đang mở", v.open, "exams"],
                ["Bài thi sắp diễn ra", v.upcoming, "exams"],
              ]
            : []),
        ].map(([t, rows, base]) => (
          <section className="panel" key={String(t)}>
            <h2>{String(t)}</h2>
            <Rows
              rows={rows as Row[]}
              to={(r) => "/app/" + base + "/" + r._id}
              empty="Chưa có dữ liệu."
            />
          </section>
        ))}
        {!teacher && (
          <section className="panel">
            <h2>Bài thi đã hoàn thành</h2>
            <Rows
              rows={v.finished}
              to={(r) => "/result/" + r._id}
              empty="Chưa có bài đã nộp."
            />
          </section>
        )}
        <section className="panel">
          <h2>Hoạt động gần đây</h2>
          {v.activity.map((a) => (
            <div className="recent" key={a._id}>
              <strong>
                {a.name} · {a.title}
              </strong>
              <small>{a.status === "active" ? "Đang thi" : "Đã nộp"}</small>
            </div>
          ))}
          {!v.activity.length && <Empty>Chưa có hoạt động.</Empty>}
        </section>
      </div>
    </>
  );
}

function Report({
  value: v,
  loading,
  error,
  filter,
  scope,
}: {
  value?: Stats;
  loading: boolean;
  error: unknown;
  filter: (s: string) => void;
  scope: string;
}) {
  return (
    <>
      <Head title="Thống kê" />
      <section className="panel">
        <div className="inlineform">
          <label>
            Phạm vi
            <select
              value={scope.split("/")[0]}
              onChange={(e) =>
                filter(e.target.value ? e.target.value + "/" : "")
              }
            >
              <option value="">Toàn bộ</option>
              <option value="classes">Theo lớp</option>
              <option value="exams">Theo đề</option>
            </select>
          </label>
          {scope && (
            <FilterSelect
              key={scope.split("/")[0]}
              label={scope.startsWith("classes") ? "Lớp học" : "Đề thi"}
              path={"/" + scope.split("/")[0]}
              name="scope"
              onChange={(id) =>
                filter(id ? scope.split("/")[0] + "/" + id : "")
              }
            />
          )}
        </div>
      </section>
      <State loading={loading} error={error} />
      {v && (
        <div className="bento insights">
          <section className="panel">
            <h2>Tiến độ nộp bài</h2>
            <div className="report-number">{v.completion}%</div>
            <progress
              value={v.completion}
              max="100"
              aria-label="Tỷ lệ hoàn thành"
            />
            <p>
              {v.completed} / {v.count} lượt đã nộp
            </p>
          </section>
          <section className="panel">
            <h2>Kết quả đã chấm</h2>
            <div className="report-number">
              {v.average?.toFixed(2) ?? "—"} <small>Điểm trung bình</small>
            </div>
            <p>
              Cao nhất {v.highest ?? "—"} · Thấp nhất {v.lowest ?? "—"}
            </p>
            <strong>
              Đạt {v.passed} · Chưa đạt {v.graded - v.passed} · Tỷ lệ đạt{" "}
              {v.graded ? Math.round((100 * v.passed) / v.graded) + "%" : "—"}
            </strong>
          </section>
          <Insights data={v} />
          <section className="panel">
            <h2>Điểm trung bình theo đề</h2>
            <small>Tối đa 8 đề có bài vừa chấm</small>
            {v.byExam.map((e) => (
              <div className="range" key={e._id}>
                <small>{e.title}</small>
                <progress aria-label={e.title} max={100} value={e.average} />
                {e.average.toFixed(1)}%
              </div>
            ))}
            {!v.byExam.length && <Empty>Chưa có bài đã chấm.</Empty>}
          </section>
          <section className="panel">
            <h2>Phân tích mở rộng</h2>
            <small>Tính năng đề xuất</small>
            <p>
              So sánh các lớp, theo dõi điểm theo thời gian và tìm câu hỏi
              thường sai cần thêm dữ liệu từ hệ thống.
            </p>
          </section>
        </div>
      )}
    </>
  );
}
