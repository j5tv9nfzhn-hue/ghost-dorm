/**
 * 鬼技能状态机测试：六只鬼各触发一次，检查挣脱、失败、电视道具和双人快照。
 * 不依赖浏览器，不读网络。
 */

import {
  applyAction,
  applySnapshot,
  createGame,
  netSnapshot,
  restoreRun,
  serializeRun,
  tick,
} from "../public/src/core/state.js";
import { GHOST_SKILLS, WALL, roomOf } from "../public/src/core/constants.js";

let failed = 0;
function check(label, fn) {
  try {
    fn();
    console.log(`${label}: OK`);
  } catch (err) {
    failed += 1;
    console.error(`${label}: FAIL · ${err && err.message}`);
  }
}

function assert(ok, message) {
  if (!ok) throw new Error(message);
}

function ghost(type, at = 0) {
  return {
    id: 900,
    type,
    pi: 0,
    x: 500,
    y: 280,
    rx: 500,
    ry: 280,
    hp: 120,
    maxHp: 120,
    dps: 8,
    speed: 40,
    elite: false,
    enraged: false,
    bornAt: at,
    phase: "attack",
    path: [],
    atkCd: 0.5,
    stunUntil: -1,
    slowUntil: -1,
    hurt: 0,
    lunge: 0,
    bob: 0,
    lastHitBy: -1,
    skillAt: 0,
    skillActive: false,
    inRoom: false,
  };
}

function start(type) {
  const g = createGame({ mode: "solo", seed: 17 });
  g.t = 20;
  g.nextWaveAt = 9999;
  g.ghosts = [ghost(type)];
  tick(g, 1 / 60);
  return g;
}

for (const type of Object.keys(GHOST_SKILLS)) {
  check(`鬼技能 ${type}`, () => {
    const g = start(type);
    const p = g.players[0];
    const q = p.qte;
    assert(q && q.type === type, "skill did not start");
    assert(q.needed === GHOST_SKILLS[type].needed, "wrong tap count");
    assert(g.ghosts[0].skillActive, "ghost not marked active");
    if (GHOST_SKILLS[type].prop === "tv") {
      assert(g.ghosts[0].inRoom, "sadako did not enter the room");
      assert(g.props.length === 1 && g.props[0].state === "on", "tv prop missing");
      assert(g.ghosts[0].x !== roomOf("solo", 0).doorX, "sadako did not teleport");
    }

    const snap = netSnapshot(g, []);
    assert(snap.players[0].qte && snap.players[0].qte.key === q.key, "qte missing from snapshot");
    const guest = createGame({ mode: "solo", seed: 18 });
    applySnapshot(guest, snap);
    assert(guest.players[0].qte && guest.players[0].qte.needed === q.needed, "qte lost on snapshot apply");
    assert(guest.props.length === g.props.length, "props lost on snapshot apply");

    const save = restoreRun(serializeRun(g));
    assert(save && save.players[0].qte && save.players[0].qte.key === q.key, "qte lost on save restore");

    const before = p.coins;
    for (let i = 0; i < q.needed; i += 1) {
      assert(applyAction(g, 0, { type: "struggle" }).ok, "struggle rejected");
    }
    assert(p.qte === null, "qte did not clear on success");
    assert(p.coins >= before + q.reward, "reward missing");
    assert(g.ghosts[0].phase === "attack", "ghost did not return to attack");
    assert(p.skillLock > g.t, "skill grace period missing");
    if (q.type === "sadako") {
      assert(g.ghosts[0].x === roomOf("solo", 0).doorX, "sadako did not return to door");
      assert(g.props[0].state === "off", "tv did not turn off");
    }

    const f = start(type);
    const fp = f.players[0];
    const fq = fp.qte;
    const hp = fp.door.hp;
    f.t = fq.until + 0.02;
    tick(f, 1 / 60);
    assert(fp.qte === null, "qte did not clear on timeout");
    assert(fp.door.hp < hp, "timeout did not damage door");
    assert(f.ghosts[0].phase === "attack", "ghost stayed in skill after timeout");
    if (type === "sadako") {
      assert(f.ghosts[0].x === roomOf("solo", 0).doorX, "sadako did not return after failure");
      assert(f.ghosts[0].y === WALL.y - 26, "sadako y not reset");
      assert(f.props[0].state === "broken", "tv did not break on failure");
    }
    assert(fp.skillLock > f.t, "grace period missing after failure");
  });
}

check("旧存档迁移", () => {
  const legacy = JSON.parse(serializeRun(start("wraith")));
  legacy.v = 3;
  delete legacy.props;
  for (const p of legacy.players) {
    delete p.qte;
    delete p.skillLock;
  }
  const back = restoreRun(legacy);
  assert(back, "legacy save rejected");
  assert(back.v === 4, "save version not migrated");
  assert(Array.isArray(back.props) && back.props.length === 0, "props missing after migration");
  assert(back.players[0].qte === null, "legacy qte not cleared");
  assert(back.players[0].skillLock === 0, "legacy skill lock not initialized");
});

if (failed) {
  console.error(`鬼技能测试失败：${failed} 项`);
  process.exit(1);
}
