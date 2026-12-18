export function practiceActions(correct: boolean | undefined) {
  if (correct === undefined) return ["skip", "check"] as const;
  return correct ? (["next"] as const) : (["next", "retry"] as const);
}
