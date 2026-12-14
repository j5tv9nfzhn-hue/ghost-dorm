import {
  BAL,
  CORRIDOR,
  SPAWN_X,
  GHOSTS,
  GHOST_SKILLS,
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
  waveCount,
  isEliteWave,
} from "./constants.js";
import { DEFAULT_CHAR, charMods } from "./characters.js";

export const SAVE_VERSION = 4;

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
    qte: null,
    skillLock: 0,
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
    props: [],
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
      const feeder = g.ghosts.find((gh) => gh.pi === p.idx && gh.feasting);
      pushEvent(g, { e: "drain", pi: p.idx, hp: Math.round(p.hp), type: feeder ? feeder.type : "", elite: Boolean(feeder && feeder.elite) });
    }
    if (p.hp <= 0) eliminate(g, p);
  }

  updateQte(g, dt);
  updateGhosts(g, dt);
  updateProps(g, dt);

  if (g.ghosts.some((gh) => gh.hp <= 0)) {
    g.ghosts = g.ghosts.filter((gh) => gh.hp > 0);
  }
}

function spawnWave(g) {
  const n = g.wave;
  const alive = g.players.filter((p) => p.alive);
  if (!alive.length) return;
  const count = waveCount(n);
  for (let i = 0; i < count; i++) {
    const target = alive[Math.floor(nextRandom(g) * alive.length)];
    spawnGhost(g, pickGhostType(g, n), target.idx, { elite: isEliteWave(n) && i === 0 && count > 1 });
  }
  g.waveStarted = n;
  g.wave = n + 1;
  g.waveBanner = 2.4;
  g.nextWaveAt = g.t + BAL.wave.interval;
  pushEvent(g, { e: "wave", n, count });
}

function pickGhostType(g, wave) {
  const table = Object.entries(GHOSTS)
    .filter(([, def]) => wave >= (def.from || 1))
    .map(([type, def]) => [type, def.weight || 1]);
  let total = 0;
  for (const [, weight] of table) total += weight;
  let r = nextRandom(g) * total;
  for (const [type, weight] of table) {
    r -= weight;
    if (r <= 0) return type;
  }
  return "wraith";
}

function spawnGhost(g, typeKey, pi, opts = {}) {
  const def = GHOSTS[typeKey] || GHOSTS.wraith;
  const elite = Boolean(opts.elite);
  const eliteMod = elite ? BAL.elite : { hp: 1, dps: 1, speed: 1, bounty: 1 };
  const room = roomOf(g.mode, pi);
  const hp = Math.max(1, Math.round(waveHp(g.wave) * def.hp * eliteMod.hp));
  const fromLeft = nextRandom(g) < 0.5;
  const spawn = SPAWN_X[g.mode] || SPAWN_X.solo;
  const attackX = room.doorX + randRange(g, -30, 30);
  const lane = randRange(g, -18, 26);
  const ghost = {
    id: g.nextId++,
    type: typeKey,
    pi,
    x: fromLeft ? spawn.left : spawn.right,
    y: CORRIDOR.walkY + lane,
    hp,
    maxHp: hp,
    dps: waveDps(g.wave) * def.dps * eliteMod.dps,
    speed: waveSpeed(g.wave) * def.speed * eliteMod.speed,
    elite,
    enraged: false,
    bornAt: g.t,
    phase: "walk",
    path: [
      [room.doorX + randRange(g, -26, 26), CORRIDOR.walkY + lane * 0.4],
      [attackX, WALL.y - 26],
    ],
    atkCd: 0.45,
    stunUntil: -1,
    slowUntil: -1,
    hurt: 0,
    lunge: 0,
    bob: nextRandom(g) * Math.PI * 2,
    lastHitBy: -1,
    skillAt: g.t + randRange(g, (GHOST_SKILLS[typeKey]?.first || 8) - 2, (GHOST_SKILLS[typeKey]?.first || 8) + 3),
    skillActive: false,
    inRoom: false,
  };
  g.ghosts.push(ghost);
  pushEvent(g, { e: "spawn", id: ghost.id, type: typeKey, pi, x: ghost.x, y: ghost.y, elite });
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
  ghost.feasting = false;
  ghost.phase = "walk";
  ghost.path = [
    [ghost.x, WALL.y - 26],
    [room.doorX + randRange(g, -26, 26), CORRIDOR.walkY + randRange(g, -8, 8)],
    [room.doorX + randRange(g, -30, 30), WALL.y - 26],
  ];
}

