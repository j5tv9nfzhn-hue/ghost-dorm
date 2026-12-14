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
    hpMul: 1.18,
    dpsBase: 6,
    dpsMul: 1.045,
    speedBase: 60,
    speedAdd: 1.2,
    bountyBase: 9,
    bountyAdd: 2,
    coinPerWave: 6,
  },
  turret: { maxLvl: 5, baseUpCost: 1.55 },
  elite: { hp: 1.8, dps: 1.25, speed: 1.12, bounty: 2.5 },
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
  wraith: {
    name: "裂口",
    hp: 1,
    dps: 1,
    speed: 1,
    bounty: 1,
    color: "#ff9aa4",
    trait: "爪子最狠，先清掉它",
    from: 1,
    weight: 1,
  },
  shade: {
    name: "长腿",
    hp: 0.62,
    dps: 0.8,
    speed: 1.6,
    bounty: 1.1,
    color: "#8fd0ff",
    trait: "跑得最快，别让它贴门",
    from: 2,
    weight: 0.72,
  },
  hulk: {
    name: "缝合",
    hp: 2.3,
    dps: 1.35,
    speed: 0.62,
    bounty: 1.7,
    color: "#c39bff",
    trait: "血厚拳重，要集火",
    from: 5,
    weight: 0.5,
  },
  sadako: {
    name: "贞子",
    hp: 1.85,
    dps: 1.15,
    speed: 0.58,
    bounty: 2.1,
    color: "#cfe0ff",
    trait: "湿发阴冷，闪光只定得住一半",
    from: 4,
    weight: 0.4,
    stunResist: 0.45,
    slowResist: 0.7,
  },
  bixian: {
    name: "笔仙",
    hp: 0.72,
    dps: 0.85,
    speed: 1.32,
    bounty: 1.5,
    color: "#a9b8ff",
    trait: "飘着走，冰霜减速减半",
    from: 6,
    weight: 0.34,
    slowResist: 0.5,
  },
  bride: {
    name: "鬼新娘",
    hp: 1.3,
    dps: 1.3,
    speed: 1.08,
    bounty: 1.9,
    color: "#ff5f6d",
    trait: "红盖头盖到肩，残血会发狂",
    from: 8,
    weight: 0.32,
    enrage: { at: 0.45, speed: 1.28, dps: 1.2 },
  },
};

export const GHOST_SKILLS = {
  wraith: {
    key: "rift",
    name: "裂门",
    title: "门板从中间裂开了",
    desc: "裂口把爪子卡进门缝，快速点击把门压回去",
    verb: "压门",
    needed: 18,
    duration: 6,
    cooldown: 24,
    first: 2.2,
    damage: 0.12,
    reward: 8,
    color: "#ff9aa4",
  },
  shade: {
    key: "pounce",
    name: "踩影",
    title: "长腿跨过了门",
    desc: "它贴着墙根溜进来，快速点击把影子甩回门外",
    verb: "甩开",
    needed: 20,
    duration: 5.5,
    cooldown: 22,
    first: 2.6,
    damage: 0.13,
    reward: 9,
    color: "#8fd0ff",
  },
  hulk: {
    key: "slam",
    name: "撞门",
    title: "缝合在蓄力撞门",
    desc: "它退后一步蓄力，快速点击顶住门板",
    verb: "顶住",
    needed: 16,
    duration: 5.5,
    cooldown: 26,
    first: 2.4,
    damage: 0.16,
    reward: 12,
    color: "#c39bff",
  },
  sadako: {
    key: "grab",
    name: "电视",
    title: "贞子从电视里爬出来",
    desc: "一只湿手抓住了你的脚踝，快速点击挣脱",
    verb: "挣脱",
    needed: 24,
    duration: 7,
    cooldown: 30,
    first: 1.8,
    damage: 0.18,
    reward: 14,
    color: "#cfe0ff",
    prop: "tv",
  },
  bixian: {
    key: "charm",
    name: "画符",
    title: "门上多了一道纸符",
    desc: "笔仙在门上落笔，快速点击把符撕掉",
    verb: "撕符",
    needed: 14,
    duration: 6,
    cooldown: 24,
    first: 2.8,
    damage: 0.1,
    reward: 10,
    color: "#a9b8ff",
  },
  bride: {
    key: "veil",
    name: "红盖头",
    title: "红盖头罩住了房间",
    desc: "盖头压下来，快速点击把它掀开",
    verb: "掀开",
    needed: 22,
    duration: 6.5,
    cooldown: 30,
    first: 2.2,
    damage: 0.2,
    reward: 15,
    color: "#ff5f6d",
  },
};

export function waveCount(wave) {
  return Math.min(7, 1 + Math.floor(wave / 3));
}

export function isEliteWave(wave) {
  return wave >= 8 && wave % 4 === 0;
}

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
