import { chromium } from "file:///C:/Users/Administrator/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright/index.mjs";
import { mkdir } from "node:fs/promises";

const base = process.env.BASE || "https://ghostdorm.magpie-artex.de5.net";
const password = process.env.ADMIN_PASSWORD;
const OUT = "C:/Users/Administrator/.capy/work/dorm-shots";
await mkdir(OUT, { recursive: true });

async function login() {
  const res = await fetch(base + "/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  return (res.headers.get("set-cookie") || "").split(";")[0];
}
const cookie = await login();

async function setSettings(body) {
  await fetch(base + "/api/admin/settings", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
await setSettings({ announcement: "本周五 23:00 停服更新，双人房间会提前 10 分钟关闭", maintenance: false });

const sockets = [];
function openRoom(code, as, name) {
  return new Promise((resolve) => {
    const ws = new WebSocket(base.replace(/^http/, "ws") + "/api/room/" + code + "/ws?as=" + as + "&name=" + encodeURIComponent(name));
    ws.addEventListener("open", () => ws.send(JSON.stringify({ t: "hello", name })));
    ws.addEventListener("error", () => resolve(null));
    setTimeout(() => resolve(ws), 500);
  });
}
const duoCode = "SH" + Math.random().toString(36).slice(2, 6).toUpperCase();
for (const [as, name] of [
  ["host", "梁梁"],
  ["guest", "室友阿七"],
]) {
  const ws = await openRoom(duoCode, as, name);
  if (ws) sockets.push(ws);
  await new Promise((r) => setTimeout(r, 250));
}
const code2 = "SH" + Math.random().toString(36).slice(2, 6).toUpperCase();
const solo = await new Promise((resolve) => {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/api/room/" + code2 + "/ws?as=host&name=夜班宿管");
  ws.addEventListener("open", () => ws.send(JSON.stringify({ t: "hello", name: "夜班宿管" })));
  setTimeout(() => resolve(ws), 400);
});
sockets.push(solo);

const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(base + "/admin", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/admin-0-login.png` });
await page.fill("#password", password);
await page.click("#login-btn");
await page.waitForFunction(() => !document.getElementById("app").hidden, { timeout: 15000 });
await page.waitForTimeout(2600);
await page.screenshot({ path: `${OUT}/admin-1-overview.png` });

await page.click('.tab[data-tab="rooms"]');
await page.waitForTimeout(2200);
await page.screenshot({ path: `${OUT}/admin-2-rooms.png` });

await page.click('.tab[data-tab="settings"]');
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/admin-3-settings.png` });

const game = await ctx.newPage();
await game.goto(base + "/", { waitUntil: "networkidle" });
await game.waitForTimeout(600);
await game.screenshot({ path: `${OUT}/admin-4-home-announce.png` });

console.log(errors.length ? errors.join("\n") : "no page errors");
await browser.close();
await setSettings({ announcement: "" });
for (const ws of sockets) ws.close();
console.log("cleaned up");
