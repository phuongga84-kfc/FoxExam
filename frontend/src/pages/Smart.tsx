import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Flame, Star, Target, Trophy, Zap } from "lucide-react";
import {
  api,
  cache,
  get,
  session,
  task,
  message,
  toast,
  useData,
} from "../services/api";
import { AudioControls, Foxy, LevelBar, play } from "../components/SmartKit";
import {
  type Profile,
  type Card,
  type Item,
  due,
} from "../components/StudySummary";
import {
  RichText,
  ContentTools,
  ImageAttemptContext,
} from "../components/RichText";
import { AnswerInput, complete } from "../components/AnswerInput";
import { State } from "../components/ui";
import type { Answer, Run } from "../types";
import "../exam-room.css";
import "../smart.css";

const tabs = [
  "Tổng quan",
  "Sổ tay",
  "Thẻ nhớ",
  "Thử thách",
  "Tiến bộ",
  "Huy hiệu",
  "Xếp hạng",
];
const modes = {
  adaptive: "Thích ứng",
  mistakes: "Câu từng sai",
  due: "Ôn hôm nay",
  saved: "Đã đánh dấu",
  speed: "Tăng tốc · 60 giây",
  survival: "Sinh tồn",
  perfect: "Chính xác 100%",
  random: "Ngẫu nhiên",
  infinite: "Không giới hạn",
};
const date = (s: string) => new Date(s).toLocaleDateString("vi-VN");
const percent = (n: number, d: number) =>
  d ? Math.round((100 * n) / d) + "%" : "—";
const update = (path: string, data: unknown) =>
  task(() => api.post("/smart/" + path, data), "Đã lưu");
