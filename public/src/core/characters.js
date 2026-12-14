import { hatch, inkCircle, inkLine, inkRect, jitter, seeded } from "./ink.js";

const INK = "rgba(9,10,16,0.92)";

export const CHARACTERS = [
  {
    id: "hoodie",
    name: "夜班生",
    desc: "帽衫，黑眼圈，靠床吃饭",
    skin: "#e3bd9c",
    hair: "#1b1620",
    cloth: "#3d4456",
    clothDark: "#2b3142",
    accent: "#5ce1c9",
    style: "hoodie",
    bonus: { kind: "income", value: 0.06, label: "床的收入 +6%" },
  },
  {
    id: "matron",
    name: "宿管",
    desc: "钥匙一大串，门比谁都熟",
    skin: "#d8ac88",
    hair: "#a2a7b1",
    cloth: "#4e5664",
    clothDark: "#3a414d",
    accent: "#f7b267",
    style: "matron",
    bonus: { kind: "door", value: 0.12, label: "门血上限 +12%" },
  },
  {
    id: "doll",
    name: "娃娃",
    desc: "瓷做的，脸上裂了一条缝",
    skin: "#f3e8de",
    hair: "#3b2b3d",
    cloth: "#d6cabb",
    clothDark: "#b6a896",
    accent: "#d8b4fe",
    style: "doll",
    bonus: { kind: "turret", value: 0.06, label: "炮台伤害 +6%" },
  },
  {
    id: "mummy",
    name: "绷带",
    desc: "谁缠的？不知道，别问",
    skin: "#ded7c4",
    hair: "#cfc6b0",
    cloth: "#e2dccb",
    clothDark: "#c3bba6",
    accent: "#ffe6a8",
    style: "mummy",
    bonus: { kind: "repair", value: 0.08, label: "修补多回 8%" },
  },
  {
    id: "reddress",
    name: "红裙",
    desc: "走廊尽头站着的那个",
    skin: "#e9dcd2",
    hair: "#141019",
    cloth: "#a83446",
    clothDark: "#7d2433",
    accent: "#ff9aa4",
    style: "reddress",
    bonus: { kind: "bounty", value: 0.12, label: "击杀赏金 +12%" },
  },
  {
    id: "tophat",
    name: "礼帽",
    desc: "个子最矮，帽子最高",
    skin: "#c9a08a",
    hair: "#141018",
    cloth: "#23212c",
    clothDark: "#171520",
    accent: "#8fd0ff",
    style: "tophat",
    bonus: { kind: "flash", value: 0.2, label: "闪光冷却 -20%" },
  },
  {
    id: "nurse",
    name: "护士",
    desc: "值完夜班，白大褂还没脱",
    skin: "#e8d6c8",
    hair: "#2a2026",
    cloth: "#dfe6e8",
    clothDark: "#b7c4c8",
    accent: "#ff7f8f",
    style: "nurse",
    bonus: { kind: "repair", value: 0.12, label: "修补多回 12%" },
  },
  {
    id: "guard",
    name: "保安",
    desc: "手电没电了，人还站着",
    skin: "#cf9f7e",
    hair: "#18181d",
    cloth: "#2c3441",
    clothDark: "#1a202a",
    accent: "#ffd166",
    style: "guard",
    bonus: { kind: "start", value: 0.2, label: "开局金币 +20%" },
  },
];

export const DEFAULT_CHAR = "hoodie";

