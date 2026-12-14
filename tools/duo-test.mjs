import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";
import { mkdir } from "node:fs/promises";

const OUT = "C:/Users/Administrator/.capy/work/dorm-shots";
await mkdir(OUT, { recursive: true });
const base = process.env.BASE || "http://127.0.0.1:8787";
const errors = [];

const proxy = process.env.PROXY;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  proxy: proxy ? { server: proxy, bypass: "127.0.0.1,localhost" } : undefined,
});

async function make(name, viewport, scale, mobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${name}] ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  return { ctx, page };
}

const host = await make("host", { width: 1280, height: 800 }, 1, false);
const guest = await make("guest", { width: 390, height: 844 }, 2, true);

// 房主建房
await host.page.click('#screen-home [data-go="duo"]');
await host.page.waitForTimeout(300);
await host.page.click("#btn-host");
await host.page.waitForFunction(() => {
  const el = document.getElementById("lobby-code");
  return el && el.textContent.trim().length >= 4 && el.textContent.trim() !== "------";
}, { timeout: 20000 });
await host.page.waitForFunction(
  () => (document.getElementById("lobby-status")?.textContent || "").includes("房间开好了"),
  { timeout: 20000 },
);
const code = (await host.page.textContent("#lobby-code")).trim();
console.log("room code:", code, "status:", (await host.page.textContent("#lobby-status")).trim());
await host.page.screenshot({ path: `${OUT}/duo-1-host-lobby.png` });

// 室友加入
await guest.page.click('#screen-home [data-go="duo"]');
await guest.page.waitForTimeout(300);
await guest.page.fill("#join-code", code);
await guest.page.click("#btn-join");
await guest.page.waitForFunction(() => document.querySelector("#screen-lobby").classList.contains("active"), { timeout: 15000 });
await guest.page.waitForTimeout(1200);
await guest.page.screenshot({ path: `${OUT}/duo-2-guest-lobby.png` });
console.log("guest status:", (await guest.page.textContent("#lobby-status")).trim());

await host.page.waitForTimeout(900);
const startDisabled = await host.page.getAttribute("#btn-start-duo", "disabled");
console.log("host start disabled:", startDisabled);
await host.page.screenshot({ path: `${OUT}/duo-3-host-ready.png` });

// 开局
await host.page.click("#btn-start-duo");
await host.page.waitForTimeout(2500);
await host.page.screenshot({ path: `${OUT}/duo-4-host-game.png` });
await guest.page.screenshot({ path: `${OUT}/duo-5-guest-game.png` });

const readHud = async (page) =>
  page.evaluate(() => ({
    wave: document.querySelector("#chip-wave")?.textContent || "",
    coins: document.querySelector("#chip-coins b")?.textContent || "",
    rival: document.querySelector("#chip-rival")?.textContent || "",
    screen: document.querySelector(".screen.active")?.id || "",
  }));

console.log("host hud:", await readHud(host.page));
console.log("guest hud:", await readHud(guest.page));

// 室友操作：点第一个炮位 → 选机枪
await guest.page.click("#actions .act:nth-child(3)");
await guest.page.waitForTimeout(500);
await guest.page.screenshot({ path: `${OUT}/duo-6-guest-sheet.png` });
await guest.page.click(".sheet-opt:first-of-type");
await guest.page.waitForTimeout(1500);
await guest.page.screenshot({ path: `${OUT}/duo-7-guest-built.png` });
await host.page.screenshot({ path: `${OUT}/duo-8-host-sees.png` });

const turretText = async (page) =>
  page.evaluate(() => document.querySelectorAll("#actions .act")[2]?.textContent || "");
console.log("guest slot1 card:", (await turretText(guest.page)).replace(/\s+/g, " "));
console.log("host sees guest hud:", await readHud(host.page));

// 等一波
await host.page.waitForTimeout(14000);
await host.page.screenshot({ path: `${OUT}/duo-9-host-wave.png` });
await guest.page.screenshot({ path: `${OUT}/duo-10-guest-wave.png` });
console.log("host hud later:", await readHud(host.page));
console.log("guest hud later:", await readHud(guest.page));

// 房主强制结束这一局：两端都应该进结算
await host.page.evaluate(() => {
  const g = window.__dorm.S.game;
  g.players[1].alive = false;
  g.players[1].door.hp = 0;
  g.winner = 0;
  g.status = "over";
});
await host.page.waitForTimeout(900);
console.log("host over:", await host.page.evaluate(() => ({
  screen: document.querySelector(".screen.active")?.id,
  title: document.querySelector("#over-title")?.textContent,
})));
console.log("guest over:", await guest.page.evaluate(() => ({
  screen: document.querySelector(".screen.active")?.id,
  title: document.querySelector("#over-title")?.textContent,
})));
await host.page.screenshot({ path: `${OUT}/duo-11-host-over.png` });
await guest.page.screenshot({ path: `${OUT}/duo-12-guest-over.png` });

// 房主断线 → 室友应收到提示
await host.ctx.close();
await guest.page.waitForTimeout(1500);
console.log("guest after host close:", await readHud(guest.page));

await guest.ctx.close();
await browser.close();
console.log(errors.length ? errors.join("\n") : "no console errors");
