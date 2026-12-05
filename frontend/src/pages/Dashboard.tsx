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
  const u = session((s) => s.user)!,
    teacher = u.role === "teacher",
    q = useData<Stats>("/statistics/" + u.role),
    v = q.data;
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
      <Head
        eyebrow={teacher ? "KHÔNG GIAN GIÁO VIÊN" : "KHÔNG GIAN HỌC SINH"}
        title={stats ? "Thống kê" : "Tổng quan"}
      >
        <Link
          className="primary"
          to={teacher ? "/app/exams/new" : "/app/classes"}
        >
          <Plus size={17} />
          {teacher ? "Tạo đề thi" : "Tham gia lớp"}
        </Link>
      </Head>
      <div className="metrics">
        {metrics.map(([label, value, I]) => (
          <article key={label}>
            <I />
            <small>{label}</small>
            <b>{value}</b>
          </article>
        ))}
      </div>
      <div className="bento">
        <section className="panel">
          <h2>Lượt làm bài trong 30 ngày</h2>
          {v.timeline.length ? (
            <div className="bars">
              {v.timeline.map((b) => (
                <div key={b._id}>
                  <span>{b.count}</span>
                  <i
                    style={{
                      height: Math.max(
                        3,
                        (b.count /
                          Math.max(...v.timeline.map((x) => x.count))) *
                          90,
                      ),
                    }}
                  />
                  <small>{b._id.slice(5)}</small>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Chưa có lượt làm bài trong 30 ngày qua.</Empty>
          )}
        </section>
        <section className="panel">
          <h2>Phân bố điểm</h2>
          {v.graded ? (
            [0, 1, 2, 3, 4].map((i) => {
              const count = v.distribution.find((b) => b._id === i)?.count || 0;
              return (
                <div className="range" key={i}>
                  <small>
                    {i * 20}–{(i + 1) * 20}%
                  </small>
                  <progress value={count} max={v.graded} />
                  {count}
                </div>
              );
            })
          ) : (
            <Empty>Biểu đồ sẽ xuất hiện khi có bài được chấm.</Empty>
          )}
        </section>
        {teacher && (
          <section className="panel">
            <h2>Điểm trung bình theo đề</h2>
            {v.byExam.length ? (
              v.byExam.map((e) => (
                <div className="range" key={e._id}>
                  <small>{e.title}</small>
                  <progress value={e.average} max={100} />
                  {e.average.toFixed(0)}%
                </div>
              ))
            ) : (
              <Empty>Chưa có bài thi được chấm.</Empty>
            )}
          </section>
        )}
        {stats && (
          <section className="panel">
            <h2>Kết quả đã chấm</h2>
            <p>
              Cao nhất {v.highest ?? "—"} · Thấp nhất {v.lowest ?? "—"}
            </p>
            <p>
              Đạt {v.passed} · Chưa đạt {v.graded - v.passed} · Tỷ lệ đạt{" "}
              {v.graded ? Math.round((100 * v.passed) / v.graded) + "%" : "—"}
            </p>
          </section>
        )}
        {[
          [teacher ? "Lớp gần đây" : "Lớp của tôi", v.recentClasses, "classes"],
          [teacher ? "Đề thi gần đây" : "Đề được giao", v.recentExams, "exams"],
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
          <Rows rows={v.activity} empty="Chưa có hoạt động." />
        </section>
      </div>
    </>
  );
}
