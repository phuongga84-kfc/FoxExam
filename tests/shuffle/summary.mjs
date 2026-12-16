import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const dir = "reports/shuffle/";
const read = (name) => JSON.parse(readFileSync(dir + name, "utf8"));
const { exam } = read("source.json");
const rows = readFileSync(dir + "orders.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s))
  .sort((a, b) => a.n - b.n || a.i - b.i);
assert.equal(rows.length, 102);
assert.equal(new Set(rows.map((x) => x.id)).size, 102);
for (let n = 0; n <= 5; n++)
  assert.deepEqual(
    rows.filter((r) => r.n === n).map((r) => r.i),
    Array.from({ length: n ? 20 : 2 }, (_, i) => i),
  );
const order = (questions, items) =>
  items
    .map(([id, ...opts]) => {
      const n = questions.findIndex((q) => q.questionId === id);
      assert.ok(n >= 0);
      for (const id of opts) assert.ok(questions[n].optionIds.includes(id));
      return (
        n +
        1 +
        " " +
        opts.map((k) => "ABCD"[questions[n].optionIds.indexOf(k)]).join("")
      );
    })
    .join(" · ");
const lines = [
  "# Nhật ký thi và luyện tập",
  "",
  "Số là vị trí trong đề gốc, chữ là vị trí gốc của từng lựa chọn theo thứ tự hiển thị. HS0 là khách. Hai chế độ có đề gốc riêng.",
  "",
  "| Người | Lượt | Kịch bản | Điểm dự kiến / thực tế | Thứ tự |",
  "|---|---:|---|---|---|",
];
const seen = new Set(),
  full = new Set(),
  last = new Map(),
  scores = {};
let adjacent = 0;
for (const r of rows) {
  const key = r.order.map((x) => x[0]).join(",");
  assert.equal(r.score, r.expected);
  assert.equal(r.used, r.i + 1);
  if (r.n) {
    seen.add(key);
    full.add(JSON.stringify(r.order));
    if (last.get(r.n) === key) adjacent++;
    last.set(r.n, key);
    (scores[r.mode] ??= []).push(r.score);
  }
  lines.push(
    "| HS" +
      r.n +
      " | " +
      r.used +
      " | " +
      r.mode +
      " | " +
      r.expected +
      " / " +
      r.score +
      " | " +
      order(exam.questions, r.order) +
      " |",
  );
}
const practice = read("practice-source.json");
for (const n of [0, 1])
  for (const i of [0, 1]) {
    const r = read("practice-" + n + "-" + i + ".json");
    assert.equal(r.expected, r.score);
    lines.push(
      "| HS" +
        n +
        " | " +
        (i + 1) +
        " | Luyện tập | " +
        r.expected +
        " / " +
        r.score +
        " | " +
        order(
          practice.questions,
          r.questions.map((q) => [q.questionId, ...q.optionIds]),
        ) +
        " |",
    );
  }
writeFileSync(dir + "orders.md", lines.join("\n") + "\n");
console.log({
  uniqueQuestions: seen.size,
  uniquePapers: full.size,
  adjacent,
  scores,
});
console.log(lines[9], lines[10]);
