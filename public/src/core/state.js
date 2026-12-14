import {
  BAL,
  CORRIDOR,
  SPAWN_X,
  GHOSTS,
  ROOMS,
  ROOM,
  TURRETS,
  WALL,
  WORLD,
  bedCost,
  bedIncome,
  bedRect,
  doorCost,
  doorHp,
  repairCost,
  roomOf,
  turretSlots,
  turretStats,
  turretUpCost,
  waveBounty,
  waveDps,
  waveHp,
  waveSpeed,
} from "./constants.js";
import { DEFAULT_CHAR, charMods } from "./characters.js";

export const SAVE_VERSION = 3;

function modsOf(p) {
  if (!p.mods) p.mods = charMods(p.char || DEFAULT_CHAR);
  return p.mods;
}

function nextRandom(g) {
  g.rand = (g.rand + 0x6d2b79f5) >>> 0;
  let t = g.rand;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randRange(g, a, b) {
  return a + nextRandom(g) * (b - a);
}

function pushEvent(g, e) {
  if (g.events.length < 220) g.events.push(e);
}

function newPlayer(idx, name, charId) {
  const char = charId || DEFAULT_CHAR;
  const mods = charMods(char);
  const hp = doorHp(1) * mods.door;
  return {
    idx,
    char,
    mods,
    name: name || `宿舍${idx + 1}`,
    coins: Math.round(BAL.startCoins * mods.start),
    bed: { lvl: 1 },
    door: { lvl: 1, hp, maxHp: hp },
    turrets: [null, null, null],
    alive: true,
    hp: BAL.breach.hp,
    hpMax: BAL.breach.hp,
    breached: false,
    breachAt: -1,
    drainAcc: 0,
    shieldUntil: -1,
    shieldCd: -1,
    flashCd: -1,
    flashUntil: -1,
    hurt: 0,
    healed: 0,
    kills: 0,
  };
}

export function createGame({ mode = "solo", names = [], seed = 0, chars = [] } = {}) {
  const safeMode = mode === "duo" ? "duo" : "solo";
  const rooms = ROOMS[safeMode];
  const game = {
    v: SAVE_VERSION,
    mode: safeMode,
    seed: seed || ((Math.random() * 0xffffffff) >>> 0) || 1,
    rand: 0,
    t: 0,
    wave: 1,
    waveStarted: 0,
    waveBanner: 0,
    nextWaveAt: BAL.wave.firstAt,
    nextId: 1,
    players: rooms.map((_, i) => newPlayer(i, names[i], chars[i])),
    ghosts: [],
    events: [],
    status: "playing",
    winner: null,
    overAt: 0,
    stats: { kills: 0, earned: 0, spent: 0, damage: 0 },
  };
  game.rand = game.seed;
  return game;
}

export function tick(g, dt) {
  if (g.status !== "playing") {
    g.waveBanner = Math.max(0, g.waveBanner - dt);
    return;
  }
  g.t += dt;
  g.waveBanner = Math.max(0, g.waveBanner - dt);
  for (const p of g.players) p.hurt = Math.max(0, p.hurt - dt);
  for (const gh of g.ghosts) {
    gh.hurt = Math.max(0, (gh.hurt || 0) - dt);
    gh.lunge = Math.max(0, (gh.lunge || 0) - dt);
  }

  if (g.t >= g.nextWaveAt) {
    spawnWave(g);
  }

  for (const p of g.players) {
    if (!p.alive) continue;
    p.coins += bedIncome(p.bed.lvl) * dt * modsOf(p).income;
    g.stats.earned += bedIncome(p.bed.lvl) * dt * modsOf(p).income;
    runTurrets(g, p, dt);
  }

  for (const p of g.players) {
    if (!p.alive || !p.breached) continue;
    p.hp = Math.max(0, p.hp - BAL.breach.drain * dt);
    p.drainAcc += dt;
    if (p.drainAcc >= BAL.breach.eventEvery) {
      p.drainAcc = 0;
      pushEvent(g, { e: "drain", pi: p.idx, hp: Math.round(p.hp) });
    }
    if (p.hp <= 0) eliminate(g, p);
  }

  updateGhosts(g, dt);

  if (g.ghosts.some((gh) => gh.hp <= 0)) {
    g.ghosts = g.ghosts.filter((gh) => gh.hp > 0);
  }
}

function spawnWave(g) {
  const n = g.wave;
  const alive = g.players.filter((p) => p.alive);
  if (!alive.length) return;
  const count = 1 + Math.floor((n - 1) / 4);
  for (let i = 0; i < count; i++) {
    const target = alive[Math.floor(nextRandom(g) * alive.length)];
    spawnGhost(g, pickGhostType(g, n), target.idx);
  }
  g.waveStarted = n;
  g.wave = n + 1;
  g.waveBanner = 2.4;
  g.nextWaveAt = g.t + BAL.wave.interval;
  pushEvent(g, { e: "wave", n });
}

function pickGhostType(g, wave) {
  const r = nextRandom(g);
  if (wave >= 7 && r < 0.18) return "hulk";
  if (wave >= 4 && r < 0.42) return "shade";
  return "wraith";
}

function spawnGhost(g, typeKey, pi) {
  const def = GHOSTS[typeKey];
  const room = roomOf(g.mode, pi);
  const hp = Math.max(1, Math.round(waveHp(g.wave) * def.hp));
  const fromLeft = nextRandom(g) < 0.5;
  const spawn = SPAWN_X[g.mode] || SPAWN_X.solo;
  const attackX = room.doorX + randRange(g, -30, 30);
  const ghost = {
    id: g.nextId++,
    type: typeKey,
    pi,
    x: fromLeft ? spawn.left : spawn.right,
    y: CORRIDOR.walkY + randRange(g, -18, 26),
    hp,
    maxHp: hp,
    dps: waveDps(g.wave) * def.dps,
    speed: waveSpeed(g.wave) * def.speed,
    phase: "walk",
    path: [
      [room.doorX + randRange(g, -26, 26), CORRIDOR.walkY + randRange(g, -8, 8)],
      [attackX, WALL.y - 26],
    ],
    atkCd: 0.45,
    stunUntil: -1,
    slowUntil: -1,
    hurt: 0,
    lunge: 0,
    bob: nextRandom(g) * Math.PI * 2,
    lastHitBy: -1,
  };
  g.ghosts.push(ghost);
  return ghost;
}

function retarget(g, ghost) {
  const alive = g.players.filter((p) => p.alive && !p.breached && p.idx !== ghost.pi);
  if (!alive.length) {
    ghost.phase = "idle";
    ghost.path = [];
    ghost.feasting = false;
    return;
  }
  const target = alive[Math.floor(nextRandom(g) * alive.length)];
  const room = roomOf(g.mode, target.idx);
  ghost.pi = target.idx;
  ghost.phase = "walk";
  ghost.path = [
    [ghost.x, WALL.y - 26],
    [room.doorX + randRange(g, -26, 26), CORRIDOR.walkY + randRange(g, -8, 8)],
    [room.doorX + randRange(g, -30, 30), WALL.y - 26],
  ];
}

function updateGhosts(g, dt) {
  for (const gh of g.ghosts) {
    if (gh.hp <= 0) continue;
    const stunned = g.t < gh.stunUntil;
    const slowed = g.t < gh.slowUntil;
    const speed = gh.speed * (slowed ? 0.55 : 1) * (stunned ? 0 : 1);

    if (gh.path.length) {
      const target = gh.path[0];
      const dx = target[0] - gh.x;
      const dy = target[1] - gh.y;
      const dist = Math.hypot(dx, dy);
      const step = speed * dt;
      if (dist <= step || dist < 2) {
        gh.x = target[0];
        gh.y = target[1];
        gh.path.shift();
      } else {
        gh.x += (dx / dist) * step;
        gh.y += (dy / dist) * step;
      }
      gh.phase = "walk";
      continue;
    }

    gh.phase = "attack";
    const p = g.players[gh.pi];
    if (!p || !p.alive || p.breached) {
      retarget(g, gh);
      continue;
    }
    if (gh.feasting) {
      gh.phase = "feast";
      continue;
    }
    gh.atkCd -= dt;
    if (gh.atkCd <= 0) {
      gh.atkCd += 0.52;
      gh.lunge = 0.22;
      const shield = g.t < p.shieldUntil;
      const dmg = gh.dps * 0.52 * (shield ? 0.12 : 1);
      p.door.hp = Math.max(0, p.door.hp - dmg);
      p.hurt = 0.2;
      g.stats.damage += dmg;
      pushEvent(g, { e: "door", pi: p.idx, dmg, shield });
      if (p.door.hp <= 0 && !p.breached) breach(g, p, gh);
    }
  }
}

function breach(g, p, gh) {
  if (p.breached || !p.alive) return;
  p.breached = true;
  p.breachAt = g.t;
  p.door.hp = 0;
  p.hp = p.hpMax;
  p.drainAcc = 0;
  const room = roomOf(g.mode, p.idx);
  const bed = bedRect(room);
  gh.feasting = true;
  gh.phase = "enter";
  gh.atkCd = 0.4;
  gh.path = [
    [room.doorX, WALL.y + 64],
    [room.doorX + (p.idx === 0 ? 42 : -42), ROOM.y + 150],
    [bed.x + bed.w * 0.62, bed.y + bed.h * 0.46],
  ];
  pushEvent(g, { e: "breach", pi: p.idx, type: gh.type, x: room.doorX, y: WALL.y });
  for (const other of g.ghosts) {
    if (other !== gh && other.pi === p.idx) retarget(g, other);
  }
}

function eliminate(g, p) {
  p.alive = false;
  p.door.hp = 0;
  pushEvent(g, { e: "dead", pi: p.idx });
  for (const gh of g.ghosts) {
    if (gh.pi === p.idx) retarget(g, gh);
  }
  const alive = g.players.filter((q) => q.alive);
  if (alive.length <= 1) {
    g.status = "over";
    g.overAt = g.t;
    g.winner = g.mode === "duo" ? (alive[0] ? alive[0].idx : null) : null;
  }
}

function pickTarget(g, pos, range) {
  let best = null;
  let bestDist = range;
  for (const gh of g.ghosts) {
    if (gh.hp <= 0) continue;
    const d = Math.hypot(gh.x - pos.x, gh.y - pos.y);
    if (d < bestDist) {
      bestDist = d;
      best = gh;
    }
  }
  return best;
}

function runTurrets(g, p, dt) {
  const room = roomOf(g.mode, p.idx);
  const slots = turretSlots(room);
  for (let i = 0; i < p.turrets.length; i++) {
    const tur = p.turrets[i];
    if (!tur) continue;
    tur.cd -= dt;
    if (tur.cd > 0) continue;
    const stats = turretStats(tur.type, tur.lvl);
    const pos = slots[i];
    const target = pickTarget(g, pos, stats.range);
    if (!target) {
      tur.cd = 0.05;
      continue;
    }
    tur.cd = stats.cd;
    const def = TURRETS[tur.type];
    hitGhost(g, target, stats.dmg * modsOf(p).turret, p.idx, tur.type);
    if (def.slow && target.hp > 0) target.slowUntil = g.t + def.slow;
    const shot = {
      e: "shot",
      kind: tur.type,
      x: pos.x,
      y: pos.y - 26,
      tx: target.x,
      ty: target.y - 18,
      chain: [],
    };
    if (def.chain) {
      let from = target;
      for (let c = 1; c < def.chain; c++) {
        const next = pickChainTarget(g, from, target.id, 120);
        if (!next) break;
        hitGhost(g, next, stats.dmg * 0.6 * modsOf(p).turret, p.idx, tur.type);
        shot.chain.push([next.x, next.y - 18]);
        from = next;
      }
    }
    pushEvent(g, shot);
  }
}

function pickChainTarget(g, from, primaryId, range) {
  let best = null;
  let bestDist = range;
  for (const gh of g.ghosts) {
    if (gh.hp <= 0 || gh.id === primaryId) continue;
    const d = Math.hypot(gh.x - from.x, gh.y - from.y);
    if (d < bestDist && d > 1) {
      bestDist = d;
      best = gh;
    }
  }
  return best;
}

function hitGhost(g, gh, dmg, pi, kind) {
  gh.hp -= dmg;
  gh.hurt = 0.14;
  gh.lastHitBy = pi;
  if (gh.hp <= 0) {
    let bounty = Math.round(waveBounty(g.waveStarted || g.wave) * GHOSTS[gh.type].bounty);
    const owner = g.players[gh.lastHitBy];
    if (owner && owner.alive) {
      bounty = Math.round(bounty * modsOf(owner).bounty);
      owner.coins += bounty;
      owner.kills += 1;
      g.stats.earned += bounty;
    }
    g.stats.kills += 1;
    pushEvent(g, { e: "kill", x: gh.x, y: gh.y - 20, type: gh.type, pi, coins: bounty, kind });
  }
}

function fail(why) {
  return { ok: false, why };
}

export function applyAction(g, pi, action) {
  const p = g.players[pi];
  if (!p) return fail("无此玩家");
  if (g.status !== "playing") return fail("本局已结束");
  if (!p.alive) return fail("你已被淘汰");
  if (p.breached) return fail("门已经破了，你动不了");
  const act = action || {};

  switch (act.type) {
    case "bed": {
      if (p.bed.lvl >= BAL.bed.maxLvl) return fail("床已满级");
      const cost = bedCost(p.bed.lvl);
      if (p.coins < cost) return fail("金币不够");
      p.coins -= cost;
      g.stats.spent += cost;
      p.bed.lvl += 1;
      pushEvent(g, { e: "build", pi, kind: "bed" });
      return { ok: true, cost };
    }
    case "door": {
      if (p.door.lvl >= BAL.door.maxLvl) return fail("门已满级");
      const cost = doorCost(p.door.lvl);
      if (p.coins < cost) return fail("金币不够");
      const before = p.door.maxHp;
      p.coins -= cost;
      g.stats.spent += cost;
      p.door.lvl += 1;
      p.door.maxHp = doorHp(p.door.lvl) * modsOf(p).door;
      p.door.hp = Math.min(p.door.maxHp, p.door.hp + (p.door.maxHp - before));
      pushEvent(g, { e: "build", pi, kind: "door" });
      return { ok: true, cost };
    }
    case "repair": {
      const cost = repairCost(p);
      if (p.door.hp >= p.door.maxHp) return fail("门是完好的");
      if (p.coins < cost) return fail("金币不够");
      p.coins -= cost;
      g.stats.spent += cost;
      p.door.hp = Math.min(p.door.maxHp, p.door.hp + p.door.maxHp * BAL.repair.healRatio * modsOf(p).repair);
      p.healed = 0.5;
      pushEvent(g, { e: "build", pi, kind: "repair" });
      return { ok: true, cost };
    }
    case "build": {
      const slot = act.slot | 0;
      if (slot < 0 || slot > 2) return fail("没有这个炮位");
      if (p.turrets[slot]) return fail("这里已经有炮台");
      const def = TURRETS[act.kind];
      if (!def) return fail("未知炮台");
      if (p.coins < def.cost) return fail("金币不够");
      p.coins -= def.cost;
      g.stats.spent += def.cost;
      p.turrets[slot] = { type: def.key, lvl: 1, cd: 0.25 };
      pushEvent(g, { e: "build", pi, kind: "turret", slot });
      return { ok: true, cost: def.cost };
    }
    case "upgradeTurret": {
      const slot = act.slot | 0;
      const tur = p.turrets[slot];
      if (!tur) return fail("炮位是空的");
      if (tur.lvl >= BAL.turret.maxLvl) return fail("炮台已满级");
      const cost = turretUpCost(tur.type, tur.lvl);
      if (p.coins < cost) return fail("金币不够");
      p.coins -= cost;
      g.stats.spent += cost;
      tur.lvl += 1;
      pushEvent(g, { e: "build", pi, kind: "turret", slot });
      return { ok: true, cost };
    }
    case "flash": {
      if (g.t < p.flashCd) return fail("闪光还在冷却");
      if (p.coins < BAL.flash.cost) return fail("金币不够");
      p.coins -= BAL.flash.cost;
      g.stats.spent += BAL.flash.cost;
      p.flashCd = g.t + BAL.flash.cd * modsOf(p).flash;
      p.flashUntil = g.t + 0.6;
      const room = roomOf(g.mode, p.idx);
      let stunned = 0;
      for (const gh of g.ghosts) {
        if (Math.hypot(gh.x - room.doorX, gh.y - WALL.y) < BAL.flash.radius) {
          gh.stunUntil = Math.max(gh.stunUntil, g.t + BAL.flash.dur);
          stunned += 1;
        }
      }
      pushEvent(g, { e: "flash", pi: p.idx, x: room.doorX, y: WALL.y, stunned });
      return { ok: true, cost: BAL.flash.cost, stunned };
    }
    case "shield": {
      if (g.t < p.shieldCd) return fail("铁门还在冷却");
      if (p.coins < BAL.shield.cost) return fail("金币不够");
      p.coins -= BAL.shield.cost;
      g.stats.spent += BAL.shield.cost;
      p.shieldCd = g.t + BAL.shield.cd;
      p.shieldUntil = g.t + BAL.shield.dur;
      pushEvent(g, { e: "shield", pi: p.idx });
      return { ok: true, cost: BAL.shield.cost };
    }
    default:
      return fail("未知操作");
  }
}

export function drainEvents(g) {
  const events = g.events;
  g.events = [];
  return events;
}

export function gameResult(g, meIdx = 0) {
  const me = g.players[meIdx] || g.players[0];
  const won = g.mode === "duo" ? g.winner === meIdx : false;
  const kills = me.kills || 0;
  return {
    mode: g.mode,
    won,
    winner: g.winner,
    wave: g.waveStarted,
    kills,
    coins: Math.floor(me.coins),
    earned: Math.floor(g.stats.earned),
    time: Math.round(g.t),
    score: g.waveStarted * 120 + kills * 12,
  };
}

function round(n, p = 2) {
  const f = Math.pow(10, p);
  return Math.round(n * f) / f;
}

export function netSnapshot(g, events = []) {
  return {
    t: round(g.t, 2),
    wave: g.wave,
    waveStarted: g.waveStarted,
    waveBanner: round(g.waveBanner, 2),
    nextWaveAt: round(g.nextWaveAt, 2),
    status: g.status,
    winner: g.winner,
    kills: g.stats.kills,
    players: g.players.map((p) => ({
      name: p.name,
      char: p.char,
      coins: round(p.coins, 1),
      bedLvl: p.bed.lvl,
      doorLvl: p.door.lvl,
      doorHp: round(p.door.hp, 1),
      doorMax: p.door.maxHp,
      turrets: p.turrets.map((t) => (t ? { type: t.type, lvl: t.lvl, cd: round(t.cd, 2) } : null)),
      alive: p.alive,
      hp: round(p.hp, 1),
      hpMax: p.hpMax,
      breached: p.breached,
      breachAt: round(p.breachAt, 2),
      shieldUntil: round(p.shieldUntil, 2),
      shieldCd: round(p.shieldCd, 2),
      flashCd: round(p.flashCd, 2),
      flashUntil: round(p.flashUntil, 2),
      hurt: round(p.hurt, 2),
      kills: p.kills,
    })),
    ghosts: g.ghosts.map((gh) => ({
      id: gh.id,
      type: gh.type,
      pi: gh.pi,
      x: round(gh.x, 1),
      y: round(gh.y, 1),
      hp: round(gh.hp, 1),
      maxHp: gh.maxHp,
      phase: gh.phase,
      feasting: Boolean(gh.feasting),
      stunUntil: round(gh.stunUntil, 2),
      slowUntil: round(gh.slowUntil, 2),
      hurt: round(gh.hurt, 2),
      lunge: round(gh.lunge, 2),
      bob: round(gh.bob, 2),
      atkCd: round(gh.atkCd, 2),
    })),
    ev: events,
  };
}

export function applySnapshot(g, s) {
  if (!s) return;
  g.t = s.t;
  g.wave = s.wave;
  g.waveStarted = s.waveStarted;
  g.waveBanner = s.waveBanner;
  g.nextWaveAt = s.nextWaveAt;
  g.status = s.status;
  g.winner = s.winner;
  g.stats.kills = s.kills;
  for (let i = 0; i < g.players.length; i++) {
    const p = g.players[i];
    const d = s.players && s.players[i];
    if (!p || !d) continue;
    p.name = d.name;
    if (d.char) {
      p.char = d.char;
      p.mods = charMods(d.char);
    }
    p.coins = d.coins;
    p.bed.lvl = d.bedLvl;
    p.door.lvl = d.doorLvl;
    p.door.hp = d.doorHp;
    p.door.maxHp = d.doorMax;
    p.turrets = d.turrets.map((t) => (t ? { type: t.type, lvl: t.lvl, cd: t.cd } : null));
    p.alive = d.alive;
    p.hp = d.hp;
    p.hpMax = d.hpMax;
    p.breached = Boolean(d.breached);
    p.breachAt = d.breachAt;
    p.shieldUntil = d.shieldUntil;
    p.shieldCd = d.shieldCd;
    p.flashCd = d.flashCd;
    p.flashUntil = d.flashUntil;
    p.hurt = d.hurt;
    p.kills = d.kills;
  }
  const prev = new Map(g.ghosts.map((gh) => [gh.id, gh]));
  g.ghosts = (s.ghosts || []).map((sg) => {
    const old = prev.get(sg.id);
    return { ...sg, rx: old && old.rx !== undefined ? old.rx : sg.x, ry: old && old.ry !== undefined ? old.ry : sg.y };
  });
  g.events = Array.isArray(s.ev) ? s.ev.slice(0, 220) : [];
}

export function serializeRun(g) {
  const copy = { ...g, events: [] };
  return JSON.stringify(copy);
}

export function restoreRun(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || parsed.v !== SAVE_VERSION) return null;
    if (parsed.mode !== "solo" || parsed.status !== "playing") return null;
    if (!Array.isArray(parsed.players) || !Array.isArray(parsed.ghosts)) return null;
    parsed.events = [];
    parsed.rand = parsed.rand >>> 0;
    for (const p of parsed.players) {
      if (typeof p.hpMax !== "number") p.hpMax = BAL.breach.hp;
      if (typeof p.hp !== "number") p.hp = p.hpMax;
      if (typeof p.breached !== "boolean") p.breached = false;
      if (typeof p.breachAt !== "number") p.breachAt = -1;
      if (typeof p.drainAcc !== "number") p.drainAcc = 0;
    }
    return parsed;
  } catch {
    return null;
  }
}
