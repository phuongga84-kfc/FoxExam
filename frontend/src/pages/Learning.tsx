import { useState } from "react";
import { Link } from "react-router-dom";
import { Head, Empty, State, Pager, date } from "../components/ui";
import { RichText, ImageAttemptContext } from "../components/RichText";
import { useData, api, task } from "../services/api";
import { FilterSelect } from "./Account";
import type { Page, Row, Stats } from "../types";
export function History() {
  const [page, paginate] = useState(1),
    [filter, set] = useState("");
  const q = useData<Page<Row & { examCode?: string; classNames: string[] }>>(
    "/attempts/history?limit=20&page=" + page + "&" + filter,
  );
  return (
    <>
      <Head title="Lịch sử học tập">
        <Link to="/app/bookmarks">Sổ tay câu sai</Link>
      </Head>
      <form
        className="panel inlineform"
        onSubmit={(e) => {
          e.preventDefault();
          const p = new URLSearchParams();
          for (const [k, v] of new FormData(e.currentTarget)) {
            if (!v) continue;
            if (k === "from" || k === "to") {
              const day = new Date(String(v) + "T00:00:00");
              if (k === "to") day.setDate(day.getDate() + 1);
              p.set(k, day.toISOString());
            } else p.set(k, String(v));
          }
          set(p.toString());
          paginate(1);
        }}
      >
        <label>
          Tên đề
          <input name="search" />
        </label>
        <FilterSelect label="Lớp" name="classId" path="/classes" />
        <label>
          Từ ngày
          <input name="from" type="date" />
        </label>
        <label>
          Đến ngày
          <input name="to" type="date" />
        </label>
        <label>
          Trạng thái
          <select name="status">
            <option value="">Tất cả</option>
            <option value="submitted">Đã hoàn thành</option>
            <option value="active">Đang làm</option>
          </select>
        </label>
        <label>
          Sắp xếp
          <select name="sort">
            <option value="recent">Mới nhất</option>
            <option value="old">Cũ nhất</option>
            <option value="score">Điểm cao nhất</option>
          </select>
        </label>
        <button>Lọc</button>
      </form>
      <State loading={q.isLoading} error={q.error} retry={q.refetch} />
      {q.data && (
        <section className="panel">
          {q.data.items.map((r) => (
            <article className="line" key={r._id}>
              <div>
                {r.legacy && r.status === "active" ? (
                  <strong>{r.title} · Lịch sử</strong>
                ) : (
                  <Link
                    to={
                      (r.status === "active" ? "/attempt/" : "/result/") + r._id
                    }
                  >
                    {r.title}
                  </Link>
                )}
                <small>
                  {r.examCode} · {r.classNames.join(", ") || "Công khai"}
                </small>
                <small>
                  Bắt đầu {date(r.startedAt)}{" "}
                  {r.submittedAt &&
                    " · Hoàn thành " +
                      date(r.submittedAt) +
                      " · " +
                      Math.round(
                        (Date.parse(r.submittedAt) - Date.parse(r.startedAt!)) /
                          1000,
                      ) +
                      " giây"}
                </small>
              </div>
              <div>
                {r.legacy
                  ? "Lịch sử"
                  : r.status === "active"
                    ? "Đang luyện tập"
                    : "Đã hoàn thành"}{" "}
                · {r.score !== undefined ? r.score + " / " + r.maxScore : "—"}
              </div>
            </article>
          ))}
          {!q.data.total && <Empty>Chưa có phiên phù hợp.</Empty>}
          <Pager page={page} set={paginate} total={q.data.total} />
        </section>
      )}
    </>
  );
}
type Count = { label: string; percent: number; hits: number; total: number };
type Insight = {
  completedExams: number;
  trend: { title: string; date: string; percent: number }[];
  months: { month: string; count: number }[];
  topics: Count[];
  types: Count[];
};
function Bars({
  title,
  rows,
  max = 100,
}: {
  title: string;
  rows: { label: string; value: number; unit: string }[];
  max?: number;
}) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {rows.length ? (
        rows.map((r, i) => (
          <div
            className="range"
            key={i}
            title={r.label + " · " + r.value.toFixed(1) + r.unit}
          >
            <small>{r.label}</small>
            <progress max={max} value={r.value} />
            <span>
              {Number(r.value.toFixed(1))}
              {r.unit}
            </span>
          </div>
        ))
      ) : (
        <Empty>Chưa đủ dữ liệu.</Empty>
      )}
    </section>
  );
}
export function Analytics() {
  const [focused, focus] = useState<number | null>(null);
  const q = useData<Insight>("/statistics/student/topics"),
    summary = useData<Stats>("/statistics/student"),
    v = q.data,
    s = summary.data;
  if (!v || !s)
    return (
      <State
        loading={q.isLoading || summary.isLoading}
        error={q.error || summary.error}
      />
    );
  const names: Record<string, string> = {
    single: "Một đáp án",
    multiple: "Nhiều đáp án",
    short: "Trả lời ngắn",
    boolean: "Đúng/Sai",
  };
  const position = (pct: number, i: number) => [
    10 + (480 * i) / Math.max(1, v.trend.length - 1),
    110 - pct,
  ];
  return (
    <>
      <Head title="Phân tích học tập" />
      <div className="metrics">
        {Object.entries({
          "Phiên luyện tập": s.count,
          "Đề đã hoàn thành": v.completedExams,
          "Điểm trung bình": s.average?.toFixed(2),
          "Điểm cao nhất": s.highest,
          "Điểm thấp nhất": s.lowest,
          "Tỷ lệ hoàn thành": s.completion + "%",
        }).map(([label, value]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value ?? "—"}</b>
          </article>
        ))}
      </div>
      <div className="bento">
        <section className="panel">
          <h2>Điểm qua các phiên (%)</h2>
          {v.trend.length ? (
            <svg
              viewBox="0 0 500 120"
              width="100%"
              aria-label="Điểm quy đổi theo thời gian"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                points={v.trend
                  .map((p, i) => position(p.percent, i).join(","))
                  .join(" ")}
              />
              {v.trend.map((r, i) => {
                const [cx, cy] = position(r.percent, i);
                return (
                  <circle
                    tabIndex={0}
                    onClick={() => focus(i)}
                    onFocus={() => focus(i)}
                    onMouseEnter={() => focus(i)}
                    key={i}
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill="currentColor"
                  >
                    <title>
                      {date(r.date)} · {r.title} · {r.percent.toFixed(1)}%
                    </title>
                  </circle>
                );
              })}
            </svg>
          ) : (
            <Empty>Chưa có điểm công bố.</Empty>
          )}
          {focused !== null && v.trend[focused] && (
            <small role="status">
              {date(v.trend[focused].date)} · {v.trend[focused].title} ·{" "}
              {v.trend[focused].percent.toFixed(1)}%
            </small>
          )}
        </section>
        <Bars
          title="Điểm trung bình theo đề"
          rows={s.byExam.map((x) => ({
            label: x.title,
            value: x.average,
            unit: "%",
          }))}
        />
        <Bars
          title="Phân bố điểm"
          max={Math.max(1, ...s.distribution.map((x) => x.count))}
          rows={s.distribution.map((x) => ({
            label: x._id * 20 + "–" + (x._id + 1) * 20 + "%",
            value: x.count,
            unit: " lượt",
          }))}
        />
        <Bars
          title="Phiên luyện tập theo tháng"
          max={Math.max(1, ...v.months.map((x) => x.count))}
          rows={v.months.map((x) => ({
            label: x.month,
            value: x.count,
            unit: " lượt",
          }))}
        />
        {[
          ["Tỷ lệ đúng theo chủ đề", v.topics],
          ["Tỷ lệ đúng theo dạng câu", v.types],
        ].map(([title, rows]) => (
          <Bars
            key={String(title)}
            title={String(title)}
            rows={(rows as Count[]).map((r) => ({
              label:
                (rows === v.types ? (names[r.label] ?? r.label) : r.label) +
                " (" +
                r.hits +
                "/" +
                r.total +
                ")",
              value: r.percent,
              unit: "%",
            }))}
          />
        ))}
        <section className="panel">
          <h2>Gợi ý ôn tập</h2>
          {v.topics.some((t) => t.total >= 3) ? (
            v.topics
              .filter((t) => t.total >= 3)
              .map((t) => (
                <p key={t.label}>
                  {t.label} ·{" "}
                  {t.percent >= 80
                    ? "Điểm mạnh"
                    : t.percent < 60
                      ? "Ưu tiên ôn tập"
                      : "Tiếp tục củng cố"}
                </p>
              ))
          ) : (
            <Empty>
              Cần ít nhất ba câu đã công bố đáp án trong cùng một chủ đề.
            </Empty>
          )}
        </section>
      </div>
    </>
  );
}
export function Notebook() {
  const [page, paginate] = useState(1),
    [filter, set] = useState("");
  const q = useData<
    Page<{
      _id: string;
      index: number;
      title: string;
      text: string;
      subject?: string;
      topic?: string;
      done: boolean;
      answer: string | number[];
      type: string;
      options: string[];
      correct: number[];
      accepted?: string[];
      explanation?: string;
    }>
  >("/bookmarks?limit=20&page=" + page + "&" + filter);
  return (
    <>
      <Head title="Sổ tay câu sai" />
      <form
        className="panel inlineform"
        onSubmit={(e) => {
          e.preventDefault();
          const p = new URLSearchParams();
          for (const [k, v] of new FormData(e.currentTarget))
            if (v) p.set(k, String(v));
          set(p.toString());
          paginate(1);
        }}
      >
        {[
          ["search", "Tìm câu hỏi"],
          ["subject", "Môn"],
          ["topic", "Chủ đề"],
        ].map(([k, l]) => (
          <label key={k}>
            {l}
            <input name={k} />
          </label>
        ))}
        <label>
          Ôn tập
          <select name="reviewed">
            <option value="">Tất cả</option>
            <option value="true">Đã ôn</option>
            <option value="false">Chưa ôn</option>
          </select>
        </label>
        <button>Lọc</button>
      </form>
      <State loading={q.isLoading} error={q.error} />
      {q.data && (
        <>
          {q.data.items.map((r) => {
            const path = "/bookmarks/" + r._id + "/" + r.index;
            return (
              <ImageAttemptContext.Provider key={path} value={r._id}>
                <article className="panel">
                  <Link to={"/result/" + r._id}>
                    {r.title} · Câu {r.index + 1}
                  </Link>
                  <p>
                    {r.subject} {r.topic}
                  </p>
                  <RichText value={r.text} />
                  <p>
                    Bài làm{" "}
                    <RichText
                      value={
                        typeof r.answer === "string"
                          ? r.answer
                          : r.answer
                              .map((n) =>
                                r.type === "boolean"
                                  ? r.options[Math.floor(n / 2)] +
                                    (n % 2 ? " · Đúng" : " · Sai")
                                  : r.options[n],
                              )
                              .join(", ") || "Bỏ trống"
                      }
                    />
                  </p>
                  <p>
                    Đáp án{" "}
                    <RichText
                      value={
                        r.accepted?.join(" | ") ??
                        (r.type === "boolean"
                          ? r.options.map(
                              (o, i) =>
                                o +
                                (r.correct.includes(i) ? " · Đúng" : " · Sai"),
                            )
                          : r.correct.map((i) => r.options[i])
                        ).join(", ")
                      }
                    />
                  </p>
                  {r.explanation && (
                    <p>
                      <RichText value={r.explanation} />
                    </p>
                  )}
                  <button
                    onClick={() =>
                      task(
                        () => api.patch(path, { reviewed: !r.done }),
                        "Đã cập nhật",
                      )
                    }
                  >
                    {r.done ? "Đã ôn tập" : "Đánh dấu đã ôn"}
                  </button>
                  <button
                    onClick={() =>
                      confirm("Xóa câu khỏi sổ tay?") &&
                      task(() => api.delete(path), "Đã xóa khỏi sổ tay")
                    }
                  >
                    Xóa
                  </button>
                </article>
              </ImageAttemptContext.Provider>
            );
          })}
          {!q.data.total && <Empty>Chưa có câu sai phù hợp.</Empty>}
          <Pager page={page} total={q.data.total} set={paginate} />
        </>
      )}
    </>
  );
}
