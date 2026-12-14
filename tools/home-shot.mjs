import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const out = "C:/Users/Administrator/.capy/work/dorm-shots/";

const browser = await chromium.launch({ channel: "chrome" });
const shots = [
  { name: "home-desktop", w: 1280, h: 860, mobile: false },
  { name: "home-phone", w: 390, h: 844, mobile: true },
];
const errors = [];

for (const s of shots) {
  const ctx = await browser.newContext({
    viewport: { width: s.w, height: s.h },
    deviceScaleFactor: 2,
    isMobile: s.mobile,
    hasTouch: s.mobile,
  });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${s.name}] ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`[${s.name}] pageerror ${e.message}`));
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}${s.name}.png` });
  if (s.mobile) {
    await page.screenshot({ path: `${out}${s.name}-full.png`, fullPage: false });
  }
  await ctx.close();
}

await browser.close();
console.log(errors.length ? errors.join("\n") : "no console errors");
