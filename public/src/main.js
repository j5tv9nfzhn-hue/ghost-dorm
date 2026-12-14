import {
  applySnapshot,
  applyAction,
  createGame,
  drainEvents,
  gameResult,
  netSnapshot,
  restoreRun,
  serializeRun,
  tick,
} from "./core/state.js";
import { GHOSTS, TURRETS } from "./core/constants.js";
import { createRenderer } from "./core/render.js";
import { createFx, fxFromEvents, fxUpdate } from "./core/fx.js";
import { createAudio } from "./core/audio.js";
import { createUI } from "./ui.js";
import { createNet } from "./net.js";
import { createCloud } from "./cloud.js";
import { createAuth, authErrorMessage } from "./auth.js";
import { createMenuScene } from "./menu.js";
import { DEFAULT_CHAR, charMods, getChar } from "./core/characters.js";
import {
  applyResult,
  cloudPayload,
  loadProfile,
  mergeCloud,
  newCode,
  persist,
  wipe,
} from "./storage.js";

const STEP = 1 / 60;
const S = {
  game: null,
  me: 0,
  host: true,
  role: null,
  mode: "solo",
  running: false,
  paused: false,
  roomCode: "",
  partner: "",
  pendingSlot: -1,
  duoFinished: false,
  lastT: 0,
  acc: 0,
  netAcc: 0,
  netQueue: [],
  partnerChar: "",
  uiAcc: 0,
  saveAcc: 0,
  musicAcc: 0,
  seenGhosts: new Set(),
};

const profile = loadProfile();
const ui = createUI();
const audio = createAudio();
const net = createNet();
const auth = createAuth();
const fx = createFx();
let cloud = createCloud({});

const canvas = document.getElementById("canvas");
const stage = document.getElementById("stage");
const veil = document.getElementById("pause-veil");
const renderer = createRenderer(canvas);
const menu = createMenuScene(document.getElementById("menu-canvas"), {
  getChar: () => getChar(profile.char || DEFAULT_CHAR),
});
function myChar() {
  return profile.char || DEFAULT_CHAR;
}

const REASONS = {
  offline: "连不上服务器，检查一下网络",
  disabled: "联机服务没开：本地请用 wrangler dev，线上要先部署 Worker",
  full: "这个房间已经满员了",
  "not-found": "房号不对，或者房主已经离开了",
  maintenance: "管理员正在维护，晚点再来",
  banned: "这个房号被封禁了",
  error: "服务器没响应，稍后再试",
};

const serverInfo = { announcement: "", maintenance: false, build: "", version: "", auth: false, net: "" };

function applyServerInfo() {
  const bar = document.getElementById("home-announce");
  if (bar) {
    bar.hidden = !serverInfo.announcement;
    bar.textContent = serverInfo.announcement;
  }
  const duo = document.querySelector('#screen-home [data-go="duo"]');
  if (duo) {
    duo.disabled = serverInfo.maintenance;
    duo.classList.toggle("maint", serverInfo.maintenance);
  }
  const hint = document.getElementById("net-hint");
  if (hint && serverInfo.maintenance) hint.textContent = "管理员维护中";
  const build = document.getElementById("build-info");
  if (build) {
    const parts = [];
    if (serverInfo.build) parts.push(`构建 ${serverInfo.build}`);
    if (serverInfo.version) parts.push(`v${serverInfo.version}`);
    build.textContent = parts.join(" · ");
  }
}

function displayName() {
  return (profile.name || "").trim() || "你";
}

function netName() {
  return (profile.name || "").trim();
}

function duoHostName() {
  return (profile.name || "").trim() || "房主";
}

function vibrate(pattern) {
  if (!profile.settings.vibrate) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
}

function resizeCanvas() {
  const rect = stage.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return;
  renderer.resize(rect.width, rect.height, Math.min(2, window.devicePixelRatio || 1));
  menu.resize();
}

function resetFx() {
  fx.parts.length = 0;
  fx.tracers.length = 0;
  fx.texts.length = 0;
  fx.rings.length = 0;
  fx.shake = 0;
  fx.flash = 0;
  fx.banner = null;
}

/* ---------------- 开局 ---------------- */

