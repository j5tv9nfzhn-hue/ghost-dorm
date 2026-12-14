const SESSION_TTL = 12 * 60 * 60 * 1000;
const COOKIE = "gd_admin";
const enc = new TextEncoder();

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

function b64url(buffer) {
  const bytes = new Uint8Array(buffer);
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmacKey(password) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(`ghostdorm-admin:${password}`));
  return crypto.subtle.importKey("raw", digest, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function signExpiry(payload, password) {
  const key = await hmacKey(password);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(String(payload)));
  return b64url(sig);
}

function safeEqual(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(text) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return "";
}

function sessionCookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "local";
}

async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const raw = readCookie(request, COOKIE);
  if (!raw || raw.split(".").length !== 3) return false;
  const [expStr, epochStr, sig] = raw.split(".");
  const exp = Number(expStr);
  const epoch = Number(epochStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = await signExpiry(`${exp}.${epoch}`, env.ADMIN_PASSWORD);
  if (!safeEqual(sig, expected)) return false;
  const state = await hubGet(env, "/epoch");
  return Number(state.epoch) === epoch;
}

export function hubStub(env) {
  const id = env.HUB.idFromName("main");
  return env.HUB.get(id);
}

async function hubGet(env, path) {
  const res = await hubStub(env).fetch(`https://hub${path}`);
  return res.json();
}

