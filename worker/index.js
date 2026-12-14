import { RoomDO } from "./room.js";
import { HubDO } from "./hub.js";
import { handleAdmin, publicSettings } from "./admin.js";
import pkg from "../package.json";

export { RoomDO, HubDO };

const CODE_RE = /^\/api\/room\/([A-Za-z0-9]{4,12})\/ws$/;
const BUILD = "2026.12.14";
const VERSION = pkg.version;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/config") {
      const settings = await publicSettings(env);
      return json({
        supabaseUrl: env.SUPABASE_URL || "",
        supabaseAnonKey: env.SUPABASE_ANON_KEY || "",
        net: "durable-object",
        auth: true,
        announcement: settings.announcement,
        maintenance: settings.maintenance,
        build: BUILD,
        version: VERSION,
      });
    }

    if (url.pathname === "/api/auth" || url.pathname.startsWith("/api/auth/")) {
      if (request.method !== "GET" && request.method !== "POST") {
        return json({ error: "method-not-allowed" }, 405);
      }
      let body;
      if (request.method === "POST") {
        body = await request.text();
        if (body.length > 4096) return json({ error: "bad-body", message: "请求太大" }, 413);
      }
      const target = new URL(request.url);
      target.pathname = `/auth${url.pathname.slice("/api/auth".length)}` || "/auth";
      const headers = new Headers(request.headers);
      headers.set("x-auth-ip", request.headers.get("CF-Connecting-IP") || request.headers.get("x-real-ip") || "local");
      headers.set("x-auth-secure", url.protocol === "https:" ? "1" : "0");
      if (body !== undefined) headers.set("content-type", "application/json");
      const id = env.HUB.idFromName("main");
      const stub = env.HUB.get(id);
      const proxied = new Request(target.toString(), {
        method: request.method,
        headers,
        body,
      });
      return stub.fetch(proxied);
    }

    if (url.pathname === "/api/health") {
      return json({ ok: true, now: Date.now(), build: BUILD, version: VERSION });
    }

    if (url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/")) {
      try {
        return await handleAdmin(request, env, url);
      } catch (err) {
        return json({ error: "admin-failed", message: String(err && err.message).slice(0, 160) }, 500);
      }
    }

    if (url.pathname === "/admin") {
      const asset = new URL("/admin.html", url);
      const res = await env.ASSETS.fetch(new Request(asset.toString(), request));
      const headers = new Headers(res.headers);
      headers.set("cache-control", "no-store");
      headers.set("x-content-type-options", "nosniff");
      headers.set("x-frame-options", "DENY");
      return new Response(res.body, { status: res.status, headers });
    }

    const match = url.pathname.match(CODE_RE);
    if (match) {
      const settings = await publicSettings(env);
      if (settings.maintenance) {
        return json({ error: "maintenance", message: "管理员正在维护，稍后再来" }, 503);
      }
      const code = match[1].toUpperCase();
      const id = env.ROOMS.idFromName(code);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "not-found" }, 404);
    }

    const res = await env.ASSETS.fetch(request);
    const headers = new Headers(res.headers);
    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "same-origin");
    if (url.pathname === "/admin.html") {
      headers.set("cache-control", "no-store");
      headers.set("x-frame-options", "DENY");
    }
    return new Response(res.body, { status: res.status, headers });
  },
};
