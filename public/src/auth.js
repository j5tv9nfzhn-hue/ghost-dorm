const BASE = "/api/auth";

export class AuthError extends Error {
  constructor(message, { code = "", status = 0, retryAfter = 0 } = {}) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function authErrorMessage(err) {
  if (!(err instanceof AuthError)) {
    if (err instanceof TypeError) return "连不上账号服务，检查网络或改用 npm run dev";
    return "账号服务没响应，稍后再试";
  }
  const map = {
    "qq-taken": "这个 QQ 号已经注册过了，直接登录",
    "bad-qq": "QQ 号要填 5–12 位数字",
    "bad-password": "密码至少 6 位，最多 64 位",
    "bad-body": "提交的内容不完整",
    "auth-failed": "QQ 号或密码不对",
    "network": "连不上账号服务，检查网络或改用 npm run dev",
    "rate-limited": `试错太多次，等 ${Math.max(1, Math.ceil(err.retryAfter / 60))} 分钟再试`,
    "not-found": "账号服务没开：静态预览不可用，请用 npm run dev 或部署 Worker",
    "auth-disabled": "账号服务没开",
  };
  return map[err.code] || (err.status >= 500 ? "服务器出错了，稍后再试" : "登录失败，检查输入");
}

export function createAuth() {
  async function call(path, { method = "GET", body } = {}) {
    let res;
    try {
      res = await fetch(`${BASE}/${path}`, {
        method,
        credentials: "same-origin",
        headers: body ? { "content-type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
    } catch {
      throw new AuthError("network", { code: "network" });
    }
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok) {
      throw new AuthError(data.message || data.error || "auth-failed", {
        code: data.error || "auth-failed",
        status: res.status,
        retryAfter: Number(data.retryAfter) || Number(res.headers.get("retry-after")) || 0,
      });
    }
    return data;
  }

  async function me() {
    const data = await call("me");
    return data.account || null;
  }

  async function register(qq, password, cloudCode) {
    const data = await call("register", {
      method: "POST",
      body: { qq, password, cloudCode: cloudCode || "" },
    });
    return data.account || null;
  }

  async function login(qq, password) {
    const data = await call("login", { method: "POST", body: { qq, password } });
    return data.account || null;
  }

  async function logout() {
    await call("logout", { method: "POST", body: {} });
    return true;
  }

  return { me, register, login, logout };
}
