import type { Question } from "../types";

const letter = (index: number) => String.fromCharCode(65 + index);
const indent = (value: string) => value.replace(/\n/g, "\n| ");
export function formatQuestions(questions: Question[]): string {
  return questions
    .map((q, i) =>
      [
        "Câu " + (i + 1) + ". " + indent(q.text),
        ...(q.points !== (q.type === "short" ? 0.5 : 1)
          ? ["Điểm: " + q.points]
          : []),
        ...(q.type === "multiple" && q.correct.length <= 1
          ? ["Loại: nhiều"]
          : []),
        ...(q.topic ? ["Chủ đề: " + q.topic] : []),
        ...(q.scale ? ["Tỷ lệ điểm: " + q.scale.join("; ")] : []),
        ...(q.type === "short"
          ? ["Đáp án: " + (q.accepted ?? []).join(" | ")]
          : q.type === "boolean"
            ? q.options.map((v, n) => {
                const [first, ...rest] = v.split("\n");
                return [
                  letter(n).toLowerCase() +
                    ") " +
                    first +
                    " [" +
                    (q.correct.includes(n) ? "Đúng" : "Sai") +
                    "]",
                  ...rest.map((line) => "| " + line),
                ].join("\n");
              })
            : q.options.map(
                (v, n) =>
                  (q.correct.includes(n) ? "*" : "") +
                  letter(n) +
                  ". " +
                  indent(v),
              )),
        ...(q.explanation ? ["Lời giải: " + indent(q.explanation)] : []),
      ].join("\n"),
    )
    .join("\n\n");
}
export function parseQuestions(source: string): Question[] {
  const questions: Question[] = [];
  let current: Question | undefined,
    start = 0,
    explicitPoints = false,
    numbered = false,
    labeled = false,
    part: "text" | "option" | "explanation" = "text";
  const fail = (line: number, reason: string): never => {
    throw new Error(
      "Câu " + (questions.length + 1) + ", dòng " + line + " — " + reason,
    );
  };
  function finish() {
    if (!current) return;
    if (!current.text.trim() || current.text.length > 5000)
      fail(start, "Nội dung câu cần từ 1 đến 5.000 ký tự.");
    if (current.type === "boolean" && current.options.length !== 4)
      fail(start, "Cần đủ bốn ý a), b), c), d).");
    if (current.type === "short" && !current.accepted?.length)
      fail(start, "Thiếu đáp án ngắn.");
    if (current.type !== "short" && current.options.length < 2)
      fail(start, "Cần ít nhất hai lựa chọn.");
    if (
      current.type !== "short" &&
      current.type !== "boolean" &&
      !current.correct.length
    )
      fail(start, "Thêm * trước đáp án đúng.");
    if (current.options.some((o) => !o.trim() || o.length > 1000))
      fail(start, "Kiểm tra nội dung lựa chọn (1–1.000 ký tự).");
    if (current.explanation.length > 5000)
      fail(start, "Lời giải tối đa 5.000 ký tự.");
    if (current.type !== "boolean" && current.correct.length > 1)
      current.type = "multiple";
    questions.push(current);
    current = undefined;
  }
  for (const [index, raw] of source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .entries()) {
    const n = index + 1,
      line = raw.trim();
    if (current && raw.startsWith("| ") && numbered) {
      const tail = "\n" + raw.slice(2);
      if (part === "option")
        current.options[current.options.length - 1] += tail;
      else current[part] += tail;
      continue;
    }
    if (!line) {
      if (!numbered || !labeled) finish();
      continue;
    }
    const header = /^Câu\s+\d+\s*[.:)]\s*(.*)$/iu.exec(line);
    if (header || !current) {
      finish();
      if (questions.length >= 200) fail(n, "Mỗi đề tối đa 200 câu.");
      start = n;
      explicitPoints = false;
      numbered = Boolean(header);
      labeled = false;
      part = "text";
      current = {
        text: header ? header[1] : line,
        options: [],
        correct: [],
        points: 1,
        type: "single",
        explanation: "",
      };
      continue;
    }
    if (line.startsWith("Tự luận:"))
      fail(n, "Dạng câu hỏi cũ không được hỗ trợ");
    if (line.startsWith("Chủ đề:")) {
      current.topic = line.slice(7).trim();
      continue;
    }
    if (/^Tỷ lệ điểm:/iu.test(line)) {
      const scale = line
        .slice(line.indexOf(":") + 1)
        .split(";")
        .map((v) => Number(v.trim().replace(",", ".")));
      if (
        scale.length !== 5 ||
        scale[0] !== 0 ||
        scale[4] !== 1 ||
        scale.some(
          (v, i) =>
            !Number.isFinite(v) ||
            v < 0 ||
            v > 1 ||
            (i > 0 && v < scale[i - 1]),
        )
      )
        fail(n, "Thang điểm cần 5 tỷ lệ tăng dần từ 0 đến 1.");
      current.scale = scale;
      continue;
    }
    if (/^Đáp án\s*:/iu.test(line)) {
      if (current.options.length || current.accepted)
        fail(n, "Không trộn các dạng câu hỏi.");
      const keys = line
        .slice(line.indexOf(":") + 1)
        .split("|")
        .map((v) => v.trim());
      if (keys.length > 20 || keys.some((v) => !v || v.length > 160))
        fail(n, "Nhập đáp án ngắn, phân cách các giá trị bằng |.");
      if (!explicitPoints) current.points = 0.5;
      current.type = "short";
      current.accepted = keys;
      labeled = true;
      continue;
    }
    if (/^[a-d]\)/u.test(line)) {
      if (
        current.type === "short" ||
        (current.options.length && current.type !== "boolean")
      )
        fail(n, "Không trộn các dạng lựa chọn.");
      const m = /^([a-d])\)\s*(.+?)\s*\[(Đúng|Sai)\]$/u.exec(line);
      if (!m || m[1] !== letter(current.options.length).toLowerCase())
        fail(n, "Nhập lần lượt a) đến d), kết thúc bằng [Đúng] hoặc [Sai].");
      current.type = "boolean";
      if (m![3] === "Đúng") current.correct.push(current.options.length);
      current.options.push(m![2].trim());
      labeled = true;
      part = "option";
      continue;
    }
    if (
      (current.type === "boolean" || current.type === "short") &&
      /^(\*)?[A-L][.)]/.test(line)
    )
      fail(n, "Không trộn các dạng lựa chọn.");
    const option = /^(\*)?\s*([A-L])[.)]\s*(.*)$/u.exec(line);
    if (/^Điểm\s*:/iu.test(line)) {
      const weight = Number(
        line
          .slice(line.indexOf(":") + 1)
          .trim()
          .replace(",", "."),
      );
      if (!(weight > 0 && weight <= 1000))
        fail(n, "Trọng số phải lớn hơn 0 và tối đa 1.000.");
      explicitPoints = true;
      current.points = weight;
      continue;
    }
    if (/^Loại:\s*nhiều$/iu.test(line)) {
      current.type = "multiple";
      continue;
    }
    if (/^Lời giải\s*:/iu.test(line)) {
      current.explanation = line.slice(line.indexOf(":") + 1).trim();
      part = "explanation";
      continue;
    }
    if (!option && part === "explanation") {
      current.explanation += "\n" + raw;
      continue;
    }
    if (labeled && !option)
      fail(
        n,
        "Dùng A., B. cho từng lựa chọn, hoặc bắt đầu câu mới bằng Câu 1.",
      );
    if (option && option[2] !== letter(current.options.length))
      fail(
        n,
        "Lựa chọn tiếp theo phải là " + letter(current.options.length) + ".",
      );
    if (option) labeled = true;
    const value = option ? option[3] : line.replace(/^\*\s*/, "");
    if (!value || value.length > 1000 || current.options.length >= 12)
      fail(
        n,
        "Mỗi câu có tối đa 12 lựa chọn, mỗi lựa chọn từ 1 đến 1.000 ký tự.",
      );
    if (option ? option[1] : line.startsWith("*"))
      current.correct.push(current.options.length);
    current.options.push(value);
    part = "option";
  }
  finish();
  if (!questions.length) fail(1, "Nhập nội dung câu hỏi.");
  return questions;
}