export function getChar(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

export function charMods(id) {
  const bonus = getChar(id).bonus;
  const mods = { income: 1, door: 1, turret: 1, repair: 1, bounty: 1, flash: 1, start: 1 };
  if (!bonus) return mods;
  if (bonus.kind === "flash") mods.flash = 1 - bonus.value;
  else mods[bonus.kind] = 1 + bonus.value;
  return mods;
}

/* ---------------- 形状工具 ---------------- */

function poly(ctx, pts, fill, stroke = INK, width = 2.4, rand = Math.random, amp = 0.9) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = p[0] + (i === 0 ? 0 : jitter(rand, amp));
    const y = p[1] + (i === 0 ? 0 : jitter(rand, amp));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function limb(ctx, pts, color, width, rand) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    ctx.quadraticCurveTo(x0 + jitter(rand, 1.2), y0 + jitter(rand, 1.2), x1, y1);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 2.2;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/* ---------------- 身体剪影 ---------------- */

function bodyPoints(style) {
  switch (style) {
    case "matron":
      return [
        [-15, -60],
        [-18, -50],
        [-13, -40],
        [-22, -16],
        [22, -16],
        [13, -40],
        [18, -50],
        [15, -60],
      ];
    case "doll":
      return [
        [-16, -60],
        [-21, -50],
        [-14, -44],
        [-26, -14],
        [26, -14],
        [14, -44],
        [21, -50],
        [16, -60],
      ];
    case "reddress":
      return [
        [-14, -60],
        [-19, -48],
        [-12, -40],
        [-27, -13],
        [27, -13],
        [12, -40],
        [19, -48],
        [14, -60],
      ];
    case "mummy":
      return [
        [-14, -62],
        [-16, -40],
        [-13, -16],
        [13, -16],
        [16, -40],
        [14, -62],
      ];
    case "tophat":
      return [
        [-16, -62],
        [-17, -38],
        [-12, -12],
        [-4, -12],
        [-6, -30],
        [6, -30],
        [4, -12],
        [12, -12],
        [17, -38],
        [16, -62],
      ];
    case "nurse":
      return [
        [-14, -60],
        [-18, -48],
        [-12, -42],
        [-30, -12],
        [30, -12],
        [12, -42],
        [18, -48],
        [14, -60],
      ];
    case "guard":
      return [
        [-19, -62],
        [-22, -44],
        [-20, -18],
        [20, -18],
        [22, -44],
        [19, -62],
      ];
    default:
      return [
        [-15, -62],
        [-17, -44],
        [-16, -18],
        [16, -18],
        [17, -44],
        [15, -62],
      ];
  }
}

function drawBody(ctx, char, rand, s, h) {
  const style = char.style;
  const pts = bodyPoints(style).map(([x, y]) => [x * s, y * s]);

  if (style === "hoodie") {
    // 兜帽的厚边（在头后面）
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -78 * s, 23 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = char.clothDark;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6 * s;
    ctx.stroke();
    ctx.restore();
  }

  poly(ctx, pts, char.cloth, INK, 2.8 * s, rand, 1.1 * s);

  // 侧边阴影
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[pts.length - 2][0], pts[pts.length - 2][1]);
  ctx.lineTo(pts[0][0], pts[0][1]);
  ctx.lineTo(pts[1][0], pts[1][1]);
  ctx.lineTo(pts[pts.length - 3][0], pts[pts.length - 3][1]);
  ctx.closePath();
  ctx.clip();
  hatch(ctx, -30 * s, -70 * s, 30 * s, 60 * s, "rgba(0,0,0,0.22)", 4 * s, rand);
  ctx.restore();

  // 衣服细节
  ctx.strokeStyle = "rgba(8,9,14,0.55)";
  ctx.lineWidth = 1.8 * s;
  if (style === "hoodie") {
    // 口袋 + 抽绳
    ctx.beginPath();
    ctx.moveTo(-11 * s, -26 * s);
    ctx.lineTo(11 * s, -26 * s);
    ctx.stroke();
    ctx.strokeStyle = char.accent;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.2 * s;
    for (const dx of [-5, 5]) {
      ctx.beginPath();
      ctx.moveTo(dx * s, -58 * s);
      ctx.lineTo(dx * s + 1.5 * s, -48 * s);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (style === "matron") {
    // 开衫门襟 + 扣子
    ctx.beginPath();
    ctx.moveTo(0, -58 * s);
    ctx.lineTo(0, -16 * s);
    ctx.stroke();
    ctx.fillStyle = "rgba(230,220,200,0.7)";
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(3 * s, (-52 + i * 10) * s, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // 钥匙串
    ctx.strokeStyle = "rgba(240,210,140,0.8)";
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(-16 * s, -30 * s, 3.4 * s, 0, Math.PI * 2);
    ctx.stroke();
  } else if (style === "doll") {
    // 腰绳 + 裙摆褶
    ctx.strokeStyle = "rgba(120,70,80,0.7)";
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -42 * s);
    ctx.lineTo(14 * s, -42 * s);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1.4 * s;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 7 * s, -40 * s);
      ctx.lineTo(i * 9 * s, -15 * s);
      ctx.stroke();
    }
  } else if (style === "mummy") {
    ctx.strokeStyle = "rgba(120,110,92,0.7)";
    ctx.lineWidth = 1.6 * s;
    for (let i = 0; i < 6; i += 1) {
      const yy = (-58 + i * 7.4) * s;
      ctx.beginPath();
      ctx.moveTo(-15 * s, yy);
      ctx.lineTo(15 * s, yy + 2.4 * s);
      ctx.stroke();
    }
  } else if (style === "reddress") {
    ctx.strokeStyle = "rgba(60,12,22,0.55)";
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-18 * s, -30 * s);
    ctx.quadraticCurveTo(0, -24 * s, 18 * s, -30 * s);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 9 * s, -34 * s);
      ctx.lineTo(i * 12 * s, -15 * s);
      ctx.stroke();
    }
  } else if (style === "tophat") {
    // 白衬衫三角 + 领结
    poly(ctx, [[-6, -62], [6, -62], [0, -48]].map(([x, y]) => [x * s, y * s]), "#e6e2d8", "rgba(10,10,16,0.7)", 1.4 * s, rand, 0.5);
    ctx.fillStyle = "#2a2230";
    ctx.beginPath();
    ctx.moveTo(-4 * s, -60 * s);
    ctx.lineTo(4 * s, -60 * s);
    ctx.lineTo(0, -56 * s);
    ctx.closePath();
    ctx.fill();
  } else if (style === "nurse") {
    ctx.strokeStyle = "rgba(60,80,86,0.55)";
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(0, -58 * s);
    ctx.lineTo(0, -18 * s);
    ctx.stroke();
    ctx.fillStyle = "#c0394a";
    ctx.fillRect(-2 * s, -50 * s, 4 * s, 12 * s);
    ctx.fillRect(-6 * s, -46 * s, 12 * s, 4 * s);
    ctx.strokeStyle = "rgba(120,140,146,0.7)";
    ctx.beginPath();
    ctx.moveTo(-14 * s, -30 * s);
    ctx.lineTo(14 * s, -30 * s);
    ctx.stroke();
  } else if (style === "guard") {
    ctx.strokeStyle = "rgba(200,210,225,0.35)";
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(0, -60 * s);
    ctx.lineTo(0, -20 * s);
    ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(-8 * s, -46 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(10,12,18,0.82)";
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(-18 * s, -24 * s);
    ctx.lineTo(18 * s, -24 * s);
    ctx.stroke();
    ctx.fillStyle = "rgba(230,220,190,0.85)";
    ctx.fillRect(-3 * s, -27 * s, 6 * s, 6 * s);
  }

  void h;
}