function maybeStartSkill(g, gh, p) {
  const def = GHOST_SKILLS[gh.type];
  if (!def || gh.skillActive || p.qte || p.breached || !p.alive) return false;
  if (g.t < (p.skillLock || 0)) return false;
  if (typeof gh.skillAt !== "number") gh.skillAt = g.t + def.first;
  if (g.t < gh.skillAt || g.t < gh.stunUntil) return false;
  startSkill(g, gh, p, def);
  return true;
}

function startSkill(g, gh, p, def) {
  const room = roomOf(g.mode, p.idx);
  const bed = bedRect(room);
  const eliteBoost = gh.elite ? 1.15 : 1;
  gh.skillActive = true;
  gh.phase = "skill";
  gh.path = [];
  gh.atkCd = Math.max(gh.atkCd, def.duration + 1.4);
  gh.inRoom = false;

  if (def.prop === "tv") {
    // 电视出现在房间右侧，贞子从电视和床之间爬起来
    g.props.push({
      id: g.nextId++,
      type: "tv",
      pi: p.idx,
      ghostId: gh.id,
      x: room.x + room.w * 0.76,
      y: ROOM.y + 258,
      bornAt: g.t,
      until: g.t + def.duration + 6,
      state: "on",
    });
    gh.inRoom = true;
    gh.x = bed.x + bed.w * 0.72;
    gh.y = bed.y + bed.h * 0.2;
  }

  const needed = def.needed + (gh.elite ? 2 : 0);
  p.qte = {
    key: def.key,
    type: gh.type,
    ghostId: gh.id,
    title: def.title,
    desc: def.desc,
    verb: def.verb,
    needed,
    progress: 0,
    startedAt: g.t,
    until: g.t + def.duration,
    damage: def.damage * eliteBoost,
    reward: Math.round(def.reward * (gh.elite ? 1.6 : 1)),
    color: def.color,
    elite: Boolean(gh.elite),
  };
  pushEvent(g, {
    e: "skill",
    stage: "start",
    pi: p.idx,
    type: gh.type,
    key: def.key,
    ghostId: gh.id,
    title: def.title,
    desc: def.desc,
    needed,
    color: def.color,
    elite: Boolean(gh.elite),
    x: room.doorX,
    y: WALL.y,
  });
}

function releaseSkillGhost(g, q) {
  const gh = g.ghosts.find((item) => item.id === q.ghostId);
  if (gh) {
    gh.skillActive = false;
    gh.inRoom = false;
    gh.phase = "attack";
    gh.path = [];
    if (q.type === "sadako") {
      const room = roomOf(g.mode, gh.pi);
      gh.x = room.doorX;
      gh.y = WALL.y - 26;
    }
    gh.atkCd = 1.2;
    gh.skillAt = g.t + (GHOST_SKILLS[q.type]?.cooldown || 24);
    const owner = g.players[gh.pi];
    if (owner) owner.skillLock = g.t + 4.5;
  }
  for (const prop of g.props) {
    if (prop.ghostId !== q.ghostId || prop.type !== "tv") continue;
    prop.state = q._success ? "off" : "broken";
    prop.until = Math.min(prop.until, g.t + 4);
  }
}

function resolveSkill(g, p, success, reason) {
  const q = p.qte;
  if (!q) return null;
  p.qte = null;
  q._success = Boolean(success);
  const gh = g.ghosts.find((item) => item.id === q.ghostId);
  releaseSkillGhost(g, q);
  const room = roomOf(g.mode, p.idx);
  if (success) {
    p.coins += q.reward;
    g.stats.earned += q.reward;
    if (gh && gh.hp > 0) gh.stunUntil = Math.max(gh.stunUntil, g.t + 1.3);
    pushEvent(g, {
      e: "skill",
      stage: "success",
      pi: p.idx,
      type: q.type,
      key: q.key,
      ghostId: q.ghostId,
      reward: q.reward,
      color: q.color,
      elite: q.elite,
      x: room.doorX,
      y: WALL.y,
    });
  } else {
    const shield = g.t < p.shieldUntil;
    const dmg = p.door.maxHp * q.damage * (shield ? 0.3 : 1);
    p.door.hp = Math.max(0, p.door.hp - dmg);
    p.hurt = 0.35;
    g.stats.damage += dmg;
    pushEvent(g, {
      e: "skill",
      stage: "fail",
      pi: p.idx,
      type: q.type,
      key: q.key,
      ghostId: q.ghostId,
      damage: dmg,
      shield,
      color: q.color,
      elite: q.elite,
      x: room.doorX,
      y: WALL.y,
    });
    if (p.door.hp <= 0 && !p.breached && gh) breach(g, p, gh);
  }
  return q;
}

