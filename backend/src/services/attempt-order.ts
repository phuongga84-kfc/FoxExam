import { createHash, randomInt, randomUUID } from "node:crypto";
import type { Question, Section, ExamInput } from "../validators/domain.js";
import { optionKey } from "./grading.js";
import { arrangeSections } from "./section-order.js";

// Old exams have no IDs. Derive stable UUIDs without writing back on start.
function identity(seed?: string) {
  if (!seed) return randomUUID();
  const hex = createHash("sha256").update(seed).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "8" + hex.slice(13, 16),
    "a" + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

export function identifyQuestions<T extends Question>(
  questions: T[],
  legacyExamId?: string,
) {
  return questions.map((q, index) => {
    const questionId =
      q.questionId || identity(legacyExamId && legacyExamId + "/" + index);
    const optionIds = q.options.map(
      (_, i) =>
        q.optionIds?.[i] || identity(legacyExamId && questionId + "/" + i),
    );
    return { ...q, questionId, optionIds };
  });
}
type Item = ReturnType<typeof identifyQuestions>[number];

function shuffle<T>(values: T[], enabled: boolean) {
  const arr = [...values];
  if (enabled)
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  return arr;
}

function different<T>(values: T[], repeated: (item: T, i: number) => boolean) {
  // Reject the previous permutation without favouring any particular swap.
  let arr: T[];
  do {
    arr = shuffle(values, true);
  } while (arr.length > 1 && arr.every(repeated));
  return arr;
}

// Shared reading material belongs to the enclosing section. Keep the slots
// of other question types intact, even in imports with no explicit sections.
function dependencies(items: Item[], sections: Section[], restart: boolean) {
  const offsets: number[] = [];
  for (const section of sections) {
    const start = offsets.length;
    for (let j = 0; j < section.count; j++) offsets.push(start);
  }
  let lockSections = false;
  const sharedImages = new Map<string, number[]>();
  items.forEach((q, i) => {
    for (const marker of q.text.match(/\[\[ảnh:[\da-f-]+\]\]/g) ?? []) {
      const slots = sharedImages.get(marker) ?? [];
      slots.push(i);
      sharedImages.set(marker, slots);
    }
  });
  const fixed = new Set(
    [...sharedImages.values()].filter((ids) => ids.length > 1).flat(),
  );
  // A relative reference can also depend on the preceding question.
  items.forEach((q, i) => {
    if (
      /câu (?:hỏi )?(?:trước|trên)|(?:đoạn văn|hình|bảng|dữ kiện) (?:ở )?trên/iu.test(
        q.text,
      )
    ) {
      fixed.add(i);
      fixed.add(i - 1);
      if (i && offsets[i] !== offsets[i - 1]) lockSections = true;
    }
    const refs = q.text.matchAll(
      /(?:ở|từ|theo|của|trong|dùng cho|vào|xem|như|tại)\s+câu\s+(?:hỏi\s+)?(\d+)/giu,
    );
    for (const [, number] of refs) {
      fixed.add(i);
      const target = (restart ? (offsets[i] ?? 0) : 0) + Number(number) - 1;
      fixed.add(target);
      if (!restart || offsets[i] !== offsets[target]) lockSections = true;
    }
  });
  return { fixed: new Set(items.filter((_, i) => fixed.has(i))), lockSections };
}

function withinSection(
  items: Item[],
  previous: Map<string, number>,
  fixed: Set<Item>,
) {
  const groups = new Map<string, number[]>();
  const arranged = [...items];
  items.forEach((q, i) => {
    if (fixed.has(q)) return;
    const indices = groups.get(q.type) ?? [];
    indices.push(i);
    groups.set(q.type, indices);
  });
  for (const indices of groups.values()) {
    const values = indices.map((i) => items[i]);
    const last = [...values].sort(
      (a, b) =>
        (previous.get(a.questionId) ?? Infinity) -
        (previous.get(b.questionId) ?? Infinity),
    );
    const shuffled = different(
      values,
      (q, i) =>
        previous.has(q.questionId) && last[i].questionId === q.questionId,
    );
    indices.forEach((slot, i) => (arranged[slot] = shuffled[i]));
  }
  return arranged;
}

// Only shuffle independent options. Keep the whole list fixed when a label,
// relative reference, or combined answer would change meaning after a move.
const references = [
  /(?:phương án|đáp án|lựa chọn|mệnh đề|phát biểu|ý|câu|kết quả|bước|option|statement)\s*(?:thứ\s*)?(?:[(]?[a-l\d](?!\p{L})|(?:ngay )?(?:trước|trên|dưới|sau))/iu,
  /(?<!\p{L})[(]?[a-l][.)]?\s*(?:và|hoặc|hay|and|or|&|,|\/|\+)\s*[(]?[a-l](?!\p{L})/iu,
  /(?<!\p{L})[(]?[a-l][.)]?\s+(?:là |thì |không |đều |is )*(?:đúng|sai|true|false|correct|incorrect)/iu,
  /(?:tất cả|cả (?:hai|ba|bốn|\d+)|đều đúng|đều sai|ở trên|phía trên|bên trên|dưới đây|nêu trên|trước đó|sau đó|tiếp tục|all of|none of|above|below|previous)/iu,
];

function dependent(option: string) {
  const text = option.normalize("NFC").replace(/\s+/gu, " ");
  return references.some((re) => re.test(text));
}

function snapshot(q: Item, mix: boolean, previous?: string[]) {
  const eligible =
    mix &&
    q.options.length > 1 &&
    (q.type !== "boolean" || q.shuffleStatements === true) &&
    !/(?:phương án|đáp án|lựa chọn|option)\s*[(]?[a-l](?!\p{L})/iu.test(
      q.text,
    ) &&
    !q.options.some(dependent);
  const order = q.options.map((_, i) => i);
  const indices = eligible
    ? different(order, (v, i) => previous?.[i] === q.optionIds[v])
    : order;
  const correctIds = q.correct.map((i) =>
    optionKey(q.questionId, q.optionIds[i]),
  );
  return {
    ...q,
    options: indices.map((i) => q.options[i]),
    optionIds: indices.map((i) => q.optionIds[i]),
    correctIds,
    correct: indices.flatMap((v, i) => (q.correct.includes(v) ? [i] : [])),
  };
}

// On the first start after upgrade only, recover a previous display order
// from matching content. Never write IDs into historical submissions.
function legacyOrder(
  items: Item[],
  last: Pick<Question, "text" | "options" | "type">[],
) {
  const remaining = new Set(items);
  return last.map((old) => {
    const q = [...remaining].find(
      (item) =>
        item.type === old.type &&
        item.text === old.text &&
        item.options.length === old.options.length &&
        old.options.every((option) => item.options.includes(option)),
    );
    if (!q) return {};
    remaining.delete(q);
    const slots = new Set(q.options.keys());
    const optionIds = old.options.map((option) => {
      const i = [...slots].find((i) => q.options[i] === option);
      if (i === undefined) return "";
      slots.delete(i);
      return q.optionIds[i];
    });
    return { questionId: q.questionId, optionIds };
  });
}

export function attemptOrder(
  exam: {
    _id: string;
    questions: Question[];
    sections: Section[];
    settings: ExamInput["settings"];
  },
  last: Pick<Question, "questionId" | "optionIds">[] = [],
  legacy?: Pick<Question, "text" | "options" | "type">[],
) {
  const items = identifyQuestions(exam.questions, exam._id);
  if (legacy) last = legacyOrder(items, legacy);
  const previous = new Map<string, number>();
  last.forEach((q, i) => {
    if (q.questionId) previous.set(q.questionId, i);
  });
  const { settings } = exam;
  const { fixed, lockSections } = dependencies(
    items,
    exam.sections ?? [],
    !!settings.restartNumbers,
  );
  const arranged = arrangeSections(
    items,
    exam.sections ?? [],
    lockSections ? "fixed" : (settings.sectionOrder ?? "fixed"),
    settings.shuffleQuestions,
    shuffle,
    (items, mix) => (mix ? withinSection(items, previous, fixed) : items),
    (q) => previous.get(q.questionId),
  );
  return {
    sections: arranged.sections,
    questions: arranged.questions.map((q) =>
      snapshot(
        q,
        settings.shuffleAnswers,
        last[previous.get(q.questionId) ?? -1]?.optionIds,
      ),
    ),
  };
}
