import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";
const base = process.env.BASE || "https://ghostdorm.magpie-artex.de5.net";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];

async function newPage(name) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${name}] ${e.message}`));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  return { ctx, page };
}

// A：先打出一份成绩
const a = await newPage("A");
await a.page.click("#btn-solo");
await a.page.waitForTimeout(1500);
await a.page.evaluate(() => {
  const g = window.__dorm.S.game;
  g.waveStarted = 7;
  g.stats.kills = 11;
  g.players[0].kills = 11;
  g.status = "over";
});
await a.page.waitForTimeout(900);
await a.page.click("#btn-home");
await a.page.waitForTimeout(500);
console.log("A stats:", (await a.page.textContent("#home-stats")).replace(/\s+/g, " ").trim());

await a.page.click('[data-go="save"]');
await a.page.waitForTimeout(300);
await a.page.click("#btn-gen-code");
await a.page.waitForTimeout(1200);
const code = (await a.page.textContent("#save-code")).trim();
await a.page.click("#btn-upload");
await a.page.waitForTimeout(2500);
console.log("save code:", code, "| upload:", (await a.page.textContent("#toast")).trim());
console.log("cloud state:", (await a.page.textContent("#cloud-state")).trim());
await a.page.screenshot({ path: "C:/Users/Administrator/.capy/work/dorm-shots/cloud-upload.png" });

// B：全新浏览器上下文，用码接回
const b = await newPage("B");
await b.page.click('[data-go="save"]');
await b.page.waitForTimeout(300);
await b.page.fill("#restore-code", code);
await b.page.click("#btn-restore");
await b.page.waitForTimeout(2500);
console.log("B restore:", (await b.page.textContent("#toast")).trim());
await b.page.click("#screen-save .back-btn");
await b.page.waitForTimeout(600);
console.log("B stats:", (await b.page.textContent("#home-stats")).replace(/\s+/g, " ").trim());
await b.page.screenshot({ path: "C:/Users/Administrator/.capy/work/dorm-shots/cloud-restored.png" });

await browser.close();
console.log(errors.length ? errors.join("\n") : "no page errors");
