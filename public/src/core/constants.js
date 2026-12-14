export const WORLD = { w: 1000, h: 820 };

export const CORRIDOR = { x: 40, y: 64, w: 920, h: 236, walkY: 206 };
export const WALL = { y: 300, h: 40 };
export const ROOM = { y: 340, h: 450 };
export const DOOR_W = 88;

export const ROOMS = {
  solo: [{ x: 180, w: 640, doorX: 500, accent: "#5ce1c9", accentDark: "#1f6f66" }],
  duo: [
    { x: 40, w: 440, doorX: 260, accent: "#5ce1c9", accentDark: "#1f6f66" },
    { x: 520, w: 440, doorX: 740, accent: "#f7b267", accentDark: "#7a4c1d" },
  ],
};

export function roomOf(mode, idx) {
  return (ROOMS[mode] || ROOMS.solo)[idx] || ROOMS.solo[0];
}

export function turretSlots(room) {
  return [
    { x: room.doorX - 152, y: ROOM.y + 70 },
    { x: room.doorX + 152, y: ROOM.y + 70 },
    { x: room.doorX, y: ROOM.y + 208 },
  ];
}

export function bedRect(room) {
  return { x: room.x + 26, y: ROOM.y + ROOM.h - 166, w: 214, h: 128 };
}

export const BAL = {
  startCoins: 100,
  maxPlayers: 2,
  bed: { maxLvl: 12, baseCost: 38, costMul: 1.55, baseIncome: 2, incomeMul: 1.5 },
  door: { maxLvl: 12, baseCost: 55, costMul: 1.6, baseHp: 140, hpMul: 1.55 },
  repair: { healRatio: 0.3, costRatio: 0.13 },
  flash: { cost: 35, cd: 15, dur: 2.6, radius: 520 },
  shield: { cost: 45, cd: 19, dur: 5 },
  breach: { hp: 100, drain: 9.5, eventEvery: 0.5 },
  wave: {
    firstAt: 12,
    interval: 26,
    hpBase: 30,
    hpMul: 1.19,
    dpsBase: 6,
    dpsMul: 1.055,
    speedBase: 60,
    speedAdd: 1.2,
    bountyBase: 9,
    bountyAdd: 2,
    coinPerWave: 6,
  },
  turret: { maxLvl: 5, baseUpCost: 1.55 },
};

export const TURRETS = {
  gun: {
    key: "gun",
    name: "机枪",
    desc: "单体速射，性价比高",
    cost: 40,
    dmg: 4,
    cd: 0.5,
    range: 350,
    grow: 1.55,
    color: "#ffd166",
  },
  frost: {
    key: "frost",
    name: "冰霜",
    desc: "命中减速 45%",
    cost: 55,
    dmg: 2,
    cd: 0.85,
    range: 300,
    grow: 1.55,
    slow: 1.6,
    color: "#7fd8ff",
  },
  tesla: {
    key: "tesla",
    name: "电击",
    desc: "连锁 3 个目标",
    cost: 75,
    dmg: 6,
    cd: 1.1,
    range: 330,
    grow: 1.55,
    chain: 3,
    color: "#c9a9ff",
  },
};

export const GHOSTS = {
  wraith: { name: "裂口", hp: 1, dps: 1, speed: 1, bounty: 1, color: "#c8b7a2" },
  shade: { name: "长腿", hp: 0.62, dps: 0.8, speed: 1.6, bounty: 1.1, color: "#9fb0c4" },
  hulk: { name: "缝合", hp: 2.3, dps: 1.35, speed: 0.62, bounty: 1.7, color: "#c39bff" },
};

export function bedCost(lvl) {
  return Math.round(BAL.bed.baseCost * Math.pow(BAL.bed.costMul, lvl - 1));
}
export function bedIncome(lvl) {
  return BAL.bed.baseIncome * Math.pow(BAL.bed.incomeMul, lvl - 1);
}
export function doorCost(lvl) {
  return Math.round(BAL.door.baseCost * Math.pow(BAL.door.costMul, lvl - 1));
}
export function doorHp(lvl) {
  return Math.round(BAL.door.baseHp * Math.pow(BAL.door.hpMul, lvl - 1));
}
export function turretUpCost(type, lvl) {
  return Math.round(TURRETS[type].cost * Math.pow(BAL.turret.baseUpCost, lvl));
}
export function repairCost(player) {
  return Math.max(4, Math.round(player.door.maxHp * BAL.repair.costRatio));
}
export function turretStats(type, lvl) {
  const d = TURRETS[type];
  const s = Math.pow(d.grow, lvl - 1);
  return { dmg: d.dmg * s, cd: d.cd, range: d.range, dps: (d.dmg * s) / d.cd };
}
export function waveHp(wave) {
  return Math.round(BAL.wave.hpBase * Math.pow(BAL.wave.hpMul, wave - 1));
}
export function waveDps(wave) {
  return BAL.wave.dpsBase * Math.pow(BAL.wave.dpsMul, wave - 1);
}
export function waveSpeed(wave) {
  return Math.min(112, BAL.wave.speedBase + (wave - 1) * BAL.wave.speedAdd);
}

export const SPAWN_X = {
  solo: { left: 118, right: 882 },
  duo: { left: -22, right: 1022 },
};
export function waveBounty(wave) {
  return Math.round(BAL.wave.bountyBase + (wave - 1) * BAL.wave.bountyAdd);
}
