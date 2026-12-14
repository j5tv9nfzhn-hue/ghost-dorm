import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";
const proxy = process.env.PROXY;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  proxy: proxy ? { server: proxy, bypass: "127.0.0.1,localhost" } : undefined,
});
for (const [name, viewport, scale] of [
  ["desk", { width: 1280, height: 800 }, 1],
  ["phone", { width: 390, height: 844 }, 2],
]) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("http://127.0.0.1:8787/", { waitUntil: "networkidle" });
  await page.click('#screen-home [data-go="duo"]');
  await page.waitForTimeout(400);
  await page.fill("#join-code", "ABC234");
  await page.screenshot({ path: `C:/Users/Administrator/.capy/work/dorm-shots/duo-ui-${name}.png` });
  console.log(name, errs.length ? errs.join(" | ") : "ok");
  await ctx.close();
}
await browser.close();
