function wsProto() {
  return location.protocol === "https:" ? "wss:" : "ws:";
}

function roomUrl(code, as, name) {
  const q = new URLSearchParams({ as, name: name || "" });
  return `/api/room/${encodeURIComponent(code)}/ws?${q.toString()}`;
}

export function createNet() {
  let socket = null;
  let pingTimer = null;
  let welcomed = false;
  let listeners = new Map();
  let closedByUser = false;

  function on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event)?.delete(fn);
  }

  function emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.warn("[net]", err);
      }
    }
  }

  async function probe(code, as) {
    let res;
    try {
      res = await fetch(`${roomUrl(code, as, "")}`, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
      });
    } catch {
      return { ok: false, reason: "offline" };
    }
    const type = res.headers.get("content-type") || "";
    if (res.ok) return { ok: true };
    if (res.status === 409) return { ok: false, reason: "full" };
    if (res.status === 503) return { ok: false, reason: "maintenance" };
    if (res.status === 403) return { ok: false, reason: "banned" };
    if (res.status === 404) {
      if (!type.includes("json")) return { ok: false, reason: "disabled" };
      return { ok: false, reason: "not-found" };
    }
    if (!type.includes("json")) return { ok: false, reason: "disabled" };
    return { ok: false, reason: "error", status: res.status };
  }

  function sendRaw(obj) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  function send(payload) {
    return sendRaw({ t: "relay", payload });
  }

  function connect({ code, as, name }) {
    return new Promise((resolve, reject) => {
      close();
      closedByUser = false;
      welcomed = false;
      let settled = false;
      const url = `${wsProto()}//${location.host}${roomUrl(code, as, name)}`;
      let sock;
      try {
        sock = new WebSocket(url);
      } catch {
        reject(new Error("无法建立连接"));
        return;
      }
      socket = sock;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            sock.close();
          } catch {
            /* ignore */
          }
          reject(new Error("连接超时，检查一下网络"));
        }
      }, 9000);

      sock.onopen = () => {
        sendRaw({ t: "hello", name: name || "" });
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => sendRaw({ t: "ping", at: Date.now() }), 25000);
      };

      sock.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.t === "welcome") {
          welcomed = true;
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ role: msg.role, partner: msg.name || "", count: msg.count || 1 });
          }
          emit("welcome", msg);
          return;
        }
        if (msg.t === "peer-join") {
          emit("peer-join", msg);
          return;
        }
        if (msg.t === "peer-name") {
          emit("peer-name", msg);
          return;
        }
        if (msg.t === "peer-leave") {
          emit("peer-leave", msg);
          return;
        }
        if (msg.t === "relay") {
          emit("peer", msg.payload, msg.from);
          return;
        }
        if (msg.t === "admin-kick" || msg.t === "admin-close") {
          emit("admin", { kind: msg.t === "admin-kick" ? "kick" : "close", reason: msg.reason || "" });
        }
      };

      sock.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error("连接被拒绝"));
        }
      };

      sock.onclose = () => {
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error("连接已断开"));
          return;
        }
        if (!closedByUser && welcomed) emit("closed", {});
        welcomed = false;
        socket = null;
      };
    });
  }

  function close() {
    closedByUser = true;
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (socket) {
      try {
        socket.send(JSON.stringify({ t: "bye" }));
      } catch {
        /* ignore */
      }
      try {
        socket.close();
      } catch {
        /* ignore */
      }
      socket = null;
    }
    welcomed = false;
  }

  return { on, probe, connect, send, close, get open() { return Boolean(socket && socket.readyState === WebSocket.OPEN) } };
}
