import { createServer } from "node:http";
import { createCloud } from "../public/src/cloud.js";

const rows = new Map();
const now = () => new Date().toISOString();
let failed = 0;

function check(label, ok, extra = "") {
  if (!ok) failed += 1;
  console.log(`${label}: ${ok ? "OK" : "FAIL"}${extra ? ` ${extra}` : ""}`);
}

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (status, body) => {
    if (status === 204) {
      res.writeHead(204);
      res.end();
      return;
    }
    const data = JSON.stringify(body);
    res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });
    res.end(data);
  };
  const body = () =>
    new Promise((resolve) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        try {
          resolve(JSON.parse(raw || "{}"));
        } catch {
          resolve({});
        }
      });
    });

  if (req.method === "POST" && url.pathname === "/rest/v1/rpc/dorm_saves_put") {
    body().then(({ p_code: code, p_data }) => {
      if (!/^[A-Z0-9]{6,32}$/.test(String(code || ""))) return send(400, { message: "bad save code" });
      rows.set(code, { data: p_data, updated_at: now() });
      send(204);
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/rest/v1/rpc/dorm_saves_get") {
    body().then(({ p_code: code }) => {
      const id = String(code || "").toUpperCase();
      const hit = rows.get(id);
      send(200, hit ? [{ id, data: hit.data, updated_at: hit.updated_at }] : []);
    });
    return;
  }

  // 表级直连必须被拒绝：schema.sql 已收回 anon 对这张表的全部权限
  if (url.pathname === "/rest/v1/dorm_saves") {
    send(403, { message: "permission denied for table dorm_saves" });
    return;
  }

  send(404, { message: "not found" });
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const cloud = createCloud({ supabaseUrl: `http://127.0.0.1:${port}`, supabaseAnonKey: "anon" });

const payload = { name: "梁梁", stats: { bestWave: 17, kills: 42, runs: 9, wins: 2, bestScore: 2040, seconds: 4800 } };
await cloud.push("ABC2345678", payload);
const back = await cloud.pull("ABC2345678");
check("push+pull", back?.data?.stats?.bestWave === 17, JSON.stringify(back?.data));

await cloud.push("QWE3456789", { name: "室友" });
const mine = await cloud.pull("ABC2345678");
check("只取自己的码", mine?.data?.name === "梁梁");

const missing = await cloud.pull("ZZZZZZZZZZ");
check("未知码返回空", missing === null);

let rejected = false;
try {
  await cloud.push("SHORT", {});
} catch {
  rejected = true;
}
check("非法码被拒", rejected);

const off = createCloud({ supabaseUrl: "", supabaseAnonKey: "" });
check("未配置 enabled 为 false", off.enabled === false);
try {
  await off.push("X", {});
  check("未配置 push", false, "(没有抛错)");
} catch {
  check("未配置 push", true, "(抛错)");
}

server.close();
if (failed) {
  console.error(`云存档测试失败：${failed} 项`);
  process.exitCode = 1;
}
