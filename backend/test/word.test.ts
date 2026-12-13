import test from "node:test";
import assert from "node:assert/strict";
import Zip from "jszip";
import sharp from "sharp";
import fs from "node:fs/promises";
import { extract } from "../src/word/extract.js";
import { recognize } from "../src/word/recognize.js";
import { question } from "../src/validators/domain.js";
const dir = new URL("../../examples/word/", import.meta.url);
const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const run = (s: string, props = "") =>
  "<w:r><w:rPr>" +
  props +
  '</w:rPr><w:t xml:space="preserve">' +
  s +
  "</w:t></w:r>";
const p = (s: string, props = "") => "<w:p>" + run(s, props) + "</w:p>";
const tbl = (rows: string[][]) =>
  "<w:tbl>" +
  rows
    .map(
      (row) =>
        "<w:tr>" +
        row.map((c) => "<w:tc>" + p(c) + "</w:tc>").join("") +
        "</w:tr>",
    )
    .join("") +
  "</w:tbl>";
const img =
  '<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="1428750" cy="571500"/><wp:docPr id="1" name="Số học"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="i.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="pic"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1428750" cy="571500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
const eq =
  "<m:oMath><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f></m:oMath>";
const num = (id: number, s: string) =>
  '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="' +
  id +
  '"/></w:numPr></w:pPr>' +
  run(s) +
  "</w:p>";
const mc = ["A. Hai", "B. Ba", "C. Bốn", "D. Năm"],
  tf = ["a) Một", "b) Hai", "c) Ba", "d) Bốn"],
  stem = "Câu 1. Số chẵn nhỏ nhất?",
  ans = "Đáp án: A",
  t = "Câu 2. Xét nhận định",
  key = "Đáp án: ĐSĐS";
type Expected = {
  text: string;
  type: string;
  answer: string;
  part: number;
  image?: string;
  formula?: string;
  table?: string;
  material?: string;
  warning?: string;
};
const a: Expected = {
    text: "Số chẵn nhỏ nhất?",
    type: "single",
    answer: "0",
    part: 0,
  },
  b: Expected = {
    text: "Xét nhận định",
    type: "boolean",
    answer: "1010",
    part: 0,
  };
const cases: { name: string; lines: string[]; expected: Expected[] }[] = [];
function add(name: string, lines: string[], ...expected: Expected[]) {
  cases.push({ name, lines, expected });
}
add("choice", [stem, ...mc, ans], a);
for (const [name, props] of Object.entries({
  bold: "<w:b/>",
  underline: '<w:u w:val="single"/>',
  color: '<w:color w:val="FF0000"/>',
  highlight: '<w:highlight w:val="yellow"/>',
  inherited: '<w:rStyle w:val="Right"/>',
}))
  add(name, [stem, p(mc[0], props), ...mc.slice(1)], a);
for (const [i, v] of [
  "ĐSĐS",
  "Đ – S – Đ – S",
  "a) Đúng; b) Sai; c) Đúng; d) Sai.",
  "a) True; b) False; c) True; d) False.",
  "a) Đ; b) S; c) Đ; d) S.",
].entries())
  add("truth-" + i, [t, ...tf, "Đáp án: " + v], b);
