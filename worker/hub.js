import { DurableObject } from "cloudflare:workers";

const AUDIT_MAX = 80;
const FAIL_WINDOW = 10 * 60 * 1000;
const FAIL_MAX = 8;
const ROOM_TTL = 30 * 60 * 1000;

const AUTH_ITER = 100000;
const AUTH_FAIL_WINDOW = 10 * 60 * 1000;
const AUTH_FAIL_MAX = 5;
const AUTH_IP_MAX = 30;
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE = "gd_session";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DUMMY_SALT = "AAAAAAAAAAAAAAAAAAAAAA==";

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

function toB64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 1) text += String.fromCharCode(bytes[i]);
  return btoa(text);
}

function fromB64(value) {
  const text = atob(String(value || ""));
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i);
  return out;
}

async function passwordHash(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return new Uint8Array(bits);
}

async function sha256Hex(text) {
  const bits = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}

function sameBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

function randomCode(len = 10) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = "";
  for (let i = 0; i < len; i += 1) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function maskQQ(qq) {
  const text = String(qq || "");
  if (!text) return "***";
  if (text.length <= 6) return `${text.slice(0, 1)}***${text.slice(-1)}`;
  if (text.length <= 9) return `${text.slice(0, 2)}****${text.slice(-1)}`;
  return `${text.slice(0, 3)}****${text.slice(-2)}`;
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return "";
}

function sessionCookie(token, secure, maxAge) {
  const bits = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}

function validQQ(value) {
  return typeof value === "string" && /^[1-9]\d{4,11}$/.test(value);
}

function validPassword(value) {
  return typeof value === "string" && value.length >= 6 && value.length <= 64;
}

function accountView(account) {
  return {
    qq: account.qq,
    cloudCode: account.cloudCode,
    createdAt: account.createdAt,
    lastLogin: account.lastLogin,
  };
}

function uniqueCloudCode(data) {
  for (let i = 0; i < 8; i += 1) {
    const code = randomCode(10);
    if (!Object.values(data.accounts).some((account) => account.cloudCode === code)) return code;
  }
  return `GD${Date.now().toString(36).toUpperCase().slice(-8)}`.slice(0, 10);
}

function authLock(data, ip, qq, now) {
  const key = `${ip}|${qq}`;
  const ipKey = `${ip}|*`;
  for (const [k, max] of [[key, AUTH_FAIL_MAX], [ipKey, AUTH_IP_MAX]]) {
    const rec = data.authFails[k];
    if (rec && rec.count >= max && now - rec.first < AUTH_FAIL_WINDOW) {
      return Math.ceil((AUTH_FAIL_WINDOW - (now - rec.first)) / 1000);
    }
  }
  return 0;
}

function bumpAuthFail(data, ip, qq, now) {
  for (const [key, max] of [[`${ip}|${qq}`, AUTH_FAIL_MAX], [`${ip}|*`, AUTH_IP_MAX]]) {
    const rec = data.authFails[key];
    if (!rec || now - rec.first > AUTH_FAIL_WINDOW) data.authFails[key] = { first: now, count: 1 };
    else if (rec.count < max + 1) rec.count += 1;
  }
}

/**
 * 全局单例：房间注册表、封禁名单、公告/维护开关、登录失败计数、审计日志。
 * 只由 Worker 和其它 Durable Object 调用，外部访问不到。
 */