type Start = (mode: string, params?: Record<string, unknown>) => void;
type Game = {
  id: string;
  mode: keyof typeof modes;
  done: boolean;
  n: number;
  total: number;
  end?: string;
  elapsed: number;
  hits: number;
  lives: number;
  question?: Run["questions"][number] & { material: string; attempt: string };
  feedback?: {
    correct: boolean;
    key: string[];
    explanation: string;
    earned: number;
  };
};
export default function StudentDashboard() {
  const [params, set] = useSearchParams(),
    tab = tabs[Number(params.get("tab"))] ? Number(params.get("tab")) : 0,
    game = params.get("session");
  const [page, paginate] = useState(0),
    [busy, wait] = useState(false);
  const profile = useQuery({
    queryKey: ["/smart/profile", page],
    queryFn: () => get<Profile>("/smart/profile?page=" + page),
    enabled: !game,
  });
  const d = profile.data;
  const goto = (n: number) => set({ tab: String(n) });
  const resume = (id: string) => set({ tab: "3", session: id });
  const start: Start = async (mode, params = {}) => {
    if (busy) return;
    wait(true);
    try {
      const { data } = await api.post<Game>("/smart/sessions", {
        mode,
        ...params,
      });
      resume(data.id);
    } catch (e) {
      toast(message(e), true);
    } finally {
      wait(false);
    }
  };
  if (game)
    return (
      <Challenge
        key={game}
        id={game}
        exit={() => {
          goto(3);
          void cache.invalidateQueries({ queryKey: ["/smart/profile"] });
        }}
      />
    );
  if (!d)
    return profile.isLoading ? (
      <div className="sl-loading" role="status">
        <State loading />
        <Foxy pose={11} />
        Đang tải góc học tập…
      </div>
    ) : (
      <State loading={false} error={profile.error} retry={profile.refetch} />
    );
  return (
    <div className="smart">
      <div className="sl-row">
        <h1>Tổng quan học tập</h1>
        <Link to="/app/classes">Tham gia lớp</Link>
        <AudioControls />
      </div>
      <nav aria-label="Không gian luyện tập">
        {tabs.map((name, i) => (
          <button
            key={name}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => goto(i)}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="sl-grid" key={tab} aria-busy={busy}>
        {tab === 0 && <Home d={d} start={start} goto={goto} resume={resume} />}
        {tab === 1 && <Notebook d={d} start={start} />}
        {tab === 2 && <Cards d={d} />}
        {tab === 3 && <Modes d={d} start={start} />}
        {tab === 4 && <Analytics d={d} page={page} paginate={paginate} />}
        {tab === 5 && <Badges d={d} />}
        {tab === 6 && <Ranking d={d} />}
      </div>
    </div>
  );
}
type Props = { d: Profile; start: Start };
function Home({
  d,
  start,
  goto,
  resume,
}: Props & { goto: (n: number) => void; resume: (id: string) => void }) {
  const user = session((s) => s.user)!,
    today = d.dates[d.today] ?? 0,
    next = d.active[0],
    wrong = d.library.filter(due).length;
  const weak = d.stats.filter((s) => s.topic && s.n >= 5 && s.hits / s.n < 0.6);
  const badge = d.rows
    .filter((b) => b.at)
    .sort((a, b) => b.at!.localeCompare(a.at!))[0];
  const [goal, pick] = useState(d.goal || 10);
  return (
    <>
      <section className="sl-hero wide">
        <div>
          <small>
            <i className="sl-avatar">{user.fullName[0]}</i> FOXEXAM · LUYỆN TẬP
          </small>
          <h2>Chào {user.fullName}!</h2>
          {next && (
            <>
              <p>
                {next.title} · {next.progress}/{next.size} câu
              </p>
              <progress
                aria-label="Tiến độ hiện tại"
                value={next.progress}
                max={next.size}
              />
            </>
          )}
          <LevelBar data={d} />
          <div className="sl-row">
            {next ? (
              <Link className="primary" to={"/attempt/" + next.id}>
                Tiếp tục luyện tập
              </Link>
            ) : d.resume ? (
              <button className="primary" onClick={() => resume(d.resume!)}>
                Tiếp tục thử thách
              </button>
            ) : d.library.some((i) => i.retry) ? (
              <button
                className="primary"
                onClick={() => start(wrong ? "due" : "adaptive")}
              >
                {wrong ? "Ôn lại " + wrong + " câu" : "Luyện tập thích ứng"}
              </button>
            ) : (
              <Link className="primary" to="/app/exams">
                Chọn bộ câu hỏi
              </Link>
            )}
          </div>
        </div>
        <Foxy pose={today ? 1 : 0} size={165} />
      </section>
      {d.active.length > 1 && (
        <section className="wide">
          <h3>Tiếp tục học tập</h3>
          {d.active.slice(1).map((r) => (
            <Link className="sl-list" key={r.id} to={"/attempt/" + r.id}>
              {r.title} · {r.progress}/{r.size} câu
            </Link>
          ))}
        </section>
      )}
      <section>
        <h3>
          <Target /> Mục tiêu hôm nay
        </h3>
        <div className="sl-row">
          <div
            className="ring"
            style={{
              background:
                "conic-gradient(#2563eb " +
                (d.goal ? Math.min(100, (100 * today) / d.goal) : 0) +
                "%,var(--line) 0)",
            }}
          >
            <b>{today}</b>
          </div>
          <div>
            {!d.goal
              ? "Tạm dừng"
              : today >= d.goal
                ? "Đạt mục tiêu!"
                : "Còn " + (d.goal - today) + " câu"}
            <p>{d.goal || "—"} câu / ngày</p>
          </div>
        </div>
        <details>
          <summary>Điều chỉnh mục tiêu</summary>
          <div className="sl-row">
            {[5, 10, 20, 50].map((n) => (
              <button key={n} onClick={() => pick(n)}>
                {n}
              </button>
            ))}
          </div>
          <input
            aria-label="Mục tiêu tùy chỉnh"
            type="number"
            min={1}
            max={500}
            value={goal}
            onChange={(e) => pick(+e.target.value)}
          />
          <div className="sl-row">
            <button onClick={() => update("settings", { goal })}>Lưu</button>
            <button onClick={() => update("settings", { goal: 0 })}>
              Tạm dừng
            </button>
          </div>
        </details>
      </section>
      <section className="full">
        <h3>
          <Zap /> Tổng quan luyện tập
        </h3>
        <div className="sl-metrics">
          {[
            [d.count, "Câu đã làm"],
            [percent(d.hits, d.count), "Chính xác"],
            [d.completed, "Bộ đã hoàn thành"],
            [
              d.seconds < 60 ? d.seconds : Math.round(d.seconds / 60),
              d.seconds < 60 ? "Giây luyện" : "Phút luyện",
            ],
          ].map(([v, k]) => (
            <div key={k}>
              <b>{v}</b>
              {k}
            </div>
          ))}
        </div>
      </section>
      <Breakdown d={d} />
      <section>
        <h3>
          <Flame /> {d.current} ngày liên tiếp
        </h3>
        <p>
          Dài nhất {d.longest} ngày · Đã học {Object.keys(d.dates).length} ngày
        </p>
        <small>Hoàn thành 5 câu mỗi ngày để duy trì chuỗi.</small>
        <hr />
        <h3>
          <Trophy /> Mới đạt
        </h3>
        {badge ? (
          <p>
            {badge.name} · {badge.goal}
          </p>
        ) : (
          <p>Hoàn thành bài đầu tiên để nhận huy hiệu.</p>
        )}
        <button onClick={() => goto(5)}>Xem huy hiệu</button>
      </section>
      <section>
        <h3>
          <BookOpen /> Ôn tập hôm nay
        </h3>
        <p>
          {wrong} câu ·{" "}
          {
            d.cards.filter((c) => !c.due || Date.parse(c.due) <= Date.now())
              .length
          }{" "}
          thẻ nhớ đến hạn
        </p>
        {weak.length ? (
          weak.map((t) => (
            <p key={t.subject + t.name}>
              Nên ôn · {t.subject} / {t.name}
            </p>
          ))
        ) : (
          <small>
            {d.count < 5
              ? "Cần thêm dữ liệu theo chủ đề."
              : "Chưa phát hiện chủ đề yếu."}
          </small>
        )}
        <div className="sl-row">
          <button onClick={() => goto(1)}>Sổ tay câu sai</button>
          {d.library.some((i) => i.wrong && i.retry) && (
            <button onClick={() => start("mistakes")}>Luyện lại câu sai</button>
          )}
          <button onClick={() => goto(2)}>Thẻ nhớ</button>
        </div>
      </section>
      <section className="wide">
        <div className="sl-row">
          <h3>Hoạt động gần đây</h3>
          <Link to="/app/history">Lịch sử học tập</Link>
        </div>
        {!d.recent.length && (
          <div className="sl-row">
            <Foxy pose={10} />
            Chưa có bài luyện.
          </div>
        )}
        {d.recent.map((r) => (
          <Link
            className="sl-list"
            key={r.id}
            to={(r.done ? "/result/" : "/attempt/") + r.id}
          >
            {r.title}
            <small>
              {r.done
                ? (r.score === undefined
                    ? "Hoàn thành"
                    : r.score + " / " + r.max + " điểm") +
                  " · " +
                  date(r.at)
                : r.progress + "/" + r.size + " câu · Tiếp tục →"}
            </small>
          </Link>
        ))}
      </section>
    </>
  );
}
function Calendar({ d }: { d: Profile }) {
  const dates = Array.from({ length: 35 }, (_, i) =>
    new Date(Date.parse(d.today) - (34 - i) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  const weekday = new Date(d.today).getUTCDay() || 7;
  return (
    <>
      <p>
        Tuần này · {dates.slice(-weekday).filter((s) => d.dates[s] >= 5).length}
        /7 ngày đạt 5 câu
      </p>
      <div className="heat">
        {dates.map((s) => (
          <span
            key={s}
            title={s + " · " + (d.dates[s] ?? 0) + " câu"}
            style={{
              background:
                d.dates[s] >= 5
                  ? "#2563eb"
                  : d.dates[s]
                    ? "#93c5fd"
                    : "var(--line)",
            }}
          />
        ))}
      </div>
      <small>
        {date(dates[0])} — {date(d.today)} · Xanh đậm từ 5 câu
      </small>
    </>
  );
}
function Filters({
  items,
  subject,
  topic,
  setSubject,
  setTopic,
}: {
  items: Item[];
  subject: string;
  topic: string;
  setSubject: (v: string) => void;
  setTopic: (v: string) => void;
}) {
  return (
    <>
      <select
        aria-label="Môn học"
        value={subject}
        onChange={(e) => {
          setSubject(e.target.value);
          setTopic("");
        }}
      >
        <option value="">Tất cả môn</option>
        {[...new Set(items.map((i) => i.subject))].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <select
        aria-label="Chủ đề"
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
      >
        <option value="">Tất cả chủ đề</option>
        {[
          ...new Set(
            items
              .filter((i) => !subject || i.subject === subject)
              .map((i) => i.topic)
              .filter(Boolean),
          ),
        ].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </>
  );
}
function Notebook({ d, start }: Props) {
  const [subject, setSubject] = useState(""),
    [topic, setTopic] = useState(""),
    [query, search] = useState(""),
    [min, wrong] = useState(1),
    [only, star] = useState(false);
  const list = d.library
    .filter(
      (i) =>
        (!only || i.memory?.star) &&
        i.wrong >= min &&
        (!subject || subject === i.subject) &&
        (!topic || topic === i.topic) &&
        [i.text, i.memory?.tag, i.memory?.note]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => Number(due(b)) - Number(due(a)) || b.wrong - a.wrong);
  return (
    <>
      <section className="full">
        <h2>Sổ tay cá nhân</h2>
        <div className="sl-row">
          <input
            aria-label="Tìm trong sổ tay"
            placeholder="Câu hỏi, nhãn, ghi chú…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Filters
            {...{ items: d.library, subject, topic, setSubject, setTopic }}
          />
          <label>
            Sai từ
            <input
              type="number"
              min="0"
              value={min}
              onChange={(e) => wrong(+e.target.value)}
            />
          </label>
          <button
            aria-pressed={only}
            onClick={() => {
              star(!only);
              wrong(0);
            }}
          >
            Đã đánh dấu
          </button>
          <button
            onClick={() =>
              start("mistakes", {
                count: 200,
                refs: list
                  .filter((i) => i.wrong)
                  .slice(0, 200)
                  .map((i) => i.ref),
              })
            }
          >
            Ôn câu sai
          </button>
          <button onClick={() => start("saved", { count: 200 })}>
            Luyện câu đã lưu
          </button>
        </div>
        <p>{list.length} câu từ các phiên đã hoàn thành.</p>
      </section>
      {list.map((i) => (
        <section className="full" key={i.ref}>
          <ImageAttemptContext.Provider value={i.attempt}>
            <div className="sl-row">
              <small>
                {i.subject} · {i.topic} · Sai {i.wrong} lần{" "}
                {i.last && "· " + date(i.last)} · Ôn {i.reviews} lần
              </small>
              <button
                aria-label="Yêu thích"
                aria-pressed={!!i.memory?.star}
                onClick={() =>
                  update("memory", { ref: i.ref, star: !i.memory?.star })
                }
              >
                <Star size={18} />
              </button>
            </div>
            <RichText value={i.material} />
            <h3>
              <RichText value={i.text} />
            </h3>
            <p>
              Đã chọn ·{" "}
              <RichText
                value={
                  typeof i.answer === "string"
                    ? i.answer
                    : i.answer
                        .map((v) =>
                          i.type === "boolean"
                            ? i.options[Math.floor(v / 2)] +
                              (v % 2 ? " · Đúng" : " · Sai")
                            : i.options[v],
                        )
                        .join(", ")
                }
              />
            </p>
            {!!i.key.length && (
              <p>
                Đáp án · <RichText value={i.key.join(", ")} />
              </p>
            )}
            <RichText value={i.explanation} />
            <form
              className="sl-row"
              onSubmit={(e) => {
                e.preventDefault();
                void update("memory", {
                  ref: i.ref,
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                });
              }}
            >
              <input
                aria-label="Phân loại"
                placeholder="Nhãn"
                name="tag"
                defaultValue={i.memory?.tag}
              />
              <textarea
                name="note"
                aria-label="Ghi chú riêng"
                placeholder="Ghi chú riêng"
                defaultValue={i.memory?.note}
              />
              <button>Lưu ghi chú</button>
            </form>
            <div className="sl-row">
              <button
                onClick={() =>
                  update("memory", {
                    ref: i.ref,
                    mastered: !i.memory?.mastered,
                  })
                }
              >
                {i.memory?.mastered ? "Đã hiểu ✓" : "Đánh dấu đã hiểu"}
              </button>
              {i.retry && (
                <button
                  onClick={() =>
                    start(i.wrong ? "mistakes" : "random", { refs: [i.ref] })
                  }
                >
                  Ôn câu này
                </button>
              )}
            </div>
            <Ratings
              memory={i.memory}
              rate={(rating) => update("memory", { ref: i.ref, rating })}
            />
            {!!i.key.length && (
              <details>
                <summary>Tạo thẻ từ câu hỏi</summary>
                <Editor
                  initial={{
                    ref: i.ref,
                    deck: i.subject,
                    front: [i.material, i.text, ...i.options].join("\n"),
                    back: [i.key.join(" · "), i.explanation].join("\n"),
                  }}
                />
              </details>
            )}
          </ImageAttemptContext.Provider>
        </section>
      ))}
    </>
  );
}
function Ratings({
  memory,
  rate,
}: {
  memory?: Item["memory"];
  rate: (n: number) => void;
}) {
  return (
    <>
      <div className="sl-row">
        {["Quên", "Khó", "Nhớ", "Dễ"].map((s, i) => (
          <button key={s} onClick={() => rate(i)}>
            {s}
          </button>
        ))}
      </div>
      {memory?.due && (
        <small>
          Ôn tiếp {date(memory.due)} · {memory.history?.length} lần đánh giá
        </small>
      )}
    </>
  );
}
function Editor({ initial }: { initial?: Partial<Card> }) {
  const [front, setFront] = useState(initial?.front ?? ""),
    [back, setBack] = useState(initial?.back ?? "");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const deck = new FormData(e.currentTarget).get("deck");
        if (
          (await update("cards", {
            card: initial?._id,
            deck,
            front,
            back,
            ref: initial?.ref,
          })) &&
          !initial
        ) {
          setFront("");
          setBack("");
        }
      }}
    >
      <label>
        Bộ thẻ
        <input required name="deck" defaultValue={initial?.deck} />
      </label>
      <label>
        Mặt trước
        <textarea
          required
          value={front}
          onChange={(e) => setFront(e.target.value)}
        />
      </label>
      <ContentTools personalCard value={front} set={setFront} />
      <label>
        Mặt sau
        <textarea
          required
          value={back}
          onChange={(e) => setBack(e.target.value)}
        />
      </label>
      <ContentTools personalCard value={back} set={setBack} />
      <button className="primary">Lưu thẻ</button>
    </form>
  );
}
function Cards({ d }: { d: Profile }) {
  const [deck, select] = useState(""),
    [only, toggle] = useState(true),
    [back, flip] = useState("");
  return (
    <>
      <section className="full">
        <h2>Thẻ ghi nhớ</h2>
        <div className="sl-row">
          <select
            aria-label="Bộ thẻ"
            value={deck}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Mọi bộ thẻ</option>
            {[...new Set(d.cards.map((c) => c.deck))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button aria-pressed={only} onClick={() => toggle(!only)}>
            Đến hạn
          </button>
        </div>
        <details>
          <summary>Tạo thẻ mới</summary>
          <Editor />
        </details>
      </section>
      {d.cards
        .filter(
          (c) =>
            (!deck || c.deck === deck) &&
            (!only || !c.due || Date.parse(c.due) <= Date.now()),
        )
        .map((c) => (
          <section key={c._id}>
            <ImageAttemptContext.Provider
              value={d.library.find((i) => i.ref === c.ref)?.attempt}
            >
              <small>{c.deck}</small>
              <div key={String(back === c._id)} className="flip">
                <RichText value={back === c._id ? c.back : c.front} />
              </div>
              <button onClick={() => flip(back === c._id ? "" : c._id)}>
                Lật thẻ
              </button>
              <Ratings
                memory={c}
                rate={(n) => update("cards/" + c._id, { rating: n })}
              />
              <details>
                <summary>Chỉnh sửa</summary>
                <Editor initial={c} />
              </details>
            </ImageAttemptContext.Provider>
          </section>
        ))}
    </>
  );
}
function Modes({ d, start }: Props) {
  const [subject, setSubject] = useState(""),
    [topic, setTopic] = useState(""),
    [count, setCount] = useState(10),
    [lives, setLives] = useState(3);
  return (
    <>
      <section className="full">
        <h2>Chọn thử thách</h2>
        <p>
          Chỉ dùng câu đã luyện còn được phép ôn lại. Kỷ lục hoàn hảo ·{" "}
          {d.perfectRecord} câu.
        </p>
        <div className="sl-row">
          <Filters
            {...{
              items: d.library.filter((i) => i.retry),
              subject,
              topic,
              setSubject,
              setTopic,
            }}
          />
          <label>
            Số câu tối đa
            <input
              type="number"
              min="1"
              max="200"
              value={count}
              onChange={(e) => setCount(+e.target.value)}
            />
          </label>
          <label>
            Số mạng
            <select value={lives} onChange={(e) => setLives(+e.target.value)}>
              <option>3</option>
              <option>5</option>
            </select>
          </label>
        </div>
      </section>
      {Object.entries(modes).map(([mode, title], i) => (
        <section key={mode}>
          <Foxy pose={[4, 5, 11, 8, 6, 0, 9, 1, 2][i]} size={78} />
          <h3>{title}</h3>
          <button onClick={() => start(mode, { subject, topic, count, lives })}>
            Bắt đầu
          </button>
        </section>
      ))}
    </>
  );
}
function Challenge({ id, exit }: { id: string; exit: () => void }) {
  const path = "/smart/sessions/" + id;
  const query = useQuery({
    queryKey: [path],
    queryFn: () => get<Game>(path),
    gcTime: 0,
    staleTime: Infinity,
  });
  const [local, set] = useState<Game>(),
    [next, pending] = useState<Game>(),
    [answer, choose] = useState<Answer>([]),
    [busy, wait] = useState(false),
    [time, tick] = useState(Date.now());
  const g = local ?? query.data,
    q = g?.question;
  const left = g?.end
    ? Math.max(0, Math.ceil((Date.parse(g.end) - time) / 1000))
    : null;
  async function submit(stop = false) {
    if (!g || busy) return;
    wait(true);
    try {
      const { data } = await api.post<Game>(path, {
        n: g.n,
        ...(stop ? { stop } : { answer }),
      });
      if (data.feedback) {
        pending(data);
        play(data.feedback.correct ? "yes" : "no");
      } else set(data);
    } catch (e) {
      toast(message(e), true);
      void query.refetch();
      set(undefined);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!g?.end || g.done) return;
    const timer = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(timer);
  }, [g?.end, g?.done]);
  useEffect(() => {
    if (left === 10) play("warning");
    if (left === 0 && !next && !g?.done) void submit(true);
  }, [left, next, g?.done]);
  if (!g)
    return (
      <>
        <State loading={query.isLoading} error={query.error} />
        <button onClick={exit}>Về thử thách</button>
      </>
    );
  const f = next?.feedback,
    display = next ?? g;
  return (
    <div className="smart">
      <div className="sl-row">
        <h2>{modes[g.mode]}</h2>
        <AudioControls />
      </div>
      <section className="exam-question">
        <div className="sl-row">
          <Foxy pose={g.done ? 9 : f ? (f.correct ? 2 : 3) : 5} />
          <strong>
            {display.hits}/{display.n} đúng · {percent(display.hits, display.n)}
          </strong>
          {g.mode === "survival" && <span>Còn {display.lives} mạng</span>}
          {left != null && (
            <span>
              {left}s ·{" "}
              {Math.round((display.n * 60) / Math.max(1, display.elapsed))}{" "}
              câu/phút
            </span>
          )}
        </div>
        {q && !g.done ? (
          <ImageAttemptContext.Provider value={q.attempt}>
            <RichText value={q.material} />
            <h2>
              <RichText value={q.text} />
            </h2>
            <AnswerInput
              q={q}
              n={g.n}
              answer={answer}
              onChange={(v) => {
                choose(v);
                play("select");
              }}
              disabled={busy || !!next}
            />
            {f ? (
              <div
                className={"response " + (f.correct ? "right" : "wrong")}
                role="status"
              >
                <div>
                  <b>
                    {f.correct ? "Chính xác!" : "Thử xem lại nhé"}{" "}
                    {f.earned ? "+" + f.earned + " XP" : ""}
                  </b>
                  <RichText value={[...f.key, f.explanation].join(" · ")} />
                  <button
                    onClick={() => {
                      set(next);
                      pending(undefined);
                      choose(next?.question?.type === "short" ? "" : []);
                      if (next?.done) play("finish");
                    }}
                  >
                    {next?.done ? "Xem kết quả" : "Câu tiếp theo"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="sl-row">
                <button disabled={busy} onClick={() => submit(true)}>
                  Dừng
                </button>
                <button
                  className="primary"
                  disabled={busy || !complete(q, answer)}
                  onClick={() => submit()}
                >
                  Kiểm tra
                </button>
              </div>
            )}
          </ImageAttemptContext.Provider>
        ) : (
          <>
            <h3>Thử thách kết thúc</h3>
            <div className="sl-row">
              <button
                onClick={async () => {
                  try {
                    const { data } = await api.post(
                      "/smart/sessions/" + g.id + "/restart",
                    );
                    location.assign("/app?tab=3&session=" + data.id);
                  } catch (e) {
                    toast(message(e), true);
                  }
                }}
              >
                Chơi lại
              </button>
              <button onClick={exit}>Chọn thử thách khác</button>
              <Link to="/app/exams">Luyện tập tiêu chuẩn</Link>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
function Analytics({
  d,
  page,
  paginate,
}: {
  d: Profile;
  page: number;
  paginate: (n: number) => void;
}) {
  return (
    <>
      <Breakdown d={d} />
      <section>
        <h3>Lịch sử XP</h3>
        {d.ledger.map((l) => (
          <div key={l._id} className="sl-list">
            <span>
              {date(l.at)} ·{" "}
              {(
                {
                  correct: "Câu đúng",
                  finish: "Hoàn thành",
                  perfect: "Hoàn hảo",
                  excellent: "Xuất sắc",
                  goal: "Mục tiêu",
                  review: "Ôn tập",
                } as Record<string, string>
              )[l.event] ?? l.event}
            </span>
            <b>+{l.xp}</b>
          </div>
        ))}
        <div className="sl-row">
          <button disabled={!page} onClick={() => paginate(page - 1)}>
            Trước
          </button>
          <button
            disabled={d.ledger.length < 50}
            onClick={() => paginate(page + 1)}
          >
            Sau
          </button>
        </div>
      </section>
    </>
  );
}
function Badges({ d }: { d: Profile }) {
  return (
    <>
      {d.rows.map((b) => (
        <section key={b.name + b.goal} className="medal">
          <svg width="68" height="78" viewBox="0 0 68 78" aria-hidden>
            <path fill="#2563eb" d="M8 0h18l22 37H30zM60 0H42L20 37h18z" />
            <path
              d="M34 17 62 32V60L34 76 6 60V32Z"
              fill={
                b.at
                  ? [
                      "#bd723b",
                      "#94a3b8",
                      "#eab308",
                      "#14b8a6",
                      "#0284c7",
                      "#9333ea",
                    ][b.tier]
                  : "#cbd5e1"
              }
            />
            <path d="m14 32 15 7h10l15-7-4 19-16 13-16-13z" fill="white" />
            <path
              fill="#334155"
              d="m21 44 9 4-3 3zm26 0-9 4 3 3zM30 55h8l-4 4z"
            />
          </svg>
          <div>
            <h3>
              {b.name} · {b.goal}
            </h3>
            <small>
              {
                [
                  "Bronze",
                  "Silver",
                  "Gold",
                  "Platinum",
                  "Diamond",
                  "Legendary",
                ][b.tier]
              }{" "}
              · {b.at ? date(b.at) : "Chưa mở"}
            </small>
            <progress value={b.count} max={b.goal} />
            {Math.min(b.count, b.goal)}/{b.goal}
          </div>
        </section>
      ))}
    </>
  );
}
function Ranking({ d }: { d: Profile }) {
  const ranks =
    useData<
      { place: number; name: string; level: number; xp: number; me: boolean }[]
    >("/smart/ranking");
  return (
    <section className="full">
      <h2>Bảng xếp hạng XP</h2>
      <button onClick={() => update("settings", { rank: !d.rank })}>
        {d.rank ? "Ẩn tên của tôi" : "Tham gia bằng biệt danh"}
      </button>
      {ranks.data?.map((r) => (
        <div className="sl-list" key={r.place}>
          <b>
            #{r.place}　{r.name}
            {r.me ? " · Bạn" : ""}
          </b>
          <Foxy pose={8} size={42} />
          Cấp {r.level} · {r.xp} XP
        </div>
      ))}
    </section>
  );
}

function Breakdown({ d }: { d: Profile }) {
  const trend = d.trend.slice(-14);
  const labels: Record<string, string> = {
    short: "Trả lời ngắn",
    single: "Một đáp án",
    multiple: "Nhiều đáp án",
    boolean: "Đúng/Sai",
  };
  return (
    <section className="wide">
      <h2>Độ chính xác luyện tập</h2>
      <p>
        {d.hits}/{d.count} câu · {percent(d.hits, d.count)} · Chuỗi đúng dài
        nhất · {d.best}
      </p>
      {d.stats.map((s) => (
        <div key={JSON.stringify(s)}>
          <p>
            {s.topic ? s.subject + " / " : ""}
            {s.name} · {percent(s.hits, s.n)}{" "}
            {s.topic && s.n >= 5
              ? s.hits / s.n < 0.6
                ? " · Cần ôn"
                : s.hits / s.n >= 0.85
                  ? " · Nắm vững"
                  : ""
              : ""}
          </p>
          <progress value={s.hits} max={s.n} />
        </div>
      ))}
      <small>Từ 5 câu mỗi nhóm. Cần ôn dưới 60%, nắm vững từ 85%.</small>
      {trend.length >= 2 && (
        <>
          <h3>Tiến bộ theo ngày</h3>
          <svg
            viewBox="-6 -6 312 112"
            role="img"
            aria-label="Độ chính xác từ 0 đến 100 phần trăm"
          >
            <polyline
              points={trend
                .map((t, i) =>
                  [
                    (i * 300) / (trend.length - 1),
                    100 - (t.hits * 100) / t.n,
                  ].join(","),
                )
                .join(" ")}
              stroke="#2563eb"
              strokeWidth="3"
              fill="none"
            />
          </svg>
          {trend.map((t) => (
            <small key={t.date}>
              {date(t.date)} · {percent(t.hits, t.n)}　
            </small>
          ))}
        </>
      )}
      <h3>Theo dạng câu hỏi</h3>
      {!d.types.length && (
        <p>Hãy kiểm tra câu trả lời đầu tiên để xem phân tích.</p>
      )}
      {d.types.map((t) => (
        <p key={t.name}>
          {labels[t.name]} · {t.hits}/{t.n} · {percent(t.hits, t.n)}
        </p>
      ))}
      <Calendar d={d} />
    </section>
  );
}
