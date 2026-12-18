import { acceptLegal } from "../../e2e/consent";
import {
  test as base,
  expect,
  type Page,
  type BrowserContext,
} from "@playwright/test";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
export const run = "FOXTEST-" + randomUUID().slice(0, 8);
export const name = (suffix: string) => run + "-" + suffix;
export const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
export const link = (p: Page, name: string) =>
  p.getByRole("link", { name, exact: true });
export const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true });
export const response = (p: Page, end: string, method = "GET") =>
  p.waitForResponse(
    (r) =>
      r.request().method() === method &&
      new URL(r.url()).pathname.startsWith("/api/") &&
      new URL(r.url()).pathname.endsWith(end),
  );
type Sandbox = { mail: Map<string, string>; snapshot: () => Promise<any> };
type Actor = {
  page: Page;
  name: string;
  email: string;
  secret: string;
  ctx: BrowserContext;
};
export const test = base.extend<
  {
    user: (
      id: string,
      role?: "student" | "teacher" | "guest",
    ) => Promise<Actor>;
  },
  { sandbox: Sandbox }
>({
  sandbox: [
    async ({}, use) => {
      const child = fork("backend/test/browser-server.ts", [], {
        execArgv: ["--import", "tsx"],
        env: { ...process.env, FOX_QA_RUN: run },
      });
      const mail = new Map<string, string>();
      child.on("message", (m: any) => {
        if (m.type === "mail") mail.set(m.email, m.code);
      });
      try {
        const [ready] = await once(child, "message", {
          signal: AbortSignal.timeout(45000),
        });
        expect(ready.type).toBe("ready");
        await use({
          mail,
          async snapshot() {
            const next = once(child, "message", {
              signal: AbortSignal.timeout(5000),
            });
            child.send("summary");
            return (await next)[0];
          },
        });
      } finally {
        if (child.connected) {
          const exit = once(child, "exit");
          child.send("close");
          await exit;
        }
      }
    },
    { scope: "worker", auto: true, timeout: 60000 },
  ],
  user: async ({ browser, baseURL, sandbox }, use, info) => {
    const actors: Actor[] = [];
    const durations: number[] = [],
      errors: string[] = [],
      network: Record<string, number> = {};
    const origin = new URL(baseURL!);
    if (origin.hostname !== "127.0.0.1")
      throw Error("QA requires local isolated server");
    try {
      await use(async (id, role = "student") => {
        const ctx = await browser.newContext({
          baseURL,
          viewport: { width: 1366, height: 768 },
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(12000);
        page.setDefaultNavigationTimeout(45000);
        const a = {
          ctx,
          page,
          name: name(id),
          email: name(id).toLowerCase() + "@example.test",
          secret: randomUUID(),
        };
        actors.push(a);
        console.log("Actor", a.name);
        page.on("pageerror", (e) => errors.push(e.name));
        page.on("console", (m) => {
          if (
            m.type() === "error" &&
            !m.text().includes("Failed to load resource")
          )
            errors.push("console-error");
        });
        page.on("requestfinished", (r) => {
          const path = new URL(r.url()).pathname;
          if (!path.startsWith("/api/")) return;
          const ms = r.timing().responseEnd;
          if (ms >= 0) durations.push(ms);
        });
        page.on("response", (r) => {
          const path = new URL(r.url()).pathname;
          if (!path.startsWith("/api/")) return;
          const k =
            r.request().method() +
            " " +
            path
              .replace(/\/[a-f0-9-]{20,}/gi, "/:id")
              .replace(/\/code\/.+/, "/code/:code") +
            " " +
            r.status();
          network[k] = (network[k] || 0) + 1;
        });
        if (role === "guest") return a;
        await page.goto("/register");
        await field(page, "Họ và tên").fill(a.name);
        await field(page, "Email").fill(a.email);
        await field(page, "Mật khẩu").fill(a.secret);
        await field(page, "Nhập lại mật khẩu").fill(a.secret);
        await page.getByLabel("Loại tài khoản").selectOption(role);
        await acceptLegal(page);
        await button(page, "Đăng ký").click();
        await expect(
          page.locator(role === "teacher" ? ".metrics" : ".sl-metrics"),
        ).toBeVisible({ timeout: 12000 });
        await expect(page.locator(".side>small")).toContainText(
          role === "teacher" ? "GIÁO VIÊN" : "HỌC SINH",
        );
        return a;
      });
    } finally {
      durations.sort((a, b) => a - b);
      await info.attach("network-summary", {
        body: JSON.stringify({
          run,
          network,
          errors,
          requests: durations.length,
          p50: durations[Math.floor(durations.length * 0.5)],
          p95: durations[Math.floor(durations.length * 0.95)],
        }),
        contentType: "application/json",
      });
      for (const a of actors) {
        if (info.status !== info.expectedStatus && !a.page.isClosed())
          await a.page
            .screenshot({
              path: info.outputPath(a.name + ".png"),
              mask: [a.page.locator("input,code")],
              timeout: 2500,
            })
            .catch(() => {});
        await a.ctx.close();
      }
    }
  },
});
export { expect };
