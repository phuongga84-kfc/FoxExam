import { test } from "node:test";
import assert from "node:assert/strict";
import { arrangeSections } from "../src/services/section-order.js";
test("fixed, all and grouped positions preserve section membership", () => {
  const sections = ["A", "", "A"].map((group, i) => ({
    title: String(i),
    count: 2,
    group,
  }));
  const reverse = <T>(items: T[], enabled: boolean) =>
    enabled ? [...items].reverse() : items;
  const input = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(
    arrangeSections(input, sections, "fixed", true, reverse).questions,
    [2, 1, 4, 3, 6, 5],
  );
  assert.deepEqual(
    arrangeSections(input, sections, "all", false, reverse).sections.map(
      (s) => s.title,
    ),
    ["2", "1", "0"],
  );
  assert.deepEqual(
    arrangeSections(input, sections, "group", false, reverse).questions,
    [5, 6, 3, 4, 1, 2],
  );
  assert.deepEqual(
    arrangeSections(input, [], "group", false, reverse).questions,
    input,
  );
});
