import { acceptLegal } from "./consent";
import { expect, test } from "@playwright/test";
test("Không gian giáo viên thích ứng với thiết bị và giao diện", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Nguyễn Minh Anh");
  await page.getByLabel("Email").fill("workspace@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await page.getByLabel("Loại tài khoản").selectOption("teacher");
  await acceptLegal(page);
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.locator(".metrics")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").getByRole("textbox").fill("lop hoc");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/classes$/);
  await page.getByRole("button", { name: "Thu gọn thanh bên" }).click();
  await page.reload();
  await expect(page.locator(".shell")).toHaveClass(/folded/);
  await page.getByRole("button", { name: "Mở rộng thanh bên" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of [
    "",
    "classes",
    "exams",
    "results",
    "statistics",
    "account",
  ]) {
    await page.goto("/app/" + path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 890 });
      for (const mode of ["Sáng", "Tối"]) {
        await page
          .getByRole("button", { name: "Chuyển giao diện sáng tối" })
          .click();
        await page
          .locator(".toolbar")
          .getByRole("button", { name: mode, exact: true })
          .click();
        await page.keyboard.press("Escape");
        await expect(page.locator("html")).toHaveClass(
          mode === "Tối" ? /dark/ : /^$/,
        );
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        expect
          .soft(overflow, path + " " + width + " " + mode)
          .toBeLessThanOrEqual(1);
        if ([1440, 768, 320].includes(width))
          await page.screenshot({
            path: info.outputPath(
              (path || "overview") +
                "-" +
                width +
                "-" +
                (mode === "Tối" ? "dark" : "light") +
                ".png",
            ),
            fullPage: true,
          });
      }
    }
  }
  await page.getByRole("button", { name: "Mở menu" }).click();
  await expect(page.getByRole("navigation").first()).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});