function begin({ game, me, host, mode, role }) {
  S.game = game;
  S.me = me;
  S.host = host;
  S.mode = mode;
  S.role = role;
  S.running = true;
  S.paused = false;
  S.acc = 0;
  S.netAcc = 0;
  S.netQueue = [];
  S.uiAcc = 0;
  S.saveAcc = 0;
  S.musicAcc = 0;
  S.duoFinished = false;
  S.seenGhosts = new Set();
  fx.banner = null;
  ui.show("game");
  ui.renderActions(game, me);
  ui.setHud(game, me);
  requestAnimationFrame(resizeCanvas);
  audio.unlock();
  audio.setScene("game");
  audio.setPaused(false);
}

function startSolo(resume) {
  net.close();
  S.roomCode = "";
  S.partner = "";
  resetFx();
  let game = null;
  if (resume && profile.run) {
    game = restoreRun(profile.run);
  }
  if (!game) {
    game = createGame({ mode: "solo", names: [displayName()], chars: [myChar()] });
    profile.run = null;
    persist(profile);
  }
  begin({ game, me: 0, host: true, mode: "solo", role: "host" });
}

function startDuoHost() {
  if (!S.partner) {
    ui.toast("还没有室友进来");
    return;
  }
  const seed = (Math.random() * 0xffffffff) >>> 0 || 1;
  const names = [duoHostName(), S.partner || "室友"];
  const game = createGame({ mode: "duo", seed, names, chars: [myChar(), S.partnerChar || DEFAULT_CHAR] });
  net.send({ k: "start", seed, names, chars: [myChar(), S.partnerChar || DEFAULT_CHAR] });
  resetFx();
  begin({ game, me: 0, host: true, mode: "duo", role: "host" });
}

function startDuoGuest(msg) {
  const game = createGame({ mode: "duo", seed: msg.seed, names: msg.names, chars: msg.chars || [] });
  resetFx();
  begin({ game, me: 1, host: false, mode: "duo", role: "guest" });
  ui.toast("房主开局了");
}

/* ---------------- 结算 ---------------- */

function finishRun(result, record) {
  S.running = false;
  S.paused = false;
  veil.hidden = true;
  profile.run = null;
  const isRecord = typeof record === "boolean" ? record : applyResult(profile, result);
  persist(profile);
  ui.showResult(result, isRecord);
  audio.play(result.mode === "duo" ? (result.won ? "win" : "lose") : "lose");
  audio.setScene("over");
  audio.setIntensity(0);
  if (cloud.enabled && profile.cloudCode) {
    pushCloud(false);
  }
}

function finishDuoHost() {
  if (S.duoFinished || !S.game) return;
  S.duoFinished = true;
  const results = [gameResult(S.game, 0), gameResult(S.game, 1)];
  net.send({ k: "over", results, s: netSnapshot(S.game, S.netQueue.splice(0)) });
  finishRun(results[0]);
}

/* ---------------- 存档 ---------------- */

function saveRun() {
  if (!S.game || S.mode !== "solo" || !S.running) return;
  try {
    profile.run = JSON.parse(serializeRun(S.game));
    persist(profile);
  } catch {
    /* ignore */
  }
}

async function pushCloud(manual) {
  if (!cloud.enabled) {
    if (manual) ui.toast("云存档没配置，先填 Supabase 的环境变量");
    return;
  }
  if (!profile.cloudCode) profile.cloudCode = newCode(10);
  persist(profile);
  try {
    await cloud.push(profile.cloudCode, cloudPayload(profile));
    profile.lastSync = Date.now();
    persist(profile);
    if (manual) ui.toast("已经传到云端");
    renderSave();
  } catch (err) {
    const msg = cloudError(err);
    if (manual) ui.toast(`上传失败：${msg}`);
    renderSave(`上传失败：${msg}`);
  }
}

async function pullCloud(code, manual) {
  if (!cloud.enabled) {
    if (manual) ui.toast("云存档没配置");
    return null;
  }
  try {
    const remote = await cloud.pull(code);
    if (!remote) {
      if (manual) ui.toast("云端没有这串存档码");
      return null;
    }
    const merged = mergeCloud(profile, remote.data);
    merged.cloudCode = code;
    Object.assign(profile, merged);
    persist(profile);
    ui.renderHome(profile, Boolean(profile.run));
    renderSave();
    if (manual) ui.toast("已经接上云端的记录");
    return remote;
  } catch (err) {
    const msg = cloudError(err);
    if (manual) ui.toast(`拉取失败：${msg}`);
    renderSave(`拉取失败：${msg}`);
    return null;
  }
}

