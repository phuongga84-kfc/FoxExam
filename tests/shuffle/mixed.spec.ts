import { acceptLegal, consent } from "../../e2e/consent";
import { test, expect, chromium, type Page } from "@playwright/test";
import { writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { randomInt } from "node:crypto";
import assert from "node:assert/strict";
const dir = "reports/shuffle/";
let stamp = Date.now();
test.beforeEach(() => {
  stamp = Date.now();
});
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const input = [
  ...range(20).map(
    (i) =>
      "Câu " +
      (i + 1) +
      ". Tìm số " +
      (100 + i) +
      "\n" +
      range(4)
        .map(
          (j) =>
            (i % 4 === j ? "*" : "") +
            "ABCD"[j] +
            ". " +
            (100 + i + ((4 + j - (i % 4)) % 4)),
        )
        .join("\n"),
  ),
  ...range(5).map(
    (i) =>
      "Câu " +
      (21 + i) +
      ". Xét nhóm " +
      i +
      "\na) Một [Đúng]\nb) Hai [Sai]\nc) Ba [Đúng]\nd) Bốn [Sai]",
  ),
  ...range(5).map(
    (i) =>
      "Câu " + (26 + i) + ". Viết số " + (200 + i) + "\nĐáp án: " + (200 + i),
  ),
].join("\n\n");
async function login(p: Page, n: number) {
  const email = "mix" + stamp + "s" + n + "@example.test",
    password = "fox-test-password";
  const reg = await p.request.post("/api/auth/register", {
    data: {
      consent,
      email,
      password,
      confirmPassword: password,
      fullName: "Fox Test " + n,
      role: n ? "student" : "teacher",
    },
  });
  assert.equal(reg.status(), 201, await reg.text());
  await p.goto("/login");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await p.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(p).toHaveURL(/\/app$/);
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function read(p: Page) {
  const cards = p.locator(".exam-question");
  await expect(cards).toHaveCount(30);
  return cards.evaluateAll((els) =>
    els.map((el) => ({
      number: el.querySelector("header strong")!.textContent,
      text: el.querySelector("h2[id]")!.textContent!.trim(),
      letters: [...el.querySelectorAll(".exam-letter")]
        .map((e) => e.textContent)
        .join(""),
      options: [
        ...el.querySelectorAll(
          ".exam-option span:nth-child(3),.truth-row strong",
        ),
      ].map((e) => e.textContent!.trim().replace(/^[a-d]\)\s*/, "")),
    })),
  );
}
async function publish(page: Page, practice = false, mixQ = true, mixA = true) {
  mkdirSync(dir, { recursive: true });
  await login(page, 0);
  await page.goto("/app/exams/new");
  await page.getByLabel("Văn bản đề thi").fill(input);
  await button(page, "Tiếp tục").click();
  await page.getByLabel("Tên đề thi").fill("Fox Shuffle " + stamp);
  await button(page, "Tiếp tục").click();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  if (practice)
    await page.locator("select[name=mode]").selectOption("practice");
  await page.locator("[name=shuffleQuestions]").setChecked(mixQ);
  await page.locator("[name=shuffleAnswers]").setChecked(mixA);
  await expect(
    page.getByText("Không giới hạn lượt làm bài", { exact: true }),
  ).toBeVisible();
  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/exams") && r.request().method() === "POST",
    { timeout: 15000 },
  );
  await button(page, "Lưu bản nháp").click();
  const exam = await (await created).json();
  assert.equal(exam.settings.attemptLimit, 0);
  assert.equal(exam.settings.shuffleQuestions, mixQ);
  assert.equal(exam.settings.shuffleAnswers, mixA);
  assert.equal(exam.questions.length, 30);
  await button(page, "Xuất bản").click();
  await button(page, "Xác nhận").click();
  const join = (await page
    .getByRole("link", { name: "Liên kết tham gia" })
    .getAttribute("href"))!;
  return { join, exam };
}
test("mixed 5 x 20 + guest", async ({ page, browser, baseURL }) => {
  const { join, exam } = await publish(page);
  console.log(join);
  writeFileSync(dir + "source.json", JSON.stringify({ join, exam }, null, 2));
  writeFileSync(dir + "orders.jsonl", "");
  const source = new Map<string, any>(
    exam.questions.map((q: any) => [q.questionId, q]),
  );
  assert.equal(source.size, 30);
  const attempts = new Set();
  async function student(n: number) {
    const own =
      n === 1 ? await chromium.launch({ channel: "chrome" }) : browser;
    let p = await own.newPage({ baseURL });
    function monitor() {
      p.on("response", (r) => {
        if (r.url().includes("/api/") && r.status() >= 400)
          appendFileSync(
            dir + "api-errors.jsonl",
            JSON.stringify({
              n,
              status: r.status(),
              path: new URL(r.url()).pathname,
            }) + "\n",
          );
      });
    }
    monitor();
    if (n) await login(p, n);
    await p.goto(join);
    if (!n) await p.getByLabel("Tên hiển thị").fill("Guest Test");
    let prev: any[] = [];
    for (const i of range(n ? 20 : 2)) {
      const load = p.waitForResponse(
        (r) => /\/api\/attempts\/[^/?]+$/.test(r.url()) && r.status() === 200,
        { timeout: 20000 },
      );
      if (!n) await acceptLegal(p);
      await button(p, "Bắt đầu làm bài").click();
      const run = await (await load).json(),
        qs: any[] = run.questions;
      assert.ok(!attempts.has(run._id));
      attempts.add(run._id);
      const dom = await read(p);
      const ids = qs.map((q) => q.questionId);
      assert.equal(new Set(ids).size, 30);
      if (i)
        assert.notDeepEqual(
          ids,
          prev.map((q) => q.questionId),
        );
      const mode = ["correct", "wrong", "random", "skip", "change"][i % 5];
      let earned = 0,
        total = 0;
      const choices = qs.map((q, k) => {
        const src = source.get(q.questionId);
        assert.ok(src);
        for (const key of [
          "correct",
          "correctIds",
          "grading",
          "accepted",
          "check",
          "explanation",
        ])
          assert.ok(!(key in q));
        assert.equal(q.type, k < 20 ? "single" : k < 25 ? "boolean" : "short");
        assert.equal(q.text, src.text);
        assert.deepEqual([...q.optionIds].sort(), [...src.optionIds].sort());
        assert.equal(new Set(q.optionIds).size, src.options.length);
        assert.deepEqual(dom[k], {
          text: src.text,
          letters: k < 20 ? "ABCD" : "",
          number: "Câu " + String(k + 1).padStart(2, "0"),
          options: q.optionIds.map(
            (id: string) => src.options[src.optionIds.indexOf(id)],
          ),
        });
        if (k >= 20) assert.deepEqual(q.optionIds, src.optionIds);
        else if (i)
          assert.notDeepEqual(
            q.optionIds,
            prev.find((a) => a.questionId === q.questionId).optionIds,
          );
        total += q.points;
        if (mode === "skip") return null;
        const choose = (key: number, size: number) =>
          mode === "random"
            ? randomInt(size)
            : mode === "wrong"
              ? (key + 1) % size
              : key;
        if (k < 20) {
          const key = dom[k].options.indexOf(src.options[src.correct[0]]),
            a = choose(key, 4);
          if (a === key) earned += q.points;
          return a;
        }
        if (k < 25) {
          let hits = 0;
          const a = range(4).map((j) => {
            const key = j % 2,
              v = choose(key, 2);
            if (v === key) hits++;
            return v;
          });
          earned += q.points * (src.scale ?? [0, 0.1, 0.25, 0.5, 1])[hits];
          return a;
        }
        const ok = choose(0, 2) === 0;
        if (ok) earned += q.points;
        return ok ? src.accepted[0] : "999";
      });
      const cards = p.locator(".exam-question");
      if (n === 1 && !i) {
        const first = cards.first().locator(".exam-option").first();
        const top = (await first.boundingBox())!.y;
        const clock = await p.getByRole("timer").innerText();
        await first.click();
        expect(Math.abs((await first.boundingBox())!.y - top)).toBeLessThan(3);
        await expect(p.getByText("Đã đồng bộ")).toBeVisible();
        await p.context().setOffline(true);
        await cards.first().locator(".exam-option").nth(1).click();
        await expect(
          p.getByText(/Mất kết nối|ngoại tuyến|mất mạng/i),
        ).toBeVisible();
        await p.context().setOffline(false);
        await expect(p.getByText("Đã đồng bộ")).toBeVisible();
        await button(p, "Câu tiếp theo").click();
        await button(p, "Câu trước").click();
        assert.deepEqual(await read(p), dom);
        await expect(p.getByRole("timer")).not.toHaveText(clock);
        for (const width of [1366, 768, 360, 390, 430]) {
          await p.setViewportSize({ width, height: 844 });
          assert.deepEqual(await read(p), dom);
          assert.ok(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          await p.screenshot({ path: dir + width + ".png" });
        }
        await p.reload();
        assert.deepEqual(await read(p), dom);
        await expect(cards.first().getByRole("radio").nth(1)).toBeChecked();
        const url = p.url(),
          storageState = await p.context().storageState();
        await own.close();
        p = await browser.newPage({ baseURL, storageState });
        monitor();
        await p.goto(url);
        assert.deepEqual(await read(p), dom);
        await expect(
          p.locator(".exam-question").first().getByRole("radio").nth(1),
        ).toBeChecked();
      }
      await p.locator(".exam-question").evaluateAll(
        async (els, opts) => {
          for (const [j, el] of els.entries()) {
            const a = opts.choices[j];
            if (a == null) continue;
            if (j < 20) {
              const buttons = el.querySelectorAll<HTMLElement>(".exam-option");
              if (opts.change) buttons[(a + 1) % 4].click();
              buttons[a].click();
            } else if (j < 25) {
              for (const [t, v] of a.entries()) {
                el.querySelectorAll<HTMLButtonElement>(".truth-row button")[
                  2 * t + v
                ].click();
                await new Promise((resolve) => setTimeout(resolve, 0));
              }
            } else {
              const field = el.querySelector("input")!;
              Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                "value",
              )!.set!.call(field, a);
              field.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
        },
        { choices, change: mode === "change" },
      );
      await expect(p.locator(".exam-info")).toContainText(
        (mode === "skip" ? 0 : 30) + "/30",
      );
      await button(p, "Nộp bài").click();
      const result = p.waitForResponse(
        (r) => r.url().endsWith("/" + run._id + "/result"),
        { timeout: 20000 },
      );
      await p
        .getByRole("dialog")
        .getByRole("button", { name: "Xác nhận" })
        .click();
      const res = await (await result).json();
      await expect(p.locator(".result-summary")).toBeVisible();
      const expected = Math.round((100 * exam.maxScore * earned) / total) / 100;
      appendFileSync(
        dir + "orders.jsonl",
        JSON.stringify({
          n,
          i,
          id: run._id,
          mode,
          expected,
          score: res.score,
          used: res.attemptsUsed,
          choices,
          order: qs.map((q) => [q.questionId, ...q.optionIds]),
        }) + "\n",
      );
      assert.equal(res.score, expected);
      assert.equal(res.attemptsUsed, i + 1);
      assert.equal(res.canStart, true);
      prev = qs;
      console.log(n, i + 1, mode, res.score);
      if (i < (n ? 19 : 1))
        await p.getByRole("link", { name: "Làm lại đề", exact: true }).click();
    }
    await p.close();
  }
  await Promise.all([1, 2, 3].map(student));
  await Promise.all([4, 5, 0].map(student));
  assert.equal(attempts.size, 102);
});
for (const [mixQ, mixA] of [
  [false, false],
  [false, true],
  [true, false],
]) {
  test("UI flags " + mixQ + " " + mixA, async ({ page, browser, baseURL }) => {
    const { join, exam } = await publish(page, false, mixQ, mixA);
    const p = await browser.newPage({ baseURL });
    let prev: any[] = [];
    for (const i of range(2)) {
      await p.goto(join);
      if (!i) await p.getByLabel("Tên hiển thị").fill("Guest Config");
      const load = p.waitForResponse(
        (r) => /\/api\/attempts\/[^/?]+$/.test(r.url()) && r.ok(),
      );
      await acceptLegal(p);
      await button(p, "Bắt đầu làm bài").click();
      const run = await (await load).json(),
        dom = await read(p);
      const ids = (q: any[]) => q.map((v) => v.questionId);
      if (!mixQ) assert.deepEqual(ids(run.questions), ids(exam.questions));
      else if (i) assert.notDeepEqual(ids(run.questions), ids(prev));
      run.questions.forEach((q: any, k: number) => {
        const src = exam.questions.find(
          (v: any) => v.questionId === q.questionId,
        );
        assert.equal(dom[k].text, src.text);
        assert.deepEqual(
          dom[k].options,
          q.optionIds.map(
            (id: string) => src.options[src.optionIds.indexOf(id)],
          ),
        );
        if (!mixA || k >= 20) assert.deepEqual(q.optionIds, src.optionIds);
        else if (i)
          assert.notDeepEqual(
            q.optionIds,
            prev.find((v) => v.questionId === q.questionId).optionIds,
          );
      });
      prev = run.questions;
      await button(p, "Nộp bài").click();
      await p
        .getByRole("dialog")
        .getByRole("button", { name: "Xác nhận" })
        .click();
      await expect(p.locator(".result-summary")).toBeVisible();
      writeFileSync(
        dir + "config-" + Number(mixQ) + Number(mixA) + "-" + i + ".json",
        JSON.stringify({ id: run._id, questions: prev }),
      );
    }
    await p.close();
  });
}
test("practice student and guest twice", async ({ page, browser, baseURL }) => {
  const { join, exam } = await publish(page, true);
  writeFileSync(dir + "practice-source.json", JSON.stringify(exam));
  await Promise.all(
    [0, 1].map(async (n) => {
      const p = await browser.newPage({
        baseURL,
        viewport: { width: n ? 1366 : 390, height: 844 },
      });
      if (n) await login(p, n);
      let prev: any[] = [];
      for (const i of range(2)) {
        await p.goto(join);
        if (!n && !i) await p.getByLabel("Tên hiển thị").fill("Guest Practice");
        const load = () =>
          p.waitForResponse(
            (r) => /\/api\/attempts\/[^/?]+$/.test(r.url()) && r.ok(),
            { timeout: 15000 },
          );
        const pending = load();
        if (!n) await acceptLegal(p);
        await button(p, "Bắt đầu làm bài").click();
        const run = await (await pending).json(),
          qs: any[] = run.questions;
        assert.equal(run.practice, true);
        assert.equal(new Set(qs.map((q) => q.questionId)).size, 30);
        if (i)
          assert.notDeepEqual(
            qs.map((q) => q.questionId),
            prev.map((q) => q.questionId),
          );
        let total = 0;
        for (const [k, q] of qs.entries()) {
          const card = p.locator(".practice-body .exam-question");
          await expect(card.locator("h2")).toHaveText(q.text);
          const src = exam.questions.find(
            (v: any) => v.questionId === q.questionId,
          );
          assert.equal(q.text, src.text);
          total += q.points;
          const displayed = await card
            .locator(".exam-option span:nth-child(3),.truth-row strong")
            .allTextContents();
          assert.deepEqual(
            displayed.map((t) => t.trim().replace(/^[a-d]\)\s*/, "")),
            q.optionIds.map(
              (id: string) => src.options[src.optionIds.indexOf(id)],
            ),
          );
          if (k >= 20) assert.deepEqual(q.optionIds, src.optionIds);
          else if (i)
            assert.notDeepEqual(
              q.optionIds,
              prev.find((v) => v.questionId === q.questionId).optionIds,
            );
          if (k < 20) {
            const key = q.options.indexOf(src.options[src.correct[0]]);
            if (!k && !i) {
              await card
                .locator(".exam-option")
                .nth((key + 1) % 4)
                .click();
              await button(p, "Kiểm tra").click();
              await expect(p.locator(".response h2")).toHaveText(
                "Chưa chính xác",
              );
              await p.screenshot({ path: dir + "practice-" + n + ".png" });
              await button(p, "Thử lại").click();
            }
            await card.locator(".exam-option").nth(key).click();
          } else if (k < 25) {
            for (const j of range(4))
              await card
                .locator(".truth-row button")
                .nth(2 * j + (j % 2))
                .click();
          } else await card.getByLabel("Trả lời ngắn").fill(src.accepted[0]);
          await button(p, "Kiểm tra").click();
          await expect(p.locator(".response h2")).toHaveText("Chính xác!");
          if (k === 1 && !i) {
            const state = load();
            await p.reload();
            assert.deepEqual((await (await state).json()).questions, qs);
            await expect(p.locator(".response h2")).toHaveText("Chính xác!");
            await expect(card.locator("h2")).toHaveText(q.text);
          }
          if (k < 29) await button(p, "Câu tiếp theo").click();
        }
        const result = p.waitForResponse(
          (r) => r.url().endsWith("/" + run._id + "/result"),
          { timeout: 20000 },
        );
        await button(p, "Hoàn thành").click();
        const res = await (await result).json();
        const expected =
          Math.round(
            (100 * exam.maxScore * (total - (i ? 0 : qs[0].points))) / total,
          ) / 100;
        writeFileSync(
          dir + "practice-" + n + "-" + i + ".json",
          JSON.stringify({
            id: run._id,
            questions: qs,
            expected,
            score: res.score,
          }),
        );
        assert.equal(res.score, expected);
        await expect(p.locator(".result-summary")).toBeVisible();
        prev = qs;
      }
      await p.close();
    }),
  );
});

