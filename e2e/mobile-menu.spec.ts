import { acceptLegal } from "./consent";
import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 300, height: 654 } });

for (const role of ["student", "teacher"]) {
  test("Chạm menu trên điện thoại · " + role, async ({ page }, info) => {
    await page.goto("/register");
    await page.getByLabel("Họ và tên").fill("Phúc Kiểm Thử");
    await page
      .getByLabel("Email")
      .fill(role + Date.now() + "drawer@example.test");
    await page
      .getByLabel("Mật khẩu", { exact: true })
      .fill("fox-test-password");
    await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
    await page.getByLabel("Loại tài khoản").selectOption(role);
    await acceptLegal(page);
    await page.getByRole("button", { name: "Đăng ký", exact: true }).tap();
    await expect(page).toHaveURL(/\/app$/);
    const open = page.getByRole("button", { name: "Mở menu", exact: true });
    const menu = page.getByRole("navigation", { name: "Điều hướng chính" });
    const close = page.getByRole("button", { name: "Đóng menu", exact: true });
    const links = menu.getByRole("link");
    for (const [width, height] of [
      [300, 654],
      [320, 568],
      [360, 800],
      [390, 844],
      [412, 915],
      [768, 1024],
      [850, 640],
      [851, 640],
      [1023, 640],
      [654, 300],
    ]) {
      await page.setViewportSize({ width, height });
      await open.tap();
      await expect(menu).toBeVisible();
      await page.locator(".side").evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished));
      });
      if (width === 300)
        await page.screenshot({ path: info.outputPath(role + "-drawer.png") });
      const destinations = await links.evaluateAll((items) =>
        items.map((el) => el.getAttribute("href")!),
      );
      expect(destinations).toContain("/app/exams");
      await close.tap({ timeout: 3000 });
      await expect(menu).toBeHidden();
      await open.tap();
      await page.touchscreen.tap(width - 5, Math.floor(height / 2));
      await expect(menu).toBeHidden();
      for (const path of width === 300
        ? destinations
        : ["/app/exams", "/app"]) {
        await open.tap();
        await menu.locator('a[href="' + path + '"]').tap({ timeout: 4000 });
        await expect(menu).toBeHidden();
        await expect(page).toHaveURL(new RegExp(path + "$"));
        await expect(page.locator(".workspace")).not.toHaveAttribute(
          "inert",
          "",
        );
      }
    }
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(menu).toBeVisible();
    await expect(open).toBeHidden();
    await expect(page.locator(".veil")).toHaveCount(0);
  });
}
