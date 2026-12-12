import { useEffect, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useBlocker,
  useSearchParams,
} from "react-router-dom";
import { api, task, useData, message, cache } from "../services/api";
import { Head, State, Pager, Empty } from "../components/ui";
import { ImageAttemptContext, RichText } from "../components/RichText";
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
  feedbackDraft?: { text: string; version: string };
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
export function Essays({ examId }: { examId?: string }) {
  const [params, navigate] = useSearchParams();
  const filters = new URLSearchParams(
    [...params].filter(([key]) =>
      ["classId", "examId", "studentName", "status"].includes(key),
    ),
  ).toString();
  const [page, paginate] = useState(1);
  const q = useData<
    Page<Row & { examId: string; done: number; count: number }>
  >(
    "/essays?limit=20&" +
      (examId ? "examId=" + examId + "&" : "") +
      "page=" +
      page +
      "&" +
      filters,
  );
  return (
    <>
      {!examId && <Head title="Chấm tự luận" />}
      <form
        className="panel inlineform"
        onSubmit={(e) => {
          e.preventDefault();
          const p = new URLSearchParams();
          for (const [k, v] of new FormData(e.currentTarget))
            if (v) p.set(k, String(v));
          if (params.has("grading")) p.set("grading", params.get("grading")!);
          navigate(p);
          paginate(1);
        }}
      >
        <FilterSelect label="Lớp" name="classId" path="/classes" />
        {!examId && <FilterSelect label="Đề thi" name="examId" path="/exams" />}
        <label>
          Học sinh
          <input
            name="studentName"
            defaultValue={params.get("studentName") ?? ""}
          />
        </label>
        <label>
          Trạng thái
          <select name="status" defaultValue={params.get("status") ?? ""}>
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
              <Link
                to={
                  "/app/exams/" +
                  r.examId +
                  "?" +
                  new URLSearchParams({
                    ...Object.fromEntries(new URLSearchParams(filters)),
                    grading: r._id,
                  })
                }
              >
                {examId ? "" : r.title + " · "}
                {r.name} · {r.done}/{r.count} câu đã chấm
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
export function EssayDetail({ attempt }: { attempt?: string }) {
  const [query] = useSearchParams();
  const nav = useNavigate(),
    [moving, move] = useState(false),
    params = useParams(),
    id = attempt ?? params.id,
    q = useData<{
      title: string;
      name: string;
      examId: string;
      revision: number;
      essays: Review[];
    }>("/essays/" + id);
  const [edits, track] = useState<Set<number>>(new Set());
  const blocker = useBlocker(edits.size > 0);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (confirm("Bỏ điểm và nhận xét chưa xác nhận để chuyển trang?"))
        blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!edits.size) return;
    const warn = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edits]);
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
  if (attempt && params.id !== q.data.examId)
    return <p>Bài làm không thuộc đề thi này.</p>;
  return (
    <ImageAttemptContext.Provider value={id}>
      {!attempt && <Head title={q.data.title} />}
      <div className="line">
        <strong>{q.data.name}</strong>
        <button
          disabled={moving || edits.size > 0}
          onClick={async () => {
            move(true);
            try {
              const result = await api.get<Page<Row>>(
                "/essays?" +
                  new URLSearchParams({
                    limit: "2",
                    examId: q.data!.examId,
                    ...(query.get("classId")
                      ? { classId: query.get("classId")! }
                      : {}),
                  }),
              );
              const next = result.data.items.find((item) => item._id !== id);
              if (next)
                nav(
                  "/app/exams/" +
                    q.data!.examId +
                    "?" +
                    new URLSearchParams({
                      ...Object.fromEntries(query),
                      grading: next._id,
                    }),
                );
              else window.alert("Không còn bài khác đang chờ chấm.");
            } catch {
              window.alert("Không tải được bài tiếp theo. Vui lòng thử lại.");
            } finally {
              move(false);
            }
          }}
        >
          Bài chờ tiếp theo
        </button>
      </div>
      {q.data.essays.map((r) => (
        <ReviewCard
          key={r.index + "-" + r.history.length}
          dirty={(value) =>
            track((old) => {
              const next = new Set(old);
              if (value) next.add(r.index);
              else next.delete(r.index);
              return next;
            })
          }
          row={r}
          id={id!}
          revision={q.data!.revision}
        />
      ))}
    </ImageAttemptContext.Provider>
  );
}
function ReviewCard({
  dirty,
  row: r,
  id,
  revision,
}: {
  dirty: (value: boolean) => void;
  row: Review;
  id: string;
  revision: number;
}) {
  const [score, set] = useState(
      String(r.teacherScore ?? r.suggestion?.score ?? ""),
    ),
    [feedback, write] = useState(
      r.feedbackDraft?.text ??
        r.teacherFeedback ??
        (r.gradedBy === "gemini" ? r.suggestion?.feedback : "") ??
        "",
    );
  const [busy, saving] = useState(false);

  const version = useRef(r.feedbackDraft?.version ?? null);
  const inFlight = useRef(false);
  const [saved, record] = useState(feedback),
    [state, show] = useState(""),
    [retry, bump] = useState(0),
    [scoreDirty, trackScore] = useState(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const draftable = r.status !== "finalized";
  useEffect(() => {
    dirtyRef.current(scoreDirty || (draftable && feedback !== saved));
  }, [scoreDirty, draftable, feedback, saved]);
  useEffect(() => {
    if (!draftable || busy || feedback === saved || inFlight.current) return;
    const timer = setTimeout(async () => {
      inFlight.current = true;
      show("Đang tự lưu nhận xét…");
      try {
        const { data } = await api.put<{ version: string }>(
          "/essays/" + id + "/" + r.index + "/feedback-draft",
          { text: feedback, version: version.current },
        );
        version.current = data.version;
        await cache.invalidateQueries({
          queryKey: ["/essays/" + id],
          exact: true,
        });
        inFlight.current = false;
        record(feedback);
        show("Đã tự lưu nhận xét");
      } catch (error) {
        inFlight.current = false;
        show(message(error));
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [draftable, busy, feedback, saved, id, r.index, retry]);

  async function change(action: string) {
    if (busy || inFlight.current) return;
    saving(true);
    const ok = await task(
      () =>
        api.patch("/essays/" + id, {
          action,
          revision,
          index: r.index,
          ...(action === "finalize" ? { score: Number(score), feedback } : {}),
        }),
      "Đã cập nhật bài chấm",
    );
    if (ok && action === "finalize") dirty(false);
    saving(false);
  }
  return (
    <section className="panel grade-sheet">
      <div>
        <h2>
          Câu {r.index + 1} · {labels[r.status]}
        </h2>
        <p>
          <RichText value={r.question.text} />
        </p>
        {r.question.essay?.instructions && (
          <RichText value={r.question.essay.instructions} />
        )}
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
            <small>
              Độ tin cậy {Math.round(100 * r.suggestion.confidence)}%
            </small>
            <button
              onClick={() => {
                trackScore(true);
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
            {r.error}{" "}
            <button onClick={() => change("retry")}>Chấm AI lại</button>
          </p>
        )}
      </div>
      <div className="grade-controls">
        <h3>Thang điểm · {r.question.points}</h3>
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
              disabled={busy}
              onChange={(e) => {
                trackScore(true);
                set(e.target.value);
              }}
            />
          </label>
          <label>
            Nhận xét
            <textarea
              value={feedback}
              maxLength={4000}
              disabled={busy}
              onChange={(e) => {
                write(e.target.value);
              }}
            />
          </label>
          {draftable && (
            <small role="status">
              {feedback !== saved && (!state || state === "Đã tự lưu nhận xét")
                ? "Đang chờ tự lưu…"
                : state || (r.feedbackDraft ? "Đã tự lưu nhận xét" : "")}
            </small>
          )}
          {draftable &&
            state &&
            !state.startsWith("Đã ") &&
            !state.startsWith("Đang ") && (
              <button type="button" onClick={() => bump((n) => n + 1)}>
                Thử lưu nhận xét
              </button>
            )}
          <button
            className="primary"
            disabled={busy || state === "Đang tự lưu nhận xét…"}
          >
            {busy ? "Đang lưu…" : "Xác nhận điểm"}
          </button>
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
      </div>
    </section>
  );
}
