import { drawChar } from "./core/characters.js";
import { grain, hatch, inkLine, inkRect, jitter, seeded } from "./core/ink.js";

const INK = "rgba(6,7,12,0.92)";

const WINDOWS = [
  { c: 0, r: 0, lit: "#7b4bd8", kind: "sit", flicker: 1.1 },
  { c: 1, r: 0, lit: null },
  { c: 2, r: 0, lit: "#5fe08a", kind: "vine", flicker: 0.6 },
  { c: 3, r: 0, lit: null, broken: true },
  { c: 0, r: 1, lit: null },
  { c: 1, r: 1, lit: "#6fd8ff", kind: "hang", flicker: 2.3 },
  { c: 2, r: 1, lit: null },
  { c: 3, r: 1, lit: null },
  { c: 0, r: 2, lit: "#ff5f6d", kind: "door", flicker: 1.7 },
  { c: 1, r: 2, lit: "#8fb4ff", kind: "stand", flicker: 1.4 },
  { c: 2, r: 2, lit: null },
  { c: 3, r: 2, lit: "#5ce1c9", kind: "two", flicker: 0.9 },
  { c: 0, r: 3, lit: null },
  { c: 1, r: 3, lit: "#ffcf5c", kind: "lamp", flicker: 3.1 },
  { c: 2, r: 3, lit: null },
  { c: 3, r: 3, lit: null },
];

const STARS = (() => {
  const r = seeded(9001);
  return Array.from({ length: 80 }, () => [r(), r() * 0.5, 0.6 + r() * 1.4, r() * Math.PI * 2]);
})();

export function createMenuScene(canvas, opts) {
  const ctx = canvas.getContext("2d");
  let w = 0;
  let h = 0;
  let dpr = 1;

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  function draw(t) {
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const L = layout(w, h);
    drawSky(ctx, L, t);
    drawStars(ctx, L, t);
    drawMoon(ctx, L, t);
    drawClouds(ctx, L, t);
    drawTrees(ctx, L);
    drawBuilding(ctx, L, t);
    drawGround(ctx, L, t);
    drawShaft(ctx, L, t);
    const charH = Math.max(66, Math.min(L.bh * 0.26, L.h * 0.16));
    drawChar(ctx, opts.getChar(), L.w / 2, L.horizon - L.ground * 0.02, charH, {
      seed: 9,
      bob: Math.sin(t * 1.6) * 1.8,
      shadow: true,
    });
    drawFog(ctx, L, t);
    drawVignette(ctx, L);
    grain(ctx, 0, 0, w, h, 0.03);
  }

  return { resize, draw, get ready() { return w > 0 && h > 0 } };
}

function layout(w, h) {
  const horizon = h * 0.68;
  const bh = Math.max(200, Math.min(h * 0.46, horizon - h * 0.24));
  const bw = Math.min(w * 0.92, bh * 1.85);
  return {
    w,
    h,
    horizon,
    ground: h - horizon,
    bh,
    bw,
    bx: (w - bw) / 2,
    by: horizon - bh,
  };
}

function drawSky(ctx, L, t) {
  const g = ctx.createLinearGradient(0, 0, 0, L.h);
  g.addColorStop(0, "#070b1b");
  g.addColorStop(0.4, "#0d1430");
  g.addColorStop(0.7, "#0b1024");
  g.addColorStop(1, "#05060d");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.w, L.h);
  void t;
}

function drawStars(ctx, L, t) {
  for (const [nx, ny, size, phase] of STARS) {
    const x = nx * L.w;
    const y = ny * L.h;
    const a = 0.32 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.4 + phase));
    ctx.fillStyle = `rgba(215,232,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    if (size > 1.6) {
      ctx.strokeStyle = `rgba(215,232,255,${a * 0.45})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
      ctx.stroke();
    }
  }
}

