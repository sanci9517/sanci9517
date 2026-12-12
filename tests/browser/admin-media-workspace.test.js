import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const htmlPath = new URL("../../public/admin-media.html", import.meta.url);
const scriptPath = new URL("../../public/assets/admin-media-workspace.js", import.meta.url);

test("media workspace separates library, upload, retention and read-only audits into accessible tabs", async t => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROMIUM_PATH || undefined,
    args: ["--no-sandbox"]
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const html = (await readFile(htmlPath, "utf8"))
    .replace(/<link[^>]+>/gu, "")
    .replace(/<script[^>]+><\/script>/gu, "");
  const js = await readFile(scriptPath, "utf8");
  await page.setContent(html);
  assert.equal(await page.locator(".media-workspace-tabs").isVisible(), false, "nonfunctional tabs stay hidden before enhancement");
  for (const panelId of ["mediaLibraryPanel", "mediaUploadPanel", "mediaRetentionPanel", "mediaIntegrityPanel"]) {
    assert.equal(await page.locator(`#${panelId}`).isVisible(), true, "all operations remain available without JavaScript");
  }
  await page.addScriptTag({ content: js });
  assert.equal(await page.locator(".media-workspace-tabs").isVisible(), true);

  const tabs = page.getByRole("tab");
  assert.equal(await tabs.count(), 4);
  assert.equal(await page.locator('.media-workspace-tabs').evaluate(el => getComputedStyle(el).display), 'flex', 'workspace tabs match the compact v3 strip');
  assert.equal(await page.locator("#media-library-tab").getAttribute("aria-selected"), "true");
  assert.equal(await page.locator("#mediaLibraryPanel").getAttribute("aria-labelledby"), "media-library-tab");
  assert.equal(await page.locator("#mediaLibraryPanel").isVisible(), true);
  assert.equal(await page.locator("#mediaUploadPanel").isVisible(), false);
  assert.equal(await page.locator("#mediaRetentionPanel").isVisible(), false);
  assert.equal(await page.locator("#mediaIntegrityPanel").isVisible(), false);
  assert.ok(await page.locator("#mediaLibraryPanel #mediaSearch").isVisible(), "the default library tab retains its filter");

  await page.locator("#media-upload-tab").click();
  assert.equal(new URL(page.url()).hash, "#mediaUploadPanel");
  assert.equal(await page.locator("#media-upload-tab").getAttribute("aria-selected"), "true");
  assert.equal(await page.locator("#mediaUploadPanel").getAttribute("aria-labelledby"), "media-upload-tab");
  assert.equal(await page.locator("#mediaUploadPanel").isVisible(), true);
  assert.equal(await page.locator("#mediaLibraryPanel").isVisible(), false);
  assert.equal(await page.locator("#mediaWorkspacePanels").getAttribute("data-workspace-single"), "true");
  assert.ok(await page.locator("#mediaUploadPanel #uploadForm").isVisible(), "upload controls remain reachable in their own workspace");

  await page.locator("#media-upload-tab").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("#media-retention-tab").getAttribute("aria-selected"), "true");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "media-retention-tab");
  assert.equal(await page.locator("#mediaRetentionPanel").isVisible(), true);
  assert.ok(await page.locator("#mediaRetentionPanel #retentionRequests").count());

  await page.evaluate(() => { location.hash = "#mediaIntegrityPanel"; });
  await page.waitForFunction(() => document.querySelector("#media-integrity-tab")?.getAttribute("aria-selected") === "true");
  assert.equal(await page.locator("#mediaIntegrityPanel [data-audit-start]").count(), 2);
  assert.equal(await page.locator("#mediaRetentionPanel").isVisible(), false);

  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#media-retention-tab")?.getAttribute("aria-selected") === "true");
  assert.equal(new URL(page.url()).hash, "#mediaRetentionPanel", "browser history restores the prior workspace tab");

  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await page.locator("#mediaRetentionPanel").evaluate(el => getComputedStyle(el).animationName), "none");
  for (const width of [320, 390, 768, 1366, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    assert.ok(overflow.scroll <= overflow.width + 2, `media workspace fits ${width}px: ${JSON.stringify(overflow)}`);
    assert.equal(await page.getByRole("tab", { name: /Tárolóellenőrzés/ }).isVisible(), true);
    assert.ok(await page.locator('.media-workspace-tabs').evaluate(el => el.getBoundingClientRect().width <= innerWidth), `tab strip fits ${width}px`);
  }
});