add(
  "inline-truth",
  [t, ...tf.map((x, i) => x + (i % 2 ? " [Sai]" : " [Đúng]"))],
  b,
);
add("packed", [stem, mc.join(" "), ans, t, tf.join(" "), key], a, b);
add("choices-table", [stem, tbl([mc]), ans], a);
add(
  "truth-table",
  [
    t,
    ...tf,
    "Đáp án",
    tbl([
      ["Câu", "2"],
      ["Đáp án", "ĐSĐS"],
    ]),
  ],
  b,
);
add(
  "table-key",
  [
    stem,
    ...mc,
    t,
    ...tf,
    tbl([
      ["Câu", "1", "2"],
      ["Đáp án", "A", "ĐSĐS"],
    ]),
  ],
  a,
  b,
);
add("list-key", [stem, ...mc, t, ...tf, "1.A 2.ĐSĐS"], a, b);
add(
  "numbering",
  [
    num(1, a.text),
    ...mc.map((o) => num(2, o.slice(3))),
    ans,
    num(1, b.text),
    ...tf.map((o) => num(3, o.slice(3))),
    key,
  ],
  a,
  b,
);
add("short", ["Câu số 1: Độ dài", "Đáp số: -2,50 cm"], {
  text: "Độ dài",
  type: "short",
  answer: "-2,50 cm",
  part: 0,
});
const essay = [
  "Phần IV. Tự luận",
  "Câu 1. (2 điểm) Giải thích",
  ...tf,
  "Đáp án tham khảo: Lập luận",
  "Thang điểm: Lý do: 2 điểm",
];
const e = {
  text: "Giải thích\n" + tf.join("\n"),
  answer: "Lập luận\nLý do: 2 điểm",
  type: "essay",
  part: 0,
};
add("essay", essay, e);
add(
  "mixed",
  [
    "Phần I. Trắc nghiệm",
    stem,
    ...mc,
    ans,
    "Phần II. Đúng/sai",
    t.replace("2", "1"),
    ...tf,
    key,
    "Phần III. Trả lời ngắn",
    "1) Một nửa",
    "Đáp án: 1/2",
    ...essay,
  ],
  a,
  { ...b, part: 1 },
  { text: "Một nửa", type: "short", answer: "1/2", part: 2 },
  { ...e, part: 3 },
);
add(
  "scoped",
  [
    "Phần I. Trắc nghiệm",
    stem,
    ...mc,
    "Phần II. Đúng/sai",
    t.replace("2", "1"),
    ...tf,
    "Đáp án",
    "Phần I.",
    "Câu 1: A",
    "Phần II.",
    "Câu 1: ĐSĐS",
  ],
  a,
  { ...b, part: 1 },
);
add("missing", [stem, ...mc], { ...a, answer: "", warning: "Thiếu đáp án" });
add("unknown", [t, ...tf], { ...b, answer: "????", warning: "Thiếu đáp án" });
add("conflict", [stem, "*A. Hai", ...mc.slice(1), "Đáp án", "1.B"], {
  ...a,
  answer: "",
  warning: "Mâu thuẫn đáp án",
});
add("image", ["<w:p>" + run(stem) + img + "</w:p>", ...mc, ans], {
  ...a,
  text: a.text + "IMG",
  image: "text",
});
add("formula", ["<w:p>" + run(stem) + eq + "</w:p>", ...mc, ans], {
  ...a,
  text: a.text + "$\\frac{1}{2}$",
  formula: "text",
});
add(
  "data",
  [
    stem,
    tbl([
      ["X", "Y"],
      ["1", "2"],
    ]),
    ...mc,
    ans,
  ],
  { ...a, table: "text" },
);
add(
  "shared",
  ["Đọc đoạn sau", "Tư liệu", stem, ...mc, ans, t, ...tf, key],
  { ...a, material: "Đọc đoạn sau\nTư liệu" },
  { ...b, material: "Đọc đoạn sau\nTư liệu" },
);
add("lower", ["Phần I. Trắc nghiệm", stem, ...tf, ans], {
  ...a,
  warning: "Kiểm tra loại câu",
});
add("english", ["Question 1. " + a.text, "+A: Hai B: Ba", "Answer: A"], a);
add("solution", ["1) " + a.text, ...mc, "Lời giải: Chọn A."], a);
add("multiline", [stem, mc[0], "Tiếp dòng", ...mc.slice(1), ans], a);
add(
  "large",
  Array.from({ length: 300 }, (_, i) => [
    "Câu " + (i + 1) + ". Bài " + i,
    ...mc,
    ans,
  ]).flat(),
  ...Array.from({ length: 300 }, (_, i) => ({ ...a, text: "Bài " + i })),
);
add(
  "journey",
  [
    "Đề kiểm tra số học",
    "Môn: Toán",
    "Lớp 10",
    "Thời gian: 20 phút",
    "Phần I. Trắc nghiệm",
    "<w:p>" + run(stem) + eq + img + "</w:p>",
    ...mc,
    "Phần II. Đúng/sai",
    t,
    ...tf,
    key,
    "Phần III. Trả lời ngắn",
    "Câu 1. Một nửa",
    "Đáp án: 1/2",
  ],
  {
    ...a,
    text: a.text + "$\\frac{1}{2}$IMG",
    answer: "",
    image: "text",
    formula: "text",
    warning: "Thiếu đáp án",
  },
  { ...b, part: 1 },
  { text: "Một nửa", type: "short", answer: "1/2", part: 2 },
);
add(
  "bare-key",
  [
    stem,
    ...mc,
    t,
    ...tf,
    tbl([
      ["1", "2"],
      ["A", "ĐSĐS"],
    ]),
  ],
  a,
  b,
);
add("keys-lines", [stem, ...mc, t, ...tf, "Câu 1: A", "Câu 2: ĐSĐS"], a, b);
add(
  "image-option",
  [stem, "<w:p>" + run("A. ") + img + "</w:p>", ...mc.slice(1), ans],
  { ...a, image: "options" },
);
add(
  "image-solution",
  [stem, ...mc, ans, "<w:p>" + run("Lời giải: ") + img + "</w:p>"],
  { ...a, image: "explanation" },
);
add(
  "styled-row",
  [
    stem,
    "<w:p>" + run("A.", "<w:b/>") + run(" Hai B. Ba C. Bốn D. Năm") + "</w:p>",
  ],
  a,
);
add("missing-points", ["Phần I. Tự luận", "Câu 1. Phân tích đoạn văn."], {
  text: "Phân tích đoạn văn.",
  type: "essay",
  answer: "",
  part: 0,
  warning: "Thiếu điểm tối đa",
});
add(
  "truth-style",
  [
    t,
    ...tf.map(
      (o, i) =>
        "<w:p>" +
        run(o + " ") +
        run("Đúng", i % 2 ? "" : "<w:b/>") +
        run(" / ") +
        run("Sai", i % 2 ? "<w:b/>" : "") +
        "</w:p>",
    ),
  ],
  b,
);
add(
  "split-cells",
  [
    stem,
    tbl([
      ["A.", "Hai", "B.", "Ba"],
      ["C.", "Bốn", "D.", "Năm"],
    ]),
    ans,
  ],
  a,
);
add("broken", []);
add("unsupported", []);
async function make(name: string, lines: string[]) {
  if (name === "broken") return Buffer.from("PK\x03\x04bad");
  const z = new Zip();
  z.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>',
  );
  const rel = (s: string) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    s +
    "</Relationships>";
  z.file(
    "_rels/.rels",
    rel(
      '<Relationship Id="doc" Type="' +
        r +
        '/officeDocument" Target="word/document.xml"/>',
    ),
  );
  if (name === "unsupported") return z.generateAsync({ type: "nodebuffer" });
  z.file(
    "word/document.xml",
    '<w:document xmlns:w="' +
      w +
      '" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="' +
      r +
      '" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><w:body>' +
      lines.map((l) => (l.startsWith("<") ? l : p(l))).join("") +
      "</w:body></w:document>",
  );
  z.file(
    "word/styles.xml",
    '<w:styles xmlns:w="' +
      w +
      '"><w:style w:type="character" w:styleId="Base"><w:rPr><w:u w:val="single"/></w:rPr></w:style><w:style w:type="character" w:styleId="Right"><w:basedOn w:val="Base"/></w:style></w:styles>',
  );
  z.file(
    "word/numbering.xml",
    '<w:numbering xmlns:w="' +
      w +
      '">' +
      ["decimal", "upperLetter", "lowerLetter"]
        .map(
          (fmt, i) =>
            '<w:abstractNum w:abstractNumId="' +
            i +
            '"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="' +
            fmt +
            '"/><w:lvlText w:val="%1' +
            (i === 2 ? ")" : ".") +
            '"/></w:lvl></w:abstractNum>',
        )
        .join("") +
      [0, 1, 2]
        .map(
          (i) =>
            '<w:num w:numId="' +
            (i + 1) +
            '"><w:abstractNumId w:val="' +
            i +
            '"/></w:num>',
        )
        .join("") +
      "</w:numbering>",
  );
  const picture = lines.join("").includes(img);
  if (picture)
    z.file(
      "word/media/i.png",
      await sharp(
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="60"><rect width="150" height="60" rx="8" fill="#eff5ff"/><circle cx="45" cy="30" r="20" fill="#2462df"/><circle cx="105" cy="30" r="20" fill="#2462df"/></svg>',
        ),
      )
        .png()
        .toBuffer(),
    );
  z.file(
    "word/_rels/document.xml.rels",
    rel(
      ["styles", "numbering"]
        .map(
          (n) =>
            '<Relationship Id="' +
            n +
            '" Type="' +
            r +
            "/" +
            n +
            '" Target="' +
            n +
            '.xml"/>',
        )
        .join("") +
        (picture
          ? '<Relationship Id="pic" Type="' +
            r +
            '/image" Target="media/i.png"/>'
          : ""),
    ),
  );
  return z.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
