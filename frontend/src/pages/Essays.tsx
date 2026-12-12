import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, task, useData } from "../services/api";
import { Head, State, Pager, Empty } from "../components/ui";
import { RichText } from "../components/RichText";
import { FilterSelect } from "./Account";
import type { Page, Row, Question } from "../types";
const labels = {
  pending: "Chờ chấm",
  grading: "Đang chấm bằng AI",
  ai_graded: "AI đã đề xuất",
  reviewing: "Đang duyệt",
  failed: "Chấm AI thất bại",
  finalized: "Đã xác nhận",
};
type Review = {
  index: number;
  status: keyof typeof labels;
  question: Question;
  answer: string;
  error?: string;
  gradedBy?: string;
  queued: boolean;
  teacherScore?: number;
  teacherFeedback?: string;
  suggestion?: {
    score: number;
    feedback: string;
    confidence: number;
    criteria: {
      name: string;
      score: number;
      maxScore: number;
      comment: string;
    }[];
    strengths: string[];
    weaknesses: string[];
    suggestions: string[];
  };
  history: { score: number; feedback: string; at: string; by: string }[];
};
export function Essays() {
  const [filters, set] = useState(""),
    [page, paginate] = useState(1);
  const q = useData<Page<Row>>("/essays?limit=20&page=" + page + "&" + filters);
  return (
    <>
      <Head title="Chấm tự luận" />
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
        <FilterSelect label="Lớp" name="classId" path="/classes" />
        <FilterSelect label="Đề thi" name="examId" path="/exams" />
        <label>
          Học sinh
          <input name="studentName" />
        </label>
        <label>
          Trạng thái
          <select name="status">
            <option value="">Chờ xử lý</option>
            {Object.entries(labels).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button>Lọc</button>
      </form>
      <State loading={q.isLoading} error={q.error} retry={q.refetch} />
      {q.data && (
        <section className="panel">
          {q.data.items.map((r) => (
            <p key={r._id}>
              <Link to={"/app/essays/" + r._id}>
                {r.title} · {r.name}
              </Link>
            </p>
          ))}
          {!q.data.total && <Empty>Chưa có bài phù hợp.</Empty>}
          <Pager page={page} set={paginate} total={q.data.total} />
        </section>
      )}
    </>
  );
}
export function EssayDetail() {
  const { id } = useParams(),
    q = useData<{
      title: string;
      name: string;
      revision: number;
      essays: Review[];
    }>("/essays/" + id);
  const waiting = q.data?.essays.some(
    (r) => r.status === "grading" || (r.status === "pending" && r.queued),
  );
  const refresh = q.refetch;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [waiting, refresh]);
  if (!q.data)
    return <State loading={q.isLoading} error={q.error} retry={q.refetch} />;
  return (
    <>
      <Head title={q.data.title} />
      <p>{q.data.name}</p>
      {q.data.essays.map((r) => (
        <ReviewCard
          key={r.index + "-" + r.history.length}
          row={r}
          id={id!}
          revision={q.data!.revision}
        />
      ))}
    </>
  );
}
function ReviewCard({
  row: r,
  id,
  revision,
}: {
  row: Review;
  id: string;
  revision: number;
}) {
  const [score, set] = useState(
      String(r.teacherScore ?? r.suggestion?.score ?? ""),
    ),
    [feedback, write] = useState(
      r.teacherFeedback ??
        (r.gradedBy === "gemini" ? r.suggestion?.feedback : "") ??
        "",
    );
  function change(action: string) {
    return task(
      () =>
        api.patch("/essays/" + id, {
          action,
          revision,
          index: r.index,
          ...(action === "finalize" ? { score: Number(score), feedback } : {}),
        }),
      "Đã cập nhật bài chấm",
    );
  }
  return (
    <section className="panel">
      <h2>
        Câu {r.index + 1} · {labels[r.status]}
      </h2>
      <p>
        <RichText value={r.question.text} />
      </p>
      <h3>Bài làm</h3>
      <RichText value={r.answer || "Bỏ trống"} />
      <h3>Đáp án tham khảo</h3>
      <RichText value={r.question.essay?.reference ?? ""} />
      <ul>
        {r.question.essay?.rubric.map((c) => (
          <li key={c.name}>
            {c.name} · {c.maxScore} điểm
          </li>
        ))}
      </ul>
      {r.suggestion && (
        <>
          <h3>
            {r.gradedBy === "gemini" ? "Gemini đã chấm" : "Gemini đề xuất"}{" "}
            {r.suggestion.score} / {r.question.points}
          </h3>
          <p>{r.suggestion.feedback}</p>
          {r.suggestion.criteria.map((c) => (
            <p key={c.name}>
              {c.name} · {c.score}/{c.maxScore} · {c.comment}
            </p>
          ))}
          <p>
            {[
              ...r.suggestion.strengths,
              ...r.suggestion.weaknesses,
              ...r.suggestion.suggestions,
            ].join(" ")}
          </p>
          <small>Độ tin cậy {Math.round(100 * r.suggestion.confidence)}%</small>
          <button
            onClick={() => {
              set(String(r.suggestion!.score));
              write(r.suggestion!.feedback);
            }}
          >
            Dùng đề xuất Gemini
          </button>
        </>
      )}
      {r.status === "failed" && (
        <p>
          {r.error} <button onClick={() => change("retry")}>Chấm AI lại</button>
        </p>
      )}
      {r.status !== "reviewing" && r.status !== "finalized" && (
        <button onClick={() => change("review")}>Bắt đầu duyệt</button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (confirm("Xác nhận điểm cuối cùng cho câu này?"))
            void change("finalize");
        }}
      >
        <label>
          Điểm giáo viên
          <input
            type="number"
            min="0"
            max={r.question.points}
            step="any"
            required
            value={score}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Nhận xét
          <textarea value={feedback} onChange={(e) => write(e.target.value)} />
        </label>
        <button>Xác nhận điểm</button>
      </form>
      {r.history.length > 0 && (
        <details>
          <summary>Lịch sử chấm</summary>
          {r.history.map((h) => (
            <p key={h.at}>
              {new Date(h.at).toLocaleString("vi-VN")} · {h.score} điểm ·{" "}
              {h.feedback} · {h.by}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
