import {
  CORRIDOR,
  DOOR_W,
  ROOM,
  ROOMS,
  TURRETS,
  WALL,
  bedRect,
  turretSlots,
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
    drawDust(ctx, t, V);
    for (const gh of g.ghosts) drawGhost(ctx, gh, t, g);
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

function drawSleeperArms(ctx, char, cx, cy, t, breached) {
  const breath = Math.sin(t * 1.4) * 1.6;
  const shake = breached ? Math.sin(t * 26) * 1.8 : 0;
  const arms = breached
    ? [
        [
          [-6, 26],
          [-16, 12],
          [-22, -2],
        ],
        [
          [4, 28],
          [16, 14],
          [22, 0],
        ],
      ]
    : [
        [
          [-8, 26],
          [-22, 34 + breath],
          [-34, 40 + breath],
        ],
        [
          [2, 30],
          [10, 40 + breath],
          [18, 44 + breath],
        ],
      ];

  for (const arm of arms) {
    const pts = arm.map(([x, y]) => [cx + x + shake, cy + y]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = "rgba(8,9,14,0.88)";
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.strokeStyle = char.cloth;
    ctx.lineWidth = 9;
    ctx.stroke();

    const last = pts[pts.length - 1];
    ctx.fillStyle = char.clothDark;
    ctx.beginPath();
    ctx.arc(last[0], last[1], 4.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = char.skin;
    ctx.strokeStyle = "rgba(20,16,24,0.75)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(last[0], last[1], 3.6, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(last[0] + i * 2.2, last[1] + 1);
      ctx.lineTo(last[0] + i * 2.6, last[1] + 4.4);
      ctx.stroke();
    }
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

  // 被子
  const bf = ctx.createLinearGradient(px, py, px + 150, py + ph);
  bf.addColorStop(0, "#5b2b2e");
  bf.addColorStop(0.55, "#43211f");
  bf.addColorStop(1, "#2a1614");
  ctx.fillStyle = bf;
  rr(ctx, px + 12, py + 13, pillowX - px - 24, ph - 34, 10);
  ctx.fill();
  ctx.save();
  rr(ctx, px + 12, py + 13, pillowX - px - 24, ph - 34, 10);
  ctx.clip();
  ctx.strokeStyle = "rgba(214,170,120,0.1)";
  ctx.lineWidth = 5;
  for (let sx = px - 20; sx < pillowX + 20; sx += 22) {
    ctx.beginPath();
    ctx.moveTo(sx, py + 10);
    ctx.lineTo(sx + 14, py + ph - 16);
    ctx.stroke();
  }
  ctx.restore();

  // 被子里的人（呼吸起伏）
  ctx.fillStyle = "rgba(255,255,255,0.045)";
  ctx.beginPath();
  ctx.ellipse(px + 74, py + ph / 2 - 2, 52, (ph / 2 - 30) * (1 + breathe * 0.06), 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  ctx.beginPath();
  ctx.ellipse(px + 74, py + ph / 2 + 22, 54, 12, 0, 0, TAU);
  ctx.fill();

  // 被角
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(px + 26 + i * 38, py + 19);
    ctx.lineTo(px + 18 + i * 38, py + ph - 24);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(px + 14, py + 16);
  ctx.lineTo(pillowX - px - 2, py + 16);
  ctx.stroke();

  // 枕头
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

  // 床头板
  ctx.fillStyle = "#4a3222";
  rr(ctx, px + pw - 8, py - 4, 10, ph + 8, 4);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,170,0.12)";
  ctx.lineWidth = 1.4;
  rr(ctx, px + pw - 7, py - 3, 8, ph + 6, 3);
  ctx.stroke();

  // 椅子上的人：露出上半身、手臂和表情
  const headX = pillowX + pillowW / 2 + 2;
  const headY = py + ph / 2 - 2 - (p.breached ? 3 : 0);
  const sleeper = getChar(p.char || DEFAULT_CHAR);
  if (p.alive) drawSleeperArms(ctx, sleeper, headX, headY, t, p.breached);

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
  drawCharHead(ctx, sleeper, headX, headY, 15, {
    tilt: p.breached ? 0.1 : 0.34,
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
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = room.accent;
    ctx.setLineDash([7, 9]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 34, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = room.accent;
    ctx.font = `700 28px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+", pos.x, pos.y - 2);
    ctx.restore();
    return;
  }

  const def = TURRETS[tur.type];
  const target = nearestGhost(g, pos, def.range);
  const angle = target ? Math.atan2(target.y - 18 - pos.y, target.x - pos.x) : -Math.PI / 2;
  const bob = Math.sin(t * 2 + idx) * 1.2;

  ctx.save();
  ctx.translate(pos.x, pos.y + bob);

  // 影子
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 20, 38, 13, 0, 0, TAU);
  ctx.fill();

  // 底盘
  ctx.fillStyle = "#232a3a";
  ctx.beginPath();
  ctx.arc(0, 8, 32, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,180,255,0.2)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#2f384d";
  ctx.beginPath();
  ctx.arc(0, 6, 24, 0, TAU);
  ctx.fill();
  // 螺丝
  ctx.fillStyle = "rgba(180,200,240,0.35)";
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 27, Math.sin(a) * 27 + 8, 2.2, 0, TAU);
    ctx.fill();
  }

  // 炮身
  ctx.rotate(angle);
  const bodyGrad = ctx.createLinearGradient(-6, -14, -6, 14);
  bodyGrad.addColorStop(0, "#4a5670");
  bodyGrad.addColorStop(1, "#2b3346");
  ctx.fillStyle = bodyGrad;
  rr(ctx, -14, -15, 40, 30, 10);
  ctx.fill();
  ctx.strokeStyle = `${def.color}66`;
  ctx.lineWidth = 1.6;
  rr(ctx, -14, -15, 40, 30, 10);
  ctx.stroke();

  // 枪管
  ctx.fillStyle = "#5b6a86";
  if (tur.type === "gun") {
    ctx.fillRect(22, -8, 20, 6);
    ctx.fillRect(22, 2, 20, 6);
    ctx.fillStyle = "#1a2030";
    ctx.fillRect(38, -8, 5, 6);
    ctx.fillRect(38, 2, 5, 6);
  } else if (tur.type === "frost") {
    ctx.fillRect(22, -5, 12, 10);
    ctx.save();
    ctx.shadowColor = "#7fd8ff";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#a9ecff";
    ctx.beginPath();
    ctx.moveTo(46, 0);
    ctx.lineTo(30, -12);
    ctx.lineTo(34, 0);
    ctx.lineTo(30, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillRect(22, -4, 14, 8);
    ctx.save();
    ctx.shadowColor = "#c9a9ff";
    ctx.shadowBlur = 20;
    ctx.strokeStyle = "#e0cbff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(40, 0, 10, -1.3, 1.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(40, 0, 6, -1.1, 1.1);
    ctx.stroke();
    ctx.restore();
  }

  // 核心
  ctx.fillStyle = def.color;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 等级点
  ctx.save();
  ctx.fillStyle = def.color;
  for (let i = 0; i < tur.lvl; i++) {
    ctx.beginPath();
    ctx.arc(pos.x - 14 + i * 7, pos.y + 46, 2.4, 0, TAU);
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
  const isHulk = gh.type === "hulk";
  const isShade = gh.type === "shade";
  const s = isHulk ? 1.34 : isShade ? 0.84 : 1;
  const gx = gh.rx ?? gh.x;
  const gy = gh.ry ?? gh.y;
  const bob = Math.sin(t * 2.5 + gh.bob) * 4;
  const y = gy + bob;
  const w = 64 * s;
  const h = 92 * s;
  const stunned = g.t < gh.stunUntil;
  const slowed = g.t < gh.slowUntil;
  const attacking = gh.phase === "attack";
  const lean = gh.lunge > 0 ? Math.sin((gh.lunge / 0.22) * Math.PI) * 7 : 0;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(gx, gy + 2, w * 0.4, 7 * s, 0, 0, TAU);
  ctx.fill();

  ctx.translate(gx, y + lean * 0.6);

  const aura = ctx.createRadialGradient(0, -h * 0.5, 4, 0, -h * 0.5, w * 1.2);
  const auraCol = stunned ? "150,220,255" : attacking ? "255,120,130" : slowed ? "140,220,255" : "170,200,255";
  aura.addColorStop(0, `rgba(${auraCol},0.22)`);
  aura.addColorStop(1, `rgba(${auraCol},0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -h * 0.5, w * 1.2, 0, TAU);
  ctx.fill();

  const bodyGrad = ctx.createLinearGradient(0, -h, 0, 0);
  if (isHulk) {
    bodyGrad.addColorStop(0, "rgba(206,180,224,0.95)");
    bodyGrad.addColorStop(0.6, "rgba(150,120,180,0.8)");
    bodyGrad.addColorStop(1, "rgba(90,70,120,0.45)");
  } else if (isShade) {
    bodyGrad.addColorStop(0, "rgba(190,215,255,0.9)");
    bodyGrad.addColorStop(0.7, "rgba(130,160,220,0.62)");
    bodyGrad.addColorStop(1, "rgba(80,105,170,0.3)");
  } else {
    bodyGrad.addColorStop(0, "rgba(232,242,255,0.95)");
    bodyGrad.addColorStop(0.65, "rgba(176,200,240,0.72)");
    bodyGrad.addColorStop(1, "rgba(120,150,205,0.32)");
  }

  ctx.beginPath();
  const halfW = w / 2;
  const shoulder = -h * 0.34;
  ctx.moveTo(-halfW, shoulder);
  ctx.bezierCurveTo(-halfW - 2, -h * 0.82, -halfW * 0.55, -h, 0, -h);
  ctx.bezierCurveTo(halfW * 0.55, -h, halfW + 2, -h * 0.82, halfW, shoulder);
  const wave = t * 4 + gh.bob;
  ctx.lineTo(halfW, -6);
  const segs = 4;
  for (let i = 0; i < segs; i++) {
    const x0 = halfW - (w / segs) * i;
    const x1 = halfW - (w / segs) * (i + 1);
    const cxp = (x0 + x1) / 2;
    const cyp = -2 + Math.sin(wave + i * 1.4) * 6;
    ctx.quadraticCurveTo(cxp, cyp, x1, -8 + Math.sin(wave + i) * 2);
  }
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.shadowColor = `rgba(${auraCol},0.55)`;
  ctx.shadowBlur = 24;
  ctx.fill();
  ctx.shadowBlur = 0;

  const feast = Boolean(gh.feasting);
  const armWave = t * 3.2 + gh.bob;
  for (const dir of [-1, 1]) {
    const shoulderX = dir * halfW * 0.86;
    const shoulderY = -h * 0.36;
    const handX = dir * (halfW * 0.72 + (feast ? 10 : 4)) + Math.sin(armWave + dir) * (feast ? 3 : 6);
    const handY = feast ? -h * 0.14 : -h * 0.2 + Math.sin(armWave * 0.8 + dir) * 5;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(dir * halfW * 1.12, -h * 0.26, handX, handY);
    ctx.strokeStyle = `rgba(${auraCol},0.24)`;
    ctx.lineWidth = Math.max(9, w * 0.17);
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.strokeStyle = `rgba(${auraCol},0.5)`;
    ctx.lineWidth = Math.max(5, w * 0.1);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${auraCol},0.85)`;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + dir * 6 + i * 4, handY + 10 + Math.abs(i) * 2);
      ctx.stroke();
    }
  }

  if (feast) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const rg = ctx.createRadialGradient(0, -h * 0.2, 4, 0, -h * 0.2, w * 0.9);
    rg.addColorStop(0, "rgba(255,70,90,0.26)");
    rg.addColorStop(1, "rgba(255,70,90,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, -h * 0.2, w * 0.9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  const eyeY = -h * 0.58;
  const eyeDx = w * 0.17;
  ctx.fillStyle = stunned ? "#0a3350" : "#06060e";
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(dir * eyeDx, eyeY, w * 0.085, w * 0.115, 0, 0, TAU);
    ctx.fill();
  }
  if (!stunned) {
    ctx.fillStyle = "rgba(255,90,110,0.85)";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * eyeDx + 1.5, eyeY - 2, w * 0.028, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = "rgba(180,240,255,0.9)";
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * eyeDx, eyeY, w * 0.12, 0, TAU);
      ctx.stroke();
    }
  }

  if (isHulk) {
    ctx.fillStyle = "rgba(120,95,150,0.9)";
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.55, -h * 0.9);
    ctx.lineTo(-halfW * 0.85, -h * 1.12);
    ctx.lineTo(-halfW * 0.35, -h * 0.99);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(halfW * 0.55, -h * 0.9);
    ctx.lineTo(halfW * 0.85, -h * 1.12);
    ctx.lineTo(halfW * 0.35, -h * 0.99);
    ctx.closePath();
    ctx.fill();
  }

  if (slowed) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#9fe8ff";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, eyeY, w * (0.32 + i * 0.12), 0.2, 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (gh.hurt > 0) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(0.85, gh.hurt * 5);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.5, halfW, h * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  const barW = Math.max(40, w * 0.95);
  const bx = gx - barW / 2;
  const by = y - h - 16;
  ctx.save();
  ctx.fillStyle = "rgba(3,5,12,0.75)";
  rr(ctx, bx, by, barW, 6, 3);
  ctx.fill();
  const r = Math.max(0, gh.hp / gh.maxHp);
  ctx.fillStyle = isHulk ? "#c39bff" : isShade ? "#8fd0ff" : "#ff8f9d";
  rr(ctx, bx, by, Math.max(1.5, barW * r), 6, 3);
  ctx.fill();
  ctx.restore();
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
