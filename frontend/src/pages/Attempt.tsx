import { RichText } from "../components/RichText";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { Clock3, UserRound, ClipboardList } from "lucide-react";
import { api, task, get, message, toast } from "../services/api";
import { Head, Logo, State, Confirm, date } from "../components/ui";
import { Ranking } from "../components/ExamReports";
import { questionPosition } from "../components/sections";
import { StudySummary } from "../components/StudySummary";
import { PracticeRoom } from "../components/PracticeRoom";
import type { Answer, Run, Result } from "../types";
import { QuestionSheet } from "../components/QuestionSheet";
import "../exam-room.css";
type Draft = Pick<Run, "answers" | "flags" | "revision">;
function restore(run: Run): Draft {
  try {
    const raw = localStorage.getItem("fox-run-" + run._id);
    if (raw) {
      const d = JSON.parse(raw);
      if (
        d.revision === run.revision &&
        Array.isArray(d.answers) &&
        d.answers.length === run.questions.length &&
        Array.isArray(d.flags)
      )
        return d;
    }
  } catch {}
  return { answers: run.answers, flags: run.flags, revision: run.revision };
}
export function AttemptPage() {
  const { id } = useParams(),
    q = useQuery<Run>({
      queryKey: ["/attempts/" + id],
      networkMode: "always",
      retry: (count, error) =>
        !(axios.isAxiosError(error) && error.response?.status === 404) &&
        count < 1,
      queryFn: async () => {
        const key = "fox-practice-paper-" + id;
        try {
          const { data } = await api.get<Run>("/attempts/" + id);
          sessionStorage.removeItem(key);
          if (
            data.practiceSync &&
            (data.status === "active" || data.retryWrong)
          ) {
            try {
              sessionStorage.setItem(key, JSON.stringify(data));
            } catch {
              /* Large papers can exceed tab storage. */
            }
          }
          return data;
        } catch (e) {
          if (axios.isAxiosError(e) && !e.response) {
            const saved = sessionStorage.getItem(key);
            if (saved) return JSON.parse(saved) as Run;
          }
          throw e;
        }
      },
    });
  if (axios.isAxiosError(q.error) && q.error.response?.status === 404) {
    return (
      <main className="room">
        <h1>Không tìm thấy lượt làm bài trong phiên này</h1>
        <p>
          Hãy mở lại liên kết tham gia bằng trình duyệt và tài khoản đã dùng để
          bắt đầu bài. Nếu làm bài với tư cách khách, hãy dùng lại phiên khách
          ban đầu.
        </p>
        <Link to="/">Về FoxExam</Link>
      </main>
    );
  }
  return q.data ? (
    q.data.practice ? (
      <PracticeRoom key={id} run={q.data} />
    ) : (
      <Room key={id} run={q.data} />
    )
  ) : (
    <State loading={q.isLoading} error={q.error} retry={q.refetch} />
  );
}
function Room({ run }: { run: Run }) {
  const path = "/attempts/" + run._id,
    key = "fox-run-" + run._id,
    nav = useNavigate(),
    [draft, setDraft] = useState(() => restore(run)),
    ref = useRef(draft),
    pending = useRef<Promise<void> | null>(null),
    dirty = useRef(
      JSON.stringify(draft.answers) !== JSON.stringify(run.answers) ||
        JSON.stringify(draft.flags) !== JSON.stringify(run.flags),
    ),
    candidate = run.name,
    [status, setStatus] = useState(""),
    [now, setNow] = useState(Date.now()),
    [blocked, block] = useState(false),
    ending = useRef(false);
  const left = Math.max(0, Math.ceil((Date.parse(run.deadline) - now) / 1000));
  const flush = useCallback(async () => {
    if (pending.current) return pending.current;
    const work = async () => {
      while (dirty.current) {
        const sent = ref.current;
        const { data } = await api.patch(path + "/answers", sent);
        const next = { ...ref.current, revision: data.revision };
        dirty.current = sent !== ref.current;
        ref.current = next;
        setDraft(next);
        if (dirty.current) localStorage.setItem(key, JSON.stringify(next));
        else localStorage.removeItem(key);
      }
      setStatus("Đã đồng bộ");
    };
    pending.current = work()
      .catch((e) => {
        if (axios.isAxiosError(e) && e.response?.status === 409) block(true);
        setStatus(message(e));
        throw e;
      })
      .finally(() => {
        pending.current = null;
      });
    return pending.current;
  }, [key, path]);
  const edit = useCallback(
    (next: Draft) => {
      dirty.current = true;
      ref.current = next;
      setDraft(next);
      localStorage.setItem(key, JSON.stringify(next));
      setStatus("Đang chờ đồng bộ");
    },
    [key],
  );
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (run.status === "submitted") {
      localStorage.removeItem(key);
      nav("/result/" + run._id, { replace: true });
      return;
    }
    if (blocked || !left) return;
    const sync = () => {
      if (dirty.current) void flush().catch(() => {});
    };
    const t = setInterval(sync, 1500);
    window.addEventListener("online", sync);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", sync);
    };
  }, [run.status, run._id, key, nav, blocked, left > 0, flush]);
  const submit = useCallback(
    async (expired: boolean) => {
      if (ending.current) return;
      ending.current = true;
      try {
        if (
          !expired &&
          run.questions.some(
            (q, i) =>
              q.type === "boolean" && ref.current.answers[i].length !== 4,
          ) &&
          !window.confirm(
            "Còn câu Đúng/Sai chưa đánh giá đủ bốn ý. Nộp bài ngay?",
          )
        )
          return;
        if (!expired) await flush();
        await api.post(path + "/submit");
        localStorage.removeItem(key);
        nav("/result/" + run._id, { replace: true });
      } catch (e) {
        setStatus(message(e));
        if (!expired) toast(message(e));
      } finally {
        ending.current = false;
      }
    },
    [flush, path, key, nav, run._id],
  );
  useEffect(() => {
    if (left || run.status === "submitted") return;
    void submit(true);
    const t = setInterval(() => void submit(true), 5000);
    return () => clearInterval(t);
  }, [left === 0, submit, run.status]);
  const answer = useCallback(
    (n: number, next: Answer) => {
      const draft = ref.current;
      edit({
        ...draft,
        answers: draft.answers.map((a, j) => (j === n ? next : a)),
      });
    },
    [edit, run.questions],
  );
  const flag = useCallback(
    (n: number) => {
      const draft = ref.current;
      edit({
        ...draft,
        flags: draft.flags.includes(n)
          ? draft.flags.filter((x) => x !== n)
          : [...draft.flags, n],
      });
    },
    [edit],
  );
  const clock = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <main className="exam-room">
      <header className="exam-toolbar">
        <div className="exam-toolbar-inner">
          <Logo />
          <div className="exam-identity">
            <UserRound size={16} />
            {candidate}
          </div>
          <div
            className="exam-clock"
            data-urgent={left <= 300}
            aria-label={"Thời gian còn lại " + clock}
          >
            <Clock3 size={17} />
            {clock}
          </div>
          <div className="exam-submit">
            {blocked ? (
              <button onClick={() => location.reload()}>Tải lại</button>
            ) : (
              <Confirm label="Nộp bài" onConfirm={() => submit(false)} />
            )}
          </div>
        </div>
      </header>
      <div className="exam-body">
        <div className="exam-heading">
          <div className="exam-mark">
            <ClipboardList size={25} />
          </div>
          <div>
            <small>Phòng thi · {run.questions.length} câu hỏi</small>
            <h1>{run.title}</h1>
          </div>
        </div>
        <div className="exam-sync" role="status">
          {status}
        </div>
        <QuestionSheet
          run={run}
          answers={draft.answers}
          flags={draft.flags}
          disabled={!left || blocked}
          onAnswer={answer}
          onFlag={flag}
        />
      </div>
    </main>
  );
}
const gradingLabels = {
  grading: "Gemini đang chấm bài",
  failed:
    "Gemini chưa chấm được. Giáo viên có thể chạy lại hoặc chấm thủ công.",
  reviewing: "Chờ giáo viên duyệt điểm",
  gemini: "Gemini đã chấm",
  teacher: "Chờ giáo viên chấm",
};
export function ResultPage() {
  const { id } = useParams(),
    [filter, select] = useState(""),
    path = "/attempts/" + id + "/result",
    q = useQuery<Result>({
      queryKey: [path],
      queryFn: () => get<Result>(path),
      refetchOnMount: "always",
      refetchInterval: (query) =>
        query.state.data?.essays?.some((e) => e.status === "pending")
          ? 5000
          : false,
    }),
    r = q.data;
  if (!r) return <State loading={q.isLoading} error={q.error} />;
  return (
    <main className="room">
      <Logo />
      <Head eyebrow={r.practice?"KẾT QUẢ LUYỆN TẬP":"KẾT QUẢ BÀI THI"} title={r.title!} />
      {r.practice && <StudySummary r={r} />}
      <section className="panel result-summary">
        {r.score != null && !!r.maxScore && (
          <progress
            aria-label="Điểm đạt được"
            max={r.maxScore}
            value={r.score}
          />
        )}
        <h2>
          {r.score !== undefined
            ? r.score + " / " + r.maxScore + " điểm"
            : "Bài làm đã được ghi nhận"}
        </h2>
        {r.score !== undefined && (
          <p>
            Đúng {r.correctCount} · Sai {r.wrongCount} · Bỏ trống{" "}
            {r.unansweredCount}
          </p>
        )}
        <p>
          {r.name} · Nộp lúc {date(r.submittedAt)} ·{" "}
          {Math.round(
            (Date.parse(r.submittedAt!) - Date.parse(r.startedAt!)) / 1000,
          )}{" "}
          giây
        </p>
      </section>
      {!!r.sectionScores?.length && (
        <section className="panel">
          <h2>Điểm từng phần</h2>
          {r.sectionScores.map((s, i) => (
            <p key={i}>
              {s.title} ·{" "}
              {s.score === undefined
                ? "Chờ chấm"
                : s.score + " / " + s.maxScore}
            </p>
          ))}
        </section>
      )}
      {r.essays?.length ? (
        <section className="panel">
          <h2>Điểm tự luận</h2>
          {r.essays.some((e) => e.status === "pending") ? (
            <p>Điểm tạm tính · Chưa đủ điểm để tính tổng</p>
          ) : (
            <p>
              {r.score === undefined ? "Chưa công bố điểm" : "Điểm chính thức"}
            </p>
          )}
          {r.objectivePoints !== undefined && (
            <p>Điểm phần khách quan (điểm gốc): {r.objectivePoints}</p>
          )}
          {r.essays.map((e) => (
            <p key={e.index}>
              Câu {e.index + 1} ·{" "}
              {e.status === "finalized" && e.grading === "teacher"
                ? "Giáo viên đã chấm"
                : gradingLabels[e.grading]}{" "}
              {e.finalScore !== undefined && " · " + e.finalScore + " điểm"}{" "}
              {e.feedback && <RichText value={e.feedback} />}
            </p>
          ))}
        </section>
      ) : null}
      {r.retryWrong && !!r.reviewIndices?.length && (
        <Link className="button" to={"/attempt/" + id + "?review=1"}>
          Luyện lại câu sai ({r.reviewIndices.length})
        </Link>
      )}
      {r.canRank && (
        <details className="panel">
          <summary>Bảng xếp hạng đề thi</summary>
          <Ranking id={r.examId} />
        </details>
      )}
      {r.questions?.some((q) => q.outcome) && (
        <nav className="actions panel" aria-label="Lọc bài làm">
          {Object.entries({
            "": "Tất cả",
            correct: "Đúng",
            wrong: "Sai",
            blank: "Chưa hoàn thành",
          }).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => select(key)}
            >
              {label} ·{" "}
              {r.questions!.filter((q) => !key || q.outcome === key).length}
            </button>
          ))}
        </nav>
      )}
      {r.questions?.map((q, i) =>
        filter && q.outcome !== filter ? null : (
          <section className="panel" key={i}>
            <h2>
              {questionPosition(r, i).first && (
                <small>{questionPosition(r, i).heading}</small>
              )}
              {questionPosition(r, i).number}. <RichText value={q.text} />
            </h2>
            {questionPosition(r, i).first && (
              <RichText value={questionPosition(r, i).material ?? ""} />
            )}
            <p>
              {q.type === "essay" ? "Bài làm" : "Đã chọn"}{" "}
              <RichText
                value={
                  typeof q.answer === "string"
                    ? q.answer
                    : q.answer
                        .map((n) =>
                          q.type === "boolean"
                            ? q.options[Math.floor(n / 2)] +
                              ": " +
                              (n % 2 ? "Đúng" : "Sai")
                            : q.options[n],
                        )
                        .join(", ") || "—"
                }
              />
            </p>
            {q.type !== "essay" && q.correct && (
              <p>
                Đáp án đúng{" "}
                <RichText
                  value={
                    q.accepted?.join(" | ") ??
                    (q.type === "boolean"
                      ? q.options.map(
                          (v, i) =>
                            v +
                            ": " +
                            (q.correct!.includes(i) ? "Đúng" : "Sai"),
                        )
                      : q.correct.map((n) => q.options[n])
                    ).join(", ")
                  }
                />
              </p>
            )}
            {q.bookmarkable && (
              <button
                onClick={() =>
                  task(
                    () => api.post("/bookmarks/" + id, { index: i }),
                    "Đã lưu vào sổ tay",
                  )
                }
              >
                Lưu câu sai
              </button>
            )}
            {q.explanation && (
              <p>
                <RichText value={q.explanation} />
              </p>
            )}
          </section>
        ),
      )}
      <Link to="/">Về FoxExam</Link>
    </main>
  );
}
