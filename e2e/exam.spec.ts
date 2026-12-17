import { acceptLegal } from "./consent";
import { checkTheme } from "./theme";
import { test, expect } from "@playwright/test";
test("giáo viên tạo đề và học sinh thi trên thiết bị di động", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Đăng nhập", exact: true }),
  ).toBeVisible();
  await checkTheme(page, ".features article");
  await page.goto("/login");
  await checkTheme(page, "form.panel");
  await page.getByLabel("Email").focus();
  await expect(page.getByLabel("Email")).toHaveCSS("outline-style", "solid");
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Giáo viên thử");
  await page.getByLabel("Email").fill("teacher@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await page.getByLabel("Loại tài khoản").selectOption("teacher");
  await acceptLegal(page);
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeVisible();
  await checkTheme(page, ".metrics article");
  await page.goto("/");
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole("link", { name: "Lớp học", exact: true }).click();
  await page.getByRole("button", { name: "Tạo lớp học", exact: true }).click();
  await page.getByLabel("Tên lớp").fill("Lớp Đại số");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Tạo lớp" })
    .click();
  await page.getByRole("link", { name: "Lớp Đại số" }).click();
  const code = (await page.locator("code").textContent())!;
  await page.goto("/app/exams/new");
  const source = page.getByRole("textbox", { name: "Văn bản đề thi" });
  await source.fill(
    "Câu 1. 2 + 2 bằng bao nhiêu?\n*A. 4\nB. 5\nLời giải: Hai cộng hai bằng bốn.",
  );
  await page.getByLabel("Trọng số điểm").fill("3");
  const handles = page.locator(".answer-letter");
  await handles.first().dragTo(handles.nth(1));
  await expect(page.getByLabel("Đáp án 2", { exact: true })).toHaveValue("4");
  await expect(page.getByLabel("Đúng 2", { exact: true })).toBeChecked();
  await handles.nth(1).dragTo(handles.first());
  await expect(page.getByLabel("Đúng 1", { exact: true })).toBeChecked();
  await handles.first().press("ArrowDown");
  await expect(page.getByLabel("Đúng 2",{exact:true})).toBeChecked();
  await handles.nth(1).press("ArrowUp");
  await expect(page.getByLabel("Đúng 1",{exact:true})).toBeChecked();
  await checkTheme(page, ".question-edit");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Văn bản", exact: true }).click();
  await expect(source).toBeVisible();
  await page.getByRole("button", { name: "Câu hỏi", exact: true }).click();
  await expect(page.getByLabel("Trọng số điểm")).toHaveValue("3");
  await page.setViewportSize({ width: 1280, height: 800 });
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Hủy", exact: true }).click();
  await expect(page).toHaveURL(/exams\/new$/);
  const original = await source.inputValue();
  expect(original).toContain("Điểm: 3");
  await source.fill("Câu 1. Chọn đáp án đúng\n*A. Đúng\nB. Sai\n\n" + original);
  await expect(page.getByLabel("Trọng số điểm").nth(1)).toHaveValue("3");
  await source.fill("Câu 1. Chưa đủ\nA. Thiếu");
  await expect(page.getByRole("alert")).toContainText("dòng");
  await expect(page.getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  await expect(page.getByLabel("Trọng số điểm").nth(1)).toHaveValue("3");
  await source.fill(original);
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên đề thi").fill("Kiểm tra đại số");
  await page.getByLabel("Khối học").selectOption("12");
  await page.getByLabel("Môn học").fill("Toán");
  await page.getByLabel("Mục đích").fill("Ôn tập");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("checkbox", { name: "Lớp Đại số", exact: true }).check();
  await page.getByLabel("Thời gian (phút)").fill("4");
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByRole("link", { name: "Chỉnh sửa" }).click();
  await expect(source).toHaveValue(original);
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByLabel("Môn học")).toHaveValue("Toán");
  await expect(page.getByLabel("Khối học")).toHaveValue("12");
  await expect(page.getByLabel("Mục đích")).toHaveValue("Ôn tập");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await page.getByRole("button", { name: "Xuất bản" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  await expect(page.getByText("Đang diễn ra", { exact: true })).toBeVisible();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    baseURL: new URL(page.url()).origin,
  });
  const learner = await ctx.newPage();
  await learner.goto("/register");
  await learner.getByLabel("Họ và tên").fill("Học sinh thử");
  await learner.getByLabel("Email").fill("student@example.test");
  await learner
    .getByLabel("Mật khẩu", { exact: true })
    .fill("fox-test-password");
  await learner.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await acceptLegal(learner);
  await learner.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(
    learner.getByRole("heading", { name: "Tổng quan" }),
  ).toBeVisible();
  await learner.goto("/");
  await expect(learner).toHaveURL(/\/app$/);
  await learner.getByRole("link", { name: "Tham gia lớp" }).click();
  await learner.getByLabel("Mã tham gia").fill(code);
  await learner.getByRole("button", { name: "Tham gia", exact: true }).click();
  await learner.getByRole("link", { name: "Lớp Đại số" }).click();
  await learner.getByRole("link", { name: "Kiểm tra đại số" }).click();
  await learner.getByRole("button", { name: "Bắt đầu / tiếp tục" }).click();
  await learner
    .getByRole("button", { name: "Đánh dấu câu 1", exact: true })
    .click();
  await expect(learner.locator(".exam-clock")).toHaveCSS(
    "color",
    "rgb(179, 46, 57)",
  );
  await checkTheme(learner, ".exam-question");
  await learner.getByRole("button", { name: "Mở danh sách câu hỏi" }).click();
  await learner
    .getByRole("dialog")
    .getByRole("button", { name: "Tới câu 1, đã đánh dấu" })
    .click();
  await expect(learner.getByRole("dialog")).toHaveCount(0);
  await learner.setViewportSize({ width: 1280, height: 800 });
  await expect(
    learner
      .getByRole("complementary")
      .getByRole("heading", { name: "Danh sách câu hỏi" }),
  ).toBeVisible();
  await learner.setViewportSize({ width: 390, height: 844 });
  await learner.getByRole("radio", { name: "4", exact: true }).check();
  await expect(learner.getByText("Đã đồng bộ")).toBeVisible();
  await learner.reload();
  await expect(
    learner.getByRole("radio", { name: "4", exact: true }),
  ).toBeChecked();
  await learner.getByRole("button", { name: "Nộp bài" }).click();
  await learner.getByRole("button", { name: "Xác nhận" }).click();
  await expect(
    learner.getByRole("heading", { name: "10 / 10 điểm" }),
  ).toBeVisible();
  await learner.screenshot({
    fullPage: true,
    path: "reports/phase2/result-mobile.png",
  });
  await checkTheme(learner, ".panel");
  await page.goto("/app/results");
  await expect(page.locator(".results tbody")).toContainText("10 / 10");
  await page.goto("/app/statistics");
  await expect(page.locator(".donut")).toContainText("1");
  await page.getByLabel("Phạm vi").selectOption("classes");
  await page
    .locator('select[name="scope"]')
    .selectOption({ label: "Lớp Đại số" });
  await expect(page.locator(".report-number").first()).toHaveText("100%");
  await page.goto("/app");
  await expect(page.locator(".plot .column").last()).toHaveAttribute(
    "aria-label",
    /1 lượt/,
  );
  await page.screenshot({
    path: test.info().outputPath("teacher-dashboard.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.goto("/app/classes");
  await expect(
    page.locator(".class-counts article").last().locator("b .sr-only"),
  ).toHaveText("1");
  await page.screenshot({
    path: test.info().outputPath("classes.png"),
    animations: "disabled",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Lớp Đại số", exact: true }).click();
  await expect(page.locator(".room-insights .donut")).toContainText("1");
  await page.getByRole("button", { name: "Chỉnh sửa lớp" }).click();
  await expect(page.getByLabel("Tên lớp")).toHaveValue("Lớp Đại số");
  await page.keyboard.press("Escape");
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width === 320 ? "dark" : "light" });
    await expect(page.locator(".room-lists")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath("class-" + width + ".png"),
      fullPage: true,
      animations: "disabled",
    });
  }
  await ctx.close();
});
