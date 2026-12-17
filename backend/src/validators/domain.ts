import { z } from "zod";
export const id = z.string().uuid();
export const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9A-F]{10}$/);
export const email = z.string().trim().email().max(254).toLowerCase();
export const password = z
  .string()
  .min(10)
  .refine((v) => Buffer.byteLength(v) <= 72, "Mật khẩu tối đa 72 byte");
export const fullName = z.string().trim().min(2).max(100);
import { versions } from "../legalVersions.js";
export const consent = z.object({
  adult: z.literal(true), terms: z.literal(true), privacy: z.literal(true),
  termsVersion:z.literal(versions.termsVersion), privacyVersion:z.literal(versions.privacyVersion),
}).strict();
export const registration = z
  .object({
    consent,
    fullName,
    email,
    password,
    confirmPassword: z.string(),
    role: z.enum(["teacher", "student"]),
  })
  .strict()
  .refine(
    (v) => v.password === v.confirmPassword,
    "Mật khẩu xác nhận chưa khớp",
  );
export const classInput = z
  .object({
    name: z.string().trim().min(1).max(150),
    description: z.string().max(2000).default(""),
  })
  .strict();
export const question = z
  .object({
    questionId: id.optional(),
    optionIds: z
      .array(id.or(z.literal("")))
      .max(12)
      .optional(),
    shuffleStatements: z.boolean().optional(),
    text: z.string().trim().min(1).max(5000),
    type: z.enum(["single", "multiple", "boolean", "short", "essay"]),
    topic: z.string().trim().max(120).optional(),
    essay: z
      .object({
        instructions: z.string().max(2000),
        reference: z.string().max(5000),
        rubric: z
          .array(
            z
              .object({
                name: z.string().trim().min(1).max(160),
                maxScore: z.number().positive().max(1000),
              })
              .strict(),
          )
          .max(20),
        allowImage: z.boolean().optional(),
        ai: z.boolean(),
        strictness: z.enum(["linh hoạt", "tiêu chuẩn", "nghiêm ngặt"]),
        limit: z.number().int().min(1).max(12000),
      })
      .strict()
      .optional(),
    options: z.array(z.string().trim().min(1).max(1000)).max(12),
    correct: z.array(z.number().int().min(0)).max(12),
    accepted: z
      .array(z.string().trim().min(1).max(160))
      .min(1)
      .max(20)
      .optional(),
    scale: z
      .array(z.number().min(0).max(1))
      .length(5)
      .refine(
        (a) =>
          a[0] === 0 && a[4] === 1 && a.every((v, i) => !i || v >= a[i - 1]),
      )
      .optional(),
    points: z.number().positive().max(1000),
    explanation: z.string().max(5000).default(""),
  })
  .strict()
  .refine(
    (q) =>
      (!q.optionIds ||
        (q.optionIds.length <= q.options.length &&
          new Set(q.optionIds.filter(Boolean)).size ===
            q.optionIds.filter(Boolean).length)) &&
      (q.type === "essay" || !q.essay) &&
      new Set(q.correct).size === q.correct.length &&
      q.correct.every((i) => i < q.options.length) &&
      (q.type === "essay"
        ? !!q.essay &&
          !q.correct.length &&
          !q.options.length &&
          (!q.essay.ai || !!q.essay.rubric.length) &&
          (!q.essay.rubric.length ||
            Math.abs(
              q.essay.rubric.reduce((n, c) => n + c.maxScore, 0) - q.points,
            ) < 1e-7) &&
          new Set(q.essay.rubric.map((c) => c.name)).size ===
            q.essay.rubric.length
        : q.type === "short"
          ? !!q.accepted?.length && !q.options.length && !q.correct.length
          : q.type === "boolean"
            ? q.options.length === 4
            : q.options.length >= 2 &&
              q.correct.length > 0 &&
              (q.type === "multiple" || q.correct.length === 1)),
    "Đáp án đúng không hợp lệ",
  );
export const section = z
  .object({
    title: z.string().trim().min(1).max(200),
    material: z.string().max(5000).optional(),
    count: z.number().int().min(1).max(200),
    group: z.string().trim().max(80).default(""),
  })
  .strict();
export type Section = z.infer<typeof section>;
export const settings = z
  .object({
    scoring: z.enum(["weighted", "direct"]).optional(),
    essayGrading: z.enum(["teacher", "gemini"]).optional(),
    mode: z.enum(["test", "practice"]).optional(),
    retryWrong: z.boolean().optional(),
    allowGuest: z.boolean(),
    attemptLimit: z.number().int().safe().nonnegative().default(0),
    sectionOrder: z.enum(["fixed", "all", "group"]).optional(),
    hideSections: z.boolean().optional(),
    restartNumbers: z.boolean().optional(),
    shareRanking: z.boolean().optional(),
    shuffleQuestions: z.boolean().default(true),
    shuffleAnswers: z.boolean().default(true),
    showScore: z.boolean(),
    showCorrect: z.boolean(),
    allowReview: z.boolean(),
    showExplanation: z.boolean(),
  })
  .strict();
export const examInput = z
  .object({
    title: z.string().trim().min(1).max(200),
    gradeLevel: z.string().trim().max(40).optional(),
    subject: z.string().trim().max(120).optional(),
    purpose: z.string().trim().max(200).optional(),
    description: z.string().max(3000),
    instructions: z.string().max(5000),
    classIds: z.array(id).max(100),
    examType: z.enum(["class", "public"]),
    duration: z.number().int().min(1).max(1440),
    startAt: z.string().datetime().nullable(),
    endAt: z.string().datetime().nullable(),
    maxScore: z.number().positive().max(10000),
    passScore: z.number().nonnegative(),
    settings,
    sections: z.array(section).max(200).default([]),
    questions: z.array(question).min(1).max(200),
  })
  .strict()
  .refine((e) => {
    const ids = e.questions.map((q) => q.questionId).filter(Boolean);
    return new Set(ids).size === ids.length;
  }, "Mã câu hỏi bị trùng")
  .refine(
    (e) =>
      e.settings.essayGrading !== "gemini" ||
      e.questions.every((q) => q.type !== "essay" || !!q.essay?.rubric.length),
    "Mỗi câu do Gemini chấm cần ít nhất một tiêu chí.",
  )
  .refine(
    (e) =>
      (e.settings.mode !== "practice" ||
        !e.questions.some((q) => q.type === "essay")) &&
      (!e.sections.length ||
        e.sections.reduce((n, s) => n + s.count, 0) === e.questions.length) &&
      (e.settings.scoring !== "direct" ||
        Math.abs(e.questions.reduce((n, q) => n + q.points, 0) - e.maxScore) <
          0.000001) &&
      e.passScore <= e.maxScore &&
      (!e.startAt || !e.endAt || e.startAt < e.endAt) &&
      (e.examType === "class"
        ? e.classIds.length > 0 && !e.settings.allowGuest
        : e.classIds.length === 0),
    "Kiểm tra thời gian, điểm đạt và đối tượng thi",
  );
export type ExamInput = z.infer<typeof examInput>;
export type Question = z.infer<typeof question>;
export const answerInput = z
  .object({
    revision: z.number().int().nonnegative(),
    answers: z
      .array(
        z.union([
          z.array(z.number().int().min(0)).max(12),
          z.string().max(12000),
        ]),
      )
      .max(200),
    flags: z.array(z.number().int().min(0)).max(200),
  })
  .strict();
export const paging = z.object({
  page: z.coerce.number().int().positive().max(100000).default(1),
  limit: z.coerce.number().int().positive().max(100).default(25),
});
