import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Attempt, type EssayReview } from "../models/index.js";
import { actor, action, need } from "../utils/http.js";
import { id, paging } from "../validators/domain.js";

const states = [
  "pending",
  "grading",
  "ai_graded",
  "reviewing",
  "finalized",
  "failed",
] as const;
export const list = action(async (req) => {
  const p = paging
    .extend({
      examId: id.optional(),
      studentName: z.string().trim().max(100).optional(),
      studentId: id.optional(),
      classId: id.optional(),
      status: z.enum(states).optional(),
    })
    .parse(req.query);
  const filter = {
    teacherId: actor(req).id,
    ...(p.studentName && {
      name: new RegExp(
        Array.from(p.studentName, (c) =>
          /[a-zA-Z0-9 ]/.test(c) || c.codePointAt(0)! > 127 ? c : "\\" + c,
        ).join(""),
        "i",
      ),
    }),
    ...(p.examId && { examId: p.examId }),
    ...(p.studentId && { userId: p.studentId }),
    ...(p.classId && { classIds: p.classId }),
    "essays.status": p.status ?? {
      $in: states.filter((s) => s !== "finalized"),
    },
  };
  const [items, total] = await Promise.all([
    Attempt.find(filter)
      .select("name title submittedAt examId essays.status")
      .sort({ submittedAt: 1, _id: 1 })
      .skip((p.page - 1) * p.limit)
      .limit(p.limit),
    Attempt.countDocuments(filter),
  ]);
  return {
    items: items.map(
      ({ _id, name, title, submittedAt, examId, essays = [] }) => ({
        _id,
        name,
        title,
        submittedAt,
        examId,
        done: essays.filter((e) => e.status === "finalized").length,
        count: essays.length,
      }),
    ),
    total,
  };
});
export const saveFeedbackDraft = action(async (req) => {
  const attemptId = id.parse(req.params.id);
  const index = z.coerce.number().int().nonnegative().parse(req.params.index);
  const body = z
    .object({ text: z.string().max(4000), version: id.nullable() })
    .parse(req.body);
  const scope = {
    _id: attemptId,
    teacherId: actor(req).id,
    status: "submitted",
  };
  const run = need(
    await Attempt.findOne({
      ...scope,
      essays: { $elemMatch: { index } },
    }).select("essays.index"),
  );
  const position = run.essays!.findIndex((row) => row.index === index);
  const field = "essays." + position;
  const draft = { text: body.text, version: randomUUID() };
  need(
    await Attempt.findOneAndUpdate(
      {
        ...scope,
        [field + ".index"]: index,
        [field + ".status"]: { $ne: "finalized" },
        [field + ".feedbackDraft.version"]: body.version,
      },
      { $set: { [field + ".feedbackDraft"]: draft }, $inc: { revision: 1 } },
    ),
    409,
    "Nhận xét đã thay đổi hoặc bài đã chốt. Hãy tải lại để xem phiên bản mới.",
  );
  return draft;
});
export const detail = action(async (req) => {
  const run = need(
    await Attempt.findOne({
      _id: id.parse(req.params.id),
      teacherId: actor(req).id,
      "essays.0": { $exists: true },
    }),
  );
  return {
    examId: run.examId,
    revision: run.revision,
    title: run.title,
    name: run.name,
    essays: run.essays!.map((e) => ({
      ...e,
      question: run.questions[e.index],
      answer: run.answers[e.index],
    })),
  };
});
function finalize(
  run: InstanceType<typeof Attempt>,
  row: EssayReview,
  score: number,
  feedback: string,
  by: string,
) {
  const at = new Date();
  Object.assign(row, {
    status: "finalized",
    queued: false,
    finalScore: score,
    gradedBy: by,
    finalizedAt: at,
  });
  delete row.feedbackDraft;
  row.history.push({ score, feedback, at, by });
  const rows = run.essays!;
  if (!rows.every((e) => e.status === "finalized")) return { essays: rows };
  const earned =
    run.objectivePoints! +
    rows.reduce((sum, e) => sum + (e.finalScore ?? e.teacherScore!), 0);
  const total = run.questions.reduce((sum, q) => sum + q.points, 0);
  const scaled =
    run.settings.scoring === "direct"
      ? earned
      : (earned * run.maxScore) / total;
  return { essays: rows, score: Math.round(scaled * 100) / 100 };
}
export const change = action(async (req) => {
  const input = z
    .discriminatedUnion("action", [
      z.object({
        action: z.literal("finalize"),
        score: z.number().finite().nonnegative(),
        feedback: z.string().trim().max(4000),
      }),
      z.object({ action: z.literal("review") }),
    ])
    .and(
      z.object({
        index: z.number().int().nonnegative(),
        revision: z.number().int().nonnegative(),
      }),
    )
    .parse(req.body);
  const owner = actor(req).id,
    run = need(
      await Attempt.findOne({
        _id: id.parse(req.params.id),
        teacherId: owner,
        status: "submitted",
      }),
    );
  const rows = run.essays ?? [],
    row = need(rows.find((e) => e.index === input.index)),
    q = run.questions[row.index];
  need(run.revision === input.revision, 409, "Bài chấm đã thay đổi");
  const update: Record<string, unknown> = { essays: rows };
  if (input.action === "review") {
    need(row.status !== "finalized", 409, "Điểm đã xác nhận");
    Object.assign(row, { status: "reviewing", queued: false });
  } else {
    need(input.score <= q.points, 400, "Điểm vượt thang điểm");
    row.teacherScore = input.score;
    row.teacherFeedback = input.feedback;
    Object.assign(
      update,
      finalize(run, row, input.score, input.feedback, owner),
    );
  }
  need(
    await Attempt.findOneAndUpdate(
      { _id: run._id, teacherId: owner, revision: input.revision },
      { $set: update, $inc: { revision: 1 } },
    ),
    409,
    "Bài chấm đã thay đổi",
  );
  return { ok: true };
});
// Idempotent on restart. Match individual rows so mixed reviews keep all final grades.
export async function processEssay() {
  const waiting = ["failed", "grading"];
  await Attempt.updateMany(
    {
      essays: {
        $elemMatch: {
          $or: [
            { status: { $in: waiting } },
            { status: "pending", queued: true },
          ],
        },
      },
    },
    {
      $set: {
        "essays.$[row].status": "pending",
        "essays.$[row].queued": false,
      },
      $unset: {
        "essays.$[row].lease": "",
        "essays.$[row].error": "",
        "essays.$[row].availableAt": "",
      },
      $inc: { revision: 1 },
    },
    {
      arrayFilters: [
        {
          $or: [
            { "row.status": { $in: waiting } },
            { "row.status": "pending", "row.queued": true },
          ],
        },
      ],
    },
  );
}
