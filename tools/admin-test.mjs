const base = process.env.BASE || "http://127.0.0.1:8787";
const password = process.env.ADMIN_PASSWORD || "";
let fails = 0;
function check(name, ok, detail) {
  if (!ok) fails += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail !== undefined ? ` · ${detail}` : ""}`);
}

async function post(path, body, headers = {}) {
  return fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body || {}),
  });
}

function openRoom(code, as) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${base.replace(/^http/, "ws")}/api/room/${code}/ws?as=${as}&name=${as}`);
    const timer = setTimeout(() => reject(new Error("ws timeout")), 8000);
    const events = [];
    ws.addEventListener("open", () => ws.send(JSON.stringify({ t: "hello", name: as })));
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      events.push(msg);
      if (msg.t === "welcome") {
        clearTimeout(timer);
        resolve({ ws, events, send: (p) => ws.send(JSON.stringify({ t: "relay", payload: p })) });
      }
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("ws error"));
    });
  });
}

function waitClose(handle, ms = 4000) {
  return new Promise((resolve) => {
    const done = () => resolve(true);
    handle.ws.addEventListener("close", done, { once: true });
    setTimeout(() => resolve(false), ms);
  });
}

const wrong = await post("/api/admin/login", { password: "wrong-password-xyz" });
check("错密码 401", wrong.status === 401, wrong.status);

const login = await post("/api/admin/login", { password });
const raw = login.headers.get("set-cookie") || "";
const cookie = raw.split(";")[0];
check("登录成功 + HttpOnly cookie", login.status === 200 && /HttpOnly/i.test(raw) && cookie.includes("gd_admin="), `${login.status} ${raw.slice(0, 28)}…`);

const H = { cookie };
check("未带 cookie 被拒", (await fetch(base + "/api/admin/overview")).status === 401);
check("/me 通过", (await fetch(base + "/api/admin/me", { headers: H })).ok);

const overview = await (await fetch(base + "/api/admin/overview", { headers: H })).json();
check("概览字段齐全", typeof overview.rooms === "number" && typeof overview.players === "number", JSON.stringify({ rooms: overview.rooms, players: overview.players, supa: overview.supabase }));

const code = "AD" + Math.random().toString(36).slice(2, 6).toUpperCase();
const host = await openRoom(code, "host");
const guest = await openRoom(code, "guest");
await new Promise((r) => setTimeout(r, 300));

const rooms = await (await fetch(base + "/api/admin/rooms", { headers: H })).json();
const room = (rooms.rooms || []).find((r) => r.code === code);
check("房间出现在后台列表", Boolean(room) && room.live === 2, JSON.stringify(room && { live: room.live, players: room.players }));

const kick = await post(`/api/admin/rooms/${code}/kick`, { role: "guest" }, H);
const guestClosed = await waitClose(guest);
check("踢室友：接口 ok 且连接断开", kick.ok && guestClosed);

const hostAlpha = await openRoom("ZZ" + Math.random().toString(36).slice(2, 6).toUpperCase(), "host");
const closeRes = await post(`/api/admin/rooms/${code}/close`, {}, H);
const closeBody = await closeRes.json().catch(() => ({}));
const hostClosed = await waitClose(host, 6000);
const closedMsg = host.events.some((m) => m.t === "admin-close");
check("解散房间：发送 admin-close 并断开", closeRes.ok && hostClosed, `status=${closeRes.status} body=${JSON.stringify(closeBody)} closed=${hostClosed} notify=${closedMsg}`);
hostAlpha.ws.close();

const banCode = "BN" + Math.random().toString(36).slice(2, 6).toUpperCase();
const ban = await post("/api/admin/ban", { code: banCode, on: true }, H);
const bannedProbe = await fetch(`${base}/api/room/${banCode}/ws?as=host`);
check("封禁后建房被拒 403", ban.ok && bannedProbe.status === 403, bannedProbe.status);
await post("/api/admin/ban", { code: banCode, on: false }, H);
const unbanProbe = await fetch(`${base}/api/room/${banCode}/ws?as=host`);
check("解封后可建房", unbanProbe.ok, unbanProbe.status);

const ann = "今晚 23:00 停机维护，" + code;
await post("/api/admin/settings", { announcement: ann }, H);
const cfg1 = await (await fetch(base + "/api/config")).json();
check("公告下发到前端配置", cfg1.announcement === ann, cfg1.announcement);

await post("/api/admin/settings", { maintenance: true }, H);
const maintProbe = await fetch(`${base}/api/room/MT${Date.now().toString(36).toUpperCase().slice(0, 6)}/ws?as=host`);
const cfg2 = await (await fetch(base + "/api/config")).json();
check("维护模式：拒绝建房 + 配置标记", maintProbe.status === 503 && cfg2.maintenance === true, `${maintProbe.status} maintenance=${cfg2.maintenance}`);
await post("/api/admin/settings", { maintenance: false, announcement: "" }, H);

const savesRes = await fetch(base + "/api/admin/saves?limit=5", { headers: H });
const saves = await savesRes.json();
check("云存档列表（service key）", savesRes.ok && Array.isArray(saves.saves), savesRes.status === 501 ? "501 未配置" : `count=${saves.saves ? saves.saves.length : "?"}`);

const audit = await (await fetch(base + "/api/admin/audit", { headers: H })).json();
check("审计有记录", Array.isArray(audit.audit) && audit.audit.length > 0, audit.audit && audit.audit.length);
check("审计记到了踢人/封禁", (audit.audit || []).some((a) => a.action === "kick") && (audit.audit || []).some((a) => a.action === "ban"));

const logout = await post("/api/admin/logout", {}, H);
check("退出后 cookie 失效", logout.ok && (await fetch(base + "/api/admin/overview", { headers: H })).status === 401);

console.log(fails ? `\n${fails} 项失败` : "\n全部通过");
process.exit(fails ? 1 : 0);
