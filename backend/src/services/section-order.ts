import type { Section } from "../validators/domain.js";
export function arrangeSections<T>(
  questions: T[],
  sections: Section[],
  mode: "fixed" | "all" | "group",
  mix: boolean,
  shuffle: <V>(items: V[], enabled: boolean) => V[],
  mixItems: (items: T[], enabled: boolean) => T[] = shuffle,
  previousRank?: (item: T) => number | undefined,
) {
  if (!sections.length)
    return { questions: mixItems(questions, mix), sections: [] };
  let offset = 0;
  const blocks = sections.map((section) => {
    const items = questions.slice(offset, offset + section.count);
    offset += section.count;
    return { section, items: mixItems(items, mix) };
  });
  let order = blocks;
  if (mode === "all") order = shuffle(blocks, true);
  if (mode === "group") {
    order = [...blocks];
    const slots = new Map<string, number[]>();
    blocks.forEach(({ section }, i) => {
      if (section.group) {
        const group = slots.get(section.group) ?? [];
        group.push(i);
        slots.set(section.group, group);
      }
    });
    for (const indices of slots.values()) {
      const swapped = shuffle(indices, true);
      indices.forEach((pos, i) => (order[pos] = blocks[swapped[i]]));
    }
  }
  // If section movement is the only possible change, avoid a repeated order.
  if (
    mix &&
    previousRank &&
    mode !== "fixed" &&
    order.length > 1 &&
    order.flatMap((b) => b.items).every((q, i) => previousRank(q) === i)
  ) {
    for (let i = 0; i < order.length; i++) {
      const group = order[i].section.group;
      const j = order.findIndex(
        (b, j) =>
          j > i && (mode === "all" || (group && group === b.section.group)),
      );
      if (j !== -1) {
        [order[i], order[j]] = [order[j], order[i]];
        break;
      }
    }
  }
  return {
    sections: order.map((b) => b.section),
    questions: order.flatMap((b) => b.items),
  };
}
