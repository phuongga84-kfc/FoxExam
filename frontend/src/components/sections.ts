import type { Question, Section, SectionView } from "../types";
import { formatQuestions, parseQuestions } from "./questionText";
export function roman(n: number) {
  let result = "";
  for (const [v, c] of [
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ] as const) {
    while (n >= v) {
      result += c;
      n -= v;
    }
  }
  return result;
}
export function blocksFor(questions: Question[], sections: Section[]) {
  let start = 0;
  return sections.map((s) => {
    const items = questions.slice(start, start + s.count);
    start += s.count;
    return { ...s, items };
  });
}
export function formatPaper(questions: Question[], sections: Section[]) {
  if (!sections.length) return formatQuestions(questions);
  return blocksFor(questions, sections)
    .map((s, i) =>
      [
        "Phần " + roman(i + 1) + ". " + s.title,
        ...(s.group ? ["Bộ: " + s.group] : []),
        ...(s.material?["Tư liệu: "+JSON.stringify(s.material)]:[]),
        formatQuestions(s.items),
      ].join("\n"),
    )
    .join("\n\n");
}
export function parsePaper(source: string) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n"),
    heads = lines.flatMap((line, i) => {
      const m = /^Phần\s+[IVXLCDM]+[.:)]\s*(.*)$/iu.exec(line.trim());
      return m ? [{ line: i, title: m[1].trim() }] : [];
    });
  if (!heads.length)
    return { questions: parseQuestions(source), sections: [] as Section[] };
  if (lines.slice(0, heads[0].line).some((s) => s.trim()))
    throw Error("Đặt tiêu đề phần đầu tiên trước câu hỏi.");
  const questions: Question[] = [],
    sections: Section[] = [];
  heads.forEach((h, i) => {
    if (!h.title || h.title.length > 200)
      throw Error(
        "Dòng " + (h.line + 1) + " — nhập tên phần từ 1 đến 200 ký tự.",
      );
    let start = h.line + 1,
      group = "";
    if (/^Bộ:/iu.test(lines[start] ?? "")) {
      group = lines[start++].slice(3).trim();
      if (group.length > 80) throw Error("Tên bộ tối đa 80 ký tự.");
    }
    let material:string|undefined;
    if(lines[start]?.startsWith("Tư liệu: ")){material=JSON.parse(lines[start++].slice(8));if(typeof material!=="string")throw Error("Tư liệu không hợp lệ")}
    try {
      const items = parseQuestions(
        lines.slice(start, heads[i + 1]?.line ?? lines.length).join("\n"),
      );
      sections.push({ title: h.title, count: items.length, group,...(material?{material}:{}) });
      questions.push(...items);
    } catch (err) {
      throw Error(
        "Phần " +
          roman(i + 1) +
          " — " +
          String((err as Error).message).replace(
            /dòng (\d+)/,
            (_, n) => "dòng " + (start + Number(n)),
          ),
      );
    }
  });
  if (questions.length > 200) throw Error("Mỗi đề tối đa 200 câu.");
  return { questions, sections };
}
export function questionPosition(view: SectionView, i: number) {
  let offset = 0;
  for (const [index, s] of (view.sections ?? []).entries()) {
    if (i < offset + s.count)
      return {
        heading: s.title ? "Phần " + roman(index + 1) + ". " + s.title : "",
        material:s.material, first: i === offset,
        number: view.restartNumbers ? i - offset + 1 : i + 1,
        part: roman(index + 1),
      };
    offset += s.count;
  }
  return { heading: "", first: false, number: i + 1, part: "" };
}
