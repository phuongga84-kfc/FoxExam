import type { Exam } from "../types";

export function AttemptLimit({ exam }: { exam: Exam }) {
  const limit = exam.settings.attemptLimit;
  return (
    <p>
      Lượt làm bài ·{" "}
      <strong>{limit === 0 ? "Không giới hạn" : limit + " lượt"}</strong>
      {limit > 0 &&
        exam.attemptsUsed != null &&
        ` · Đã dùng ${exam.attemptsUsed} lượt`}
    </p>
  );
}
