import { temporary } from "../services/storage";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { get } from "../services/api";
import { Foxy, LevelBar, Party, play, type Level } from "./SmartKit";
import type { Result } from "../types";
export type Memory = {
  star?: boolean;
  tag?: string;
  note?: string;
  mastered?: boolean;
  due?: string;
  days?: number;
  history?: { at: string; rating: number }[];
};
export type Item = {
  ref: string;
  attempt: string;
  text: string;
  options: string[];
  type: string;
  material: string;
  key: string[];
  explanation: string;
  answer: number[] | string;
  subject: string;
  topic: string;
  wrong: number;
  reviews: number;
  last?: string;
  memory?: Memory;
  retry: boolean;
};
export type Card = Memory & {
  _id: string;
  deck: string;
  front: string;
  back: string;
  ref?: string;
};
type Activity = {
  id: string;
  title: string;
  done: boolean;
  at: string;
  code?: string;
  progress: number;
  size: number;
  score?: number;
  max: number;
};
export type Profile = Level & {
  recent: Activity[];
  active: Activity[];
  completed: number;
  types: { name: string; n: number; hits: number }[];
  sourceXP: number;
  goal: number;
  today: string;
  dates: Record<string, number>;
  current: number;
  longest: number;
  rank: boolean;
  count: number;
  hits: number;
  seconds: number;
  best: number;
  perfectRecord: number;
  resume?: string;
  stats: {
    name: string;
    subject: string;
    topic: boolean;
    n: number;
    hits: number;
  }[];
  trend: { date: string; n: number; hits: number }[];
  ledger: {
    _id: string;
    xp: number;
    source: string;
    event: string;
    at: string;
  }[];
  library: Item[];
  cards: Card[];
  rows: {
    name: string;
    count: number;
    tier: number;
    goal: number;
    at: string | null;
  }[];
};
export const due = (i: Item) =>
  i.retry &&
  (i.memory?.due
    ? Date.parse(i.memory.due) <= Date.now()
    : !!i.wrong && !i.memory?.mastered);
export function StudySummary({ r }: { r: Result }) {
  const path = "/smart/profile?source=" + r._id;
  const { data: d } = useQuery({
    queryKey: [path],
    queryFn: () => get<Profile>(path),
    enabled: !!r.student,
    refetchOnMount: "always",
  });
  const weak = d?.stats.filter(
    (s) => s.topic && s.n >= 5 && s.hits / s.n < 0.6,
  );
  const won =
    d?.rows.filter(
      (b) => b.at && b.at >= r.startedAt! && b.at <= r.submittedAt!,
    ) ?? [];
  const up =
    d && d.sourceXP > d.progress && d.level > 1 && d.recent[0]?.id === r._id;
  useEffect(() => {
    if (
      !d ||
      !r.student ||
      (!won.length && !up) ||
      temporary.getItem("celebrated-" + r._id)
    )
      return;
    temporary.setItem("celebrated-" + r._id, "1");
    const t = setTimeout(() => play(up ? "up" : "badge"), 800);
    return () => clearTimeout(t);
  }, [!!d, r._id]);
  return (
    <section className="sl-result panel">
      <div className="sl-row">
        <Foxy pose={up ? 7 : 9} size={105} />
        <div>
          <h2>Hoàn thành luyện tập</h2>
          <p>
            {r.total} câu · Combo tốt nhất {r.best}
          </p>
          {r.correctCount != null && (
            <strong>
              {Math.round((100 * r.correctCount) / r.total!)}% chính xác
            </strong>
          )}
        </div>
      </div>
      {d && (
        <>
          <h3>+{d.sourceXP} XP trong lượt này</h3>
          {up && (
            <div className="sl-unlock">
              <Party />
              Chúc mừng bạn lên cấp {d.level} · {d.title}!
            </div>
          )}
          <LevelBar data={d} />
          <p>
            {d.goal
              ? "Hôm nay " + (d.dates[d.today] ?? 0) + " / " + d.goal + " câu"
              : "Đang tạm dừng mục tiêu"}{" "}
            · {d.library.filter(due).length} câu đến hạn ôn
          </p>
          {won.map((b) => (
            <div className="sl-unlock" key={b.name + b.goal}>
              <Foxy pose={8} size={44} />
              Mở khóa · {b.name} {b.goal}
            </div>
          ))}
          {!!weak?.length && (
            <p>Nên ôn tiếp · {weak.map((s) => s.name).join(", ")}</p>
          )}
          <Link to="/app?tab=1">Mở sổ tay câu sai</Link>
        </>
      )}
      {!r.student && (
        <p>
          <Link to="/register">Tạo tài khoản học sinh</Link> để lưu quá trình
          học cho lần sau.
        </p>
      )}
      <div className="sl-row">
        {r.code && r.canStart !== false && (
          <Link
            className="primary"
            to={
              r.examType === "class"
                ? "/app/exams/" + r.examId
                : "/join/" + r.code
            }
          >
            Luyện tập lại
          </Link>
        )}
        {r.student && <Link to="/app">Tổng quan</Link>}
      </div>
    </section>
  );
}