test("Word recognition corpus", async () => {
  await fs.mkdir(dir, { recursive: true });
  const stats = {
    expected: 0,
    detected: 0,
    matched: 0,
    type: 0,
    answer: 0,
    part: 0,
    image: 0,
    formula: 0,
    table: 0,
    material: 0,
  };
  const errors: string[] = [];
  for (const { name, lines, expected } of cases) {
    const bytes = await make(name, lines);
    if (process.env.GENERATE_WORD) {
      await fs.writeFile(new URL(name + ".docx", dir), bytes);
      await fs.writeFile(
        new URL(name + ".json", dir),
        JSON.stringify(expected, null, 2),
      );
    }
    const start = performance.now(),
      noop = () => {};
    if (!expected.length) {
      await assert.rejects(extract(bytes, noop));
      continue;
    }
    const doc = await extract(bytes, noop),
      result = recognize(doc, noop);
    if (name === "large")
      console.log("300 questions ms", performance.now() - start);
    stats.expected += expected.length;
    stats.detected += result.items.length;
    try {
      assert.equal(result.items.length, expected.length);
      for (const [i, x] of expected.entries()) {
        const { question: q, part, states, issues } = result.items[i];
        assert.equal(
          q.text.replace(/\[\[ảnh:.*?\]\]/g, "IMG").split("\n⟪")[0],
          x.text,
        );
        stats.matched++;
        assert.equal(q.type, x.type);
        stats.type++;
        assert.equal(part, x.part);
        stats.part++;
        assert.equal(
          q.type === "boolean"
            ? states.map((v) => (v === null ? "?" : Number(v))).join("")
            : (q.essay?.reference ??
                q.accepted?.join("|") ??
                q.correct.join(",")),
          x.answer,
        );
        stats.answer++;
        if (x.warning) assert.ok(issues.includes(x.warning));
        else question.parse(q);
        if (x.image) {
          assert.ok(
            JSON.stringify(q[x.image as keyof typeof q]).includes(
              Object.keys(doc.assets)[0],
            ),
          );
          stats.image++;
        }
        if (x.formula) {
          assert.ok(q.text.includes("\\frac{1}{2}"));
          stats.formula++;
        }
        if (x.table) {
          assert.ok(q.text.includes("⟪h⟫") && q.text.includes("⟪ô⟫"));
          stats.table++;
        }
        if (x.material) {
          assert.equal(result.parts[part].material, x.material);
          stats.material++;
        }
        if (name === "split-cells")
          assert.deepEqual(q.options, ["Hai", "Ba", "Bốn", "Năm"]);
        if (name === "truth-style")
          assert.deepEqual(q.options, ["Một", "Hai", "Ba", "Bốn"]);
        if (name === "multiline") assert.equal(q.options[0], "Hai\nTiếp dòng");
      }
    } catch (err) {
      errors.push(name + " " + String(err));
    }
  }
  console.log(stats, cases.length);
  assert.deepEqual(errors, []);
});
test("Word · refuse unsupported XML declarations and unsafe package paths", async () => {
  for (const [path, xml] of [
    ["word/document.xml", "<!DOCTYPE document><document><body/></document>"],
    ["../word/document.xml", "<document><body/></document>"],
  ]) {
    const zip = new Zip();
    zip.file(path, xml);
    const bytes = await zip.generateAsync({ type: "nodebuffer" });
    await assert.rejects(extract(bytes, () => {}));
  }
});
test("Word · no cross-part guessing for unscoped key", async () => {
  const bytes = await make("ambiguous", [
    "Phần I. Trắc nghiệm",
    stem,
    ...mc,
    "Phần II. Trắc nghiệm",
    stem,
    ...mc,
    "Đáp án",
    "1.A",
  ]);
  const doc = await extract(bytes, () => {});
  const result = recognize(doc, () => {});
  assert.equal(result.items.length, 2);
  assert.ok(result.warnings.length);
  for (const row of result.items) assert.deepEqual(row.question.correct, []);
});
test("Word · nested radicals and powers, external images, unsupported object", async () => {
  const xml =
    "<w:p>" +
    run(stem) +
    '<m:oMath><m:rad><m:e><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup></m:e></m:rad></m:oMath><w:r><w:object/><a:blip r:link="remote"/></w:r></w:p>';
  const doc = await extract(await make("radical", [xml, ...mc, ans]), () => {});
  assert.ok(doc.lines[0].text.includes("$\\sqrt{{x}^{2}}$"));
  assert.ok(doc.lines[0].text.includes("[Thiếu ảnh]"));
  assert.ok(doc.lines[0].text.includes("[Thiếu công thức]"));
  assert.equal(Object.keys(doc.assets).length, 0);
});
