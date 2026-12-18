import { it } from "node:test";
import assert from "node:assert/strict";
import { practiceActions } from "../../frontend/src/components/practiceActions";

it("keeps the right slot for checking before and after retry", () => {
  assert.deepEqual(practiceActions(undefined), ["skip", "check"]);
  assert.deepEqual(practiceActions(false), ["next", "retry"]);
  assert.equal(practiceActions(undefined).at(-1), "check");
});
it("keeps next primary after a correct answer", () => {
  assert.deepEqual(practiceActions(true), ["next"]);
});
