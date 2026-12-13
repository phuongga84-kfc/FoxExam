import test from "node:test";
import assert from "node:assert/strict";
import {
  badges,
  combo,
  day,
  interval,
  level,
  streak,
} from "../src/services/smart.js";
test("HCMC, streak and intervals", () => {
  assert.equal(day(new Date("2026-12-12T17:00:00Z")), "2026-12-13");
  const dates = { "2026-12-10": 6, "2026-12-11": 5, "2026-12-12": 1 };
  assert.deepEqual(streak(dates, "2026-12-12"), { current: 2, longest: 2 });
  assert.equal(streak(dates, "2026-12-13").current, 0);
  assert.deepEqual(
    [0, 1, 2, 3].map((n) => interval(0, n)),
    [0, 1, 3, 7],
  );
  assert.equal(interval(160, 3), 365);
});
test("One boolean question increments only once, gaps reset", () => {
  const q = {
    text: "A",
    type: "boolean" as const,
    correct: [0, 2],
    options: ["a", "b", "c", "d"],
    points: 1,
    explanation: "",
  };
  const v = {
    questions: [q, q, q],
    checked: [0, 0, 1, 2],
    answers: [
      [1, 2, 5, 6],
      [1, 2, 5, 6],
      [1, 2, 5, 6],
    ],
    practiceIndex: 3,
  };
  assert.deepEqual(combo(v), { combo: 3, best: 3 });
  assert.deepEqual(combo({ ...v, checked: [0, 2] }), { combo: 1, best: 1 });
  v.answers[2] = [0, 2, 5, 6];
  assert.deepEqual(combo(v), { combo: 0, best: 2 });
});
test("Level boundaries and badge uniqueness", () => {
  assert.equal(level(99).level, 1);
  assert.equal(level(100).level, 2);
  assert.equal(level(1000).title, "Nhà khám phá");
  assert.equal(level(495000).title, "Fox Master");
  const { rows } = badges(
    Array.from({ length: 100 }, (_, i) => ({
      at: new Date(i + 1),
      combo: i + 1,
      correct: true,
    })),
  );
  assert.equal(rows.filter((b) => b.name === "Chuỗi đúng" && b.at).length, 5);
  assert.equal(
    rows.find((b) => b.name === "Chuỗi đúng" && b.goal === 5)?.at?.getTime(),
    5,
  );
});