function drawArms(ctx, char, rand, s) {
  const shoulder = -56 * s;
  const handY = -32 * s;
  for (const dir of [-1, 1]) {
    const swing = dir * 1.5 * s;
    limb(
      ctx,
      [
        [dir * 14 * s, shoulder],
        [dir * 21 * s, shoulder + 12 * s + swing],
        [dir * 20 * s, handY],
      ],
      char.cloth,
      3.4 * s,
      rand,
    );
    inkCircle(ctx, dir * 20 * s, handY, 3 * s, {
      fill: char.skin,
      stroke: INK,
      lineWidth: 1.4 * s,
      rand,
      amp: 0.4,
    });
  }
}

function drawLegs(ctx, char, rand, s) {
  for (const dir of [-1, 1]) {
    limb(ctx, [[dir * 5.5 * s, -18 * s], [dir * 6.5 * s, -6 * s], [dir * 7 * s, -1.5 * s]], char.style === "mummy" ? char.cloth : "#23222c", 4.4 * s, rand);
    // 鞋
    poly(
      ctx,
      [
        [dir * 7 * s - 5 * s, -1 * s],
        [dir * 7 * s + 6 * s, -1.5 * s],
        [dir * 7 * s + 5.5 * s, -5 * s],
        [dir * 7 * s - 5 * s, -4.5 * s],
      ],
      "#15131b",
      INK,
      1.6 * s,
      rand,
      0.5,
    );
  }
}

