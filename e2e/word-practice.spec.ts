import { acceptLegal } from "./consent";
import { test, expect } from "@playwright/test";
import JSZip from "jszip";
test("Word, điểm trực tiếp, luyện lại, thùng rác và khôi phục", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Giáo viên Word");
  await page.getByLabel("Email").fill("word@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await page.getByLabel("Loại tài khoản").selectOption("teacher");
  await acceptLegal(page);
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/exams/new");
  const file = page.locator('input[accept*=".docx"]');
  await file.setInputFiles({
    name: "hỏng.docx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("lỗi"),
  });
  await expect(page.getByRole("alert")).toContainText("Không đọc được");
  const zip = new JSZip();
  const lines = [
    "Phần I. Số học",
    "Câu 1. Số chẵn",
    "*A. Hai",
    "B. Ba",
    "Câu 2. Đúng hay sai?",
    "a) Một [Đúng]",
    "b) Hai [Sai]",
    "c) Ba [Đúng]",
    "d) Bốn [Sai]",
    "Câu 3. Một nửa",
    "Đáp án: 1/2",
    "Lời giải: Chia một cho hai.",
  ];
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      lines.map((s) => "<w:p><w:r><w:t>" + s + "</w:t></w:r></w:p>").join("") +
      "</w:body></w:document>",
  );
  await file.setInputFiles({
    name: "Số học.docx",
    mimeType: "application/octet-stream",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  });
  await page.getByRole("button", { name: "Nhập 3 câu" }).click();
  await expect(page.getByLabel("Văn bản bộ câu hỏi")).toHaveValue(
    lines.join("\n").replace(/\nCâu ([23])\./g, "\n\nCâu $1."),
  );
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByLabel("Tên bộ câu hỏi")).toHaveValue("Số học");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Áp dụng preset THPT" }).click();
  await page.getByLabel("Điểm đạt").fill("0");
  await page.getByLabel("Đảo cả câu hỏi và đáp án").uncheck();
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByRole("button", { name: "Xuất bản" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  const join = await page
    .getByRole("link", { name: "Liên kết tham gia" })
    .getAttribute("href");
  const ctx = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 390, height: 844 },
  });
  try {
    const g = await ctx.newPage();
    await g.goto(join!);
    await g.getByLabel("Tên hiển thị").fill("An Nguyễn");
    await acceptLegal(g);
    await g.getByRole("button", { name: "Bắt đầu luyện tập" }).click();
    let checks = 0;
    await g.route("**/practice", (route) => {
      if (route.request().postDataJSON().action === "check") checks++;
      return route.continue();
    });
    await g.getByRole("radio", { name: "Ba", exact: true }).waitFor();
    const wrongKey = await g
      .getByRole("radio", { name: "Ba", exact: true })
      .evaluate((el) =>
        String(
          Array.from(document.querySelectorAll('input[type="radio"]')).indexOf(
            el,
          ) + 1,
        ),
      );
    await g.keyboard.press(wrongKey);
    await g.keyboard.press("Enter");
    await expect(
      g.getByRole("heading", { name: "Chưa chính xác" }),
    ).toBeVisible();
    await g.getByRole("button", { name: "Thử lại" }).click();
    await g.getByRole("radio", { name: "Hai", exact: true }).check();
    await g.keyboard.press("Enter");
    await expect(g.getByRole("heading", { name: "Chính xác!" })).toBeVisible();
    await g.keyboard.press("Enter");
    await expect(
      g.getByRole("heading", { name: "Đúng hay sai?" }),
    ).toBeVisible();
    await g.getByRole("button", { name: "Bỏ qua" }).click();
    await g.getByLabel("Trả lời ngắn").fill("0,5");
    await g.getByRole("button", { name: "Kiểm tra", exact: true }).click();
    await expect(g.getByRole("heading", { name: "Chính xác!" })).toBeVisible();
    expect(checks).toBe(3);
    await g.reload();
    await expect(g.getByLabel("Trả lời ngắn")).toHaveValue("0,5");
    await expect(g.getByRole("heading", { name: "Chính xác!" })).toBeVisible();
    await ctx.setOffline(true);
    await g.getByRole("button", { name: "Hoàn thành" }).click();
    await expect(g.getByRole("alert")).toContainText("Chưa đồng bộ");
    await ctx.setOffline(false);
    await g.getByRole("button", { name: "Hoàn thành" }).click();
    await expect(
      g.getByRole("heading", { name: "0.5 / 1.75 điểm" }),
    ).toBeVisible();
    await g.getByRole("link", { name: /Luyện lại câu sai \(2\)/ }).click();
    await g.getByRole("radio", { name: "Hai", exact: true }).check();
    await g.keyboard.press("Enter");
    await expect(g.getByRole("heading", { name: "Chính xác!" })).toBeVisible();
    await g.keyboard.press("Enter");
    await g.getByRole("button", { name: "Bỏ qua" }).click();
    await expect(
      g.getByRole("heading", { name: "0.5 / 1.75 điểm" }),
    ).toBeVisible();
    await page.locator(".more-exam summary").click();
    await page
      .getByRole("button", { name: "Xóa bộ câu hỏi", exact: true })
      .click();
    await page.getByRole("button", { name: "Xác nhận" }).click();
    await page.getByRole("button", { name: "Thùng rác" }).click();
    await page
      .getByRole("row")
      .filter({ hasText: "Số học" })
      .click({ button: "right" });
    const restored = page.waitForResponse(
      (r) => r.url().endsWith("/restore") && r.request().method() === "POST",
    );
    await page.getByRole("menuitem", { name: "Khôi phục" }).click();
    expect((await restored).ok()).toBe(true);
    await page.getByRole("button", { name: "Thư viện gốc" }).click();
    await expect(
      page.getByRole("row").filter({ hasText: "Số học" }),
    ).toContainText("Bản nháp");
    await page.getByRole("link", { name: "Số học", exact: true }).click();
    await page.getByRole("link", { name: "Chỉnh sửa" }).click();
    for (let i = 0; i < 2; i++)
      await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByRole("button", { name: "Lưu thay đổi" }).click();
    await page.getByRole("button", { name: "Xuất bản" }).click();
    await page.getByRole("button", { name: "Xác nhận" }).click();
    await g.goto(join!);
    await acceptLegal(g);
    await g.getByRole("button", { name: "Bắt đầu luyện tập" }).click();
    await g.getByRole("radio", { name: "Hai", exact: true }).check();
    const advance = async (last = false) => {
      await g.getByRole("button", { name: "Kiểm tra", exact: true }).click();
      await g
        .getByRole("button", {
          name: last ? "Hoàn thành" : "Câu tiếp theo",
          exact: true,
        })
        .click();
    };
    await advance();
    for (const [i, v] of ["Đúng", "Sai", "Đúng", "Sai"].entries())
      await g
        .locator(".truth-row")
        .nth(i)
        .getByRole("button", { name: v, exact: true })
        .click();
    await advance();
    await g.getByLabel("Trả lời ngắn").fill("1/2");
    await g.reload();
    await expect(g.getByLabel("Trả lời ngắn")).toHaveValue("1/2");
    await advance(true);
    await expect(
      g.getByRole("heading", { name: "1.75 / 1.75 điểm" }),
    ).toBeVisible();
    await page.goto("/app/exams");
    const row = page.getByRole("row").filter({ hasText: "Số học" });
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Hủy xuất bản" }).click();
    await expect(row).toContainText("Bản nháp");
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Xuất bản" }).click();
    await expect(row).not.toContainText("Bản nháp");
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Nhân bản" }).click();
    await page.locator(".more-exam summary").click();
    await expect(page.getByRole("button", { name: "Nhân bản" })).toBeVisible();
    await page.goto("/app/exams");
    await page
      .getByRole("checkbox", { name: "Chọn Số học", exact: true })
      .check();
    await page
      .getByRole("checkbox", { name: "Chọn Số học (bản sao)", exact: true })
      .check();
    await page.getByRole("button", { name: "Xóa 2 đề đã chọn" }).click();
    await page.getByRole("button", { name: "Xác nhận" }).click();
    await expect(
      page.getByRole("row").filter({ hasText: "Số học" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Thùng rác" }).click();
    await expect(
      page.getByRole("row").filter({ hasText: "Số học" }),
    ).toHaveCount(2);
  } finally {
    await ctx.close();
  }
});
