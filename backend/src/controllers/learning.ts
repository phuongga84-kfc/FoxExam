import { z } from "zod";
import { Attempt, Classroom, Exam } from "../models/index.js";
import { action, actor, need } from "../utils/http.js";
import { paging, id } from "../validators/domain.js";
import { examScope } from "../services/catalog.js";
import { grade } from "../services/grading.js";
const escaped = (s: string) =>
  new RegExp(s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&"), "i");
export const history = action(async (req) => {
  const q = paging
    .extend({
      search: z.string().trim().max(150).optional(),
      classId: id.optional(),
      status: z.enum(["active", "submitted"]).optional(),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
      sort: z.enum(["recent", "old", "score"]).default("recent"),
    })
    .parse(req.query);
  need(
    !q.from || !q.to || q.from <= q.to,
    400,
    "Khoảng thời gian không hợp lệ",
  );
  const filter = {
    userId: actor(req).id,
    ...(q.search && { title: escaped(q.search) }),
    ...(q.classId && { classIds: q.classId }),
    ...(q.status && { status: q.status }),
    ...((q.from || q.to) && {
      startedAt: {
        ...(q.from && { $gte: new Date(q.from) }),
        ...(q.to && { $lt: new Date(q.to) }),
      },
    }),
  };
  const direction = q.sort === "old" ? (1 as const) : (-1 as const);
  const [items, total] = await Promise.all([
    Attempt.aggregate([
      { $match: filter },
      // Use the history index before the score-visibility projection.
      ...(q.sort === "score"
        ? []
        : [{ $sort: { startedAt: direction, _id: -direction as 1 | -1 } }]),
      {
        $project: {
          name: 1,
          title: 1,
          examCode: 1,
          examId: 1,
          classIds: 1,
          status: 1,
          legacy: { $ne: [{ $ifNull: ["$settings.mode", null] }, "practice"] },
          startedAt: 1,
          submittedAt: 1,
          maxScore: 1,
          score: { $cond: ["$settings.showScore", "$score", "$$REMOVE"] },
        },
      },
      ...(q.sort === "score"
        ? [{ $sort: { score: -1, startedAt: -1, _id: 1 } as const }]
        : []),
      { $skip: (q.page - 1) * q.limit },
      { $limit: q.limit },
    ]),
    Attempt.countDocuments(filter),
  ]);
  const classes = await Classroom.find({
    _id: { $in: items.flatMap((r) => r.classIds) },
  })
    .select("name")
    .lean();
  const exams = await Exam.find({
    _id: { $in: items.filter((r) => !r.examCode).map((r) => r.examId) },
  })
    .select("code")
    .lean();
  return {
    items: items.map((r) => ({
      ...r,
      examCode: r.examCode ?? exams.find((e) => e._id === r.examId)?.code,
      classNames: (r.classIds ?? []).map(
        (id: string) =>
          classes.find((c) => c._id === id)?.name ?? "Lớp đã lưu trữ",
      ),
    })),
    total,
  };
});
export const insights = action(async (req) => {
  const userId = actor(req).id,
    topics = new Map<string, [number, number]>(),
    types = new Map<string, [number, number]>(),
    months = new Map<string, number>();
  const trend: { title: string; date: Date; percent: number }[] = [];
  const completed = new Set<string>();
  const monthFormat = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
  });
  for await (const run of Attempt.find({ userId, "settings.mode": "practice" })
    .select(
      "examId startedAt title status submittedAt score maxScore settings.showScore settings.showCorrect settings.allowReview questions.type questions.points questions.correct questions.questionId questions.optionIds questions.correctIds questions.accepted questions.scale questions.topic answers checked",
    )
    .sort({ submittedAt: 1, _id: 1 })
    .lean()
    .cursor()) {
    const month = monthFormat.format(run.startedAt);
    months.set(month, (months.get(month) ?? 0) + 1);
    if (run.status !== "submitted") continue;
    completed.add(run.examId);
    if (run.settings.showScore && typeof run.score === "number") {
      trend.push({
        title: run.title,
        date: run.submittedAt!,
        percent: (100 * run.score) / run.maxScore,
      });
      if (trend.length > 100) trend.shift();
    }
    if (!run.settings.showCorrect || !run.settings.allowReview) continue;
    run.questions.forEach((q, i) => {
      if (q.type === "essay" || !run.checked?.includes(i)) return;
      const hit = grade(q, run.answers[i] ?? []).correct ? 1 : 0;
      for (const [map, key] of [
        [types, q.type],
        [topics, q.topic],
      ] as const) {
        if (!key) continue;
        const count = map.get(key) ?? [0, 0];
        count[0] += hit;
        count[1]++;
        map.set(key, count);
      }
    });
  }
  const breakdown = (map: typeof topics) =>
    Array.from(map, ([label, [hits, total]]) => ({
      label,
      hits,
      total,
      percent: (100 * hits) / total,
    })).sort((a, b) => a.percent - b.percent);
  return {
    completedExams: completed.size,
    trend,
    months: Array.from(months, ([month, count]) => ({ month, count })).sort(
      (a, b) => a.month.localeCompare(b.month),
    ),
    topics: breakdown(topics),
    types: breakdown(types),
  };
});
const item = z.object({ index: z.number().int().min(0).max(199) });
export const bookmark = action(async (req) => {
  const { index } = item.parse(req.body),
    owner = actor(req).id;
  const run = need(
    await Attempt.findOne({
      _id: id.parse(req.params.id),
      userId: owner,
      status: "submitted",
      "settings.mode": "practice",
      "settings.allowReview": true,
      "settings.showCorrect": true,
    }),
  );
  need(
    await Exam.exists({ ...(await examScope(actor(req))), _id: run.examId }),
    403,
  );
  const q = need(run.questions[index]);
  need(
    q.type !== "essay" && !grade(q, run.answers[index] ?? []).correct,
    400,
    "Chỉ lưu câu sai hoặc bỏ trống",
  );
  await Attempt.updateOne(
    { _id: run._id, userId: owner },
    { $addToSet: { bookmarks: index } },
  );
  return { ok: true };
});
export const editBookmark = action(async (req) => {
  const owner = actor(req).id,
    index = z.coerce.number().int().min(0).max(199).parse(req.params.index);
  const filter = {
    _id: id.parse(req.params.id),
    userId: owner,
    bookmarks: index,
  };
  if (req.method === "DELETE")
    need(
      (
        await Attempt.updateOne(filter, {
          $pull: { bookmarks: index, reviewed: index },
        })
      ).matchedCount,
    );
  else {
    const { reviewed } = z.object({ reviewed: z.boolean() }).parse(req.body);
    need(
      (
        await Attempt.updateOne(
          filter,
          reviewed
            ? { $addToSet: { reviewed: index } }
            : { $pull: { reviewed: index } },
        )
      ).matchedCount,
    );
  }
  return { ok: true };
});
export const bookmarks = action(async (req) => {
  const q = paging
    .extend({
      search: z.string().trim().max(150).optional(),
      topic: z.string().max(120).optional(),
      subject: z.string().max(120).optional(),
      reviewed: z.enum(["true", "false"]).optional(),
    })
    .parse(req.query);
  const [data] = await Attempt.aggregate([
    {
      $match: {
        userId: actor(req).id,
        "settings.mode": "practice",
        status: "submitted",
        examId: {
          $in: await Exam.distinct("_id", await examScope(actor(req))),
        },
        "settings.showCorrect": true,
        "settings.allowReview": true,
        "bookmarks.0": { $exists: true },
      },
    },
    { $unwind: "$bookmarks" },
    {
      $set: {
        question: { $arrayElemAt: ["$questions", "$bookmarks"] },
        answer: { $arrayElemAt: ["$answers", "$bookmarks"] },
        done: { $in: ["$bookmarks", { $ifNull: ["$reviewed", []] }] },
      },
    },
    {
      $match: {
        ...(q.search && { "question.text": escaped(q.search) }),
        ...(q.topic && { "question.topic": q.topic }),
        ...(q.subject && { subject: q.subject }),
        ...(q.reviewed && { done: q.reviewed === "true" }),
      },
    },
    { $sort: { submittedAt: -1, _id: 1, bookmarks: 1 } },
    {
      $facet: {
        items: [
          { $skip: (q.page - 1) * q.limit },
          { $limit: q.limit },
          {
            $project: {
              title: 1,
              subject: 1,
              index: "$bookmarks",
              done: 1,
              answer: 1,
              type: "$question.type",
              options: "$question.options",
              correct: "$question.correct",
              accepted: "$question.accepted",
              text: "$question.text",
              topic: "$question.topic",
              explanation: {
                $cond: [
                  "$settings.showExplanation",
                  "$question.explanation",
                  "$$REMOVE",
                ],
              },
            },
          },
        ],
        total: [{ $count: "n" }],
      },
    },
  ]);
  return { items: data.items, total: data.total[0]?.n ?? 0 };
});