function updateQte(g, dt) {
  for (const p of g.players) {
    const q = p.qte;
    if (!q) continue;
    const gh = g.ghosts.find((item) => item.id === q.ghostId);
    if (!p.alive || p.breached) {
      p.qte = null;
      releaseSkillGhost(g, { ...q, _success: false });
      pushEvent(g, { e: "skill", stage: "cancel", pi: p.idx, type: q.type, key: q.key, ghostId: q.ghostId });
      continue;
    }
    if (!gh || gh.hp <= 0) {
      resolveSkill(g, p, true, "kill");
      continue;
    }
    if (g.t >= q.until) resolveSkill(g, p, false, "timeout");
  }
}

function updateProps(g, dt) {
  if (!g.props.length) return;
  g.props = g.props.filter((prop) => !prop.until || g.t < prop.until);
}

function updateGhosts(g, dt) {
  for (const gh of g.ghosts) {
    if (gh.hp <= 0) continue;
    if (gh.skillActive) {
      gh.phase = "skill";
      continue;
    }
    const def = GHOSTS[gh.type] || GHOSTS.wraith;
    const stunned = g.t < gh.stunUntil;
    const slowed = g.t < gh.slowUntil;
    const enraged = Boolean(def.enrage && gh.hp / gh.maxHp <= def.enrage.at);
    if (gh.enraged !== enraged) gh.enraged = enraged;
    const rageSpeed = enraged ? def.enrage.speed : 1;
    const speed = gh.speed * rageSpeed * (slowed ? 0.55 : 1) * (stunned ? 0 : 1);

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
    if (!p || !p.alive) {
      retarget(g, gh);
      continue;
    }
    if (p.breached) {
      // 破门的那只鬼留在床边进食；其余鬼改去撞还活着的人
      if (gh.feasting) {
        gh.phase = "feast";
        continue;
      }
      retarget(g, gh);
      continue;
    }
    if (gh.feasting) {
      gh.phase = "feast";
      continue;
    }
    if (maybeStartSkill(g, gh, p)) continue;
    gh.atkCd -= dt;
    if (gh.atkCd <= 0) {
      gh.atkCd += 0.52;
      gh.lunge = 0.22;
      const shield = g.t < p.shieldUntil;
      const rageDps = enraged ? def.enrage.dps : 1;
      const dmg = gh.dps * 0.52 * rageDps * (shield ? 0.12 : 1);
      p.door.hp = Math.max(0, p.door.hp - dmg);
      p.hurt = 0.2;
      g.stats.damage += dmg;
      pushEvent(g, { e: "door", pi: p.idx, dmg, shield, type: gh.type, elite: Boolean(gh.elite) });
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
  pushEvent(g, { e: "breach", pi: p.idx, type: gh.type, elite: Boolean(gh.elite), x: room.doorX, y: WALL.y });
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
    if (def.slow && target.hp > 0) {
      const resist = GHOSTS[target.type]?.slowResist ?? 1;
      target.slowUntil = g.t + def.slow * resist;
    }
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
    let bounty = Math.round(waveBounty(g.waveStarted || g.wave) * (GHOSTS[gh.type] || GHOSTS.wraith).bounty);
    if (gh.elite) bounty = Math.round(bounty * BAL.elite.bounty);
    const owner = g.players[gh.lastHitBy];
    if (owner && owner.alive) {
      bounty = Math.round(bounty * modsOf(owner).bounty);
      owner.coins += bounty;
      owner.kills += 1;
      g.stats.earned += bounty;
    }
    g.stats.kills += 1;
    pushEvent(g, { e: "kill", x: gh.x, y: gh.y - 20, type: gh.type, elite: Boolean(gh.elite), pi, coins: bounty, kind });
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
  const act = action || {};

  if (act.type === "struggle") {
    if (!p.qte) return fail("现在没有要挣脱的");
    const q = p.qte;
    q.progress += 1;
    pushEvent(g, {
      e: "skill",
      stage: "tap",
      pi,
      type: q.type,
      key: q.key,
      progress: q.progress,
      needed: q.needed,
      color: q.color,
    });
    if (q.progress >= q.needed) resolveSkill(g, p, true, "taps");
    return { ok: true, progress: q.progress, needed: q.needed };
  }

  if (p.breached) return fail("门已经破了，你动不了");
  if (p.qte) return fail("先处理正在发生的鬼技能");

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
          const resist = (GHOSTS[gh.type] || GHOSTS.wraith).stunResist ?? 1;
          gh.stunUntil = Math.max(gh.stunUntil, g.t + BAL.flash.dur * resist);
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
      qte: p.qte
        ? {
            key: p.qte.key,
            type: p.qte.type,
            ghostId: p.qte.ghostId,
            title: p.qte.title,
            desc: p.qte.desc,
            verb: p.qte.verb,
            needed: p.qte.needed,
            progress: p.qte.progress,
            startedAt: round(p.qte.startedAt, 2),
            until: round(p.qte.until, 2),
            color: p.qte.color,
            elite: Boolean(p.qte.elite),
          }
        : null,
    })),
    props: g.props.map((prop) => ({
      id: prop.id,
      type: prop.type,
      pi: prop.pi,
      ghostId: prop.ghostId,
      x: round(prop.x, 1),
      y: round(prop.y, 1),
      bornAt: round(prop.bornAt, 2),
      until: round(prop.until, 2),
      state: prop.state,
    })),
    ghosts: g.ghosts.map((gh) => ({
      id: gh.id,
      type: gh.type,
      pi: gh.pi,
      x: round(gh.x, 1),
      y: round(gh.y, 1),
      hp: round(gh.hp, 1),
      maxHp: gh.maxHp,
      elite: Boolean(gh.elite),
      enraged: Boolean(gh.enraged),
      bornAt: round(gh.bornAt ?? -1, 2),
      phase: gh.phase,
      feasting: Boolean(gh.feasting),
      stunUntil: round(gh.stunUntil, 2),
      slowUntil: round(gh.slowUntil, 2),
      hurt: round(gh.hurt, 2),
      lunge: round(gh.lunge, 2),
      bob: round(gh.bob, 2),
      atkCd: round(gh.atkCd, 2),
      skillActive: Boolean(gh.skillActive),
      inRoom: Boolean(gh.inRoom),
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
    p.qte = d.qte || null;
  }
  const prev = new Map(g.ghosts.map((gh) => [gh.id, gh]));
  g.ghosts = (s.ghosts || []).map((sg) => {
    const old = prev.get(sg.id);
    return {
      ...sg,
      elite: Boolean(sg.elite),
      enraged: Boolean(sg.enraged),
      skillActive: Boolean(sg.skillActive),
      inRoom: Boolean(sg.inRoom),
      bornAt: typeof sg.bornAt === "number" ? sg.bornAt : -1,
      rx: old && old.rx !== undefined ? old.rx : sg.x,
      ry: old && old.ry !== undefined ? old.ry : sg.y,
    };
  });
  g.props = Array.isArray(s.props) ? s.props.map((prop) => ({ ...prop })) : [];
  g.events = Array.isArray(s.ev) ? s.ev.slice(0, 220) : [];
}

export function serializeRun(g) {
  const copy = { ...g, events: [] };
  return JSON.stringify(copy);
}

export function restoreRun(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || (parsed.v !== SAVE_VERSION && parsed.v !== 3)) return null;
    if (parsed.mode !== "solo" || parsed.status !== "playing") return null;
    if (!Array.isArray(parsed.players) || !Array.isArray(parsed.ghosts)) return null;
    parsed.v = SAVE_VERSION;
    parsed.events = [];
    parsed.rand = parsed.rand >>> 0;
    if (!Array.isArray(parsed.props)) parsed.props = [];
    for (const gh of parsed.ghosts) {
      if (typeof gh.bornAt !== "number") gh.bornAt = -1;
      if (typeof gh.elite !== "boolean") gh.elite = false;
      if (typeof gh.enraged !== "boolean") gh.enraged = false;
      if (typeof gh.skillActive !== "boolean") gh.skillActive = false;
      if (typeof gh.inRoom !== "boolean") gh.inRoom = false;
      if (typeof gh.skillAt !== "number") gh.skillAt = parsed.t + (GHOST_SKILLS[gh.type]?.first || 8);
    }
    for (const p of parsed.players) {
      if (typeof p.hpMax !== "number") p.hpMax = BAL.breach.hp;
      if (typeof p.hp !== "number") p.hp = p.hpMax;
      if (typeof p.breached !== "boolean") p.breached = false;
      if (typeof p.breachAt !== "number") p.breachAt = -1;
      if (typeof p.drainAcc !== "number") p.drainAcc = 0;
      if (!Object.prototype.hasOwnProperty.call(p, "qte")) p.qte = null;
      if (typeof p.skillLock !== "number") p.skillLock = 0;
    }
    return parsed;
  } catch {
    return null;
  }
}
