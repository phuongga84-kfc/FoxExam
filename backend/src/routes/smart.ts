import { Router } from "express";
import { randomInt, randomUUID, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { Schema, model } from "mongoose";
import { z } from "zod";
import { Attempt, Exam } from "../models/index.js";
import { action, actor, need, type Actor } from "../utils/http.js";
import { examScope, examState } from "../services/catalog.js";
import {
  grade,
  validAnswer,
  practiceFeedback,
  type Answer,
} from "../services/grading.js";
import { id, type Question } from "../validators/domain.js";
import {
  recoverPractice,
  key,
  material,
  Settings,
  Ledger,
  grant,
  total,
  level,
  day,
  policy,
  combo,
  schedule,
  streak,
  badges,
} from "../services/smart.js";
const smart = Router();
export default smart;
const owner = { type: String, index: true, required: true } as const;
const Memory = model(
  "SmartMemory",
  new Schema({
    _id: String,
    user: owner,
    ref: String,
    note: String,
    tag: String,
    star: Boolean,
    mastered: Boolean,
    days: Number,
    due: Date,
    history: [{ at: Date, rating: Number }],
  }),
);
const Card = model(
  "SmartCard",
  new Schema({
    _id: { type: String, default: () => randomUUID() },
    user: owner,
    ref: String,
    deck: String,
    front: String,
    back: String,
    mastered: Boolean,
    days: Number,
    due: Date,
    history: [{ at: Date, rating: Number }],
  }),
);
type Step = {
  ref: string;
  ok: boolean;
  at: Date;
  answer: Answer;
  wrongBefore: boolean;
};
type Session = {
  _id: string;
  user: string;
  mode: string;
  refs: string[];
  steps: Step[];
  lives: number;
  end?: Date;
  done: boolean;
  start: Date;
};
const Game = model(
  "SmartSession",
  new Schema<Session>({
    _id: { type: String, default: () => randomUUID() },
    user: owner,
    mode: String,
    refs: [String],
    steps: [Schema.Types.Mixed],
    lives: Number,
    end: Date,
    done: Boolean,
    start: Date,
  }),
);
const ref = z.string().regex(/^[a-f0-9]{64}$/);
const rating = z.number().int().min(0).max(3);
const page = z.coerce.number().int().min(0).max(100000).default(0);
smart.use(
  rateLimit({ windowMs: 60000, limit: 150, keyGenerator: (r) => actor(r).id }),
  (_, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  },
);
smart.post(
  "/settings",
  action(async (r) =>
    Settings.findByIdAndUpdate(
      actor(r).id,
      {
        $set: z
          .object({
            goal: z.number().int().min(0).max(500).optional(),
            rank: z.boolean().optional(),
          })
          .strict()
          .parse(r.body),
      },
      { upsert: true, new: true },
    ),
  ),
);
async function runs(userId: string) {
  return Attempt.find({ userId, "settings.mode": "practice" })
    .sort({ startedAt: 1 })
    .lean();
}
type Runs = Awaited<ReturnType<typeof runs>>;
type Entry = {
  ref: string;
  attempt: string;
  subject: string;
  topic: string;
  material: string;
  q: Question;
  answer: Answer;
  wrong: number;
  reviews: number;
  last?: Date;
  seen: number;
  hits: number;
  ms: number;
  reveal: boolean;
  explain: boolean;
  retry: boolean;
};
async function bank(
  a: Actor,
  history?: Runs,
  games?: Pick<Session, "steps">[],
) {
  const all = history ?? (await runs(a.id));
  const exams = await Exam.find({
    ...(await examScope(a)),
    _id: { $in: all.map((r) => r.examId) },
    "settings.mode": "practice",
    "settings.allowReview": true,
  });
  const current = new Map(
    exams
      .filter((e) => examState(e) === "ongoing")
      .map((e) => [
        e._id,
        {
          rules: e.settings,
          keys: new Set(
            e.questions.map((q, i) => key(e._id, q, material(e, i))),
          ),
        },
      ]),
  );
  const items = new Map<string, Entry>();
  const stars = new Set(
    await Memory.distinct("ref", { user: a.id, star: true }),
  );
  for (const r of all) {
    const exam = current.get(r.examId);
    if (!exam || !r.settings.allowReview || r.status !== "submitted") continue;
    let previous = r.startedAt;
    for (let i = 0; i < r.questions.length; i++) {
      const q = r.questions[i],
        context = material(r, i),
        hash = key(r.examId, q, context);
      const checked = r.checked.includes(i);
      if (
        !exam.keys.has(hash) ||
        (!checked && (!stars.has(hash) || items.has(hash)))
      )
        continue;
      const at = r.learning?.find((x) => x.index === i)?.at ?? r.submittedAt!;
      const old = items.get(hash),
        ok = grade(q, r.answers[i]).correct;
      items.set(hash, {
        ref: hash,
        attempt: r._id,
        subject: r.subject || "Khác",
        topic: q.topic || "",
        material: context,
        q,
        answer: r.answers[i],
        wrong: (old?.wrong ?? 0) + Number(checked && !ok),
        last: ok || !checked ? old?.last : at,
        reviews: (old?.reviews ?? 0) + Number(!!old?.wrong),
        seen: (old?.seen ?? 0) + Number(checked),
        hits: (old?.hits ?? 0) + Number(ok),
        ms: Math.max(0, +at - +previous),
        reveal: r.settings.showCorrect && exam.rules.showCorrect,
        explain: r.settings.showExplanation && exam.rules.showExplanation,
        retry: !!(r.settings.retryWrong && exam.rules.retryWrong),
      });
      previous = at;
    }
  }
  for (const game of games ??
    (await Game.find({ user: a.id })
      .select("steps")
      .sort({ start: 1 })
      .lean())) {
    for (const s of game.steps) {
      const item = items.get(s.ref);
      if (!item) continue;
      item.reviews++;
      item.seen++;
      item.hits += Number(s.ok);
      if (!s.ok) {
        item.wrong++;
        if (!item.last || item.last < s.at) {
          item.last = s.at;
          item.answer = s.answer;
        }
      }
    }
  }
  return items;
}
function visible(item: Entry) {
  const { q, reveal, explain, ...info } = item;
  const f = practiceFeedback(q, item.answer);
  return {
    ...info,
    text: q.text,
    type: q.type,
    options: q.options,
    key: reveal ? f.key : [],
    explanation: explain ? f.explanation : "",
  };
}
smart.get(
  "/level",
  action(async (r) => level(await total(actor(r).id))),
);
smart.get(
  "/profile",
  action(async (r) => {
    await recoverPractice(actor(r).id);
    const a = actor(r),
      user = a.id,
      all = await runs(user),
      settings = await Settings.findById(user),
      today = day(new Date());
    const events: Parameters<typeof badges>[0] = [];
    const stats = new Map<
      string,
      {
        name: string;
        subject: string;
        topic: boolean;
        n: number;
        hits: number;
        weak: boolean;
      }
    >();
    const byDay = new Map<string, { date: string; n: number; hits: number }>();
    let count = 0,
      hits = 0,
      seconds = 0,
      best = 0;
    const types = new Map<string, { name: string; n: number; hits: number }>();
    for (const run of all) {
      let chain = 0,
        prior = -1;
      for (const e of run.learning ?? []) {
        const q = run.questions[e.index],
          ok = grade(q, run.answers[e.index]).correct;
        chain = ok ? (prior + 1 === e.index ? chain : 0) + 1 : 0;
        prior = e.index;
        best = Math.max(best, chain);
        const type = types.get(q.type) ?? { name: q.type, n: 0, hits: 0 };
        type.n++;
        type.hits += Number(ok);
        types.set(q.type, type);
        count++;
        hits += Number(ok);
        const date = day(e.at),
          daily = byDay.get(date) ?? { date, n: 0, hits: 0 };
        daily.n++;
        daily.hits += Number(ok);
        byDay.set(date, daily);
        let improved = false;
        const subject = run.subject || "Khác";
        for (const name of [null, q.topic || undefined]) {
          if (name === undefined) continue;
          const k = JSON.stringify([subject, name]),
            row = stats.get(k) ?? {
              name: name ?? subject,
              subject,
              topic: !!name,
              n: 0,
              hits: 0,
              weak: false,
            };
          row.n++;
          row.hits += Number(ok);
          if (name && row.n >= 5 && row.hits / row.n < 0.6) row.weak = true;
          if (row.weak && row.hits / row.n >= 0.8) improved = true;
          stats.set(k, row);
        }
        events.push({ at: e.at, correct: ok, combo: chain, improved });
      }
      const last = run.learning?.at(-1);
      if (last)
        seconds += Math.max(
          0,
          Math.round((+(run.submittedAt ?? last.at) - +run.startedAt) / 1000),
        );
      if (run.submittedAt && run.learning?.length === run.questions.length)
        events.push({
          at: run.submittedAt,
          finish: true,
          perfect: run.correctCount === run.questions.length,
        });
    }
    const games = await Game.find({ user }).sort({ start: -1 }).lean();
    for (const game of games)
      for (const step of game.steps)
        if (step.wrongBefore && step.ok)
          events.push({ at: step.at, review: true });
    const { rows, dates } = badges(events);
    const items = await bank(a, all, [...games].reverse()),
      mem = await Memory.find({ user }).lean();
    const notes = new Map(mem.map((m) => [m.ref, m]));
    const library = [...items.values()].map((item) => ({
      ...visible(item),
      memory: notes.get(item.ref),
    }));
    const cards = (await Card.find({ user }).lean()).filter(
      (c) => !c.ref || items.get(c.ref)?.reveal,
    );
    const source = id.optional().parse(r.query.source);
    const sourceXP = source
      ? ((
          await Ledger.aggregate([
            { $match: { user, source } },
            { $group: { _id: null, sum: { $sum: "$xp" } } },
          ])
        )[0]?.sum ?? 0)
      : 0;
    const ledger = await Ledger.find({ user, ...(source ? { source } : {}) })
      .sort({ at: -1 })
      .skip(page.parse(r.query.page) * 50)
      .limit(50)
      .lean();
    const activity = [...all]
      .sort(
        (a, b) =>
          +new Date(b.updatedAt ?? b.startedAt) -
          +new Date(a.updatedAt ?? a.startedAt),
      )
      .map((run) => ({
        progress: Math.min(
          run.questions.length,
          run.practiceIndex + Number(run.checked.includes(run.practiceIndex)),
        ),
        size: run.questions.length,
        score: run.settings.showScore ? run.score : undefined,
        max: run.maxScore,
        id: run._id,
        title: run.title,
        done: !!run.submittedAt,
        code: run.examCode,
        at: run.startedAt,
        best: combo(run).best,
      }));
    return {
      ...level(await total(user)),
      sourceXP,
      today,
      dates,
      ...streak(dates, today),
      goal: settings?.goal ?? 10,
      rank: !!settings?.rank,
      rows,
      library,
      cards,
      ledger,
      recent: activity.slice(0, 6),
      active: activity.filter((v) => !v.done),
      completed: new Set(
        all.filter((v) => v.status === "submitted").map((v) => v.examId),
      ).size,
      types: [...types.values()],
      count,
      hits,
      seconds,
      best,
      stats: [...stats.values()],
      trend: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
      perfectRecord: Math.max(
        0,
        ...games
          .filter(
            (g) =>
              g.mode === "perfect" &&
              g.done &&
              g.steps.length === g.refs.length &&
              g.steps.every((s) => s.ok),
          )
          .map((g) => g.steps.length),
      ),
      resume: games.find((g) => !g.done && (!g.end || +g.end > Date.now()))
        ?._id,
    };
  }),
);
smart.get(
  "/stars/:id",
  action(async (r) => {
    const user = actor(r).id;
    const run = need(
      await Attempt.findOne({
        _id: id.parse(r.params.id),
        userId: user,
        "settings.mode": "practice",
        "settings.allowReview": true,
      }),
    );
    const stars = new Set(await Memory.distinct("ref", { user, star: true }));
    return run.questions.flatMap((q, i) =>
      stars.has(key(run.examId, q, material(run, i))) ? [i] : [],
    );
  }),
);
smart.post(
  "/memory",
  action(async (r) => {
    const a = actor(r),
      v = z
        .object({
          ref: ref.optional(),
          attempt: id.optional(),
          index: z.number().int().nonnegative().optional(),
          star: z.boolean().optional(),
          tag: z.string().max(60).optional(),
          note: z.string().max(3000).optional(),
          mastered: z.boolean().optional(),
          rating: rating.optional(),
        })
        .strict()
        .parse(r.body);
    let hash = v.ref;
    if (!hash) {
      const run = need(
        await Attempt.findOne({
          _id: need(v.attempt),
          userId: a.id,
          "settings.mode": "practice",
          "settings.allowReview": true,
        }),
      );
      const i = v.index ?? -1;
      need(run.status === "active" && i <= run.practiceIndex, 403);
      hash = key(run.examId, need(run.questions[i]), material(run, i));
    } else need((await bank(a)).has(hash), 403);
    const _id = a.id + hash,
      old = await Memory.findById(_id);
    const { note, tag, star, mastered } = v;
    return Memory.findByIdAndUpdate(
      _id,
      {
        $set: {
          user: a.id,
          ref: hash,
          note,
          tag,
          star,
          mastered,
          ...(v.rating !== undefined ? schedule(old?.days ?? 0, v.rating) : {}),
        },
        ...(v.rating !== undefined
          ? { $push: { history: { rating: v.rating, at: new Date() } } }
          : {}),
      },
      { new: true, upsert: true },
    );
  }),
);
smart.post(
  "/cards",
  action(async (r) => {
    const a = actor(r),
      { card, ...data } = z
        .object({
          card: id.optional(),
          deck: z.string().trim().min(1).max(80),
          front: z.string().trim().min(1).max(12000),
          back: z.string().trim().min(1).max(12000),
          ref: ref.optional(),
        })
        .strict()
        .parse(r.body);
    if (data.ref) need((await bank(a)).get(data.ref)?.reveal, 403);
    if (card)
      return need(
        await Card.findOneAndUpdate(
          { _id: card, user: a.id, ref: data.ref ?? { $exists: false } },
          { $set: data },
          { new: true },
        ),
      );
    return Card.create({ ...data, user: a.id, due: new Date() });
  }),
);
smart.post(
  "/cards/:id",
  action(async (r) => {
    const a = actor(r),
      c = need(await Card.findOne({ _id: id.parse(r.params.id), user: a.id }));
    if (c.ref) need((await bank(a)).get(c.ref)?.reveal, 403);
    const value = rating.parse(r.body.rating);
    return need(
      await Card.findOneAndUpdate(
        { _id: c._id, user: a.id, __v: c.__v },
        {
          $set: schedule(c.days ?? 0, value),
          $inc: { __v: 1 },
          $push: { history: { at: new Date(), rating: value } },
        },
        { new: true },
      ),
      409,
    );
  }),
);
smart.get(
  "/ranking",
  action(async (r) => {
    const list = await Settings.distinct("_id", { rank: true });
    const leaders = await Ledger.aggregate([
      { $match: { user: { $in: list } } },
      { $group: { _id: "$user", xp: { $sum: "$xp" } } },
      { $sort: { xp: -1, _id: 1 } },
      { $limit: 100 },
    ]);
    return leaders.map((l, i) => ({
      place: i + 1,
      me: l._id === actor(r).id,
      name:
        "Foxy " + createHash("sha256").update(l._id).digest("hex").slice(0, 6),
      ...level(l.xp),
    }));
  }),
);
function state(g: Session, items: Map<string, Entry>) {
  const n = g.steps.length,
    done = g.done || !!(g.end && +g.end <= Date.now());
  const item = done
    ? undefined
    : need(
        items.get(g.refs[n % g.refs.length])?.retry &&
          items.get(g.refs[n % g.refs.length]),
        403,
        "Đề không còn cho phép ôn tập",
      );
  return {
    id: g._id,
    mode: g.mode,
    done,
    n,
    lives: g.lives,
    total: g.refs.length,
    hits: g.steps.filter((s) => s.ok).length,
    end: g.end,
    elapsed: Math.round(
      (Math.min(Date.now(), g.end?.getTime() ?? Infinity) - +g.start) / 1000,
    ),
    question: item
      ? {
          text: item.q.text,
          options: item.q.options,
          type: item.q.type,
          points: item.q.points,
          material: item.material,
          attempt: item.attempt,
        }
      : undefined,
  };
}
smart.post(
  "/sessions",
  action(async (r) => {
    const a = actor(r),
      v = z
        .object({
          mode: z.enum([
            "speed",
            "survival",
            "infinite",
            "mistakes",
            "perfect",
            "random",
            "adaptive",
            "saved",
            "due",
          ]),
          lives: z.union([z.literal(3), z.literal(5)]).default(3),
          count: z.number().int().min(1).max(200).default(20),
          subject: z.string().optional(),
          topic: z.string().optional(),
          refs: z.array(ref).max(200).optional(),
        })
        .strict()
        .parse(r.body);
    const items = await bank(a),
      notes = new Map(
        (await Memory.find({ user: a.id })).map((m) => [m.ref, m]),
      );
    const available = [...items.values()].filter(
      (i) =>
        i.retry &&
        (!v.subject || v.subject === i.subject) &&
        (!v.topic || v.topic === i.topic) &&
        (!v.refs || v.refs.includes(i.ref)),
    );
    const pool = available.filter((i) => {
      const m = notes.get(i.ref);
      if (v.mode === "mistakes") return i.wrong > 0;
      if (v.mode === "saved") return m?.star;
      if (v.mode === "due")
        return m?.mastered && !m.due
          ? false
          : m?.due
            ? +m.due <= Date.now()
            : i.wrong && !m?.mastered;
      return true;
    });
    need(
      pool.length,
      400,
      "Chưa có câu phù hợp. Hãy hoàn thành bài luyện cho phép xem lại và luyện lại câu sai.",
    );
    for (let i = pool.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    if (v.mode === "mistakes")
      pool.sort(
        (a, b) =>
          Number(!!notes.get(a.ref)?.mastered) -
            Number(!!notes.get(b.ref)?.mastered) || b.wrong - a.wrong,
      );
    if (v.mode === "adaptive" && pool.reduce((s, i) => s + i.seen, 0) >= 5) {
      const topics = new Map<string, number[]>();
      for (const i of pool) {
        const k = JSON.stringify([i.subject, i.topic]),
          t = topics.get(k) ?? [0, 0];
        t[0] += i.hits;
        t[1] += i.seen;
        topics.set(k, t);
      }
      function weight(i: Entry) {
        const m = notes.get(i.ref),
          [hits, n] = topics.get(JSON.stringify([i.subject, i.topic]))!;
        return (
          (1 - i.hits / Math.max(1, i.seen)) * 4 +
          Math.min(3, i.wrong) +
          (n >= 5 ? 1 - hits / n : 0) +
          Math.min(0.25, i.ms / 240000) -
          (m?.mastered ? 5 : 0) +
          (m?.due && +m.due <= Date.now() ? 2 : 0)
        );
      }
      pool.sort((a, b) => weight(b) - weight(a));
    }
    const g = await Game.create({
      user: a.id,
      mode: v.mode,
      refs: pool.slice(0, v.count).map((i) => i.ref),
      start: new Date(),
      lives: v.lives,
      done: false,
      end: v.mode === "speed" ? new Date(Date.now() + 60000) : undefined,
    });
    return state(g, items);
  }),
);
smart.post(
  "/sessions/:id/restart",
  action(async (r) => {
    const a = actor(r),
      previous = need(
        await Game.findOne({ _id: id.parse(r.params.id), user: a.id }),
      ),
      items = await bank(a);
    need(previous.done || (previous.end && +previous.end <= Date.now()), 409);
    need(
      previous.refs.every((hash) => items.get(hash)?.retry),
      403,
    );
    const lives =
      previous.lives +
      Number(previous.mode === "survival") *
        previous.steps.filter((s) => !s.ok).length;
    const game = await Game.create({
      user: a.id,
      mode: previous.mode,
      refs: previous.refs,
      start: new Date(),
      lives,
      done: false,
      end: previous.mode === "speed" ? new Date(Date.now() + 60000) : undefined,
    });
    return state(game, items);
  }),
);
smart.get(
  "/sessions/:id",
  action(async (r) =>
    state(
      need(
        await Game.findOne({ _id: id.parse(r.params.id), user: actor(r).id }),
      ),
      await bank(actor(r)),
    ),
  ),
);
smart.post(
  "/sessions/:id",
  action(async (r) => {
    const a = actor(r),
      v = z
        .object({
          n: z.number().int().nonnegative(),
          stop: z.boolean().optional(),
          answer: z
            .union([z.string().max(160), z.array(z.number().int()).max(12)])
            .optional(),
        })
        .strict()
        .parse(r.body);
    const g = need(
        await Game.findOne({
          _id: id.parse(r.params.id),
          user: a.id,
          done: false,
        }),
      ),
      items = await bank(a);
    const filter = {
      _id: g._id,
      user: a.id,
      done: false,
      steps: { $size: v.n },
    };
    if (v.stop || (g.end && +g.end <= Date.now()))
      return state(
        need(
          await Game.findOneAndUpdate(
            filter,
            { $set: { done: true } },
            { new: true },
          ),
          409,
        ),
        items,
      );
    need(g.steps.length === v.n, 409);
    const hash = g.refs[v.n % g.refs.length],
      i = need(items.get(hash));
    need(i.retry, 403);
    const answer = need(v.answer, 400);
    need(validAnswer(i.q, answer) && grade(i.q, answer).complete, 400);
    const f = practiceFeedback(i.q, answer),
      ok = f.correct,
      lives = g.lives - Number(!ok && g.mode === "survival"),
      at = new Date();
    const done =
      !lives ||
      (g.mode !== "infinite" && v.n + 1 >= g.refs.length) ||
      v.n >= 999 ||
      (!ok && g.mode === "perfect");
    const next = need(
      await Game.findOneAndUpdate(
        { ...filter, ...(g.end ? { end: { $gt: at } } : {}) },
        {
          $set: { lives, done },
          $push: {
            steps: { ref: hash, ok, at, answer, wrongBefore: !!i.wrong },
          },
        },
        { new: true },
      ),
      409,
    );
    const _id = a.id + hash,
      m = await Memory.findById(_id);
    await Memory.updateOne(
      { _id },
      {
        $set: { user: a.id, ref: hash, ...schedule(m?.days ?? 0, ok ? 2 : 0) },
        $push: { history: { at, rating: ok ? 2 : 0 } },
      },
      { upsert: true },
    );
    const earned =
      ok && i.wrong
        ? await grant(a.id, g._id, at, "review", policy.review, hash)
        : 0;
    return {
      ...state(next, items),
      feedback: {
        correct: ok,
        key: i.reveal ? f.key : [],
        explanation: i.explain ? f.explanation : "",
        earned,
      },
    };
  }),
);
