import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const PORT = Number(process.env.PORT || 8788);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

async function readDevVars() {
  const out = {};
  try {
    const raw = await readFile(resolve(ROOT, "../.dev.vars"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^"|"$/g, "");
    }
  } catch {
    /* 没有 .dev.vars 就当作没配 */
  }
  return out;
}

const devVars = await readDevVars();

let version = "";
try {
  version = JSON.parse(await readFile(resolve(ROOT, "../package.json"), "utf8")).version || "";
} catch {
  /* 读不到就不显示版本 */
}

function json(res, body, status = 200) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(data),
  });
  res.end(data);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let pathname = decodeURIComponent(url.pathname);

  if (pathname === "/api/config") {
    json(res, {
      supabaseUrl: devVars.SUPABASE_URL || process.env.SUPABASE_URL || "",
      supabaseAnonKey: devVars.SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "",
      net: "static-dev",
      auth: false,
      build: "dev",
      version,
    });
    return;
  }
  if (pathname.startsWith("/api/room/")) {
    json(res, { error: "net-disabled" }, 501);
    return;
  }
  if (pathname.startsWith("/api/auth/")) {
    json(res, { error: "auth-disabled", message: "账号服务需要 npm run dev 或部署 Worker" }, 501);
    return;
  }
  if (pathname.startsWith("/api/")) {
    json(res, { error: "not-found" }, 404);
    return;
  }

  if (pathname === "/") pathname = "/index.html";
  const filePath = join(ROOT, normalize(pathname).replace(/^([/\\])+/, ""));
  if (!filePath.startsWith(ROOT)) {
    json(res, { error: "forbidden" }, 403);
    return;
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("not a file");
    const data = await readFile(filePath);
    res.writeHead(200, {
      "content-type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    res.end(data);
  } catch {
    json(res, { error: "not-found" }, 404);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`猛鬼宿舍 · 静态开发服务器  http://127.0.0.1:${PORT}`);
  console.log(`提示：联机需要 npm run dev（wrangler dev），这里只跑单人和 UI。`);
});
