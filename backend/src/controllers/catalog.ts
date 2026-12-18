import { z } from "zod";
import { Classroom, Exam, Folder, User, newCode } from "../models/index.js";
import { action, actor, need } from "../utils/http.js";
import {
  classInput,
  code,
  examInput,
  id,
  paging,
} from "../validators/domain.js";
import { identifyQuestions } from "../services/attempt-order.js";
import { attemptInfo } from "../services/attempts.js";
import * as catalog from "../services/catalog.js";
import { studentExamFilter } from "../services/exam-filters.js";
export const classes = action(async (req) => {
  const a = actor(req),
    p = paging.parse(req.query),
    filter = catalog.myClasses(a);
  const rows = await Classroom.find(filter)
    .sort({ createdAt: -1 })
    .skip((p.page - 1) * p.limit)
    .limit(p.limit);
  return {
    items: await Promise.all(rows.map((c) => catalog.classDetail(c._id, a))),
    total: await Classroom.countDocuments(filter),
  };
});
export const classDetail = action((req) =>
  catalog.classDetail(id.parse(req.params.id), actor(req)),
);
export const createClass = action(async (req, res) => {
  const v = classInput.parse(req.body);
  res.status(201);
  return Classroom.create({ ...v, teacherId: actor(req).id });
});
export const editClass = action(async (req) => {
  const v = classInput
    .partial()
    .extend({ status: z.enum(["active", "locked", "archived"]).optional() })
    .strict()
    .parse(req.body);
  return need(
    await Classroom.findOneAndUpdate(
      { _id: id.parse(req.params.id), teacherId: actor(req).id },
      { $set: v },
      { new: true },
    ),
  );
});
export const archiveClass = action(async (req) =>
  need(
    await Classroom.findOneAndUpdate(
      { _id: id.parse(req.params.id), teacherId: actor(req).id },
      { status: "archived" },
      { new: true },
    ),
  ),
);
export const rotateCode = action(async (req) =>
  need(
    await Classroom.findOneAndUpdate(
      { _id: id.parse(req.params.id), teacherId: actor(req).id },
      { joinCode: newCode() },
      { new: true },
    ),
  ),
);
export const join = action(async (req) => {
  const v = code.parse(req.body?.code);
  const c = need(
    await Classroom.findOneAndUpdate(
      { joinCode: v, status: "active", members: { $ne: actor(req).id } },
      { $addToSet: { members: actor(req).id } },
      { new: true },
    ),
    409,
    "Mã không hợp lệ, lớp đã khóa hoặc bạn đã tham gia",
  );
  return { _id: c._id };
});
export const leave = action(async (req) => {
  need(
    await Classroom.findOneAndUpdate(
      { _id: id.parse(req.params.id), members: actor(req).id },
      { $pull: { members: actor(req).id } },
    ),
  );
  return { ok: true };
});
export const removeMember = action(async (req) => {
  need(
    await Classroom.findOneAndUpdate(
      { _id: id.parse(req.params.id), teacherId: actor(req).id },
      { $pull: { members: id.parse(req.params.userId) } },
    ),
  );
  return { ok: true };
});
export const members = action(async (req) => {
  const c = await catalog.ownClass(id.parse(req.params.id), actor(req)),
    p = paging.parse(req.query);
  return {
    items: await User.find({ _id: { $in: c.members } })
      .select("fullName email")
      .sort({ fullName: 1, _id: 1 })
      .skip((p.page - 1) * p.limit)
      .limit(p.limit),
    total: c.members.length,
  };
});
export const exams = action(async (req) => {
  const a = actor(req),
    p = paging.parse(req.query);
  const scope = await catalog.examScope(a);
  if (req.query.classId)
    await catalog.classDetail(id.parse(req.query.classId), a);
  const filter = {
    ...scope,
    ...(a.role === "student" ? studentExamFilter(req.query) : {}),
    ...(req.query.classId ? { classIds: id.parse(req.query.classId) } : {}),
  };
  const rows = await Exam.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((p.page - 1) * p.limit)
    .limit(p.limit);
  return {
    items: await Promise.all(rows.map((e) => catalog.describe(e))),
    total: await Exam.countDocuments(filter),
  };
});
export const detail = action(async (req, res) => {
  const e = await catalog.accessibleExam(id.parse(req.params.id), req.actor);
  if (e.teacherId === req.actor?.id) return catalog.describe(e, true);
  return {
    ...(await catalog.describe(e)),
    ...(await attemptInfo(req, res, e)),
  };
});
export const byCode = action(async (req, res) => {
  const e = need(
    await Exam.findOne({
      code: code.parse(req.params.code),
      examType: "public",
      status: "published",
      "settings.mode": "practice",
    }),
  );
  return {
    ...(await catalog.describe(e)),
    ...(await attemptInfo(req, res, e)),
  };
});
export const createExam = action(async (req, res) => {
  const a = actor(req),
    v = examInput.parse(req.body);
  v.questions = identifyQuestions(v.questions);
  await catalog.validateClasses(v, a);
  res.status(201);
  const folderId = id.optional().parse(req.query.folder);
  if (folderId) need(await Folder.exists({ _id: folderId, teacherId: a.id }));
  return Exam.create({ ...v, folderId, teacherId: a.id });
});
export const editExam = action(async (req) => {
  const a = actor(req),
    v = examInput.parse(req.body);
  v.questions = identifyQuestions(v.questions);
  await catalog.validateClasses(v, a);
  const version = z
    .string()
    .datetime()
    .optional()
    .parse(req.get("X-Exam-Version"));
  const scope = {
    _id: id.parse(req.params.id),
    teacherId: a.id,
    status: { $ne: "trashed" },
    "settings.mode": "practice",
  };
  const updated = await Exam.findOneAndUpdate(
    { ...scope, ...(version ? { updatedAt: new Date(version) } : {}) },
    { $set: v },
    { new: true },
  );
  if (!updated && version) need(await Exam.exists(scope));
  return need(
    updated,
    version ? 409 : 404,
    version
      ? "Đề đã thay đổi. Tải lại trước khi cập nhật."
      : "Không tìm thấy bộ câu hỏi",
  );
});
export const examStatus = (
  status: "published" | "archived" | "trashed" | "draft",
  from?: "published",
) =>
  action(async (req) =>
    need(
      await Exam.findOneAndUpdate(
        {
          _id: id.parse(req.params.id),
          teacherId: actor(req).id,
          ...(status === "published" ? { "settings.mode": "practice" } : {}),
          status: from ?? (status === "draft" ? "trashed" : { $ne: "trashed" }),
        },
        { status },
        { new: true },
      ),
    ),
  );
export const copyExam = action(async (req) => {
  const e = await catalog.ownExam(id.parse(req.params.id), actor(req));
  const {
    _id,
    code: _code,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...v
  } = e.toObject();
  need(
    !v.questions.some((q) => String(q.type) === "essay"),
    409,
    "Nội dung cũ chỉ có thể xem",
  );
  return Exam.create({
    ...v,
    settings: {
      ...v.settings,
      mode: "practice",
      showScore: true,
      showCorrect: true,
      allowReview: true,
      showExplanation: true,
      retryWrong: true,
    },
    title: e.title + " (bản sao)",
    status: "draft",
  });
});
