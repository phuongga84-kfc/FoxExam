import { useDelayed } from "./Workspace";
import { useState } from "react";
import { RichText } from "./RichText";
import { Link, useSearchParams } from "react-router-dom";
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
          {!q.data.total && <Empty>Chưa có phiên hoàn thành.</Empty>}
          <Pager page={page} set={set} total={q.data.total} />
        </>
      )}
    </section>
  );
}
export function ExamReports({ exam }: { exam: Exam }) {
  const [params, navigate] = useSearchParams(),
    tab = exam.legacy ? "Nội dung" : params.get("tab") || "Tổng quan",
    results = tab === "Kết quả",
    [page, set] = useState(1),
    [term, find] = useState(""),
    search = useDelayed(term),
    [order, sort] = useState(""),
    [status, filter] = useState("");
  const q = useData<Page<Row>>(
    "/results?" +
      new URLSearchParams({
        examId: exam._id,
        search,
        ...(order ? { order } : {}),
        limit: "20",
        page: String(page),
        ...(results ? { status: "submitted" } : status ? { status } : {}),
      }),
    results || tab === "Người tham gia",
  );
  const stats = useData<Stats>(
    "/statistics/exams/" + exam._id,
    tab === "Thống kê" || tab === "Tổng quan",
  );
  return (
    <>
      <section className="panel">
        <div className="actions">
          {(exam.legacy
            ? ["Nội dung"]
            : [
                "Tổng quan",
                "Nội dung",
                "Người tham gia",
                "Kết quả",
                "Thống kê",
                "Bảng xếp hạng",
                "Cấu hình",
              ]
          ).map((t) => (
            <button
              aria-pressed={tab === t}
              key={t}
              onClick={() => {
                set(1);
                navigate({ tab: t });
              }}
            >
              {t}
            </button>
          ))}
          {!exam.legacy && exam.status === "published" && (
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
      {tab === "Nội dung" ? (
        exam.questions.map((q, i) => (
          <section className="panel" key={i}>
            <h2>
              Câu {i + 1} · {q.points} điểm
            </h2>
            <RichText value={q.text} />
            <ol type="A">
              {q.options.map((o, j) => (
                <li key={j}>
                  <RichText value={o} />
                </li>
              ))}
            </ol>
          </section>
        ))
      ) : tab === "Cấu hình" ? (
        <section className="panel">
          <h2>Quyền tham gia</h2>
          <p>
            {exam.examType === "public"
              ? "Công khai"
              : exam.classNames.join(", ")}
          </p>
          <Link to={"/app/exams/" + exam._id + "/edit"}>
            Chỉnh sửa trong trình soạn
          </Link>
        </section>
      ) : tab === "Tổng quan" ? (
        <section className="panel">
          <State loading={stats.isLoading} error={stats.error} />
          {stats.data && (
            <div className="phase-metrics">
              {Object.entries({
                "Phiên luyện tập": stats.data.count,
                "Đang luyện tập": stats.data.count - stats.data.completed,
                "Đã hoàn thành": stats.data.completed,
                "Có điểm": stats.data.graded,
                "Trung bình": stats.data.average?.toFixed(2) ?? "—",
                "Hoàn thành": stats.data.completion + "%",
              }).map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : tab === "Bảng xếp hạng" ? (
        <Ranking id={exam._id} />
      ) : tab === "Thống kê" ? (
        <section className="panel">
          <h2>Thống kê học tập</h2>
          <State error={stats.error} loading={stats.isLoading} />
          {stats.data && (
            <>
              <p>
                Đã hoàn thành {stats.data.completed} / {stats.data.count} lượt ·
                Hoàn thành {stats.data.completion}%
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
          <h2>
            {results ? "Kết quả" : "Người tham gia"} · {q.data?.total ?? "…"}
          </h2>
          <div className="fields">
            <label>
              Tìm theo tên
              <input
                maxLength={100}
                value={term}
                onChange={(e) => {
                  find(e.target.value);
                  set(1);
                }}
              />
            </label>
            <label>
              Sắp xếp
              <select
                value={order}
                onChange={(ev) => {
                  sort(ev.target.value);
                  set(1);
                }}
              >
                <option value="">Mới nhất</option>
                <option value="desc">Điểm giảm dần</option>
                <option value="asc">Điểm tăng dần</option>
              </select>
            </label>
            <label hidden={results}>
              Trạng thái làm bài
              <select
                value={status}
                onChange={(e) => {
                  filter(e.target.value);
                  set(1);
                }}
              >
                <option value="">Tất cả</option>
                <option value="active">Đang luyện tập</option>
                <option value="submitted">Đã hoàn thành</option>
              </select>
            </label>
          </div>
          <State loading={q.isLoading} error={q.error} />
          {q.data && (
            <>
              <div style={{ overflowX: "auto" }}>
                <table className="phase-table">
                  <thead>
                    <tr>
                      <th>Người học</th>
                      <th>Bắt đầu · Hoàn thành</th>
                      <th>Kết quả</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.items.map((r) => (
                      <tr key={r._id}>
                        <td>
                          <strong>{r.name}</strong>
                          <br />
                          {r.userId ? "Học sinh" : "Khách"}
                        </td>
                        <td>
                          <small>
                            {date(r.startedAt)} ·{" "}
                            {r.submittedAt
                              ? date(r.submittedAt)
                              : "Đang luyện tập"}
                          </small>
                        </td>
                        <td>
                          {r.status === "submitted" && (
                            <Link to={"/result/" + r._id}>
                              {r.score == null
                                ? "Chưa có điểm"
                                : r.score + " điểm"}{" "}
                              · Xem bài
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!q.data.total && <Empty>Chưa có phiên phù hợp.</Empty>}
              <Pager page={page} total={q.data.total} set={set} />
            </>
          )}
        </section>
      )}
    </>
  );
}
