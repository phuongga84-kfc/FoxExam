import { test, expect } from "@playwright/test";
test("storage denied still renders login", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    for (const key of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, key, {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
  });
  await page.goto("/login", { waitUntil: "commit" });
  await expect(page.getByLabel("Email")).toBeVisible({ timeout: 15000 });
  expect(errors).toEqual([]);
});
test("pending refresh renders immediately, 503 allows retry and 401 opens login", async ({
  page,
}) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  await page.route("**/api/auth/refresh", async (route) => {
    const first = ++calls === 1;
    if (first) await pending;
    await route.fulfill({ status: first ? 503 : 401, json: {} });
  });
  await page.goto("/app", { waitUntil: "commit" });
  try {
    await expect(page.getByText("Đang kiểm tra phiên đăng nhập…")).toBeVisible({
      timeout: 15000,
    });
  } finally {
    release();
  }
  await expect(page).toHaveURL(/app$/);
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
  expect(calls).toBe(2);
});
