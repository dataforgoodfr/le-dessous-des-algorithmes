import { test as base, chromium, type BrowserContext } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expectSunflowerOpensPopup } from "./bluesky-scenario";

const extensionPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../dist/chrome",
);

const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use) => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "algo-chrome-"));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: "chromium",
      headless: true,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
    await use(context);
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  },
});

test("Chrome: la fleur apparaît sur Bluesky et ouvre la popup", async ({ context }) => {
  const page = await context.newPage();
  await expectSunflowerOpensPopup(page);
});
