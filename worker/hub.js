import { DurableObject } from "cloudflare:workers";

const AUDIT_MAX = 80;
const FAIL_WINDOW = 10 * 60 * 1000;
const FAIL_MAX = 8;
const ROOM_TTL = 30 * 60 * 1000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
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
    this.data = {
      announcement: saved.announcement || "",
      maintenance: Boolean(saved.maintenance),
      banned: saved.banned || {},
      rooms,
      audit: Array.isArray(saved.audit) ? saved.audit.slice(0, AUDIT_MAX) : [],
      fails: saved.fails || {},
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
        announcement: data.announcement,
        maintenance: data.maintenance,
        audit: data.audit.slice(0, 20),
      });
    }

    return json({ error: "not-found" }, 404);
  }
}
