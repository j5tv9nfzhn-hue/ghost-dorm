import { readFileSync } from "node:fs";

function readDevVars() {
  const out = {};
  try {
    for (const line of readFileSync(".dev.vars", "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^"|"$/g, "");
    }
  } catch {
    /* 没有 .dev.vars 就只看环境变量 */
  }
  return out;
}

const local = readDevVars();
const url = (process.env.SUPABASE_URL || local.SUPABASE_URL || "").replace(/\/+$/, "");
const key = process.env.SUPABASE_ANON_KEY || local.SUPABASE_ANON_KEY || "";

if (!url || !key) {
  console.error("缺少 SUPABASE_URL / SUPABASE_ANON_KEY：写进 .dev.vars 或环境变量");
  process.exit(1);
}

let failed = 0;
function check(label, ok, detail = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` · ${detail}` : ""}`);
}

const auth = { apikey: key, authorization: `Bearer ${key}` };
const code = `CHECK${Date.now().toString(36).toUpperCase().slice(-5)}`;

const rpc = await fetch(`${url}/rest/v1/rpc/dorm_saves_get`, {
  method: "POST",
  headers: { ...auth, "content-type": "application/json" },
  body: JSON.stringify({ p_code: code }),
});
const rows = await rpc.json().catch(() => null);
check(
  "凭码取档（未知码返回空数组）",
  rpc.ok && Array.isArray(rows) && rows.length === 0,
  rpc.ok ? `HTTP ${rpc.status}` : `HTTP ${rpc.status}，先在 Supabase 执行 supabase/schema.sql`,
);

const table = await fetch(`${url}/rest/v1/dorm_saves?select=id&limit=1`, { headers: auth });
check(
  "anon 不能直接读表",
  table.status === 401 || table.status === 403,
  `HTTP ${table.status}`,
);

if (failed) {
  console.error(`线上权限检查失败：${failed} 项`);
  process.exit(1);
}
console.log("线上权限检查通过");
