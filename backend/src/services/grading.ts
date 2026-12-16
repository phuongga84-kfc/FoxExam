type Question = {
  questionId?: string;
  optionIds?: string[];
  correctIds?: string[];
  type: "single" | "multiple" | "boolean" | "short" | "essay";
  essay?: { limit: number };
  points: number;
  options: string[];
  correct: number[];
  accepted?: string[];
  scale?: number[];
};
export type Answer = number[] | string;
function fraction(s: string): [bigint, bigint] | undefined {
  const parts = s.trim().split(/\s*\/\s*/);
  if (parts.length > 2) return;
  const values = parts.map((p) => {
    const m = /^([+-]?)(\d+)(?:[.,](\d+))?$/.exec(p);
    return m
      ? [BigInt(m[1] + m[2] + (m[3] ?? "")), 10n ** BigInt(m[3]?.length ?? 0)]
      : undefined;
  });
  const [a, b] = values;
  if (!a || (parts.length === 2 && (!b || b[0] === 0n))) return;
  return b ? [a[0] * b[1], a[1] * b[0]] : [a[0], a[1]];
}
// Stable representation for local practice checks, including 1/2 = 0,5.
export function practiceInput(runId: string, index: number, answer: Answer) {
  let value: number[] | string;
  if (Array.isArray(answer)) {
    value = [...answer].sort((a, b) => a - b);
  } else {
    const pair = fraction(answer);
    if (!pair) value = answer.normalize("NFC").trim().replace(/\s+/g, " ");
    else {
      const [n, d] = pair;
      let x = n,
        y = d;
      while (y !== 0n) [x, y] = [y, x % y];
      const divisor = x < 0n === d < 0n ? x : -x;
      value = String(n / divisor) + "/" + String(d / divisor);
    }
  }
  return JSON.stringify([runId, index, value]);
}
function equivalent(a: string, b: string) {
  const x = fraction(a),
    y = fraction(b);
  const clean = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");
  return x && y ? x[0] * y[1] === x[1] * y[0] : clean(a) === clean(b);
}
export function validAnswer(q: Question, a: Answer) {
  if (q.type === "essay")
    return typeof a === "string" && a.length <= (q.essay?.limit ?? 12000);
  if (q.type === "short") return typeof a === "string" && a.length <= 160;
  if (!Array.isArray(a) || a.some((i) => !Number.isInteger(i) || i < 0))
    return false;
  if (q.type === "boolean")
    return (
      a.every((i) => i < 8) &&
      new Set(a.map((i) => Math.floor(i / 2))).size === a.length
    );
  return (
    new Set(a).size === a.length &&
    a.every((i) => i < q.options.length) &&
    (q.type === "multiple" || a.length <= 1)
  );
}
export const optionKey = (questionId: string, optionId: string) =>
  questionId + "/" + optionId;

export function grade(q: Question, a: Answer) {
  // The wire format uses display positions. Resolve those through this immutable
  // snapshot, with positional keys only for attempts created before IDs existed.
  const isCorrect = (i: number) =>
    q.questionId && q.optionIds && q.correctIds
      ? q.correctIds.includes(optionKey(q.questionId, q.optionIds[i]))
      : q.correct.includes(i);
  const complete =
    q.type === "boolean"
      ? a.length === 4
      : typeof a === "string"
        ? !!a.trim()
        : !!a.length;
  let ratio = 0,
    correct = false;
  if (complete) {
    if (q.type === "short")
      correct =
        typeof a === "string" && !!q.accepted?.some((v) => equivalent(a, v));
    else if (Array.isArray(a) && q.type === "boolean") {
      const hits = a.filter(
        (i) => isCorrect(Math.floor(i / 2)) === (i % 2 === 1),
      ).length;
      correct = hits === 4;
      ratio = (q.scale ?? [0, 0.1, 0.25, 0.5, 1])[hits];
    } else if (Array.isArray(a))
      correct =
        a.length === (q.correctIds ?? q.correct).length && a.every(isCorrect);
  }
  return { complete, correct, earned: q.points * (correct ? 1 : ratio) };
}
export function practiceFeedback(
  q: Question & { explanation: string },
  answer: Answer,
) {
  const key =
    q.type === "short"
      ? (q.accepted ?? [])
      : q.type === "boolean"
        ? q.options.map((_, i) => (q.correct.includes(i) ? "Đúng" : "Sai"))
        : q.correct.map((i) => q.options[i]);
  return { correct: grade(q, answer).correct, key, explanation: q.explanation };
}
