import { useState } from "react";
import { Link } from "react-router-dom";
import { useData, task } from "../services/api";
import { State, Pager, Empty, date } from "./ui";
import type { Exam, Page, Row, Stats } from "../types";
export function Ranking({ id }: { id: string }) {
  const [page, set] = useState(1),
    q = useData<
      Page<{ rank: number; name: string; score: number; durationMs: number }>
    >("/exams/" + id + "/leaderboard?page=" + page + "&limit=20");
  return (
    <section className="panel">
      <h2>Bảng xếp hạng</h2>
      <State error={q.error} loading={q.isLoading} />
      {q.data && (
        <>
          {q.data.items.map((r) => (
            <div className="line" key={r.rank}>
              <strong>
                #{r.rank} · {r.name}
              </strong>
              <span>
                {r.score} điểm · {Math.floor(r.durationMs / 60000)} phút{" "}
                {Math.floor(r.durationMs / 1000) % 60} giây
              </span>
            </div>
          ))}
          {!q.data.total && <Empty>Chưa có bài đã nộp.</Empty>}
          <Pager page={page} set={set} total={q.data.total} />
        </>
      )}
    </section>
  );
}
export function ExamReports({ exam }: { exam: Exam }) {
  const [tab, show] = useState("Người tham gia"),
    [page, set] = useState(1),
    [search, find] = useState(""),
    [status, filter] = useState("");
  const q = useData<Page<Row>>(
    "/results?" +
      new URLSearchParams({
        examId: exam._id,
        search,
        limit: "20",
        page: String(page),
        ...(status ? { status } : {}),
      }),
    tab === "Người tham gia",
  );
  const stats = useData<Stats>(
    "/statistics/exams/" + exam._id,
    tab === "Thống kê",
  );
  return (
    <>
      <section className="panel">
        <div className="actions">
          {["Người tham gia", "Thống kê", "Bảng xếp hạng"].map((t) => (
            <button aria-pressed={tab === t} key={t} onClick={() => show(t)}>
              {t}
            </button>
          ))}
          {exam.status === "published" && (
            <button
              onClick={() =>
                task(
                  () =>
                    navigator.clipboard.writeText(
                      location.origin +
                        (exam.examType === "public"
                          ? "/join/" + exam.code
                          : "/app/exams/" + exam._id),
                    ),
                  "Đã sao chép liên kết",
                )
              }
            >
              Sao chép liên kết
            </button>
          )}
        </div>
      </section>
      {tab === "Bảng xếp hạng" ? (
        <Ranking id={exam._id} />
      ) : tab === "Thống kê" ? (
        <section className="panel">
          <h2>Thống kê đề thi</h2>
          <State error={stats.error} loading={stats.isLoading} />
          {stats.data && (
            <>
              <p>
                Đã nộp {stats.data.completed} / {stats.data.count} lượt · Hoàn
                thành {stats.data.completion}%
              </p>
              <p>
                Trung bình {stats.data.average?.toFixed(2) ?? "—"} · Cao nhất{" "}
                {stats.data.highest ?? "—"} · Thấp nhất{" "}
                {stats.data.lowest ?? "—"}
              </p>
              <p>
                Đạt {stats.data.passed} · Chưa đạt{" "}
                {stats.data.graded - stats.data.passed}
              </p>
            </>
          )}
        </section>
      ) : (
        <section className="panel">
          <h2>Người tham gia</h2>
          <div className="fields">
            <label>
              Tìm theo tên
              <input
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  set(1);
                }}
              />
            </label>
            <label>
              Trạng thái làm bài
              <select
                value={status}
                onChange={(e) => {
                  filter(e.target.value);
                  set(1);
                }}
              >
                <option value="">Tất cả</option>
                <option value="active">Đang thi</option>
                <option value="submitted">Đã nộp</option>
              </select>
            </label>
          </div>
          <State loading={q.isLoading} error={q.error} />
          {q.data && (
            <>
              <div className="report-rows">
                {q.data.items.map((r) => (
                  <article className="line" key={r._id}>
                    <strong>{r.name}</strong>
                    <small>
                      {date(r.startedAt)} ·{" "}
                      {r.submittedAt ? date(r.submittedAt) : "Đang thi"}
                    </small>
                    {r.status === "submitted" && (
                      <Link to={"/result/" + r._id}>
                        {r.score} điểm · Xem bài
                      </Link>
                    )}
                  </article>
                ))}
              </div>
              {!q.data.total && <Empty>Chưa có lượt thi phù hợp.</Empty>}
              <Pager page={page} total={q.data.total} set={set} />
            </>
          )}
        </section>
      )}
    </>
  );
}
