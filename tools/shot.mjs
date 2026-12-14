import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";
import { mkdir } from "node:fs/promises";

const OUT = "C:/Users/Administrator/.capy/work/dorm-shots";
await mkdir(OUT, { recursive: true });

const base = process.env.BASE || "http://127.0.0.1:8788";
const errors = [];

const proxy = process.env.PROXY;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  proxy: proxy ? { server: proxy, bypass: "127.0.0.1,localhost" } : undefined,
});

async function session({ name, viewport, scale = 1, script }) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: scale,
    isMobile: viewport.width < 600,
    hasTouch: viewport.width < 600,
  });
  const page = await ctx.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`[${name}] console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`[${name}] pageerror: ${err.message}`));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}-0-home.png` });
  await script(page, name);
  await ctx.close();
}

await session({
  name: "desktop",
  viewport: { width: 1280, height: 800 },
  script: async (page, name) => {
    await page.click("#btn-solo");
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${OUT}/${name}-1-game.png` });
    await page.click("#actions .act:nth-child(3)");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}-2-sheet.png` });
    await page.click(".sheet-opt:first-of-type");
    await page.waitForTimeout(900);
    await page.click("#actions .act:nth-child(1)");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${name}-3-built.png` });
    await page.waitForTimeout(9000);
    await page.screenshot({ path: `${OUT}/${name}-4-wave.png` });
    await page.click("#btn-pause");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}-5-pause.png` });
    await page.click("#btn-quit");
    await page.waitForTimeout(500);
    await page.click('[data-go="save"]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}-6-save.png` });
    await page.click("#screen-save .back-btn");
    await page.waitForTimeout(300);
    await page.click('[data-go="settings"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${name}-7-settings.png` });
    await page.click("#screen-settings .back-btn");
    await page.waitForTimeout(300);
    await page.click('[data-go="duo"]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}-8-duo.png` });
  },
});

await session({
  name: "phone",
  viewport: { width: 390, height: 844 },
  scale: 2,
  script: async (page, name) => {
    await page.click("#btn-solo");
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${OUT}/${name}-1-game.png` });
    await page.waitForTimeout(9000);
    await page.screenshot({ path: `${OUT}/${name}-2-wave.png` });
    await page.click("#actions .act:nth-child(3)");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}-3-sheet.png` });
  },
});

await session({
  name: "landscape",
  viewport: { width: 844, height: 390 },
  scale: 2,
  script: async (page, name) => {
    await page.click("#btn-solo");
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${name}-1-game.png` });
  },
});

await browser.close();
console.log(errors.length ? errors.join("\n") : "no console errors");
