/**
 * 绘制冒烟测试：用一个假的 2D 上下文真实执行菜单与战斗的绘制代码，
 * 抓 undefined、拼错的 API、越界读取这类只有运行时才会暴露的问题。
 * 不需要浏览器，也不引入任何依赖。
 */

function makeCtx(canvas) {
  const gradient = { addColorStop() {} };
  const ctx = {
    canvas,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    globalAlpha: 1,
    font: "12px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    shadowBlur: 0,
    shadowColor: "transparent",
    globalCompositeOperation: "source-over",
    lineCap: "butt",
    lineJoin: "miter",
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    measureText: (text) => ({ width: String(text).length * 6 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    putImageData() {},
    drawImage() {},
  };
  return new Proxy(ctx, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === "symbol") return undefined;
      return () => {};
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
}

function makeCanvas() {
  const canvas = { width: 0, height: 0, style: {}, parentElement: null };
  canvas.getContext = () => makeCtx(canvas);
  return canvas;
}

globalThis.document = { createElement: () => makeCanvas() };
globalThis.window = { devicePixelRatio: 2 };

const { createRenderer, drawGhostPortrait } = await import("../public/src/core/render.js");
const { createMenuScene } = await import("../public/src/menu.js");
const { createGame, tick } = await import("../public/src/core/state.js");
const { CHARACTERS, getChar } = await import("../public/src/core/characters.js");
const { GHOSTS, GHOST_SKILLS } = await import("../public/src/core/constants.js");
const { createFx } = await import("../public/src/core/fx.js");

let failed = 0;
function check(label, fn) {
  try {
    fn();
    console.log(`${label}: OK`);
  } catch (err) {
    failed += 1;
    console.error(`${label}: FAIL · ${err && err.message}`);
    if (err && err.stack) console.error(err.stack.split("\n").slice(0, 4).join("\n"));
  }
}

const menuCanvas = makeCanvas();
menuCanvas.parentElement = { getBoundingClientRect: () => ({ width: 900, height: 600 }) };
const menu = createMenuScene(menuCanvas, { getChar: () => getChar("hoodie") });
check("菜单场景", () => {
  menu.resize();
  for (const t of [0, 1.7, 9.4]) menu.draw(t);
});

const game = createGame({ mode: "solo", names: ["梁梁"], chars: ["hoodie"], seed: 4242 });
for (let i = 0; i < 30 * 40; i += 1) tick(game, 1 / 30);
const canvas = makeCanvas();
const renderer = createRenderer(canvas);
renderer.resize(880, 720, 2);
const fx = createFx();
check("单人战斗（含破门）", () => {
  const p = game.players[0];
  p.turrets = [
    { type: "gun", lvl: 4, cd: 0.2 },
    { type: "frost", lvl: 5, cd: 0.2 },
    { type: "tesla", lvl: 3, cd: 0.2 },
  ];
  renderer.draw(game, fx, { me: 0 });
  p.breached = true;
  p.hp = 42;
  p.alive = true;
  game.status = "playing";
  for (const [i, type] of Object.keys(GHOSTS).entries()) {
    const offset = i * 56;
    game.ghosts.push({
      id: 900 + offset,
      type,
      pi: 0,
      x: 430 + offset,
      y: 520 - (i % 2) * 20,
      rx: 430 + offset,
      ry: 520 - (i % 2) * 20,
      hp: i % 3 ? 80 : 30,
      maxHp: 120,
      dps: 8,
      speed: 40,
      phase: i === 0 ? "attack" : "feast",
      feasting: i !== 0,
      elite: type === "bride",
      enraged: type === "bride",
      bornAt: i < 2 ? game.t - 0.25 : -1,
      path: [],
      atkCd: 0.4,
      stunUntil: -1,
      slowUntil: -1,
      hurt: 0,
      lunge: i === 0 ? 0.12 : 0,
      bob: 1,
      lastHitBy: -1,
    });
  }
  renderer.draw(game, fx, { me: 0 });
});

for (const type of Object.keys(GHOSTS)) {
  check(`鬼技能 ${type}`, () => {
    const one = createGame({ mode: "solo", names: ["梁梁"], chars: ["hoodie"], seed: 9 });
    one.status = "playing";
    const p = one.players[0];
    const skill = GHOST_SKILLS[type];
    const gh = {
      id: 700,
      type,
      pi: 0,
      x: 500,
      y: 300,
      rx: 500,
      ry: 300,
      hp: 80,
      maxHp: 120,
      dps: 8,
      speed: 40,
      phase: "skill",
      feasting: false,
      elite: false,
      enraged: false,
      bornAt: -1,
      path: [],
      atkCd: 1,
      stunUntil: -1,
      slowUntil: -1,
      hurt: 0,
      lunge: 0,
      bob: 1,
      lastHitBy: -1,
      skillActive: true,
      inRoom: type === "sadako",
    };
    one.ghosts.push(gh);
    p.qte = {
      key: skill.key,
      type,
      ghostId: gh.id,
      title: skill.title,
      desc: skill.desc,
      verb: skill.verb,
      needed: skill.needed,
      progress: Math.floor(skill.needed / 2),
      startedAt: 0,
      until: skill.duration,
      damage: skill.damage,
      reward: skill.reward,
      color: skill.color,
      elite: false,
    };
    if (skill.prop === "tv") {
      one.props.push({
        id: 701,
        type: "tv",
        pi: 0,
        ghostId: gh.id,
        x: 666,
        y: 598,
        bornAt: 0,
        until: 30,
        state: "on",
      });
    }
    fx.time = 1;
    renderer.draw(one, fx, { me: 0 });
    p.qte.progress = skill.needed;
    renderer.draw(one, fx, { me: 0 });
  });
}

const portraits = makeCanvas();
const portraitRenderer = createRenderer(portraits);
portraitRenderer.resize(880, 720, 2);
for (const c of CHARACTERS) {
  check(`角色 ${c.id}`, () => {
    const one = createGame({ mode: "solo", names: [c.name], chars: [c.id], seed: 5 });
    one.players[0].breached = true;
    one.players[0].hp = 30;
    portraitRenderer.draw(one, fx, { me: 0 });
  });
}

const beastCanvas = makeCanvas();
for (const type of Object.keys(GHOSTS)) {
  check(`图鉴 ${type}`, () => {
    drawGhostPortrait(beastCanvas, type, 1.4, { w: 220, h: 280, dpr: 2, enraged: type === "bride" });
  });
}

const duo = createGame({ mode: "duo", names: ["甲", "乙"], chars: ["matron", "reddress"], seed: 77 });
for (let i = 0; i < 30 * 12; i += 1) tick(duo, 1 / 30);
check("双人战斗", () => {
  renderer.draw(duo, fx, { me: 1 });
  duo.players[0].breached = true;
  duo.players[0].hp = 30;
  renderer.draw(duo, fx, { me: 0 });
});

if (failed) {
  console.error(`绘制冒烟失败：${failed} 项`);
  process.exit(1);
}
