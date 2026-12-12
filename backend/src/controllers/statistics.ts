import { z } from "zod";
import ExcelJS from "exceljs";
import type { Request } from "express";
import { actor, action } from "../utils/http.js";
import { id, paging } from "../validators/domain.js";
import { Attempt } from "../models/index.js";
import { dashboard, measures, type Scope } from "../services/statistics.js";
import { ownClass, ownExam } from "../services/catalog.js";
export const overview = action((req) => dashboard(actor(req)));
export const classStats = action(async (req) => {
  const c = await ownClass(id.parse(req.params.id), actor(req));
  return measures({ teacherId: actor(req).id, classIds: c._id });
});
export const examStats = action(async (req) => {
  const e = await ownExam(id.parse(req.params.id), actor(req));
  return measures({ teacherId: actor(req).id, examId: e._id });
});
function filter(req: Request): Scope {
  const a = actor(req),
    scope: Scope =
      a.role === "teacher" ? { teacherId: a.id } : { userId: a.id };
  const q = z
    .object({
      examId: id.optional(),
      classId: id.optional(),
      studentId: id.optional(),
      status: z.enum(["active", "submitted"]).optional(),
      search: z.string().trim().max(100).optional(),
    })
    .parse(req.query);
  if (q.status) scope.status = q.status;
  if (q.examId) scope.examId = q.examId;
  if (q.classId) scope.classIds = q.classId;
  if (q.studentId && a.role === "teacher") scope.userId = q.studentId;
  if (q.search)
    scope.name = new RegExp(
      Array.from(q.search, (c) => c.replace(/[^\p{L}\p{N} ]/u, "\\" + c)).join(
        "",
      ),
      "i",
    );
  return scope;
}
export const results = action(async (req) => {
  const scope = filter(req),
    p = paging
      .extend({ order: z.enum(["asc", "desc"]).optional() })
      .parse(req.query),
    teacher = actor(req).role === "teacher";
  const rows = await Attempt.find(scope)
    .select(
      "name title examId userId startedAt submittedAt status score maxScore settings.showScore" +
        (teacher ? " essays.status" : ""),
    )
    .sort(
      teacher && p.order
        ? { score: p.order === "asc" ? 1 : -1, _id: 1 }
        : { startedAt: -1, _id: 1 },
    )
    .skip((p.page - 1) * p.limit)
    .limit(p.limit);
  return {
    items: rows.map((r) => ({
      ...r.toObject(),
      essays: undefined,
      ...(teacher && r.essays?.length
        ? {
            essayState: r.essays.every((e) => e.status === "finalized")
              ? "done"
              : "pending",
          }
        : {}),
      score:
        actor(req).role === "teacher" || r.settings.showScore
          ? r.score
          : undefined,
    })),
    total: await Attempt.countDocuments(scope),
  };
});
export const excel = action(async (req, res) => {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res });
  res
    .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    .attachment("FoxExam.xlsx");
  const sheet = workbook.addWorksheet("Kết quả");
  sheet
    .addRow([
      "Học sinh",
      "Đề thi",
      "Trạng thái",
      "Điểm",
      "Điểm tối đa",
      "Bắt đầu",
      "Nộp bài",
    ])
    .commit();
  for await (const r of Attempt.find(filter(req))
    .select("name title status score maxScore startedAt submittedAt")
    .sort({ startedAt: -1 })
    .cursor()) {
    sheet
      .addRow([
        r.name,
        r.title,
        r.status,
        r.score,
        r.maxScore,
        r.startedAt,
        r.submittedAt,
      ])
      .commit();
  }
  sheet.commit();
  await workbook.commit();
});
