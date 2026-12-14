import { createGame, tick, applyAction } from "../public/src/core/state.js";
import { BAL, bedCost, doorCost, doorHp, TURRETS, turretUpCost, repairCost } from "../public/src/core/constants.js";

function runBot({ label, seed, think, taps = false, dt = 1 / 30, maxT = 3600 }) {
  const g = createGame({ mode: "solo", seed });
  let nextThink = 0;
  let nextTap = 0;
  while (g.status === "playing" && g.t < maxT) {
    tick(g, dt);
    if (taps && g.players[0].qte && g.t >= nextTap) {
      nextTap = g.t + 0.12;
      applyAction(g, 0, { type: "struggle" });
    }
    if (g.t >= nextThink) {
      nextThink = g.t + 0.4;
      think(g);
    }
    g.events.length = 0;
  }
  const p = g.players[0];
  console.log(
    `${label.padEnd(10)} seed=${String(seed).padEnd(10)} 存活 ${Math.round(g.t)}s 波数=${g.waveStarted} 击杀=${g.stats.kills} 门Lv${p.door.lvl} 床Lv${p.bed.lvl} 炮=${p.turrets.map((t) => (t ? `${t.type}${t.lvl}` : "-")).join(",")} 金币=${Math.floor(p.coins)} 状态=${g.status}`,
  );
  return g;
}

const idle = () => {};

const greedy = (g) => {
  const p = g.players[0];
  const act = (a) => applyAction(g, 0, a);
  if (p.door.hp < p.door.maxHp * 0.5) {
    if (act({ type: "repair" }).ok) return;
  }
  const emptySlot = p.turrets.findIndex((t) => !t);
  if (emptySlot >= 0) {
    const order = ["gun", "frost", "gun"];
    const kind = order[emptySlot] || "tesla";
    const def = TURRETS[kind];
    if (p.coins >= def.cost) {
      if (act({ type: "build", slot: emptySlot, kind }).ok) return;
    }
  }
  if (p.turrets.some((t) => t && t.lvl < 3)) {
    const slot = p.turrets.findIndex((t) => t && t.lvl < 3);
    if (p.coins > turretUpCost(p.turrets[slot].type, p.turrets[slot].lvl) * 1.4) {
      if (act({ type: "upgradeTurret", slot }).ok) return;
    }
  }
  if (g.t < p.flashCd) {
    /* noop */
  } else if (g.ghosts.filter((gh) => Math.hypot(gh.x - 500, gh.y - 300) < 500).length >= 3) {
    if (act({ type: "flash" }).ok) return;
  }
  if (p.bed.lvl < 10 && p.coins > bedCost(p.bed.lvl) * 1.5) {
    if (act({ type: "bed" }).ok) return;
  }
  if (p.door.lvl < 10 && p.coins > doorCost(p.door.lvl) * 1.5) {
    if (act({ type: "door" }).ok) return;
  }
  if (p.door.hp < p.door.maxHp * 0.85 && p.coins > repairCost(p) * 3) act({ type: "repair" });
};

const turtler = (g) => {
  const p = g.players[0];
  const act = (a) => applyAction(g, 0, a);
  if (p.door.hp < p.door.maxHp * 0.6) {
    if (act({ type: "repair" }).ok) return;
  }
  const empty = p.turrets.findIndex((t) => !t);
  if (empty >= 0) {
    for (const kind of ["gun", "gun", "frost"]) {
      if (p.coins >= TURRETS[kind].cost * 1.2 && act({ type: "build", slot: empty, kind }).ok) return;
    }
  }
  const slot = p.turrets.findIndex((t) => t && t.lvl < 5);
  if (slot >= 0 && p.coins > turretUpCost(p.turrets[slot].type, p.turrets[slot].lvl) * 1.6) {
    if (act({ type: "upgradeTurret", slot }).ok) return;
  }
  if (p.door.lvl < 8 && p.coins > doorCost(p.door.lvl) * 1.8) {
    if (act({ type: "door" }).ok) return;
  }
  if (p.bed.lvl < 8 && p.coins > bedCost(p.bed.lvl) * 2.2) act({ type: "bed" });
};

const seeds = [12345, 777, 90210, 4242, 31337];
for (const s of seeds) runBot({ label: "idle", seed: s, think: idle });
for (const s of seeds) runBot({ label: "greedy", seed: s, think: greedy, taps: true });
for (const s of seeds) runBot({ label: "turtler", seed: s, think: turtler, taps: true });

console.log("\n关键数值：");
for (let w = 1; w <= 16; w += 1) {
  console.log(
    `  波${String(w).padStart(2)}: 鬼血=${Math.round(BAL.wave.hpBase * BAL.wave.hpMul ** (w - 1))} 鬼DPS=${(BAL.wave.dpsBase * BAL.wave.dpsMul ** (w - 1)).toFixed(1)} 门血Lv${w <= 12 ? w : 12}=${doorHp(Math.min(w, 12))} 床收入Lv${Math.min(w, 12)}=${(BAL.bed.baseIncome * BAL.bed.incomeMul ** (Math.min(w, 12) - 1)).toFixed(1)}/s`,
  );
}
