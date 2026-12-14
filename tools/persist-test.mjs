import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";

const base = process.env.BASE || "http://127.0.0.1:8787";
const errors = [];
const proxy = process.env.PROXY;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  proxy: proxy ? { server: proxy, bypass: "127.0.0.1,localhost" } : undefined,
});
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});

await page.goto(base + "/", { waitUntil: "networkidle" });
console.log("fresh storage:", await page.evaluate(() => localStorage.getItem("ghostdorm.profile.v1")));

await page.click("#btn-solo");
await page.waitForTimeout(700);
const coins0 = await page.evaluate(() => window.__dorm.S.game.players[0].coins);
await page.click("#actions .act:nth-child(1)"); // 床
await page.waitForTimeout(500);
const coins1 = await page.evaluate(() => window.__dorm.S.game.players[0].coins);
const bedLvl = await page.evaluate(() => window.__dorm.S.game.players[0].bed.lvl);
console.log("bed upgrade:", { coins0: Math.floor(coins0), coins1: Math.floor(coins1), bedLvl });

await page.waitForTimeout(5600); // 触发一次自动存档
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
const contVisible = await page.isVisible("#btn-continue");
const contSub = await page.textContent("#continue-sub");
console.log("after reload:", { contVisible, contSub });
await page.screenshot({ path: "C:/Users/Administrator/.capy/work/dorm-shots/persist-1-home.png" });

await page.click("#btn-continue");
await page.waitForTimeout(700);
const resumed = await page.evaluate(() => {
  const g = window.__dorm.S.game;
  return g ? { bed: g.players[0].bed.lvl, coins: Math.floor(g.players[0].coins), wave: g.wave } : null;
});
console.log("resumed run:", resumed);

// 强制结束，检查统计与结算页
await page.evaluate(() => {
  const g = window.__dorm.S.game;
  g.waveStarted = 5;
  g.stats.kills = 7;
  g.players[0].kills = 7;
  g.status = "over";
});
await page.waitForTimeout(900);
console.log("over screen:", await page.isVisible("#screen-over"), "| badge:", await page.isVisible("#over-badge"));
await page.screenshot({ path: "C:/Users/Administrator/.capy/work/dorm-shots/persist-2-over.png" });

await page.click("#btn-home");
await page.waitForTimeout(500);
const stats = await page.evaluate(() => JSON.parse(localStorage.getItem("ghostdorm.profile.v1")).stats);
console.log("saved stats:", stats);
await page.screenshot({ path: "C:/Users/Administrator/.capy/work/dorm-shots/persist-3-stats.png" });

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(400);
console.log("home stats after reload:", (await page.textContent("#home-stats")).replace(/\s+/g, " ").trim());
console.log("continue hidden after finish:", !(await page.isVisible("#btn-continue")));

await browser.close();
console.log(errors.length ? errors.join("\n") : "no console errors");