async function hubPost(env, path, body) {
  const res = await hubStub(env).fetch(`https://hub${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  return res.json();
}

async function roomCommand(env, code, path, body) {
  const id = env.ROOMS.idFromName(code);
  const res = await env.ROOMS.get(id).fetch(`https://room${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  return res.json();
}

async function userRoom(env, code) {
  const id = env.ROOMS.idFromName(code);
  const res = await env.ROOMS.get(id).fetch("https://room/__admin/state");
  return res.json();
}

function supabaseAdmin(env) {
  const url = (env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_KEY || "";
  return { url, key, ready: Boolean(url && key) };
}

async function supabaseRequest(env, path, init = {}) {
  const { url, key } = supabaseAdmin(env);
  if (!url || !key) throw new Error("service-key-missing");
  const res = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const err = new Error(`${res.status} ${detail.slice(0, 160)}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

export async function handleAdmin(request, env, url) {
  if (!env.ADMIN_PASSWORD) {
    return json({ error: "admin-not-configured", message: "还没设置 ADMIN_PASSWORD" }, 503);
  }
  const path = url.pathname.replace(/^\/api\/admin/, "") || "/";

  if (path === "/login" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const ip = clientIp(request);
    const status = await hubGet(env, `/login-status?ip=${encodeURIComponent(ip)}`);
    if (status && status.locked) {
      return json({ ok: false, error: "locked", message: "密码错太多次，十分钟后再试" }, 429);
    }

    const attempt = await sha256Hex(String(body.password || ""));
    const expected = await sha256Hex(env.ADMIN_PASSWORD);
    if (!safeEqual(attempt, expected)) {
      const state = await hubPost(env, "/login-fail", { ip });
      return json({ ok: false, error: "bad-password", locked: state.locked }, state.locked ? 429 : 401);
    }
    await hubPost(env, "/login-ok", { ip });
    const exp = Date.now() + SESSION_TTL;
    const { epoch } = await hubGet(env, "/epoch");
    const sig = await signExpiry(`${exp}.${epoch}`, env.ADMIN_PASSWORD);
    await hubPost(env, "/audit", { ip, action: "login", detail: "后台登录" });
    return json({ ok: true, expiresAt: exp }, 200, {
      "set-cookie": sessionCookie(`${exp}.${epoch}.${sig}`, SESSION_TTL / 1000),
    });
  }

  const authed = await isAdmin(request, env);
  if (!authed) return json({ error: "unauthorized" }, 401);

  if (path === "/me") {
    return json({ ok: true });
  }

  if (path === "/logout" && request.method === "POST") {
    await hubPost(env, "/session-bump", { ip: clientIp(request) });
    return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
  }

  if (path === "/overview") {
    const overview = await hubGet(env, "/overview");
    const supa = supabaseAdmin(env);
    let saves = null;
    if (supa.ready) {
      try {
        const res = await supabaseRequest(env, "/rest/v1/dorm_saves?select=id&limit=1000", {
          headers: { prefer: "count=exact" },
        });
        const rows = await res.json();
        saves = Array.isArray(rows) ? rows.length : null;
      } catch {
        saves = null;
      }
    }
    return json({ ...overview, saves, supabase: supa.ready ? "ready" : "missing-service-key", now: Date.now() });
  }

  if (path === "/rooms") {
    const state = await hubGet(env, "/state");
    const rooms = Object.values(state.rooms || {}).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
    const live = [];
    for (const room of rooms.slice(0, 40)) {
      try {
        const info = await userRoom(env, room.code);
        live.push({ ...room, live: info.count || 0, players: info.players || room.players || [] });
      } catch {
        live.push({ ...room, live: 0 });
      }
    }
    return json({ rooms: live, banned: state.banned || [], maintenance: state.maintenance });
  }

  if (path === "/settings" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const out = await hubPost(env, "/settings", { ...body, ip: clientIp(request) });
    return json(out);
  }

  if (path === "/ban" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const out = await hubPost(env, "/ban", { ...body, ip: clientIp(request) });
    return json(out);
  }

  if (path === "/audit") {
    const state = await hubGet(env, "/state");
    return json({ audit: state.audit || [] });
  }

  const action = path.match(/^\/rooms\/([A-Za-z0-9]{4,12})\/(kick|close)$/);
  if (action && request.method === "POST") {
    const code = action[1].toUpperCase();
    const body = await request.json().catch(() => ({}));
    try {
      if (action[2] === "kick") {
        const out = await roomCommand(env, code, "/__admin/kick", { role: body.role, reason: body.reason });
        await hubPost(env, "/audit", { ip: clientIp(request), action: "kick", target: code, detail: `踢出 ${body.role === "guest" ? "室友" : "房主"}` });
        return json(out);
      }
      const out = await roomCommand(env, code, "/__admin/close", { reason: body.reason });
      await hubPost(env, "/room-gone", { code });
      await hubPost(env, "/audit", { ip: clientIp(request), action: "close-room", target: code, detail: "解散房间" });
      return json(out);
    } catch (err) {
      return json({ ok: false, error: String(err.message || err).slice(0, 120) }, 500);
    }
  }

  if (path === "/saves" && request.method === "GET") {
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 40));
    try {
      const res = await supabaseRequest(env, `/rest/v1/dorm_saves?select=id,updated_at,data&order=updated_at.desc&limit=${limit}`);
      const rows = await res.json();
      const list = (Array.isArray(rows) ? rows : []).map((row) => ({
        code: row.id,
        updatedAt: row.updated_at,
        name: row.data?.name || "",
        bestWave: row.data?.stats?.bestWave || 0,
        kills: row.data?.stats?.kills || 0,
        runs: row.data?.stats?.runs || 0,
        data: row.data,
      }));
      return json({ saves: list });
    } catch (err) {
      if (String(err.message).includes("service-key-missing")) {
        return json({ error: "service-key-missing", message: "没配 SUPABASE_SERVICE_KEY，看不了云存档" }, 501);
      }
      return json({ error: "supabase", message: String(err.message).slice(0, 160) }, 502);
    }
  }

  const saveDelete = path.match(/^\/saves\/([A-Za-z0-9]{4,32})$/);
  if (saveDelete && request.method === "DELETE") {
    const code = saveDelete[1].toUpperCase();
    try {
      await supabaseRequest(env, `/rest/v1/dorm_saves?id=eq.${encodeURIComponent(code)}`, { method: "DELETE" });
      await hubPost(env, "/audit", { ip: clientIp(request), action: "delete-save", target: code, detail: "删除云存档" });
      return json({ ok: true });
    } catch (err) {
      if (String(err.message).includes("service-key-missing")) {
        return json({ error: "service-key-missing" }, 501);
      }
      return json({ error: "supabase", message: String(err.message).slice(0, 160) }, 502);
    }
  }

  return json({ error: "not-found" }, 404);
}

export async function publicSettings(env) {
  try {
    const state = await hubGet(env, "/state");
    return {
      announcement: state.announcement || "",
      maintenance: Boolean(state.maintenance),
    };
  } catch {
    return { announcement: "", maintenance: false };
  }
}

export async function isBannedRoom(env, code) {
  try {
    const out = await hubGet(env, `/ban?code=${encodeURIComponent(code)}`);
    return Boolean(out && out.banned);
  } catch {
    return false;
  }
}