function authNote() {
  if (!serverInfo.auth) {
    return "账号服务没开：静态预览不能登录。改用 npm run dev，或部署 Worker 后再试。";
  }
  return "账号只在本站使用，不接腾讯登录。密码只保存加盐哈希；登录后自动带出账号绑定的存档码。";
}

function clearAccount({ clearCode = false } = {}) {
  profile.account = null;
  if (clearCode) {
    profile.cloudCode = "";
    profile.lastSync = 0;
  }
  persist(profile);
  ui.renderAuth(null, authNote());
  ui.renderHome(profile, Boolean(profile.run));
  renderSave();
}

async function syncAccountCloud() {
  if (!cloud.enabled || !profile.cloudCode || serverInfo.maintenance) return;
  await pullCloud(profile.cloudCode, false);
  await pushCloud(false);
}

async function applyAccount(account, { sync = true } = {}) {
  if (!account) return;
  profile.account = {
    qq: account.qq,
    cloudCode: account.cloudCode || profile.cloudCode || "",
    createdAt: account.createdAt || 0,
  };
  if (account.cloudCode) profile.cloudCode = account.cloudCode;
  persist(profile);
  ui.renderAuth(profile.account, authNote());
  ui.renderHome(profile, Boolean(profile.run));
  renderSave();
  if (sync) await syncAccountCloud();
}

async function initAuth() {
  ui.renderAuth(profile.account || null, authNote());
  if (!serverInfo.auth) {
    if (profile.account) clearAccount();
    return;
  }
  try {
    const account = await auth.me();
    if (account) {
      const changed = !profile.account || profile.account.qq !== account.qq || profile.account.cloudCode !== account.cloudCode;
      await applyAccount(account, { sync: changed });
    } else if (profile.account) {
      clearAccount();
    }
  } catch (err) {
    if (err.status === 401) {
      if (profile.account) clearAccount();
      return;
    }
    ui.renderAuth(profile.account || null, `${authNote()} ${authErrorMessage(err)}`);
  }
}

function renderSave(statusText) {
  ui.renderSave(profile, cloud, statusText);
}

function cloudError(err) {
  const status = err && err.status;
  if (status === 401 || status === 403) return "云端拒绝执行存档函数：重跑 supabase/schema.sql 里的 grant";
  if (status === 404) return "云端没装存档函数：先在 Supabase 执行 supabase/schema.sql";
  if (status === 409) return "存档码冲突，换一个新码";
  return `请求失败：${String(err && err.message ? err.message : err).slice(0, 50)}`;
}

/* ---------------- 云配置 ---------------- */

async function initCloud() {
  let cfg = { supabaseUrl: "", supabaseAnonKey: "" };
  try {
    const res = await fetch("/api/config", { cache: "no-store" });
    if (res.ok) cfg = await res.json();
  } catch {
    /* 静态开发服务器可能没有这个接口 */
  }
  cloud = createCloud(cfg);
  serverInfo.announcement = cfg.announcement || "";
  serverInfo.maintenance = Boolean(cfg.maintenance);
  serverInfo.build = cfg.build || "";
  serverInfo.version = cfg.version || "";
  serverInfo.net = cfg.net || "";
  serverInfo.auth = cfg.auth !== false && cfg.net !== "static-dev";
  applyServerInfo();
  renderSave();
  if (cloud.enabled && profile.cloudCode && !serverInfo.maintenance) pullCloud(profile.cloudCode, false);
  await initAuth();
}

/* ---------------- 渲染循环 ---------------- */

function smoothGhosts(g, dt) {
  const k = Math.min(1, dt * 16);
  for (const gh of g.ghosts) {
    if (gh.rx === undefined) {
      gh.rx = gh.x;
      gh.ry = gh.y;
    }
    gh.rx += (gh.x - gh.rx) * k;
    gh.ry += (gh.y - gh.ry) * k;
  }
}

