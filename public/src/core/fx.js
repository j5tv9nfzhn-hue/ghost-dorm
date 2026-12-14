import { GHOSTS, ROOM, WALL, bedRect, roomOf } from "./constants.js";

const TAU = Math.PI * 2;

export function createFx() {
  return {
    time: 0,
    parts: [],
    tracers: [],
    texts: [],
    rings: [],
    shake: 0,
    flash: 0,
    banner: null,
  };
}

export function fxUpdate(fx, dt) {
  fx.time += dt;
  if (fx.banner) {
    fx.banner.life -= dt;
    if (fx.banner.life <= 0) fx.banner = null;
  }
  fx.shake = Math.max(0, fx.shake - dt * 26);
  fx.flash = Math.max(0, fx.flash - dt * 3);

  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.life -= dt;
    if (p.life <= 0) {
      fx.parts.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.g || 0) * dt;
    p.vx *= 1 - (p.drag || 0) * dt;
  }
  for (let i = fx.tracers.length - 1; i >= 0; i--) {
    const t = fx.tracers[i];
    t.life -= dt;
    if (t.life <= 0) fx.tracers.splice(i, 1);
  }
  for (let i = fx.texts.length - 1; i >= 0; i--) {
    const t = fx.texts[i];
    t.life -= dt;
    if (t.life <= 0) {
      fx.texts.splice(i, 1);
      continue;
    }
    t.y -= t.vy * dt;
  }
  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const r = fx.rings[i];
    r.life -= dt;
    if (r.life <= 0) fx.rings.splice(i, 1);
  }
}

function part(fx, x, y, opts) {
  if (fx.parts.length > 260) return;
  fx.parts.push({
    x,
    y,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    g: opts.g || 0,
    drag: opts.drag || 0,
    life: opts.life || 0.6,
    max: opts.life || 0.6,
    size: opts.size || 3,
    color: opts.color || "#fff",
    shape: opts.shape || "circle",
    spin: opts.spin || 0,
  });
}

function text(fx, x, y, str, color, size = 18) {
  if (fx.texts.length > 30) return;
  fx.texts.push({ x, y, str, color, size, life: 1.1, max: 1.1, vy: 42 });
}

