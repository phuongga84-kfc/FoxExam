import { RichText } from "./RichText";
import { questionPosition } from "./sections";
import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { AnswerInput, complete } from "./AnswerInput";
import {
  Check,
  Flag,
  ListChecks,
  X,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Forward,
} from "lucide-react";
import type { Run, Answer } from "../types";

type Props = {
  run: Run;
  answers: Answer[];
  flags: number[];
  disabled: boolean;
  onAnswer: (question: number, option: Answer) => void;
  onFlag: (question: number) => void;
};

const QuestionCard = memo(function QuestionCard({
  run,
  n,
  answer,
  marked,
  disabled,
  onAnswer,
  onFlag,
}: Omit<Props, "answers" | "flags"> & {
  n: number;
  answer: Answer;
  marked: boolean;
}) {
  const position = questionPosition(run, n),
    q = run.questions[n];
  return (
    <section
      id={"exam-question-" + n}
      tabIndex={-1}
      className="exam-question"
      aria-labelledby={"exam-title-" + n}
    >
      {position.first && position.heading && (
        <h2 className="exam-section-title">{position.heading}</h2>
      )}
      {position.first && <RichText value={position.material ?? ""} />}
      <header>
        <strong>Câu {String(position.number).padStart(2, "0")}</strong>
        <small>{q.points} điểm</small>
        <button
          aria-label={"Đánh dấu câu " + position.number}
          aria-pressed={marked}
          disabled={disabled}
          onClick={() => onFlag(n)}
        >
          <Flag size={17} fill={marked ? "currentColor" : "none"} />
          {marked ? "Đã đánh dấu" : "Đánh dấu"}
        </button>
      </header>
      <h2 id={"exam-title-" + n}>
        <RichText value={q.text} />
      </h2>
      <AnswerInput
        q={q}
        n={n}
        answer={answer}
        disabled={disabled}
        onChange={(a) => onAnswer(n, a)}
      />
    </section>
  );
});

export const QuestionSheet = memo(function QuestionSheet({
  run,
  answers,
  flags,
  disabled,
  onAnswer,
  onFlag,
}: Props) {
  const [current, setCurrent] = useState(0),
    [filter, setFilter] = useState("all"),
    [auto, setAuto] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null),
    sheet = useRef<HTMLDivElement>(null);
  const positions = useMemo(
    () => run.questions.map((_, i) => questionPosition(run, i)),
    [run],
  );
  const done = useMemo(
    () => answers.map((a, i) => complete(run.questions[i], a)),
    [answers, run],
  );
  const nextBlank = done.findIndex((value, i) => !value && i > current);
  const blank = nextBlank < 0 ? done.indexOf(false) : nextBlank;
  useEffect(() => {
    const nodes =
      sheet.current?.querySelectorAll<HTMLElement>(".exam-question");
    if (!nodes?.length) return;
    let frame = 0;
    function scroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let low = 0,
          high = nodes!.length;
        const top =
          (document.querySelector(".exam-toolbar")?.clientHeight ?? 80) + 32;
        while (low < high) {
          const mid = Math.floor((low + high) / 2);
          if (nodes![mid].getBoundingClientRect().top <= top) low = mid + 1;
          else high = mid;
        }
        const focused = document.activeElement;
        const atEnd =
          window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2;
        if (atEnd && focused?.classList.contains("exam-question")) return;
        setCurrent(Math.max(0, low - 1));
      });
    }
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, [run._id]);
  function jump(i: number) {
    setCurrent(i);
    drawer.current?.close();
    const card = document.getElementById("exam-question-" + i);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
  }
  const visible = positions.flatMap((_, i) =>
    filter === "all" || (filter === "marked" ? flags.includes(i) : !done[i])
      ? [i]
      : [],
  );
  function navigator(inDrawer: boolean) {
    return (
      <>
        <div className="exam-map-heading">
          <ListChecks size={20} />
          <h2>Danh sách câu hỏi</h2>
          {inDrawer && (
            <button
              aria-label="Đóng danh sách"
              onClick={() => drawer.current?.close()}
            >
              <X size={18} />
            </button>
          )}
        </div>
        <div className="exam-filters">
          {Object.entries({
            all: "Tất cả",
            blank: "Chưa trả lời",
            marked: "Đã đánh dấu",
          }).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="exam-index">
          {!visible.length && (
            <small className="section-index-title">
              {filter === "marked"
                ? "Chưa đánh dấu câu nào."
                : "Đã trả lời tất cả các câu."}
            </small>
          )}
          {visible.map((i, j) => (
            <Fragment key={i}>
              {positions[i].part &&
                positions[i].part !== positions[visible[j - 1]]?.part && (
                  <strong className="section-index-title">
                    {positions[i].heading || "Phần " + positions[i].part}
                  </strong>
                )}
              <button
                aria-label={
                  "Tới câu " +
                  positions[i].number +
                  (flags.includes(i) ? ", đã đánh dấu" : "") +
                  (done[i] ? ", đã trả lời" : ", chưa trả lời")
                }
                aria-current={current === i ? "location" : undefined}
                data-done={done[i]}
                data-marked={flags.includes(i)}
                onClick={() => jump(i)}
              >
                {positions[i].number}
                {flags.includes(i) ? (
                  <Flag size={12} aria-hidden />
                ) : done[i] ? (
                  <Check size={13} aria-hidden />
                ) : null}
              </button>
            </Fragment>
          ))}
        </div>
        <div className="exam-legend">
          <span>
            <i />
            Chưa trả lời
          </span>
          <span>
            <Check size={14} />
            Đã trả lời
          </span>
          <span>
            <Flag size={13} />
            Đánh dấu
          </span>
        </div>
        <button disabled={blank < 0} onClick={() => jump(blank)}>
          <Forward size={16} />
          Câu chưa trả lời tiếp theo
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={auto}
            onChange={(ev) => setAuto(ev.target.checked)}
          />
          Tự chuyển sau câu một đáp án
        </label>
      </>
    );
  }
  return (
    <div className="exam-layout">
      <div
        className="exam-stack"
        ref={sheet}
        onChange={(ev) => {
          const el = ev.target;
          if (
            auto &&
            el instanceof HTMLInputElement &&
            el.type === "radio" &&
            el.name.startsWith("answer-")
          ) {
            const next = Number(el.name.slice(7)) + 1;
            if (next < answers.length) jump(next);
          }
        }}
      >
        {run.questions.map((q, n) => (
          <QuestionCard
            key={q.questionId ?? n}
            run={run}
            n={n}
            marked={flags.includes(n)}
            answer={answers[n]}
            disabled={disabled}
            onAnswer={onAnswer}
            onFlag={onFlag}
          />
        ))}
      </div>
      <aside className="exam-map">{navigator(false)}</aside>
      <nav className="exam-nav" aria-label="Điều hướng câu hỏi">
        <button
          aria-label="Câu trước"
          disabled={!current}
          onClick={() => jump(current - 1)}
        >
          <ChevronLeft size={18} />
          Trước
        </button>
        <button
          aria-label="Mở danh sách câu hỏi"
          onClick={() => drawer.current?.showModal()}
        >
          <LayoutGrid size={17} />
          Danh sách
        </button>
        <button
          className="primary"
          aria-label="Câu tiếp theo"
          disabled={current === answers.length - 1}
          onClick={() => jump(current + 1)}
        >
          Tiếp
          <ChevronRight size={18} />
        </button>
      </nav>
      <dialog
        className="exam-drawer"
        ref={drawer}
        aria-label="Danh sách câu hỏi"
      >
        {navigator(true)}
      </dialog>
    </div>
  );
});
