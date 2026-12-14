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

const { createRenderer } = await import("../public/src/core/render.js");
const { createMenuScene } = await import("../public/src/menu.js");
const { createGame, tick } = await import("../public/src/core/state.js");
const { CHARACTERS, getChar } = await import("../public/src/core/characters.js");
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
  renderer.draw(game, fx, { me: 0 });
  const p = game.players[0];
  p.breached = true;
  p.hp = 42;
  p.alive = true;
  game.status = "playing";
  for (const [type, offset] of [
    ["wraith", 0],
    ["shade", 60],
    ["hulk", 120],
  ]) {
    game.ghosts.push({
      id: 900 + offset,
      type,
      pi: 0,
      x: 460 + offset,
      y: 520,
      rx: 460 + offset,
      ry: 520,
      hp: 80,
      maxHp: 120,
      dps: 8,
      speed: 40,
      phase: "feast",
      feasting: true,
      path: [],
      atkCd: 0.4,
      stunUntil: -1,
      slowUntil: -1,
      hurt: 0,
      lunge: 0,
      bob: 1,
      lastHitBy: -1,
    });
  }
  renderer.draw(game, fx, { me: 0 });
});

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
