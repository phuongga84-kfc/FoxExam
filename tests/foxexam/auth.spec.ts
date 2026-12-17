import { acceptLegal } from "../../e2e/consent";
import { test, expect, button, field, response } from "./fixture";
import { randomUUID } from "node:crypto";
test("Xác minh, đổi và khôi phục mật khẩu bằng hộp thư nội bộ", async ({
  user,
  sandbox,
}) => {
  const { page: p, email, secret, name } = await user("mail", "teacher");
  await p.goto("/app/account");
  await expect.poll(() => sandbox.mail.has(email)).toBeTruthy();
  await p.getByLabel("Mã xác thực").fill(sandbox.mail.get(email)!);
  sandbox.mail.delete(email);
  await button(p, "Xác minh").click();
  await expect(button(p, "Đổi mật khẩu")).toBeEnabled();
  await field(p, "Mật khẩu hiện tại").fill(secret);
  const changed = randomUUID();
  await field(p, "Mật khẩu mới").fill(changed);
  await button(p, "Đổi mật khẩu").click();
  await expect(p).toHaveURL(/login$/);
  async function login(value: string) {
    await field(p, "Email").fill(email);
    await field(p, "Mật khẩu").fill(value);
    const req = response(p, "/auth/login", "POST");
    await button(p, "Đăng nhập").click();
    return (await req).status();
  }
  expect(await login(secret)).toBe(401);
  expect(await login(changed)).toBe(200);
  await expect(p).toHaveURL(/app$/);
  await button(p, "Menu tài khoản").click();
  await button(p, "Đăng xuất").click();
  await expect(p).toHaveURL(/\/$/);
  await p.goto("/app/account");
  await expect(p).toHaveURL(/login$/);
  await p.goto("/forgot-password");
  await field(p, "Email").fill(email);
  await button(p, "Gửi yêu cầu").click();
  await expect.poll(() => sandbox.mail.has(email)).toBeTruthy();
  await p.getByLabel("Mã xác thực").fill(sandbox.mail.get(email)!);
  const next = randomUUID();
  await field(p, "Mật khẩu mới").fill(next);
  await field(p, "Nhập lại mật khẩu").fill(next);
  await button(p, "Đặt lại mật khẩu").click();
  await expect(p).toHaveURL(/login$/);
  expect(await login(next)).toBe(200);
  await expect(p).toHaveURL(/app$/);
  const other = (await user("duplicate", "guest")).page;
  await other.goto("/register");
  await field(other, "Họ và tên").fill(name);
  await field(other, "Email").fill("invalid");
  await acceptLegal(other);
  await button(other, "Đăng ký").click();
  expect(
    await field(other, "Email").evaluate(
      (e: HTMLInputElement) => e.validity.typeMismatch,
    ),
  ).toBeTruthy();
  await field(other, "Email").fill(email);
  for (const box of await other.locator("input[type=password]").all())
    await box.fill("x");
  await button(other, "Đăng ký").click();
  await expect(other.getByRole("alert").first()).toBeVisible();
  for (const box of await other.locator("input[type=password]").all())
    await box.fill(random);
  const dup = response(other, "/auth/register", "POST");
  await button(other, "Đăng ký").click();
  expect((await dup).status()).toBe(409);
});
const random = randomUUID();
