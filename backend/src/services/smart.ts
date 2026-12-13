import { createHash } from "node:crypto";
import { Schema, model } from "mongoose";
import { Attempt } from "../models/index.js";
import { grade } from "./grading.js";
import type { Question } from "../validators/domain.js";
type Run = InstanceType<typeof Attempt>;
export const policy = {
  correct: 10,
  finish: 20,
  excellent: 15,
  perfect: 30,
  review: 5,
  goal: 30,
  combo: new Map([
    [5, 10],
    [10, 25],
    [20, 50],
    [50, 100],
  ]),
  minimum: 5,
};
export const Settings = model(
  "SmartPreference",
  new Schema({
    _id: String,
    goal: { type: Number, default: 10 },
    rank: Boolean,
  }),
);
export const Ledger = model(
  "SmartXP",
  new Schema({
    _id: String,
    user: { type: String, index: true },
    event: String,
    xp: Number,
    source: String,
    at: Date,
  }),
);
export async function studentGoal(user: string) {
  return (await Settings.findById(user))?.goal ?? 10;
}
export function day(d: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}
export function level(xp: number) {
  let level = 1,
    base = 0;
  while (xp >= base + 100 * level) {
    base += 100 * level;
    level++;
  }
  const title = [
    "Tân binh",
    "Nhà khám phá",
    "Học giả",
    "Chuyên gia",
    "Bậc thầy",
    "Huyền thoại",
    "Đại học giả",
    "Fox Master",
  ][[5, 10, 20, 30, 50, 75, 100].filter((n) => level >= n).length];
  return { xp, level, title, progress: xp - base, required: level * 100 };
}
export function key(exam: string, q: Question, material = "") {
  return createHash("sha256")
    .update(
      JSON.stringify([exam, material, q.type, q.text, [...q.options].sort()]),
    )
    .digest("hex");
}
export function material(r: Pick<Run, "sections">, i: number) {
  for (const s of r.sections ?? []) {
    if (i < s.count) return s.material ?? "";
    i -= s.count;
  }
  return "";
}
export function combo(
  r: Pick<Run, "checked" | "questions" | "answers" | "practiceIndex">,
) {
  let combo = 0,
    best = 0;
  const checked = new Set(r.checked);
  for (
    let i = 0;
    i < r.questions.length && (i < r.practiceIndex || checked.has(i));
    i++
  ) {
    combo =
      checked.has(i) && grade(r.questions[i], r.answers[i]).correct
        ? combo + 1
        : 0;
    best = Math.max(combo, best);
  }
  return { combo, best };
}
export async function grant(
  user: string,
  source: string,
  at: Date,
  event: string,
  xp: number,
  scope: string,
) {
  const _id = [user, event, scope].join(":");
  try {
    const result = await Ledger.updateOne(
      { _id },
      { $setOnInsert: { user, source, at, event, xp } },
      { upsert: true },
    );
    return result.upsertedCount ? xp : 0;
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return 0;
    throw e;
  }
}
export async function total(user: string) {
  const [row] = await Ledger.aggregate([
    { $match: { user } },
    { $group: { _id: null, sum: { $sum: "$xp" } } },
  ]);
  return Number(row?.sum ?? 0);
}
export async function recordPractice(
  r: Run,
  entry?: NonNullable<Run["learning"]>[number],
) {
  const last = entry ?? r.learning?.at(-1);
  if (!last || !r.userId) return;
  const user = r.userId,
    at = last.at,
    stamp = day(at),
    i = last.index,
    scope = stamp + ":" + r.examId;
  const award = (event: string, amount: number, id = scope) =>
    grant(user, r._id, at, event, amount, id);
  let xp = 0,
    goal = false;
  if (!entry && r.status === "submitted") {
    if (r.learning?.length !== r.questions.length) return;
    xp += await award("finish", policy.finish);
    const rate = r.correctCount / r.questions.length;
    if (rate >= 0.9)
      xp += await award(
        rate === 1 ? "perfect" : "excellent",
        rate === 1 ? policy.perfect : policy.excellent,
      );
  } else {
    if (grade(r.questions[i], r.answers[i]).correct) {
      xp += await award(
        "correct",
        policy.correct,
        key(r.examId, r.questions[i], material(r, i)),
      );
      const n = combo({
          checked: r.checked,
          answers: r.answers,
          questions: r.questions,
          practiceIndex: i,
        }).combo,
        bonus = policy.combo.get(n);
      if (bonus) xp += await award("combo" + n, bonus, stamp);
    }
    if (last.goal) {
      const [count] = await Attempt.aggregate([
        { $match: { userId: user, "settings.mode": "practice" } },
        { $unwind: "$learning" },
        {
          $match: {
            $expr: {
              $eq: [
                {
                  $dateToString: {
                    date: "$learning.at",
                    format: "%Y-%m-%d",
                    timezone: "Asia/Ho_Chi_Minh",
                  },
                },
                stamp,
              ],
            },
          },
        },
        { $count: "n" },
      ]);
      if (count?.n >= last.goal) {
        const earned = await award("goal", policy.goal, stamp);
        goal = !!earned;
        xp += earned;
      }
    }
  }
  if (entry || r.status === "active")
    await Attempt.updateOne(
      { _id: r._id, "learning.index": i },
      { $unset: { "learning.$.pending": 1 } },
    );
  else
    await Attempt.updateOne({ _id: r._id }, { $unset: { pendingFinish: 1 } });
  const sum = await total(user);
  return {
    ...level(sum),
    earned: xp,
    goal,
    up: level(sum).level > level(sum - xp).level,
  };
}
// The first check and its outbox marker share a single MongoDB write.
// Unique ledger keys make replays safe after a crash between writes.
export async function recoverPractice(userId?: string) {
  const pending = await Attempt.find({
    ...(userId ? { userId } : {}),
    "settings.mode": "practice",
    $or: [{ "learning.pending": true }, { pendingFinish: true }],
  }).limit(30);
  for (const r of pending) {
    for (const e of r.learning ?? []) if (e.pending) await recordPractice(r, e);
    if (r.pendingFinish) await recordPractice(r);
  }
}
export function streak(days: Record<string, number>, today: string) {
  let current = 0,
    longest = 0,
    prior = 0;
  for (const date of Object.keys(days).sort()) {
    if (days[date] < policy.minimum) continue;
    const time = Date.parse(date);
    current = time - prior === 86400000 ? current + 1 : 1;
    longest = Math.max(longest, current);
    prior = time;
  }
  return {
    current: Date.parse(today) - prior > 86400000 ? 0 : current,
    longest,
  };
}
export function interval(previous: number, rating: number) {
  return rating === 0
    ? 0
    : Math.min(
        365,
        Math.max(
          [0, 1, 3, 7][rating],
          Math.round(previous * [0, 1.2, 2, 3][rating]),
        ),
      );
}
export function schedule(previous: number, rating: number) {
  const days = interval(previous, rating);
  return {
    days,
    due: new Date(Date.now() + (days * 86400000 || 600000)),
    mastered: days >= 21,
  };
}
export function badges(
  events: {
    at: Date;
    correct?: boolean;
    combo?: number;
    finish?: boolean;
    perfect?: boolean;
    review?: boolean;
    improved?: boolean;
  }[],
) {
  const groups: [string, string, number[]][] = [
    ["finish", "Hoàn thành bài luyện", [1, 10, 50]],
    ["answers", "Trả lời câu hỏi", [100, 500, 1000]],
    ["perfect", "Bài đạt 100%", [1, 5]],
    ["correct", "Câu trả lời đúng", [100]],
    ["combo", "Chuỗi đúng", [5, 10, 20, 50, 100]],
    ["streak", "Ngày liên tiếp", [3, 7, 30, 100]],
    ["review", "Ôn đúng câu từng sai", [10, 50]],
    ["improved", "Cải thiện chủ đề yếu", [1]],
  ];
  const rows = groups.flatMap(([type, name, goals]) =>
    goals.map((goal, i) => ({
      type,
      name,
      goal,
      tier: goals.length === 1 ? 2 : Math.round((5 * i) / (goals.length - 1)),
      count: 0,
      at: null as Date | null,
    })),
  );
  const dates: Record<string, number> = {};
  let longest = 0,
    run = 0,
    last = 0;
  for (const e of events.sort((a, b) => +a.at - +b.at)) {
    if (e.correct !== undefined) {
      const d = day(e.at);
      dates[d] = (dates[d] ?? 0) + 1;
      if (dates[d] === policy.minimum) {
        const t = Date.parse(d);
        run = t - last === 86400000 ? run + 1 : 1;
        last = t;
        longest = Math.max(longest, run);
      }
    }
    for (const b of rows) {
      if (b.type === "streak") b.count = longest;
      else if (b.type === "combo") b.count = Math.max(b.count, e.combo ?? 0);
      else if (
        b.type === "answers"
          ? e.correct !== undefined
          : e[b.type as keyof typeof e]
      )
        b.count++;
      if (!b.at && b.count >= b.goal) b.at = e.at;
    }
  }
  return { rows, dates };
}
