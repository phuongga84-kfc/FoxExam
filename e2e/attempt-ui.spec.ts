import { acceptLegal } from "./consent";
import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const sizes = [
  [390, 844],
  [320, 568],
  [360, 800],
  [412, 915],
  [430, 932],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
];
const audit = process.env.FOX_ATTEMPT_AUDIT;
const folder = "reports/attempt-ui";
let join: string;
async function register(p: Page, role: string) {
  await p.goto("/register");
  await p
    .getByLabel("Họ và tên")
    .fill(role === "teacher" ? "Giáo viên thử" : "Học sinh thử");
  await p.getByLabel("Email").fill(role + Date.now() + "ux@example.test");
  await p.getByLabel("Mật khẩu", { exact: true }).fill("fox-test-password");
  await p.getByLabel("Nhập lại mật khẩu").fill("fox-test-password");
  await p.getByLabel("Loại tài khoản").selectOption(role);
  await acceptLegal(p);
  await p.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(p).toHaveURL(/\/app$/);
}
test.beforeAll(async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL });
  await register(page, "teacher");
  await page.goto("/app/exams/new");
  await page
    .getByLabel("Văn bản bộ câu hỏi")
    .fill(
      "Phần I. Trắc nghiệm\nCâu 1. Chọn số chẵn\n*A. Hai\nB. Ba\nC. Năm\nD. Bảy\n\nCâu 2. Chọn số nguyên tố\n*A. Năm\nB. Sáu\nC. Tám\nD. Chín\n\nPhần II. Vận dụng\nCâu 1. Một nửa\nĐáp án: 1/2",
    );
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên bộ câu hỏi").fill("Kiểm tra số học");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  await expect(page.locator("[name=attemptLimit]")).toHaveCount(0);
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByRole("button", { name: "Xuất bản" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  join = (await page
    .getByRole("link", { name: "Liên kết tham gia" })
    .getAttribute("href"))!;
  await page.close();
  if (audit) mkdirSync(folder, { recursive: true });
});

for (const [width, height] of sizes)
  for (const role of ["guest", "student"]) {
    test(
      role +
        " " +
        width +
        "x" +
        height +
        " · làm bài, mất mạng, tiếp tục và làm lại",
      async ({ page: p, context }) => {
        const output = folder + "/after-" + role + "-" + width;
        await p.setViewportSize({ width, height });
        if (role === "student") await register(p, role);
        await p.goto(join);
        const start = p.getByRole("button", { name: "Bắt đầu luyện tập" });
        if (role === "guest")
          await p.getByLabel("Tên hiển thị").fill("Minh An");
        const layout = async () =>
          expect(
            await p.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          ).toBeLessThanOrEqual(0);
        await layout();
        if (role === "guest") await acceptLegal(p);
        await start.click();
        const cards = p.locator(".exam-question");
        const first = cards.first();
        const radios = first.getByRole("radio");
        await expect(cards).toHaveCount(1);
        await layout();
        const attempt = p.url(),
          orig = await first.locator("h2").innerText();
        const heights = await first
          .locator(".exam-option")
          .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().height));
        await radios.first().check();
        await context.setOffline(true);
        const check = p.getByRole("button", { name: "Kiểm tra", exact: true });
        await check.click();
        await expect(p.getByRole("alert")).toBeVisible();
        await expect(p.locator(".response")).toHaveCount(0);
        await context.setOffline(false);
        await p.reload();
        await expect(radios.first()).toBeChecked();
        await check.click();
        await expect(p.locator(".response")).toBeVisible();
        await layout();
        await p.reload();
        await expect(p.locator(".response")).toBeVisible();
        await p.getByRole("button", { name: "Câu tiếp theo" }).click();
        await expect(first.locator("h2")).not.toHaveText(orig);
        await p.getByRole("button", { name: "Bỏ qua" }).click();
        await p.getByLabel("Trả lời ngắn").fill("0,5");
        await check.click();
        await p
          .getByRole("button", { name: "Hoàn thành", exact: true })
          .click();
        await expect(p.locator(".result-summary")).toBeVisible();
        await layout();
        await p
          .getByRole("link", { name: "Luyện tập lại", exact: true })
          .click();
        if (role === "guest") await acceptLegal(p);
        await start.click();
        await expect(cards).toHaveCount(1);
        expect(p.url()).not.toEqual(attempt);
        const second = await first.locator("h2").innerText();
        expect(second).not.toEqual(orig);
        await p.getByRole("button", { name: "Danh sách câu hỏi" }).click();
        await expect(p.getByRole("dialog")).toBeVisible();
        await p.keyboard.press("Escape");
        await layout();
        if (audit) {
          await p.addScriptTag({
            path: require.resolve("axe-core/axe.min.js"),
          });
          const issues = await p.evaluate(async () =>
            (await (window as any).axe.run()).violations.map((v: any) => ({
              id: v.id,
              impact: v.impact,
              nodes: v.nodes.map((n: any) => [n.target, n.failureSummary]),
            })),
          );
          writeFileSync(
            output + ".json",
            JSON.stringify(
              {
                width,
                height,
                role,
                minHeight: Math.min(...heights),
                orig,
                second,
                issues,
              },
              null,
              2,
            ),
          );
          expect(
            issues.filter((v: any) =>
              ["critical", "serious"].includes(v.impact),
            ),
          ).toEqual([]);
        }
      },
    );
  }
