import { DurableObject } from "cloudflare:workers";

const MAX_PLAYERS = 2;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function codeOf(request) {
  const match = new URL(request.url).pathname.match(/\/api\/room\/([^/]+)\/ws/);
  return match ? decodeURIComponent(match[1]).toUpperCase() : "";
}

/**
 * 一个房间码对应一个 Durable Object 实例。
 * 它只做三件事：分配座位、转发消息、通知掉线。游戏逻辑跑在房主浏览器里。
 * 房间状态会报到 HubDO，后台才看得见谁在线、能踢人。
 */
export class RoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
  }

  async hub(path, body) {
    try {
      const id = this.env.HUB.idFromName("main");
      const res = await this.env.HUB.get(id).fetch(`https://hub${path}`, {
        method: body ? "POST" : "GET",
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      return await res.json();
    } catch {
      return null;
    }
  }

  playersOf() {
    return this.ctx.getWebSockets().map((ws) => {
      try {
        const meta = ws.deserializeAttachment() || {};
        return { role: meta.role || "host", name: meta.name || "" };
      } catch {
        return { role: "host", name: "" };
      }
    });
  }

  async report(code) {
    if (!code) return { banned: false };
    return this.hub("/room", { code, players: this.playersOf(), count: this.ctx.getWebSockets().length });
  }

  async drop(code) {
    if (!code) return;
    await this.hub("/room-gone", { code });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const code = codeOf(request);

    // 内部管理指令：只有 Worker 会走到这里（公网路由只暴露 /api/room/<code>/ws）
    if (url.pathname === "/__admin/state") {
      return json({ code, players: this.playersOf(), count: this.ctx.getWebSockets().length });
    }
    if (url.pathname === "/__admin/kick") {
      const body = await request.json().catch(() => ({}));
      const role = body.role === "guest" ? "guest" : "host";
      const target = this.ctx.getWebSockets().find((ws) => (ws.deserializeAttachment()?.role || "host") === role);
      if (!target) return json({ ok: false, error: "not-found" }, 404);
      try {
        target.send(JSON.stringify({ t: "admin-kick", reason: body.reason || "管理员把你请出了房间" }));
        target.close(4001, "admin-kick");
      } catch {
        /* 已经断了 */
      }
      return json({ ok: true });
    }
    if (url.pathname === "/__admin/close") {
      const body = await request.json().catch(() => ({}));
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.send(JSON.stringify({ t: "admin-close", reason: body.reason || "管理员解散了这个房间" }));
          ws.close(4000, "admin-close");
        } catch {
          /* ignore */
        }
      }
      await this.drop(code);
      return json({ ok: true });
    }

    const as = url.searchParams.get("as") === "guest" ? "guest" : "host";
    const name = (url.searchParams.get("name") || "").slice(0, 16);

    const sockets = this.ctx.getWebSockets();
    const occupied = new Set(
      sockets.map((ws) => {
        try {
          return ws.deserializeAttachment()?.role;
        } catch {
          return null;
        }
      }),
    );

    const ban = await this.hub(`/ban?code=${encodeURIComponent(code)}`);
    if (ban && ban.banned) return json({ error: "room-banned" }, 403);

    if (request.headers.get("Upgrade") !== "websocket") {
      if (as === "guest" && !occupied.has("host")) return json({ error: "room-not-found" }, 404);
      if (sockets.length >= MAX_PLAYERS) return json({ error: "room-full" }, 409);
      return json({ ok: true, count: sockets.length });
    }

    if (sockets.length >= MAX_PLAYERS) return json({ error: "room-full" }, 409);
    if (as === "guest" && !occupied.has("host")) return json({ error: "room-not-found" }, 404);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const role = occupied.has("host") ? "guest" : "host";

    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, name, code });

    const peer = sockets.find((ws) => ws !== server);
    let peerName = "";
    if (peer) {
      try {
        peerName = peer.deserializeAttachment()?.name || "";
      } catch {
        peerName = "";
      }
    }

    server.send(JSON.stringify({ t: "welcome", role, name: peerName, count: sockets.length + 1 }));
    if (peer) peer.send(JSON.stringify({ t: "peer-join", role, name }));
    await this.report(code);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string") return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const self = ws.deserializeAttachment() || {};
    const others = this.ctx.getWebSockets().filter((x) => x !== ws);

    if (msg.t === "ping") {
      ws.send(JSON.stringify({ t: "pong", at: msg.at }));
      return;
    }
    if (msg.t === "hello") {
      ws.serializeAttachment({ ...self, name: String(msg.name || "").slice(0, 16) });
      for (const other of others) {
        other.send(JSON.stringify({ t: "peer-name", role: self.role, name: msg.name }));
      }
      return;
    }
    if (msg.t === "relay") {
      const out = JSON.stringify({ t: "relay", from: self.role, payload: msg.payload });
      for (const other of others) other.send(out);
      return;
    }
    if (msg.t === "bye") {
      try {
        ws.close(1000, "bye");
      } catch {
        /* already closed */
      }
    }
  }

  async webSocketClose(ws) {
    const self = ws.deserializeAttachment() || {};
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws) continue;
      try {
        other.send(JSON.stringify({ t: "peer-leave", role: self.role }));
      } catch {
        /* ignore */
      }
    }
    try {
      ws.close(1000, "closed");
    } catch {
      /* ignore */
    }
    const code = self.code || "";
    const remaining = this.ctx.getWebSockets().filter((x) => x !== ws);
    if (!remaining.length) await this.drop(code);
    else await this.report(code);
  }

  async webSocketError(ws) {
    return this.webSocketClose(ws);
  }
}