/* ---------------- 头 ---------------- */

function drawHead(ctx, char, rand, s, hy, r) {
  const style = char.style;

  // 后发
  if (style === "reddress" || style === "doll" || style === "matron" || style === "tophat") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.ellipse(0, hy - r * 0.1, r * 1.12, r * 1.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8 * s;
    ctx.stroke();
  }

  inkCircle(ctx, 0, hy, r, { fill: char.skin, stroke: INK, lineWidth: 2.2 * s, rand, amp: 0.6 });

  // 前发 / 帽子
  if (style === "hoodie") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.18, r * 0.99, Math.PI * 0.92, Math.PI * 2.12);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = Math.PI * 1.12 + i * 0.16;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.9, hy + Math.sin(a) * r * 0.9);
      ctx.lineTo(Math.cos(a) * r * 1.18, hy + Math.sin(a) * r * 1.1);
      ctx.strokeStyle = char.hair;
      ctx.lineWidth = 2.4 * s;
      ctx.stroke();
    }
  } else if (style === "matron") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.12, r * 1.02, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.1, hy - r * 1.22, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();
  } else if (style === "doll") {
    ctx.fillStyle = char.hair;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * r * 1.15, hy + r * 0.15, r * 0.3, r * 0.7, dir * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.15, r, Math.PI * 0.98, Math.PI * 2.02);
    ctx.fill();
    // 蝴蝶结
    ctx.fillStyle = "#c0415c";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * r * 0.55, hy - r * 0.92, r * 0.26, r * 0.17, dir * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1 * s;
      ctx.stroke();
    }
  } else if (style === "mummy") {
    ctx.fillStyle = char.cloth;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.05, r * 1.02, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,110,92,0.75)";
    ctx.lineWidth = 1.5 * s;
    for (let i = 0; i < 4; i += 1) {
      const yy = hy - r * 0.75 + i * r * 0.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.98, yy);
      ctx.lineTo(r * 0.86, yy + 2 * s);
      ctx.stroke();
    }
  } else if (style === "reddress") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.2, r * 1.06, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.95, hy - r * 0.35);
      ctx.quadraticCurveTo(dir * r * 1.5, hy + r * 2.1, dir * r * 0.55, hy + r * 2.5);
      ctx.lineTo(dir * r * 0.2, hy + r * 1.2);
      ctx.quadraticCurveTo(dir * r * 0.75, hy + r * 0.4, dir * r * 0.4, hy - r * 0.3);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === "tophat") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.12, r * 1.01, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    // 礼帽
    poly(ctx, [[-r * 1.35, hy - r * 0.72], [r * 1.35, hy - r * 0.72], [r * 1.2, hy - r * 0.92], [-r * 1.2, hy - r * 0.92]], "#1a1822", INK, 2 * s, rand, 0.8);
    poly(ctx, [[-r * 0.72, hy - r * 0.9], [r * 0.72, hy - r * 0.9], [r * 0.62, hy - r * 2.1], [-r * 0.62, hy - r * 2.1]], "#1a1822", INK, 2 * s, rand, 0.8);
    ctx.fillStyle = "rgba(170,120,80,0.6)";
    ctx.fillRect(-r * 0.68, hy - r * 1.12, r * 1.36, r * 0.18);
  } else if (style === "nurse") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.05, r * 1.03, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, hy - r * 1.2, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();
    poly(
      ctx,
      [
        [-r * 0.92, hy - r * 0.84],
        [r * 0.92, hy - r * 0.84],
        [r * 0.78, hy - r * 1.18],
        [-r * 0.78, hy - r * 1.18],
      ],
      "#f2f5f6",
      "rgba(10,12,18,0.7)",
      1.6 * s,
      rand,
      0.5,
    );
    ctx.fillStyle = "#c0394a";
    ctx.fillRect(-r * 0.05, hy - r * 1.12, r * 0.1, r * 0.22);
    ctx.fillRect(-r * 0.13, hy - r * 1.06, r * 0.26, r * 0.09);
  } else if (style === "guard") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.12, r * 1.01, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    poly(
      ctx,
      [
        [-r * 1.02, hy - r * 0.78],
        [r * 1.02, hy - r * 0.78],
        [r * 0.84, hy - r * 1.16],
        [-r * 0.84, hy - r * 1.16],
      ],
      "#1d232c",
      INK,
      2 * s,
      rand,
      0.6,
    );
    ctx.fillStyle = "#0f1318";
    ctx.fillRect(-r * 1.08, hy - r * 0.82, r * 0.52, r * 0.11);
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(0, hy - r * 0.96, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFace(ctx, char, rand, s, hy, r) {
  const style = char.style;
  const ey = hy + r * 0.12;
  const dx = r * 0.38;

  if (style === "doll") {
    for (const dir of [-1, 1]) {
      ctx.fillStyle = "#20191f";
      ctx.beginPath();
      ctx.arc(dir * dx, ey, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f2ece2";
      for (const [ox, oy] of [
        [-1.6, -1.6],
        [1.6, 1.6],
      ]) {
        ctx.beginPath();
        ctx.arc(dir * dx + ox * s, ey + oy * s, 1 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = "rgba(80,55,62,0.8)";
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, hy - r * 0.6);
    ctx.lineTo(-r * 0.22, hy - r * 0.12);
    ctx.lineTo(-r * 0.46, hy + r * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, hy + r * 0.62);
    ctx.lineTo(r * 0.16, hy + r * 0.58);
    ctx.stroke();
    return;
  }

  if (style === "mummy") {
    ctx.fillStyle = "#14121a";
    ctx.beginPath();
    ctx.arc(r * 0.18, ey, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,80,68,0.9)";
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, ey + r * 0.5);
    ctx.lineTo(r * 0.5, ey + r * 0.55);
    ctx.stroke();
    return;
  }

  if (style === "reddress") {
    for (const dir of [-1, 1]) {
      ctx.fillStyle = "#f7f2e9";
      ctx.beginPath();
      ctx.ellipse(dir * dx, ey, r * 0.21, r * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#170f16";
      ctx.beginPath();
      ctx.arc(dir * dx, ey + 0.4 * s, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(120,25,38,0.95)";
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, hy + r * 0.5);
    ctx.quadraticCurveTo(0, hy + r * 0.66, r * 0.2, hy + r * 0.5);
    ctx.stroke();
    return;
  }

  // 普通眼睛：眼白 + 瞳孔 + 眉
  for (const dir of [-1, 1]) {
    ctx.fillStyle = "#f4efe6";
    ctx.beginPath();
    ctx.ellipse(dir * dx, ey, r * 0.19, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#151220";
    ctx.beginPath();
    ctx.arc(dir * dx + dir * 0.8 * s, ey + 0.4 * s, r * 0.095, 0, Math.PI * 2);
    ctx.fill();
  }
  // 眉
  ctx.strokeStyle = "rgba(24,18,24,0.75)";
  ctx.lineWidth = 1.6 * s;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * (dx - r * 0.16), hy - r * 0.16);
    ctx.lineTo(dir * (dx + r * 0.16), hy - r * 0.2);
    ctx.stroke();
  }
  // 嘴
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, hy + r * 0.52);
  ctx.lineTo(r * 0.14, hy + r * 0.5);
  ctx.stroke();
  // 黑眼圈
  if (style === "hoodie") {
    ctx.strokeStyle = "rgba(60,50,70,0.45)";
    ctx.lineWidth = 1.4 * s;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * dx, ey + r * 0.18, r * 0.26, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  void rand;
}

/** 正面小人。h 是身高（像素），(x,y) 是脚底中心。 */
export function drawChar(ctx, char, x, y, h, opts = {}) {
  const rand = seeded(opts.seed || char.id.length * 977 + 13);
  const s = h / 100;
  const bob = opts.bob || 0;
  ctx.save();
  ctx.translate(x, y + bob);

  if (opts.shadow !== false) {
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.beginPath();
    ctx.ellipse(0, 1.5 * s, 21 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawLegs(ctx, char, rand, s);
  drawBody(ctx, char, rand, s, h);
  drawArms(ctx, char, rand, s);

  const headR = 18.5 * s;
  const headY = -h + headR * 1.35;
  drawHead(ctx, char, rand, s, headY, headR);
  drawFace(ctx, char, rand, s, headY, headR);

  ctx.restore();
}

/** 只画睡着的头（床上用） */
/** 只画床上那一颗头（侧脸，面朝房间）。 */
export function drawCharHead(ctx, char, x, y, r, opts = {}) {
  const seededRand = seeded(opts.seed || 4211);
  const s = r / 18.5;
  const awake = Boolean(opts.awake);
  const fear = Math.max(0, Math.min(1, opts.fear || 0));
  const blink = Math.max(0, Math.min(1, opts.blink || 0));
  const style = char.style;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(opts.tilt || 0);

  // 兜帽 / 长发 / 后脑
  if (style === "hoodie") {
    ctx.fillStyle = char.clothDark;
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.08, r * 1.28, r * 1.22, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(8,9,14,0.35)";
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
  }
  if (style === "reddress") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, r * 0.12, r * 1.2, r * 1.34, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 后发
  ctx.fillStyle = char.hair;
  ctx.beginPath();
  ctx.ellipse(-r * 0.14, -r * 0.1, r * 1.1, r * 1.12, -0.14, 0, Math.PI * 2);
  ctx.fill();

  // 脸
  ctx.fillStyle = char.skin;
  ctx.beginPath();
  ctx.ellipse(r * 0.06, r * 0.02, r * 0.84, r * 0.97, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,16,24,0.4)";
  ctx.lineWidth = 1.1 * s;
  ctx.stroke();

  // 下颌与颧骨
  ctx.fillStyle = "rgba(96,52,46,0.13)";
  ctx.beginPath();
  ctx.ellipse(r * 0.2, r * 0.62, r * 0.46, r * 0.26, 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,240,225,0.1)";
  ctx.beginPath();
  ctx.ellipse(r * 0.5, r * 0.08, r * 0.26, r * 0.4, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // 耳朵
  ctx.fillStyle = char.skin;
  ctx.strokeStyle = "rgba(70,44,40,0.5)";
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.ellipse(r * 0.02, r * 0.14, r * 0.16, r * 0.21, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(80,50,46,0.45)";
  ctx.beginPath();
  ctx.arc(r * 0.02, r * 0.14, r * 0.08, -1.2, 1.4);
  ctx.stroke();

  // 刘海
  if (style !== "mummy") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.moveTo(-r * 1.02, -r * 0.1);
    ctx.quadraticCurveTo(-r * 0.92, -r * 1.02, r * 0.1, -r * 1.02);
    ctx.quadraticCurveTo(r * 0.64, -r * 0.92, r * 0.5, -r * 0.5);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.74, -r * 0.26, -r * 0.52);
    ctx.quadraticCurveTo(-r * 0.62, -r * 0.4, -r * 0.72, -r * 0.04);
    ctx.closePath();
    ctx.fill();
    if (style === "reddress") {
      ctx.strokeStyle = char.hair;
      ctx.lineWidth = Math.max(1.4, r * 0.12);
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.9 + i * r * 0.1, -r * 0.4);
        ctx.quadraticCurveTo(-r * 1.2 + i * r * 0.2, r * 0.6, -r * 0.75 + i * r * 0.16, r * 1.2);
        ctx.stroke();
      }
    }
  }

  // 各角色的帽子 / 绷带
  if (style === "tophat") {
    poly(
      ctx,
      [
        [-r * 1.3, -r * 0.75],
        [r * 1.3, -r * 0.75],
        [r * 1.16, -r * 0.96],
        [-r * 1.16, -r * 0.96],
      ],
      "#1a1822",
      "rgba(8,9,14,0.8)",
      1.8 * s,
      seededRand,
      0.6,
    );
    poly(
      ctx,
      [
        [-r * 0.68, -r * 0.92],
        [r * 0.68, -r * 0.92],
        [r * 0.58, -r * 2.02],
        [-r * 0.58, -r * 2.02],
      ],
      "#1a1822",
      "rgba(8,9,14,0.8)",
      1.8 * s,
      seededRand,
      0.6,
    );
    ctx.fillStyle = "rgba(170,120,80,0.6)";
    ctx.fillRect(-r * 0.62, -r * 1.14, r * 1.24, r * 0.16);
  } else if (style === "matron") {
    ctx.fillStyle = char.hair;
    ctx.beginPath();
    ctx.arc(-r * 0.95, -r * 0.5, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(8,9,14,0.35)";
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
  } else if (style === "doll") {
    ctx.fillStyle = "#c0415c";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-r * 0.7 + dir * r * 0.22, -r * 0.82, r * 0.24, r * 0.15, dir * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(80,50,58,0.55)";
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(r * 0.5, -r * 0.5);
    ctx.lineTo(r * 0.28, -r * 0.06);
    ctx.lineTo(r * 0.44, r * 0.28);
    ctx.stroke();
  } else if (style === "mummy") {
    ctx.strokeStyle = "rgba(120,110,92,0.75)";
    ctx.lineWidth = Math.max(1.2, r * 0.1);
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.92, -r * 0.75 + i * r * 0.36);
      ctx.quadraticCurveTo(0, -r * 0.9 + i * r * 0.4, r * 0.86, -r * 0.66 + i * r * 0.4);
      ctx.stroke();
    }
  } else if (style === "nurse") {
    ctx.fillStyle = "#f3f6f6";
    ctx.beginPath();
    ctx.ellipse(-r * 0.16, -r * 0.9, r * 0.86, r * 0.28, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(8,9,14,0.25)";
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
    ctx.fillStyle = "#c0394a";
    ctx.fillRect(-r * 0.17, -r * 1.04, r * 0.1, r * 0.2);
    ctx.fillRect(-r * 0.26, -r * 0.98, r * 0.28, r * 0.08);
  } else if (style === "guard") {
    ctx.fillStyle = "#1d232c";
    ctx.beginPath();
    ctx.ellipse(-r * 0.2, -r * 0.86, r * 0.98, r * 0.32, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0e1319";
    ctx.beginPath();
    ctx.ellipse(r * 0.26, -r * 0.78, r * 0.72, r * 0.12, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.94, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 眼睛
  const eyeX = r * 0.46;
  const eyeY = -r * 0.02;
  if (awake && blink < 0.6) {
    const ew = r * (0.155 + fear * 0.06);
    const eh = r * (0.135 + fear * 0.09);
    ctx.fillStyle = "#f6f1e7";
    ctx.beginPath();
    ctx.ellipse(eyeX, eyeY, ew, eh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(20,16,24,0.5)";
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
    ctx.fillStyle = "#120f19";
    ctx.beginPath();
    ctx.arc(eyeX + r * 0.07, eyeY + r * 0.02, r * (0.07 + fear * 0.02), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.arc(eyeX + r * 0.1, eyeY - r * 0.03, r * 0.024, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(34,22,26,0.85)";
    ctx.lineWidth = Math.max(1.3, 1.7 * s);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(eyeX, eyeY + r * 0.03, r * 0.15, 0.22, Math.PI - 0.18);
    ctx.stroke();
    ctx.strokeStyle = "rgba(34,22,26,0.45)";
    ctx.lineWidth = Math.max(1, 1.1 * s);
    for (const d of [-0.1, 0.03, 0.15]) {
      ctx.beginPath();
      ctx.moveTo(eyeX + r * d, eyeY + r * 0.1);
      ctx.lineTo(eyeX + r * (d + 0.03), eyeY + r * 0.17);
      ctx.stroke();
    }
  }

  // 眉
  ctx.strokeStyle = "rgba(56,38,38,0.6)";
  ctx.lineWidth = Math.max(1.2, 1.5 * s);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(eyeX - r * 0.16, eyeY - r * 0.33 - fear * r * 0.06);
  ctx.quadraticCurveTo(eyeX + r * 0.02, eyeY - r * 0.4 - fear * r * 0.1, eyeX + r * 0.2, eyeY - r * 0.29 - fear * r * 0.11);
  ctx.stroke();

  // 鼻
  ctx.strokeStyle = "rgba(104,64,56,0.45)";
  ctx.lineWidth = Math.max(1, 1.1 * s);
  ctx.beginPath();
  ctx.moveTo(r * 0.72, -r * 0.18);
  ctx.quadraticCurveTo(r * 0.88, r * 0.02, r * 0.85, r * 0.16);
  ctx.quadraticCurveTo(r * 0.8, r * 0.22, r * 0.74, r * 0.18);
  ctx.stroke();
  ctx.fillStyle = "rgba(80,46,42,0.55)";
  ctx.beginPath();
  ctx.ellipse(r * 0.78, r * 0.2, r * 0.045, r * 0.03, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // 嘴
  if (fear > 0.4) {
    ctx.fillStyle = "rgba(52,14,20,0.9)";
    ctx.beginPath();
    ctx.ellipse(r * 0.56, r * 0.46, r * 0.1, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,70,60,0.5)";
    ctx.lineWidth = Math.max(1, 1 * s);
    ctx.beginPath();
    ctx.arc(r * 0.56, r * 0.47, r * 0.12, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(110,60,56,0.65)";
    ctx.lineWidth = Math.max(1.1, 1.3 * s);
    ctx.beginPath();
    ctx.moveTo(r * 0.42, r * 0.45);
    ctx.quadraticCurveTo(r * 0.56, r * 0.5, r * 0.68, r * 0.44);
    ctx.stroke();
    ctx.strokeStyle = "rgba(190,130,120,0.4)";
    ctx.beginPath();
    ctx.moveTo(r * 0.5, r * 0.53);
    ctx.quadraticCurveTo(r * 0.57, r * 0.55, r * 0.63, r * 0.51);
    ctx.stroke();
  }

  // 腮红
  ctx.fillStyle = "rgba(200,110,110,0.07)";
  ctx.beginPath();
  ctx.ellipse(r * 0.36, r * 0.32, r * 0.17, r * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  void seededRand;
}

/** 菜单里的角色卡立绘 */
export function drawPortrait(canvas, char, size = 96) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = size;
  const h = Math.round(size * 1.3);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawChar(ctx, char, w / 2, h * 0.97, h * 0.92, { seed: char.id.length * 331 + 7 });
}
