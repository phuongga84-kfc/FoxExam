import { test, expect, button } from "./fixture";
import axe from "axe-core";
test("Bố cục, tương phản và hiệu năng trên các trang FoxExam", async ({
  user,
}, info) => {
  test.setTimeout(240000);
  const { page: p } = await user("layout", "teacher");
  const rows: any[] = [];
  await p.addInitScript(() => {
    (window as any).cls = 0;
    new PerformanceObserver((list) =>
      list.getEntries().forEach((v: any) => {
        if (!v.hadRecentInput) (window as any).cls += v.value;
      }),
    ).observe({ type: "layout-shift", buffered: true });
  });
  for (const path of [
    "",
    "classes",
    "exams",
    "results",
    "statistics",
    "account",
    "essays",
    "exams/new",
  ]) {
    await p.goto("/app/" + path);
    await p.locator("main").waitFor();
    await expect(p.locator(".skeleton")).toHaveCount(0);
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
        const stats = await p.evaluate(() => ({
          cls: (window as any).cls,
          load: Math.round(
            (
              performance.getEntriesByType(
                "navigation",
              )[0] as PerformanceNavigationTiming
            ).loadEventEnd,
          ),
          overflow: document.documentElement.scrollWidth - innerWidth,
        }));
        const violations =
          width === 1366 || width === 390
            ? await p.evaluate(async () => {
                const out = await (window as any).axe.run(document, {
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
                });
                return out.violations.map((v: any) => [
                  v.id,
                  v.impact,
                  v.nodes.length,
                  v.nodes[0].target,
                ]);
              })
            : [];
        rows.push({ path, width, mode, ...stats, violations });
        if (
          stats.overflow > 1 ||
          violations.length ||
          width === 390 ||
          width === 1366
        )
          await p.screenshot({
            path: info.outputPath(
              (path || "app").replace("/", "-") +
                "-" +
                width +
                "-" +
                mode +
                ".png",
            ),
            fullPage: true,
          });
        expect.soft(stats.overflow, path + " " + width).toBeLessThanOrEqual(1);
      }
    }
  }
  await info.attach("accessibility", {
    body: JSON.stringify(rows),
    contentType: "application/json",
  });
  expect(rows.flatMap((x) => x.violations)).toEqual([]);
});
