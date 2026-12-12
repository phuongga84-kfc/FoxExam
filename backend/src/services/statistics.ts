import { Attempt, Classroom, Exam } from "../models/index.js";
import { myClasses, describe, examScope } from "./catalog.js";
import type { Actor } from "../utils/http.js";
export type Scope = {
  status?: "active" | "submitted";
  teacherId?: string;
  userId?: string;
  examId?: string;
  classIds?: string;
  name?: RegExp;
};
export async function measures(scope: Scope, visibleOnly = false) {
  const [data] = await Attempt.aggregate([
    { $match: scope },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              completed: {
                $sum: { $cond: [{ $eq: ["$status", "submitted"] }, 1, 0] },
              },
            },
          },
        ],
        scores: [
          {
            $match: {
              status: "submitted",
              score: {$type:"number"},
              ...(visibleOnly ? { "settings.showScore": true } : {}),
            },
          },
          {
            $group: {
              _id: null,
              average: { $avg: "$score" },
              highest: { $max: "$score" },
              lowest: { $min: "$score" },
              passed: {
                $sum: { $cond: [{ $gte: ["$score", "$passScore"] }, 1, 0] },
              },
              graded: { $sum: 1 },
            },
          },
        ],
        byExam: [
          {
            $match: {
              status: "submitted",
              score: {$type:"number"},
              ...(visibleOnly ? { "settings.showScore": true } : {}),
            },
          },
          {
            $group: {
              _id: "$examId",
              title: { $last: "$title" },
              average: {
                $avg: {
                  $multiply: [100, { $divide: ["$score", "$maxScore"] }],
                },
              },
              latest: { $max: "$submittedAt" },
            },
          },
          { $sort: { latest: -1 } },
          { $limit: 8 },
        ],
        distribution: [
          {
            $match: {
              status: "submitted",
              score: {$type:"number"},
              ...(visibleOnly ? { "settings.showScore": true } : {}),
            },
          },
          {
            $group: {
              _id: {
                $min: [
                  4,
                  {
                    $floor: {
                      $multiply: [5, { $divide: ["$score", "$maxScore"] }],
                    },
                  },
                ],
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        timeline: [
          {
            $match: {
              startedAt: { $gte: new Date(Date.now() - 30 * 86400000) },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$startedAt",
                  timezone: "Asia/Ho_Chi_Minh",
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);
  const { count = 0, completed = 0 } = data.totals[0] ?? {};
  return {
    count,
    completed,
    completion: count ? Math.round((100 * completed) / count) : 0,
    average: null,
    lowest: null,
    highest: null,
    passed: 0,
    graded: 0,
    ...data.scores[0],
    byExam: data.byExam,
    distribution: data.distribution,
    timeline: data.timeline,
  };
}
export async function dashboard(a: Actor) {
  const teacher = a.role === "teacher",
    classes = myClasses(a);
  const ids = await Classroom.distinct("_id", classes);
  const exams = teacher
    ? await examScope(a)
    : { status: "published", classIds: { $in: ids } };
  const scope = teacher ? { teacherId: a.id } : { userId: a.id };
  const [
    summary,
    students,
    totalExams,
    recentClasses,
    recentExams,
    activity,
    done,
    open,
    upcoming,
  ] = await Promise.all([
    measures(scope, !teacher),
    teacher ? Classroom.distinct("members", classes) : [],
    Exam.countDocuments(exams),
    Classroom.find(classes)
      .select("name status createdAt")
      .sort({ createdAt: -1 })
      .limit(5),
    Exam.find(exams).sort({ createdAt: -1 }).limit(5),
    Attempt.find(scope)
      .select("title name startedAt submittedAt status")
      .sort({ updatedAt: -1 })
      .limit(8),
    teacher
      ? []
      : Attempt.distinct("examId", {
          ...scope,
          status: "submitted",
          examId: { $in: await Exam.distinct("_id", exams) },
        }),
    Exam.find({
      ...exams,
      status: "published",
      $and: [
        { $or: [{ startAt: null }, { startAt: { $lte: new Date() } }] },
        { $or: [{ endAt: null }, { endAt: { $gt: new Date() } }] },
      ],
    })
      .select("title")
      .limit(8),
    Exam.find({ ...exams, status: "published", startAt: { $gt: new Date() } })
      .select("title startAt")
      .sort({ startAt: 1 })
      .limit(8),
  ]);
  return {
    ...summary,
    classes: ids.length,
    students: students.length,
    exams: totalExams,
    finished: teacher
      ? []
      : await Attempt.find({ ...scope, status: "submitted" })
          .select("title submittedAt status")
          .sort({ submittedAt: -1 })
          .limit(8),
    unfinished: totalExams - done.length,
    recentClasses,
    recentExams: await Promise.all(recentExams.map((e) => describe(e))),
    activity,
    open,
    upcoming,
  };
}
