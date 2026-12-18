import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { acceptLegal, consent } from "./consent";

async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

for (const [path, count] of [
  ["privacy", 18],
  ["terms", 25],
] as const) {
  for (const [width, height] of [
    [320, 568],
    [1366, 768],
  ]) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(path + " " + width + " " + colorScheme, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await page.goto("/" + path);
        await expect(page.locator("h1")).toContainText(
          path === "privacy" ? /Chính sách bảo mật/i : /Điều khoản dịch vụ/i,
        );
        await expect(page.locator("html")).toHaveClass(
          colorScheme === "dark" ? /dark/ : /^$/,
        );
        await expect(page.locator("body")).toContainText("20/12/2026");
        await expect(page.locator("body")).toContainText("1.1");
        await expect(page.locator("body")).not.toContainText(
          /Quang Phươn(?!g)/,
        );
        await expect(page.locator("body")).toContainText(
          "Nguyễn Phạm Quang Phương",
        );
        await expect(page).toHaveTitle(/FoxExam/);
        await expect(page.locator("meta[name=description]")).toHaveAttribute(
          "content",
          /20\/12\/2026/,
        );
        await fits(page);
        await page.screenshot({
          path:
            ".local/legal-shots/" +
            path +
            "-" +
            width +
            "-" +
            colorScheme +
            ".png",
        });
        const toc = page.locator('a[href^="#dieu-"]');
        await expect(toc).toHaveCount(count);
        if (!(await toc.first().isVisible()))
          await page.getByRole("button", { name: "Mục lục" }).click();
        await fits(page);
        await toc.nth(2).click();
        await expect(page).toHaveURL(/#dieu-3$/);
        await expect(page.locator("#dieu-3")).toBeInViewport();
        await page.addScriptTag({ content: axe.source });
        const violations = await page.evaluate(async () => {
          const results = await (window as any).axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          });
          return results.violations.map((v: any) => [
            v.id,
            v.nodes[0].target,
            v.nodes[0].failureSummary,
          ]);
        });
        expect.soft(violations).toEqual([]);
        await page.evaluate(() => {
          window.print = () => {
            document.body.dataset.printed = "yes";
          };
        });
        const print = page.getByRole("button", { name: /^In\b/i });
        await print.click();
        await expect(page.locator("body")).toHaveAttribute(
          "data-printed",
          "yes",
        );
        await page.emulateMedia({ media: "print" });
        await expect(print).toBeHidden();
        await expect(page.locator("#dieu-" + count)).toBeVisible();
      });
    }
  }
}

test("đăng ký, lịch sử chấp thuận và đăng nhập lại", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  for (const path of ["/terms", "/privacy"])
    await expect(page.locator('footer a[href^="' + path + '"]')).toBeVisible();
  await page.goto("/register");
  const email = "legal-user@example.test",
    password = "fox-test-password";
  await page.getByLabel("Họ và tên").fill("Học viên thử");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByLabel("Nhập lại mật khẩu").fill(password);
  const checks = page.locator(".legal-consent input[type=checkbox]");
  await expect(checks).toHaveCount(3);
  await expect(page.locator(".legal-consent input:checked")).toHaveCount(0);
  const register = page.getByRole("button", { name: "Đăng ký", exact: true });
  for (let i = 0; i < 3; i++) {
    if (await register.isEnabled()) await register.click();
    await expect(page).toHaveURL(/\/register$/);
    await checks.nth(i).check();
    await expect(page.locator(".legal-consent input:checked")).toHaveCount(
      i + 1,
    );
  }
  await fits(page);
  await page.screenshot({
    path: ".local/legal-shots/register.png",
    fullPage: true,
  });
  const sent = page.waitForRequest("**/api/auth/register");
  await register.click();
  expect((await sent).postDataJSON().consent).toEqual(consent);
  await expect(page).toHaveURL(/\/app$/);
  const history = page.waitForResponse("**/api/legal/history");
  await page.goto("/app/account");
  await expect(
    page.getByText("Quyền riêng tư", { exact: true }).first(),
  ).toBeVisible();
  const entries = await (await history).json();
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject(consent);
  expect(Date.parse(entries[0].acceptedAt)).toBeGreaterThan(0);
  await expect(
    page.locator('a[href^="mailto:admin@foxlabs.id.vn"]'),
  ).toHaveCount(4);
  await fits(page);
  await page
    .getByText("Quyền riêng tư", { exact: true })
    .first()
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: ".local/legal-shots/account.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Menu tài khoản" }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  for (const path of ["/terms", "/privacy"])
    await expect(page.locator('a[href^="' + path + '"]').first()).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.locator(".sl-metrics")).toBeVisible();
  await expect(checks).toHaveCount(0);
});

test("giao diện yêu cầu chấp thuận lại khi phiên báo thiếu xác nhận", async ({
  page,
}) => {
  const email = "legal-legacy@example.test",
    password = "fox-test-password";
  const created = await page.request.post("/api/auth/register", {
    data: {
      fullName: "Thử nghiệm",
      role: "student",
      email,
      password,
      confirmPassword: password,
      consent,
    },
  });
  expect(created.status()).toBe(201);
  const login = await page.request.post("/api/auth/login", {
    data: { email, password },
  });
  expect(login.ok()).toBe(true);
  // Simulate the old-account flag only. The backend still validates the real POST.
  await page.route(
    "**/api/auth/refresh",
    async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.user.consentRequired = true;
      await route.fulfill({ response, json });
    },
    { times: 1 },
  );
  await page.goto("/app");
  const accept = page.getByRole("button", { name: "Xác nhận và tiếp tục" });
  await expect(accept).toBeDisabled();
  await expect(page.locator(".sl-metrics")).toHaveCount(0);
  await acceptLegal(page);
  const result = page.waitForResponse("**/api/legal/accept");
  await accept.click();
  const response = await result;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON().consent).toEqual(consent);
  await expect(page.locator(".sl-metrics")).toBeVisible();
});
