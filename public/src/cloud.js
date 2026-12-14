const TABLE = "dorm_saves";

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
    await request(`/rest/v1/${TABLE}?on_conflict=id`, {
      method: "POST",
      headers: headers({ prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify([
        {
          id: code,
          data: payload,
          updated_at: new Date().toISOString(),
        },
      ]),
    });
    return true;
  }

  async function pull(code) {
    if (!enabled) throw new Error("云存档未配置");
    const res = await request(
      `/rest/v1/${TABLE}?id=eq.${encodeURIComponent(code)}&select=data,updated_at&limit=1`,
      { headers: headers() },
    );
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return { data: rows[0].data, updatedAt: rows[0].updated_at };
  }

  return { enabled, push, pull, url: base };
}
