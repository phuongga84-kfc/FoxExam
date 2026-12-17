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
    .getByLabel("Văn bản đề thi")
    .fill(
      "Phần I. Trắc nghiệm\nCâu 1. Chọn số chẵn\n*A. Hai\nB. Ba\nC. Năm\nD. Bảy\n\nCâu 2. Chọn số nguyên tố\n*A. Năm\nB. Sáu\nC. Tám\nD. Chín\n\nPhần II. Vận dụng\nCâu 1. Một nửa\nĐáp án: 1/2",
    );
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên đề thi").fill("Kiểm tra số học");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  await expect(
    page.getByText("Không giới hạn lượt làm bài", { exact: true }),
  ).toBeVisible();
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
        const start = p.getByRole("button", { name: "Bắt đầu làm bài" });
        if (role === "guest")
          await p.getByLabel("Tên hiển thị").fill("Minh An");
        await expect(
          p.getByText("Không giới hạn", { exact: true }),
        ).toBeVisible();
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
        const mark = first.getByRole("button", { name: /Đánh dấu câu/ });
        const order = async () =>
          cards.evaluateAll((els) =>
            els.map((el) => ({
              question: el.querySelector("h2[id]")!.textContent,
              options: [
                ...el.querySelectorAll(".exam-option span:nth-child(3)"),
              ].map((o) => o.textContent),
            })),
          );
        await expect(cards).toHaveCount(3);
        const attempt = p.url();
        const orig = await order();
        await expect(radios).toHaveCount(4);
        await expect(first.locator(".exam-option").first()).toBeInViewport();
        await first.locator(".exam-option").first().click();
        await expect(radios.first()).toBeChecked();
        await layout();
        if (audit)
          await p.screenshot({ path: output + ".png", animations: "disabled" });
        await expect(p.getByText("Đã đồng bộ")).toBeVisible();
        const heights = await p
          .locator(
            ".exam-option, .exam-question header button, .exam-nav button:visible, .exam-submit button",
          )
          .evaluateAll((els) =>
            els.map((el) => el.getBoundingClientRect().height),
          );
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
        await context.setOffline(true);
        await first.locator(".exam-option").nth(1).click();
        await expect(radios.nth(1)).toBeChecked();
        await mark.click();
        await expect(mark).toHaveAttribute("aria-pressed", "true");
        await expect(
          p.getByText(/Mất kết nối|ngoại tuyến|mất mạng/i),
        ).toBeVisible();
        await context.setOffline(false);
        await expect(p.getByText("Đã đồng bộ")).toBeVisible();
        const next = p.getByRole("button", {
          name: "Câu tiếp theo",
          exact: true,
        });
        const prev = p.getByRole("button", { name: "Câu trước", exact: true });
        await next.click();
        await expect(prev).toBeEnabled();
        await prev.click();
        await expect(prev).toBeDisabled();
        await p.reload();
        await expect(radios.nth(1)).toBeChecked();
        await expect(mark).toHaveAttribute("aria-pressed", "true");
        expect(await order()).toEqual(orig);
        const drawer = p.getByRole("button", { name: "Mở danh sách câu hỏi" });
        const mobile = await drawer.isVisible();
        const map = mobile
          ? p.getByRole("dialog")
          : p.getByRole("complementary");
        if (mobile) await drawer.click();
        await expect(map.getByRole("checkbox")).not.toBeChecked();
        await map
          .getByRole("button", { name: "Đã đánh dấu", exact: true })
          .click();
        await expect(map.locator(".exam-index button")).toHaveCount(1);
        await map
          .getByRole("button", { name: "Chưa trả lời", exact: true })
          .click();
        await expect(map.locator(".exam-index button")).toHaveCount(2);
        await layout();
        if (audit && role === "guest")
          await p.screenshot({
            path: output + "-index.png",
            animations: "disabled",
          });
        await map
          .getByRole("button", { name: "Câu chưa trả lời tiếp theo" })
          .click();
        await expect(cards.nth(1)).toBeFocused();
        if (mobile) await drawer.click();
        await map
          .getByRole("button", { name: "Đã đánh dấu", exact: true })
          .click();
        await map.locator(".exam-index button").click();
        await expect(first).toBeFocused();
        const submit = p.getByRole("button", { name: "Nộp bài", exact: true });
        await submit.click();
        const dialog = p.getByRole("dialog");
        await expect(dialog.locator("dd")).toHaveText([
          "1/3",
          "2",
          "1",
          /\d+:\d+:\d+/,
        ]);
        if (audit && role === "guest")
          await p.screenshot({
            path: output + "-confirm.png",
            animations: "disabled",
          });
        await dialog.getByRole("button", { name: "Tiếp tục làm bài" }).click();
        await submit.click();
        await dialog.getByRole("button", { name: "Xác nhận" }).click();
        await expect(p.locator(".result-summary")).toBeVisible();
        await layout();
        await p.getByRole("link", { name: "Làm lại đề", exact: true }).click();
        if (role === "guest") await acceptLegal(p);
        await start.click();
        await expect(cards).toHaveCount(3);
        expect(p.url()).not.toEqual(attempt);
        const second = await order();
        expect(second[0].question).toEqual(orig[1].question);
        expect(second[1].question).toEqual(orig[0].question);
        for (const i of [0, 1]) {
          expect(second[i].options).toHaveLength(4);
          expect(second[i].options).not.toEqual(orig[1 - i].options);
        }
        if (mobile) await drawer.click();
        await map.getByRole("checkbox").check();
        if (mobile)
          await map.getByRole("button", { name: "Đóng danh sách" }).click();
        await first.locator(".exam-option").first().click();
        await expect(cards.nth(1)).toBeFocused();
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
