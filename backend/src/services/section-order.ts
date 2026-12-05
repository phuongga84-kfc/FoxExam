import type { Section } from "../validators/domain.js";
export function arrangeSections<T>(
  questions: T[],
  sections: Section[],
  mode: "fixed" | "all" | "group",
  mix: boolean,
  shuffle: <V>(items: V[], enabled: boolean) => V[],
) {
  if (!sections.length)
    return { questions: shuffle(questions, mix), sections: [] };
  let offset = 0;
  const blocks = sections.map((section) => {
    const items = questions.slice(offset, offset + section.count);
    offset += section.count;
    return { section, items: shuffle(items, mix) };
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
  return {
    sections: order.map((b) => b.section),
    questions: order.flatMap((b) => b.items),
  };
}
