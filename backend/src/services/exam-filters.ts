import { z } from "zod";
import { paging } from "../validators/domain.js";

// Subject is free text in the editor. Only server-defined patterns reach MongoDB.
const subjects = {
  math: "to[aá]n( h[oọ]c)?|math",
  literature: "(ng[uữ] )?v[aă]n( h[oọ]c)?",
  english: "(ti[eế]ng )?anh( v[aă]n)?|english",
  history: "(l[iị]ch )?s[uử]",
  geography: "[dđ][iị]a( l[yýíi])?",
  physics: "(v[aậ]t )?l[yýíi]",
  chemistry: "h[oó]a( h[oọ]c)?|hoá( học)?",
  biology: "sinh( h[oọ]c)?",
  computing: "tin( h[oọ]c)?",
  civics: "gdcd|giáo dục công dân|giáo dục kinh tế và pháp luật|gdktpl",
  technology: "c[oô]ng ngh[eệ]",
  science: "khoa học tự nhiên|khtn",
};
const pattern = (value: string) =>
  new RegExp("^\\s*(?:" + value + ")\\s*$", "i");
const otherSubject = pattern(Object.values(subjects).join("|"));
const query = paging.extend({
  search: z.string().trim().max(100).optional(),
  grade: z
    .enum([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "other",
    ])
    .optional(),
  subject: z
    .enum([
      "math",
      "literature",
      "english",
      "history",
      "geography",
      "physics",
      "chemistry",
      "biology",
      "computing",
      "civics",
      "technology",
      "science",
      "other",
    ])
    .optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  dateBy: z.enum(["createdAt", "startAt"]).default("createdAt"),
  mode: z.enum(["test", "practice"]).optional(),
  access: z.enum(["class", "public"]).optional(),
  state: z.enum(["ongoing", "upcoming", "ended"]).optional(),
});

export function studentExamFilter(input: unknown) {
  const p = query
    .refine(
      (v) => !v.from || !v.to || v.from <= v.to,
      "Ngày kết thúc phải từ ngày bắt đầu trở đi",
    )
    .parse(input);
  const conditions: Record<string, unknown>[] = [];
  if (p.search) {
    const term = new RegExp(
      p.search.replace(/[.*+?^\x24{}()|[\]\\]/g, "\\$&"),
      "i",
    );
    conditions.push({
      $or: [{ title: term }, { code: term }, { subject: term }],
    });
  }
  if (p.grade)
    conditions.push({
      gradeLevel:
        p.grade === "other"
          ? { $nin: Array.from({ length: 12 }, (_, i) => String(i + 1)) }
          : p.grade,
    });
  if (p.subject)
    conditions.push({
      subject:
        p.subject === "other"
          ? { $not: otherSubject }
          : pattern(subjects[p.subject]),
    });
  if (p.from || p.to) {
    const midnight = (s: string) => new Date(s + "T00:00:00+07:00");
    conditions.push({
      [p.dateBy]: {
        ...(p.from && { $gte: midnight(p.from) }),
        ...(p.to && { $lt: new Date(+midnight(p.to) + 86400000) }),
      },
    });
  }
  if (p.mode)
    conditions.push({
      "settings.mode": p.mode === "practice" ? "practice" : { $ne: "practice" },
    });
  if (p.access) conditions.push({ examType: p.access });
  const now = new Date();
  if (p.state === "ended") conditions.push({ endAt: { $lte: now } });
  if (p.state === "ongoing" || p.state === "upcoming") {
    conditions.push({ $or: [{ endAt: null }, { endAt: { $gt: now } }] });
    conditions.push(
      p.state === "upcoming"
        ? { startAt: { $gt: now } }
        : { $or: [{ startAt: null }, { startAt: { $lte: now } }] },
    );
  }
  return conditions.length ? { $and: conditions } : {};
}
