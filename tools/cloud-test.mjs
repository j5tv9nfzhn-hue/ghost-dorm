import { createServer } from "node:http";
import { createCloud } from "../public/src/cloud.js";

const rows = new Map();
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (status, body) => {
    const data = JSON.stringify(body);
    res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });
    res.end(data);
  };
  if (req.method === "POST" && url.pathname === "/rest/v1/dorm_saves") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw);
      for (const row of body) rows.set(row.id, { data: row.data, updated_at: row.updated_at });
      send(201, {});
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/rest/v1/dorm_saves") {
    const id = (url.searchParams.get("id") || "").replace(/^eq\./, "");
    const hit = rows.get(id);
    send(200, hit ? [{ data: hit.data, updated_at: hit.updated_at }] : []);
    return;
  }
  send(404, { error: "not found" });
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const cloud = createCloud({ supabaseUrl: `http://127.0.0.1:${port}`, supabaseAnonKey: "anon" });

const payload = { name: "梁梁", stats: { bestWave: 17, kills: 42, runs: 9, wins: 2, bestScore: 2040, seconds: 4800 } };
await cloud.push("ABC2345678", payload);
const back = await cloud.pull("ABC2345678");
console.log("push+pull:", back?.data?.stats?.bestWave === 17 ? "OK" : "FAIL", JSON.stringify(back?.data));

const missing = await cloud.pull("ZZZZZZZZZZ");
console.log("missing row:", missing === null ? "OK" : "FAIL");

const off = createCloud({ supabaseUrl: "", supabaseAnonKey: "" });
console.log("unconfigured enabled:", off.enabled === false ? "OK" : "FAIL");
try {
  await off.push("X", {});
  console.log("unconfigured push: FAIL (no throw)");
} catch {
  console.log("unconfigured push: OK (throws)");
}

server.close();
