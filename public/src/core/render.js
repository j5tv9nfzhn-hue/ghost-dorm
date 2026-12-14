import {
  CORRIDOR,
  DOOR_W,
  GHOSTS,
  GHOST_SKILLS,
  ROOM,
  ROOMS,
  TURRETS,
  WALL,
  bedRect,
  turretSlots,
  turretStats,
} from "./constants.js";
import { drawBanner, drawFx, drawVignette } from "./fx.js";
import { DEFAULT_CHAR, drawCharHead, getChar } from "./characters.js";

const TAU = Math.PI * 2;
const SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

export const VIEWS = {
  solo: { x: 152, y: 46, w: 696, h: 752 },
  duo: { x: 14, y: 34, w: 972, h: 772 },
};

function rr(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function makeNoise(size = 96) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 150;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const noise = makeNoise();
  let dpr = 1;
  let cssW = 0;
  let cssH = 0;

  function resize(w, h, ratio) {
    dpr = Math.min(2, ratio || 1);
    cssW = w;
    cssH = h;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  function draw(g, fx, view) {
    if (cssW < 8 || cssH < 8) return;
    const V = VIEWS[g.mode] || VIEWS.solo;
    const scale = Math.min(cssW / V.w, cssH / V.h);
    const ox = (cssW - V.w * scale) / 2;
    const oy = (cssH - V.h * scale) / 2;
    const shake = fx.shake;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#04050b";
    ctx.fillRect(0, 0, cssW, cssH);
    const bg = ctx.createRadialGradient(cssW / 2, cssH * 0.32, 10, cssW / 2, cssH * 0.42, Math.max(cssW, cssH) * 0.8);
    bg.addColorStop(0, "rgba(24,32,56,0.9)");
    bg.addColorStop(1, "rgba(4,5,11,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    ctx.setTransform(
      dpr * scale,
      0,
      0,
      dpr * scale,
      dpr * (ox - V.x * scale + sx),
      dpr * (oy - V.y * scale + sy),
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(V.x, V.y, V.w, V.h);
    ctx.clip();

    const t = fx.time;
    const rooms = ROOMS[g.mode] || ROOMS.solo;

    drawCorridor(ctx, t);
    for (let i = 0; i < g.players.length; i++) {
      drawRoom(ctx, g, g.players[i], rooms[i] || rooms[0], t, view);
    }
    drawWallBand(ctx, g, rooms);
    for (const prop of g.props) drawProp(ctx, prop, g, t);
    drawDust(ctx, t, V);
    for (const gh of g.ghosts) drawGhost(ctx, gh, t, g);
    for (let i = 0; i < g.players.length; i++) {
      const p = g.players[i];
      if (p.qte) drawSkillOverlay(ctx, g, p, rooms[i] || rooms[0], t);
    }
    drawFx(ctx, fx);
    if (fx.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = fx.flash * 0.5;
      ctx.fillStyle = "#fffdf2";
      ctx.fillRect(V.x, V.y, V.w, V.h);
      ctx.restore();
    }
    drawVignette(ctx, V);
    if (view && view.me != null) {
      const me = g.players[view.me];
      if (me && me.breached) {
        const k = 1 - Math.max(0, me.hp / me.hpMax);
        const pulse = 0.5 + Math.sin(t * 5) * 0.25;
        const vg = ctx.createRadialGradient(
          V.x + V.w * 0.5,
          V.y + V.h * 0.55,
          V.w * 0.2,
          V.x + V.w * 0.5,
          V.y + V.h * 0.55,
          V.w * 0.85,
        );
        vg.addColorStop(0, "rgba(120,6,16,0)");
        vg.addColorStop(0.6, `rgba(150,10,24,${0.08 + k * 0.14})`);
        vg.addColorStop(1, `rgba(210,20,40,${0.22 + k * 0.28 + pulse * 0.06})`);
        ctx.save();
        ctx.fillStyle = vg;
        ctx.fillRect(V.x, V.y, V.w, V.h);
        ctx.restore();
      }
    }
    drawNoise(ctx, noise, t, V);
    for (let i = 0; i < g.players.length; i++) {
      drawNamePlate(ctx, g, g.players[i], rooms[i] || rooms[0], view && view.me);
    }
    drawBanner(ctx, fx, V);
    ctx.restore();
  }

  return {
    resize,
    draw,
    get size() {
      return { w: cssW, h: cssH, dpr };
    },
  };
}

/* ---------------- 走廊 ---------------- */

function drawCorridor(ctx, t) {
  const { x, y, w, h } = CORRIDOR;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const floor = ctx.createLinearGradient(0, y, 0, y + h);
  floor.addColorStop(0, "#0d1222");
  floor.addColorStop(0.3, "#141a2d");
  floor.addColorStop(1, "#1d2338");
  ctx.fillStyle = floor;
  ctx.fillRect(x, y, w, h);

  // 墙裙
  const far = ctx.createLinearGradient(0, y, 0, y + 46);
  far.addColorStop(0, "#05070f");
  far.addColorStop(0.7, "#0b101e");
  far.addColorStop(1, "#161c2e");
  ctx.fillStyle = far;
  ctx.fillRect(x, y, w, 46);
  ctx.fillStyle = "rgba(140,175,240,0.1)";
  ctx.fillRect(x, y + 44, w, 2);

  // 地砖
  ctx.strokeStyle = "rgba(150,180,240,0.06)";
  ctx.lineWidth = 2;
  for (let gx = x + 46; gx < x + w; gx += 92) {
    ctx.beginPath();
    ctx.moveTo(gx, y + 46);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + 100; gy < y + h; gy += 78) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }

  // 灯
  for (const [lx, ph] of [
    [x + 210, 0],
    [x + 630, 2.4],
  ]) {
    const flick = 0.78 + Math.sin(t * 9 + ph) * 0.05 + Math.sin(t * 27 + ph) * 0.03;
    const pool = ctx.createRadialGradient(lx, y + 150, 12, lx, y + 160, 250);
    pool.addColorStop(0, `rgba(255,226,168,${0.17 * flick})`);
    pool.addColorStop(0.45, `rgba(255,206,140,${0.07 * flick})`);
    pool.addColorStop(1, "rgba(255,190,120,0)");
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(lx, y + 160, 250, 160, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = "rgba(8,10,18,0.9)";
    rr(ctx, lx - 40, y + 46, 80, 10, 4);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = "rgba(255,226,170,0.95)";
    ctx.shadowBlur = 30;
    ctx.fillStyle = `rgba(255,244,214,${0.62 * flick})`;
    rr(ctx, lx - 34, y + 54, 68, 6, 3);
    ctx.fill();
    ctx.restore();
  }

  // 出口灯牌
  const exitGlow = 0.62 + Math.sin(t * 2.2) * 0.12;
  ctx.save();
  ctx.shadowColor = `rgba(90,255,170,${0.85 * exitGlow})`;
  ctx.shadowBlur = 24;
  ctx.fillStyle = `rgba(58,224,152,${0.8 * exitGlow})`;
  rr(ctx, x + w - 104, y + 62, 68, 24, 5);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(4,24,14,0.92)";
  ctx.font = `800 14px ${SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("出口", x + w - 70, y + 74);
  const refl = ctx.createLinearGradient(0, y + 86, 0, y + 150);
  refl.addColorStop(0, `rgba(70,220,150,${0.1 * exitGlow})`);
  refl.addColorStop(1, "rgba(70,220,150,0)");
  ctx.fillStyle = refl;
  ctx.fillRect(x + w - 110, y + 86, 80, 64);

  // 公告栏
  ctx.save();
  const boardX = x + w / 2 - 300;
  ctx.fillStyle = "#20191f";
  rr(ctx, boardX, y + 6, 190, 42, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,100,90,0.4)";
  ctx.lineWidth = 2;
  rr(ctx, boardX, y + 6, 190, 42, 5);
  ctx.stroke();
  const papers = [
    ["#cbbfa8", 12, 40, 24],
    ["#9fb4c4", 58, 34, 20],
    ["#c3a6ad", 100, 30, 26],
    ["#b7c9a8", 138, 36, 22],
  ];
  for (const [col, px, pw2, ph2] of papers) {
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = col;
    ctx.fillRect(boardX + px, y + 12, pw2, ph2);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // 灭火器
  ctx.save();
  ctx.fillStyle = "#7a1e22";
  rr(ctx, x + w - 196, y + 52, 20, 34, 4);
  ctx.fill();
  ctx.fillStyle = "#b8333a";
  rr(ctx, x + w - 194, y + 54, 16, 26, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(x + w - 191, y + 57, 3, 18);
  ctx.fillStyle = "#2a2a33";
  ctx.fillRect(x + w - 191, y + 46, 10, 7);
  ctx.restore();

  // 地漏
  ctx.save();
  ctx.fillStyle = "rgba(6,9,16,0.7)";
  rr(ctx, x + w / 2 - 26, y + 236, 52, 14, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,140,180,0.28)";
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x + w / 2 - 26 + i * 8.6, y + 238);
    ctx.lineTo(x + w / 2 - 26 + i * 8.6, y + 248);
    ctx.stroke();
  }
  ctx.restore();

  // 墙上的水渍
  ctx.save();
  ctx.globalAlpha = 0.16;
  for (const [sx2, sw2, sh2] of [
    [x + 420, 60, 26],
    [x + 760, 90, 32],
    [x + 560, 46, 20],
  ]) {
    const stain = ctx.createLinearGradient(0, y + 2, 0, y + sh2);
    stain.addColorStop(0, "#25324a");
    stain.addColorStop(1, "rgba(37,50,74,0)");
    ctx.fillStyle = stain;
    ctx.fillRect(sx2, y + 2, sw2, sh2);
  }
  ctx.restore();

  // 管道
  ctx.strokeStyle = "rgba(96,116,158,0.32)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x, y + 26);
  ctx.lineTo(x + w, y + 26);
  ctx.stroke();
  ctx.strokeStyle = "rgba(24,30,50,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 24);
  ctx.lineTo(x + w, y + 24);
  ctx.stroke();
  ctx.fillStyle = "rgba(96,116,158,0.35)";
  for (let gx = x + 90; gx < x + w; gx += 180) {
    ctx.fillRect(gx, y + 20, 8, 14);
  }

  ctx.restore();

  ctx.strokeStyle = "rgba(150,185,250,0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
}

/* ---------------- 走廊与房间之间的墙 ---------------- */

function drawWallBand(ctx, g, rooms) {
  const x = CORRIDOR.x;
  const w = CORRIDOR.w;
  const y = WALL.y;
  const h = WALL.h;

  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, "#332b42");
  grad.addColorStop(0.18, "#282134");
  grad.addColorStop(0.8, "#1d1828");
  grad.addColorStop(1, "#141020");
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(170,200,255,0.14)";
  ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x, y + h - 3, w, 3);

  ctx.strokeStyle = "rgba(0,0,0,0.32)";
  ctx.lineWidth = 2;
  for (let gx = x + 60; gx < x + w; gx += 120) {
    ctx.beginPath();
    ctx.moveTo(gx, y + 5);
    ctx.lineTo(gx, y + h - 4);
    ctx.stroke();
  }

  // 门口地面阴影
  for (const room of rooms) {
    const sh = ctx.createLinearGradient(0, y + h, 0, y + h + 46);
    sh.addColorStop(0, "rgba(0,0,0,0.5)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh;
    ctx.fillRect(room.doorX - DOOR_W * 0.7, y + h, DOOR_W * 1.4, 46);
  }

  // 门两侧的暖光
  for (const room of rooms) {
    const glow = ctx.createRadialGradient(room.doorX, y + h, 6, room.doorX, y + h, 120);
    glow.addColorStop(0, `${room.accent}22`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(room.doorX - 120, y, 240, h);
  }

  for (let i = 0; i < g.players.length; i++) {
    drawDoor(ctx, g.players[i], rooms[i] || rooms[0], y, h, g.t);
  }
}

function drawDoor(ctx, p, room, wallY, wallH, now) {
  const x = room.doorX - DOOR_W / 2;
  const y = wallY + 3;
  const w = DOOR_W;
  const h = wallH - 6;
  const broken = !p.alive;
  const hpRatio = p.door.maxHp ? p.door.hp / p.door.maxHp : 0;

  // 门洞
  ctx.fillStyle = "#050309";
  ctx.fillRect(x - 6, y - 2, w + 12, h + 6);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - 2, y - 2, w + 4, 5);
  // 门槛
  ctx.fillStyle = "rgba(190,170,140,0.28)";
  ctx.fillRect(x - 2, y + h + 1, w + 4, 3);

  // 门框
  ctx.strokeStyle = broken ? "rgba(255,90,110,0.5)" : room.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.globalAlpha = 1;

  // 门板
  const leaf = ctx.createLinearGradient(x, y, x, y + h);
  if (broken) {
    leaf.addColorStop(0, "#1d1416");
    leaf.addColorStop(1, "#120c0e");
  } else {
    leaf.addColorStop(0, "#78543a");
    leaf.addColorStop(0.45, "#5d4029");
    leaf.addColorStop(1, "#40291c");
  }
  ctx.fillStyle = leaf;
  ctx.fillRect(x + 4, y + 4, w - 8, h - 4);

  if (!broken) {
    ctx.strokeStyle = "rgba(22,12,7,0.55)";
    ctx.lineWidth = 2;
    const inset = 10;
    ctx.strokeRect(x + inset, y + 7, w - inset * 2, h / 2 - 6);
    ctx.strokeRect(x + inset, y + h / 2 + 1, w - inset * 2, h / 2 - 8);
    ctx.fillStyle = "rgba(255,220,170,0.06)";
    ctx.fillRect(x + 6, y + 5, 2, h - 6);
    ctx.fillStyle = "#e6cf95";
    ctx.beginPath();
    ctx.arc(x + w - 16, y + h - 13, 4.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(210,215,235,0.55)";
    ctx.fillRect(x + 4, y + 7, 7, 4);
    ctx.fillRect(x + 4, y + h - 11, 7, 4);

    if (hpRatio < 0.5) {
      ctx.strokeStyle = `rgba(255,120,110,${0.75 - hpRatio})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.32, y + 5);
      ctx.lineTo(x + w * 0.48, y + h * 0.42);
      ctx.lineTo(x + w * 0.3, y + h * 0.7);
      ctx.lineTo(x + w * 0.44, y + h - 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + w * 0.7, y + h * 0.18);
      ctx.lineTo(x + w * 0.6, y + h * 0.52);
      ctx.lineTo(x + w * 0.76, y + h * 0.82);
      ctx.stroke();
    }
  } else {
    ctx.save();
    ctx.translate(x + w, y + 4);
    ctx.rotate(0.3);
    ctx.fillStyle = "#3d2719";
    ctx.fillRect(-w * 0.66, 0, w * 0.66, h - 4);
    ctx.restore();
  }

  if (p.alive && hpRatio < 0.25) {
    const pulse = 0.5 + Math.sin(now * 6) * 0.25;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.shadowColor = "#ff5f6d";
    ctx.shadowBlur = 26;
    ctx.strokeStyle = "#ff5f6d";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  if (p.alive && p.shieldUntil > now) {
    ctx.save();
    ctx.globalAlpha = 0.5 + Math.sin(now * 9) * 0.12;
    ctx.strokeStyle = "#7ee0ff";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#7ee0ff";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.ellipse(room.doorX, wallY + wallH / 2 + 2, DOOR_W * 0.72, wallH * 0.9, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

/* ---------------- 房间 ---------------- */

function drawWindow(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  rr(ctx, x - 5, y - 5, w + 10, h + 10, 7);
  ctx.fill();

  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, "#0c1526");
  sky.addColorStop(0.6, "#080d18");
  sky.addColorStop(1, "#04060c");
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = "rgba(226,238,255,0.82)";
  ctx.beginPath();
  ctx.arc(x + w * 0.7, y + h * 0.26, Math.min(14, h * 0.13), 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(8,12,22,0.9)";
  ctx.beginPath();
  ctx.arc(x + w * 0.7 + 5, y + h * 0.26 - 3, Math.min(13, h * 0.12), 0, TAU);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 7; i += 1) {
    const sx = x + 8 + ((i * 37) % Math.max(20, w - 20));
    const sy = y + 8 + ((i * 23) % Math.max(12, h * 0.45));
    ctx.globalAlpha = 0.3 + (i % 3) * 0.18;
    ctx.fillRect(sx, sy, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "rgba(6,8,14,0.9)";
  const baseY = y + h * 0.78;
  for (let i = 0; i < 5; i += 1) {
    const bw = w / 6 + (i % 3) * 4;
    ctx.fillRect(x + i * (w / 5.2) - 4, baseY + (i % 2) * 9, bw, h);
  }

  ctx.strokeStyle = "rgba(190,214,255,0.1)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.12, y + h * 0.85);
  ctx.lineTo(x + w * 0.86, y + h * 0.2);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = "#3a2a20";
  ctx.lineWidth = 5;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h * 0.46);
  ctx.lineTo(x + w, y + h * 0.46);
  ctx.stroke();

  ctx.strokeStyle = "rgba(8,10,16,0.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + w * (0.24 + i * 0.26), y + 2);
    ctx.lineTo(x + w * (0.24 + i * 0.26), y + h - 2);
    ctx.stroke();
  }

  const sway = Math.sin(t * 0.7) * 2.2;
  ctx.fillStyle = "rgba(48,32,34,0.82)";
  ctx.beginPath();
  ctx.moveTo(x - 2, y - 6);
  ctx.lineTo(x + w * 0.2, y - 6);
  ctx.quadraticCurveTo(x + w * 0.12 + sway, y + h * 0.55, x + w * 0.04, y + h + 2);
  ctx.lineTo(x - 2, y + h + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(56,38,38,0.78)";
  ctx.beginPath();
  ctx.moveTo(x + w + 2, y - 6);
  ctx.lineTo(x + w * 0.84, y - 6);
  ctx.quadraticCurveTo(x + w * 0.9 - sway, y + h * 0.55, x + w * 0.97, y + h + 2);
  ctx.lineTo(x + w + 2, y + h + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#4a3226";
  rr(ctx, x - 8, y + h + 1, w + 16, 7, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,220,170,0.14)";
  ctx.fillRect(x - 4, y + h + 2, w + 8, 1.5);

  const glow = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, Math.max(w, h) * 0.8);
  glow.addColorStop(0, "rgba(132,170,255,0.09)");
  glow.addColorStop(1, "rgba(132,170,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h / 2 + 20, w * 0.9, h * 0.8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPoster(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.02);
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  rr(ctx, 3, 4, w, h, 3);
  ctx.fill();
  const paper = ctx.createLinearGradient(0, 0, w, h);
  paper.addColorStop(0, "#d3c5a8");
  paper.addColorStop(0.55, "#bfae90");
  paper.addColorStop(1, "#9a876d");
  ctx.fillStyle = paper;
  rr(ctx, 0, 0, w, h, 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(70,52,38,0.5)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 褪色的宿舍楼与窗口里的人影
  ctx.fillStyle = "rgba(54,42,34,0.72)";
  ctx.fillRect(w * 0.16, h * 0.24, w * 0.68, h * 0.48);
  ctx.fillStyle = "rgba(226,214,188,0.55)";
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const lit = (r * 3 + c) % 4 === 0;
      ctx.fillStyle = lit ? "rgba(255,214,140,0.6)" : "rgba(12,12,18,0.8)";
      ctx.fillRect(w * (0.23 + c * 0.17), h * (0.3 + r * 0.12), w * 0.09, h * 0.07);
    }
  }
  ctx.fillStyle = "rgba(8,8,12,0.85)";
  ctx.beginPath();
  ctx.ellipse(w * 0.62, h * 0.43, w * 0.035, h * 0.05, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(226,230,238,0.7)";
  ctx.beginPath();
  ctx.arc(w * 0.62, h * 0.43, w * 0.012, 0, TAU);
  ctx.fill();

  ctx.fillStyle = "rgba(36,28,24,0.6)";
  ctx.font = `800 ${Math.max(7, w * 0.11)}px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("302", w * 0.5, h * 0.84);
  ctx.font = `600 ${Math.max(4, w * 0.065)}px ${SANS}`;
  ctx.fillStyle = "rgba(70,54,40,0.48)";
  for (let i = 0; i < 3; i += 1) {
    ctx.fillRect(w * 0.18, h * (0.9 + i * 0.035), w * (0.64 - i * 0.1), 1.2);
  }

  const fade = 0.55 + Math.sin(t * 3.1) * 0.06;
  ctx.globalAlpha = 0.12 * fade;
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(w * 0.62, h * 0.43, w * 0.09, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = "rgba(224,210,172,0.5)";
  ctx.save();
  ctx.translate(3, 1);
  ctx.rotate(-0.5);
  ctx.fillRect(w * 0.02, -4, w * 0.18, 7);
  ctx.restore();
  ctx.save();
  ctx.translate(w - 3, 2);
  ctx.rotate(0.45);
  ctx.fillRect(-w * 0.16, -4, w * 0.16, 7);
  ctx.restore();
  ctx.restore();
}

function drawClock(ctx, x, y, r, t) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.arc(x + 2, y + 3, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#2d2620";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,190,150,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#cfc3aa";
  ctx.beginPath();
  ctx.arc(x, y, r - 4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(54,44,34,0.55)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
    ctx.lineTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
    ctx.stroke();
  }
  const hour = -1.1 + Math.sin(t * 0.12) * 0.12;
  const minute = 1.7 + Math.sin(t * 0.4) * 0.5;
  ctx.strokeStyle = "#2a211b";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(hour) * (r * 0.45), y + Math.sin(hour) * (r * 0.45));
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(minute) * (r * 0.68), y + Math.sin(minute) * (r * 0.68));
  ctx.stroke();
  ctx.fillStyle = "#2a211b";
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,32,26,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.45, y - r * 0.5);
  ctx.lineTo(x - r * 0.18, y - r * 0.22);
  ctx.lineTo(x - r * 0.34, y + r * 0.06);
  ctx.stroke();
  ctx.restore();
}

function drawNightstand(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  rr(ctx, x + 4, y + 7, w, h, 4);
  ctx.fill();
  const wood = ctx.createLinearGradient(0, y, 0, y + h);
  wood.addColorStop(0, "#5a3c2a");
  wood.addColorStop(1, "#332116");
  ctx.fillStyle = wood;
  rr(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,170,0.12)";
  ctx.lineWidth = 1.2;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, 3);
  ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 4, y + h - 3, 4, 10);
  ctx.fillRect(x + w - 8, y + h - 3, 4, 10);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fillRect(x + 4, y + 4, w - 8, 2);

  // 水杯
  const gx = x + 13;
  const gy = y - 2;
  ctx.fillStyle = "rgba(190,220,240,0.18)";
  ctx.strokeStyle = "rgba(200,230,250,0.3)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + 1, gy + 15);
  ctx.quadraticCurveTo(gx + 6, gy + 18, gx + 11, gy + 15);
  ctx.lineTo(gx + 12, gy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(150,200,225,0.18)";
  ctx.fillRect(gx + 1.5, gy + 8, 9, 7);

  // 亮着待机灯的手机
  const px2 = x + 30;
  const py2 = y - 1;
  ctx.fillStyle = "#121722";
  rr(ctx, px2, py2, 18, 30, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,180,255,0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();
  const glow = 0.35 + Math.sin(t * 1.7) * 0.12;
  ctx.fillStyle = `rgba(120,170,255,${glow})`;
  ctx.fillRect(px2 + 3, py2 + 3, 12, 21);
  ctx.fillStyle = "rgba(8,10,16,0.7)";
  ctx.fillRect(px2 + 5, py2 + 7, 8, 2);
  ctx.fillRect(px2 + 5, py2 + 11, 6, 1.4);
  ctx.fillStyle = "rgba(200,220,255,0.35)";
  ctx.fillRect(px2 + 7, py2 + 27, 4, 1.4);

  // 压在杯垫下的一页纸
  ctx.save();
  ctx.translate(x + w - 18, y + 12);
  ctx.rotate(-0.12);
  ctx.fillStyle = "rgba(214,204,178,0.72)";
  ctx.fillRect(-10, -8, 22, 14);
  ctx.strokeStyle = "rgba(60,46,34,0.3)";
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-8, -4 + i * 4);
    ctx.lineTo(9 - i * 2, -4 + i * 4);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawRoomDressing(ctx, room, t) {
  const { x, w } = room;
  const y = ROOM.y;
  const bed = bedRect(room);
  ctx.save();

  // 墙纸接缝与水渍
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 1.2;
  for (let gx = x + 32; gx < x + w; gx += 84) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + ROOM.h);
    ctx.stroke();
  }
  for (let i = 0; i < 4; i += 1) {
    const sx = x + 26 + ((i * 149) % Math.max(40, w - 70));
    const sy = y + 18 + ((i * 71) % 150);
    ctx.fillStyle = `rgba(10,12,18,${0.05 + (i % 3) * 0.025})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 20 + (i % 3) * 9, 8 + (i % 2) * 4, 0.2, 0, TAU);
    ctx.fill();
  }

  const winW = Math.min(126, w * 0.28);
  const winH = Math.min(108, w * 0.24);
  drawWindow(ctx, x + 20, y + 28, winW, winH, t);
  drawPoster(ctx, x + w * 0.34, y + 38, Math.min(84, w * 0.2), Math.min(108, w * 0.25), t);
  drawClock(ctx, x + w * 0.64, y + 62, 23, t);

  // 墙缝
  ctx.strokeStyle = "rgba(6,8,12,0.32)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.78, y + 12);
  ctx.lineTo(x + w * 0.74, y + 58);
  ctx.lineTo(x + w * 0.8, y + 94);
  ctx.lineTo(x + w * 0.77, y + 142);
  ctx.stroke();

  // 床头柜
  drawNightstand(ctx, bed.x + bed.w + 12, bed.y + 22, 58, 62, t);

  // 拖鞋
  const sx = bed.x + bed.w + 26;
  const sy = bed.y + bed.h - 4;
  ctx.fillStyle = "#3d2630";
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 2; i += 1) {
    ctx.save();
    ctx.translate(sx + i * 18, sy + (i % 2) * 3);
    ctx.rotate(-0.28 + i * 0.18);
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 5.4, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,210,200,0.2)";
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.quadraticCurveTo(0, -6, 5, -2);
    ctx.stroke();
    ctx.restore();
  }

  // 靠墙的书和包
  const bx = x + w * 0.78;
  const by = y + ROOM.h * 0.62;
  ctx.fillStyle = "#2c2620";
  rr(ctx, bx, by, 34, 42, 6);
  ctx.fill();
  ctx.strokeStyle = "rgba(190,170,140,0.2)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = "#4c3b2b";
  rr(ctx, bx + 5, by + 6, 24, 20, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(210,200,180,0.5)";
  ctx.fillRect(bx + 12, by + 11, 8, 2);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(bx + 4, by + 3, 26, 1.4);

  ctx.save();
  ctx.translate(x + w * 0.55, y + ROOM.h * 0.83);
  ctx.rotate(-0.08);
  ctx.fillStyle = "rgba(208,200,182,0.34)";
  ctx.fillRect(-16, -9, 32, 18);
  ctx.strokeStyle = "rgba(40,34,28,0.25)";
  ctx.lineWidth = 1;
  ctx.strokeRect(-16, -9, 32, 18);
  ctx.restore();
  ctx.restore();
}

