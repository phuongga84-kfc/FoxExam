import { expect, type Page } from "@playwright/test";

export const consent = {
  adult: true,
  terms: true,
  privacy: true,
  termsVersion: "1.0",
  privacyVersion: "1.0",
};

export async function acceptLegal(page: Page) {
  const checks = page.locator(".legal-consent input[type=checkbox]");
  await expect(checks).toHaveCount(3);
  await expect(page.locator(".legal-consent input:checked")).toHaveCount(0);
  for (const box of await checks.all()) await box.check();
}
