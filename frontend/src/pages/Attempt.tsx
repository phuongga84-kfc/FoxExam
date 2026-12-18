import { RichText } from "../components/RichText";
import { lazy, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { api, task, get } from "../services/api";
import { Head, Logo, State, date } from "../components/ui";
const Ranking = lazy(() =>
  import("../components/ExamReports").then((m) => ({ default: m.Ranking })),
);
import { questionPosition } from "../components/sections";
const StudySummary = lazy(() =>
  import("../components/StudySummary").then((m) => ({
    default: m.StudySummary,
  })),
);
const PracticeRoom = lazy(() =>
  import("../components/PracticeRoom").then((m) => ({
    default: m.PracticeRoom,
  })),
);
import type { Run, Result } from "../types";
import "../exam-room.css";
export function AttemptPage() {
  const { id } = useParams(),
    q = useQuery<Run>({
      queryKey: ["/attempts/" + id],
      networkMode: "always",
      retry: (count, error) =>
        !(axios.isAxiosError(error) && error.response?.status === 404) &&
        count < 1,
      queryFn: () => get<Run>("/attempts/" + id),
      gcTime: 0,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    });
  if (axios.isAxiosError(q.error) && q.error.response?.status === 428) {
    return <Navigate replace to={"/result/" + id} />;
  }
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
    <PracticeRoom key={id} run={q.data} />
  ) : (
    <State loading={q.isLoading} error={q.error} retry={q.refetch} />
  );
}
export function ResultPage() {
  const { id } = useParams(),
    [filter, select] = useState(""),
    path = "/attempts/" + id + "/result",
    q = useQuery<Result>({
      queryKey: [path],
      queryFn: () => get<Result>(path),
      refetchOnMount: "always",
    }),
    r = q.data;
  if (!r) return <State loading={q.isLoading} error={q.error} />;
  return (
    <main className="room">
      <Logo />
      <Head
        eyebrow={r.practice ? "KẾT QUẢ LUYỆN TẬP" : "LỊCH SỬ"}
        title={r.title!}
      />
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
          {r.name} · Hoàn thành lúc {date(r.submittedAt)} ·{" "}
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
              {s.score === undefined ? "—" : s.score + " / " + s.maxScore}
            </p>
          ))}
        </section>
      )}
      {r.essays?.length ? (
        <section className="panel">
          <h2>Điểm tự luận</h2>
          {r.objectivePoints !== undefined && (
            <p>Điểm phần khách quan (điểm gốc): {r.objectivePoints}</p>
          )}
          {r.essays.map((e) => (
            <p key={e.index}>
              Câu {e.index + 1} ·{" "}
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
          <summary>Bảng xếp hạng luyện tập</summary>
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
