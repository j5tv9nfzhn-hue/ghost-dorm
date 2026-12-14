/**
 * 手绘感绘制工具：抖动墨线 + 平涂 + 纸纹。
 * 所有画面都用代码画，不引外部图片。
 */

export function seeded(seed) {
  let s = (seed || 1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function jitter(rand, amp) {
  return (rand() - 0.5) * 2 * amp;
}

/** 一条会抖的线 */
export function inkLine(ctx, x1, y1, x2, y2, amp = 2, rand = Math.random, segs = 5) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1 + jitter(rand, amp * 0.5), y1 + jitter(rand, amp * 0.5));
  for (let i = 1; i <= segs; i += 1) {
    const f = i / segs;
    const off = i === segs ? 0 : jitter(rand, amp);
    ctx.lineTo(x1 + dx * f + nx * off, y1 + dy * f + ny * off);
  }
}

function edgePoints(x1, y1, x2, y2, amp, rand, segs) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts = [];
  for (let i = 0; i <= segs; i += 1) {
    const f = i / segs;
    const off = i === 0 || i === segs ? 0 : jitter(rand, amp);
    pts.push([x1 + dx * f + nx * off, y1 + dy * f + ny * off]);
  }
  return pts;
}

function tracePoints(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** 抖动的矩形：填色 + 墨线描边 */
export function inkRect(ctx, x, y, w, h, opts = {}) {
  const {
    fill = null,
    stroke = "rgba(8,10,16,0.85)",
    lineWidth = 2,
    amp = 1.6,
    rand = Math.random,
    radius = 0,
  } = opts;
  const cpu = Math.max(1, Math.round(w / 26));
  const cpuY = Math.max(1, Math.round(h / 26));
  if (radius > 0) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    return;
  }
  const pts = [
    ...edgePoints(x, y, x + w, y, amp, rand, cpu),
    ...edgePoints(x + w, y, x + w, y + h, amp, rand, cpuY),
    ...edgePoints(x + w, y + h, x, y + h, amp, rand, cpu),
    ...edgePoints(x, y + h, x, y, amp, rand, cpuY),
  ];
  tracePoints(ctx, pts);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

/** 抖动的圆 */
export function inkCircle(ctx, cx, cy, r, opts = {}) {
  const { fill = null, stroke = "rgba(8,10,16,0.85)", lineWidth = 2, amp = 0.9, rand = Math.random } = opts;
  const segs = Math.max(12, Math.round(r * 0.9));
  ctx.beginPath();
  for (let i = 0; i <= segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const rr = r + (i === 0 || i === segs ? 0 : jitter(rand, amp));
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/** 斜线阴影 */
export function hatch(ctx, x, y, w, h, color = "rgba(0,0,0,0.22)", gap = 6, rand = Math.random) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let i = -h; i < w + h; i += gap) {
    ctx.beginPath();
    ctx.moveTo(x + i + jitter(rand, 0.8), y);
    ctx.lineTo(x + i + h + jitter(rand, 0.8), y + h);
    ctx.stroke();
  }
  ctx.restore();
}

/** 一张纸的纹理噪点 */
let grainCache = null;
export function grain(ctx, x, y, w, h, alpha = 0.05) {
  if (!grainCache) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    const img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grainCache = c;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  for (let gx = x; gx < x + w; gx += 128) {
    for (let gy = y; gy < y + h; gy += 128) {
      ctx.drawImage(grainCache, gx, gy);
    }
  }
  ctx.restore();
}

/** 手写风格的折线字（用于标题的墨迹底衬） */
export function scribble(ctx, x, y, w, h, color, rand = Math.random) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i += 1) {
    inkLine(ctx, x + jitter(rand, 4), y + (h / 4) * i + jitter(rand, 2), x + w + jitter(rand, 4), y + (h / 4) * i + jitter(rand, 3), 2, rand, 7);
    ctx.stroke();
  }
  ctx.restore();
}
