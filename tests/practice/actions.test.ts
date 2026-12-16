import { expect, it } from "vitest";
import {
  practiceActions,
  countsForReward,
} from "../../frontend/src/components/practiceActions";
it("keeps the right slot for checking before and after retry", () => {
  expect(practiceActions(undefined)).toEqual(["skip", "check"]);
  expect(practiceActions(false)).toEqual(["next", "retry"]);
  expect(practiceActions(undefined).at(-1)).toBe("check");
});
it("keeps next primary after a correct answer", () => {
  expect(practiceActions(true)).toEqual(["next"]);
});
it("only the first check can change rewards", () => {
  expect(countsForReward(false, false)).toBe(true);
  expect(countsForReward(false, true)).toBe(false);
});
it("review never grants a reward", () => {
  expect(countsForReward(true, false)).toBe(false);
  expect(countsForReward(true, true)).toBe(false);
});
