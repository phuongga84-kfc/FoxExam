import { parsePaper } from "./sections";

const heading = /^Phần\s+([IVXLCDM]+)[.:)]\s*(.*)$/iu;
const question = /^Câu\s+(\d+)\s*[.:)]\s*/iu;
const end = /^[-–—_*=\s]*HẾT[-–—_*=\s]*$/iu;
const option = /^(\*?\s*)([A-L])([.)])(?=\s|$)/u;
const statement = /^(\*)?\s*([a-d])\)\s*(.*)$/u;
const metadata = /^(?:Điểm|Tỷ lệ điểm|Loại|Đáp án|Lời giải)\s*:/iu;

export function importWordPaper(raw: string, unmarkedIsFalse = false) {
  const input = raw
    .split("\n")
    .map((text, i) => ({ text: text.trim(), row: i + 1 }));
  while (input.length && (!input.at(-1)!.text || end.test(input.at(-1)!.text)))
    input.pop();
  const first = input.findIndex(
    ({ text }) => heading.test(text) || question.test(text),
  );
  if (first === -1)
    return {
      ...parsePaper(raw),
      source: raw,
      title: undefined,
      duration: undefined,
      warnings: [],
    };
  const preamble = first > 0 ? input.slice(0, first) : [];
  const duration = preamble
    .map(({ text }) =>
      /^Thời gian(?: làm bài)?\s*:\s*(\d+)\s*phút\b/iu.exec(text),
    )
    .find(Boolean)?.[1];
  const title = preamble.find(
    ({ text }) =>
      text &&
      !/^(?:\{.*\}|[-—–=_ *]+|(?:Thời gian|Họ(?: và)? tên(?: thí sinh)?|Số báo danh|Mã đề|Môn(?: thi)?)\s*:)/iu.test(
        text,
      ),
  )?.text;

  const lines: string[] = [];
  const rows: number[] = [];
  const warnings: string[] = [];
  let section:
    { label: string; count: number; range?: RegExpExecArray } | undefined;
  let inQuestion = false,
    explaining = false;
  let booleanMode: "star" | "explicit" | undefined;

  function emit(text: string, row: number) {
    lines.push(text);
    rows.push(row);
  }
  function checkSection() {
    if (!section?.range) return;
    const [, from, to] = section.range;
    if (Number(to) - Number(from) + 1 !== section.count)
      warnings.push(
        section.label +
          " có " +
          section.count +
          " câu, hướng dẫn ghi từ câu " +
          from +
          " đến câu " +
          to +
          ". Hãy rà soát hướng dẫn.",
      );
  }
  function fail(row: number, message: string): never {
    throw new Error("Dòng " + row + " trong Word — " + message);
  }
  function choiceLine(text: string, row: number, nextLabel?: number) {
    const first = option.exec(text);
    if (!first) {
      emit(text, row);
      return;
    }
    const candidates = [...text.matchAll(/(?<=\s)\*?[A-D]\.(?=\s)/gu)];
    let from = 0;
    let expected = first[2].charCodeAt(0) + 1;
    const limit = nextLabel ?? 69;
    while (expected <= 68 && expected < limit) {
      const label = String.fromCharCode(expected);
      const matches = candidates.filter(
        (m) => m.index > from && m[0].endsWith(label + "."),
      );
      if (matches.length > 1)
        fail(
          row,
          "Có nhiều vị trí cho lựa chọn " +
            label +
            ". Hãy tách mỗi lựa chọn bằng tab hoặc xuống dòng.",
        );
      if (!matches.length) break;
      const cut = matches[0].index;
      emit(text.slice(from, cut).trim(), row);
      from = cut;
      expected++;
    }
    // A skipped label followed by another label is ambiguous in a packed row.
    if (
      expected < 68 &&
      candidates.some((m) => {
        const label = m[0].replace("*", "").charCodeAt(0);
        return m.index > from && label > expected && label < limit;
      })
    )
      fail(
        row,
        "Thiếu nhãn lựa chọn trong cùng dòng. Hãy kiểm tra thứ tự A., B., C., D.",
      );
    emit(text.slice(from), row);
  }
  for (const [index, { text, row }] of input.entries()) {
    if (index < first) continue;
    const next = input[index + 1]?.text ?? "";
    const nextLabel = option.exec(next)?.[2].charCodeAt(0);
    const head = heading.exec(text);
    if (head) {
      checkSection();
      section = {
        label: "Phần " + head[1],
        count: 0,
        range:
          /từ\s+câu\s+(\d+)\s+đến\s+câu\s+(\d+)/iu.exec(head[2]) ?? undefined,
      };
      inQuestion = false;
      emit(text, row);
      continue;
    }
    if (question.test(text)) {
      if (section) section.count++;
      inQuestion = true;
      explaining = false;
      booleanMode = undefined;
      // Some templates place the first option after a tab in the question paragraph.
      const pieces = text.split(
        /\t+(?=\s*(?:\*?\s*(?:[A-L][.)]|[a-d]\)))(?:\s|$))/u,
      );
      emit(pieces.shift()!.replace(/\t/g, " "), row);
      for (const [i, piece] of pieces.entries()) {
        const trimmed = piece.trim();
        if (!option.test(trimmed))
          fail(row, "Hãy xuống dòng trước ý Đúng/Sai đầu tiên.");
        choiceLine(
          trimmed,
          row,
          option.exec(pieces[i + 1] ?? "")?.[2].charCodeAt(0) ?? nextLabel,
        );
      }
      continue;
    }
    if (!text || !inQuestion || text.startsWith("| ")) {
      if (text) emit(text, row);
      continue;
    }
    if (metadata.test(text)) {
      explaining ||= /^Lời giải\s*:/iu.test(text);
      emit(text, row);
      continue;
    }
    if (explaining) {
      emit("| " + text, row);
      continue;
    }
    const tf = statement.exec(text);
    if (tf) {
      const explicit = /\s+\[(Đúng|Sai)\]$/u.exec(tf[3]);
      const mode = explicit ? "explicit" : "star";
      if (
        (booleanMode && booleanMode !== mode) ||
        (tf[1] && explicit?.[1] === "Sai")
      )
        fail(
          row,
          "Cách đánh dấu Đúng/Sai mâu thuẫn. Dùng cùng một kiểu cho cả bốn ý.",
        );
      if (!explicit && !tf[1] && !unmarkedIsFalse)
        fail(row, "Cần xác nhận ý chưa đánh dấu Đúng/Sai.");
      booleanMode = mode;
      emit(
        tf[2] + ") " + tf[3] + (explicit ? "" : tf[1] ? " [Đúng]" : " [Sai]"),
        row,
      );
    } else if (option.test(text)) {
      const pieces = text.split(/\t+(?=\s*\*?\s*[A-L][.)](?:\s|$))/u);
      for (const [i, piece] of pieces.entries()) {
        choiceLine(
          piece.trim().replace(/\t/g, " "),
          row,
          option.exec(pieces[i + 1] ?? "")?.[2].charCodeAt(0) ?? nextLabel,
        );
      }
    } else {
      // Continuation text attaches to the stem before the options and to the last option afterwards.
      emit("| " + text.replace(/\t/g, " "), row);
    }
  }
  checkSection();
  const source = lines.join("\n");
  try {
    const parsed = parsePaper(source);
    return {
      ...parsed,
      source,
      title,
      duration:
        duration && Number(duration) >= 1 && Number(duration) <= 1440
          ? Number(duration)
          : undefined,
      warnings,
    };
  } catch (error) {
    throw Error(
      (error as Error).message.replace(
        /dòng (\d+)/iu,
        (_, n) => "dòng " + (rows[Number(n) - 1] ?? n) + " trong Word",
      ),
    );
  }
}
