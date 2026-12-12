import { test, expect } from "./fixture";
import axe from "axe-core";
// Trace only anonymous navigation, without submitting any credentials.
test.use({ trace: "on" });
test("Khách truy cập, điều hướng bàn phím và trang công khai", async ({
  page: p,
}, info) => {
  for (const path of [
    "/",
    "/login",
    "/register",
    "/forgot-password",
    "/verify-email",
    "/join",
    "/not-found",
  ]) {
    await p.goto(path);
    await p.locator("main h1").waitFor();
    if (path === "/") {
      await p.keyboard.press("Tab");
      await expect(p.locator(":focus")).toHaveCount(1);
    }
    await p.addScriptTag({ content: axe.source });
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1366, 768],
      [768, 1024],
      [390, 844],
      [360, 800],
    ]) {
      await p.setViewportSize({ width, height });
      for (const mode of ["light", "dark"] as const) {
        await p.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
        await expect(p.locator("html")).toHaveClass(
          mode === "dark" ? /dark/ : /^$/,
        );
        const overflow = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        const errors =
          width === 390
            ? await p.evaluate(async () =>
                (
                  await (window as any).axe.run(document, {
                    runOnly: {
                      type: "tag",
                      values: [
                        "wcag2a",
                        "wcag2aa",
                        "wcag21a",
                        "wcag21aa",
                        "wcag22aa",
                      ],
                    },
                  })
                ).violations.map((v: any) => [v.id, v.nodes[0].target]),
              )
            : [];
        if (errors.length || overflow > 1 || width === 390)
          await p.screenshot({
            path: info.outputPath(
              (path.slice(1) || "home") + "-" + width + "-" + mode + ".png",
            ),
            fullPage: true,
          });
        expect.soft(overflow, path).toBeLessThanOrEqual(1);
        expect.soft(errors, path + " " + mode).toEqual([]);
      }
    }
  }
  for (const url of [
    "/app",
    "/app/classes",
    "/app/exams/new",
    "/app/statistics",
    "/app/account",
  ]) {
    await p.goto(url);
    await expect(p).toHaveURL(/\/login$/);
  }
});
