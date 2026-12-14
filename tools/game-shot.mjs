import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const out = "C:/Users/Administrator/.capy/work/dorm-shots/";
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(800);

await page.click('[data-char="reddress"]');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}pick-reddress.png` });

await page.click("#btn-solo");
await page.waitForTimeout(2600);
const info = await page.evaluate(() => {
  const S = window.__dorm.S;
  const p = S.game && S.game.players[0];
  return {
    screen: window.__dorm.ui.screen,
    char: p && p.char,
    doorMax: p && Math.round(p.door.maxHp * 10) / 10,
    mods: p && p.mods,
    wave: S.game && S.game.wave,
    ghosts: S.game && S.game.ghosts.length,
  };
});
await page.screenshot({ path: `${out}game-reddress.png` });

await page.click("#btn-pause");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}game-pause.png` });
await page.click("#btn-quit");
await page.waitForTimeout(700);
const home = await page.evaluate(() => {
  const p = window.__dorm.profile;
  return { hasRun: Boolean(p.run), char: p.char, best: document.getElementById("home-best").textContent };
});
await page.screenshot({ path: `${out}home-resume.png` });

console.log(JSON.stringify({ info, home, errors }, null, 1));
await browser.close();
