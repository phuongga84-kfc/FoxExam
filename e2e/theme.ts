import { expect, type Page } from "@playwright/test";
export async function checkTheme(page: Page, surface: string) {
  const original = page.viewportSize()!;
  try {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const dark of [false, true]) {
        await page.evaluate(
          (d) => document.documentElement.classList.toggle("dark", d),
          dark,
        );
        await expect(page.locator("html")).toHaveCSS(
          "background-color",
          dark ? "rgb(13, 25, 43)" : "rgb(243, 246, 251)",
        );
        await expect(page.locator(surface).first()).toHaveCSS(
          "background-color",
          dark ? "rgb(21, 36, 56)" : "rgb(255, 255, 255)",
        );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
        const primary = page.locator(".primary:visible").first();
        if (await primary.count())
          await expect(primary).toHaveCSS(
            "background-color",
            dark ? "rgb(46, 101, 214)" : "rgb(36, 91, 213)",
          );
        if (width === 1280 && (await page.locator(".side").count()))
          await expect(page.locator(".side")).toHaveCSS(
            "background-color",
            dark ? "rgb(9, 23, 44)" : "rgb(13, 32, 62)",
          );
      }
    }
  } finally {
    await page.evaluate(() =>
      document.documentElement.classList.remove("dark"),
    );
    await page.setViewportSize(original);
  }
}