function playEvents(events) {
  for (const ev of events) {
    switch (ev.e) {
      case "wave":
        fx.banner = { text: ev.count ? `第 ${ev.n} 波 · ${ev.count} 只` : `第 ${ev.n} 波`, life: 2.2, max: 2.2 };
        audio.play("wave");
        break;
      case "spawn": {
        const def = GHOSTS[ev.type] || GHOSTS.wraith;
        audio.play(`spawn:${ev.type}`);
        audio.entrance(ev.type, ev.elite);
        if (ev.elite) audio.play("spawn:elite");
        if (!S.seenGhosts.has(ev.type)) {
          S.seenGhosts.add(ev.type);
          ui.toast(`${def.name} · ${def.trait}`, 2600);
        }
        break;
      }
      case "shot":
        audio.play(`shot:${ev.kind}`);
        break;
      case "kill":
        audio.play(`kill:${ev.type}`);
        break;
      case "door":
        audio.play(ev.type ? `attack:${ev.type}` : "hit");
        if (ev.pi === S.me) vibrate(profile.settings.mild ? 18 : 30);
        break;
      case "skill": {
        const def = GHOSTS[ev.type] || GHOSTS.wraith;
        const mine = ev.pi === S.me;
        if (ev.stage === "start") {
          audio.play("qte:start");
          if (mine) vibrate([30, 30, 60]);
          else ui.toast("室友被鬼技能缠住了", 1500);
          if (ev.type === "sadako") {
            const gh = S.game?.ghosts.find((item) => item.id === ev.ghostId);
            if (gh && gh.inRoom) {
              gh.rx = gh.x;
              gh.ry = gh.y;
            }
          }
        } else if (ev.stage === "tap") {
          audio.play("qte:tap");
        } else if (ev.stage === "success") {
          audio.play("qte:success");
          if (mine) {
            ui.toast(`挣脱成功 · +${ev.reward || 0} 金币`, 1600);
            vibrate(24);
          } else {
            ui.toast("室友挣脱了，门暂时稳住", 1500);
          }
        } else if (ev.stage === "fail") {
          audio.play("qte:fail");
          if (mine) {
            ui.toast(`${def.name}的技能得手了，门 -${Math.max(1, Math.round(ev.damage || 0))}`, 2200);
            vibrate([60, 40, 110]);
          } else {
            ui.toast(`室友没挣脱，${def.name}得手了`, 1800);
          }
        }
        if (ev.stage !== "tap" && S.game) ui.setHud(S.game, S.me);
        break;
      }
      case "dead":
        audio.play("dead");
        vibrate([50, 40, 90]);
        break;
      case "breach":
        audio.play("breach");
        vibrate([70, 50, 140]);
        break;
      case "drain":
        audio.play("feast");
        vibrate(24);
        break;
      case "build":
        audio.play(ev.kind === "repair" ? "build" : "upgrade");
        break;
      case "flash":
        audio.play("flash");
        break;
      case "shield":
        audio.play("shield");
        break;
      default:
        break;
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, S.lastT ? (now - S.lastT) / 1000 : 0.016);
  S.lastT = now;
  const g = S.game;

  if (g && S.running && !S.paused) {
    if (S.host) {
      S.acc += dt;
      let steps = 0;
      while (S.acc >= STEP && steps < 8) {
        tick(g, STEP);
        S.acc -= STEP;
        steps += 1;
      }
      if (S.acc > STEP * 8) S.acc = 0;
    }
    smoothGhosts(g, dt);

    const events = drainEvents(g);
    if (events.length) {
      fxFromEvents(fx, events, g.mode);
      if (profile.settings.mild) {
        fx.shake *= 0.45;
        fx.flash = Math.min(fx.flash, 0.3);
      }
      playEvents(events);
      if (S.role === "host" && S.mode === "duo" && S.netQueue.length < 260) S.netQueue.push(...events);
    }

    if (S.role === "host" && S.mode === "duo" && net.open) {
      S.netAcc += dt;
      if (S.netAcc >= 0.05) {
        S.netAcc = 0;
        net.send({ k: "snap", s: netSnapshot(g, S.netQueue.splice(0)) });
      }
    }

    if (S.mode === "solo") {
      S.saveAcc += dt;
      if (S.saveAcc >= 5) {
        S.saveAcc = 0;
        saveRun();
      }
    }

    if (g.status === "over" && !S.duoFinished) {
      if (S.mode === "duo" && S.role === "host") finishDuoHost();
      else if (S.mode === "solo") finishRun(gameResult(g, 0));
    }
  }

  fxUpdate(fx, dt);
  if (ui.screen === "home") menu.draw(now / 1000);
  if (S.game && ui.screen === "game") renderer.draw(S.game, fx, { me: S.me });

  S.uiAcc += dt;
  if (S.uiAcc >= 0.1 && S.game && ui.screen === "game") {
    S.uiAcc = 0;
    ui.setHud(S.game, S.me);
    ui.renderActions(S.game, S.me);
  }

  S.musicAcc += dt;
  if (S.musicAcc >= 0.5) {
    S.musicAcc = 0;
    const live = S.game;
    if (live && S.running) {
      const me = live.players[S.me];
      const hpRatio = me ? Math.max(0, me.hp / me.hpMax) : 1;
      const danger = me && me.breached ? 1 : 1 - Math.min(1, me ? me.door.hp / me.door.maxHp : 1);
      const waveHeat = Math.min(1, Math.max(0, (live.waveStarted - 1) / 22));
      audio.setIntensity(
        Math.min(1, waveHeat * 0.75 + danger * 0.25 + (me && me.breached ? (1 - hpRatio) * 0.4 : 0)),
      );
    } else {
      audio.setIntensity(0);
    }
  }
}

/* ---------------- 联机 ---------------- */

async function hostRoom() {
  if (serverInfo.maintenance) {
    ui.toast(REASONS.maintenance);
    return;
  }
  const code = newCode(6);
  const hint = await net.probe(code, "host");
  if (!hint.ok) {
    ui.toast(REASONS[hint.reason] || "开房间失败");
    return;
  }
  S.roomCode = code;
  S.partner = "";
  ui.show("lobby");
  ui.setLobby({
    code: "",
    isHost: true,
    hostName: displayName(),
    guestName: "",
    status: "正在开房间…",
    canStart: false,
  });
  try {
    const res = await net.connect({ code, as: "host", name: netName() });
    S.role = res.role;
    S.partner = res.partner || "";
    ui.setLobby({
      code,
      isHost: true,
      hostName: displayName(),
      guestName: S.partner,
      status: S.partner ? "室友已经就位" : "房间开好了，把房号发给室友",
      canStart: Boolean(S.partner),
    });
  } catch (err) {
    ui.toast(err.message || "开房间失败");
    ui.show("duo");
  }
}

async function joinRoom(code) {
  if (serverInfo.maintenance) {
    ui.toast(REASONS.maintenance);
    return;
  }
  let hint = await net.probe(code, "guest");
  for (let i = 0; i < 4 && hint.reason === "not-found"; i++) {
    await new Promise((r) => setTimeout(r, 400));
    hint = await net.probe(code, "guest");
  }
  if (!hint.ok) {
    ui.toast(REASONS[hint.reason] || "进不去这个房间");
    return;
  }
  S.roomCode = code;
  ui.show("lobby");
  ui.setLobby({
    code,
    isHost: false,
    hostName: "",
    guestName: "你",
    status: "正在敲门…",
    canStart: false,
  });
  try {
    const res = await net.connect({ code, as: "guest", name: netName() });
    S.role = res.role;
    S.partner = res.partner || "";
    net.send({ k: "char", char: myChar() });
    ui.setLobby({
      code,
      isHost: false,
      hostName: S.partner || "房主",
      guestName: "你",
      status: "已经进屋了，等房主开局",
      canStart: false,
    });
  } catch (err) {
    ui.toast(err.message || "进不去这个房间");
    ui.show("duo");
  }
}

net.on("peer-join", (msg) => {
  if (S.role !== "host") return;
  S.partner = msg.name || "室友";
  ui.setLobby({
    code: S.roomCode,
    isHost: true,
    hostName: displayName(),
    guestName: S.partner,
    status: "室友已经就位",
    canStart: true,
  });
  ui.toast(`${S.partner} 进来了`);
  net.send({ k: "char", char: myChar() });
  vibrate(20);
  if (ui.screen === "lobby") audio.play("ui");
});

net.on("peer-name", (msg) => {
  if (S.role === "host" && msg.role === "guest") {
    S.partner = msg.name || S.partner;
    ui.setLobby({
      code: S.roomCode,
      isHost: true,
      hostName: displayName(),
      guestName: S.partner,
      status: "室友已经就位",
      canStart: true,
    });
  }
});

net.on("peer-leave", (msg) => {
  if (S.role === "guest" && msg && msg.role === "host") {
    if (S.running && S.mode === "duo") {
      S.running = false;
      S.game = null;
      ui.toast("房主掉线，这一局结束了");
      ui.show("home");
      ui.renderHome(profile, Boolean(profile.run));
    } else if (ui.screen === "lobby") {
      ui.toast("房主离开了");
      ui.show("duo");
    }
    net.close();
    return;
  }
  S.partner = "";
  if (S.role === "host") {
    ui.toast("室友断开了");
    if (ui.screen === "lobby") {
      ui.setLobby({
        code: S.roomCode,
        isHost: true,
        hostName: displayName(),
        guestName: "",
        status: "室友离开了，等他回来",
        canStart: false,
      });
    }
  }
});

net.on("closed", () => {
  if (S.role === "guest") {
    ui.toast("和房主的连接断了");
    S.running = false;
    ui.show("home");
  } else if (ui.screen === "lobby") {
    ui.toast("房间连接断了");
    ui.show("duo");
  }
});

net.on("admin", (msg) => {
  ui.toast(msg.reason || (msg.kind === "kick" ? "你被管理员踢出房间" : "房间被管理员解散"));
  S.running = false;
  S.paused = false;
  S.game = null;
  veil.hidden = true;
  net.close();
  ui.show("home");
  ui.renderHome(profile, Boolean(profile.run));
});

net.on("peer", (payload) => {
  if (!payload) return;
  if (payload.k === "char") {
    S.partnerChar = payload.char || "";
    return;
  }
  if (S.role === "host") {
    if (payload.k === "act" && S.game) {
      applyAction(S.game, 1, payload.a);
    }
    return;
  }
  if (payload.k === "start") {
    startDuoGuest(payload);
    return;
  }
  if (payload.k === "snap" && S.game) {
    applySnapshot(S.game, payload.s);
    return;
  }
  if (payload.k === "over" && S.game) {
    applySnapshot(S.game, payload.s);
    finishRun(payload.results[1]);
  }
});

/* ---------------- 交互 ---------------- */

ui.on("solo", () => startSolo(false));
ui.on("continue", () => startSolo(true));
ui.on("host", () => hostRoom());
ui.on("join", (code) => joinRoom(code));
ui.on("start-duo", () => startDuoHost());

ui.on("copy-lobby", async () => {
  if (!S.roomCode) {
    ui.toast("房间还在连，等一下");
    return;
  }
  const ok = await copyText(S.roomCode);
  ui.toast(ok ? "房号已复制" : `房号：${S.roomCode}`);
});

function struggleNow() {
  const g = S.game;
  if (!g || !S.running || S.paused) return;
  const p = g.players[S.me];
  if (!p?.qte) return;
  if (S.role === "host") {
    const res = applyAction(g, S.me, { type: "struggle" });
    if (!res.ok) ui.toast(res.why);
  } else if (net.open) {
    net.send({ k: "act", a: { type: "struggle" } });
  } else {
    ui.toast("连接断了");
  }
}

ui.on("struggle", () => struggleNow());

ui.on("action", (id) => {
  const g = S.game;
  const me = g?.players[S.me];
  if (me?.qte) {
    ui.toast("先处理正在发生的鬼技能");
    return;
  }
  if (!g || !S.running || S.paused) return;
  const p = g.players[S.me];
  if (!p || !p.alive) {
    ui.toast("你已经倒下了");
    return;
  }
  if (id.startsWith("slot")) {
    openTurretSheet(Number(id.slice(4)));
    return;
  }
  let action = null;
  if (id === "bed") action = { type: "bed" };
  else if (id === "door") action = { type: "door" };
  else if (id === "repair") action = { type: "repair" };
  else if (id === "flash") action = { type: "flash" };
  else if (id === "shield") action = { type: "shield" };
  else if (id.startsWith("turret")) action = { type: "upgradeTurret", slot: Number(id.slice(6)) };
  if (!action) return;

  if (S.role === "host") {
    const res = applyAction(g, S.me, action);
    if (!res.ok) ui.toast(res.why);
  } else if (net.open) {
    net.send({ k: "act", a: action });
    audio.play("ui");
  } else {
    ui.toast("连接断了");
  }
});

function openTurretSheet(slot) {
  const g = S.game;
  const p = g.players[S.me];
  S.pendingSlot = slot;
  const options = Object.keys(TURRETS).map((key) => {
    const def = TURRETS[key];
    return {
      id: key,
      icon: key,
      name: `${def.name} · ${def.cost} 金币`,
      desc: `${def.desc} · ${(def.dmg / def.cd).toFixed(1)} dps`,
      price: def.cost,
      locked: p.coins < def.cost,
    };
  });
  ui.openSheet(`炮位 ${slot + 1} 选个炮台`, options);
}

ui.on("sheet-pick", (id) => {
  if (id === "wipe-yes") {
    wipe();
    location.reload();
    return;
  }
  const g = S.game;
  if (!g || S.pendingSlot < 0) return;
  const action = { type: "build", slot: S.pendingSlot, kind: id };
  S.pendingSlot = -1;
  if (S.role === "host") {
    const res = applyAction(g, S.me, action);
    if (!res.ok) ui.toast(res.why);
  } else {
    net.send({ k: "act", a: action });
  }
});

ui.on("pause", () => {
  if (!S.running) return;
  if (S.mode === "duo") {
    ui.toast("联机中不能暂停");
    return;
  }
  S.paused = true;
  veil.hidden = false;
  saveRun();
  audio.setPaused(true);
});

ui.on("resume", () => {
  S.paused = false;
  veil.hidden = true;
  S.lastT = 0;
  audio.setPaused(false);
});

ui.on("quit", () => {
  if (S.mode === "solo") saveRun();
  S.running = false;
  S.paused = false;
  veil.hidden = true;
  S.game = null;
  net.close();
  ui.show("home");
  ui.renderHome(profile, Boolean(profile.run));
});

ui.on("again", () => {
  if (S.mode === "duo" && net.open) {
    ui.show("lobby");
    ui.setLobby({
      code: S.roomCode,
      isHost: S.role === "host",
      hostName: S.role === "host" ? displayName() : S.partner || "房主",
      guestName: S.role === "host" ? S.partner : "你",
      status: "再来一局？房主点开始",
      canStart: S.role === "host" && Boolean(S.partner),
    });
    return;
  }
  startSolo(false);
});

ui.on("leave", () => {
  if (S.running && S.mode === "solo") saveRun();
  S.running = false;
  S.paused = false;
  veil.hidden = true;
  S.game = null;
  net.close();
  ui.renderHome(profile, Boolean(profile.run));
  renderSave();
});

ui.on("char", (id) => {
  profile.char = id;
  const mods = charMods(id);
  if (S.game && S.mode === "solo" && S.game.players[0]) {
    S.game.players[0].char = id;
    S.game.players[0].mods = mods;
  }
  if (profile.run && profile.run.players && profile.run.players[0]) {
    profile.run.players[0].char = id;
    profile.run.players[0].mods = mods;
  }
  persist(profile);
  ui.renderHome(profile, Boolean(profile.run));
  audio.play("ui");
});

ui.on("toggle-sound", () => {
  profile.settings.sound = !profile.settings.sound;
  audio.setEnabled(profile.settings.sound);
  if (profile.settings.sound) audio.play("ui");
  ui.setSound(profile.settings.sound);
  ui.renderSettings(profile.settings, profile.name);
  persist(profile);
});

ui.on("toggle-vibrate", () => {
  profile.settings.vibrate = !profile.settings.vibrate;
  ui.renderSettings(profile.settings, profile.name);
  persist(profile);
  if (profile.settings.vibrate) vibrate(20);
});

ui.on("toggle-music", () => {
  profile.settings.music = !profile.settings.music;
  persist(profile);
  audio.setMusicEnabled(profile.settings.music);
  ui.renderSettings(profile.settings, profile.name);
  if (profile.settings.music) audio.play("ui");
});

ui.on("toggle-mild", () => {
  profile.settings.mild = !profile.settings.mild;
  persist(profile);
  audio.setMild(profile.settings.mild);
  ui.renderSettings(profile.settings, profile.name);
  if (!profile.settings.mild) vibrate(20);
});

ui.on("name", (value) => {
  profile.name = value.trim().slice(0, 12);
  persist(profile);
});

ui.on("auth-submit", async ({ mode, qq, password }) => {
  if (!serverInfo.auth) {
    ui.authError(authNote());
    return;
  }
  ui.authBusy(true);
  ui.authError("");
  try {
    const account = mode === "register"
      ? await auth.register(qq, password, profile.cloudCode)
      : await auth.login(qq, password);
    await applyAccount(account);
    ui.toast(mode === "register" ? "账号建好了，已登录" : "登录成功");
  } catch (err) {
    ui.authError(authErrorMessage(err));
  } finally {
    ui.authBusy(false);
  }
});

ui.on("auth-logout", async () => {
  try {
    await auth.logout();
  } catch (err) {
    ui.toast(`退出失败：${authErrorMessage(err)}`);
    return;
  }
  clearAccount({ clearCode: true });
  ui.toast("已退出，本地进度还在；云端存档码已从本机移除");
});

ui.on("gen-code", async () => {
  profile.cloudCode = newCode(10);
  persist(profile);
  renderSave("新存档码生成了，记得备份它");
  if (cloud.enabled) pushCloud(false);
});

ui.on("copy-save", async () => {
  if (!profile.cloudCode) {
    ui.toast("先点生成新码");
    return;
  }
  const ok = await copyText(profile.cloudCode);
  ui.toast(ok ? "存档码已复制" : profile.cloudCode);
});

ui.on("upload", () => pushCloud(true));
ui.on("download", () => {
  if (!profile.cloudCode) {
    ui.toast("先有存档码");
    return;
  }
  pullCloud(profile.cloudCode, true);
});
ui.on("restore", (code) => pullCloud(code, true));
ui.on("wipe", () => {
  S.pendingSlot = -1;
  ui.openSheet("清空这台设备的记录？", [
    { id: "wipe-yes", icon: "shield", name: "确认清空", desc: "本地记录和进行中的守夜都会消失" },
  ]);
});
ui.on("leave-lobby", () => {
  net.close();
  S.partner = "";
  ui.show("duo");
});

ui.on("screen", (name) => {
  const scene = name === "game" ? "game" : name === "over" ? "over" : name === "lobby" || name === "duo" ? "lobby" : "home";
  audio.setScene(scene);
  if (scene !== "game") audio.setPaused(false);
  if (name === "game") requestAnimationFrame(resizeCanvas);
  if (name === "home") {
    ui.renderHome(profile, Boolean(profile.run));
    requestAnimationFrame(() => menu.resize());
  }
  if (name === "save") renderSave();
  if (name === "settings") ui.renderSettings(profile.settings, profile.name);
  if (name === "account") ui.renderAuth(profile.account || null, authNote());
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/* ---------------- 启动 ---------------- */

function onResize() {
  menu.resize();
  resizeCanvas();
}
window.addEventListener("resize", onResize);
window.addEventListener("orientationchange", () => setTimeout(onResize, 200));
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(onResize).observe(stage);
}

document.addEventListener(
  "pointerdown",
  () => {
    audio.unlock();
  },
  { once: true },
);

document.addEventListener("keydown", (e) => {
  if (ui.screen !== "game" || !S.running) return;
  const me = S.game?.players[S.me];
  if (me?.qte && (e.code === "Space" || e.key === " " || e.key === "f" || e.key === "F")) {
    e.preventDefault();
    if (!e.repeat) struggleNow();
    return;
  }
  if (e.key >= "1" && e.key <= "8") {
    const cards = document.querySelectorAll("#actions .act");
    const card = cards[Number(e.key) - 1];
    if (card) card.click();
  }
  if (e.key === "p" || e.key === "P") {
    document.getElementById("btn-pause").click();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    saveRun();
    audio.setPaused(true);
    if (S.running && S.mode === "solo" && !S.paused) {
      S.paused = true;
      veil.hidden = false;
    }
  } else if (!S.paused) {
    audio.setPaused(false);
  }
});
window.addEventListener("pagehide", saveRun);

if (typeof window !== "undefined") {
  window.__dorm = { S, profile, ui, net, auth, get cloud() { return cloud; }, saveRun, startSolo };
}

audio.setEnabled(profile.settings.sound);
audio.setMusicEnabled(profile.settings.music !== false);
audio.setMild(profile.settings.mild !== false);
audio.setScene("home");
ui.setSound(profile.settings.sound);
ui.renderHome(profile, Boolean(profile.run));
ui.renderSettings(profile.settings, profile.name);
document.getElementById("build-info").textContent = "";
initCloud();
menu.resize();
requestAnimationFrame(frame);
requestAnimationFrame(resizeCanvas);