function drawMoon(ctx, L, t) {
  const r = Math.min(L.w, L.h) * 0.072;
  const cx = L.w * 0.82;
  const cy = L.h * 0.135;
  const halo = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 2.7);
  halo.addColorStop(0, "rgba(190,215,255,0.16)");
  halo.addColorStop(1, "rgba(190,215,255,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.7, 0, Math.PI * 2);
  ctx.fill();

  const moon = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.32, r * 0.1, cx, cy, r);
  moon.addColorStop(0, "#f8f9ff");
  moon.addColorStop(0.62, "#dfe4f7");
  moon.addColorStop(1, "#aab5d6");
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const craters = [
    [-0.26, -0.2, 0.22, 0.5],
    [0.24, 0.09, 0.28, 0.4],
    [-0.08, 0.36, 0.15, 0.34],
    [0.42, -0.36, 0.13, 0.3],
    [-0.46, 0.15, 0.1, 0.26],
  ];
  for (const [dx, dy, cr, a] of craters) {
    ctx.fillStyle = `rgba(150,160,196,${a * 0.5})`;
    ctx.beginPath();
    ctx.arc(cx + dx * r, cy + dy * r, cr * r, 0, Math.PI * 2);
    ctx.fill();
  }
  const veil = ctx.createLinearGradient(cx - r * 1.5, 0, cx + r * 1.5, 0);
  veil.addColorStop(0, "rgba(12,16,34,0)");
  veil.addColorStop(0.45, "rgba(12,16,34,0.22)");
  veil.addColorStop(1, "rgba(12,16,34,0)");
  ctx.fillStyle = veil;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.3, cy + r * 0.62 + Math.sin(t * 0.2) * 2, r * 1.25, r * 0.05, -0.03, 0, Math.PI * 2);
  ctx.fill();
}

