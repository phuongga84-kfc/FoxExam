import { z } from "zod";
import { Attempt, Exam, Folder } from "../models/index.js";
import { action, actor, need } from "../utils/http.js";
import { id, paging } from "../validators/domain.js";
import { forActor } from "../services/attempts.js";
import { describe } from "../services/catalog.js";

const folderBody = z
  .object({ name: z.string().trim().min(1).max(120) })
  .strict();
export const folders = action(async (req) => {
  const filter = { teacherId: actor(req).id },
    p = paging.parse(req.query);
  return {
    items: await Folder.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip((p.page - 1) * p.limit)
      .limit(p.limit),
    total: await Folder.countDocuments(filter),
  };
});
export const addFolder = action(async (req) =>
  Folder.create({ ...folderBody.parse(req.body), teacherId: actor(req).id }),
);
export const renameFolder = action(async (req) =>
  need(
    await Folder.findOneAndUpdate(
      { _id: id.parse(req.params.id), teacherId: actor(req).id },
      folderBody.parse(req.body),
      { new: true },
    ),
  ),
);
export const deleteFolder = action(async (req) => {
  const teacherId = actor(req).id,
    folderId = id.parse(req.params.id);
  need(await Folder.findOneAndDelete({ _id: folderId, teacherId }));
  await Exam.updateMany({ teacherId, folderId }, { $set: { folderId: null } });
  return { ok: true };
});
export const move = action(async (req) => {
  const { ids, folderId } = z
    .object({ ids: z.array(id).min(1).max(100), folderId: id.nullable() })
    .strict()
    .parse(req.body);
  const teacherId = actor(req).id,
    filter = { teacherId, status: { $ne: "trashed" }, _id: { $in: ids } };
  if (folderId) need(await Folder.exists({ _id: folderId, teacherId }));
  need((await Exam.countDocuments(filter)) === new Set(ids).size, 404);
  await Exam.updateMany(filter, { $set: { folderId } });
  if (folderId && !(await Folder.exists({ _id: folderId, teacherId })))
    await Exam.updateMany(
      { ...filter, folderId },
      { $set: { folderId: null } },
    );
  return { ok: true };
});
export const library = action(async (req) => {
  const teacherId = actor(req).id,
    { page, limit } = paging.parse(req.query);
  const { folder, search, trash } = z
    .object({
      folder: id.optional(),
      trash: z.enum(["1"]).optional(),
      search: z.string().trim().max(120).default(""),
    })
    .parse(req.query);
  if (folder) need(await Folder.exists({ _id: folder, teacherId }));
  const literal = new RegExp(
    Array.from(search, (c) =>
      /[a-zA-Z0-9\p{L}\p{N} ]/u.test(c) ? c : "\\" + c,
    ).join(""),
    "i",
  );
  const filter = { teacherId, name: literal };
  const live = folder ? [] : await Folder.distinct("_id", { teacherId });
  const exams = {
    teacherId,
    status: trash ? "trashed" : { $ne: "trashed" },
    ...(trash ? {} : { folderId: folder || { $nin: live } }),
    title: literal,
  };
  const n = folder || trash ? 0 : await Folder.countDocuments(filter),
    skip = (page - 1) * limit;
  const dirs =
    skip < n
      ? await Folder.find(filter)
          .sort({ name: 1, _id: 1 })
          .skip(skip)
          .limit(limit)
      : [];
  const rows =
    dirs.length === limit
      ? []
      : await Exam.find(exams)
          .sort({ updatedAt: -1, _id: 1 })
          .skip(Math.max(0, skip - n))
          .limit(limit - dirs.length);
  const pending = await Attempt.aggregate<{ _id: string; count: number }>([
    {
      $match: {
        teacherId,
        examId: { $in: rows.map((e) => e._id) },
        essays: { $elemMatch: { status: { $ne: "finalized" } } },
      },
    },
    { $group: { _id: "$examId", count: { $sum: 1 } } },
  ]);
  return {
    folders: dirs,
    exams: await Promise.all(
      rows.map(async (e) => ({
        ...(await describe(e)),
        hasEssay: e.questions.some((q) => q.type === "essay"),
        pending: pending.find((x) => x._id === e._id)?.count ?? 0,
      })),
    ),
    total: n + (await Exam.countDocuments(exams)),
  };
});
export const leaderboard = action(async (req) => {
  const examId = id.parse(req.params.id),
    e = need(await Exam.findById(examId)),
    { page, limit } = paging.parse(req.query);
  const owner = req.actor?.id === e.teacherId;
  if (!owner)
    need(
      e.settings.shareRanking &&
        e.settings.showScore &&
        (await Attempt.exists({
          examId,
          actor: forActor(req),
          status: "submitted",
          score: { $type: "number" },
          "settings.mode": { $ne: "practice" },
          "settings.showScore": true,
        })),
      403,
      "Bảng xếp hạng chưa được chia sẻ",
    );
  const skip = (page - 1) * limit;
  const [data] = await Attempt.aggregate([
    {
      $match: {
        examId,
        status: "submitted",
        score: { $type: "number" },
        "settings.mode": { $ne: "practice" },
        ...(owner ? {} : { "settings.showScore": true }),
      },
    },
    { $set: { durationMs: { $subtract: ["$submittedAt", "$startedAt"] } } },
    { $sort: { score: -1, durationMs: 1, submittedAt: 1, _id: 1 } },
    { $group: { _id: "$actor", best: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$best" } },
    { $sort: { score: -1, durationMs: 1, submittedAt: 1, _id: 1 } },
    {
      $facet: {
        items: [
          { $skip: skip },
          { $limit: limit },
          { $project: { _id: 0, name: 1, score: 1, durationMs: 1 } },
        ],
        total: [{ $count: "n" }],
      },
    },
  ]);
  return {
    items: data.items.map(
      (r: { name: string; score: number; durationMs: number }, i: number) => ({
        ...r,
        rank: skip + i + 1,
      }),
    ),
    total: data.total[0]?.n ?? 0,
  };
});
