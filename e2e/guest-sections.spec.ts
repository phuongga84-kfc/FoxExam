import { acceptLegal } from "./consent";
import { test, expect } from "@playwright/test";
test("thư mục, đề hai phần và khách xem bảng xếp hạng trên điện thoại", async ({
  page,
  browser,
}) => {
  test.setTimeout(100000);
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Giáo viên thư viện");
  await page.getByLabel("Email").fill("sections@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await page.getByLabel("Loại tài khoản").selectOption("teacher");
  await acceptLegal(page);
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeVisible();
  await page.goto("/app/exam");
  await expect(page).toHaveURL(/\/app\/exams$/);
  await page.getByRole("button", { name: "Tạo thư mục", exact: true }).click();
  await page.getByLabel("Tên thư mục").fill("Luyện tập");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Tạo thư mục", exact: true })
    .click();
  await page.getByRole("button", { name: "Luyện tập", exact: true }).click();
  await page.getByRole("link", { name: "Tạo bộ câu hỏi" }).click();
  const source = page.getByRole("textbox", { name: "Văn bản bộ câu hỏi" });
  await source.fill(
    "Phần I. Trắc nghiệm\nCâu 1. Chọn số chẵn\n*A. Hai\nB. Ba\n\nPhần II. Vận dụng\nCâu 1. Chọn hai số lẻ\n*A. Một\n*B. Năm\nC. Sáu",
  );
  await expect(page.getByLabel("Tên phần").nth(1)).toHaveValue("Vận dụng");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên bộ câu hỏi").fill("Ôn số học");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  await expect(page.locator("[name=attemptLimit]")).toHaveCount(0);
  await expect(page.getByLabel("Đảo cả câu hỏi và đáp án")).toBeChecked();
  await page.getByLabel("Mỗi phần bắt đầu từ câu 1").check();
  await page.getByLabel("Đảo cả câu hỏi và đáp án").check();
  await page.getByLabel("Chia sẻ bảng xếp hạng", { exact: false }).check();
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
    const blocked = await browser.newPage({
      baseURL: new URL(page.url()).origin,
    });
    try {
      await blocked.addInitScript(() => {
        Storage.prototype.setItem = () => {
          throw new DOMException("Full", "QuotaExceededError");
        };
      });
      await blocked.goto(join!);
      await blocked.getByLabel("Tên hiển thị").fill("Khách thử");
      const sent = blocked.waitForRequest((r) => r.url().endsWith("/start"));
      await blocked.getByRole("button", { name: "Bắt đầu luyện tập" }).click();
      expect((await sent).postDataJSON()).toEqual({ guestName: "Khách thử" });
      await expect(
        blocked.getByRole("radio", { name: "Hai", exact: true }),
      ).toBeVisible();
    } finally {
      await blocked.close();
    }
    await g.goto(join!);
    const start = g.getByRole("button", {
      name: /^(Bắt đầu|Tiếp tục) luyện tập$/,
    });
    await expect(start).toBeDisabled();
    await g.getByLabel("Tên hiển thị").fill("Minh An");
    await expect(start).toBeEnabled();
    await expect(g.getByRole("checkbox")).toHaveCount(0);
    await g.screenshot({
      path: ".local/legal-shots/guest.png",
      fullPage: true,
    });
    await start.click();
    await g.getByRole("radio", { name: "Hai", exact: true }).check();
    const check = g.getByRole("button", { name: "Kiểm tra", exact: true });
    await check.click();
    await g.getByRole("button", { name: "Câu tiếp theo" }).click();
    await expect(g.locator(".exam-question header strong")).toHaveText("Câu 1");
    await g.getByRole("checkbox", { name: "Một", exact: true }).check();
    await g.getByRole("checkbox", { name: "Năm", exact: true }).check();
    await check.click();
    await expect(g.locator(".response")).toBeVisible();
    const inProgress = g.url();
    await g.goto(join!);
    await expect(start).toBeEnabled();
    await expect(g.locator(".legal-consent input")).toHaveCount(0);
    await start.click();
    await expect(g).toHaveURL(inProgress);
    await g.reload();
    await expect(
      g.getByRole("checkbox", { name: "Năm", exact: true }),
    ).toBeChecked();
    await g.getByRole("button", { name: "Hoàn thành" }).click();
    await expect(
      g.getByRole("heading", { name: "10 / 10 điểm" }),
    ).toBeVisible();
    await g.getByText("Bảng xếp hạng luyện tập", { exact: true }).click();
    await expect(g.getByText("#1 · Minh An")).toBeVisible();
    await g.goto(join!);
    await expect(
      g.getByText("Tham gia với tên", { exact: false }),
    ).toContainText("Minh An");
    await g.getByRole("button", { name: "Đổi tên" }).click();
    await g.getByLabel("Tên hiển thị").fill("Tên mới");
    await expect(start).toBeEnabled();
    await page
      .getByRole("button", { name: "Bảng xếp hạng", exact: true })
      .click();
    await expect(page.getByText("#1 · Minh An")).toBeVisible();
    await page
      .getByRole("button", { name: "Người tham gia", exact: true })
      .click();
    await page.getByLabel("Tìm theo tên").fill("Minh An");
    await expect(
      page.getByRole("link", { name: /10 điểm · Xem bài/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Kết quả", exact: true }).click();
    const sorted = page.waitForResponse(
      (r) => r.url().includes("/results?") && r.url().includes("order=desc"),
    );
    await page
      .getByRole("combobox", { name: "Sắp xếp", exact: true })
      .selectOption("desc");
    expect((await sorted).ok()).toBe(true);
    await expect(page.locator(".phase-table tbody")).toContainText("Minh An");
    await page.goto("/app/exams");
    await page.getByRole("button", { name: "Luyện tập", exact: true }).click();
    await expect(page.getByRole("link", { name: "Ôn số học" })).toBeVisible();
  } finally {
    await ctx.close();
  }
});
