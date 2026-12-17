import { GuestConsent } from "../models/index.js";
import { consent } from "../validators/domain.js";
import { validateImages } from "./images.js";
import { createHash, randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { Attempt, Classroom, Exam } from "../models/index.js";
import { env } from "../config/env.js";
import { need, HttpError } from "../utils/http.js";
import { accessibleExam, examState,examScope } from "./catalog.js";
import { attemptOrder } from "./attempt-order.js";
import { fullName, answerInput } from "../validators/domain.js";
import { z } from "zod";
import { grade, validAnswer, practiceFeedback as feedback, practiceInput } from "./grading.js";
import {studentGoal,recordPractice,combo} from "./smart.js";
type Run = InstanceType<typeof Attempt>;
function guest(req: Request) {
  try {
    const c = jwt.verify(String(req.cookies.fox_guest), env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "foxexam-guest",
    });
    return typeof c === "object" ? c.sub : undefined;
  } catch {
    return undefined;
  }
}
export function forActor(req: Request) {
  return req.actor ? "user:" + req.actor.id : "guest:" + guest(req);
}
function ensureGuest(req: Request, res: Response) {
  let guestId = guest(req);
  if (!req.actor && !guestId) {
    guestId = randomUUID();
    res.cookie(
      "fox_guest",
      jwt.sign({}, env.JWT_SECRET, {
        subject: guestId,
        issuer: "foxexam-guest",
        expiresIn: "365d",
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: env.NODE_ENV === "production",
        maxAge: 365 * 86400000,
        path: "/api",
      },
    );
  }
  return guestId;
}

async function availability(examId: string, actor: string, limit: number) {
  const last = await Attempt.findOne({ examId, actor })
    .sort({ ordinal: -1 })
    .select("ordinal status deadline")
    .lean();
  const attemptsUsed = last?.ordinal ?? 0;
  const canResume = last?.status === "active" && +last.deadline > Date.now();
  return { canResume, attemptsUsed, canStart: canResume || limit === 0 || attemptsUsed < limit };
}

export function attemptInfo(req: Request, res: Response, exam: InstanceType<typeof Exam>) {
  const actor = req.actor ? "user:" + req.actor.id : "guest:" + ensureGuest(req, res);
  return availability(exam._id, actor, exam.settings.attemptLimit);
}

export async function start(req: Request, res: Response, id: string) {
  const e = await accessibleExam(id, req.actor);
  need(examState(e) === "ongoing", 409, "Đề thi chưa mở hoặc đã kết thúc");
  need(
    req.actor
      ? req.actor.role === "student"
      : e.examType === "public" && e.settings.allowGuest,
    403,
    "Cần tài khoản học sinh phù hợp",
  );
  const name = req.actor?.name ?? fullName.parse(req.body?.guestName);
  const guestId = ensureGuest(req, res);
  const actor = req.actor ? "user:" + req.actor.id : "guest:" + guestId;
  const last = await Attempt.findOne({ examId: id, actor })
    .sort({ ordinal: -1 })
    .select("ordinal status deadline questions.questionId questions.optionIds")
    .lean();
  if (last?.status === "active") {
    if (last.deadline.getTime() > Date.now()) return { _id: last._id };
    await finish(need(await Attempt.findById(last._id)));
  }
  const ordinal = (last?.ordinal ?? 0) + 1;
  need(e.settings.attemptLimit === 0 || ordinal <= e.settings.attemptLimit, 409, "Đã hết lượt làm bài");
  need(!req.actor?.consentRequired,428,"Vui lòng xác nhận điều khoản trước khi bắt đầu");
  if (!req.actor) {
    const entry = consent.parse(req.body?.consent);
    const key = {guestId, termsVersion:entry.termsVersion, privacyVersion:entry.privacyVersion};
    await GuestConsent.updateOne(key,{$setOnInsert:{...entry,guestId,acceptedAt:new Date()}},{upsert:true});
  }
  const legacy = last && !last.questions[0]?.questionId
    ? await Attempt.findById(last._id).select("questions.text questions.options questions.type").lean()
    : null;
  const { questions, sections } = attemptOrder(e.toObject(), last?.questions, legacy?.questions);
  const startedAt = new Date();
  const deadline = new Date(
    Math.min(+startedAt + e.duration * 60000, e.endAt?.getTime() ?? Infinity),
  );
  const r = await Attempt.create({
    examId: id,
    teacherId: e.teacherId,
    classIds: req.actor
      ? await Classroom.distinct("_id", {
          _id: { $in: e.classIds },
          members: req.actor.id,
        })
      : [],
    userId: req.actor?.id ?? null,
    guestId: req.actor ? null : guestId,
    actor,
    name,
    sections,
    title: e.title,
    examCode: e.code,
    subject: e.subject,
    ordinal,
    questions,
    settings: e.settings,
    maxScore: e.maxScore,
    passScore: e.passScore,
    answers: questions.map((q) =>
      q.type === "short" || q.type === "essay" ? "" : [],
    ),
    flags: [],
    startedAt,
    deadline,
  }).catch(async (err: unknown) => {
    // The unique (examId, actor, ordinal) index elects one winner on double-start.
    if ((err as { code?: number }).code !== 11000) throw err;
    const winner = await Attempt.findOne({ examId: id, actor, ordinal }).select("_id");
    if (!winner) throw err;
    return winner;
  });
  return { _id: r._id };
}
export async function finish(run: Run): Promise<Run> {
  while (run.status === "active") {
    let correctCount = 0,
      unansweredCount = 0,
      wrongCount = 0,
      earned = 0,
      total = 0;
    run.questions.forEach((q, i) => {
      const a = run.answers[i] ?? [];
      total += q.points;
      const g = grade(q, a);
      if (!g.complete) unansweredCount++;
      if (q.type !== "essay" && g.complete && !g.correct) wrongCount++;
      if (g.correct) correctCount++;
      earned += g.earned;
    });
    const essays = run.questions.flatMap((q, index) =>
      q.type === "essay"
        ? [
            {
              index,
              status: "pending",
              queued: false,
              tries: 0,
              availableAt: new Date(),
              history: [],
            },
          ]
        : [],
    );
    const updated = await Attempt.findOneAndUpdate(
      { _id: run._id, status: "active", revision: run.revision },
      {
        $set: {
          status: "submitted",
          ...(run.userId&&run.settings.mode==="practice"&&run.learning?.length===run.questions.length?{pendingFinish:true}:{}),
          submittedAt: new Date(Math.min(Date.now(), +run.deadline)),
          ...(essays.length
            ? { essays, objectivePoints: earned }
            : {
                score:
                  Math.round(
                    100 *
                      (run.settings.scoring === "direct"
                        ? earned
                        : (run.maxScore * earned) / total),
                  ) / 100,
              }),
          correctCount,
          unansweredCount,
          wrongCount,
        },
      },
      { new: true },
    );
    if (updated) {
      if(updated.userId && updated.settings.mode==="practice")await recordPractice(updated)
      return updated;
    }
    run = need(await Attempt.findById(run._id));
  }
  return run;
}
export async function expire() {
  const due = Attempt.find({
    status: "active",
    deadline: { $lte: new Date() },
  }).cursor();
  for await (const r of due) await finish(r);
}
export async function owned(req: Request, id: string, teacher = false) {
  let r = need(
    await Attempt.findOne({
      _id: id,
      ...(teacher && req.actor?.role === "teacher"
        ? { teacherId: req.actor.id }
        : { actor: forActor(req) }),
    }),
  );
  if (
    r.status === "active" &&
    (+r.deadline <= Date.now() ||
      (r.settings.mode === "practice" && r.practiceIndex >= r.questions.length))
  )
    r = await finish(r);
  if(r.userId&&req.actor?.role==="student"&&r.status==="submitted"&&r.settings.mode==="practice"){
    const current=await Exam.findOne({...await examScope(req.actor),_id:r.examId,"settings.mode":"practice"})
    const allowed=current&&examState(current)==="ongoing"?current.settings:null
    r.settings.allowReview&&=!!allowed?.allowReview
    r.settings.retryWrong&&=!!allowed?.retryWrong
    r.settings.showCorrect&&=!!allowed?.showCorrect
    r.settings.showExplanation&&=!!allowed?.showExplanation
  }
  return r;
}
function sectionView(r: Run) {
  return {
    sections: (r.sections ?? []).map((s) => ({
      title: r.settings.hideSections ? "" : s.title,
      ...(s.material ? { material: s.material } : {}),
      count: s.count,
    })),
    restartNumbers: !!r.settings.restartNumbers,
  };
}
function permitted(r:Run,index:number,a:Parameters<typeof grade>[1]){
 const f=feedback(r.questions[index],a)
 return {...f,key:r.settings.showCorrect?f.key:[],explanation:r.settings.showExplanation?f.explanation:""}
}
function localCheck(r: Run, index: number) {
  if (r.settings.mode !== "practice" || (r.status !== "active" && !r.settings.retryWrong)) return {};
  const q = r.questions[index];
  const explanation = r.settings.showExplanation ? q.explanation : "";
  if (r.settings.showCorrect) {
    return { grading: { correct: q.correct, accepted: q.accepted, scale: q.scale, explanation } };
  }
  // This hides the literal key, but any offline verifier allows testing guesses.
  const answers = q.type === "short" ? q.accepted ?? [] :
    q.type === "boolean" ? [q.options.map((_, i) => 2 * i + Number(q.correct.includes(i)))] :
    [q.correct];
  const hashes = answers.map(a => createHash("sha256")
    .update(practiceInput(r._id, index, a)).digest("hex"));
  return { check: { hashes, explanation } };
}
export function view(r: Run) {
  if (
    r.status === "submitted" &&
    !r.settings.allowReview &&
    !(r.settings.mode === "practice" && r.settings.retryWrong)
  ) {
    return {
      _id: r._id,
      title: r.title,
      status: r.status,
      name: r.name,
      deadline: r.deadline,
      revision: r.revision,
      answers: [],
      flags: [],
      questions: [],
    };
  }
  return {
    _id: r._id,
    title: r.title,
    status: r.status,
    name: r.name,
    ...sectionView(r),
    deadline: r.deadline,
    ...(r.settings.mode === "practice" &&
    r.status === "submitted" &&
    r.settings.retryWrong
      ? {
          reviewIndices: r.questions.flatMap((q, i) =>
            grade(q, r.answers[i]).correct ? [] : [i],
          ),
        }
      : {}),
    ...(r.settings.mode === "practice" ? { practiceSync: true, student:!!r.userId,canSave:!!r.userId&&r.settings.allowReview,...combo(r) } : {}),
    reviewIndex: r.reviewIndex ?? 0,
    feedback:
      r.settings.mode === "practice" &&
      r.status === "active" &&
      r.checked.includes(r.practiceIndex)
        ? permitted(r,r.practiceIndex,r.answers[r.practiceIndex])
        : undefined,
    practice: r.settings.mode === "practice",
    practiceIndex: r.practiceIndex,
    checked: r.checked,
    retryWrong: r.settings.retryWrong,
    answers: r.answers,
    flags: r.flags,
    revision: r.revision,
    questions: r.questions.map((q, index) => ({
      questionId: q.questionId,
      optionIds: q.optionIds,
      text: q.text,
      options: q.options,
      type: q.type,
      points: q.points,
      instructions: q.essay?.instructions,
      limit: q.essay?.limit,
      allowImage: !!r.userId && q.essay?.allowImage,
      ...localCheck(r, index),
    })),
  };
}
export async function save(req: Request, id: string) {
  const r = await owned(req, id),
    v = answerInput.parse(req.body);
  need(r.status === "active", 409, "Lượt thi đã kết thúc");
  need(
    v.answers.length === r.questions.length &&
      v.flags.every((i) => i < r.questions.length) &&
      r.settings.mode !== "practice" &&
      v.answers.every((a, i) => validAnswer(r.questions[i], a)),
    400,
    "Câu trả lời không hợp lệ",
  );
  await validateImages(r, v.answers);
  const updated = await Attempt.findOneAndUpdate(
    {
      _id: id,
      revision: v.revision,
      status: "active",
      deadline: { $gt: new Date() },
    },
    { $set: { answers: v.answers, flags: v.flags }, $inc: { revision: 1 } },
    { new: true },
  );
  if (!updated) throw new HttpError(409, "Bài làm đã thay đổi hoặc hết giờ");
  return { revision: updated.revision };
}
function sectionScores(run: Run) {
  const total = run.questions.reduce((sum, q) => sum + q.points, 0);
  const factor = run.settings.scoring === "direct" ? 1 : run.maxScore / total;
  let offset = 0;
  return (run.sections ?? []).map((section, i) => {
    let max = 0,
      earned = 0,
      pending = false;
    for (const q of run.questions.slice(offset, offset + section.count)) {
      const index = offset++;
      max += q.points;
      if (q.type === "essay") {
        const review = run.essays?.find((e) => e.index === index);
        if (review?.status === "finalized")
          earned += review.finalScore ?? review.teacherScore!;
        else pending = true;
      } else earned += grade(q, run.answers[index] ?? []).earned;
    }
    return {
      title: run.settings.hideSections ? "Phần " + (i + 1) : section.title,
      maxScore: Number((max * factor).toFixed(2)),
      score: pending ? undefined : Number((earned * factor).toFixed(2)),
    };
  });
}
export async function result(r: Run, teacher: boolean) {
  need(r.status === "submitted", 409, "Bài làm chưa nộp");
  const current = teacher ? null : await Exam.findById(r.examId)
    .select("settings.attemptLimit examType code")
    .lean();
  return {
    _id: r._id,
    title: r.title,
    examId: r.examId,
    ...(current ? {
      code: current.code,
      examType: current.examType,
      ...await availability(r.examId, r.actor, current.settings.attemptLimit ?? 0),
    } : {}),
    ...(!teacher&&r.settings.mode==="practice"?{practice:true,student:!!r.userId,total:r.questions.length,...combo(r)}:{}),
    essays: r.essays?.map((e) => ({
      index: e.index,
      status: e.status === "finalized" ? "finalized" : "pending",
      grading:
        e.status === "finalized"
          ? e.gradedBy === "gemini"
            ? "gemini"
            : "teacher"
          : e.status === "failed"
            ? "failed"
            : e.queued
              ? "grading"
              : e.status === "ai_graded"
                ? "reviewing"
                : "teacher",
      ...(e.status === "finalized" && (teacher || r.settings.showScore)
        ? {
            finalScore: e.finalScore ?? e.teacherScore,
            feedback:
              teacher || r.settings.allowReview
                ? e.gradedBy === "gemini"
                  ? e.suggestion?.feedback
                  : e.teacherFeedback
                : undefined,
            teacherScore: e.teacherScore,
            teacherFeedback:
              teacher || r.settings.allowReview ? e.teacherFeedback : undefined,
          }
        : {}),
    })),
    retryWrong: r.settings.mode === "practice" && r.settings.retryWrong,
    reviewIndices:
      r.settings.mode === "practice" && r.settings.retryWrong
        ? r.questions.flatMap((q, i) =>
            grade(q, r.answers[i]).correct ? [] : [i],
          )
        : [],
    canRank:
      r.settings.mode !== "practice" &&
      (teacher ||
        (typeof r.score === "number" &&
          !!(
            r.settings.showScore &&
            (await Exam.exists({
              _id: r.examId,
              "settings.shareRanking": true,
              "settings.showScore": true,
            }))
          ))),
    name: r.name,
    startedAt: r.startedAt,
    submittedAt: r.submittedAt,
    ...(teacher || r.settings.showScore
      ? {
          score: r.score,
          maxScore: r.maxScore,
          sectionScores:
            teacher || r.settings.allowReview ? sectionScores(r) : undefined,
          objectivePoints: r.objectivePoints,
          correctCount: r.correctCount,
          wrongCount: r.wrongCount,
          unansweredCount: r.unansweredCount,
        }
      : {}),
    ...(teacher || r.settings.allowReview
      ? {
          ...sectionView(r),
          questions: r.questions.map((q, i) => ({
            questionId: q.questionId,
            optionIds: q.optionIds,
            bookmarkable:
              !teacher &&
              r.userId &&
              r.settings.showCorrect &&
              q.type !== "essay" &&
              !grade(q, r.answers[i]).correct,
            text: q.text,
            options: q.options,
            type: q.type,
            answer: r.answers[i],
            ...(q.type !== "essay" && (teacher || r.settings.showCorrect)
              ? { correct: q.correct, accepted: q.accepted, ...reviewState(q,r.answers[i]) }
              : {}),
            ...(teacher || r.settings.showExplanation
              ? { explanation: q.explanation }
              : {}),
          })),
        }
      : {}),
  };
}
function reviewState(q:Parameters<typeof grade>[0],a:Parameters<typeof grade>[1]){
const g=grade(q,a);
return {outcome:!g.complete?"blank":g.correct?"correct":"wrong"};
}
export async function practice(req: Request, id: string) {
  const r = await owned(req, id);
  need(r.settings.mode === "practice", 403, "Chỉ áp dụng cho luyện tập");
  const { index, action, answer, sync } = z
    .object({
      sync: z
        .object({
          revision: z.number().int().nonnegative(),
          id: z.string().regex(/^[a-f0-9]{32}$/),
          review: z.boolean(),
        })
        .optional(),
      index: z.number().int().nonnegative(),
      action: z.enum(["check", "next", "skip"]),
      answer: z
        .union([
          z.array(z.number().int().nonnegative()).max(12),
          z.string().max(160),
        ])
        .optional(),
    })
    .strict()
    .parse(req.body);
  const q = r.questions[index];
  need(q, 400, "Câu hỏi không tồn tại");
  const review = r.status === "submitted";
  if (sync) {
    if (r.practiceOperation === sync.id && r.revision === sync.revision + 1)
      return { revision: r.revision };
    need(
      sync.revision === r.revision && review === sync.review,
      409,
      "Tiến độ đã thay đổi",
    );
  }
  const marker = sync ? { practiceOperation: sync.id } : {};
  if (review) {
    const indices = r.questions.flatMap((q, i) =>
      grade(q, r.answers[i]).correct ? [] : [i],
    );
    const cursor = r.reviewIndex ?? 0;
    need(
      r.settings.retryWrong && indices[cursor] === index,
      403,
      "Không thể ôn câu này",
    );
    if (action !== "check") {
      need(
        await Attempt.findOneAndUpdate(
          { _id: id, status: "submitted", revision: r.revision },
          {
            $set: { ...marker, reviewIndex: (cursor + 1) % indices.length },
            $inc: { revision: 1 },
          },
        ),
        409,
        "Tiến độ đã thay đổi",
      );
      return { ok: true, ...(sync ? { revision: r.revision + 1 } : {}) };
    }
  } else need(r.practiceIndex === index, 409, "Tiến độ đã thay đổi");
  const filter = {
    _id: id,
    revision: r.revision,
    status: "active",
    deadline: { $gt: new Date() },
  };
  if (action === "check") {
    need(
      answer !== undefined && validAnswer(q, answer),
      400,
      "Đáp án không hợp lệ",
    );
    const g = grade(q, answer!);
    need(g.complete, 400, "Hãy trả lời đầy đủ trước khi kiểm tra");
    if (!review && !r.checked.includes(index)) {
      const goal=r.userId?await studentGoal(r.userId):0
      const saved=need(
        await Attempt.findOneAndUpdate(filter, {
          ...(r.userId?{$push:{learning:{at:new Date(),index,goal,pending:true}}}:{}),
          $set: { ...marker, ["answers." + index]: answer },
          $addToSet: { checked: index },
          $inc: { revision: 1 },
        },{new:true}),
        409,
        "Tiến độ đã thay đổi",
      );
      if(saved.userId) {
        const reward=await recordPractice(saved)
        if (sync) return { revision: saved.revision, reward };
        return {...permitted(saved,index,answer!),...combo(saved),revision:saved.revision,reward,first:true}
      }
      if(!sync)return {...permitted(saved,index,answer!),...combo(saved),revision:saved.revision,first:true}
    }
    if (sync)
      return {
        revision: r.revision + Number(!review && !r.checked.includes(index)),
      };
    return {...permitted(r,index,answer!),...combo(r),revision:r.revision};
  }
  need(
    action === "skip" || r.checked.includes(index),
    409,
    "Hãy kiểm tra câu trả lời",
  );
  const next = need(
    await Attempt.findOneAndUpdate(
      filter,
      { $set: marker, $inc: { practiceIndex: 1, revision: 1 } },
      { new: true },
    ),
    409,
    "Tiến độ đã thay đổi",
  );
  if (next.practiceIndex >= next.questions.length) await finish(next);
  return { ok: true, ...(sync ? { revision: r.revision + 1 } : {}) };
}
