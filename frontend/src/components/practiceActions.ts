export function practiceActions(correct: boolean | undefined) {
  if (correct === undefined) return ["skip", "check"] as const;
  return correct ? (["next"] as const) : (["next", "retry"] as const);
}

export function countsForReward(review: boolean, alreadyChecked: boolean) {
  return !review && !alreadyChecked;
}
