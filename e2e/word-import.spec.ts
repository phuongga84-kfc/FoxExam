import { acceptLegal } from "./consent";
import { expect, test } from "@playwright/test";
import { importWordPaper } from "../frontend/src/components/wordPaper";
import { parsePaper, formatPaper } from "../frontend/src/components/sections";

test("Word separates packed options and preserves punctuation in prose", () => {
  const input = [
    "Đề kiểm thử",
    "Câu 1. Đọc cụm A. trong câu hỏi.",
    "Dòng tư liệu có chữ B. bên trong.",
    "*A. Lựa chọn nhắc đến B. trong tên riêng.\tB. Lựa chọn thứ hai.",
    "C. Lựa chọn thứ ba. D. Lựa chọn thứ tư.",
  ].join("\n");
  const { questions } = importWordPaper(input);
  expect(questions[0].text).toBe(
    "Đọc cụm A. trong câu hỏi.\nDòng tư liệu có chữ B. bên trong.",
  );
  expect(questions[0].options).toEqual([
    "Lựa chọn nhắc đến B. trong tên riêng.",
    "Lựa chọn thứ hai.",
    "Lựa chọn thứ ba.",
    "Lựa chọn thứ tư.",
  ]);
  expect(questions[0].correct).toEqual([0]);
  expect(() =>
    importWordPaper("Câu 1. Thử\n*A. Một B. Hai B. Khác C. Ba"),
  ).toThrow("Dòng 2 trong Word");
  expect(() => importWordPaper("Câu 1. Thử\n*A. Một C. Ba")).toThrow(
    "Dòng 2 trong Word",
  );
  expect(() =>
    importWordPaper("Câu 1. Thử\n*a) Một [Sai]\nb) Hai\nc) Ba\nd) Bốn"),
  ).toThrow("mâu thuẫn");
  const multiline = importWordPaper(
    "Câu 1. Thử\na) Một\nTiếp ý một.\nb) Hai\n*c) Ba\nd) Bốn",
    true,
  );
  expect(parsePaper(formatPaper(multiline.questions, [])).questions).toEqual(
    multiline.questions,
  );
});

test("nhập nguyên đề gốc và lưu đề ôn tập mới", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Giáo viên nhập Word");
  await page.getByLabel("Email").fill("import-word@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await page.getByLabel("Loại tài khoản").selectOption("teacher");
  await acceptLegal(page);
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/exams/new");
  const file = page.locator('input[accept*=".docx"]');
  const source = page.getByRole("textbox", { name: "Văn bản đề thi" });

  async function confirmImport(count: number) {
    const dialog = page.locator(".word-import");
    await expect(dialog.getByText(/Hoàn tất/)).toBeVisible();
    // The fixture author marks only true statements with a star.
    const pending = dialog.locator("aside button:has(.lucide-triangle-alert)");
    for (let i = 0; i < count && (await pending.count()); i++) {
      await pending.first().click();
      const states = dialog.getByLabel(/^Ý \d/);
      for (let j = 0; j < (await states.count()); j++)
        if (!(await states.nth(j).inputValue()))
          await states.nth(j).selectOption("false");
      await dialog.getByRole("button", { name: "Xác nhận câu" }).click();
    }
    await dialog
      .getByRole("button", { name: "Nhập " + count + " câu" })
      .click();
  }
  if (process.env.FOX_WORD_ORIGINAL) {
    await file.setInputFiles(process.env.FOX_WORD_ORIGINAL);
    await confirmImport(37);
    await expect(page.locator(".question-edit")).toHaveCount(37);
    await expect(
      page.getByText(/Phần II có 8 câu, hướng dẫn ghi từ câu 1 đến câu 4/),
    ).toBeVisible();
    const imported = parsePaper(await source.inputValue());
    expect(imported.sections.map((s) => s.count)).toEqual([29, 8]);
    expect(
      imported.questions
        .slice(0, 29)
        .map((q) => q.correct.map((i) => "ABCD"[i]).join(""))
        .join(""),
    ).toBe("AADBBDABACDDBADDADBDCBAAAAAAA");
    expect(imported.questions.slice(29).map((q) => q.correct)).toEqual([
      [2, 3],
      [0, 2],
      [0, 2],
      [0],
      [1, 3],
      [0, 1],
      [1, 3],
      [1, 3],
    ]);
    expect(imported.questions.every((q) => q.options.length === 4)).toBe(true);
    expect(imported.questions[29].text).toContain(
      "\n(Ngày thành lập Đảng Cộng sản Việt Nam",
    );
    const before = await source.inputValue();
    await file.setInputFiles({
      name: "hỏng.docx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("lỗi"),
    });
    await expect(page.getByRole("alert")).toContainText("Không đọc được");
    await page
      .locator(".word-import")
      .getByText("Hủy", { exact: true })
      .click();
    await expect(source).toHaveValue(before);
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByLabel("Tên đề thi")).toHaveValue("SỬ - FULL");
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByLabel("Thời gian (phút)")).toHaveValue("40");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Hủy", exact: true }).click();
    await page.getByRole("link", { name: "Tạo đề thi" }).click();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await file.setInputFiles("examples/FoxExam-on-tap-lich-su.docx");
  await confirmImport(16);
  await expect(page.locator(".question-edit")).toHaveCount(16);
  await page.getByRole("button", { name: "Văn bản", exact: true }).click();
  const paper = parsePaper(await source.inputValue());
  expect(paper.sections.map((s) => s.count)).toEqual([12, 4]);
  expect(paper.questions.every((q) => q.explanation.length > 0)).toBe(true);
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByLabel("Tên đề thi")).toHaveValue(
    "Đề ôn tập Lịch sử — Đối ngoại Việt Nam và Hồ Chí Minh",
  );
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByLabel("Thời gian (phút)")).toHaveValue("30");
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByRole("link", { name: "Chỉnh sửa" }).click();
  await page.getByRole("button", { name: "Văn bản", exact: true }).click();
  expect(parsePaper(await source.inputValue())).toEqual(paper);
});
