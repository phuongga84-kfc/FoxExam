import { it, expect } from "vitest";
import { attemptOrder } from "../../backend/src/services/attempt-order";
function paper(texts: string[], sectionOrder = "fixed") {
  return {
    _id: "exam",
    questions: texts.map((text, i) => ({
      text,
      type: "single",
      options: ["one", "two", "three"],
      correct: [1],
      questionId: String(i),
    })),
    settings: { shuffleQuestions: true, shuffleAnswers: true, sectionOrder },
    sections: [
      { title: "One", count: 2 },
      { title: "Two", count: 2 },
    ],
  } as unknown as Parameters<typeof attemptOrder>[0];
}
it("keeps a globally numbered reference and its target in their original slots", () => {
  const e = paper(["one", "two", "three", "Theo câu 1, tính x"]);
  const { questions: q } = attemptOrder(e, e.questions);
  expect(q[0].text).toBe("one");
  expect(q[3].text).toBe("Theo câu 1, tính x");
});
it("protects a previous question across a section boundary", () => {
  const e = paper(["one", "two", "Theo câu trước, tính x", "four"]);
  const { questions: q } = attemptOrder(e, e.questions);
  expect(q[1].text).toBe("two");
  expect(q[2].text).toBe("Theo câu trước, tính x");
});
it("protects answer labels referenced by the question stem", () => {
  const e = paper([
    "Nếu chọn phương án B thì giá trị là gì?",
    "two",
    "three",
    "four",
  ]);
  const q = attemptOrder(e).questions.find((x) => x.questionId === "0")!;
  const next = attemptOrder(e, [q]).questions.find(
    (x) => x.questionId === "0",
  )!;
  expect([q.options, next.options]).toEqual([
    e.questions[0].options,
    e.questions[0].options,
  ]);
});
it("preserves identities and source content over 200 rounds", () => {
  const e = paper(["one", "two", "three", "four"]);
  const original = structuredClone(e);
  let prev = attemptOrder(e).questions;
  for (let i = 0; i < 200; i++) {
    const { questions: q } = attemptOrder(e, prev);
    expect(q.map((x) => x.questionId)).not.toEqual(
      prev.map((x) => x.questionId),
    );
    for (const x of q) {
      expect(x.options[x.correct[0]]).toBe("two");
      const last = prev.find((y) => y.questionId === x.questionId)!;
      expect(x.optionIds).not.toEqual(last.optionIds);
      expect([...x.optionIds].sort()).toEqual([...last.optionIds].sort());
    }
    prev = q;
  }
  expect(e).toEqual(original);
});
for (const stem of ["Dựa vào câu 1, tính x", "Xem câu 1 và tính x"]) {
  it("preserves global target for " + stem, () => {
    const e = paper(["one", "two", "three", stem]);
    const { questions: q } = attemptOrder(e, e.questions);
    expect(q[0].text).toBe("one");
    expect(q[3].text).toBe(stem);
  });
}
it("keeps numbering local when it restarts in each section", () => {
  const e = paper(["one", "two", "three", "Theo câu 1, tính x"]);
  e.settings.restartNumbers = true;
  expect(attemptOrder(e, e.questions).questions.map((q) => q.text)).toEqual([
    "two",
    "one",
    "three",
    "Theo câu 1, tính x",
  ]);
});
it("keeps section order for global numbering", () => {
  const e = paper(["one", "two", "three", "Theo câu 1, tính x"], "all");
  for (let i = 0; i < 20; i++)
    expect(attemptOrder(e).questions[0].text).toBe("one");
});