export function fxFromEvents(fx, events, mode = "solo") {
  for (const ev of events) {
    switch (ev.e) {
      case "shot": {
        fx.tracers.push({
          kind: ev.kind,
          x: ev.x,
          y: ev.y,
          tx: ev.tx,
          ty: ev.ty,
          chain: ev.chain || [],
          life: ev.kind === "tesla" ? 0.16 : 0.09,
          max: ev.kind === "tesla" ? 0.16 : 0.09,
        });
        const col = ev.kind === "frost" ? "#8fe6ff" : ev.kind === "tesla" ? "#d8b8ff" : "#ffe6a3";
        for (let i = 0; i < 2; i++) {
          part(fx, ev.tx, ev.ty, {
            vx: (Math.random() - 0.5) * 90,
            vy: (Math.random() - 0.5) * 90 - 20,
            life: 0.3,
            size: 2,
            color: col,
          });
        }
        break;
      }
      case "kill": {
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * TAU;
          const sp = 30 + Math.random() * 90;
          part(fx, ev.x, ev.y, {
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 40,
            life: 0.5 + Math.random() * 0.5,
            size: 3 + Math.random() * 5,
            color: i % 3 === 0 ? "#ffffff" : "#9fb6e8",
            drag: 1.6,
          });
        }
        if (ev.coins) text(fx, ev.x, ev.y, `+${ev.coins}`, "#ffd166", 17);
        break;
      }
      case "door": {
        const room = roomOf(mode, ev.pi);
        fxDoorHit(fx, room.doorX, WALL.y - 6, ev.dmg > 18);
        break;
      }
      case "dead": {
        const room = roomOf(mode, ev.pi);
        fx.shake = 16;
        fxBurst(fx, room.doorX, WALL.y + 20, "#ff5a6e", 26, 180);
        break;
      }
      case "flash": {
        fx.flash = 1;
        fx.rings.push({ x: ev.x, y: ev.y, r: 30, life: 0.55, max: 0.55, color: "#fff6cf" });
        break;
      }
      case "shield": {
        const room = roomOf(mode, ev.pi);
        fxShieldRing(fx, room.doorX, WALL.y + 22);
        break;
      }
      case "build": {
        const room = roomOf(mode, ev.pi);
        fxBurst(fx, room.doorX, WALL.y + 120, "#8ef0d6", 10, 70);
        break;
      }
      case "breach": {
        const room = roomOf(mode, ev.pi);
        fx.shake = 22;
        fx.flash = 0.6;
        fxBurst(fx, room.doorX, WALL.y + 26, "#ff5a6e", 26, 190);
        fx.rings.push({ x: room.doorX, y: WALL.y + 26, r: 18, life: 0.75, max: 0.75, color: "#ff8f9d" });
        break;
      }
      case "drain": {
        const room = roomOf(mode, ev.pi);
        const bed = bedRect(room);
        for (let i = 0; i < 2; i++) {
          part(fx, bed.x + bed.w * 0.64, bed.y + bed.h * 0.32, {
            vx: (Math.random() - 0.5) * 26,
            vy: -22 - Math.random() * 24,
            life: 0.45 + Math.random() * 0.3,
            size: 1.6 + Math.random() * 2,
            color: i % 2 ? "#ff8f9d" : "#ffd166",
            drag: 1.4,
          });
        }
        break;
      }
      case "skill": {
        const room = roomOf(mode, ev.pi);
        const col = ev.color || (GHOSTS[ev.type] || GHOSTS.wraith).color || "#ff9aa4";
        if (ev.stage === "start") {
          fx.shake = Math.min(16, fx.shake + 10);
          fx.flash = Math.max(fx.flash, 0.16);
          fx.rings.push({ x: room.doorX, y: WALL.y + 18, r: 12, life: 0.75, max: 0.75, color: col });
          fxBurst(fx, room.doorX, WALL.y + 18, col, 16, 120);
          if (ev.type === "sadako") {
            const tx = room.x + room.w * 0.76;
            const ty = ROOM.y + 258;
            fx.rings.push({ x: tx, y: ty, r: 10, life: 0.9, max: 0.9, color: "#dcecff" });
            fxBurst(fx, tx, ty - 30, "#dcecff", 14, 80);
            const bed = bedRect(room);
            fx.rings.push({ x: bed.x + bed.w * 0.72, y: bed.y + bed.h * 0.2, r: 8, life: 0.65, max: 0.65, color: "#dcecff" });
            fxBurst(fx, bed.x + bed.w * 0.72, bed.y + bed.h * 0.2, "#eef6ff", 12, 60);
          }
        } else if (ev.stage === "tap") {
          fx.shake = Math.min(12, fx.shake + 0.7);
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * TAU;
            part(fx, room.doorX + (Math.random() - 0.5) * 26, WALL.y + 14 + (Math.random() - 0.5) * 14, {
              vx: Math.cos(a) * (20 + Math.random() * 45),
              vy: Math.sin(a) * (14 + Math.random() * 30),
              life: 0.22 + Math.random() * 0.18,
              size: 1.2 + Math.random() * 1.8,
              color: col,
            });
          }
        } else if (ev.stage === "success") {
          fx.shake = Math.min(18, fx.shake + 7);
          fx.flash = Math.max(fx.flash, 0.2);
          fx.rings.push({ x: room.doorX, y: WALL.y + 18, r: 16, life: 0.7, max: 0.7, color: "#ffe2a8" });
          fxBurst(fx, room.doorX, WALL.y + 18, "#ffe2a8", 20, 160);
          if (ev.reward) text(fx, room.doorX, WALL.y - 18, `+${ev.reward}`, "#ffd166", 18);
        } else if (ev.stage === "fail") {
          fx.shake = Math.min(24, fx.shake + 16);
          fx.flash = Math.max(fx.flash, 0.42);
          fx.rings.push({ x: room.doorX, y: WALL.y + 18, r: 18, life: 0.8, max: 0.8, color: "#ff7080" });
          fxBurst(fx, room.doorX, WALL.y + 18, "#ff7080", 26, 190);
          if (ev.damage) text(fx, room.doorX, WALL.y - 14, `-${Math.max(1, Math.round(ev.damage))}`, "#ff8f9d", 17);
        }
        break;
      }
      case "spawn": {
        const special = ev.type === "sadako" || ev.type === "bixian" || ev.type === "bride" || ev.elite;
        if (!special) break;
        const col = ev.elite ? "#ffd166" : (GHOSTS[ev.type] || GHOSTS.wraith).color;
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * TAU;
          const sp = 18 + Math.random() * 55;
          part(fx, ev.x, ev.y - 18, {
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.45 - 18,
            life: 0.45 + Math.random() * 0.5,
            size: 1.6 + Math.random() * 3,
            color: col,
            drag: 1.8,
          });
        }
        fx.rings.push({ x: ev.x, y: ev.y - 20, r: 16, life: 0.7, max: 0.7, color: col });
        if (ev.elite) fx.flash = Math.max(fx.flash, 0.22);
        break;
      }
      default:
        break;
    }
  }
  fx.rings = fx.rings.filter((r) => r.life > 0.005);
}