function drawRoom(ctx, g, p, room, t, view) {
  const { x, w } = room;
  const y = ROOM.y;
  const h = ROOM.h;
  const bottom = y + h;

  // 木地板
  const floor = ctx.createLinearGradient(0, y, 0, bottom);
  floor.addColorStop(0, "#3b2b23");
  floor.addColorStop(0.4, "#33251f");
  floor.addColorStop(1, "#1e1714");
  ctx.fillStyle = floor;
  ctx.fillRect(x, y, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const plankH = 34;
  let row = 0;
  for (let gy = y; gy < bottom; gy += plankH, row += 1) {
    if (row % 2 === 1) {
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(x, gy, w, plankH);
    }
    // 木纹
    ctx.strokeStyle = "rgba(0,0,0,0.16)";
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const ly = gy + 7 + k * 9 + ((row * 13 + k * 7) % 5);
      ctx.beginPath();
      ctx.moveTo(x + ((row * 57 + k * 91) % Math.max(40, w - 120)), ly);
      ctx.lineTo(x + ((row * 57 + k * 91) % Math.max(40, w - 120)) + 90 + ((row + k) % 3) * 40, ly + 1);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(0,0,0,0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
    const gx = x + (((gy * 137) % Math.max(120, w - 80)) + 60);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy + plankH);
    ctx.stroke();
  }
  // 靠墙的一圈阴影
  const edge = ctx.createLinearGradient(x, 0, 0, 0);
  ctx.restore();

  // 桌面灯的暖光
  const lampX = x + w - 86;
  const lampY = y + 132;
  const flick = 0.86 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 21) * 0.03;
  const warm = ctx.createRadialGradient(lampX, lampY, 8, lampX, lampY, 230);
  warm.addColorStop(0, `rgba(255,196,120,${0.17 * flick})`);
  warm.addColorStop(0.45, `rgba(255,170,100,${0.06 * flick})`);
  warm.addColorStop(1, "rgba(255,160,80,0)");
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.ellipse(lampX, lampY + 30, 210, 160, 0, 0, TAU);
  ctx.fill();

  // 踢脚线
  ctx.fillStyle = "#171118";
  ctx.fillRect(x + w - 13, y, 13, h);
  ctx.fillRect(x, bottom - 13, w, 13);
  ctx.fillStyle = "rgba(214,180,140,0.14)";
  ctx.fillRect(x + w - 13, y, 2, h);
  ctx.fillRect(x, bottom - 13, w, 2);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(x + w - 15, y, 3, h);
  ctx.fillRect(x, bottom - 15, w, 3);

  drawRoomDressing(ctx, room, t);

  // 地毯
  ctx.save();
  ctx.globalAlpha = 0.55;
  const rugX = x + w * 0.56;
  const rugY = y + h * 0.66;
  const rugW = Math.min(150, w * 0.26);
  const rugH = 58;
  const rug = ctx.createRadialGradient(rugX, rugY, 4, rugX, rugY, rugW);
  rug.addColorStop(0, "#3a2b28");
  rug.addColorStop(0.75, "#2a1f1e");
  rug.addColorStop(1, "#1e1616");
  ctx.fillStyle = rug;
  ctx.beginPath();
  ctx.ellipse(rugX, rugY, rugW, rugH, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(196,150,110,0.28)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.globalAlpha = 0.1;
  ctx.strokeStyle = "rgba(220,180,140,1)";
  ctx.beginPath();
  ctx.ellipse(rugX, rugY, rugW - 14, rugH - 9, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();

  drawBed(ctx, p, room, t);
  drawLamp(ctx, room, t, flick);

  const slots = turretSlots(room);
  for (let i = 0; i < slots.length; i++) {
    drawTurretSlot(ctx, g, p, room, slots[i], i, t, view);
  }

  drawDoorHp(ctx, p, room, g.t);

  if (!p.alive) {
    ctx.save();
    ctx.fillStyle = "rgba(46,4,12,0.5)";
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
}

function propNoise(seed) {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function drawProp(ctx, prop, g, t) {
  if (prop.type === "tv") drawTv(ctx, prop, g, t);
}

function drawTv(ctx, prop, g, t) {
  const age = Math.max(0, t - prop.bornAt);
  const rise = Math.min(1, age / 0.55);
  const on = prop.state === "on";
  const broken = prop.state === "broken";
  const w = 76;
  const h = 50;
  const x = prop.x;
  const y = prop.y;

  ctx.save();
  ctx.globalAlpha = 0.25 + rise * 0.75;
  ctx.translate(0, (1 - rise) * 22);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.ellipse(x, y + 2, w * 0.58, 9, 0, 0, TAU);
  ctx.fill();

  if (on) {
    const glow = ctx.createRadialGradient(x, y - h * 0.55, 4, x, y - h * 0.55, 150);
    glow.addColorStop(0, "rgba(196,222,255,0.3)");
    glow.addColorStop(0.45, "rgba(150,190,255,0.1)");
    glow.addColorStop(1, "rgba(120,160,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.45, 150, 120, 0, 0, TAU);
    ctx.fill();
  }

  ctx.fillStyle = "#201512";
  ctx.fillRect(x - w * 0.34, y - 10, 7, 12);
  ctx.fillRect(x + w * 0.27, y - 10, 7, 12);
  rr(ctx, x - w / 2, y - h - 8, w, h, 5);
  const wood = ctx.createLinearGradient(x, y - h - 8, x, y);
  wood.addColorStop(0, broken ? "#2b1c1c" : "#3c2a24");
  wood.addColorStop(1, "#1a1210");
  ctx.fillStyle = wood;
  ctx.fill();
  ctx.strokeStyle = "rgba(8,6,8,0.9)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const sx = x - w * 0.5 + 9;
  const sy = y - h - 2;
  const sw = w - 18;
  const sh = h - 16;
  rr(ctx, sx - 2, sy - 2, sw + 4, sh + 4, 7);
  ctx.fillStyle = "#080a0e";
  ctx.fill();

  ctx.save();
  rr(ctx, sx, sy, sw, sh, 6);
  ctx.clip();
  if (on) {
    const screen = ctx.createRadialGradient(x, sy + sh * 0.4, 2, x, sy + sh * 0.4, sw * 0.8);
    screen.addColorStop(0, "#dfe9f2");
    screen.addColorStop(0.45, "#9fb4c4");
    screen.addColorStop(1, "#3d505e");
    ctx.fillStyle = screen;
    ctx.fillRect(sx, sy, sw, sh);
    for (let i = 0; i < 26; i += 1) {
      const n = propNoise(prop.id * 31 + i);
      const n2 = propNoise(prop.id * 71 + i * 13 + Math.floor(t * 24));
      ctx.fillStyle = n2 > 0.55 ? "rgba(18,28,38,0.5)" : "rgba(255,255,255,0.5)";
      ctx.fillRect(sx + n * sw, sy + n2 * sh, 1.5 + n2 * 8, 1.2);
    }
    const scan = ((t * 26) % (sh + 10)) - 5;
    ctx.fillStyle = "rgba(13,22,30,0.35)";
    ctx.fillRect(sx, sy + scan, sw, 3);
    const creep = Math.min(1, age / 1.1);
    ctx.save();
    ctx.translate(sx + sw * 0.52, sy + sh + 2);
    ctx.rotate(-0.16);
    ctx.globalAlpha = 0.55 + creep * 0.4;
    ctx.fillStyle = "#d9dde0";
    ctx.strokeStyle = "rgba(40,52,62,0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-5, 3);
    ctx.quadraticCurveTo(-8, -10 * creep, -3, -20 * creep);
    ctx.quadraticCurveTo(0, -25 * creep, 3, -18 * creep);
    ctx.lineTo(6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-3 + i * 3, -16 * creep);
      ctx.quadraticCurveTo(-5 + i * 4, -26 * creep, -2 + i * 4, -31 * creep);
      ctx.stroke();
    }
    ctx.restore();
  } else if (broken) {
    ctx.fillStyle = "#07080b";
    ctx.fillRect(sx, sy, sw, sh);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(210,232,255,0.5)";
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.44, sy);
    ctx.lineTo(sx + sw * 0.58, sy + sh * 0.48);
    ctx.lineTo(sx + sw * 0.36, sy + sh * 0.62);
    ctx.lineTo(sx + sw * 0.48, sy + sh);
    ctx.stroke();
    ctx.fillStyle = "rgba(120,170,210,0.25)";
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.06, sy + sh);
    ctx.lineTo(sx + sw * 0.28, sy + sh * 0.72);
    ctx.lineTo(sx + sw * 0.5, sy + sh);
    ctx.closePath();
    ctx.fill();
  } else {
    const dark = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    dark.addColorStop(0, "#252b31");
    dark.addColorStop(0.55, "#12161b");
    dark.addColorStop(1, "#0a0c10");
    ctx.fillStyle = dark;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath();
    ctx.moveTo(sx + 4, sy + 3);
    ctx.lineTo(sx + sw * 0.55, sy + 3);
    ctx.lineTo(sx + 18, sy + sh - 5);
    ctx.lineTo(sx + 4, sy + sh - 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,80,80,0.7)";
    ctx.beginPath();
    ctx.arc(sx + sw - 5, sy + sh - 4, 1.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(sx + 4, sy + 2);
  ctx.lineTo(sx + sw * 0.32, sy + 2);
  ctx.lineTo(sx + sw * 0.1, sy + sh - 4);
  ctx.lineTo(sx + 4, sy + sh - 4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(160,170,190,0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - h - 8);
  ctx.lineTo(x - 24, y - h - 30);
  ctx.moveTo(x + 6, y - h - 8);
  ctx.lineTo(x + 22, y - h - 28);
  ctx.stroke();

  if (on) {
    ctx.fillStyle = "rgba(255,120,120,0.9)";
    ctx.beginPath();
    ctx.arc(x + w * 0.36, y - 8, 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawSkillOverlay(ctx, g, p, room, t) {
  const q = p.qte;
  if (!q) return;
  const def = GHOST_SKILLS[q.type] || GHOST_SKILLS.wraith;
  const age = Math.max(0, t - q.startedAt);
  const left = Math.max(0, q.until - t);
  const urgency = 1 - Math.min(1, left / Math.max(0.001, def.duration));
  const pulse = 0.55 + Math.sin(t * (5 + urgency * 5)) * 0.18;
  const cx = room.doorX;
  const cy = WALL.y + WALL.h * 0.5;
  const bed = bedRect(room);
  const prop = g.props.find((item) => item.ghostId === q.ghostId && item.type === "tv");

  ctx.save();
  ctx.beginPath();
  ctx.rect(room.x, WALL.y, room.w, ROOM.y + ROOM.h - WALL.y);
  ctx.clip();

  ctx.globalAlpha = 0.05 + urgency * 0.05;
  ctx.fillStyle = q.color;
  ctx.fillRect(room.x, ROOM.y, room.w, ROOM.h);
  ctx.globalAlpha = 1;

  if (q.type === "wraith") {
    const shake = Math.sin(t * 52) * (0.8 + urgency * 1.6);
    ctx.save();
    ctx.translate(shake, 0);
    ctx.strokeStyle = q.color;
    ctx.shadowColor = q.color;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.2;
    const top = WALL.y - 2;
    const bottom = WALL.y + WALL.h + 92;
    ctx.beginPath();
    ctx.moveTo(cx - 2, top);
    ctx.lineTo(cx + 9, top + 12);
    ctx.lineTo(cx + 1, WALL.y + WALL.h - 4);
    ctx.lineTo(cx + 17, bottom - 34);
    ctx.lineTo(cx + 7, bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 2, top);
    ctx.lineTo(cx - 11, top + 13);
    ctx.lineTo(cx - 5, WALL.y + WALL.h - 2);
    ctx.lineTo(cx - 22, bottom - 26);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 4; i += 1) {
      const yy = WALL.y + 6 + i * 7;
      ctx.beginPath();
      ctx.moveTo(room.doorX - DOOR_W * 0.32, yy);
      ctx.lineTo(room.doorX - DOOR_W * 0.32 - 16 - i * 3, yy + 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(room.doorX + DOOR_W * 0.32, yy);
      ctx.lineTo(room.doorX + DOOR_W * 0.32 + 16 + i * 3, yy + 8);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = q.color;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 8; i += 1) {
      const n = propNoise(i * 19 + q.ghostId);
      ctx.fillRect(cx - 46 + n * 92, WALL.y + 16 + n * 46, 2 + n * 3, 2);
    }
  } else if (q.type === "shade") {
    const creep = Math.min(1, age / 1.3);
    ctx.strokeStyle = q.color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.shadowColor = q.color;
    ctx.shadowBlur = 12;
    for (let i = 0; i < 3; i += 1) {
      const dir = i - 1;
      const kneeX = cx + dir * (44 + 26 * creep) + Math.sin(t * 2 + i) * 3;
      const kneeY = WALL.y + WALL.h + 80 * creep;
      const footX = bed.x + bed.w * (0.16 + i * 0.32);
      const footY = bed.y + bed.h * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx + dir * 10, cy + 10);
      ctx.quadraticCurveTo(kneeX, kneeY - 36, footX, footY);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(footX, footY + 2, 16, 5, -0.1, 0, TAU);
      ctx.stroke();
      for (let k = 0; k < 3; k += 1) {
        ctx.beginPath();
        ctx.moveTo(footX - 10 + k * 9, footY + 3);
        ctx.lineTo(footX - 16 + k * 11, footY + 13);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.16 * (0.6 + creep * 0.4);
    ctx.fillStyle = "#02040a";
    ctx.beginPath();
    ctx.ellipse(bed.x + bed.w * 0.45, bed.y + bed.h * 0.8, bed.w * 0.62, 42, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = q.color;
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(cx - 7 + i * 14, WALL.y + 8 - Math.abs(Math.sin(t * 3 + i)) * 4, 4.5, 2, 0, 0, TAU);
      ctx.fill();
    }
  } else if (q.type === "hulk") {
    const k = (age % 1.1) / 1.1;
    ctx.globalAlpha = (1 - k) * 0.75;
    ctx.strokeStyle = q.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = q.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 18, 24 + k * 80, 10 + k * 26, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 18, 14 + k * 46, 6 + k * 15, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const a = -0.7 + i * 0.35;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 12, cy + 18 + Math.sin(a) * 5);
      ctx.lineTo(cx + Math.cos(a) * (54 + k * 50), WALL.y + WALL.h + 34 + Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = q.color;
    ctx.fillRect(cx - 58, WALL.y + WALL.h, 116, 7 * (1 - k));
  } else if (q.type === "sadako") {
    ctx.save();
    ctx.globalAlpha = 0.16 + urgency * 0.12;
    for (let i = 0; i < 34; i += 1) {
      const n = propNoise(i * 7.3 + Math.floor(t * 14) * 0.37);
      const nt = propNoise(i * 3.7 + Math.floor(t * 9));
      ctx.fillStyle = n > 0.5 ? "#e7f1ff" : "#0a1018";
      ctx.fillRect(room.x + n * room.w, ROOM.y + nt * ROOM.h, 2 + nt * room.w * 0.25, 1.2);
    }
    ctx.restore();
    if (prop) {
      const ripple = (t * 0.7) % 1;
      ctx.globalAlpha = (1 - ripple) * 0.4;
      ctx.strokeStyle = "#cfe0ff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(prop.x, prop.y + 4, 18 + ripple * 54, 6 + ripple * 18, 0, 0, TAU);
      ctx.stroke();
    }
    const reach = Math.min(1, age / 1.2);
    const hx = bed.x + bed.w * 0.54;
    const hy = bed.y + bed.h + 2;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-0.42);
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = "rgba(12,20,30,0.85)";
    ctx.lineWidth = 13;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 66);
    ctx.quadraticCurveTo(4, 32, 0, -8 - 24 * reach);
    ctx.stroke();
    ctx.strokeStyle = "#c8d4dc";
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(0, 66);
    ctx.quadraticCurveTo(4, 32, 0, -8 - 24 * reach);
    ctx.stroke();
    ctx.fillStyle = "#d7dee2";
    ctx.beginPath();
    ctx.ellipse(0, -13 - 24 * reach, 7, 9, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#d7dee2";
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-5 + i * 3.6, -17 - 24 * reach);
      ctx.quadraticCurveTo(-8 + i * 4.6, -27 - 24 * reach, -4 + i * 4.4, -34 - 24 * reach);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = "#7ea6c8";
    ctx.beginPath();
    ctx.ellipse(bed.x + bed.w * 0.55, bed.y + bed.h + 20, 46, 10, 0, 0, TAU);
    ctx.fill();
  } else if (q.type === "bixian") {
    const flutter = Math.sin(t * 3.2) * 0.04;
    ctx.save();
    ctx.translate(cx, WALL.y + 19);
    ctx.rotate(-0.06 + flutter);
    ctx.globalAlpha = 0.95;
    ctx.shadowColor = "#f6e3ac";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#e8d8a8";
    ctx.fillRect(-16, -20, 32, 44);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(80,50,30,0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-16, -20, 32, 44);
    ctx.strokeStyle = "#a8322f";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i += 1) {
      const yy = -12 + i * 9;
      ctx.beginPath();
      ctx.moveTo(-9, yy);
      ctx.quadraticCurveTo(-3 + Math.sin(i + t) * 2, yy + 4, 2, yy);
      ctx.quadraticCurveTo(7, yy - 5, 11, yy + 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 11, 4, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = q.color;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i += 1) {
      const n = propNoise(i * 13 + q.ghostId);
      const yy = WALL.y + WALL.h + 14 + n * 100;
      ctx.beginPath();
      ctx.moveTo(cx + (n - 0.5) * 30, yy);
      ctx.bezierCurveTo(cx - 40 + n * 50, yy + 20, cx + 30 - n * 40, yy + 42, cx + (n - 0.5) * 50, yy + 54);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = q.color;
    for (let i = 0; i < 6; i += 1) {
      const n = propNoise(i * 3.1 + 4);
      const nt = propNoise(i * 5.7 + 2);
      ctx.fillRect(room.x + n * room.w, ROOM.y + nt * ROOM.h, 3, 3);
    }
  } else if (q.type === "bride") {
    const fall = Math.min(1, age / 0.9);
    const top = ROOM.y + 4;
    const bottom = bed.y + bed.h * (0.3 + fall * 0.44);
    const gx = room.x;
    const gw = room.w;
    const wave = Math.sin(t * 2.4) * 7;
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, "rgba(124,10,26,0.52)");
    grad.addColorStop(0.55, "rgba(170,18,38,0.34)");
    grad.addColorStop(1, "rgba(88,6,20,0.08)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(gx - 10, top);
    ctx.lineTo(gx + gw + 10, top);
    ctx.lineTo(gx + gw + 4, bottom - 20);
    for (let i = 8; i >= 0; i -= 1) {
      const xx = gx + (gw * i) / 8;
      ctx.quadraticCurveTo(xx + wave * (i % 2 ? 1 : -1) * 0.4, bottom + (i % 2 ? 12 : -6), xx, bottom);
    }
    ctx.lineTo(gx - 4, bottom - 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,190,180,0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "#ffd7a0";
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i += 1) {
      const yy = top + 26 + i * ((bottom - top) / 9);
      ctx.beginPath();
      for (let k = 0; k <= 8; k += 1) {
        const xx = gx + (gw * k) / 8;
        const oy = Math.sin(k * 1.4 + i + t * 1.3) * 5;
        if (k === 0) ctx.moveTo(xx, yy + oy);
        else ctx.lineTo(xx, yy + oy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = "#ffcf8a";
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      const xx = cx + dir * (gw * 0.32);
      ctx.beginPath();
      ctx.moveTo(xx, top + 2);
      ctx.quadraticCurveTo(xx + dir * 8, top + 24, xx + dir * 2 + Math.sin(t * 3) * 3, top + 46);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "rgba(20,4,8,0.7)";
    ctx.beginPath();
    ctx.ellipse(cx, top + 34, 22, 28, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#ff8d8d";
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(cx - 7 + i * 14, top + 30, 3.2, 1.6, 0, 0, TAU);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 0.16 + urgency * 0.22;
  ctx.strokeStyle = q.color;
  ctx.lineWidth = 3 + pulse * 2;
  ctx.shadowColor = q.color;
  ctx.shadowBlur = 18;
  ctx.strokeRect(room.x + 2, ROOM.y + 2, room.w - 4, ROOM.h - 4);
  ctx.restore();
}

function drawSleeperBody(ctx, char, headX, headY, t, breached) {
  const breath = Math.sin(t * 1.4) * 1.4;
  const shaky = breached ? Math.sin(t * 28) * 1.5 : 0;

  // 从被子里露出的肩膀（放在头左侧，不被头挡住）
  ctx.fillStyle = char.cloth;
  ctx.strokeStyle = "rgba(8,9,14,0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(headX - 34, headY + 25, 16, 11, -0.25, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // 脖子
  ctx.fillStyle = char.skin;
  ctx.strokeStyle = "rgba(20,14,20,0.45)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(headX - 2, headY + 10);
  ctx.quadraticCurveTo(headX - 16, headY + 13, headX - 22, headY + 23);
  ctx.quadraticCurveTo(headX - 12, headY + 27, headX - 2, headY + 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 搭在被子外面的手臂，手指扣着被沿
  const handX = breached ? headX - 42 + shaky : headX - 50;
  const handY = breached ? headY + 16 : headY + 37 + breath * 0.4;
  ctx.beginPath();
  ctx.moveTo(headX - 30, headY + 25);
  if (breached) ctx.quadraticCurveTo(headX - 54, headY + 27, handX, handY);
  else ctx.quadraticCurveTo(headX - 42, headY + 35, handX, handY);
  ctx.strokeStyle = "rgba(8,9,14,0.85)";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = char.cloth;
  ctx.lineWidth = 6.4;
  ctx.stroke();

  ctx.fillStyle = char.clothDark;
  ctx.beginPath();
  ctx.arc(handX, handY, 4.8, 0, TAU);
  ctx.fill();

  ctx.fillStyle = char.skin;
  ctx.strokeStyle = "rgba(20,16,24,0.6)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(handX, handY, 5.6, 4.6, -0.35, 0, TAU);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(handX - 1 + i * 1.6, handY + 2.5);
    ctx.lineTo(handX - 1.8 + i * 1.8, handY + 7);
    ctx.stroke();
  }
  // 被沿上的指节压痕
  ctx.strokeStyle = "rgba(30,10,12,0.35)";
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(handX - 4 + i * 3.2, handY - 2.4);
    ctx.quadraticCurveTo(handX - 2 + i * 3.2, handY - 5.2, handX + 1 + i * 3.2, handY - 2.6);
    ctx.stroke();
  }
}

function drawBed(ctx, p, room, t) {
  const bed = bedRect(room);
  const lvl = p.bed.lvl;
  const px = bed.x;
  const py = bed.y;
  const pw = bed.w;
  const ph = bed.h;
  const pillowX = px + pw - 94;
  const pillowW = 78;
  const breathe = Math.sin(t * 1.5) * 0.5 + 0.5;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  rr(ctx, px + 6, py + 9, pw, ph, 12);
  ctx.fill();

  // 床架
  const frame = ctx.createLinearGradient(0, py, 0, py + ph);
  frame.addColorStop(0, "#5b3d29");
  frame.addColorStop(0.5, "#412c1f");
  frame.addColorStop(1, "#2a1c15");
  ctx.fillStyle = frame;
  rr(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,170,0.16)";
  ctx.lineWidth = 2;
  rr(ctx, px + 1, py + 1, pw - 2, ph - 2, 11);
  ctx.stroke();

  // 床垫 + 床单
  const mat = ctx.createLinearGradient(0, py, 0, py + ph);
  mat.addColorStop(0, "#a89a7f");
  mat.addColorStop(0.55, "#8e8069");
  mat.addColorStop(1, "#6e6352");
  ctx.fillStyle = mat;
  rr(ctx, px + 8, py + 8, pw - 16, ph - 22, 8);
  ctx.fill();
  // 床单褶皱
  ctx.save();
  rr(ctx, px + 8, py + 8, pw - 16, ph - 22, 8);
  ctx.clip();
  ctx.strokeStyle = "rgba(60,50,40,0.18)";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(px + 14 + i * 26, py + 10);
    ctx.quadraticCurveTo(px + 20 + i * 26, py + ph * 0.5, px + 12 + i * 26, py + ph - 16);
    ctx.stroke();
  }
  ctx.restore();

  // 枕头先画，被子会压住它的左半边
  const pl = ctx.createLinearGradient(pillowX, py, pillowX, py + ph);
  pl.addColorStop(0, "#ded4bf");
  pl.addColorStop(1, "#b3a893");
  ctx.fillStyle = pl;
  rr(ctx, pillowX, py + 17, pillowW, ph - 44, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(70,58,44,0.32)";
  ctx.lineWidth = 1.6;
  rr(ctx, pillowX + 4, py + 21, pillowW - 8, ph - 52, 9);
  ctx.stroke();
  ctx.strokeStyle = "rgba(70,58,44,0.16)";
  ctx.beginPath();
  ctx.moveTo(pillowX + 10, py + ph * 0.46);
  ctx.quadraticCurveTo(pillowX + pillowW * 0.5, py + ph * 0.4, pillowX + pillowW - 10, py + ph * 0.5);
  ctx.stroke();

  // 一整条被子：从床脚盖到下巴，避免上下两块被子错位
  const headX = pillowX + 33;
  const headY = py + ph / 2 - 2 - (p.breached ? 3 : 0);
  const duvetLeft = px + 12;
  const duvetTop = py + 13;
  const duvetBottom = py + ph - 21;
  const rightX = headX - 8;
  const bf = ctx.createLinearGradient(px, py, px + 170, py + ph);
  bf.addColorStop(0, "#5b2b2e");
  bf.addColorStop(0.5, "#45221f");
  bf.addColorStop(1, "#281514");
  ctx.beginPath();
  ctx.moveTo(duvetLeft, duvetTop);
  ctx.lineTo(rightX - 74, duvetTop);
  ctx.quadraticCurveTo(rightX - 30, duvetTop, rightX - 8, headY - 26);
  ctx.quadraticCurveTo(rightX + 2, headY - 2, rightX - 6, headY + 16);
  ctx.quadraticCurveTo(rightX - 16, headY + 32, rightX - 14, headY + 50);
  ctx.lineTo(rightX - 8, duvetBottom);
  ctx.lineTo(duvetLeft, duvetBottom);
  ctx.closePath();
  ctx.fillStyle = bf;
  ctx.fill();
  ctx.strokeStyle = "rgba(14,6,8,0.55)";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 被子里的身体起伏、褶皱，全部裁在同一条被子轮廓里
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.045)";
  ctx.beginPath();
  ctx.ellipse(headX - 64, headY + 28, 46, 22 + breathe * 0.7, 0.05, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.beginPath();
  ctx.ellipse(headX - 58, headY + 58, 50, 13, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(214,170,120,0.1)";
  ctx.lineWidth = 5;
  for (let sx = px - 20; sx < rightX + 20; sx += 22) {
    ctx.beginPath();
    ctx.moveTo(sx, py + 10);
    ctx.lineTo(sx + 14, py + ph - 16);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(0,0,0,0.24)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(px + 26 + i * 38, py + 19);
    ctx.lineTo(px + 18 + i * 38, py + ph - 24);
    ctx.stroke();
  }
  ctx.restore();

  // 被沿：贴着下巴的那一道折边
  ctx.strokeStyle = "rgba(255,214,180,0.12)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(rightX - 12, headY - 22);
  ctx.quadraticCurveTo(rightX - 2, headY + 2, rightX - 10, headY + 20);
  ctx.quadraticCurveTo(rightX - 20, headY + 34, rightX - 18, headY + 52);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.beginPath();
  ctx.moveTo(duvetLeft + 2, duvetTop + 3);
  ctx.lineTo(rightX - 78, duvetTop + 3);
  ctx.stroke();

  // 下巴下面掖住的一角
  ctx.fillStyle = "rgba(74,30,32,0.92)";
  ctx.beginPath();
  ctx.ellipse(headX - 15, headY + 20, 19, 9.5, -0.16, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(12,5,7,0.45)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,214,180,0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(headX - 30, headY + 18);
  ctx.quadraticCurveTo(headX - 16, headY + 14, headX - 4, headY + 19);
  ctx.stroke();

  // 床头板
  ctx.fillStyle = "#4a3222";
  rr(ctx, px + pw - 8, py - 4, 10, ph + 8, 4);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,170,0.12)";
  ctx.lineWidth = 1.4;
  rr(ctx, px + pw - 7, py - 3, 8, ph + 6, 3);
  ctx.stroke();

  // 被子拉到下巴：只露头、颈、肩和一条手臂
  const sleeper = getChar(p.char || DEFAULT_CHAR);
  // 散在枕头上的头发
  ctx.fillStyle = sleeper.hair;
  ctx.beginPath();
  ctx.ellipse(headX + 12, headY + 3, 27, 20, 0.18, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(82,66,52,0.2)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (p.alive) drawSleeperBody(ctx, sleeper, headX, headY, t, p.breached);

  if (p.breached) {
    const pulse = 0.45 + Math.sin(t * 6.5) * 0.2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const rg = ctx.createRadialGradient(headX - 10, headY, 6, headX - 10, headY, 122);
    rg.addColorStop(0, `rgba(255,74,94,${0.15 + pulse * 0.18})`);
    rg.addColorStop(1, "rgba(255,74,94,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(headX - 10, headY, 122, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  const fear = p.breached ? Math.min(1, 0.55 + (1 - p.hp / p.hpMax) * 0.45) : 0;
  const blink = !p.breached && Math.sin(t * 1.1 + p.idx * 2.3) > 0.999 ? 1 : 0;
  drawCharHead(ctx, sleeper, headX, headY, 20, {
    tilt: p.breached ? 0.08 : 0.22,
    awake: p.breached,
    fear,
    blink,
  });

  // 升级呼吸光
  ctx.globalAlpha = 0.16 + breathe * 0.06 + lvl * 0.015;
  ctx.shadowColor = room.accent;
  ctx.shadowBlur = 26;
  ctx.strokeStyle = room.accent;
  ctx.lineWidth = 2.5;
  rr(ctx, px, py, pw, ph, 12);
  ctx.stroke();
  ctx.restore();

  // 等级星
  ctx.fillStyle = "#ffe6a8";
  for (let i = 0; i < Math.min(6, lvl); i++) {
    ctx.beginPath();
    ctx.arc(px + 18 + i * 14, py + ph + 9, 3, 0, TAU);
    ctx.fill();
  }

  // Zzz
  if (p.alive && !p.breached) {
    ctx.save();
    ctx.fillStyle = "#cfe4ff";
    const zx = px + pw + 14;
    const phase = (t * 16) % 30;
    ctx.globalAlpha = Math.max(0, 0.55 - phase / 55);
    ctx.font = `800 17px ${SANS}`;
    ctx.fillText("z", zx, py + 30 - phase * 0.5);
    ctx.globalAlpha = Math.max(0, 0.36 - phase / 70);
    ctx.font = `800 12px ${SANS}`;
    ctx.fillText("z", zx + 13, py + 48 - phase * 0.45);
    ctx.restore();
  }
}

function drawLamp(ctx, room, t, flick) {
  const x = room.x + room.w - 74;
  const y = ROOM.y + 118;
  ctx.save();
  // 桌子
  ctx.fillStyle = "#2b2026";
  rr(ctx, x - 26, y + 14, 56, 40, 6);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  rr(ctx, x - 24, y + 18, 52, 6, 3);
  ctx.fill();
  // 台灯
  ctx.fillStyle = "#3a2d33";
  ctx.fillRect(x - 1, y - 4, 3, 20);
  const shade = ctx.createLinearGradient(0, y - 30, 0, y - 6);
  shade.addColorStop(0, "#8a6c46");
  shade.addColorStop(1, "#4b3728");
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(x - 17, y - 6);
  ctx.lineTo(x + 18, y - 6);
  ctx.lineTo(x + 11, y - 27);
  ctx.lineTo(x - 10, y - 27);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.85 * flick;
  ctx.shadowColor = "#ffca7a";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#ffe6b0";
  ctx.beginPath();
  ctx.ellipse(x + 0.5, y - 5, 15, 4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawTurretSlot(ctx, g, p, room, pos, idx, t, view) {
  const tur = p.turrets[idx];

  if (!tur) {
    ctx.save();
    // 空炮位的底座与蓝图
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 18, 34, 12, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(38,46,64,0.55)";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 30, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(150,180,255,0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(180,200,240,0.28)";
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * TAU + 0.4;
      ctx.beginPath();
      ctx.arc(pos.x + Math.cos(a) * 24, pos.y + Math.sin(a) * 24, 2, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = room.accent;
    ctx.setLineDash([7, 9]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 34, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = room.accent;
    ctx.font = `700 28px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+", pos.x, pos.y - 2);
    ctx.restore();
    return;
  }

  const def = TURRETS[tur.type];
  if (!def) return;
  const stats = turretStats(tur.type, tur.lvl);
  const target = nearestGhost(g, pos, def.range);
  const angle = target ? Math.atan2(target.y - 18 - pos.y, target.x - pos.x) : -Math.PI / 2;
  const bob = Math.sin(t * 2 + idx) * 1.2;
  const cd = typeof tur.cd === "number" ? tur.cd : stats.cd;
  const recoil = Math.max(0, Math.min(1, (cd - (stats.cd - 0.12)) / 0.12));

  ctx.save();
  ctx.translate(pos.x, pos.y + bob);

  // 影子
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 20, 40, 13, 0, 0, TAU);
  ctx.fill();

  // 线缆
  ctx.strokeStyle = "rgba(6,8,12,0.82)";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-24, 12);
  ctx.quadraticCurveTo(-40, 24, -32, 34);
  ctx.stroke();
  ctx.strokeStyle = "rgba(92,104,130,0.4)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-24, 10);
  ctx.quadraticCurveTo(-38, 22, -30, 33);
  ctx.stroke();

  // 八边形底座
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const r = i % 2 ? 31 : 34;
    const px2 = Math.cos(a) * r;
    const py2 = Math.sin(a) * r + 8;
    if (i === 0) ctx.moveTo(px2, py2);
    else ctx.lineTo(px2, py2);
  }
  ctx.closePath();
  const base = ctx.createLinearGradient(0, -24, 0, 38);
  base.addColorStop(0, "#313b4f");
  base.addColorStop(0.55, "#222a3a");
  base.addColorStop(1, "#131824");
  ctx.fillStyle = base;
  ctx.fill();
  ctx.strokeStyle = "rgba(150,180,255,0.24)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#2b3547";
  ctx.beginPath();
  ctx.arc(0, 7, 25, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,150,200,0.22)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 螺丝与状态灯
  ctx.fillStyle = "rgba(190,210,245,0.4)";
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU + 0.3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 28, Math.sin(a) * 28 + 8, 1.9, 0, TAU);
    ctx.fill();
  }
  ctx.save();
  ctx.globalAlpha = 0.55 + Math.sin(t * 3 + idx) * 0.2;
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.arc(18, 22, 2.6, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 炮身（后坐与朝向）
  ctx.save();
  ctx.rotate(angle);
  ctx.translate(-recoil * 4.2, 0);

  const bodyGrad = ctx.createLinearGradient(-8, -16, 6, 16);
  bodyGrad.addColorStop(0, "#53617c");
  bodyGrad.addColorStop(0.55, "#39435a");
  bodyGrad.addColorStop(1, "#222938");
  ctx.fillStyle = bodyGrad;
  rr(ctx, -17, -15, 38, 30, 9);
  ctx.fill();
  ctx.strokeStyle = `${def.color}77`;
  ctx.lineWidth = 1.6;
  rr(ctx, -17, -15, 38, 30, 9);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-12, -11);
  ctx.lineTo(16, -11);
  ctx.stroke();

  if (tur.type === "gun") {
    // 弹鼓
    ctx.fillStyle = "#2b3343";
    ctx.beginPath();
    ctx.arc(-13, 13, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,120,0.35)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#c8a85a";
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + t * 0.1;
      ctx.beginPath();
      ctx.arc(-13 + Math.cos(a) * 5, 13 + Math.sin(a) * 5, 1.5, 0, TAU);
      ctx.fill();
    }
    // 弹链
    ctx.strokeStyle = "rgba(150,130,80,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 9);
    ctx.quadraticCurveTo(0, 14, 8, 10);
    ctx.stroke();
    // 双枪管 + 散热套
    for (const dy of [-6, 6]) {
      ctx.fillStyle = "#5d6b86";
      ctx.fillRect(17, dy - 4, 25, 7);
      ctx.fillStyle = "#131a28";
      ctx.fillRect(38, dy - 4, 7, 7);
      ctx.strokeStyle = "rgba(180,210,255,0.18)";
      ctx.lineWidth = 0.8;
      for (let gx = 21; gx < 37; gx += 4) {
        ctx.beginPath();
        ctx.moveTo(gx, dy - 4);
        ctx.lineTo(gx, dy + 3);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(18, dy - 3.6, 23, 1.3);
    }
    // 瞄具
    ctx.fillStyle = "#1b2130";
    ctx.fillRect(-2, -21, 8, 6);
    ctx.fillStyle = def.color;
    ctx.fillRect(0, -20, 3, 2);
    // 枪口焰
    if (recoil > 0.55) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const flash = (recoil - 0.55) / 0.45;
      ctx.globalAlpha = 0.55 + flash * 0.4;
      ctx.fillStyle = "#ffe6a0";
      ctx.beginPath();
      ctx.moveTo(45, 0);
      ctx.lineTo(58 - flash * 4, -9);
      ctx.lineTo(52, 0);
      ctx.lineTo(58 - flash * 4, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.beginPath();
      ctx.arc(46, 0, 3 + flash * 2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  } else if (tur.type === "frost") {
    // 冷媒罐
    const tank = ctx.createLinearGradient(-24, -12, -12, 14);
    tank.addColorStop(0, "#b9ecff");
    tank.addColorStop(0.5, "#5fa8c4");
    tank.addColorStop(1, "#22404e");
    ctx.fillStyle = tank;
    rr(ctx, -25, -11, 13, 24, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(210,245,255,0.5)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillRect(-23, -8, 2, 15);
    // 风扇
    ctx.save();
    ctx.translate(-4, -13);
    ctx.rotate(t * 5);
    ctx.strokeStyle = "rgba(180,230,255,0.45)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos((i / 3) * TAU) * 6, Math.sin((i / 3) * TAU) * 6);
      ctx.stroke();
    }
    ctx.restore();
    // 管路
    ctx.strokeStyle = "rgba(150,225,255,0.6)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, 8);
    ctx.quadraticCurveTo(0, 13, 14, 4);
    ctx.stroke();
    // 喷嘴
    ctx.fillStyle = "#6f8aa0";
    ctx.fillRect(17, -6, 14, 12);
    ctx.fillStyle = "#a9ecff";
    ctx.beginPath();
    ctx.moveTo(31, -6);
    ctx.lineTo(43, -10);
    ctx.lineTo(39, 0);
    ctx.lineTo(43, 10);
    ctx.lineTo(31, 6);
    ctx.closePath();
    ctx.fill();
    // 冰锥
    ctx.fillStyle = "rgba(190,240,255,0.7)";
    for (let i = 0; i < 3; i += 1) {
      const ix = -18 + i * 7;
      ctx.beginPath();
      ctx.moveTo(ix, 12);
      ctx.lineTo(ix + 2, 20 + (i % 2) * 4);
      ctx.lineTo(ix + 4, 12);
      ctx.closePath();
      ctx.fill();
    }
    // 冷雾
    ctx.save();
    ctx.globalAlpha = 0.16 + recoil * 0.2;
    ctx.fillStyle = "#c8f4ff";
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(28 + i * 7, -6 + Math.sin(t * 2 + i) * 4, 8 - i * 2, 4, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (recoil > 0.55) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(176,240,255,0.7)";
      ctx.beginPath();
      ctx.arc(45, 0, 4 + recoil * 3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // 特斯拉线圈：绝缘柱、铜环、顶部球
    ctx.fillStyle = "#2a3245";
    rr(ctx, -14, -12, 26, 24, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(200,170,255,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = i % 2 ? "#3d2f55" : "#cbb6e8";
      ctx.fillRect(12 + i * 4, -8, 2.2, 16);
    }
    ctx.strokeStyle = "#e0cbff";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(24 + i * 5, 0, 4.5 - i * 0.6, 8 - i, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.save();
    ctx.shadowColor = "#c9a9ff";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#efe4ff";
    ctx.beginPath();
    ctx.arc(37, 0, 5.5, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(37, 0, 11, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 电弧
    if (recoil > 0.35) {
      ctx.save();
      ctx.strokeStyle = "rgba(224,203,255,0.9)";
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(40, 0);
        let lx = 40;
        let ly = 0;
        for (let k = 0; k < 4; k += 1) {
          lx += 4 + (k % 2) * 3;
          ly = (Math.sin(t * 22 + i * 2.3 + k) * 7) * (1 - k / 5);
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    // 漂浮火花
    ctx.fillStyle = "rgba(220,200,255,0.7)";
    for (let i = 0; i < 3; i += 1) {
      const a = t * 1.7 + i * 2.1;
      ctx.beginPath();
      ctx.arc(30 + Math.cos(a) * 9, -16 + Math.sin(a) * 4, 1.4, 0, TAU);
      ctx.fill();
    }
  }

  // 核心灯
  ctx.fillStyle = def.color;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore(); // 炮身
  ctx.restore(); // 位置

  // 等级点
  ctx.save();
  for (let i = 0; i < tur.lvl; i += 1) {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(pos.x - 14 + i * 7, pos.y + 46, 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  for (let i = tur.lvl; i < 5; i += 1) {
    ctx.beginPath();
    ctx.arc(pos.x - 14 + i * 7, pos.y + 46, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  if (view && view.hoverSlot === idx) {
    ctx.save();
    ctx.strokeStyle = room.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 40, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

function nearestGhost(g, pos, range) {
  let best = null;
  let bd = range;
  for (const gh of g.ghosts) {
    const d = Math.hypot((gh.rx ?? gh.x) - pos.x, (gh.ry ?? gh.y) - 18 - pos.y);
    if (d < bd) {
      bd = d;
      best = gh;
    }
  }
  return best;
}

function drawDoorHp(ctx, p, room, now) {
  const w = 186;
  const x = room.doorX - w / 2;
  const y = WALL.y + WALL.h + 14;
  const h = 17;
  const ratio = Math.max(0, Math.min(1, p.door.hp / p.door.maxHp));

  ctx.save();
  ctx.fillStyle = "rgba(4,6,14,0.78)";
  rr(ctx, x - 2, y - 2, w + 4, h + 4, 10);
  ctx.fill();

  const col = ratio > 0.5 ? "#4fd6a8" : ratio > 0.22 ? "#ffcf5c" : "#ff5f6d";
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, col);
  grad.addColorStop(1, ratio > 0.22 ? "#b6f6dd" : "#ffa48a");
  ctx.fillStyle = grad;
  rr(ctx, x, y, Math.max(3, w * ratio), h, 7);
  ctx.fill();

  if (p.hurt > 0) {
    ctx.globalAlpha = Math.min(1, p.hurt * 4);
    ctx.fillStyle = "#ffffff";
    rr(ctx, x, y, Math.max(3, w * ratio), h, 7);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  const label = `${Math.ceil(p.door.hp)} / ${p.door.maxHp}`;
  ctx.font = `800 12px ${SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(4,6,14,0.8)";
  ctx.fillText(label, room.doorX + 1, y + h / 2 + 1.5);
  ctx.fillStyle = "rgba(248,252,255,0.97)";
  ctx.fillText(label, room.doorX, y + h / 2 + 0.5);

  if (p.shieldUntil > now) {
    ctx.fillStyle = "#7ee0ff";
    ctx.font = `800 11px ${SANS}`;
    ctx.fillText("铁门护盾", room.doorX, y + h + 13);
  }
  ctx.restore();
}

function drawNamePlate(ctx, g, p, room, me) {
  ctx.save();
  ctx.globalAlpha = p.alive ? 0.95 : 0.42;
  ctx.font = `700 15px ${SANS}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = room.accent;
  ctx.beginPath();
  ctx.arc(room.x + 20, WALL.y + WALL.h + 24, 4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(224,236,255,0.86)";
  const label = p.idx === 0 ? "302" : "304";
  const who = me === undefined || p.idx === me ? "你" : p.name;
  ctx.fillText(`${label} · ${who}`, room.x + 30, WALL.y + WALL.h + 25);
  if (g.mode === "duo") {
    ctx.textAlign = "right";
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = "rgba(200,214,240,0.55)";
    ctx.fillText(`床 Lv${p.bed.lvl}`, room.x + room.w - 24, WALL.y + WALL.h + 25);
  }
  ctx.restore();
}

function drawGhost(ctx, gh, t, g) {
  const kind =
    gh.type === "hulk"
      ? "brute"
      : gh.type === "shade"
        ? "stalker"
        : gh.type === "sadako"
          ? "sadako"
          : gh.type === "bixian"
            ? "bixian"
            : gh.type === "bride"
              ? "bride"
              : "ripper";
  const baseScale = kind === "brute" ? 1.3 : kind === "stalker" ? 1.06 : kind === "bixian" ? 0.86 : kind === "sadako" ? 1 : kind === "bride" ? 1.04 : 1;
  const s = baseScale * (gh.elite ? 1.14 : 1);
  const gx = gh.rx ?? gh.x;
  const gy = gh.ry ?? gh.y;
  const bornAge = g.t - (typeof gh.bornAt === "number" ? gh.bornAt : -99);
  const spawning = bornAge >= 0 && bornAge < 1.1;
  const spawnEase = spawning ? Math.min(1, bornAge / 1.1) : 1;
  const bob = Math.sin(t * 2.1 + gh.bob) * (kind === "stalker" ? 1.6 : 2.2);
  const y = gy + bob;
  const h = 96 * s;
  const w = (kind === "brute" ? 74 : kind === "stalker" ? 40 : kind === "sadako" ? 46 : kind === "bixian" ? 50 : kind === "bride" ? 48 : 52) * s;
  const stunned = g.t < gh.stunUntil;
  const slowed = g.t < gh.slowUntil;
  const attacking = gh.phase === "attack";
  const feast = Boolean(gh.feasting);
  const enraged = Boolean(gh.enraged);
  const lean = gh.lunge > 0 ? Math.sin((gh.lunge / 0.22) * Math.PI) * 9 : 0;
  const walk = gh.phase === "walk" ? Math.sin(t * 7 + gh.bob) : 0;

  const INK = "#0b0d13";
  const PALE = kind === "brute" ? "#9c8773" : "#c9c2ad";
  const PALE_D = kind === "brute" ? "#5c4c40" : "#776e5d";
  const CLOTH = kind === "brute" ? "#14100f" : "#0f1117";
  const RIM = "rgba(240,248,255,0.14)";

  const shape = (pts, close = true) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2, x1, y1);
    }
    if (close) ctx.closePath();
  };

  const limb = (pts, width, color, taper = 0.55) => {
    const n = pts.length - 1;
    for (let pass = 0; pass < 3; pass += 1) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < n; i += 1) {
        const wI = width * (1 - (1 - taper) * (i / Math.max(1, n - 1)));
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        ctx.beginPath();
        if (pass === 2) {
          ctx.moveTo(x0 - 0.9, y0 - 1.1);
          ctx.lineTo(x1 - 0.9, y1 - 1.1);
        } else {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
        }
        ctx.lineWidth = pass === 0 ? wI + 2.4 : pass === 1 ? wI : Math.max(0.8, wI * 0.16);
        ctx.strokeStyle = pass === 0 ? "rgba(2,3,6,0.92)" : pass === 1 ? color : RIM;
        ctx.stroke();
      }
    }
  };

  const claws = (x, y0, dir, len, gap, color, count = 3) => {
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    for (let i = 0; i < count; i += 1) {
      const spread = (i - (count - 1) / 2) * gap;
      ctx.lineWidth = Math.max(1.3, len * 0.17);
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.quadraticCurveTo(x + dir * len * 0.55, y0 + len * 0.35 + spread, x + dir * len * 1.02, y0 + len * 0.92 + spread);
      ctx.stroke();
    }
  };

  const stitches = (x0, y0, x1, y1, count, color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash([2, 2.4]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  let crest = -h * 0.9;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.beginPath();
  ctx.ellipse(gx, gy + 2, w * 0.46, 6.5 * s, 0, 0, TAU);
  ctx.fill();

  ctx.translate(gx, y + lean * 0.55);
  if (spawning) {
    ctx.globalAlpha = 0.08 + 0.92 * spawnEase;
    ctx.translate(0, (1 - spawnEase) * 26);
    ctx.scale(0.8 + spawnEase * 0.2, 0.8 + spawnEase * 0.2);
  }
  if (gh.elite) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,206,110,0.5)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.lineDashOffset = -t * 18;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.74, w * 0.26, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    const ring = ctx.createRadialGradient(0, -h * 0.35, 2, 0, -h * 0.35, w * 0.9);
    ring.addColorStop(0, "rgba(255,190,90,0.1)");
    ring.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(0, -h * 0.35, w * 0.9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (feast) ctx.rotate(0.16);
  else if (attacking) ctx.rotate(0.06);

  if (kind === "ripper") {
    const hip = -h * 0.46;
    const sh = -h * 0.7;

    limb([[-w * 0.13, hip], [-w * 0.3, -h * 0.24], [-w * 0.24, -h * 0.035]], w * 0.1, INK, 0.5);
    limb([[w * 0.13, hip], [w * 0.29, -h * 0.24], [w * 0.25, -h * 0.035]], w * 0.1, INK, 0.5);
    claws(-w * 0.24, -h * 0.045, -1, w * 0.15, w * 0.11, PALE_D);
    claws(w * 0.25, -h * 0.045, 1, w * 0.15, w * 0.11, PALE_D);

    const hem = [];
    for (let i = 0; i <= 8; i += 1) {
      hem.push([-w * 0.34 + (w * 0.68 * i) / 8, -h * 0.2 + (i % 2 ? h * 0.055 : 0)]);
    }
    shape(
      [
        [-w * 0.36, sh + 3],
        [-w * 0.4, -h * 0.52],
        [-w * 0.3, -h * 0.36],
        ...hem,
        [w * 0.3, -h * 0.36],
        [w * 0.4, -h * 0.52],
        [w * 0.36, sh + 3],
        [w * 0.2, sh + h * 0.02],
        [0, sh + h * 0.05],
        [-w * 0.2, sh + h * 0.02],
      ],
    );
    const coat = ctx.createLinearGradient(-w * 0.4, sh, w * 0.4, -h * 0.2);
    coat.addColorStop(0, "#1d2530");
    coat.addColorStop(0.45, CLOTH);
    coat.addColorStop(1, "#04050a");
    ctx.fillStyle = coat;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = "rgba(155,190,235,0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, sh + 4);
    ctx.quadraticCurveTo(-w * 0.4, -h * 0.52, -w * 0.3, -h * 0.36);
    ctx.stroke();

    // 胸口的骨
    ctx.strokeStyle = "rgba(200,206,212,0.18)";
    for (let i = 0; i < 3; i += 1) {
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-w * 0.1, sh + h * 0.06 + i * h * 0.045);
      ctx.quadraticCurveTo(0, sh + h * 0.08 + i * h * 0.045, w * 0.1, sh + h * 0.06 + i * h * 0.045);
      ctx.stroke();
    }

    limb([[-w * 0.32, sh + 2], [-w * 0.46, -h * 0.3], [-w * 0.33, -h * 0.07]], w * 0.085, PALE, 0.45);
    limb([[w * 0.32, sh + 2], [w * 0.45, -h * 0.3], [w * 0.33, -h * 0.07]], w * 0.085, PALE, 0.45);
    claws(-w * 0.33, -h * 0.07, -1, w * 0.19, w * 0.09, PALE_D);
    claws(w * 0.33, -h * 0.07, 1, w * 0.19, w * 0.09, PALE_D);

    const headY = -h * 0.85;
    const rx = w * 0.19;
    const ry = w * 0.25;
    crest = headY - ry * 1.3;

    shape([[0, sh + 4], [-rx * 0.4, headY + ry * 0.7], [rx * 0.4, headY + ry * 0.7]]);
    ctx.fillStyle = PALE_D;
    ctx.fill();

    // 垂到肩头的长发
    ctx.fillStyle = "#0a0c11";
    ctx.beginPath();
    ctx.ellipse(0, headY - ry * 0.06, rx * 1.18, ry * 1.1, 0, 0, TAU);
    ctx.fill();
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 1.1, headY - ry * 0.2);
      ctx.quadraticCurveTo(dir * rx * 1.55, headY + ry * 0.9, dir * rx * 1.06, sh + h * 0.05);
      ctx.lineTo(dir * rx * 0.4, sh + h * 0.03);
      ctx.quadraticCurveTo(dir * rx * 0.8, headY + ry * 0.7, dir * rx * 0.7, headY - ry * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(150,180,220,0.13)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      const dir = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(dir * rx * (0.88 + i * 0.1), headY);
      ctx.quadraticCurveTo(dir * rx * (1.25 + i * 0.1), headY + ry, dir * rx * (0.98 + i * 0.08), sh + h * 0.05);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, headY);
    ctx.rotate(-0.1);
    const face = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, 1, 0, 0, ry * 1.6);
    face.addColorStop(0, "#dcd6c2");
    face.addColorStop(0.6, PALE);
    face.addColorStop(1, PALE_D);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fillStyle = face;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 竖裂到下巴的巨口
    ctx.beginPath();
    ctx.moveTo(rx * 0.04, -ry * 0.3);
    ctx.quadraticCurveTo(rx * 0.78, ry * 0.16, rx * 0.3, ry * 1.0);
    ctx.quadraticCurveTo(-rx * 0.3, ry * 0.52, -rx * 0.24, -ry * 0.26);
    ctx.closePath();
    ctx.fillStyle = "#0a0306";
    ctx.fill();

    ctx.fillStyle = "#efe7d0";
    for (let i = 0; i < 5; i += 1) {
      const p = i / 4;
      const ty = -ry * 0.12 + p * ry * 0.98;
      const hw = rx * (0.06 + p * 0.3);
      const th = rx * 0.14;
      ctx.beginPath();
      ctx.moveTo(-hw - th, ty);
      ctx.lineTo(-hw + th * 0.2, ty + ry * 0.045);
      ctx.lineTo(-hw - th * 0.85, ty + ry * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hw + th, ty + ry * 0.04);
      ctx.lineTo(hw - th * 0.2, ty + ry * 0.085);
      ctx.lineTo(hw + th * 0.85, ty + ry * 0.12);
      ctx.closePath();
      ctx.fill();
    }

    // 眼窝
    ctx.fillStyle = "#04050a";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.44, -ry * 0.44, rx * 0.38, ry * 0.21, 0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(232,246,255,0.8)";
    ctx.beginPath();
    ctx.arc(-rx * 0.5, -ry * 0.46, rx * 0.08, 0, TAU);
    ctx.fill();
    stitches(rx * 0.14, -ry * 0.52, rx * 0.64, -ry * 0.44, 3, "#5d4a3e", 1.1);
    ctx.restore();
  } else if (kind === "stalker") {
    const hip = -h * 0.46;
    const sh = -h * 0.68;

    limb([[-w * 0.1, hip], [-w * 0.36, -h * 0.26 + walk], [-w * 0.17, -h * 0.02]], w * 0.07, "#191c22", 0.4);
    limb([[w * 0.1, hip], [w * 0.34, -h * 0.26 - walk], [w * 0.17, -h * 0.02]], w * 0.07, "#191c22", 0.4);
    claws(-w * 0.17, -h * 0.02, -1, w * 0.1, w * 0.1, "#9d9686", 3);
    claws(w * 0.17, -h * 0.02, 1, w * 0.1, w * 0.1, "#9d9686", 3);

    const hem = [];
    for (let i = 0; i <= 6; i += 1) {
      hem.push([-w * 0.24 + (w * 0.48 * i) / 6, -h * 0.3 + (i % 2 ? h * 0.06 : 0)]);
    }
    shape([
      [-w * 0.29, sh + 2],
      [-w * 0.23, -h * 0.5],
      [-w * 0.2, -h * 0.4],
      ...hem,
      [w * 0.2, -h * 0.4],
      [w * 0.23, -h * 0.5],
      [w * 0.29, sh + 2],
      [w * 0.1, sh + h * 0.03],
      [-w * 0.1, sh + h * 0.03],
    ]);
    const coat = ctx.createLinearGradient(-w * 0.26, sh, w * 0.26, -h * 0.3);
    coat.addColorStop(0, "#1a1f28");
    coat.addColorStop(0.5, CLOTH);
    coat.addColorStop(1, "#030407");
    ctx.fillStyle = coat;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    limb([[0, sh + 2], [w * 0.02, -h * 0.77]], w * 0.055, PALE_D, 0.9);

    limb([[-w * 0.2, sh + 2], [-w * 0.34, -h * 0.46], [-w * 0.24, -h * 0.26]], w * 0.05, "#cfc8b2", 0.4);
    limb([[w * 0.2, sh + 2], [w * 0.34, -h * 0.46], [w * 0.24, -h * 0.26]], w * 0.05, "#cfc8b2", 0.4);
    for (const dir of [-1, 1]) {
      for (let f = 0; f < 3; f += 1) {
        ctx.strokeStyle = "#d3ccb6";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(dir * w * 0.24, -h * 0.26);
        ctx.lineTo(dir * (w * 0.24 + 1) + (f - 1) * w * 0.05, -h * 0.11);
        ctx.stroke();
      }
    }

    const headY = -h * 0.86;
    const rx = w * 0.185;
    const ry = w * 0.31;
    crest = headY - ry;

    ctx.save();
    ctx.translate(0, headY);
    ctx.rotate(0.05 + Math.sin(t * 0.8) * 0.03);
    const mask = ctx.createLinearGradient(-rx, -ry, rx, ry);
    mask.addColorStop(0, "#efe9d9");
    mask.addColorStop(0.55, "#d6cfba");
    mask.addColorStop(1, "#8e8674");
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.quadraticCurveTo(rx * 1.02, -ry * 0.6, rx * 0.86, ry * 0.3);
    ctx.quadraticCurveTo(rx * 0.5, ry * 1.05, 0, ry * 1.02);
    ctx.quadraticCurveTo(-rx * 0.5, ry * 1.05, -rx * 0.86, ry * 0.3);
    ctx.quadraticCurveTo(-rx * 1.02, -ry * 0.6, 0, -ry);
    ctx.fillStyle = mask;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.9)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "#040509";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * rx * 0.34, -ry * 0.18, rx * 0.29, ry * 0.23, dir * 0.14, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(96,12,20,0.6)";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.3, ry * 0.02);
      ctx.quadraticCurveTo(dir * rx * 0.3, ry * 0.44, dir * rx * 0.44, ry * 0.66);
      ctx.quadraticCurveTo(dir * rx * 0.16, ry * 0.44, dir * rx * 0.14, ry * 0.04);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "#06060a";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, ry * 0.14);
    ctx.quadraticCurveTo(rx * 0.08, ry * 0.48, -rx * 0.02, ry * 0.84);
    ctx.stroke();
    stitches(0, -ry * 0.78, rx * 0.05, -ry * 0.4, 2, "rgba(70,58,48,0.7)", 1);
    ctx.restore();
  } else if (kind === "sadako") {
    const sh = -h * 0.64;
    const sway = Math.sin(t * 1.9 + gh.bob) * 2.4;

    // 背后拖到腰下的湿发
    ctx.fillStyle = "#04050a";
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, sh - h * 0.03);
    ctx.quadraticCurveTo(-w * 0.44, -h * 0.48, -w * 0.32, -h * 0.1);
    ctx.quadraticCurveTo(-w * 0.18, -h * 0.03, 0, -h * 0.02);
    ctx.quadraticCurveTo(w * 0.18, -h * 0.03, w * 0.32, -h * 0.1);
    ctx.quadraticCurveTo(w * 0.38, -h * 0.46, w * 0.2, sh - h * 0.03);
    ctx.closePath();
    ctx.fill();
    // 湿发末梢不齐，几缕拖到腰侧
    ctx.strokeStyle = "rgba(3,4,8,0.98)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i += 1) {
      const sx = -w * 0.26 + i * w * 0.13;
      const ex = sx + Math.sin(t * 0.8 + i) * 3;
      ctx.beginPath();
      ctx.moveTo(sx, sh + h * 0.02);
      ctx.quadraticCurveTo(sx - 2, -h * 0.2, ex, -h * (0.08 + (i % 3) * 0.02));
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(150,180,220,0.1)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i += 1) {
      const dir = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(dir * w * (0.18 + i * 0.02), sh);
      ctx.quadraticCurveTo(dir * w * (0.34 + i * 0.01), -h * 0.32, dir * w * (0.24 + i * 0.015), -h * 0.08);
      ctx.stroke();
    }

    // 湿透的白色寿衣
    shape([
      [-w * 0.22, -h * 0.03],
      [-w * 0.3, sh + h * 0.02],
      [-w * 0.24, sh - h * 0.02],
      [-w * 0.08, sh - h * 0.04],
      [w * 0.08, sh - h * 0.04],
      [w * 0.24, sh - h * 0.02],
      [w * 0.28, sh + h * 0.02],
      [w * 0.2, -h * 0.03],
      [0, -h * 0.005],
    ]);
    const robe = ctx.createLinearGradient(-w * 0.3, sh, w * 0.3, 0);
    robe.addColorStop(0, "#bab4a3");
    robe.addColorStop(0.45, "#d9d3c1");
    robe.addColorStop(1, "#8f8a7b");
    ctx.fillStyle = robe;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 湿漉漉的下摆
    ctx.fillStyle = "rgba(22,26,30,0.5)";
    ctx.beginPath();
    ctx.moveTo(-w * 0.22, -h * 0.03);
    ctx.quadraticCurveTo(0, -h * 0.085 + sway * 0.4, w * 0.2, -h * 0.03);
    ctx.quadraticCurveTo(0, -h * 0.005, -w * 0.22, -h * 0.03);
    ctx.fill();
    ctx.strokeStyle = "rgba(230,235,240,0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.18 + i * w * 0.11, sh + h * 0.03);
      ctx.quadraticCurveTo(-w * 0.14 + i * w * 0.1, -h * 0.16, -w * 0.16 + i * w * 0.11, -h * 0.04);
      ctx.stroke();
    }

    // 两条手臂不再左右对称：左臂垂着，右手抬到胸前提着袖口
    // 左袖是一条明显的湿布，袖口垂下来，手从袖里露出
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, sh + h * 0.03);
    ctx.quadraticCurveTo(-w * 0.4, -h * 0.34, -w * 0.36, -h * 0.16);
    ctx.quadraticCurveTo(-w * 0.36, -h * 0.08, -w * 0.3, -h * 0.08);
    ctx.quadraticCurveTo(-w * 0.24, -h * 0.1, -w * 0.24, -h * 0.16);
    ctx.quadraticCurveTo(-w * 0.18, -h * 0.36, -w * 0.1, sh + h * 0.04);
    ctx.closePath();
    ctx.fillStyle = "#8f8a7b";
    ctx.fill();
    ctx.strokeStyle = "rgba(30,34,38,0.85)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = "rgba(236,240,242,0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.17, sh + h * 0.05);
    ctx.quadraticCurveTo(-w * 0.31, -h * 0.3, -w * 0.3, -h * 0.17);
    ctx.stroke();
    // 湿透的袖口
    ctx.fillStyle = "rgba(31,35,40,0.5)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.3, -h * 0.1, w * 0.075, 4.4, -0.18, 0, TAU);
    ctx.fill();
    // 袖口是空的，只往下滴水，反而更像湿透的寿衣
    ctx.strokeStyle = "rgba(150,200,230,0.24)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      const ph = (t * 0.55 + i * 0.28) % 1;
      ctx.globalAlpha = (1 - ph) * 0.7;
      ctx.beginPath();
      ctx.moveTo(-w * (0.28 + i * 0.03), -h * 0.075);
      ctx.lineTo(-w * (0.28 + i * 0.03), -h * (0.02 - ph * 0.08));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    limb([[w * 0.22, sh + h * 0.03], [w * 0.26, -h * 0.44], [w * 0.02, -h * 0.34]], w * 0.072, "#c6c0ae", 0.4);
    ctx.strokeStyle = "rgba(60,62,66,0.25)";
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w * 0.22 - i * 2, sh + h * 0.06);
      ctx.quadraticCurveTo(w * 0.28 - i * 2, -h * 0.38, w * 0.1 - i * 2, -h * 0.33);
      ctx.stroke();
    }
    // 提在胸前的另一只手
    ctx.fillStyle = "#d3cdbb";
    ctx.beginPath();
    ctx.ellipse(w * 0.01, -h * 0.34, 5, 6.8, 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(92,94,92,0.55)";
    ctx.lineWidth = 1;
    for (let f = 0; f < 3; f += 1) {
      ctx.beginPath();
      ctx.moveTo(w * 0.0 + f * 2.2, -h * 0.36);
      ctx.quadraticCurveTo(w * 0.02 + f * 2.2, -h * 0.32, w * 0.0 + f * 2.2, -h * 0.29);
      ctx.stroke();
    }
    // 袖口垂下的湿布角
    ctx.fillStyle = "rgba(198,192,174,0.5)";
    ctx.beginPath();
    ctx.moveTo(w * 0.12, -h * 0.36);
    ctx.quadraticCurveTo(w * 0.16, -h * 0.28, w * 0.1, -h * 0.24);
    ctx.quadraticCurveTo(w * 0.06, -h * 0.31, w * 0.12, -h * 0.36);
    ctx.fill();

    // 头、脸、遮面的头发
    const headY = -h * 0.85;
    const rx = w * 0.22;
    const ry = w * 0.27;
    crest = headY - ry * 1.6;
    // 脸只露一小块，其余压在湿发下面
    const twitch = Math.sin(t * 0.5 + gh.bob) * 0.025;
    ctx.save();
    ctx.translate(0, headY);
    ctx.rotate(twitch);
    ctx.fillStyle = "#c9c3b0";
    ctx.beginPath();
    ctx.ellipse(rx * 0.16, ry * 0.06, rx * 0.68, ry * 0.82, 0.08, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.85)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 露出来的鼻梁和嘴，只有一半在发缝里
    ctx.strokeStyle = "rgba(84,68,60,0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.42, ry * 0.16);
    ctx.quadraticCurveTo(-rx * 0.5, ry * 0.32, -rx * 0.38, ry * 0.4);
    ctx.stroke();
    ctx.strokeStyle = "rgba(78,26,30,0.7)";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.5, ry * 0.56);
    ctx.quadraticCurveTo(-rx * 0.3, ry * 0.62, -rx * 0.12, ry * 0.55);
    ctx.stroke();

    // 后层头发：只在头部形成体量，下面交给一缕缕湿发
    ctx.fillStyle = "#04050a";
    ctx.beginPath();
    ctx.moveTo(-rx * 1.04, -ry * 0.35);
    ctx.quadraticCurveTo(-rx * 0.96, -ry * 1.32, 0, -ry * 1.28);
    ctx.quadraticCurveTo(rx * 1.0, -ry * 1.24, rx * 1.04, -ry * 0.28);
    ctx.quadraticCurveTo(rx * 0.92, ry * 0.1, rx * 0.58, ry * 0.34);
    ctx.quadraticCurveTo(0, ry * 0.16, -rx * 0.58, ry * 0.34);
    ctx.quadraticCurveTo(-rx * 0.92, ry * 0.1, -rx * 1.04, -ry * 0.35);
    ctx.closePath();
    ctx.fill();

    // 二十几缕湿发，长度、粗细、弯曲都不一样，发尾拖到胸口
    for (let i = 0; i < 24; i += 1) {
      const sd = i * 1.37 + gh.bob;
      const sx = -rx * 1.0 + (i / 23) * rx * 2.0 + Math.sin(sd * 1.9) * rx * 0.1;
      const len = ry * (0.45 + (Math.sin(sd * 0.8) + 1) * 0.62);
      const wdt = 1 + (Math.sin(sd * 1.4) + 1) * 1.9;
      const bend = sway * 0.7 + Math.sin(t * 1.2 + i) * 1.8;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(12,14,20,0.95)" : "rgba(3,4,8,0.97)";
      ctx.lineWidth = wdt;
      ctx.beginPath();
      ctx.moveTo(sx, -ry * (0.55 + (i % 4) * 0.08));
      ctx.quadraticCurveTo(sx + bend * 0.6 + Math.sin(sd) * 3, len * 0.25, sx + bend, len);
      ctx.stroke();
      if (i % 5 === 0) {
        ctx.fillStyle = "rgba(3,4,8,0.97)";
        ctx.beginPath();
        ctx.ellipse(sx + bend, len + 1.6, wdt * 0.7, 2.8, 0.3, 0, TAU);
        ctx.fill();
      }
    }
    // 几缕更短的碎发横在额前
    for (let i = 0; i < 5; i += 1) {
      const sx = -rx * 0.9 + i * rx * 0.36;
      ctx.strokeStyle = "rgba(2,3,7,0.98)";
      ctx.lineWidth = 1.2 + (i % 3) * 0.5;
      ctx.beginPath();
      ctx.moveTo(sx, -ry * 0.92);
      ctx.quadraticCurveTo(sx + 4 + sway * 0.3, -ry * 0.3, sx - 2 + sway, ry * (0.18 + (i % 3) * 0.14));
      ctx.stroke();
    }
    // 两侧的湿发往下收成尖，不再是一块方帘子
    ctx.fillStyle = "rgba(3,4,8,0.96)";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.92, -ry * 0.55);
      ctx.quadraticCurveTo(dir * rx * 1.24 + sway, ry * 0.02, dir * rx * 1.02 + sway, ry * 0.52);
      ctx.quadraticCurveTo(dir * rx * 0.76, ry * 0.62, dir * rx * 0.6 + sway, ry * 0.92);
      ctx.quadraticCurveTo(dir * rx * 0.48, ry * 0.6, dir * rx * 0.58, ry * 0.2);
      ctx.quadraticCurveTo(dir * rx * 0.62, -ry * 0.2, dir * rx * 0.7, -ry * 0.5);
      ctx.closePath();
      ctx.fill();
      // 尖梢再拖出几缕
      ctx.strokeStyle = "rgba(3,4,8,0.96)";
      for (let i = 0; i < 3; i += 1) {
        const sx = dir * rx * (0.6 + i * 0.13);
        ctx.lineWidth = 1.4 + (i % 2);
        ctx.beginPath();
        ctx.moveTo(sx, ry * 0.3);
        ctx.quadraticCurveTo(sx + dir * 3, ry * 0.72, sx + dir * (1 + i), ry * (0.95 + i * 0.12));
        ctx.stroke();
      }
    }

    // 湿发上的冷光
    ctx.strokeStyle = "rgba(120,150,185,0.16)";
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 4; i += 1) {
      const hx = -rx * 0.7 + i * rx * 0.42;
      ctx.beginPath();
      ctx.moveTo(hx, -ry * 0.8);
      ctx.quadraticCurveTo(hx + sway * 0.5, ry * 0.1, hx + sway, ry * 0.75);
      ctx.stroke();
    }

    // 发缝里露出来的一只眼
    ctx.fillStyle = "rgba(234,242,252,0.82)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.5, -ry * 0.02, rx * 0.14, ry * 0.08, -0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#08090e";
    ctx.beginPath();
    ctx.arc(-rx * 0.54, -ry * 0.01, rx * 0.045, 0, TAU);
    ctx.fill();
    // 眼下的湿痕，像一直在流泪
    ctx.strokeStyle = "rgba(88,116,134,0.4)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.54, ry * 0.1);
    ctx.quadraticCurveTo(-rx * 0.6, ry * 0.34, -rx * 0.55, ry * 0.56);
    ctx.stroke();
    ctx.strokeStyle = "rgba(120,150,185,0.3)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.58, ry * 0.08);
    ctx.quadraticCurveTo(-rx * 0.6, ry * 0.3, -rx * 0.66, ry * 0.44);
    ctx.stroke();
    // 两缕碎发压在眼睛上，眼睛里那点光像从发缝里透出来
    ctx.strokeStyle = "rgba(3,4,8,0.96)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.84, -ry * 0.7);
    ctx.quadraticCurveTo(-rx * 0.7, -ry * 0.1, -rx * 0.5, ry * 0.2);
    ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.62, -ry * 0.72);
    ctx.quadraticCurveTo(-rx * 0.56, ry * 0.02, -rx * 0.4, ry * 0.24);
    ctx.stroke();
    ctx.restore();

    // 脚下积水、裂纹般的涟漪和冷雾
    ctx.save();
    const puddle = ctx.createRadialGradient(0, 2, 2, 0, 2, w * 0.8);
    puddle.addColorStop(0, "rgba(54,92,110,0.4)");
    puddle.addColorStop(0.6, "rgba(26,44,58,0.28)");
    puddle.addColorStop(1, "rgba(10,16,24,0)");
    ctx.fillStyle = puddle;
    ctx.beginPath();
    ctx.ellipse(0, 3, w * 0.72, w * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(130,190,220,0.2)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      const ph = (t * 0.32 + i * 0.34) % 1;
      ctx.globalAlpha = (1 - ph) * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, 3, w * (0.2 + ph * 0.5), w * (0.05 + ph * 0.14), 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(176,214,232,0.06)";
    for (let i = 0; i < 3; i += 1) {
      const ph = (t * 0.5 + i * 0.33) % 1;
      ctx.beginPath();
      ctx.ellipse(Math.sin(t + i) * w * 0.3, -ph * h * 0.2, w * 0.18, h * 0.04, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 电视雪花般的横向干扰
    if (Math.sin(t * 8.7 + gh.bob) > 0.55) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = "#bfe8ff";
      for (let i = 0; i < 3; i += 1) {
        const ly = -h * 0.8 + i * h * 0.28 + Math.sin(t * 20 + i) * 3;
        ctx.fillRect(-w * 0.55, ly, w * 1.1, 1 + (i % 2));
      }
      ctx.restore();
    }

    // 滴水
    ctx.fillStyle = "rgba(160,205,230,0.55)";
    for (let i = 0; i < 4; i += 1) {
      const ph = (t * 0.9 + i * 0.27) % 1;
      const dx = -w * 0.3 + i * w * 0.19;
      ctx.beginPath();
      ctx.ellipse(dx + sway * 0.3, headY + ry * 0.9 + ph * h * 0.45, 1.2, 3 + ph * 2, 0, 0, TAU);
      ctx.fill();
    }
  } else if (kind === "bixian") {
    ctx.save();
    const float = -h * 0.07 + Math.sin(t * 1.7 + gh.bob) * 2.2;
    ctx.translate(0, float);
    const sh = -h * 0.63;
    const hem = -h * 0.18;

    // 漂浮的下摆
    shape([
      [-w * 0.26, hem + h * 0.02],
      [-w * 0.28, sh + h * 0.03],
      [-w * 0.18, sh - h * 0.02],
      [0, sh - h * 0.035],
      [w * 0.18, sh - h * 0.02],
      [w * 0.28, sh + h * 0.03],
      [w * 0.24, hem + h * 0.04],
      [w * 0.12, hem - h * 0.02],
      [0, hem + h * 0.01],
      [-w * 0.12, hem - h * 0.01],
    ]);
    const robe = ctx.createLinearGradient(-w * 0.3, sh, w * 0.3, hem);
    robe.addColorStop(0, "#283044");
    robe.addColorStop(0.55, "#161c2b");
    robe.addColorStop(1, "#070a12");
    ctx.fillStyle = robe;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 白领与领结
    ctx.fillStyle = "#d8d3c4";
    ctx.beginPath();
    ctx.moveTo(-w * 0.12, sh - h * 0.02);
    ctx.lineTo(0, sh + h * 0.05);
    ctx.lineTo(w * 0.12, sh - h * 0.02);
    ctx.lineTo(0, sh + h * 0.01);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#6d2430";
    ctx.beginPath();
    ctx.moveTo(0, sh + h * 0.02);
    ctx.lineTo(-w * 0.035, sh + h * 0.06);
    ctx.lineTo(w * 0.035, sh + h * 0.06);
    ctx.closePath();
    ctx.fill();

    // 宽袖
    const sleeve = ctx.createLinearGradient(-w * 0.3, sh, -w * 0.1, -h * 0.34);
    sleeve.addColorStop(0, "#2a3248");
    sleeve.addColorStop(1, "#0c101a");
    ctx.fillStyle = sleeve;
    ctx.beginPath();
    ctx.moveTo(-w * 0.22, sh + h * 0.02);
    ctx.quadraticCurveTo(-w * 0.42, -h * 0.4, -w * 0.3, -h * 0.3);
    ctx.quadraticCurveTo(-w * 0.16, -h * 0.38, -w * 0.12, sh + h * 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.22, sh + h * 0.02);
    ctx.quadraticCurveTo(w * 0.4, -h * 0.4, w * 0.28, -h * 0.31);
    ctx.quadraticCurveTo(w * 0.16, -h * 0.38, w * 0.12, sh + h * 0.03);
    ctx.closePath();
    ctx.fill();

    // 合握在袖口里的手和一支毛笔
    ctx.fillStyle = "#d5cbb6";
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.31, 7, 5, 0.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(6,6,10,0.9)";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-3, -h * 0.32);
    ctx.lineTo(w * 0.32, -h * 0.52);
    ctx.stroke();
    ctx.strokeStyle = "rgba(200,190,168,0.85)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.3, -h * 0.52);
    ctx.lineTo(w * 0.4, -h * 0.57);
    ctx.stroke();
    ctx.fillStyle = "#06070c";
    ctx.beginPath();
    ctx.moveTo(w * 0.4, -h * 0.57);
    ctx.lineTo(w * 0.44, -h * 0.6);
    ctx.lineTo(w * 0.41, -h * 0.53);
    ctx.closePath();
    ctx.fill();
    // 墨滴
    ctx.fillStyle = "rgba(20,22,34,0.8)";
    for (let i = 0; i < 3; i += 1) {
      const ph = (t * 0.7 + i * 0.4) % 1;
      ctx.beginPath();
      ctx.arc(w * (0.42 - i * 0.02), -h * 0.52 + ph * h * 0.35, 1.2 + ph, 0, TAU);
      ctx.fill();
    }

    // 头、黑发与贴在脸上的纸符
    const headY = -h * 0.82;
    const rx = w * 0.2;
    const ry = w * 0.24;
    crest = headY - ry * 1.7 + float;
    ctx.fillStyle = "#d6ccb5";
    ctx.beginPath();
    ctx.ellipse(0, headY, rx * 0.9, ry * 0.95, 0.04, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(3,4,8,0.9)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 齐颈黑发，只压住额头，不再把整张脸涂黑
    ctx.fillStyle = "#080a10";
    ctx.beginPath();
    ctx.moveTo(-rx * 1.04, headY - ry * 0.18);
    ctx.quadraticCurveTo(-rx * 1.12, headY - ry * 1.28, 0, headY - ry * 1.3);
    ctx.quadraticCurveTo(rx * 1.1, headY - ry * 1.24, rx * 1.04, headY - ry * 0.1);
    ctx.quadraticCurveTo(rx * 0.92, headY - ry * 0.5, rx * 0.7, headY - ry * 0.42);
    ctx.quadraticCurveTo(rx * 0.38, headY - ry * 0.74, 0, headY - ry * 0.7);
    ctx.quadraticCurveTo(-rx * 0.46, headY - ry * 0.72, -rx * 0.7, headY - ry * 0.4);
    ctx.quadraticCurveTo(-rx * 0.92, headY - ry * 0.48, -rx * 1.04, headY - ry * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.9)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 两侧垂下的短发
    for (const dir of [-1, 1]) {
      ctx.fillStyle = "#080a10";
      ctx.beginPath();
      ctx.moveTo(dir * rx * 1.0, headY - ry * 0.3);
      ctx.quadraticCurveTo(dir * rx * 1.1, headY + ry * 0.45, dir * rx * 0.82, headY + ry * 0.7);
      ctx.quadraticCurveTo(dir * rx * 0.86, headY + ry * 0.2, dir * rx * 0.74, headY - ry * 0.15);
      ctx.closePath();
      ctx.fill();
    }

    // 右眼：空的眼窝和一点反光
    ctx.fillStyle = "rgba(8,8,14,0.9)";
    ctx.beginPath();
    ctx.ellipse(rx * 0.36, headY - ry * 0.02, rx * 0.17, ry * 0.12, 0.08, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(228,238,248,0.6)";
    ctx.beginPath();
    ctx.arc(rx * 0.4, headY - ry * 0.04, 1, 0, TAU);
    ctx.fill();
    // 鼻梁与闭着的嘴
    ctx.strokeStyle = "rgba(80,66,58,0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx * 0.06, headY + ry * 0.2);
    ctx.quadraticCurveTo(rx * 0.1, headY + ry * 0.32, rx * 0.02, headY + ry * 0.38);
    ctx.stroke();
    ctx.strokeStyle = "rgba(64,30,34,0.65)";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.18, headY + ry * 0.56);
    ctx.quadraticCurveTo(0, headY + ry * 0.6, rx * 0.2, headY + ry * 0.55);
    ctx.stroke();

    // 贴在左眼和额前的黄纸符
    ctx.save();
    ctx.translate(-rx * 0.36, headY - ry * 0.48);
    ctx.rotate(-0.13 + Math.sin(t * 1.3 + gh.bob) * 0.02);
    const charmW = rx * 0.34;
    const charmH = ry * 1.15;
    ctx.fillStyle = "#e2d4ac";
    ctx.fillRect(-charmW / 2, 0, charmW, charmH);
    ctx.strokeStyle = "rgba(104,48,34,0.8)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-charmW / 2, 0, charmW, charmH);
    ctx.strokeStyle = "rgba(142,30,34,0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, charmH * 0.1);
    ctx.lineTo(0, charmH * 0.9);
    ctx.moveTo(-charmW * 0.28, charmH * 0.24);
    ctx.lineTo(charmW * 0.28, charmH * 0.24);
    ctx.moveTo(-charmW * 0.22, charmH * 0.42);
    ctx.lineTo(charmW * 0.22, charmH * 0.42);
    ctx.moveTo(-charmW * 0.18, charmH * 0.6);
    ctx.quadraticCurveTo(0, charmH * 0.72, charmW * 0.18, charmH * 0.6);
    ctx.stroke();
    ctx.fillStyle = "rgba(142,30,34,0.85)";
    ctx.beginPath();
    ctx.arc(0, charmH * 0.76, charmW * 0.12, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 绕着身体飘的纸片
    for (let i = 0; i < 3; i += 1) {
      const a = t * 0.9 + i * 2.1;
      const ox = Math.cos(a) * w * 0.62;
      const oy = -h * 0.42 + Math.sin(a * 1.3) * h * 0.16;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(Math.sin(a) * 0.5);
      ctx.fillStyle = `rgba(226,216,190,${0.5 + i * 0.1})`;
      ctx.fillRect(-5, -8, 10, 16);
      ctx.strokeStyle = "rgba(120,30,32,0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2.5, -5);
      ctx.lineTo(2.5, -1);
      ctx.lineTo(-2.5, 3);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (kind === "bride") {
    const sh = -h * 0.66;
    const hem = -h * 0.035;
    const rage = enraged ? 1 : 0;

    // 脚边的红雾和小灯笼
    ctx.save();
    const brideGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.85);
    brideGlow.addColorStop(0, `rgba(176,26,46,${0.1 + rage * 0.07})`);
    brideGlow.addColorStop(1, "rgba(176,26,46,0)");
    ctx.fillStyle = brideGlow;
    ctx.beginPath();
    ctx.ellipse(0, 2, w * 0.78, w * 0.24, 0, 0, TAU);
    ctx.fill();
    const lx = -w * 0.9 + Math.sin(t * 1.15 + gh.bob) * 3;
    const ly = -h * 0.56 + Math.sin(t * 1.7 + gh.bob) * 3;
    ctx.strokeStyle = "rgba(60,10,16,0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 34);
    ctx.quadraticCurveTo(lx + 2, ly - 22, lx, ly - 12);
    ctx.stroke();
    // 灯笼：上下金箍和中间的暗红纸罩
    ctx.save();
    ctx.shadowColor = "#ff5a4a";
    ctx.shadowBlur = 14;
    const lantern = ctx.createLinearGradient(lx - 7, ly, lx + 7, ly);
    lantern.addColorStop(0, "rgba(104,12,24,0.95)");
    lantern.addColorStop(0.5, "rgba(196,42,52,0.95)");
    lantern.addColorStop(1, "rgba(92,9,20,0.95)");
    ctx.fillStyle = lantern;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 7, 9, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(20,4,8,0.8)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 7, 9, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,191,106,0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(lx - 7, ly - 6);
    ctx.lineTo(lx + 7, ly - 6);
    ctx.moveTo(lx - 6, ly + 7);
    ctx.lineTo(lx + 6, ly + 7);
    ctx.stroke();
    // 灯笼骨架
    ctx.strokeStyle = "rgba(232,191,106,0.35)";
    ctx.lineWidth = 0.8;
    for (const k of [-0.45, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(lx + k * 6, ly - 8);
      ctx.quadraticCurveTo(lx + k * 8, ly, lx + k * 6, ly + 8);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,214,140,0.8)";
    ctx.beginPath();
    ctx.arc(lx, ly + 1, 2.1, 0, TAU);
    ctx.fill();
    // 灯笼下的金穗
    ctx.strokeStyle = "rgba(232,191,106,0.65)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(lx - 2 + i * 2, ly + 9);
      ctx.quadraticCurveTo(lx - 3 + i * 2, ly + 15, lx - 1 + i * 2, ly + 20);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(176,32,46,0.8)";
    ctx.beginPath();
    ctx.arc(lx, ly + 9, 1.4, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 红嫁衣的长裙
    shape([
      [-w * 0.3, hem],
      [-w * 0.34, sh + h * 0.1],
      [-w * 0.24, sh - h * 0.01],
      [-w * 0.08, sh - h * 0.04],
      [w * 0.08, sh - h * 0.04],
      [w * 0.24, sh - h * 0.01],
      [w * 0.34, sh + h * 0.1],
      [w * 0.3, hem],
      [w * 0.12, hem - h * 0.015],
      [0, hem + h * 0.005],
      [-w * 0.12, hem - h * 0.012],
    ]);
    const dress = ctx.createLinearGradient(-w * 0.3, sh, w * 0.3, hem);
    dress.addColorStop(0, "#6d1420");
    dress.addColorStop(0.5, "#a52734");
    dress.addColorStop(1, "#4a0d16");
    ctx.fillStyle = dress;
    ctx.fill();
    ctx.strokeStyle = "rgba(4,2,4,0.95)";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 裙摆金线
    ctx.strokeStyle = "rgba(232,191,106,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, hem - h * 0.03);
    ctx.quadraticCurveTo(0, hem - h * 0.07, w * 0.28, hem - h * 0.03);
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,191,106,0.25)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i += 1) {
      const fx = -w * 0.22 + i * w * 0.14;
      ctx.beginPath();
      ctx.moveTo(fx, sh + h * 0.06);
      ctx.quadraticCurveTo(fx + 4, hem - h * 0.08, fx - 2, hem - h * 0.01);
      ctx.stroke();
    }

    // 腰带
    ctx.fillStyle = "#3a0b12";
    ctx.fillRect(-w * 0.2, sh + h * 0.08, w * 0.4, h * 0.05);
    ctx.strokeStyle = "rgba(232,191,106,0.5)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-w * 0.2, sh + h * 0.08, w * 0.4, h * 0.05);

    // 宽袖
    ctx.fillStyle = "#8c1d2a";
    ctx.beginPath();
    ctx.moveTo(-w * 0.22, sh + h * 0.01);
    ctx.quadraticCurveTo(-w * 0.46, -h * 0.4, -w * 0.32, -h * 0.28);
    ctx.quadraticCurveTo(-w * 0.17, -h * 0.35, -w * 0.12, sh + h * 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(232,191,106,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.22, sh + h * 0.01);
    if (attacking) {
      ctx.quadraticCurveTo(w * 0.5, -h * 0.42, w * 0.62, -h * 0.34);
      ctx.quadraticCurveTo(w * 0.34, -h * 0.3, w * 0.12, sh + h * 0.03);
    } else {
      ctx.quadraticCurveTo(w * 0.42, -h * 0.38, w * 0.28, -h * 0.29);
      ctx.quadraticCurveTo(w * 0.16, -h * 0.35, w * 0.12, sh + h * 0.03);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(232,191,106,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 垂在袖口的手：指节、长指甲和一枚金戒
    for (const dir of [-1, 1]) {
      const hx = dir * w * 0.27;
      const hy = -h * 0.27;
      ctx.fillStyle = "#d9c4b0";
      ctx.beginPath();
      ctx.ellipse(hx, hy, 4.4, 5.8, dir * 0.15, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(74,16,24,0.55)";
      ctx.lineWidth = 1;
      for (let f = 0; f < 4; f += 1) {
        const fx = hx + (f - 1.5) * 1.5;
        const fy = hy + 4.4 + (f % 2) * 0.9;
        ctx.beginPath();
        ctx.moveTo(fx, hy + 1.8);
        ctx.quadraticCurveTo(fx + dir * 0.9, fy, fx + dir * 0.4, fy + 3.4);
        ctx.stroke();
        ctx.fillStyle = "rgba(176,32,46,0.7)";
        ctx.beginPath();
        ctx.arc(fx + dir * 0.4, fy + 3.4, 0.55, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#d9c4b0";
      }
      ctx.fillStyle = "rgba(232,191,106,0.7)";
      ctx.beginPath();
      ctx.arc(hx + dir * 1.4, hy + 2.2, 0.9, 0, TAU);
      ctx.fill();
    }

    // 头、红盖头、凤冠
    const headY = -h * 0.85;
    const rx = w * 0.2;
    const ry = w * 0.23;
    crest = headY - ry * 1.9;
    const tilt = Math.sin(t * 0.75 + gh.bob) * 0.03 + (attacking ? 0.05 : 0);
    const flutter = Math.sin(t * 2.2 + gh.bob) * 1.4;

    ctx.save();
    ctx.translate(0, headY);
    ctx.rotate(tilt);

    // 盖头下的头骨只有体积，脸被不透明红布完全盖住
    ctx.fillStyle = "#d9c5b5";
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.92, ry * 0.96, 0, 0, TAU);
    ctx.fill();

    // 不透明红盖头：厚布盖到肩上，只露金冠，不露脸
    const veilGrad = ctx.createLinearGradient(0, -ry * 1.5, 0, ry * 1.5);
    veilGrad.addColorStop(0, "#b32437");
    veilGrad.addColorStop(0.42, "#8e1828");
    veilGrad.addColorStop(0.8, "#6d1020");
    veilGrad.addColorStop(1, "#4e0a14");
    ctx.fillStyle = veilGrad;
    ctx.beginPath();
    ctx.moveTo(-rx * 1.1, -ry * 0.5);
    ctx.quadraticCurveTo(-rx * 1.02, -ry * 1.55, 0, -ry * 1.45);
    ctx.quadraticCurveTo(rx * 1.02, -ry * 1.55, rx * 1.12, -ry * 0.5);
    ctx.quadraticCurveTo(rx * 1.28, ry * 0.3, rx * 1.12, ry * 1.08);
    ctx.quadraticCurveTo(rx * 0.86, ry * 1.02 + flutter, rx * 0.56, ry * 1.24 + flutter * 0.6);
    ctx.quadraticCurveTo(rx * 0.26, ry * 1.1, 0, ry * 1.28 + flutter);
    ctx.quadraticCurveTo(-rx * 0.28, ry * 1.12, -rx * 0.58, ry * 1.25 - flutter * 0.6);
    ctx.quadraticCurveTo(-rx * 0.88, ry * 1.04, -rx * 1.12, ry * 1.06);
    ctx.quadraticCurveTo(-rx * 1.28, ry * 0.28, -rx * 1.1, -ry * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(4,2,4,0.9)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 冠下压出的横向深影，只有布的重量，没有脸的轮廓
    ctx.fillStyle = "rgba(28,3,8,0.36)";
    ctx.beginPath();
    ctx.moveTo(-rx * 1.0, -ry * 0.68);
    ctx.quadraticCurveTo(0, -ry * 0.44, rx * 1.02, -ry * 0.68);
    ctx.quadraticCurveTo(rx * 0.92, -ry * 0.4, 0, -ry * 0.24);
    ctx.quadraticCurveTo(-rx * 0.92, -ry * 0.4, -rx * 1.0, -ry * 0.68);
    ctx.fill();
    // 布下的头部起伏：只有明暗，没有眼睛和嘴
    ctx.fillStyle = "rgba(36,2,7,0.2)";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * rx * 0.56, ry * 0.18, rx * 0.26, ry * 0.66, dir * 0.14, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(28,1,5,0.16)";
    ctx.beginPath();
    ctx.ellipse(0, ry * 1.02, rx * 0.5, ry * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(234,150,140,0.14)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -ry * 0.62);
    ctx.quadraticCurveTo(-rx * 0.12, ry * 0.1, 0, ry * 0.7);
    ctx.stroke();
    ctx.strokeStyle = "rgba(28,1,5,0.2)";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.74, -ry * 0.3);
    ctx.quadraticCurveTo(-rx * 0.5, ry * 0.5, -rx * 0.58, ry * 1.05);
    ctx.moveTo(rx * 0.76, -ry * 0.26);
    ctx.quadraticCurveTo(rx * 0.54, ry * 0.55, rx * 0.62, ry * 1.02);
    ctx.stroke();

    // 布料褶皱：全是不对称的竖向折痕
    for (let i = 0; i < 7; i += 1) {
      const fx = -rx * 0.9 + i * rx * 0.3;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(42,3,9,0.42)" : i % 3 === 1 ? "rgba(32,2,7,0.3)" : "rgba(196,92,96,0.1)";
      ctx.lineWidth = 1.2 + (i % 3) * 0.4;
      ctx.beginPath();
      ctx.moveTo(fx, -ry * 0.9);
      ctx.quadraticCurveTo(fx + flutter * 0.5, ry * 0.2, fx + flutter * 0.9 + (i % 2 ? 2 : -2), ry * 1.08 + flutter * 0.5);
      ctx.stroke();
    }
    // 侧边的金线凤羽，不放在脸部中央
    ctx.strokeStyle = "rgba(232,191,106,0.4)";
    ctx.lineWidth = 1.3;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.78, -ry * 0.5);
      ctx.quadraticCurveTo(dir * rx * 1.02, ry * 0.06, dir * rx * 0.86, ry * 0.62);
      ctx.quadraticCurveTo(dir * rx * 0.78, ry * 0.84, dir * rx * 0.9, ry * 1.0);
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * (0.8 + i * 0.04), ry * (0.05 + i * 0.22));
        ctx.quadraticCurveTo(dir * rx * (0.9 + i * 0.03), ry * (0.13 + i * 0.22), dir * rx * (0.84 + i * 0.04), ry * (0.24 + i * 0.22));
        ctx.stroke();
      }
    }
    // 下摆双金边
    ctx.strokeStyle = "rgba(232,191,106,0.5)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-rx * 1.06, ry * 1.02 - flutter * 0.3);
    ctx.quadraticCurveTo(-rx * 0.3, ry * 1.24 + flutter, 0, ry * 1.18 + flutter * 0.7);
    ctx.quadraticCurveTo(rx * 0.4, ry * 1.12 + flutter, rx * 1.04, ry * 1.0 + flutter * 0.4);
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,191,106,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rx * 1.04, ry * 0.96 - flutter * 0.3);
    ctx.quadraticCurveTo(-rx * 0.3, ry * 1.16 + flutter, 0, ry * 1.1 + flutter * 0.7);
    ctx.quadraticCurveTo(rx * 0.4, ry * 1.05 + flutter, rx * 1.0, ry * 0.94 + flutter * 0.4);
    ctx.stroke();

    // 凤冠与金钗：明确立在盖头顶上
    ctx.strokeStyle = "#e6bf6a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-rx * 1.02, -ry * 0.92);
    ctx.quadraticCurveTo(0, -ry * 1.18, rx * 1.02, -ry * 0.92);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const a = -1.85 + i * 0.42;
      const sx0 = Math.cos(a) * rx * 0.78;
      const sy0 = -ry * 1.0 + Math.sin(a) * ry * 0.24;
      const sx1 = Math.cos(a) * rx * 0.96;
      const sy1 = -ry * 1.5 + Math.sin(a) * ry * 0.2;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(sx1 - rx * 0.04, sy1 + ry * 0.16, sx1, sy1);
      ctx.stroke();
      ctx.fillStyle = "#d8a84e";
      ctx.beginPath();
      ctx.arc(sx1, sy1, 2.2, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(232,191,106,0.65)";
    ctx.lineWidth = 1.6;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.98, -ry * 0.92);
      ctx.quadraticCurveTo(dir * rx * 1.28, -ry * 1.18, dir * rx * 1.16, -ry * 1.46);
      ctx.quadraticCurveTo(dir * rx * 1.06, -ry * 1.2, dir * rx * 1.1, -ry * 0.9);
      ctx.stroke();
    }
    // 两侧垂下的金流苏
    ctx.strokeStyle = "rgba(230,191,106,0.55)";
    ctx.lineWidth = 1;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * (0.85 + i * 0.05), -ry * 0.8);
        ctx.quadraticCurveTo(dir * rx * (0.95 + i * 0.04), -ry * 0.2, dir * rx * (0.82 + i * 0.05), ry * (0.2 + i * 0.1));
        ctx.stroke();
      }
    }

    // 发狂时，布下只透出一片 diffuse 的红光，不画眼睛
    if (enraged) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.shadowColor = "#ff2f4a";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "rgba(255,52,74,0.16)";
      ctx.beginPath();
      ctx.ellipse(-rx * 0.36, ry * 0.66, rx * 0.5, ry * 0.3, 0.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,60,80,0.9)";
      for (let i = 0; i < 4; i += 1) {
        const ex = -rx * 0.7 + i * rx * 0.4;
        const ey = ry * (0.94 + (i % 2) * 0.1) + Math.sin(t * 6 + i) * 1.4;
        ctx.beginPath();
        ctx.arc(ex, ey, 0.9 + (i % 2) * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // 周围飘的纸钱和红花瓣
    ctx.save();
    for (let i = 0; i < 7; i += 1) {
      const a = t * 0.55 + i * 0.9;
      const px = Math.cos(a) * w * 0.78;
      const py = -h * 0.48 + Math.sin(a * 1.35) * h * 0.3;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a * 1.4);
      ctx.fillStyle = i % 2 ? "rgba(196,58,70,0.55)" : "rgba(224,200,150,0.5)";
      ctx.beginPath();
      ctx.moveTo(0, -3.2);
      ctx.quadraticCurveTo(3.2, 0, 0, 3.2);
      ctx.quadraticCurveTo(-3.2, 0, 0, -3.2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 绣花鞋
    ctx.fillStyle = "#6d1420";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * w * 0.12, hem + 2, 8, 3.6, dir * 0.08, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(232,191,106,0.4)";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  } else {
    const hip = -h * 0.4;
    const sh = -h * 0.68;

    limb([[-w * 0.22, hip], [-w * 0.32, -h * 0.2 + walk * 0.6], [-w * 0.3, -h * 0.02]], w * 0.16, "#1a1614", 0.45);
    limb([[w * 0.22, hip], [w * 0.32, -h * 0.2 - walk * 0.6], [w * 0.3, -h * 0.02]], w * 0.16, "#1a1614", 0.45);
    ctx.fillStyle = "#0d0a09";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * w * 0.3, -h * 0.01, w * 0.12, 4.5, 0, 0, TAU);
      ctx.fill();
    }

    shape([
      [-w * 0.36, hip + 4],
      [-w * 0.5, sh + h * 0.05],
      [-w * 0.52, sh - h * 0.01],
      [-w * 0.3, sh - h * 0.035],
      [0, sh - h * 0.05],
      [w * 0.3, sh - h * 0.035],
      [w * 0.52, sh - h * 0.01],
      [w * 0.5, sh + h * 0.05],
      [w * 0.36, hip + 4],
      [0, hip + h * 0.02],
    ]);
    const bulk = ctx.createLinearGradient(-w * 0.5, sh, w * 0.5, hip);
    bulk.addColorStop(0, "#211a18");
    bulk.addColorStop(0.5, CLOTH);
    bulk.addColorStop(1, "#050405");
    ctx.fillStyle = bulk;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 肩甲尖刺
    ctx.fillStyle = "#0a0807";
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const bx = dir * (w * 0.34 + i * w * 0.07);
        ctx.beginPath();
        ctx.moveTo(bx - w * 0.04, sh + h * 0.01);
        ctx.lineTo(bx + dir * w * 0.02, sh - h * 0.045 - i * h * 0.01);
        ctx.lineTo(bx + w * 0.045, sh + h * 0.012);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 皮围裙
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, sh + h * 0.08);
    ctx.lineTo(w * 0.2, sh + h * 0.08);
    ctx.lineTo(w * 0.16, hip + h * 0.06);
    ctx.quadraticCurveTo(0, hip + h * 0.1, -w * 0.16, hip + h * 0.06);
    ctx.closePath();
    ctx.fillStyle = "#241a17";
    ctx.fill();
    ctx.strokeStyle = "rgba(120,60,44,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "rgba(120,24,26,0.35)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.06, hip - h * 0.04, w * 0.09, h * 0.035, 0.3, 0, TAU);
    ctx.fill();

    // 粗壮的胳膊
    limb([[-w * 0.5, sh + h * 0.03], [-w * 0.68, -h * 0.44], [-w * 0.6, -h * 0.22]], w * 0.22, "#6d5e50", 0.62);
    limb([[w * 0.5, sh + h * 0.03], [w * 0.68, -h * 0.44], [w * 0.6, -h * 0.22]], w * 0.22, "#6d5e50", 0.62);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * w * 0.6, -h * 0.22, w * 0.13, 0, TAU);
      ctx.fillStyle = "#615244";
      ctx.fill();
      ctx.strokeStyle = "rgba(2,3,6,0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let f = 0; f < 3; f += 1) {
        ctx.strokeStyle = "#cbbfa6";
        ctx.lineWidth = Math.max(1.4, w * 0.028);
        ctx.beginPath();
        ctx.moveTo(dir * w * 0.56 + (f - 1) * w * 0.055, -h * 0.16);
        ctx.lineTo(dir * w * 0.57 + (f - 1) * w * 0.06, -h * 0.085);
        ctx.stroke();
      }
    }

    const headY = -h * 0.79;
    const rx = w * 0.21;
    const ry = w * 0.24;
    crest = headY - ry * 1.15;
    const headSway = Math.sin(t * 0.7 + gh.bob) * 0.035;

    ctx.save();
    ctx.translate(0, headY + Math.sin(t * 1.15 + gh.bob) * 1.2);
    ctx.rotate(headSway);

    // 歪斜的头骨，没有圆滚滚的“憨厚脸”
    ctx.beginPath();
    ctx.moveTo(-rx * 0.92, -ry * 0.8);
    ctx.quadraticCurveTo(-rx * 1.12, -ry * 0.22, -rx * 0.86, ry * 0.4);
    ctx.quadraticCurveTo(-rx * 0.72, ry * 1.02, -rx * 0.1, ry * 1.1);
    ctx.quadraticCurveTo(rx * 0.72, ry * 1.05, rx * 0.95, ry * 0.35);
    ctx.quadraticCurveTo(rx * 1.18, -ry * 0.35, rx * 0.72, -ry * 0.92);
    ctx.quadraticCurveTo(rx * 0.1, -ry * 1.28, -rx * 0.92, -ry * 0.8);
    ctx.closePath();
    const flesh = ctx.createLinearGradient(-rx, -ry, rx, ry);
    flesh.addColorStop(0, "#777060");
    flesh.addColorStop(0.45, "#575044");
    flesh.addColorStop(0.8, "#322b25");
    flesh.addColorStop(1, "#14110e");
    ctx.fillStyle = flesh;
    ctx.fill();
    ctx.strokeStyle = "rgba(2,3,6,0.95)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 破麻布头罩
    ctx.fillStyle = "#2b241d";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.96, -ry * 0.68);
    ctx.quadraticCurveTo(-rx * 1.05, -ry * 1.15, 0, -ry * 1.2);
    ctx.quadraticCurveTo(rx * 1.02, -ry * 1.12, rx * 0.9, -ry * 0.55);
    ctx.quadraticCurveTo(rx * 0.55, -ry * 0.92, rx * 0.1, -ry * 0.78);
    ctx.quadraticCurveTo(-rx * 0.5, -ry * 0.95, -rx * 0.96, -ry * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(8,6,5,0.85)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    stitches(-rx * 0.55, -ry * 0.95, rx * 0.55, -ry * 0.95, 7, "rgba(190,170,140,0.4)", 1.1);
    ctx.fillStyle = "#6a5c49";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * rx * 0.8, -ry * 0.8, 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,230,180,0.2)";
      ctx.beginPath();
      ctx.arc(dir * rx * 0.8 - 0.6, -ry * 0.8 - 0.6, 0.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#6a5c49";
    }
    ctx.fillStyle = "rgba(36,30,25,0.9)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.18, -ry * 0.98, rx * 0.16, ry * 0.1, -0.2, 0, TAU);
    ctx.fill();

    // 压低的眉骨和深眼窝
    ctx.fillStyle = "rgba(8,6,5,0.6)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.38, -ry * 0.16, rx * 0.3, ry * 0.22, 0.18, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(16,11,9,0.8)";
    ctx.lineWidth = Math.max(2.4, ry * 0.14);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.8, -ry * 0.36);
    ctx.quadraticCurveTo(-rx * 0.32, -ry * 0.52, rx * 0.2, -ry * 0.36);
    ctx.stroke();

    // 左边只剩一个眼窝和一点反光
    ctx.fillStyle = "#07060a";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.42, -ry * 0.05, rx * 0.24, ry * 0.19, 0.16, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(210,224,235,0.7)";
    ctx.beginPath();
    ctx.arc(-rx * 0.5, -ry * 0.1, Math.max(1, rx * 0.045), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(60,46,38,0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.68, -ry * 0.28);
    ctx.lineTo(-rx * 0.52, -ry * 0.18);
    ctx.moveTo(-rx * 0.6, -ry * 0.32);
    ctx.lineTo(-rx * 0.46, -ry * 0.24);
    ctx.stroke();

    // 右眼缝死
    ctx.strokeStyle = "#0c0709";
    ctx.lineWidth = Math.max(2.4, ry * 0.12);
    ctx.beginPath();
    ctx.moveTo(rx * 0.16, -ry * 0.2);
    ctx.quadraticCurveTo(rx * 0.34, -ry * 0.32, rx * 0.62, -ry * 0.16);
    ctx.stroke();
    stitches(rx * 0.18, -ry * 0.22, rx * 0.62, -ry * 0.16, 5, "rgba(200,188,164,0.65)", 1);
    ctx.strokeStyle = "rgba(24,16,13,0.8)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rx * 0.22, -ry * 0.28);
    ctx.lineTo(rx * 0.4, -ry * 0.08);
    ctx.moveTo(rx * 0.4, -ry * 0.28);
    ctx.lineTo(rx * 0.22, -ry * 0.08);
    ctx.stroke();

    // 塌掉的鼻子
    ctx.fillStyle = "rgba(14,10,8,0.55)";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.08, ry * 0.02);
    ctx.quadraticCurveTo(rx * 0.12, ry * 0.16, rx * 0.02, ry * 0.36);
    ctx.quadraticCurveTo(-rx * 0.1, ry * 0.2, -rx * 0.08, ry * 0.02);
    ctx.fill();

    // 撕开的斜嘴：唇线参差，牙齿有缺有断
    ctx.fillStyle = "#070203";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, ry * 0.46);
    ctx.quadraticCurveTo(-rx * 0.5, ry * 0.4, -rx * 0.26, ry * 0.5);
    ctx.quadraticCurveTo(-rx * 0.06, ry * 0.4, rx * 0.18, ry * 0.48);
    ctx.quadraticCurveTo(rx * 0.46, ry * 0.38, rx * 0.7, ry * 0.44);
    ctx.quadraticCurveTo(rx * 0.62, ry * 0.7, rx * 0.3, ry * 0.84);
    ctx.quadraticCurveTo(0, ry * 0.76, -rx * 0.32, ry * 0.86);
    ctx.quadraticCurveTo(-rx * 0.58, ry * 0.8, -rx * 0.72, ry * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(86,16,18,0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.66, ry * 0.5);
    ctx.quadraticCurveTo(-rx * 0.3, ry * 0.42, rx * 0.1, ry * 0.51);
    ctx.quadraticCurveTo(rx * 0.4, ry * 0.45, rx * 0.66, ry * 0.48);
    ctx.stroke();
    // 上排牙：宽窄、长短、方向都不一样
    const teeth = [
      [-0.58, 0.1, 0.16, -0.02, "#c9bf9f"],
      [-0.4, 0.09, 0.22, 0.01, "#b4a785"],
      [-0.24, 0.11, 0.14, 0.03, "#d2c8a9"],
      [-0.04, 0.08, 0.26, -0.02, "#a89a78"],
      [0.14, 0.12, 0.18, 0.02, "#c4b895"],
      [0.36, 0.09, 0.23, 0.04, "#b0a27f"],
    ];
    for (const [tx, tw, th, tilt, tone] of teeth) {
      const x0 = rx * tx;
      const y0 = ry * (0.47 + Math.sin(tx * 3) * 0.03);
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + rx * (tw + tilt), y0 + ry * th);
      ctx.lineTo(x0 + rx * (tw * 1.8), y0 + ry * (th * 0.85));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(20,12,8,0.55)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    // 下排几颗碎牙
    ctx.fillStyle = "#a29472";
    for (let i = 0; i < 3; i += 1) {
      const x0 = rx * (-0.34 + i * 0.28);
      ctx.beginPath();
      ctx.moveTo(x0, ry * (0.78 + (i % 2) * 0.04));
      ctx.lineTo(x0 + rx * 0.07, ry * (0.64 + (i % 2) * 0.03));
      ctx.lineTo(x0 + rx * 0.12, ry * 0.77);
      ctx.closePath();
      ctx.fill();
    }
    // 嘴角撕裂的缝线
    stitches(-rx * 0.78, ry * 0.44, -rx * 0.98, ry * 0.62, 3, "rgba(168,154,132,0.5)", 0.9);
    // 皮肤上的暗斑
    ctx.fillStyle = "rgba(24,15,12,0.22)";
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(rx * (-0.55 + i * 0.28), ry * (-0.72 + i * 0.08), rx * (0.14 - i * 0.02), ry * 0.08, 0.3, 0, TAU);
      ctx.fill();
    }
    stitches(-rx * 0.5, -ry * 1.0, -rx * 0.05, -ry * 1.18, 4, "rgba(34,22,18,0.7)", 1.2);

    // 脸颊上的铁片与铆钉
    ctx.fillStyle = "#4a3d31";
    ctx.beginPath();
    ctx.moveTo(rx * 0.54, ry * 0.02);
    ctx.lineTo(rx * 0.92, ry * 0.14);
    ctx.lineTo(rx * 0.84, ry * 0.48);
    ctx.lineTo(rx * 0.55, ry * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(8,6,5,0.7)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "rgba(142,122,90,0.7)";
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(rx * (0.64 + i * 0.08), ry * (0.2 + i * 0.06), 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  if (kind === "brute") {
    ctx.save();
    // 脚下裂开的缝和红光
    ctx.strokeStyle = "rgba(255,86,52,0.18)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      const dir = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(dir * w * (0.28 + i * 0.1), -2 + (i % 2) * 2);
      ctx.lineTo(dir * w * (0.42 + i * 0.08), 2 - (i % 2) * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "lighter";
    const heat = ctx.createRadialGradient(0, -2, 2, 0, -2, w * 0.7);
    heat.addColorStop(0, "rgba(255,96,54,0.1)");
    heat.addColorStop(1, "rgba(255,96,54,0)");
    ctx.fillStyle = heat;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.7, w * 0.24, 0, 0, TAU);
    ctx.fill();
    // 上升的火星
    for (let i = 0; i < 5; i += 1) {
      const ph = (t * 0.4 + i * 0.23) % 1;
      const ex = Math.sin(t * 1.3 + i * 2.1) * w * (0.25 + i * 0.04);
      ctx.globalAlpha = (1 - ph) * 0.5;
      ctx.fillStyle = i % 2 ? "#ffb15c" : "#ff6a4a";
      ctx.beginPath();
      ctx.arc(ex, -ph * h * 0.7, 1.2 + (i % 2) * 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    // 肩头冒出的白汽
    for (let i = 0; i < 3; i += 1) {
      const ph = (t * 0.5 + i * 0.31) % 1;
      ctx.globalAlpha = (1 - ph) * 0.09;
      ctx.fillStyle = "#d8d2c2";
      ctx.beginPath();
      ctx.ellipse(
        Math.sin(t * 0.9 + i) * w * 0.22,
        -h * 0.62 - ph * h * 0.25,
        w * (0.1 + ph * 0.08),
        h * (0.04 + ph * 0.05),
        0.2,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  if (attacking || feast) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const aura = kind === "bride"
      ? "255,48,62"
      : kind === "sadako" || kind === "bixian"
        ? "150,210,255"
        : kind === "brute"
          ? "255,130,70"
          : "255,48,62";
    const rage = ctx.createRadialGradient(0, crest + 8, 2, 0, crest + 8, w * 0.8);
    rage.addColorStop(0, `rgba(${aura},0.2)`);
    rage.addColorStop(1, `rgba(${aura},0)`);
    ctx.fillStyle = rage;
    ctx.beginPath();
    ctx.arc(0, crest + 8, w * 0.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (slowed) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#9fe8ff";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(0, crest + 10, w * (0.3 + i * 0.12), 0.25, 1.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (stunned) {
    ctx.save();
    ctx.strokeStyle = "rgba(180,240,255,0.85)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, crest + 12, w * 0.4, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 3; i += 1) {
      const a = t * 4 + i * 2.1;
      ctx.fillStyle = "rgba(200,240,255,0.9)";
      ctx.beginPath();
      ctx.arc(Math.cos(a) * w * 0.4, crest + 12 + Math.sin(a) * 4, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  if (gh.hurt > 0) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(0.75, gh.hurt * 5);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.5, w * 0.5, h * 0.42, 0, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  if (!gh.portrait) {
  const barW = Math.max(38, w * 0.8);
  const bx = gx - barW / 2;
  const by = y + crest - 13;
  ctx.save();
  ctx.fillStyle = "rgba(3,5,12,0.78)";
  rr(ctx, bx, by, barW, 5.5, 3);
  ctx.fill();
  const ratio = Math.max(0, gh.hp / gh.maxHp);
  const barColor = gh.elite
    ? "#ffd166"
    : kind === "brute"
      ? "#c39bff"
      : kind === "stalker"
        ? "#8fd0ff"
        : kind === "sadako"
          ? "#cfe0ff"
          : kind === "bixian"
            ? "#a9b8ff"
            : kind === "bride"
              ? "#ff5f6d"
              : "#ff8f9d";
  ctx.fillStyle = barColor;
  rr(ctx, bx, by, Math.max(1.5, barW * ratio), 5.5, 3);
  ctx.fill();
  ctx.restore();

  const showTag = gh.elite || kind === "sadako" || kind === "bixian" || kind === "bride";
  if (showTag && bornAge < 3.2) {
    const label = `${gh.elite ? "精英 · " : ""}${(GHOSTS[gh.type] || GHOSTS.wraith).name}`;
    ctx.save();
    ctx.font = `700 11px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(3,5,12,0.74)";
    rr(ctx, gx - tw / 2 - 5, by - 19, tw + 10, 14, 7);
    ctx.fill();
    ctx.fillStyle = gh.elite ? "#ffd166" : "rgba(236,242,255,0.9)";
    ctx.fillText(label, gx, by - 11.5);
    ctx.restore();
  }
  }
}

/** 把一只鬼单独画进图鉴画布，连同它的周围特效和动画。 */
export function drawGhostPortrait(canvas, type, time = 0, opts = {}) {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  const cw = Math.max(1, Math.round(opts.w || 160));
  const ch = Math.max(1, Math.round(opts.h || 188));
  const dpr = Math.min(2, opts.dpr || 1);
  const pw = Math.round(cw * dpr);
  const ph = Math.round(ch * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);

  const def = GHOSTS[type] || GHOSTS.wraith;
  const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.62, 8, cw * 0.5, ch * 0.55, cw * 0.8);
  bg.addColorStop(0, "rgba(36,46,64,0.85)");
  bg.addColorStop(0.65, "rgba(12,16,26,0.92)");
  bg.addColorStop(1, "rgba(3,5,10,0.98)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  // 走廊地砖的透视线，让特效有落点
  ctx.strokeStyle = "rgba(150,190,230,0.07)";
  ctx.lineWidth = 1;
  const horizon = ch * 0.7;
  for (let i = -3; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(cw / 2 + i * cw * 0.1, horizon);
    ctx.lineTo(cw / 2 + i * cw * 0.33, ch);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i += 1) {
    const gy2 = horizon + i * i * ch * 0.07 + i * ch * 0.04;
    ctx.beginPath();
    ctx.moveTo(0, gy2);
    ctx.lineTo(cw, gy2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(cw / 2, horizon + 2, cw * 0.34, ch * 0.07, 0, 0, TAU);
  ctx.fill();
  const glow = ctx.createRadialGradient(cw / 2, horizon, 2, cw / 2, horizon, cw * 0.5);
  glow.addColorStop(0, `${def.color}30`);
  glow.addColorStop(1, `${def.color}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(cw / 2, horizon, cw * 0.46, ch * 0.22, 0, 0, TAU);
  ctx.fill();

  const scaleMap = { hulk: 0.88, sadako: 1.02, bride: 1.0, bixian: 1.04, shade: 1.08, wraith: 1.02 };
  const s = Math.min(cw / 150, ch / 172) * (scaleMap[type] || 1) * (opts.zoom || 1);
  const ghost = {
    id: -1,
    type,
    x: 0,
    y: 0,
    rx: 0,
    ry: 0,
    hp: 60,
    maxHp: 100,
    dps: 0,
    speed: 0,
    elite: false,
    enraged: opts.enraged ?? type === "bride",
    bornAt: -999,
    phase: "attack",
    feasting: false,
    path: [],
    atkCd: 9,
    stunUntil: -1,
    slowUntil: -1,
    hurt: 0,
    lunge: 0,
    bob: opts.bob || 0,
    lastHitBy: -1,
    portrait: true,
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, cw, ch);
  ctx.clip();
  ctx.translate(cw / 2, ch * 0.9);
  ctx.scale(s, s);
  drawGhost(ctx, ghost, time, { t: time, mode: "solo", ghosts: [], players: [] });
  ctx.restore();

  // 底部的暗角
  const vig = ctx.createLinearGradient(0, ch * 0.8, 0, ch);
  vig.addColorStop(0, "rgba(2,4,8,0)");
  vig.addColorStop(1, "rgba(2,4,8,0.7)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, cw, ch);
}

function drawDust(ctx, t, V) {
  ctx.save();
  for (let i = 0; i < 30; i++) {
    const sx = V.x + ((i * 137.5) % V.w);
    const sy = V.y + 70 + ((i * 79.3) % (V.h - 120));
    const drift = Math.sin(t * 0.3 + i) * 22;
    const y = sy + Math.sin(t * 0.5 + i * 2) * 12;
    ctx.globalAlpha = 0.05 + 0.045 * Math.sin(t + i);
    ctx.fillStyle = "#cfe0ff";
    ctx.beginPath();
    ctx.arc(sx + drift, y, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawNoise(ctx, tile, t, V) {
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.globalCompositeOperation = "overlay";
  const ox = Math.floor((t * 37) % tile.width);
  const oy = Math.floor((t * 53) % tile.height);
  for (let x = V.x - ox; x < V.x + V.w; x += tile.width) {
    for (let y = V.y - oy; y < V.y + V.h; y += tile.height) {
      ctx.drawImage(tile, x, y);
    }
  }
  ctx.restore();
}
