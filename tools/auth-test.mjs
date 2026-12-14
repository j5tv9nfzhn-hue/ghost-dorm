/**
 * 账号接口端到端测试。需要另一个终端先跑 `npm run dev`。
 * 不用浏览器、不引入依赖；每次注册一个临时 QQ 号，密码随机生成。
 * 默认只打本机 Worker，绝不碰线上账号。
 */

const BASE = (process.env.BASE || "http://127.0.0.1:8787").replace(/\/+$/, "");
const qq = `99${String(Date.now()).slice(-8)}`;
const password = `t${Math.random().toString(36).slice(2, 12)}`;
const clientIp = `10.42.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 200) + 1}`;

let failures = 0;
function ok(label, condition, detail = "") {
  if (condition) {
    console.log(`${label}: OK${detail ? ` (${detail})` : ""}`);
  } else {
    failures += 1;
    console.error(`${label}: FAIL${detail ? ` (${detail})` : ""}`);
  }
}

async function call(path, { method = "GET", body, cookie = "" } = {}) {
  const res = await fetch(`${BASE}/api/auth/${path}`, {
    method,
    headers: {
      "x-real-ip": clientIp,
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  const setCookie = res.headers.get("set-cookie") || "";
  return { status: res.status, data, cookie: setCookie.split(";")[0], cookieHeader: setCookie };
}

const reg = await call("register", { method: "POST", body: { qq, password } });
ok("注册", reg.status === 200 && reg.data.account?.qq === qq);
ok("注册响应不含密码或哈希", !JSON.stringify(reg.data).includes(password) && !("hash" in (reg.data.account || {})));
ok("注册下发 HttpOnly 会话", reg.cookie.startsWith("gd_session=") && /HttpOnly/i.test(reg.cookieHeader) && /SameSite=Lax/i.test(reg.cookieHeader));

const me = await call("me", { cookie: reg.cookie });
ok("会话能读回账号", me.status === 200 && me.data.account?.qq === qq);

const dup = await call("register", { method: "POST", body: { qq, password } });
ok("重复 QQ 被拒", dup.status === 409 && dup.data.error === "qq-taken");

const wrong = await call("login", { method: "POST", body: { qq, password: `${password}x` } });
ok("错误密码被拒", wrong.status === 401 && wrong.data.error === "auth-failed");

const login = await call("login", { method: "POST", body: { qq, password } });
ok("正确密码能登录", login.status === 200 && login.data.account?.qq === qq);
ok("登录换新会话", login.cookie.startsWith("gd_session=") && login.cookie !== reg.cookie);

const out = await call("logout", { method: "POST", body: {}, cookie: login.cookie });
ok("退出登录", out.status === 200);
const after = await call("me", { cookie: login.cookie });
ok("退出后会话失效", after.status === 401);

const badQQ = await call("register", { method: "POST", body: { qq: "0123", password } });
ok("非法 QQ 被拒", badQQ.status === 400 && badQQ.data.error === "bad-qq");

if (failures) {
  console.error(`账号测试失败：${failures} 项`);
  process.exit(1);
}
console.log("账号测试全部通过");
