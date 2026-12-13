import {
  AudioControls,
  Combo,
  Foxy,
  milestones,
  Party,
  play,
  type Level,
} from "./SmartKit";
import { Bookmark, LogOut } from "lucide-react";
import { RichText } from "../components/RichText";
import { useEffect, useRef, useState } from "react";
import { practiceFeedback } from "../../../backend/src/services/grading";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { api, cache, message, useData } from "../services/api";
import { AnswerInput, complete } from "./AnswerInput";
import { Logo, State } from "./ui";
import { questionPosition } from "./sections";
import type { Answer, Run, Result } from "../types";
type Operation = {
  id: string;
  index: number;
  action: "check" | "next" | "skip";
  answer?: Answer;
};
type Progress = {
  combo?: number;
  best?: number;
  revision: number;
  cursor: number;
  first?: Answer;
  finishing: boolean;
  pending: Operation[];
};

function restore(key: string, run: Run, review: boolean): Progress {
  try {
    const saved: Progress = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      saved &&
      Array.isArray(saved.pending) &&
      (saved.pending.length ||
        saved.finishing ||
        saved.revision >= run.revision)
    )
      return saved;
  } catch {}
  return {
    revision: run.revision,
    cursor: review ? (run.reviewIndex ?? 0) : run.practiceIndex,
    first:
      !review && run.checked.includes(run.practiceIndex)
        ? run.answers[run.practiceIndex]
        : undefined,
    finishing: false,
    pending: [],
  };
}
export function PracticeRoom({ run }: { run: Run }) {
  const nav = useNavigate(),
    path = "/attempts/" + run._id,
    result = "/result/" + run._id;
  const review =
    run.status === "submitted" &&
    new URLSearchParams(location.search).has("review") &&
    !!run.retryWrong;
  const history = useData<Result>(
    path + "/result",
    review && !run.reviewIndices,
  );
  const indices = review
    ? (run.reviewIndices ?? history.data?.reviewIndices ?? [])
    : run.questions.map((_, i) => i);
  const key = "fox-practice-" + run._id + (review ? "-review" : "");
  const [initial] = useState(() => restore(key, run, review));
  const progress = useRef(initial),
    syncing = useRef<Promise<void> | null>(null),
    mounted = useRef(false);
  const [cursor, setCursor] = useState(initial.cursor),
    index = indices[cursor],
    q = run.questions[index];
  const [answer, setAnswer] = useState<Answer>(
    initial.first ?? (review ? [] : (run.answers[index] ?? [])),
  );
  const [busy, wait] = useState(initial.finishing),
    [error, report] = useState("");
  const [feedback, show] = useState<NonNullable<Run["feedback"]> | null>(() =>
    initial.first !== undefined && q?.grading
      ? practiceFeedback({ ...q, ...q.grading }, initial.first)
      : !review && !run.practiceSync
        ? (run.feedback ?? null)
        : null,
  );
  const profile = useData<Level>("/smart/level", !!run.student);
  const [reward, give] = useState<
    (Level & { earned: number; up: boolean; goal: boolean }) | undefined
  >();
  const [score, setScore] = useState({
    combo: initial.combo ?? run.combo ?? 0,
    best: initial.best ?? run.best ?? 0,
  });
  const stars = useData<number[]>("/smart/stars/" + run._id, !!run.canSave);
  const [changed, mark] = useState<number[]>();
  const saved = changed ?? stars.data ?? [];
  const [time, tick] = useState(Date.now());
  const remaining = Math.max(
    0,
    Math.ceil((Date.parse(run.deadline) - time) / 1000),
  );
  useEffect(() => {
    if (review) return;
    if (run.status === "submitted") {
      sessionStorage.removeItem(key);
      nav(result, { replace: true });
      return;
    }
    const t = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(t);
  }, [review, run.status, nav, result]);
  useEffect(() => {
    if (review || remaining || run.status === "submitted") return;
    let active = true;
    const finish = () =>
      api
        .post(path + "/submit")
        .then(() => {
          if (active) {
            sessionStorage.removeItem(key);
            cache.removeQueries({ queryKey: [path], exact: true });
            nav(result, { replace: true });
          }
        })
        .catch((e) => report(message(e)));
    void finish();
    const t = setInterval(finish, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [review, remaining === 0, path, result, nav, run.status]);
  function save() {
    const encoded = JSON.stringify(progress.current);
    try {
      sessionStorage.setItem(key, encoded);
    } catch {
      sessionStorage.removeItem("fox-practice-paper-" + run._id);
      try {
        sessionStorage.setItem(key, encoded);
      } catch {
        report(
          "Bộ nhớ trình duyệt đã đầy. Hãy giữ tab mở cho đến khi đồng bộ xong.",
        );
      }
    }
  }
  function drain() {
    if (!navigator.onLine && progress.current.pending.length) {
      report("Đang chờ kết nối để đồng bộ tiến độ.");
      return Promise.resolve();
    }
    if (!syncing.current) {
      syncing.current = flush().finally(() => {
        syncing.current = null;
      });
    }
    return syncing.current;
  }
  async function flush() {
    if (!mounted.current) return;
    const state = progress.current;
    if (!state.pending.length && !state.finishing) return;
    try {
      while (mounted.current && state.pending.length) {
        const { id, ...action } = state.pending[0];
        const { data } = await api.post(path + "/practice", {
          ...action,
          sync: { id, revision: state.revision, review },
        });
        if (!mounted.current) return;
        state.revision = data.revision;
        state.pending.shift();
        save();
        if (run.student && data.reward) {
          cache.setQueryData(["/smart/level"], data.reward);
          // A slow response can arrive several questions after the check.
          if (!state.finishing && action.index === state.cursor) {
            give(data.reward);
            if (data.reward.up) play("up");
            else if (data.reward.goal) play("goal");
          }
        }
      }
      if (!mounted.current) return;
      report("");
      if (state.finishing) {
        sessionStorage.removeItem(key);
        cache.removeQueries({ queryKey: [path], exact: true });
        cache.removeQueries({ queryKey: [path + "/result"], exact: true });
        nav(result, { replace: true });
      }
    } catch (e) {
      if (!mounted.current) return;
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        // The server checks the operation ID before reporting a revision conflict.
        sessionStorage.removeItem(key);
        location.reload();
      } else report("Đang chờ đồng bộ tiến độ. " + message(e));
    }
  }
  useEffect(() => {
    mounted.current = true;
    void drain();
    const retry = () => void drain();
    const timer = setInterval(retry, 3000);
    window.addEventListener("online", retry);
    window.addEventListener("offline", retry);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener("online", retry);
      window.removeEventListener("offline", retry);
    };
  }, [key]);
  const lock = useRef(false),
    drawer = useRef<HTMLDialogElement>(null);
  function react(
    ok: boolean,
    first: boolean,
    data?: { combo: number; best: number; reward?: typeof reward },
  ) {
    const state = progress.current;
    const n = first ? (data?.combo ?? (ok ? score.combo + 1 : 0)) : score.combo;
    if (first) {
      state.combo = n;
      state.best = data?.best ?? Math.max(score.best, n);
      setScore({ combo: n, best: state.best });
      give(data?.reward);
      if (data?.reward) cache.setQueryData(["/smart/level"], data.reward);
    }
    play(
      data?.reward?.up
        ? "up"
        : data?.reward?.goal
          ? "goal"
          : !ok
            ? "no"
            : first && milestones[n]
              ? String(n)
              : "yes",
    );
  }
  async function act(action: Operation["action"]) {
    if (
      busy ||
      lock.current ||
      progress.current.finishing ||
      cursor !== progress.current.cursor ||
      (!review && Date.now() >= Date.parse(run.deadline))
    )
      return;
    const state = progress.current;
    if (action !== "check") {
      give(undefined);
      if (action === "skip" && !feedback) {
        state.combo = 0;
        setScore((s) => ({ ...s, combo: 0 }));
      }
      if (cursor + 1 === indices.length) play("finish");
    }
    if (action !== "check" || (run.practiceSync && q.grading)) {
      if (action === "check") {
        const f = practiceFeedback({ ...q, ...q.grading! }, answer);
        react(f.correct, !review && state.first === undefined);
        show(f);
        if (review || state.first !== undefined) return;
        state.first = answer;
      } else if (cursor + 1 === indices.length) {
        state.finishing = true;
        wait(true);
      } else {
        state.cursor = cursor + 1;
        state.first = undefined;
        setCursor(state.cursor);
        setAnswer(
          run.questions[indices[state.cursor]].type === "short" ? "" : [],
        );
        show(null);
      }
      state.pending.push({
        id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(""),
        index,
        action,
        ...(action === "check" ? { answer } : {}),
      });
      save();
      void drain();
      return;
    }
    lock.current = true;
    wait(true);
    report("");
    try {
      // Hidden keys require a server check, but navigation still runs in the background.
      if (state.pending.length) await drain();
      if (!mounted.current || state.pending.length) return;
      const { data } = await api.post(path + "/practice", { index, action, answer });
      state.revision = data.revision;
      react(data.correct, !!data.first, data);
      show(data);
    } catch (e) {
      report(message(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        drawer.current?.open ||
        !q ||
        busy ||
        event.repeat ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (!review && !remaining)
      )
        return;
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        target.closest('dialog,textarea,select,[contenteditable="true"]')
      )
        return;
      if (event.key === "Enter") {
        if (
          (target.closest("button,a") && !target.closest(".truth-row")) ||
          (!feedback && !complete(q, answer))
        )
          return;
        event.preventDefault();
        void act(feedback ? "next" : "check");
        return;
      }
      if (feedback || (q.type !== "single" && q.type !== "multiple")) return;
      if (
        !/^\d$/.test(event.key) ||
        target.closest('input:not([type="radio"]):not([type="checkbox"])')
      )
        return;
      const option = (Number(event.key) || 10) - 1;
      if (option >= q.options.length) return;
      event.preventDefault();
      const input = document.querySelectorAll<HTMLInputElement>(
        ".practice-body .exam-option input",
      )[option];
      input?.focus();
      input?.click();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  useEffect(() => {
    if (!review && remaining === 30) play("warning");
  }, [remaining, review]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [cursor]);
  useEffect(() => {
    if (feedback)
      document
        .querySelector(".practice-body .response")
        ?.scrollIntoView({ block: "nearest" });
  }, [feedback]);
  if (review && !run.reviewIndices && !history.data)
    return <State loading={history.isLoading} error={history.error} />;
  if (!q) return <Link to={result}>Xem kết quả</Link>;
  const personal = reward ?? profile.data;
  const celebrate =
    feedback && (reward?.up || reward?.goal || !!milestones[score.combo]);
  return (
    <main className="exam-room smart-room">
      <header className="exam-toolbar">
        <div className="exam-toolbar-inner">
          <Logo />
          <strong>{run.title}</strong>
          {!review && (
            <time className="exam-clock" data-urgent={remaining < 300}>
              {Math.floor(remaining / 60)}:
              {String(remaining % 60).padStart(2, "0")}
            </time>
          )}
          <AudioControls />
          <Link
            aria-label="Thoát luyện tập"
            to={run.student ? "/app/smart" : "/"}
          >
            <LogOut size={20} />
          </Link>
        </div>
      </header>
      <div className="practice-body">
        <div className="sl-top">
          <Foxy
            pose={
              feedback
                ? reward?.up
                  ? 7
                  : feedback.correct
                    ? score.combo >= 3
                      ? 6
                      : 2
                    : 3
                : cursor
                  ? 4
                  : 0
            }
            size={76}
          />
          <div>
            <button
              className="sl-index"
              aria-label="Danh sách câu hỏi"
              onClick={() => drawer.current?.showModal()}
            >
              {review ? "Ôn lại câu sai" : "Luyện tập"} · {cursor + 1}/
              {indices.length} ▾
            </button>
            <dialog ref={drawer} className="sl-dialog">
              <h2>Tiến độ luyện tập</h2>
              <p>Làm theo thứ tự để giữ kết quả lần đầu.</p>
              <ol>
                {indices.map((n, k) => (
                  <li key={n} aria-current={k === cursor ? "step" : undefined}>
                    Câu {k + 1} ·{" "}
                    {k === cursor
                      ? "Đang làm"
                      : k < cursor
                        ? "Đã qua"
                        : "Chưa làm"}
                  </li>
                ))}
              </ol>
              <button onClick={() => drawer.current?.close()}>Tiếp tục</button>
            </dialog>
            {run.student && personal && (
              <b>
                Cấp {personal.level} · {personal.xp} XP
              </b>
            )}
            <progress
              max={indices.length}
              value={cursor + Number(!!feedback)}
              aria-label="Tiến độ luyện tập"
            />
          </div>
          {!review && <Combo value={score.combo} best={score.best} />}
        </div>
        <section
          key={cursor}
          data-correct={feedback?.correct}
          className="exam-question"
        >
          <small>{questionPosition(run, index).heading}</small>
          <header>
            <strong>Câu {questionPosition(run, index).number}</strong>
            {run.canSave && !review && (
              <button
                aria-label="Đánh dấu câu hỏi"
                aria-pressed={saved.includes(index)}
                onClick={async () => {
                  try {
                    const star = !saved.includes(index);
                    if (progress.current.pending.length) await drain();
                    if (!mounted.current || progress.current.pending.length) return;
                    await api.post("/smart/memory", {
                      attempt: run._id,
                      index,
                      star,
                    });
                    mark(
                      star
                        ? [...saved, index]
                        : saved.filter((i) => i !== index),
                    );
                  } catch (e) {
                    report(message(e));
                  }
                }}
              >
                <Bookmark
                  size={18}
                  fill={saved.includes(index) ? "currentColor" : "none"}
                />
              </button>
            )}
          </header>
          <RichText value={questionPosition(run, index).material ?? ""} />
          <h2>
            <RichText value={q.text} />
          </h2>
          <AnswerInput
            q={q}
            n={index}
            answer={answer}
            disabled={busy || !!feedback}
            onChange={(v) => {
              play("select");
              setAnswer(v);
            }}
          />
        </section>
        {feedback && (
          <section
            role="status"
            className={"response " + (feedback.correct ? "right" : "wrong")}
          >
            {celebrate && <Party />}
            <Foxy pose={reward?.up ? 7 : feedback.correct ? 2 : 3} size={64} />
            <div>
              <h2>{feedback.correct ? "Chính xác!" : "Chưa chính xác"}</h2>
              {!feedback.correct && (
                <p>Thử nhìn lại dữ kiện một lần nữa nhé.</p>
              )}
              {feedback.correct && milestones[score.combo] && (
                <strong>{milestones[score.combo]}!</strong>
              )}
              {!!reward?.earned && (
                <b className="earned">
                  {" "}
                  +{reward.earned} XP{" "}
                  {reward.up &&
                    " · Lên cấp " + reward.level + " · " + reward.title}
                  {reward.goal && " · Đạt mục tiêu hôm nay!"}
                </b>
              )}
              {!!feedback.key.length && (
                <p>
                  Đáp án: <RichText value={feedback.key.join(" · ")} />
                </p>
              )}
              <RichText value={feedback.explanation} />
            </div>
          </section>
        )}
        {error && <p role="alert">{error}</p>}
        <div
          className="actions"
          style={feedback ? { position: "static" } : undefined}
        >
          {!feedback ? (
            <>
              <button disabled={busy} onClick={() => act("skip")}>
                Bỏ qua
              </button>
              <button
                className="primary"
                disabled={busy || !complete(q, answer)}
                onClick={() => act("check")}
              >
                Kiểm tra
              </button>
            </>
          ) : (
            <>
              {!feedback.correct && (
                <button
                  disabled={busy}
                  onClick={() => {
                    show(null);
                    setAnswer(q.type === "short" ? "" : []);
                  }}
                >
                  Thử lại
                </button>
              )}
              <button
                className="primary"
                disabled={busy}
                onClick={() => act("next")}
              >
                {cursor + 1 === indices.length ? "Hoàn thành" : "Câu tiếp theo"}
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
