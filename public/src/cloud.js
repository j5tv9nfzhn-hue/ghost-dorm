const RPC_GET = "/rest/v1/rpc/dorm_saves_get";
const RPC_PUT = "/rest/v1/rpc/dorm_saves_put";

export function createCloud(config) {
  const base = (config.supabaseUrl || "").replace(/\/+$/, "");
  const key = config.supabaseAnonKey || "";
  const enabled = Boolean(base && key);

  function headers(extra = {}) {
    return {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      ...extra,
    };
  }

  async function request(path, init) {
    const res = await fetch(`${base}${path}`, init);
    if (!res.ok) {
      let detail = "";
      try {
        detail = (await res.text()).slice(0, 200);
      } catch {
        detail = "";
      }
      const err = new Error(`${res.status} ${res.statusText}${detail ? ` · ${detail}` : ""}`);
      err.status = res.status;
      throw err;
    }
    return res;
  }

  async function push(code, payload) {
    if (!enabled) throw new Error("云存档未配置");
    await request(RPC_PUT, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ p_code: code, p_data: payload }),
    });
    return true;
  }

  async function pull(code) {
    if (!enabled) throw new Error("云存档未配置");
    const res = await request(RPC_GET, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ p_code: code }),
    });
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return { data: rows[0].data, updatedAt: rows[0].updated_at };
  }

  return { enabled, push, pull, url: base };
}
