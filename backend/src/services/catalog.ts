import { identifyQuestions } from "./attempt-order.js";
import { ImageFile, imageIds } from "./images.js";
import { Classroom, Exam, Attempt, User } from "../models/index.js";
import { need, type Actor } from "../utils/http.js";
import type { ExamInput } from "../validators/domain.js";
export const ownClass = async (id: string, a: Actor) =>
  need(await Classroom.findOne({ _id: id, teacherId: a.id }));
export const ownExam = async (id: string, a: Actor) =>
  need(await Exam.findOne({ _id: id, teacherId: a.id }));
export const myClasses = (a: Actor) =>
  a.role === "teacher"
    ? { teacherId: a.id }
    : { members: a.id, status: { $ne: "archived" } };
export async function examScope(a: Actor) {
  if (a.role === "teacher")
    return { teacherId: a.id, status: { $ne: "trashed" } };
  const ids = await Classroom.distinct("_id", myClasses(a));
  return {
    "settings.mode": "practice",
    status: "published",
    $or: [{ classIds: { $in: ids } }, { examType: "public" }],
  };
}
export async function validateClasses(e: ExamInput, a: Actor) {
  const sources = [
    ...e.sections.map((s) => s.material ?? ""),
    ...e.questions.flatMap((q) => [q.text, q.explanation, ...q.options]),
  ];
  const ids = [...new Set(sources.flatMap(imageIds))];
  need(
    !ids.length ||
      (await ImageFile.countDocuments({
        _id: { $in: ids },
        owner: a.id,
        attemptId: null,
      })) === ids.length,
    400,
    "Ảnh không thuộc giáo viên",
  );
  need(
    (await Classroom.countDocuments({
      _id: { $in: e.classIds },
      teacherId: a.id,
      status: "active",
    })) === e.classIds.length,
    400,
    "Danh sách lớp không hợp lệ",
  );
}
export function examState(e: InstanceType<typeof Exam>) {
  if (e.status !== "published") return e.status;
  return "ongoing";
}
export async function describe(
  e: InstanceType<typeof Exam>,
  includeQuestions = false,
) {
  const { questions, sections, ...data } = e.toObject();
  return {
    ...data,
    legacy: e.settings.mode !== "practice",
    canCopy: !questions.some((q) => String(q.type) === "essay"),
    state: examState(e),
    classNames: await Classroom.distinct("name", { _id: { $in: e.classIds } }),
    questionCount: questions.length,
    participants: await Attempt.countDocuments({
      examId: e._id,
      "settings.mode": "practice",
    }),
    ...(includeQuestions
      ? { questions: identifyQuestions(questions, e._id), sections }
      : {}),
  };
}
export async function accessibleExam(id: string, a?: Actor) {
  const e = need(await Exam.findById(id));
  if (a?.id === e.teacherId) return e;
  need(e.status === "published" && e.settings.mode === "practice", 404);
  if (e.examType === "class")
    need(
      a?.role === "student" &&
        (await Classroom.exists({
          _id: { $in: e.classIds },
          members: a.id,
          status: { $ne: "archived" },
        })),
      403,
      "Bộ câu hỏi dành cho thành viên lớp",
    );
  return e;
}
export async function classDetail(id: string, a: Actor) {
  const c = need(await Classroom.findOne({ _id: id, ...myClasses(a) }));
  const u = await User.findById(c.teacherId);
  return {
    ...c.toObject(),
    members: undefined,
    joinCode: a.role === "teacher" ? c.joinCode : undefined,
    memberCount: c.members.length,
    teacherName: u?.fullName,
  };
}
