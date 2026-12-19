import { temporary } from "../services/storage";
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
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { api, cache, message, useData } from "../services/api";
import { AnswerInput, complete } from "./AnswerInput";
import { practiceActions } from "./practiceActions";
import { Logo } from "./ui";
import { questionPosition } from "./sections";
import type { Answer, Run } from "../types";
export function PracticeRoom({ run }: { run: Run }) {
  const nav = useNavigate(),
    path = "/attempts/" + run._id,
    result = "/result/" + run._id;
  const review =
    run.status === "submitted" &&
    new URLSearchParams(location.search).has("review") &&
    !!run.retryWrong;
  const indices = review
    ? (run.reviewIndices ?? [])
    : run.questions.map((_, i) => i);
  const key = "fox-practice-" + run._id + (review ? "-review" : "");
  const revision = useRef(run.revision),
    sending = useRef(false);
  const [cursor, setCursor] = useState(
      review ? (run.reviewIndex ?? 0) : run.practiceIndex,
    ),
    index = indices[cursor],
    q = run.questions[index];
  const draftKey = key + ":" + run.revision;
  const [answer, setAnswer] = useState<Answer>(() => {
    if (!review && run.feedback) return run.answers[index];
    try {
      return (
        JSON.parse(temporary.getItem(draftKey) ?? "null") ??
        (q?.type === "short" ? "" : [])
      );
    } catch {
      return q?.type === "short" ? "" : [];
    }
  });
  const [busy, wait] = useState(false),
    [error, report] = useState("");
  const [feedback, show] = useState<Run["feedback"] | null>(
    review ? null : run.feedback,
  );
  const profile = useData<Level>("/smart/level", !!run.student);
  const [reward, give] = useState<
    (Level & { earned: number; up: boolean; goal: boolean }) | undefined
  >();
  const [score, setScore] = useState({
    combo: run.combo ?? 0,
    best: run.best ?? 0,
  });
  const stars = useData<number[]>("/smart/stars/" + run._id, !!run.canSave);
  const [changed, mark] = useState<number[]>();
  const saved = changed ?? stars.data ?? [];
  const [time, tick] = useState(Date.now());
  const elapsed = Math.max(
    0,
    Math.floor((time - Date.parse(run.startedAt)) / 1000),
  );
  useEffect(() => {
    if (review) return;
    if (run.status === "submitted") {
      nav(result, { replace: true });
      return;
    }
    const t = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(t);
  }, [review, run.status, nav, result]);
  const drawer = useRef<HTMLDialogElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  function edit(value: Answer) {
    setAnswer(value);
    show(null);
    give(undefined);
    try {
      temporary.setItem(
        key + ":" + revision.current,
        JSON.stringify(value),
      );
    } catch {
      /* Draft storage may be disabled. */
    }
  }
  async function act(action: "check" | "skip" | "next") {
    if (sending.current || !q) return;
    sending.current = true;
    wait(true);
    report("");
    const before = revision.current;
    try {
      const { data } = await api.post(path + "/practice", {
        index,
        action,
        answer: action === "check" ? answer : undefined,
        sync: {
          revision: before,
          review,
          id: crypto.randomUUID().replaceAll("-", ""),
        },
      });
      revision.current = data.revision;
      try {
        temporary.removeItem(key + ":" + before);
      } catch {}
      void cache.invalidateQueries({
        predicate: (x) =>
          /^\/(smart\/profile|statistics|attempts\/history)/.test(
            String(x.queryKey[0]),
          ),
        refetchType: "none",
      });
      if (action === "check") {
        show(data);
        if (data.first) setScore({ combo: data.combo, best: data.best });
        give(data.reward);
        if (data.reward) cache.setQueryData(["/smart/level"], data.reward);
        play(
          !data.correct
            ? "no"
            : data.reward?.up
              ? "up"
              : data.reward?.goal
                ? "goal"
                : data.first && milestones[data.combo]
                  ? String(data.combo)
                  : "yes",
        );
      } else if (cursor + 1 === indices.length) {
        play("finish");
        cache.removeQueries({ queryKey: [path + "/result"] });
        nav(result, { replace: true });
      } else {
        if (!feedback) setScore((s) => ({ ...s, combo: 0 }));
        setCursor(cursor + 1);
        show(null);
        give(undefined);
        setAnswer(
          run.questions[indices[cursor + 1]].type === "short" ? "" : [],
        );
      }
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 409)
        location.reload();
      else report("Chưa đồng bộ. " + message(e) + " Hãy thử lại.");
    } finally {
      sending.current = false;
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
        event.shiftKey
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
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [cursor]);
  if (!q) return <Link to={result}>Xem kết quả</Link>;
  const personal = reward ?? profile.data;
  const actions = practiceActions(feedback?.correct);
  const labels = {
    check: "Kiểm tra",
    skip: "Bỏ qua",
    retry: "Thử lại",
    next: cursor + 1 === indices.length ? "Hoàn thành" : "Câu tiếp theo",
  };
  const celebrate =
    feedback && (reward?.up || reward?.goal || !!milestones[score.combo]);
  return (
    <main className="exam-room smart-room">
      <header className="exam-toolbar">
        <div className="exam-toolbar-inner">
          <Logo />
          <strong>{run.title}</strong>
          {!review && (
            <time className="exam-clock" aria-label="Thời gian luyện tập">
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
            </time>
          )}
          <AudioControls />
          <Link aria-label="Thoát luyện tập" to={run.student ? "/app" : "/"}>
            <LogOut size={20} />
          </Link>
        </div>
      </header>
      <div className="practice-body">
        <div className="practice-scroll" ref={scroll}>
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
                    <li
                      key={n}
                      aria-current={k === cursor ? "step" : undefined}
                    >
                      Câu {k + 1} ·{" "}
                      {k === cursor
                        ? "Đang làm"
                        : k < cursor
                          ? "Đã qua"
                          : "Chưa làm"}
                    </li>
                  ))}
                </ol>
                <button onClick={() => drawer.current?.close()}>
                  Tiếp tục
                </button>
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
                edit(v);
              }}
            />
          </section>
        </div>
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
        <div className="actions">
          {actions.map((action, i) => (
            <button
              key={action}
              className={i === actions.length - 1 ? "primary" : undefined}
              disabled={busy || (action === "check" && !complete(q, answer))}
              onClick={(event) => {
                if (event.detail > 1) return;
                if (action === "retry") edit(q.type === "short" ? "" : []);
                else act(action);
              }}
            >
              {labels[action]}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