export function fxDoorHit(fx, x, y, strong) {
  fx.shake = Math.min(14, fx.shake + (strong ? 7 : 3.4));
  for (let i = 0; i < (strong ? 9 : 4); i++) {
    const a = Math.random() * TAU;
    part(fx, x, y - 8, {
      vx: Math.cos(a) * (30 + Math.random() * 70),
      vy: Math.sin(a) * 40 - 30,
      g: 320,
      life: 0.35 + Math.random() * 0.3,
      size: 2,
      color: "#ffcf8b",
    });
  }
}

export function fxBurst(fx, x, y, color, count = 18, power = 120) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const sp = Math.random() * power;
    part(fx, x, y, {
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.4 + Math.random() * 0.4,
      size: 2 + Math.random() * 4,
      color,
      drag: 2,
    });
  }
}

export function fxShieldRing(fx, x, y) {
  fx.rings.push({ x, y, r: 20, life: 0.7, max: 0.7, color: "#7ee0ff" });
}

export function drawFx(ctx, fx) {
  // tracers behind characters
  for (const t of fx.tracers) {
    const a = Math.max(0, t.life / t.max);
    ctx.save();
    ctx.globalAlpha = a;
    if (t.kind === "tesla") {
      ctx.strokeStyle = "#e2ceff";
      ctx.lineWidth = 2 + a * 2;
      ctx.shadowColor = "#b98cff";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      let px = t.x;
      let py = t.y;
      const pts = [[t.tx, t.ty], ...t.chain];
      for (const [qx, qy] of pts) {
        const segs = 4;
        for (let s = 1; s <= segs; s++) {
          const f = s / segs;
          const jitter = s === segs ? 0 : 7;
          ctx.lineTo(px + (qx - px) * f + (Math.random() - 0.5) * jitter, py + (qy - py) * f + (Math.random() - 0.5) * jitter);
        }
        px = qx;
        py = qy;
      }
      ctx.stroke();
    } else if (t.kind === "frost") {
      ctx.strokeStyle = "#8fe6ff";
      ctx.lineWidth = 2.5;
      ctx.shadowColor = "#6ccfff";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.tx, t.ty);
      ctx.stroke();
      ctx.fillStyle = "#d8f7ff";
      ctx.beginPath();
      ctx.arc(t.tx, t.ty, 3 + a * 3, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = `rgba(255,236,168,${0.85 * a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.tx, t.ty);
      ctx.stroke();
      ctx.fillStyle = "#fff6cf";
      ctx.beginPath();
      ctx.arc(t.tx, t.ty, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const r of fx.rings) {
    const p = 1 - r.life / r.max;
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.8;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r + p * 90, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of fx.parts) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.shape === "square") {
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  for (const t of fx.texts) {
    const a = Math.min(1, t.life / 0.5);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `700 ${t.size}px "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillText(t.str, t.x + 1, t.y + 2);
    ctx.fillStyle = t.color;
    ctx.fillText(t.str, t.x, t.y);
    ctx.restore();
  }
}

export function drawVignette(ctx, V) {
  const g = ctx.createRadialGradient(V.x + V.w / 2, V.y + V.h * 0.46, V.h * 0.24, V.x + V.w / 2, V.y + V.h * 0.5, V.h * 0.95);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.7, "rgba(2,3,10,0.38)");
  g.addColorStop(1, "rgba(1,2,8,0.88)");
  ctx.fillStyle = g;
  ctx.fillRect(V.x, V.y, V.w, V.h);
}

export function drawBanner(ctx, fx, V) {
  const w = V.x + V.w / 2;
  const top = V.y + 88;
  if (!fx.banner) return;
  const t = fx.banner;
  const p = Math.min(1, Math.max(0, (t.max - t.life) / 0.5));
  const out = Math.min(1, t.life / 0.4);
  ctx.save();
  ctx.globalAlpha = Math.min(p, out);
  ctx.textAlign = "center";
  ctx.font = '800 40px "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillText(t.text, w + 2, top + 3);
  const grad = ctx.createLinearGradient(0, top - 40, 0, top + 10);
  grad.addColorStop(0, "#fffaea");
  grad.addColorStop(1, "#ffb356");
  ctx.fillStyle = grad;
  ctx.fillText(t.text, w, top);
  ctx.restore();
}
