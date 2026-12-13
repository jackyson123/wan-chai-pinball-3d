import { chromium } from "playwright";
import fs from "node:fs";

const PORT = process.env.PORT || 3411;
const BASE = `http://127.0.0.1:${PORT}?quality=${process.env.QUALITY || "low"}`;
const OUT = process.env.OUT || "/workspace/downloads";
fs.mkdirSync(OUT, { recursive: true });

const args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-lcd-text"];

const browser = await chromium.launch({ args });
const results = [];

async function shoot(name, viewport, steps) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.__pinball?.ready), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  if (steps) await steps(page);
  const path = `${OUT}/${name}.png`;
  await page.screenshot({ path, timeout: 120000, animations: "disabled" });
  const state = await page.evaluate(() => window.__pinball?.getState());
  const overflow = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  results.push({ name, viewport, path, errors, overflow, state });
  await ctx.close();
}

await shoot("wc-title-desktop", { width: 1440, height: 900 });
await shoot("wc-play-desktop", { width: 1440, height: 900 }, async (page) => {
  await page.getByTestId("start-button").click();
  await page.waitForTimeout(1400);
  await page.keyboard.down(" ");
  await page.waitForTimeout(900);
  await page.keyboard.up(" ");
  await page.waitForTimeout(2600);
});
await shoot("wc-play-mobile", { width: 390, height: 844 }, async (page) => {
  await page.getByTestId("start-button").click();
  await page.waitForTimeout(1200);
  await page.getByTestId("plunger").click();
  await page.waitForTimeout(2200);
});
await shoot("wc-play-tablet", { width: 980, height: 1400 }, async (page) => {
  await page.getByTestId("start-button").click();
  await page.waitForTimeout(1200);
  await page.keyboard.press(" ");
  await page.waitForTimeout(2200);
});

await browser.close();
console.log(JSON.stringify(results, null, 2));