function drawClouds(ctx, L, t) {
  const r = seeded(313);
  for (let i = 0; i < 4; i += 1) {
    const y = L.h * (0.1 + i * 0.075);
    const x = ((t * (6 + i * 3) + i * 300) % (L.w + 400)) - 200;
    ctx.fillStyle = `rgba(20,26,52,${0.4 - i * 0.06})`;
    ctx.beginPath();
    for (let k = 0; k < 5; k += 1) {
      const cx = x + k * 46;
      const cy = y + Math.sin(k * 1.3 + i) * 8;
      ctx.ellipse(cx, cy, 58 - k * 4, 13 + r() * 5, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

function drawTrees(ctx, L) {
  const r = seeded(77);
  ctx.fillStyle = "rgba(5,8,16,0.95)";
  ctx.beginPath();
  ctx.moveTo(0, L.horizon + 4);
  let x = 0;
  while (x < L.bx - 10) {
    const hgt = L.h * (0.08 + r() * 0.1);
    ctx.lineTo(x, L.horizon - hgt);
    x += 26 + r() * 34;
  }
  ctx.lineTo(L.bx, L.horizon + 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(L.w, L.horizon + 4);
  x = L.w;
  while (x > L.bx + L.bw + 10) {
    const hgt = L.h * (0.08 + r() * 0.11);
    ctx.lineTo(x, L.horizon - hgt);
    x -= 26 + r() * 34;
  }
  ctx.lineTo(L.bx + L.bw, L.horizon + 4);
  ctx.closePath();
  ctx.fill();
}

function drawBuilding(ctx, L, t) {
  const { bx, by, bw, bh } = L;
  const r = seeded(4242);
  const roof = Math.max(12, bh * 0.06);

  inkRect(ctx, bx, by, bw, bh, { fill: "#1c1a26", stroke: INK, lineWidth: 3, amp: 1.2, rand: r });
  hatch(ctx, bx + 3, by + 3, bw - 6, bh - 6, "rgba(0,0,0,0.28)", Math.max(6, bh * 0.02), r);

  // 砖缝（横缝 + 交错的竖缝）
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();
  const step = Math.max(11, bh * 0.035);
  const brickW = step * 2.1;
  ctx.lineWidth = 1;
  for (let y = by + step, row = 0; y < by + bh; y += step, row += 1) {
    ctx.strokeStyle = "rgba(0,0,0,0.34)";
    ctx.beginPath();
    inkLine(ctx, bx, y, bx + bw, y, 0.9, r, 9);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.beginPath();
    inkLine(ctx, bx, y + 1.4, bx + bw, y + 1.4, 0.9, r, 9);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    for (let x = bx + ((row % 2) * brickW) / 2; x < bx + bw; x += brickW) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + step);
      ctx.stroke();
    }
  }
  // 月光照在一侧
  const moon = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  moon.addColorStop(0, "rgba(150,180,240,0.07)");
  moon.addColorStop(0.45, "rgba(150,180,240,0.02)");
  moon.addColorStop(1, "rgba(0,0,0,0.18)");
  ctx.fillStyle = moon;
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();

  // 房顶
  inkRect(ctx, bx - bw * 0.02, by - roof, bw * 1.04, roof * 1.15, {
    fill: "#1b1a25",
    stroke: INK,
    lineWidth: 3,
    amp: 1,
    rand: r,
  });
  const tankW = bw * 0.15;
  const tankH = bw * 0.06;
  const tankX = bx + bw * 0.06;
  const tankY = by - roof - tankH;
  ctx.strokeStyle = "rgba(10,12,20,0.85)";
  ctx.lineWidth = Math.max(2, bw * 0.006);
  ctx.beginPath();
  ctx.moveTo(tankX + tankW * 0.2, tankY + tankH);
  ctx.lineTo(tankX + tankW * 0.2, by - roof * 0.4);
  ctx.moveTo(tankX + tankW * 0.8, tankY + tankH);
  ctx.lineTo(tankX + tankW * 0.8, by - roof * 0.4);
  ctx.stroke();
  inkRect(ctx, tankX, tankY, tankW, tankH, {
    fill: "#24222e",
    stroke: INK,
    lineWidth: 2.2,
    rand: r,
    radius: 3,
  });
  ctx.strokeStyle = "rgba(150,170,210,0.18)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(tankX + 3, tankY + tankH * 0.3);
  ctx.lineTo(tankX + tankW - 3, tankY + tankH * 0.3);
  ctx.stroke();
  ctx.strokeStyle = "rgba(10,12,20,0.6)";
  ctx.beginPath();
  ctx.moveTo(tankX + tankW * 0.5, tankY + tankH);
  ctx.lineTo(tankX + tankW * 0.5, by - roof + 2);
  ctx.stroke();
  const ax = bx + bw * 0.88;
  ctx.strokeStyle = "rgba(150,170,210,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ax, by - roof);
  ctx.lineTo(ax, by - roof - bh * 0.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax - bw * 0.03, by - roof - bh * 0.12);
  ctx.lineTo(ax + bw * 0.03, by - roof - bh * 0.12);
  ctx.stroke();

  // 窗户栅格
  const padX = bw * 0.06;
  const padTop = bh * 0.09;
  const padBottom = bh * 0.2;
  const cols = 4;
  const rows = 4;
  const gapX = bw * 0.035;
  const gapY = bh * 0.03;
  const winW = (bw - padX * 2 - gapX * (cols - 1)) / cols;
  const winH = (bh - padTop - padBottom - gapY * (rows - 1)) / rows;
  for (const win of WINDOWS) {
    const wx = bx + padX + win.c * (winW + gapX);
    const wy = by + padTop + win.r * (winH + gapY);
    drawWindow(ctx, wx, wy, winW, winH, win, t, r);
  }

  // 外墙管线
  const pipeX = bx + padX * 0.5;
  ctx.strokeStyle = "rgba(10,12,20,0.5)";
  ctx.lineWidth = Math.max(3, bw * 0.007);
  ctx.beginPath();
  ctx.moveTo(pipeX, by);
  ctx.lineTo(pipeX, by + bh);
  ctx.stroke();
  ctx.strokeStyle = "rgba(120,140,180,0.18)";
  ctx.lineWidth = Math.max(1.4, bw * 0.003);
  ctx.beginPath();
  ctx.moveTo(pipeX - 2, by);
  ctx.lineTo(pipeX - 2, by + bh);
  ctx.stroke();

  // 入口
  const dw = bw * 0.17;
  const dh = bh * 0.23;
  const dx = bx + bw / 2 - dw / 2;
  const dy = by + bh - dh;
  inkRect(ctx, dx - dw * 0.1, dy - dh * 0.1, dw * 1.2, dh * 1.1, {
    fill: "#141320",
    stroke: INK,
    lineWidth: 3,
    rand: r,
  });
  const doorGrad = ctx.createLinearGradient(0, dy, 0, dy + dh);
  doorGrad.addColorStop(0, "#a7f7e8");
  doorGrad.addColorStop(0.32, "#41bcaa");
  doorGrad.addColorStop(1, "#0d2a2b");
  ctx.fillStyle = doorGrad;
  ctx.fillRect(dx, dy, dw, dh);
  ctx.fillStyle = "rgba(8,20,22,0.6)";
  ctx.beginPath();
  ctx.ellipse(dx + dw * 0.5, dy + dh * 0.66, dw * 0.16, dh * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dx + dw * 0.5, dy + dh * 0.3, dw * 0.12, 0, Math.PI * 2);
  ctx.fill();

  // 门牌
  const signW = bw * 0.09;
  const signH = bh * 0.05;
  inkRect(ctx, dx + dw + bw * 0.03, dy + dh * 0.12, signW, signH, {
    fill: "#d8c9a2",
    stroke: INK,
    lineWidth: 2,
    rand: r,
  });
  ctx.fillStyle = "#2a2118";
  ctx.font = `800 ${Math.max(9, signH * 0.62)}px "Noto Sans SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("302", dx + dw + bw * 0.03 + signW / 2, dy + dh * 0.12 + signH * 0.55);

  // 窗台 + 污渍
  for (const win of WINDOWS) {
    const wx = bx + padX + win.c * (winW + gapX);
    const wy = by + padTop + win.r * (winH + gapY);
    inkRect(ctx, wx - winW * 0.07, wy + winH * 1.02, winW * 1.14, Math.max(3, winH * 0.06), {
      fill: "#16151f",
      stroke: "rgba(6,7,12,0.7)",
      lineWidth: 1.4,
      amp: 0.7,
      rand: r,
    });
    const stain = ctx.createLinearGradient(0, wy + winH, 0, wy + winH * 1.7);
    stain.addColorStop(0, "rgba(6,7,12,0.4)");
    stain.addColorStop(1, "rgba(6,7,12,0)");
    ctx.fillStyle = stain;
    ctx.fillRect(wx + r() * winW * 0.3, wy + winH * 1.03, winW * (0.2 + r() * 0.3), winH * 0.7);
  }

  // 藤蔓
  ctx.strokeStyle = "rgba(52,102,64,0.75)";
  ctx.lineWidth = Math.max(2, bw * 0.004);
  for (let i = 0; i < 3; i += 1) {
    const vx = bx + bw * 0.7 + i * bw * 0.013;
    ctx.beginPath();
    ctx.moveTo(vx, by + bh * 0.2);
    ctx.quadraticCurveTo(vx - bw * 0.02, by + bh * 0.42, vx + bw * 0.01, by + bh * 0.5);
    ctx.stroke();
  }
}

function hexA(hex, a) {
  const v = hex.replace("#", "");
  const n = parseInt(v.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function windowFigure(ctx, x, y, w, h, kind, t, seed) {
  const sway = Math.sin(t * 0.55 + seed) * w * 0.018;
  const breath = Math.sin(t * 0.9 + seed) * w * 0.006;
  const cx = x + w * 0.5 + sway;
  const ink = "rgba(4,5,11,0.9)";
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;

  const limb = (pts, width) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2, x1, y1);
    }
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.stroke();
  };

  if (kind === "sit") {
    const seatY = y + h * 0.66;
    ctx.fillRect(x + w * 0.16, seatY - h * 0.01, w * 0.68, h * 0.045);
    limb(
      [
        [cx - w * 0.12, seatY],
        [cx - w * 0.16, seatY + h * 0.16],
        [cx - w * 0.12, y + h * 0.9],
      ],
      w * 0.08,
    );
    limb(
      [
        [cx + w * 0.08, seatY],
        [cx + w * 0.13, seatY + h * 0.18],
        [cx + w * 0.1, y + h * 0.92],
      ],
      w * 0.08,
    );
    limb([[cx, seatY], [cx + breath, y + h * 0.44]], w * 0.19);
    limb(
      [
        [cx - w * 0.05, y + h * 0.47],
        [cx - w * 0.18, y + h * 0.6],
        [cx - w * 0.14, seatY + h * 0.02],
      ],
      w * 0.055,
    );
    limb(
      [
        [cx + w * 0.05, y + h * 0.47],
        [cx + w * 0.2, y + h * 0.57],
        [cx + w * 0.23, seatY - h * 0.05],
      ],
      w * 0.055,
    );
    ctx.beginPath();
    ctx.arc(cx + w * 0.01, y + h * 0.34 + breath, w * 0.095, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "hang") {
    ctx.lineWidth = Math.max(1.4, w * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + h * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, y + h * 0.3, w * 0.09, 0, Math.PI * 2);
    ctx.fill();
    limb([[cx, y + h * 0.36], [cx + sway * 0.6, y + h * 0.54], [cx + sway, y + h * 0.7]], w * 0.13);
    for (const dir of [-1, 1]) {
      limb(
        [
          [cx + dir * w * 0.06, y + h * 0.42],
          [cx + dir * w * 0.15, y + h * 0.56],
          [cx + dir * w * 0.1, y + h * 0.78],
        ],
        w * 0.05,
      );
      limb(
        [
          [cx + dir * w * 0.03, y + h * 0.7],
          [cx + dir * w * 0.07, y + h * 0.85],
          [cx + dir * w * 0.04, y + h * 0.98],
        ],
        w * 0.055,
      );
    }
  } else if (kind === "two") {
    for (const [dir, scale] of [
      [-1, 0.96],
      [1, 0.78],
    ]) {
      const bx = cx + dir * w * 0.17;
      const top = y + h * (0.36 + (1 - scale) * 0.18);
      limb(
        [
          [bx - w * 0.02, top + h * 0.32],
          [bx - w * 0.03, y + h * 0.94],
        ],
        w * 0.05 * scale,
      );
      limb(
        [
          [bx + w * 0.02, top + h * 0.32],
          [bx + w * 0.03, y + h * 0.94],
        ],
        w * 0.05 * scale,
      );
      limb([[bx, top + h * 0.08], [bx, top + h * 0.34]], w * 0.12 * scale);
      limb(
        [
          [bx, top + h * 0.13],
          [bx + dir * w * 0.06, top + h * 0.24],
          [bx + dir * w * 0.09, top + h * 0.32],
        ],
        w * 0.035,
      );
      ctx.beginPath();
      ctx.arc(bx, top, w * 0.065 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const top = y + h * 0.3;
    limb(
      [
        [cx - w * 0.02, y + h * 0.66],
        [cx - w * 0.05, y + h * 0.94],
      ],
      w * 0.06,
    );
    limb(
      [
        [cx + w * 0.02, y + h * 0.66],
        [cx + w * 0.05, y + h * 0.94],
      ],
      w * 0.06,
    );
    limb([[cx, top + h * 0.12], [cx, y + h * 0.68]], w * 0.13);
    for (const dir of [-1, 1]) {
      limb(
        [
          [cx + dir * w * 0.04, top + h * 0.16],
          [cx + dir * w * 0.11, top + h * 0.34],
          [cx + dir * w * 0.09, top + h * 0.55],
        ],
        w * 0.04,
      );
    }
    ctx.beginPath();
    ctx.arc(cx, top, w * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawWindow(ctx, x, y, w, h, win, t, r) {
  const flick = win.lit ? 0.82 + Math.sin(t * (1.4 + (win.flicker || 1)) + win.c) * 0.1 : 0;
  inkRect(ctx, x - w * 0.05, y - h * 0.05, w * 1.1, h * 1.1, {
    fill: "#171622",
    stroke: INK,
    lineWidth: 2.4,
    rand: r,
  });

  if (win.lit) {
    const gx = x + w / 2;
    const gy = y + h / 2;
    const glow = ctx.createRadialGradient(gx, gy, w * 0.05, gx, gy, w * 0.95);
    glow.addColorStop(0, hexA(win.lit, 0.3 * flick));
    glow.addColorStop(0.5, hexA(win.lit, 0.12 * flick));
    glow.addColorStop(1, hexA(win.lit, 0));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy, w * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, win.lit);
    g.addColorStop(1, "rgba(10,12,20,0.9)");
    ctx.globalAlpha = 0.9 * flick;
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (win.kind === "sit" || win.kind === "hang" || win.kind === "two" || win.kind === "stand") {
      windowFigure(ctx, x, y, w, h, win.kind, t, win.c * 17 + win.r * 5 + 3);
    } else if (win.kind === "door") {
      ctx.fillStyle = "rgba(60,6,12,0.9)";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(255,95,109,0.45)";
      ctx.fillRect(x + w * 0.1, y + h * 0.12, w * 0.8, h * 0.76);
      ctx.fillStyle = "rgba(8,4,8,0.9)";
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.45, w * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (win.kind === "vine") {
      ctx.strokeStyle = "rgba(40,90,50,0.9)";
      ctx.lineWidth = Math.max(2, w * 0.035);
      for (let i = 0; i < 7; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + (i / 7) * w, y);
        ctx.quadraticCurveTo(x + (i / 7) * w + w * 0.1, y + h * 0.5, x + (i / 7) * w - w * 0.07, y + h);
        ctx.stroke();
      }
    } else if (win.kind === "lamp") {
      ctx.fillStyle = "rgba(255,207,92,0.9)";
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + h * 0.2, w * 0.09, h * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(6,8,14,0.9)";
      ctx.fillRect(x + w * 0.42, y + h * 0.55, w * 0.16, h * 0.4);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = win.broken ? "#07080f" : "#0b0d16";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(150,180,230,0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12, y + h * 0.9);
    ctx.lineTo(x + w * 0.5, y + h * 0.1);
    ctx.stroke();
    if (win.broken) {
      ctx.strokeStyle = "rgba(150,180,230,0.2)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y + h * 0.08);
      ctx.lineTo(x + w * 0.52, y + h * 0.45);
      ctx.lineTo(x + w * 0.34, y + h * 0.7);
      ctx.lineTo(x + w * 0.55, y + h * 0.92);
      ctx.stroke();
      ctx.fillStyle = "#07080f";
      ctx.fillRect(x + w * 0.52, y + h * 0.28, w * 0.2, h * 0.44);
    }
  }

  // 窗棂
  ctx.strokeStyle = "rgba(8,9,14,0.85)";
  ctx.lineWidth = Math.max(2, w * 0.035);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.stroke();
}

function drawGround(ctx, L, t) {
  const g = ctx.createLinearGradient(0, L.horizon, 0, L.h);
  g.addColorStop(0, "#111527");
  g.addColorStop(1, "#05070d");
  ctx.fillStyle = g;
  ctx.fillRect(0, L.horizon, L.w, L.ground);

  const r = seeded(5150);
  for (let layer = 0; layer < 2; layer += 1) {
    ctx.strokeStyle = layer === 0 ? "rgba(20,32,26,0.9)" : "rgba(8,13,11,0.95)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 70; i += 1) {
      const x = r() * L.w;
      const base = L.horizon + L.ground * (0.12 + layer * 0.3) + r() * L.ground * 0.3;
      const hgt = L.ground * (0.1 + r() * 0.22);
      const sway = Math.sin(t * 0.8 + x * 0.01) * 5;
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.quadraticCurveTo(x + sway * 0.4, base - hgt * 0.6, x + sway, base - hgt);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = "rgba(120,22,32,0.5)";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 30; i += 1) {
    const x = r() * L.w;
    const base = L.horizon + L.ground * (0.2 + r() * 0.4);
    const hgt = L.ground * (0.08 + r() * 0.14);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + 3, base - hgt * 0.6, x + 7 * Math.sin(t + i), base - hgt);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(120,140,180,0.06)";
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i += 1) {
    const y = L.horizon + (L.ground * i) / 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(L.w, y);
    ctx.stroke();
  }
}

function drawShaft(ctx, L, t) {
  const cx = L.w / 2;
  const pulse = 0.86 + Math.sin(t * 1.2) * 0.06;
  const top = L.horizon - L.bh * 0.3;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createLinearGradient(0, top, 0, L.horizon + L.ground * 0.5);
  g.addColorStop(0, `rgba(120,255,228,${0.14 * pulse})`);
  g.addColorStop(0.55, `rgba(90,225,201,${0.09 * pulse})`);
  g.addColorStop(1, "rgba(90,225,201,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - L.bw * 0.07, top);
  ctx.lineTo(cx + L.bw * 0.07, top);
  ctx.lineTo(cx + L.bw * 0.24, L.horizon + L.ground * 0.5);
  ctx.lineTo(cx - L.bw * 0.24, L.horizon + L.ground * 0.5);
  ctx.closePath();
  ctx.fill();
  const pool = ctx.createRadialGradient(cx, L.horizon - L.ground * 0.02, 8, cx, L.horizon - L.ground * 0.02, L.bw * 0.3);
  pool.addColorStop(0, `rgba(120,255,228,${0.16 * pulse})`);
  pool.addColorStop(1, "rgba(120,255,228,0)");
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.ellipse(cx, L.horizon - L.ground * 0.02, L.bw * 0.3, L.ground * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFog(ctx, L, t) {
  for (let i = 0; i < 4; i += 1) {
    const x = ((t * (10 + i * 6) + i * 320) % (L.w + 500)) - 250;
    const y = L.horizon + (L.ground * (i + 1)) / 5;
    const g = ctx.createRadialGradient(x, y, 10, x, y, 240);
    g.addColorStop(0, "rgba(120,150,200,0.05)");
    g.addColorStop(1, "rgba(120,150,200,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, 260, 54, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVignette(ctx, L) {
  const g = ctx.createRadialGradient(L.w / 2, L.h * 0.45, Math.min(L.w, L.h) * 0.28, L.w / 2, L.h * 0.5, Math.max(L.w, L.h) * 0.8);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.68, "rgba(2,3,8,0.32)");
  g.addColorStop(1, "rgba(1,2,6,0.9)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.w, L.h);
}
