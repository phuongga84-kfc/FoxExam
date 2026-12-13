import type { Line, extract } from "./extract.js";
import type { Question } from "../validators/domain.js";
type Part = { title: string; key: string; material: string };
type Draft = {
  part: Part;
  num: number;
  text: string;
  choices: { label: string; text: string; star: boolean; style: string[] }[];
  keys: string[];
  points?: number;
  explanation: string;
  reference: string;
  criteria: string;
  issues: string[];
};
const heading =
  /^(?:phần|part|section)\s+([IVXLCDM]+|\d+)(?:[.:)]|\s|$)\s*(.*)/iu;
const question =
  /^(?:(câu(?:\s+số)?|question)\s*)?(\d{1,4})\s*[.:)](?!\d)\s*/iu;
const labels = /(?<!\S)([*+✓✔☑]?\s*)([A-La-l])([.):])(?=\s|$)/gu;
const truth = /^(đúng|đ|true|sai|s|false)$/iu;
function bool(s: string) {
  return /^(đúng|đ|true)$/iu.test(s);
}
function truths(s: string) {
  const items = [
    ...s.matchAll(
      /([a-d])\s*[).:]\s*(đúng|sai|true|false|đ|s)(?=[\s;,.]|$)/giu,
    ),
  ];
  const out: (boolean | null)[] = [null, null, null, null];
  if (items.length) {
    for (const m of items)
      out[m[1].toLowerCase().charCodeAt(0) - 97] = bool(m[2]);
    return out;
  }
  const values = s
    .replace(/\.$/, "")
    .trim()
    .split(/[\s,;–—-]+/);
  if (values.length === 4 && values.every((t) => truth.test(t)))
    return values.map(bool);
  const compact = values.join("");
  if (/^[ĐSđs]{4}$/.test(compact)) return [...compact].map(bool);
}
function kind(title: string): Question["type"] | undefined {
  if (/tự luận|essay/iu.test(title)) return "essay";
  if (/đúng\s*(?:\/|–|-|hay|và)?\s*sai|true\s*\/?\s*false/iu.test(title))
    return "boolean";
  if (/trả lời ngắn|short answer/iu.test(title)) return "short";
  if (/trắc nghiệm|lựa chọn|multiple choice/iu.test(title)) return "single";
}
const append = (s: string, t: string) => (s ? s + "\n" + t : t);
function table(rows: Line[][]) {
  return (
    "⟪bảng⟫" +
    rows
      .map((row) =>
        row
          .map((c) =>
            [c.span, c.merge, c.text.replace(/[⟪⟫]/g, " ")].join("⟪c⟫"),
          )
          .join("⟪ô⟫"),
      )
      .join("⟪h⟫") +
    "⟪/bảng⟫"
  );
}
export function recognize(
  doc: Awaited<ReturnType<typeof extract>>,
  progress: (s: string) => void,
) {
  progress("Đang nhận diện câu hỏi");
  const parts: Part[] = [],
    drafts: Draft[] = [],
    intro: string[] = [],
    warnings = doc.warnings;
  let part: Part = { key: "", title: "", material: "" },
    q: Draft | undefined,
    field: "text" | "explanation" | "reference" | "criteria" = "text",
    final = false,
    scope = "",
    shared = false;
  function key(n: number, v: string) {
    const matches = drafts.filter(
      (d) => d.num === n && (!scope || scope === d.part.key),
    );
    if (matches.length === 1) matches[0].keys.push(v);
    else {
      warnings.push(
        "Không ghép được đáp án câu " + n + " với một phần duy nhất.",
      );
      matches.forEach((d) => d.issues.push("Số câu trùng giữa các phần"));
    }
  }
  function consume(l: Line) {
    const s = l.text.trim().normalize("NFC");
    if (!s || /^[-–—_*=\s]*HẾT[-–—_*=\s]*$/iu.test(s)) return;
    if (l.rows) {
      const rows = l.rows.map((row) => row.map((c) => c.text.trim()));
      const offset = /^(câu|question|stt)$/iu.test(rows[0]?.[0]) ? 1 : 0;
      const numericKey =
        rows.length === 2 &&
        rows[0].length >= 2 &&
        rows[0].every(
          (t) => /^\d+$/.test(t) && drafts.some((d) => d.num === +t),
        ) &&
        rows[1].length === rows[0].length &&
        rows[1].every((t) => /^[A-L]$/.test(t) || truths(t));
      if (
        rows.length >= 2 &&
        (final || numericKey || (offset && /^đáp án$/iu.test(rows[1][0]))) &&
        rows[0].slice(offset).every((t) => /^\d+$/.test(t))
      ) {
        for (let i = offset; i < rows[0].length; i++)
          key(
            +rows[0][i],
            rows
              .slice(1)
              .map((r) => r[i])
              .join(" "),
          );
        return;
      }
      if (!final && kind(part.title) === "essay" && q && field === "criteria") {
        q.criteria = append(
          q.criteria,
          rows.map((row) => row.join("\t")).join("\n"),
        );
        return;
      }
      if (final) {
        for (const row of rows)
          if (/^\d+$/.test(row[0])) key(+row[0], row.slice(1).join(" "));
          else if (!/^(câu|stt)/iu.test(row[0]))
            warnings.push("Kiểm tra bảng đáp án cuối đề.");
        return;
      }
      const cells = l.rows.flat().filter((c) => c.text.trim());
      if (
        cells.length >= 2 &&
        cells.length % 2 === 0 &&
        cells.every(
          (c, i) =>
            i % 2 === 1 || /^[*+✓✔]?[A-La-l][.):]$/u.test(c.text.trim()),
        )
      ) {
        for (let i = 0; i < cells.length; i += 2)
          consume({
            text: cells[i].text + " " + cells[i + 1].text,
            marks: [
              ...cells[i].marks.slice(0, cells[i].text.length),
              "",
              ...cells[i + 1].marks,
            ],
          });
        return;
      }
      if (
        cells.length >= 2 &&
        cells.every((c) => /^[*+✓✔]?[A-La-l][.):](?:\s|$)/u.test(c.text.trim()))
      ) {
        cells.forEach(consume);
        return;
      }
      if (rows.every((r) => /^[a-d]\)/.test(r[0]) && truth.test(r[1]))) {
        rows.forEach((r) =>
          consume({ text: r[0] + " [" + r[1] + "]", marks: [] }),
        );
        return;
      }
      const t = table(l.rows);
      if (q) {
        if (field === "text" && q.choices.length)
          q.choices.at(-1)!.text += "\n" + t;
        else q[field] = append(q[field], t);
      } else part.material = append(part.material, t);
      return;
    }
    const h = heading.exec(s);
    if (h) {
      if (final) {
        scope = h[1].toUpperCase();
        return;
      }
      part = { key: h[1].toUpperCase(), title: h[2] || s, material: "" };
      q = undefined;
      shared = false;
      return;
    }
    const pairs = [
      ...s
        .replace(/^Đáp án\s*:\s*/iu, "")
        .matchAll(
          /(?:^|\s)(?:Câu\s*)?(\d+)[.:)]\s*([A-L]|[ĐS]{4})(?=[,;\s.]|$)/giu,
        ),
    ];
    if (
      /^(?:bảng\s+)?(?:đáp án(?: tổng hợp)?|answer key)\s*:?\s*$/iu.test(s) ||
      (pairs.length > 1 && pairs[0].index === 0) ||
      (pairs.length === 1 &&
        pairs[0][0].trim() === s &&
        drafts.some((d) => d.num === +pairs[0][1]))
    ) {
      final = true;
      q = undefined;
      if (!pairs.length) return;
    }
    if (final) {
      if (pairs.length > 1) {
        pairs.forEach((p) => key(+p[1], p[2]));
        return;
      }
      const m = question.exec(s);
      if (m) key(+m[2], s.slice(m[0].length));
      else warnings.push("Có dòng chưa ghép trong phần đáp án.");
      return;
    }
    if (
      /^(?:đọc đoạn|dựa vào (?:thông tin|bảng)|quan sát hình|reading comprehension|cloze test|read the passage)/iu.test(
        s,
      )
    ) {
      if (q) part = { ...part, material: "" };
      q = undefined;
      shared = true;
    }
    const m = question.exec(s);
    let rest = s;
    if (
      m &&
      (m[1] ||
        !q ||
        (+m[2] === q.num + 1 &&
          field === "text" &&
          (q.choices.length ||
            q.keys.length ||
            kind(part.title) === "short" ||
            (!drafts.some((d) => d.choices.length) && !kind(part.title)))))
    ) {
      if (!parts.includes(part)) parts.push(part);
      q = {
        part,
        num: +m[2],
        text: "",
        choices: [],
        keys: [],
        explanation: "",
        reference: "",
        criteria: "",
        issues: [],
      };
      drafts.push(q);
      field = "text";
      shared = false;
      rest = s.slice(m[0].length);
      const score = /\(\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?)\s*\)/iu.exec(
        rest,
      );
      if (score) {
        q.points = Number(score[1].replace(",", "."));
        rest = rest.replace(score[0], "").trim();
      }
    }
    if (!q) {
      if (shared || part.title) part.material = append(part.material, s);
      else intro.push(s);
      return;
    }
    const score = /^Điểm\s*:\s*([\d.,]+)/iu.exec(rest);
    if (score) {
      q.points = Number(score[1].replace(",", "."));
      return;
    }
    const answer =
      /^(?:đáp án(?: đúng)?|answer|đáp số|kết quả)\s*:\s*(.+)/iu.exec(rest);
    if (
      answer ||
      (!m &&
        q.choices.length &&
        truths(rest) &&
        !/^([a-d])\)\s+(?:Đúng|Sai)\s+\S/iu.test(rest))
    ) {
      q.keys.push(answer?.[1] ?? rest);
      return;
    }
    const solution =
      /^(lời giải|giải thích|solution|hướng dẫn chấm|thang điểm|tiêu chí chấm|đáp án tham khảo)\s*[:.]?\s*(.*)/iu.exec(
        rest,
      );
    if (
      solution &&
      !m &&
      (!/^giải thích/iu.test(rest) || /^giải thích\s*[:.]/iu.test(rest))
    ) {
      field = /chấm|thang điểm/iu.test(solution[1])
        ? "criteria"
        : /tham khảo/iu.test(solution[1])
          ? "reference"
          : "explanation";
      rest = solution[2];
    }
    if (field !== "text") {
      const a = /(?:chọn|đáp án(?: đúng)?\s*:?)\s+([A-L])(?:[.\s]|$)/iu.exec(
        rest,
      );
      if (a && field === "explanation" && q.choices.length) q.keys.push(a[1]);
      if (rest) q[field] = append(q[field], rest);
      return;
    }
    const matches = [...rest.matchAll(labels)];
    const start = matches.findIndex(
      (x) =>
        x[2].toLowerCase() === String.fromCharCode(97 + q!.choices.length) &&
        (x.index === 0 || matches.length > 1),
    );
    if (
      start >= 0 &&
      kind(part.title) !== "essay" &&
      kind(part.title) !== "short"
    ) {
      const chosen: RegExpExecArray[] = [];
      for (const x of matches.slice(start)) {
        const idx = x[2].toLowerCase().charCodeAt(0) - 97;
        if (idx === q.choices.length + chosen.length) chosen.push(x);
        else if (
          chosen.length &&
          idx === q.choices.length + chosen.length - 1
        ) {
          q.issues.push("Nhãn phương án lặp");
          if (rest[x.index - 1] === "\t") chosen[chosen.length - 1] = x;
        }
      }
      const before = rest.slice(0, chosen[0].index).trim();
      if (before) q.text = append(q.text, before);
      for (const [i, x] of chosen.entries()) {
        const end = chosen[i + 1]?.index ?? rest.length,
          offset = l.text.indexOf(rest) + x.index;
        let text = rest.slice(x.index + x[0].length, end).trim();
        const binary = /\s+(Đúng|True|Đ)\s*[/|–-]?\s+(Sai|False|S)\s*$/iu.exec(
          text,
        );
        if (
          binary &&
          (kind(part.title) === "boolean" ||
            (/^[a-d]$/.test(x[2]) && x[3] === ")"))
        ) {
          const pos = l.text.indexOf(text, Math.max(0, offset));
          const yes =
            l.marks[pos + binary.index + binary[0].indexOf(binary[1])];
          const no =
            l.marks[pos + binary.index + binary[0].lastIndexOf(binary[2])];
          if (!!yes !== !!no)
            text = text.slice(0, binary.index) + (yes ? " [Đúng]" : " [Sai]");
          else {
            text = text.slice(0, binary.index);
            q.issues.push("Chưa rõ định dạng đúng/sai");
          }
        }
        const marks = l.marks.slice(offset, offset + end - x.index);
        const style = ["b", "u", "color", "highlight"].filter(
          (k) =>
            marks[x[1].length]?.split(",").includes(k) ||
            marks.filter((t) => t.split(",").includes(k)).length >
              marks.length * 0.65,
        );
        q.choices.push({
          label: x[2] + x[3],
          text,
          star: !!x[1].trim(),
          style,
        });
      }
    } else if (rest) {
      const last = q.choices.at(-1);
      if (last) {
        if (/^[*+✓✔]?[A-La-l][.):]\s/u.test(rest))
          q.issues.push("Nhãn phương án không liên tiếp");
        last.text = append(last.text, rest);
      } else q.text = append(q.text, rest);
    }
  }
  doc.lines.forEach(consume);
  progress("Đang phân tích đáp án");
  const seen = new Set<string>();
  const styleStats = new Map<string, { matches: number; conflicts: number }>();
  for (const d of drafts) {
    const exact = d.keys.find((k) => /^[A-L]$/.test(k));
    if (!exact) continue;
    for (const flag of ["b", "u", "color", "highlight"]) {
      const selected = d.choices.filter((o) => o.style.includes(flag));
      if (selected.length !== 1) continue;
      const stat = styleStats.get(flag) ?? { matches: 0, conflicts: 0 };
      if (selected[0].label[0].toUpperCase() === exact) stat.matches++;
      else stat.conflicts++;
      styleStats.set(flag, stat);
    }
  }
  const items = drafts.map((d) => {
    const c = d.choices,
      issues = d.issues;
    const inline = c.map((o) =>
      /(?:\s+|^)[([]?(Đúng|Sai|True|False|Đ|S)[)\]]?\.?$/iu.exec(o.text),
    );
    const tf = d.keys.map(truths).filter(Boolean);
    const forced = kind(d.part.title);
    const symbol =
      c.length && c.every((o) => /^[a-d]\)$/.test(o.label))
        ? "boolean"
        : c.length && c.every((o) => /^[A-L]\.$/.test(o.label))
          ? "single"
          : undefined;
    const type =
      forced ??
      symbol ??
      (tf.length || inline.some(Boolean) || kind(d.text) === "boolean"
        ? "boolean"
        : c.length
          ? "single"
          : d.reference ||
              d.criteria ||
              /^(phân tích|trình bày|viết bài)/iu.test(d.text)
            ? "essay"
            : "short");
    if (
      (symbol && symbol !== type) ||
      (tf.length && type !== "boolean") ||
      (!forced && !symbol && !c.length && !d.keys.length)
    )
      issues.push("Kiểm tra loại câu");
    if (seen.has(d.text)) issues.push("Nội dung trùng");
    seen.add(d.text);
    const question: Question = {
      text: d.text,
      type,
      options: c.map((o) => o.text),
      correct: [],
      points: d.points ?? (type === "essay" ? 0 : type === "short" ? 0.5 : 1),
      explanation: d.explanation,
    };
    const states: (boolean | null)[] = c.map(() => null);
    if (type === "boolean") {
      c.forEach((o, i) => {
        const vals = new Set(tf.map((a) => a?.[i]).filter((v) => v != null));
        if (inline[i]) {
          vals.add(bool(inline[i]![1]));
          question.options[i] = o.text.slice(0, inline[i]!.index).trim();
        }
        if (o.star) vals.add(true);
        if (
          o.style.length &&
          o.style.some((k) => c.some((other) => !other.style.includes(k))) &&
          !vals.size
        )
          issues.push("Xác nhận định dạng ý " + o.label);
        if (vals.size === 1) states[i] = [...vals][0]!;
        if (vals.size > 1) issues.push("Mâu thuẫn ý " + o.label);
        if (states[i]) question.correct.push(i);
      });
      if (d.keys.some((k) => !truths(k)))
        issues.push("Đáp án không khớp đúng/sai");
    } else if (type === "single") {
      const evidence: string[] = [];
      const stars = c.flatMap((o, i) => (o.star ? [i] : []));
      if (stars.length) evidence.push(stars.join(","));
      for (const k of d.keys) {
        if (!/^[A-L](?:[\s,;+]+[A-L])*\.?$/i.test(k)) {
          issues.push("Kiểm tra đáp án");
          continue;
        }
        evidence.push(
          [...k.toUpperCase().matchAll(/[A-L]/g)]
            .map((x) => x[0].charCodeAt(0) - 65)
            .sort((a, b) => a - b)
            .join(","),
        );
      }
      for (const flag of ["b", "u", "color", "highlight"]) {
        const ids = c.flatMap((o, i) => (o.style.includes(flag) ? [i] : []));
        if (ids.length === 1 && c.length > 1) {
          const stat = styleStats.get(flag);
          if (
            stat?.conflicts ||
            (flag === "b" && !evidence.length && (stat?.matches ?? 0) < 2)
          )
            issues.push("Xác nhận phương án có định dạng nổi bật");
          evidence.push(ids.join(","));
        } else if (ids.length && ids.length < c.length)
          issues.push("Nhiều phương án có định dạng nổi bật");
      }
      if (new Set(evidence).size > 1) issues.push("Mâu thuẫn đáp án");
      else if (evidence.length) {
        question.correct = evidence[0].split(",").map(Number);
        if (question.correct.length > 1) question.type = "multiple";
      }
    } else if (type === "short") {
      question.accepted = d.keys[0]?.split(/\s+\|\s+/) ?? [];
      if (new Set(d.keys).size > 1) {
        question.accepted = [];
        issues.push("Mâu thuẫn đáp án ngắn");
      }
    } else {
      const rubric = d.criteria.split("\n").flatMap((r) => {
        const m = /^(.+?)\s*[:\t–-]\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ)?$/iu.exec(
          r,
        );
        return m
          ? [{ name: m[1], maxScore: Number(m[2].replace(",", ".")) }]
          : [];
      });
      question.essay = {
        reference: [d.reference, ...d.keys, d.criteria]
          .filter(Boolean)
          .join("\n"),
        instructions: "",
        rubric,
        strictness: "tiêu chuẩn",
        limit: 5000,
        ai: false,
      };
    }
    const missing =
      type === "boolean"
        ? states.length !== 4 || states.includes(null)
        : type === "short"
          ? !question.accepted?.length
          : type !== "essay" && !question.correct.length;
    if (missing) issues.push("Thiếu đáp án");
    if (question.correct.some((i) => i >= c.length)) {
      question.correct = [];
      issues.push("Nhãn đáp án vượt số phương án");
    }
    if (!question.points) issues.push("Thiếu điểm tối đa");
    if (type === "boolean" && c.length !== 4) issues.push("Cần đủ bốn mệnh đề");
    if (["single", "multiple"].includes(type) && c.length < 2)
      issues.push("Thiếu phương án");
    if (!question.text || c.some((o) => !o.text)) issues.push("Thiếu nội dung");
    const raw = JSON.stringify(question);
    if (raw.includes("$") && warnings.some((w) => w.includes("Công thức")))
      issues.push("Đối chiếu công thức");
    if (raw.includes("[[ảnh:") && warnings.some((w) => w.includes("MathType")))
      issues.push("Đối chiếu ảnh MathType");
    if (raw.includes("[Thiếu")) issues.push("Kiểm tra ảnh hoặc công thức");
    return {
      question,
      states,
      part: parts.indexOf(d.part),
      num: d.num,
      issues: [...new Set(issues)],
      confidence: {
        type: issues.some((i) => i.includes("loại")) ? "Thấp" : "Cao",
        content: d.text ? "Cao" : "Thấp",
        options: c.some((o) => !o.text) ? "Thấp" : "Cao",
        answer: missing ? "Thấp" : issues.length ? "Trung bình" : "Cao",
        points: d.points ? "Cao" : question.points ? "Trung bình" : "Thấp",
        formula: raw.includes("[Thiếu công thức]")
          ? "Thấp"
          : raw.includes("$")
            ? warnings.length
              ? "Trung bình"
              : "Cao"
            : "—",
        image: raw.includes("[Thiếu ảnh]")
          ? "Thấp"
          : raw.includes("[[ảnh:")
            ? "Cao"
            : "—",
        solution: d.explanation ? "Cao" : "—",
      },
    };
  });
  progress("Đang kiểm tra dữ liệu");
  for (const p of parts) {
    const range = /từ câu (\d+) đến câu (\d+)/iu.exec(p.title),
      count = drafts.filter((d) => d.part === p).length;
    if (range && count !== +range[2] - +range[1] + 1)
      warnings.push(
        "Phần " +
          p.key +
          " có " +
          count +
          " câu, hướng dẫn ghi từ câu " +
          range[1] +
          " đến câu " +
          range[2] +
          ".",
      );
  }
  const pre = intro.join("\n");
  const duration = Number(
    /(?:thời gian(?: làm bài)?|duration)\s*:?\s*(\d+)/iu.exec(pre)?.[1],
  );
  return {
    items,
    parts,
    warnings,
    source: doc.lines.map((l) => l.text).join("\n"),
    images: doc.imageCount,
    formulas: doc.lines.reduce(
      (n, l) => n + (l.text.match(/\$\$[^$]+\$\$|\$[^$\n]+\$/g)?.length ?? 0),
      0,
    ),
    title: intro.find(
      (t) => !/^(môn|lớp|khối|thời gian|hướng dẫn|mã đề)/iu.test(t),
    ),
    duration: duration > 0 && duration <= 1440 ? duration : undefined,
    subject: /môn(?: thi)?\s*:\s*([^\n]+)/iu.exec(pre)?.[1],
    gradeLevel: /(?:khối|lớp)\s*:?\s*(\d+)/iu.exec(pre)?.[1],
    instructions: intro
      .filter((s) => /^(hướng dẫn|thí sinh)/iu.test(s))
      .join("\n"),
  };
}
