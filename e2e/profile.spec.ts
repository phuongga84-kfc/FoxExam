import { acceptLegal } from "./consent";
import { expect, test } from "@playwright/test";
test("hồ sơ chưa xác minh vẫn vào được ứng dụng và mở trang quên mật khẩu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Học sinh hồ sơ");
  await page.getByLabel("Email").fill("profile@example.test");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await page.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await acceptLegal(page);
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  const avatar = page.getByRole("button", { name: "Menu tài khoản" });
  const logout = page.getByRole("button", { name: "Đăng xuất" });
  await expect(logout).toBeHidden();
  await avatar.hover();
  await expect(logout).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(logout).toBeHidden();
  await avatar.focus();
  await avatar.press("Enter");
  await page.getByRole("link", { name: "Cài đặt", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/account$/);
  await expect(page.getByText("Chưa xác minh email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lưu hồ sơ" })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Đổi mật khẩu", exact: true }),
  ).toBeDisabled();
  await expect(page.getByLabel("Mã xác thực 6 chữ số")).toBeEditable();
  await avatar.click();
  await logout.click();
  await expect(page).toHaveURL("/");
  await page.goto("/app/account");
  await expect(page).toHaveURL("/login");
  await page.getByRole("link", { name: "Quên mật khẩu?" }).click();
  await expect(
    page.getByRole("heading", { name: "Quên mật khẩu" }),
  ).toBeVisible();
  await page.getByLabel("Email").fill("profile@example.test");
  await page.getByRole("button", { name: "Gửi yêu cầu" }).click();
  await expect(
    page.getByRole("heading", { name: "Đặt lại mật khẩu" }),
  ).toBeVisible();
  await expect(page.getByLabel("Mã xác thực 6 chữ số")).toBeEditable();
});