export class HubDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.data = null;
  }

  async load() {
    if (this.data) return this.data;
    const saved = (await this.ctx.storage.get("state")) || {};
    const now = Date.now();
    const rooms = saved.rooms || {};
    for (const [code, room] of Object.entries(rooms)) {
      if (now - (room.lastSeen || 0) > ROOM_TTL) delete rooms[code];
    }
    const sessions = saved.sessions || {};
    for (const [hash, session] of Object.entries(sessions)) {
      if (!session || session.exp <= now) delete sessions[hash];
    }
    const authFails = saved.authFails || {};
    for (const [key, rec] of Object.entries(authFails)) {
      if (!rec || now - rec.first > AUTH_FAIL_WINDOW) delete authFails[key];
    }
    const registers = saved.registers || {};
    for (const [key, rec] of Object.entries(registers)) {
      if (!rec || now - rec.first > 60 * 60 * 1000) delete registers[key];
    }
    this.data = {
      announcement: saved.announcement || "",
      maintenance: Boolean(saved.maintenance),
      banned: saved.banned || {},
      rooms,
      audit: Array.isArray(saved.audit) ? saved.audit.slice(0, AUDIT_MAX) : [],
      fails: saved.fails || {},
      accounts: saved.accounts || {},
      sessions,
      authFails: saved.authFails || {},
      registers: saved.registers || {},
      epoch: Number(saved.epoch) || 0,
    };
    return this.data;
  }

  async persist() {
    await this.ctx.storage.put("state", this.data);
  }

  async audit(entry) {
    const data = await this.load();
    data.audit.unshift({ at: Date.now(), ...entry });
    if (data.audit.length > AUDIT_MAX) data.audit.length = AUDIT_MAX;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const data = await this.load();
    const path = url.pathname;
    const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};

    if (path === "/auth/me" && request.method === "GET") {
      const token = readCookie(request, SESSION_COOKIE);
      if (!token) return json({ error: "auth-required" }, 401);
      const hash = await sha256Hex(token);
      const session = data.sessions[hash];
      if (!session || session.exp <= Date.now()) {
        if (session) {
          delete data.sessions[hash];
          await this.persist();
        }
        return json({ error: "auth-required" }, 401);
      }
      const account = data.accounts[session.qq];
      if (!account) {
        delete data.sessions[hash];
        await this.persist();
        return json({ error: "auth-required" }, 401);
      }
      return json({ ok: true, account: accountView(account) });
    }

    if (path === "/auth/register" && request.method === "POST") {
      const qq = String(body.qq || "").trim();
      const password = typeof body.password === "string" ? body.password : "";
      if (!validQQ(qq)) return json({ error: "bad-qq", message: "QQ 号要填 5–12 位数字" }, 400);
      if (!validPassword(password)) return json({ error: "bad-password", message: "密码至少 6 位" }, 400);
      if (data.accounts[qq]) return json({ error: "qq-taken", message: "这个 QQ 号已经注册过了" }, 409);
      const now = Date.now();
      const ip = request.headers.get("x-auth-ip") || "local";
      const reg = data.registers[ip];
      if (reg && now - reg.first < 60 * 60 * 1000 && reg.count >= 5) {
        return json({ error: "rate-limited", message: "这个网络注册太频繁，过一会儿再试", retryAfter: 3600 }, 429, {
          "retry-after": "3600",
        });
      }
      if (!reg || now - reg.first >= 60 * 60 * 1000) data.registers[ip] = { first: now, count: 1 };
      else reg.count += 1;
      let cloudCode = String(body.cloudCode || "").toUpperCase();
      if (!/^[A-Z0-9]{10}$/.test(cloudCode)) cloudCode = "";
      if (cloudCode && Object.values(data.accounts).some((account) => account.cloudCode === cloudCode)) cloudCode = "";
      if (!cloudCode) cloudCode = uniqueCloudCode(data);
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const hash = await passwordHash(password, salt, AUTH_ITER);
      data.accounts[qq] = {
        qq,
        hash: toB64(hash),
        salt: toB64(salt),
        iter: AUTH_ITER,
        cloudCode,
        createdAt: now,
        lastLogin: now,
      };
      const token = randomToken();
      data.sessions[await sha256Hex(token)] = { qq, at: now, exp: now + SESSION_TTL };
      for (const key of Object.keys(data.authFails)) if (key.endsWith(`|${qq}`)) delete data.authFails[key];
      await this.audit({ ip, action: "register", detail: `QQ ${maskQQ(qq)}` });
      await this.persist();
      return json(
        { ok: true, account: accountView(data.accounts[qq]) },
        200,
        { "set-cookie": sessionCookie(token, request.headers.get("x-auth-secure") === "1", SESSION_TTL / 1000) },
      );
    }

    if (path === "/auth/login" && request.method === "POST") {
      const qq = String(body.qq || "").trim();
      const password = typeof body.password === "string" ? body.password : "";
      if (!validQQ(qq) || !validPassword(password)) {
        return json({ error: "auth-failed", message: "QQ 号或密码不对" }, 401);
      }
      const now = Date.now();
      const ip = request.headers.get("x-auth-ip") || "local";
      const wait = authLock(data, ip, qq, now);
      if (wait > 0) {
        return json(
          { error: "rate-limited", message: `试错太多次，${Math.ceil(wait / 60)} 分钟后再试`, retryAfter: wait },
          429,
          { "retry-after": String(wait) },
        );
      }
      const account = data.accounts[qq];
      const salt = account ? fromB64(account.salt) : fromB64(DUMMY_SALT);
      const iterations = account ? Number(account.iter) || AUTH_ITER : AUTH_ITER;
      const hash = await passwordHash(password, salt, iterations);
      const ok = Boolean(account) && sameBytes(hash, fromB64(account.hash));
      if (!ok) {
        bumpAuthFail(data, ip, qq, now);
        await this.audit({ ip, action: "login-fail", detail: `QQ ${maskQQ(qq)}` });
        await this.persist();
        return json({ error: "auth-failed", message: "QQ 号或密码不对" }, 401);
      }
      delete data.authFails[`${ip}|${qq}`];
      account.lastLogin = now;
      const token = randomToken();
      data.sessions[await sha256Hex(token)] = { qq, at: now, exp: now + SESSION_TTL };
      await this.audit({ ip, action: "login", detail: `QQ ${maskQQ(qq)}` });
      await this.persist();
      return json(
        { ok: true, account: accountView(account) },
        200,
        { "set-cookie": sessionCookie(token, request.headers.get("x-auth-secure") === "1", SESSION_TTL / 1000) },
      );
    }

    if (path === "/auth/logout" && request.method === "POST") {
      const token = readCookie(request, SESSION_COOKIE);
      if (token) {
        const hash = await sha256Hex(token);
        if (data.sessions[hash]) {
          delete data.sessions[hash];
          await this.persist();
        }
      }
      return json({ ok: true }, 200, {
        "set-cookie": sessionCookie("", request.headers.get("x-auth-secure") === "1", 0),
      });
    }

    if (path === "/state") {
      return json({
        announcement: data.announcement,
        maintenance: data.maintenance,
        banned: Object.keys(data.banned),
        rooms: data.rooms,
        audit: data.audit,
      });
    }

    if (path === "/settings" && request.method === "POST") {
      if (typeof body.announcement === "string") data.announcement = body.announcement.slice(0, 200);
      if (typeof body.maintenance === "boolean") data.maintenance = body.maintenance;
      await this.audit({
        ip: body.ip || "",
        action: body.maintenance !== undefined ? "maintenance" : "announcement",
        detail: body.maintenance !== undefined ? (data.maintenance ? "开启维护" : "关闭维护") : data.announcement.slice(0, 40),
      });
      await this.persist();
      return json({ ok: true, announcement: data.announcement, maintenance: data.maintenance });
    }

    if (path === "/ban") {
      if (request.method === "GET") {
        return json({ banned: Boolean(data.banned[url.searchParams.get("code") || ""]) });
      }
      const code = String(body.code || "").toUpperCase();
      if (!/^[A-Z0-9]{4,12}$/.test(code)) return json({ error: "bad-code" }, 400);
      if (body.on) data.banned[code] = { at: Date.now(), reason: String(body.reason || "").slice(0, 80) };
      else delete data.banned[code];
      await this.audit({ ip: body.ip || "", action: body.on ? "ban" : "unban", target: code });
      await this.persist();
      return json({ ok: true, banned: Object.keys(data.banned) });
    }

    if (path === "/room" && request.method === "POST") {
      const code = String(body.code || "").toUpperCase();
      if (data.banned[code]) return json({ banned: true });
      data.rooms[code] = {
        code,
        players: Array.isArray(body.players) ? body.players.slice(0, 2) : [],
        count: Number(body.count) || 0,
        createdAt: data.rooms[code]?.createdAt || Date.now(),
        lastSeen: Date.now(),
      };
      await this.persist();
      return json({ ok: true, banned: false, maintenance: data.maintenance });
    }

    if (path === "/room-gone" && request.method === "POST") {
      delete data.rooms[String(body.code || "").toUpperCase()];
      await this.persist();
      return json({ ok: true });
    }

    if (path === "/epoch") {
      return json({ epoch: data.epoch });
    }

    if (path === "/session-bump" && request.method === "POST") {
      data.epoch += 1;
      await this.audit({ ip: body.ip || "", action: "logout", detail: "退出后台，所有会话失效" });
      await this.persist();
      return json({ ok: true, epoch: data.epoch });
    }

    if (path === "/login-status") {
      const rec = data.fails[url.searchParams.get("ip") || "unknown"];
      const locked = Boolean(rec && rec.count >= FAIL_MAX && Date.now() - rec.first <= FAIL_WINDOW);
      return json({ locked, count: rec ? rec.count : 0 });
    }

    if (path === "/login-fail" && request.method === "POST") {
      const ip = String(body.ip || "unknown");
      const now = Date.now();
      const rec = data.fails[ip];
      if (!rec || now - rec.first > FAIL_WINDOW) data.fails[ip] = { first: now, count: 1 };
      else rec.count += 1;
      await this.persist();
      return json({ locked: data.fails[ip].count >= FAIL_MAX, count: data.fails[ip].count });
    }

    if (path === "/login-ok" && request.method === "POST") {
      delete data.fails[String(body.ip || "unknown")];
      await this.persist();
      return json({ ok: true });
    }

    if (path === "/audit" && request.method === "POST") {
      await this.audit({ ip: body.ip || "", action: body.action || "action", target: body.target || "", detail: body.detail || "" });
      await this.persist();
      return json({ ok: true });
    }

    if (path === "/overview") {
      const players = Object.values(data.rooms).reduce((n, r) => n + (r.count || 0), 0);
      return json({
        rooms: Object.keys(data.rooms).length,
        players,
        banned: Object.keys(data.banned).length,
        accounts: Object.keys(data.accounts).length,
        announcement: data.announcement,
        maintenance: data.maintenance,
        audit: data.audit.slice(0, 20),
      });
    }

    return json({ error: "not-found" }, 404);
  }
}
