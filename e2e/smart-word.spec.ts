import { consent } from "./consent";
import { test, expect, type Page } from "@playwright/test";
async function login(p: Page, role: string, i: number) {
  const email = role + i + "-smart@example.test",
    password = "fox-test-password";
  const r = await p.request.post("/api/auth/register", {
    data: {
      consent,
      role,
      email,
      password,
      confirmPassword: password,
      fullName: "Fox Word " + role + " " + i,
    },
  });
  expect([201, 409]).toContain(r.status());
  const result = await p.request.post("/api/auth/login", {
    data: { email, password },
  });
  return { Authorization: "Bearer " + (await result.json()).accessToken };
}
test("Smart Word · teacher review and ten graded submissions", async ({
  browser,
  page,
  baseURL,
}) => {
  test.setTimeout(240000);
  const accounts = [];
  for (let i = 0; i < 5; i++) {
    const student = await browser.newPage({ baseURL });
    accounts.push({ student, headers: await login(student, "student", i) });
  }
  const other = await browser.newPage({ baseURL });
  const teachers = [
    { p: page, headers: await login(page, "teacher", 1) },
    { p: other, headers: await login(other, "teacher", 2) },
  ];
  for (const [i, { p, headers }] of teachers.entries()) {
    await p.goto("/app/exams");
    await p.getByRole("link", { name: "Tạo bộ câu hỏi" }).first().click();
    const poll = p.waitForRequest(
      (r) => r.url().includes("/word-imports/") && r.method() === "GET",
    );
    const start = p.waitForResponse(
      (r) =>
        r.url().includes("word-imports?") && r.request().method() === "POST",
    );
    await p
      .locator('input[accept*=".docx"]')
      .setInputFiles("examples/word/journey.docx");
    const job = await start;
    expect(job.status()).toBe(202);
    const id = (await poll).url().split("/").pop();
    expect(
      (
        await p.request.get("/api/word-imports/" + id, {
          headers: teachers[1 - i].headers,
        })
      ).status(),
    ).toBe(404);
    const dialog = p.locator(".word-import");
    await expect(dialog.getByText(/Hoàn tất/)).toBeVisible();
    await expect(dialog.locator(".katex")).toBeVisible();
    await expect(dialog.locator(".image-preview img")).toBeVisible();
    await expect(dialog.getByText(/1 cần kiểm tra/)).toBeVisible();
    if (!i) await p.screenshot({ path: "docs/word-preview.png" });
    await dialog.getByLabel("Đáp án đúng 1").check();
    await dialog.getByRole("button", { name: "Xác nhận câu" }).click();
    await dialog.getByRole("button", { name: "Nhập 3 câu" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(p.locator(".question-edit")).toHaveCount(3);
    await p.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(p.getByLabel("Môn học")).toHaveValue("Toán");
    await p.getByRole("button", { name: "Tiếp tục" }).click();
    await p.getByLabel("Đảo cả câu hỏi và đáp án").uncheck();
    await p.getByLabel("Ai được phép làm?").selectOption("public");
    await p.getByRole("button", { name: "Lưu bản nháp" }).click();
    await p.getByRole("button", { name: "Xuất bản" }).click();
    await p.getByRole("button", { name: "Xác nhận" }).click();
    await expect(p.getByText("Đang diễn ra", { exact: true })).toBeVisible();
    const exam = new URL(p.url()).pathname.split("/").pop();
    const doc = await (
      await p.request.get("/api/exams/" + exam, { headers })
    ).json();
    expect(doc.questions.map((q: any) => q.type)).toEqual([
      "single",
      "boolean",
      "short",
    ]);
    expect(doc.questions[1].correct).toEqual([0, 2]);
    for (const { student, headers: h } of accounts) {
      const res = await student.request.post("/api/exams/" + exam + "/start", {
        headers: h,
        data: {},
      });
      expect(res.ok()).toBeTruthy();
      await student.goto("/attempt/" + (await res.json())._id);
      await expect(student.locator(".exam-question .katex")).toBeVisible();
      await expect(
        student.locator(".exam-question .image-preview img"),
      ).toBeVisible();
      await student.getByRole("radio", { name: "Hai", exact: true }).check();
      const advance = async (last = false) => {
        await student
          .getByRole("button", { name: "Kiểm tra", exact: true })
          .click();
        await student
          .getByRole("button", {
            name: last ? "Hoàn thành" : "Câu tiếp theo",
            exact: true,
          })
          .click();
      };
      await advance();
      for (const [j, v] of ["Đúng", "Sai", "Đúng", "Sai"].entries())
        await student
          .locator(".truth-row")
          .nth(j)
          .getByRole("button", { name: v, exact: true })
          .click();
      await advance();
      await student.getByLabel("Trả lời ngắn").fill("1/2");
      await advance(true);
      await expect(
        student.getByRole("heading", { name: "10 / 10 điểm" }),
      ).toBeVisible();
    }
  }
  for (const { student } of accounts) await student.close();
  await other.close();
});
test("Word · missing truth values, selection, cancel and replace", async ({
  page,
}) => {
  await login(page, "teacher", 2);
  await page.goto("/app/exams/new");
  const input = page.locator('input[accept*=".docx"]');
  const dialog = page.locator(".word-import");
  await input.setInputFiles("examples/word/unknown.docx");
  await expect(dialog.getByLabel("Ý 1")).toHaveValue("");
  await dialog.getByRole("button", { name: "Nhập 1 câu" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Bổ sung");
  for (let i = 1; i <= 4; i++)
    await dialog.getByLabel("Ý " + i).selectOption("false");
  await dialog.getByRole("button", { name: "Xác nhận câu" }).click();
  await dialog.getByRole("button", { name: "Nhập 1 câu" }).click();
  await expect(dialog).not.toBeVisible();
  const source = page.getByLabel("Văn bản bộ câu hỏi");
  const before = await source.inputValue();
  expect(before.match(/\[Sai\]/g)).toHaveLength(4);
  await input.setInputFiles("examples/word/mixed.docx");
  await dialog.getByLabel("Cách nhập").selectOption("replace");
  page.once("dialog", (d) => d.dismiss());
  await dialog.getByRole("button", { name: "Nhập 3 câu" }).click();
  await expect(source).toHaveValue(before);
  await dialog.getByLabel("Cách nhập").selectOption("add");
  await dialog.getByLabel("Chọn tất cả").uncheck();
  await dialog.getByLabel("Chọn câu 1").check();
  await dialog.getByRole("button", { name: "Nhập 1 câu" }).click();
  await expect(page.locator(".question-edit")).toHaveCount(2);
  await input.setInputFiles("examples/word/data.docx");
  await expect(dialog.locator(".word-grid")).toContainText("X");
  await dialog.getByRole("button", { name: "Hủy" }).click();
  await expect(page.locator(".question-edit")).toHaveCount(2);
});
