import { z } from "zod";
import type { Question } from "../validators/domain.js";

const comment = z.string().trim().min(1).max(4000);
const points = z.number().finite().nonnegative();
const assessment = z.object({
  score: points,
  maxScore: points,
  criteria: z
    .array(
      z.object({ name: comment, score: points, maxScore: points, comment }),
    )
    .min(1)
    .max(20),
  feedback: comment,
  strengths: z.array(comment).max(20),
  weaknesses: z.array(comment).max(20),
  suggestions: z.array(comment).max(20),
  confidence: z.number().min(0).max(1),
});
export type Suggestion = z.infer<typeof assessment>;
export function validateSuggestion(value: unknown, q: Question) {
  const data = assessment.parse(value),
    rubric = q.essay!.rubric;
  if (
    data.maxScore !== q.points ||
    data.score > q.points ||
    data.criteria.length !== rubric.length ||
    data.criteria.some(
      (c, i) =>
        c.name !== rubric[i].name ||
        c.maxScore !== rubric[i].maxScore ||
        c.score > c.maxScore,
    ) ||
    Math.abs(data.criteria.reduce((n, c) => n + c.score, 0) - data.score) > 1e-7
  )
    throw Error("Điểm đề xuất không khớp rubric");
  return data;
}
