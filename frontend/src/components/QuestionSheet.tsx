import {RichText} from "../components/RichText";
import { questionPosition } from "./sections";
import { Fragment, memo, useEffect, useRef, useState } from "react";
import {AnswerInput,complete} from "./AnswerInput";
import type {Answer} from "../types";
import { Flag, ListChecks, X, LayoutGrid } from "lucide-react";
import type { Run } from "../types";

type Props = {
  run: Run;
  answers: Answer[];
  flags: number[];
  disabled: boolean;
  onAnswer: (question: number, option: Answer) => void;
  onFlag: (question: number) => void;
};

export const QuestionSheet = memo(function QuestionSheet({
  run,
  answers,
  flags,
  disabled,
  onAnswer,
  onFlag,
}: Props) {
  const [current, setCurrent] = useState(0);
  const sheet = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const answered = answers.filter((a,i) => complete(run.questions[i],a)).length;
  useEffect(() => {
    const nodes =
      sheet.current?.querySelectorAll<HTMLElement>(".exam-question");
    if (!nodes?.length) return;
    let frame = 0;
    function update() {
      let low = 0,
        high = nodes!.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (nodes![mid].getBoundingClientRect().top <= 120) low = mid + 1;
        else high = mid;
      }
      setCurrent(Math.max(0, low - 1));
    }
    function scroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
    };
  }, [run._id]);
  function jump(i: number) {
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
  const positions = run.questions.map((_, i) => questionPosition(run, i));
  function navigator(inDrawer: boolean) {
    return (
      <>
        <div className="exam-map-heading">
          <ListChecks size={19} />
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
        <div className="exam-count">
          <strong>
            {answered}
            <span> / {run.questions.length}</span>
          </strong>
          <small>câu đã trả lời</small>
        </div>
        <progress
          aria-label="Tiến độ làm bài"
          max={run.questions.length}
          value={answered}
        />
        <div className="exam-index">
          {run.questions.map((_, i) => (
            <Fragment key={i}>
              {positions[i].first && (
                <strong className="section-index-title">
                  {positions[i].heading || "Phần " + positions[i].part}
                </strong>
              )}
              <button
                key={i}
                aria-label={
                  "Tới câu " +
                  positions[i].number +
                  (flags.includes(i) ? ", đã đánh dấu" : "") +
                  (complete(run.questions[i],answers[i]) ? ", đã trả lời" : "")
                }
                aria-current={current === i ? "location" : undefined}
                data-done={Boolean(complete(run.questions[i],answers[i]))}
                onClick={() => jump(i)}
              >
                {String(positions[i].number).padStart(2, "0")}
                {flags.includes(i) && <Flag size={10} aria-hidden />}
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
            <i />
            Đã trả lời
          </span>
          <span>
            <Flag size={13} />
            Đánh dấu
          </span>
        </div>
      </>
    );
  }
  return (
    <div className="exam-layout">
      <div className="exam-stack" ref={sheet}>
        {run.questions.map((q, n) => (
          <section
            id={"exam-question-" + n}
            key={n}
            tabIndex={-1}
            className="exam-question"
            aria-labelledby={"exam-title-" + n}
          >
            {positions[n].first && positions[n].heading && (
              <h2 className="exam-section-title">{positions[n].heading}</h2>
            )}
            {positions[n].first && <RichText value={positions[n].material??""}/>}
            <header>
              <strong>
                Câu {String(positions[n].number).padStart(2, "0")}
              </strong>
              <small>{q.points} điểm</small>
              <button
                aria-label={"Đánh dấu câu " + positions[n].number}
                aria-pressed={flags.includes(n)}
                disabled={disabled}
                onClick={() => onFlag(n)}
              >
                <Flag size={16} />
              </button>
            </header>
            <h2 id={"exam-title-" + n}><RichText value={q.text}/></h2>
            <AnswerInput q={q} n={n} answer={answers[n]} disabled={disabled} onChange={a=>onAnswer(n,a)}/>
          </section>
        ))}
      </div>
      <aside className="exam-map">{navigator(false)}</aside>
      <button
        className="exam-fab"
        onClick={() => drawer.current?.showModal()}
        aria-label="Mở danh sách câu hỏi"
      >
        <LayoutGrid size={18} />
        {answered}/{run.questions.length}
      </button>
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
