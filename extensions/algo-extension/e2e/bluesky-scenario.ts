import { expect, type Page } from "@playwright/test";

export async function expectSunflowerOpensPopup(page: Page) {
  await page.goto("https://bsky.app/", { waitUntil: "domcontentloaded" });

  const sunflower = page
    .locator('[data-testid^="feedItem-by-"][data-algo-badge]')
    .first()
    .getByRole("button", { name: "Le dessous des algorithmes" });
  await expect(sunflower).toBeVisible({ timeout: 60_000 });

  await sunflower.click();

  const popup = page.getByRole("dialog").filter({ hasText: "WIP" });
  await expect(popup).toBeVisible();
}
