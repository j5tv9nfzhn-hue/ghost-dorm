import {
  BAL,
  GHOSTS,
  GHOST_SKILLS,
  TURRETS,
  bedCost,
  bedIncome,
  doorCost,
  repairCost,
  turretStats,
  turretUpCost,
} from "./core/constants.js";
import { CHARACTERS, DEFAULT_CHAR, drawPortrait } from "./core/characters.js";
import { drawGhostPortrait } from "./core/render.js";

const BEASTS = [
  {
    type: "wraith",
    lore: "门板上先出现三道白痕，然后才是它。它不喜欢等，爪子总比身体先到。",
    tip: "血薄，先集火。别让它的爪子连续落到门上。",
  },
  {
    type: "shade",
    lore: "走廊尽头的灯灭一次，它就近两步。腿太长，跑得比谁都急，影子先贴在墙上。",
    tip: "优先冰霜减速，机枪跟着打；它一贴门就用闪光定住。",
  },
  {
    type: "hulk",
    lore: "几具没埋好的身体被粗线缝在一起，走一步，线就松一分。拳头落下时，门框会跟着响。",
    tip: "闪光定得住它。趁定身集火，别让它一拳一拳把门磨开。",
  },
  {
    type: "sadako",
    lore: "先是水声，再是头发。她走过的地方会留下水洼，湿发拖在地上，像还在找什么。",
    tip: "闪光和冰霜都打折扣。别只靠控制，拿伤害硬压。",
  },
  {
    type: "bixian",
    lore: "没有脚，飘在走廊半空。袖口里伸出一支笔，纸上先落红字，人才到。",
    tip: "冰霜减速减半，用机枪和电击直接压血，别指望减速拖住她。",
  },
  {
    type: "bride",
    lore: "红盖头盖到肩，凤冠压得很低。残血时她会发狂，盖头下的红光会烧穿布面。",
    tip: "留好闪光和爆发，在她发狂前杀掉；发狂之后先保门。",
  },
];

function maskQQ(qq) {
  const text = String(qq || "");
  if (!text) return "";
  if (text.length <= 6) return `${text.slice(0, 1)}***${text.slice(-1)}`;
  if (text.length <= 9) return `${text.slice(0, 2)}****${text.slice(-1)}`;
  return `${text.slice(0, 3)}****${text.slice(-2)}`;
}

const ICONS = {
  bed: '<path d="M3 18v-5h18v5M3 13V8m4 5V9.5h12V13"/><path d="M3 18v2M21 18v2M7 9.5V8"/>',
  door: '<path d="M6.5 21V4.5h11V21"/><path d="M5 21h14"/><circle cx="14.6" cy="12.4" r="1"/>',
  gun: '<circle cx="11" cy="13" r="4.6"/><path d="M11 8.4V4M15.6 13H20M11 17.6V21M6.4 13H2"/>',
  frost: '<path d="M12 3v18M4.6 7.4l14.8 9.2M19.4 7.4L4.6 16.6"/><path d="M12 3l-1.8 2.6M12 3l1.8 2.6M12 21l-1.8-2.6M12 21l1.8-2.6"/>',
  tesla: '<path d="M13.4 3 5.6 14.2h4.6L9.4 21l7.8-11.2h-4.6z"/>',
  repair: '<path d="M14.6 6.2a3.8 3.8 0 1 0 3 3L20.8 6l-2.6-2.6-3.6 2.8z"/><path d="M4 20l7.6-7.6"/>',
  flash:
    '<path d="M12 2.6v3.2M12 18.2v3.2M2.6 12h3.2M18.2 12h3.2M5.3 5.3l2.2 2.2M16.5 16.5l2.2 2.2M18.7 5.3l-2.2 2.2M7.5 16.5l-2.2 2.2"/><circle cx="12" cy="12" r="3.2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M9 12l2.2 2.2L15.4 10"/>',
  slot: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
};

function svg(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.slot}</svg>`;
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function cardModel(g, meIdx) {
  const p = g.players[meIdx];
  const now = g.t;
  const list = [];
  const bedMax = p.bed.lvl >= BAL.bed.maxLvl;
  list.push({
    id: "bed",
    icon: "bed",
    name: "床",
    sub: `Lv${p.bed.lvl} · ${bedIncome(p.bed.lvl).toFixed(1)}/s`,
    cost: bedMax ? null : bedCost(p.bed.lvl),
    locked: !bedMax && p.coins < bedCost(p.bed.lvl),
    full: bedMax,
    tip: bedMax ? "床已经满级" : `升级到 Lv${p.bed.lvl + 1}，收入 ${bedIncome(p.bed.lvl + 1).toFixed(1)}/s`,
  });

  const doorMax = p.door.lvl >= BAL.door.maxLvl;
  list.push({
    id: "door",
    icon: "door",
    name: "门",
    sub: `Lv${p.door.lvl} · ${Math.round(p.door.maxHp)}血`,
    cost: doorMax ? null : doorCost(p.door.lvl),
    locked: !doorMax && p.coins < doorCost(p.door.lvl),
    full: doorMax,
    tip: doorMax ? "门已经满级" : `升级到 Lv${p.door.lvl + 1}，门血上限 +`,
  });

  for (let i = 0; i < 3; i++) {
    const tur = p.turrets[i];
    if (!tur) {
      list.push({
        id: `slot${i}`,
        icon: "slot",
        name: `炮位${i + 1}`,
        sub: "空着",
        cost: null,
        empty: true,
        tip: "点一下选炮台",
      });
      continue;
    }
    const def = TURRETS[tur.type];
    const maxed = tur.lvl >= BAL.turret.maxLvl;
    const upCost = maxed ? null : turretUpCost(tur.type, tur.lvl);
    list.push({
      id: `turret${i}`,
      icon: tur.type,
      name: def.name,
      sub: `Lv${tur.lvl} · ${turretStats(tur.type, tur.lvl).dps.toFixed(1)}dps`,
      cost: upCost,
      locked: !maxed && p.coins < upCost,
      full: maxed,
      tip: maxed ? `${def.name}已满级` : `升级${def.name}，伤害 +55%`,
    });
  }

  const missing = p.door.maxHp - p.door.hp;
  const repairMod = p.mods?.repair || 1;
  list.push({
    id: "repair",
    icon: "repair",
    name: "修补",
    sub: missing <= 1 ? "门是好的" : `+${Math.round(p.door.maxHp * BAL.repair.healRatio * repairMod)}血`,
    cost: missing <= 1 ? null : repairCost(p),
    locked: missing > 1 && p.coins < repairCost(p),
    full: missing <= 1,
    tip: `花金币把门补回 ${Math.round(BAL.repair.healRatio * repairMod * 100)}%`,
  });

  const flashCd = Math.max(0, p.flashCd - now);
  list.push({
    id: "flash",
    icon: "flash",
    name: "闪光",
    sub: `定身 ${BAL.flash.dur}s`,
    cost: BAL.flash.cost,
    locked: p.coins < BAL.flash.cost && flashCd <= 0,
    cooldown: flashCd,
    tip: "把门口附近的鬼定住",
  });

  const shieldCd = Math.max(0, p.shieldCd - now);
  list.push({
    id: "shield",
    icon: "shield",
    name: "铁门",
    sub: `减伤 ${BAL.shield.dur}s`,
    cost: BAL.shield.cost,
    locked: p.coins < BAL.shield.cost && shieldCd <= 0,
    cooldown: shieldCd,
    tip: "五秒内门几乎不掉血",
  });

  return list;
}

export function createUI() {
  const listeners = new Map();
  const screens = {
    home: document.getElementById("screen-home"),
    duo: document.getElementById("screen-duo"),
    lobby: document.getElementById("screen-lobby"),
    game: document.getElementById("screen-game"),
    over: document.getElementById("screen-over"),
    save: document.getElementById("screen-save"),
    settings: document.getElementById("screen-settings"),
    bestiary: document.getElementById("screen-bestiary"),
    account: document.getElementById("screen-account"),
  };

  const actionsEl = document.getElementById("actions");
  const toastEl = document.getElementById("toast");
  const sheetEl = document.getElementById("sheet");
  const sheetCard = document.getElementById("sheet-card");
  const qteEl = document.getElementById("qte");
  const qteCard = document.getElementById("qte-card");

  let current = "home";
  let cards = [];
  let toastTimer = 0;
  let sheetOpen = false;
  let authMode = "login";
  let authAccount = null;
  let bestiaryRaf = 0;
  let bestiaryLast = 0;
  let beastOpen = "";
  const beastCanvases = [];

  function on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event)?.delete(fn);
  }

  function emit(event, ...args) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(...args);
      } catch (err) {
        console.error("[ui]", err);
      }
    }
  }

  function show(name) {
    let found = false;
    for (const [k, node] of Object.entries(screens)) {
      const active = k === name;
      node.classList.toggle("active", active);
      if (active) found = true;
    }
    if (!found) return;
    current = name;
    if (name !== "game") closeSheet();
    if (name !== "game") hideQte();
    if (name === "bestiary") {
      renderBestiary();
      startBestiary();
    } else {
      stopBestiary();
    }
    emit("screen", name);
  }

  function toast(msg, ms = 1700) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
  }

  /* ---------- 操作卡 ---------- */

  function buildCards() {
    actionsEl.innerHTML = "";
    cards = [];
    for (let i = 0; i < 8; i++) {
      const btn = el("button", "act");
      btn.type = "button";
      const icon = el("span", "act-icon", svg("slot"));
      const texts = el("span", "act-texts");
      const name = el("span", "act-name");
      const sub = el("span", "act-sub");
      const cost = el("span", "act-cost");
      const cool = el("span", "cool-label");
      texts.append(name, sub);
      btn.append(icon, texts, cost, cool);
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (!id) return;
        if (btn.classList.contains("locked")) {
          toast(btn.dataset.reason || "金币不够");
          btn.classList.remove("pulse");
          void btn.offsetWidth;
          btn.classList.add("pulse");
          return;
        }
        emit("action", id);
      });
      actionsEl.append(btn);
      cards.push({ btn, icon, name, sub, cost, cool });
    }
  }

  function hideQte() {
    if (qteEl) qteEl.hidden = true;
    document.getElementById("panel")?.classList.remove("qte-busy");
  }

  function renderQte(p, g) {
    if (!qteEl) return;
    const q = p.qte;
    if (!q) {
      hideQte();
      return;
    }
    qteEl.hidden = false;
    if (qteCard) qteCard.style.setProperty("--qte", q.color || "#ff9aa4");
    const skill = GHOST_SKILLS[q.type] || {};
    const def = GHOSTS[q.type] || GHOSTS.wraith;
    const kicker = document.getElementById("qte-kicker");
    if (kicker) kicker.textContent = `${def.name} · ${skill.name || "鬼技能"}`;
    const timer = document.getElementById("qte-timer");
    if (timer) timer.textContent = `${Math.max(0, q.until - g.t).toFixed(1)}s`;
    const title = document.getElementById("qte-title");
    if (title) title.textContent = q.title || "鬼技能";
    const desc = document.getElementById("qte-desc");
    if (desc) desc.textContent = q.desc || "快速点击挣脱";
    const verb = document.getElementById("qte-verb");
    if (verb) verb.textContent = `${q.verb || "快速点击"}！`;
    const progress = Math.max(0, Math.min(q.needed, q.progress || 0));
    const fill = document.getElementById("qte-fill");
    if (fill) fill.style.width = `${Math.round((progress / Math.max(1, q.needed)) * 100)}%`;
    const count = document.getElementById("qte-count");
    if (count) count.textContent = `${progress} / ${q.needed}`;
    document.getElementById("panel")?.classList.add("qte-busy");
  }

  function renderActions(g, meIdx) {
    const p = g.players[meIdx];
    if (!p) return;
    const list = cardModel(g, meIdx);
    if (cards.length !== list.length) buildCards();
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const c = cards[i];
      if (!c) continue;
      c.btn.dataset.id = m.id;
      c.btn.dataset.reason = m.tip || "";
      c.btn.classList.toggle("locked", Boolean(m.locked));
      c.btn.classList.toggle("full", Boolean(m.full));
      c.btn.classList.toggle("empty-slot", Boolean(m.empty));
      c.btn.classList.toggle("affordable", !m.locked && !m.full && m.cost != null);
      const cooling = m.cooldown && m.cooldown > 0;
      c.btn.classList.toggle("cooling", Boolean(cooling));
      if (c.icon.dataset.k !== m.icon) {
        c.icon.dataset.k = m.icon;
        c.icon.innerHTML = svg(m.icon);
      }
      if (c.name.textContent !== m.name) c.name.textContent = m.name;
      if (c.sub.textContent !== m.sub) c.sub.textContent = m.sub;
      const costText = m.cost == null ? (m.full ? "满" : "—") : String(Math.round(m.cost));
      if (c.cost.textContent !== costText) c.cost.textContent = costText;
      c.cool.textContent = cooling ? `${Math.ceil(m.cooldown)}s` : "";
    }
    const income = bedIncome(p.bed.lvl).toFixed(1);
    document.getElementById("panel-sub").textContent = `床 Lv${p.bed.lvl} · 每秒 ${income} 金币`;
    const empty = p.turrets.findIndex((t) => !t);
    document.getElementById("panel-foot").textContent =
      empty >= 0 ? "空炮位点一下可以选炮台" : "同一种炮台可以一直升级到 5 级";
  }

  /* ---------- HUD ---------- */

  function setHud(g, meIdx) {
    const p = g.players[meIdx];
    if (!p) return;
    const waveEl = document.getElementById("chip-wave");
    waveEl.innerHTML = `第 <b>${g.wave}</b> 波`;
    const nextEl = document.getElementById("chip-next");
    const remain = Math.max(0, g.nextWaveAt - g.t);
    const breached = Boolean(p.breached);
    const lowDoor = p.door.hp / p.door.maxHp < 0.3;
    nextEl.classList.toggle("warn", breached || lowDoor);
    nextEl.textContent = breached ? "门被撞开了" : lowDoor ? "门快撑不住了" : `下一波 ${fmtTime(remain)}`;
    document.querySelector("#chip-coins b").textContent = String(Math.floor(p.coins));
    document.getElementById("chip-kills").textContent = `击杀 ${g.stats.kills}`;

    const hpEl = document.getElementById("chip-hp");
    if (hpEl) {
      if (breached) {
        hpEl.hidden = false;
        hpEl.classList.toggle("danger", p.hp <= p.hpMax * 0.35);
        hpEl.innerHTML = `命 <b>${Math.max(0, Math.ceil(p.hp))}</b>`;
      } else {
        hpEl.hidden = true;
      }
    }

    renderQte(p, g);

    const rival = document.getElementById("chip-rival");
    if (g.mode === "duo" && g.players[1 - meIdx]) {
      const other = g.players[1 - meIdx];
      rival.hidden = false;
      rival.textContent = other.alive
        ? `${other.name} 门 ${Math.max(0, Math.round((other.door.hp / other.door.maxHp) * 100))}%`
        : `${other.name} 已被破门`;
      rival.classList.toggle("warn", !other.alive);
    } else {
      rival.hidden = true;
    }
  }

  /* ---------- sheet ---------- */

  function openSheet(title, options) {
    sheetOpen = true;
    sheetCard.innerHTML = "";
    const h = el("p", "sheet-title");
    h.textContent = title;
    sheetCard.append(h);
    for (const opt of options) {
      const btn = el("button", `sheet-opt${opt.locked ? " locked" : ""}`);
      btn.type = "button";
      const ic = el("span", "act-icon", svg(opt.icon || "slot"));
      const info = el("span");
      info.append(el("b", "", opt.name), el("span", "", opt.desc));
      btn.append(ic, info);
      if (opt.price != null) {
        btn.append(el("span", "price", String(opt.price)));
      }
      btn.addEventListener("click", () => {
        emit("sheet-pick", opt.id);
        closeSheet();
      });
      sheetCard.append(btn);
    }
    const cancel = el("button", "ghost-btn", "取消");
    cancel.style.width = "100%";
    cancel.addEventListener("click", closeSheet);
    sheetCard.append(cancel);
    sheetEl.hidden = false;
  }

  function closeSheet() {
    if (!sheetOpen) return;
    sheetOpen = false;
    sheetEl.hidden = true;
  }

  /* ---------- 页面数据 ---------- */

  function renderChars(activeId) {
    const id = activeId || DEFAULT_CHAR;
    document.querySelectorAll("#char-strip .char-card").forEach((node) => {
      node.classList.toggle("active", node.dataset.char === id);
    });
  }

  function buildChars() {
    const strip = document.getElementById("char-strip");
    if (!strip) return;
    strip.innerHTML = "";
    for (const c of CHARACTERS) {
      const card = el("button", "char-card");
      card.type = "button";
      card.dataset.char = c.id;
      const cv = document.createElement("canvas");
      drawPortrait(cv, c, 56);
      card.append(cv, el("b", "", c.name), el("span", "", c.bonus ? c.bonus.label : ""));
      card.addEventListener("click", () => emit("char", c.id));
      strip.append(card);
    }
  }

  function renderHome(profile, hasRun) {
    const s = profile.stats;
    const best = document.getElementById("home-best");
    if (best) best.textContent = String(s.bestWave);
    const kills = document.getElementById("home-kills");
    if (kills) kills.textContent = String(s.kills);
    renderChars(profile.char);
    const box = document.getElementById("home-stats");
    box.innerHTML = "";
    const items = [
      [s.bestWave, "最佳波数"],
      [s.runs, "守夜场次"],
      [s.kills, "累计击杀"],
      [s.wins, "联机胜场"],
    ];
    for (const [v, label] of items) {
      const d = el("div");
      d.append(el("b", "", String(v)), document.createTextNode(label));
      box.append(d);
    }

    const cont = document.getElementById("btn-continue");
    cont.hidden = !hasRun;
    const solo = document.getElementById("btn-solo");
    const soloLabel = solo.querySelector("span");
    if (soloLabel) soloLabel.textContent = hasRun ? "重新开始" : "开始游戏";
    if (hasRun) {
      const run = profile.run;
      const p = run.players[0];
      const pct = Math.max(0, Math.round((p.door.hp / p.door.maxHp) * 100));
      document.getElementById("continue-sub").textContent = `第 ${run.wave} 波 · 门 ${pct}% · 金币 ${Math.floor(p.coins)}`;
    }
    const netHint = profile.cloudCode ? "房号联机 · 云存档已开启" : "房号联机 · 需要联网";
    const hintEl = document.getElementById("net-hint");
    if (hintEl) hintEl.textContent = netHint;
    const accountSub = document.getElementById("home-account-sub");
    if (accountSub) accountSub.textContent = profile.account?.qq ? `QQ ${maskQQ(profile.account.qq)}` : "登录 / 注册";
  }

  function renderSave(profile, cloud, statusText) {
    const codeEl = document.getElementById("save-code");
    codeEl.textContent = profile.cloudCode || "未生成";
    const state = document.getElementById("cloud-state");
    state.textContent = statusText || (cloud.enabled ? "云存档已就绪。" : "云存档未配置，记录只存在这台设备上。");
    document.getElementById("btn-upload").disabled = !cloud.enabled || !profile.cloudCode;
    document.getElementById("btn-download").disabled = !cloud.enabled || !profile.cloudCode;
  }

  function renderSettings(settings, name) {
    document.getElementById("switch-sound").setAttribute("aria-checked", String(Boolean(settings.sound)));
    document.getElementById("switch-music").setAttribute("aria-checked", String(settings.music !== false));
    const mildSwitch = document.getElementById("switch-mild");
    if (mildSwitch) mildSwitch.setAttribute("aria-checked", String(settings.mild !== false));
    document.getElementById("switch-vibrate").setAttribute("aria-checked", String(Boolean(settings.vibrate)));
    const input = document.getElementById("name-input");
    if (document.activeElement !== input) input.value = name || "";
  }

  /* ---------- 鬼怪库 ---------- */

  function buildBeastGrid() {
    const grid = document.getElementById("beast-grid");
    if (!grid || grid.dataset.built) return;
    grid.dataset.built = "1";
    for (const meta of BEASTS) {
      const def = GHOSTS[meta.type] || GHOSTS.wraith;
      const card = el("button", "beast-card");
      card.type = "button";
      card.dataset.beast = meta.type;
      const canvas = el("canvas", "beast-thumb");
      canvas.setAttribute("aria-hidden", "true");
      const body = el("span", "beast-card-body");
      const skill = GHOST_SKILLS[meta.type];
      body.append(
        el("b", "", def.name),
        el("span", "beast-card-trait", def.trait),
        el("span", "beast-card-skill", skill ? `技能 · ${skill.name}` : ""),
        el("span", "beast-card-from", `第 ${def.from} 波起`),
      );
      card.append(canvas, body);
      card.addEventListener("click", () => openBeast(meta.type));
      grid.append(card);
      beastCanvases.push({ type: meta.type, canvas });
    }
  }

  function beastStats(type) {
    const def = GHOSTS[type] || GHOSTS.wraith;
    const rows = [
      ["血量", def.hp, 2.3],
      ["伤害", def.dps, 1.35],
      ["速度", def.speed, 1.6],
      ["赏金", def.bounty, 2.1],
    ];
    const html = rows.map(([label, value, max]) => {
      const pct = Math.max(6, Math.min(100, Math.round((value / max) * 100)));
      return `<div class="beast-stat"><span>${label}</span><div class="beast-bar"><i style="width:${pct}%"></i></div><b>×${value.toFixed(2)}</b></div>`;
    });
    const tags = [];
    if (def.stunResist) tags.push(`闪光时间 -${Math.round(def.stunResist * 100)}%`);
    if (def.slowResist) tags.push(`冰霜减速 -${Math.round(def.slowResist * 100)}%`);
    if (def.enrage) tags.push("残血发狂");
    return `${html.join("")}${tags.length ? `<p class="beast-tags">${tags.join(" · ")}</p>` : ""}`;
  }

  function openBeast(type) {
    const def = GHOSTS[type] || GHOSTS.wraith;
    const meta = BEASTS.find((item) => item.type === type) || BEASTS[0];
    beastOpen = type;
    const grid = document.getElementById("beast-grid");
    const detail = document.getElementById("beast-detail");
    if (!grid || !detail) return;
    grid.hidden = true;
    detail.hidden = false;
    const rarity = def.weight >= 0.8 ? "常见" : def.weight >= 0.45 ? "少见" : "稀有";
    document.getElementById("beast-kicker").textContent = `第 ${def.from} 波起 · ${rarity}`;
    document.getElementById("beast-name").textContent = def.name;
    document.getElementById("beast-trait").textContent = def.trait;
    document.getElementById("beast-lore").textContent = meta.lore;
    document.getElementById("beast-stats").innerHTML = beastStats(type);
    const skill = GHOST_SKILLS[type];
    const skillBox = document.getElementById("beast-skill");
    if (skill && skillBox) {
      skillBox.style.setProperty("--skill", skill.color);
      document.getElementById("beast-skill-name").textContent = `${skill.name} · ${skill.title}`;
      document.getElementById("beast-skill-desc").textContent = skill.desc;
      document.getElementById("beast-skill-meta").textContent = `限时 ${skill.duration} 秒 · 连点 ${skill.needed} 次挣脱 · 冷却 ${skill.cooldown} 秒`;
    }
    document.getElementById("beast-tip").textContent = meta.tip;
    drawBestiary(performance.now() / 1000);
  }

  function closeBeast() {
    beastOpen = "";
    const grid = document.getElementById("beast-grid");
    const detail = document.getElementById("beast-detail");
    if (grid) grid.hidden = false;
    if (detail) detail.hidden = true;
    drawBestiary(performance.now() / 1000);
  }

  function drawBestiary(time) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (beastOpen) {
      const canvas = document.getElementById("beast-canvas");
      if (canvas && canvas.clientWidth > 0) {
        drawGhostPortrait(canvas, beastOpen, time, {
          w: canvas.clientWidth,
          h: canvas.clientHeight || 300,
          dpr,
          zoom: 1.08,
        });
      }
      return;
    }
    const grid = document.getElementById("beast-grid");
    if (!grid || grid.hidden) return;
    for (const item of beastCanvases) {
      if (!item.canvas.isConnected || item.canvas.clientWidth < 1) continue;
      drawGhostPortrait(item.canvas, item.type, time, {
        w: item.canvas.clientWidth,
        h: item.canvas.clientHeight || 138,
        dpr,
      });
    }
  }

  function startBestiary() {
    if (bestiaryRaf) return;
    function tick(now) {
      if (current !== "bestiary") {
        bestiaryRaf = 0;
        return;
      }
      if (now - bestiaryLast > 34) {
        bestiaryLast = now;
        drawBestiary(now / 1000);
      }
      bestiaryRaf = requestAnimationFrame(tick);
    }
    bestiaryRaf = requestAnimationFrame(tick);
  }

  function stopBestiary() {
    if (bestiaryRaf) cancelAnimationFrame(bestiaryRaf);
    bestiaryRaf = 0;
  }

  function renderBestiary() {
    buildBeastGrid();
    const grid = document.getElementById("beast-grid");
    const detail = document.getElementById("beast-detail");
    if (beastOpen) {
      if (grid) grid.hidden = true;
      if (detail) detail.hidden = false;
    } else {
      if (grid) grid.hidden = false;
      if (detail) detail.hidden = true;
    }
    drawBestiary(performance.now() / 1000);
  }

  /* ---------- 账号 ---------- */

  function setAuthMode(mode) {
    authMode = mode === "register" ? "register" : "login";
    const qteBtn = document.getElementById("qte-tap");
  if (qteBtn) {
    qteBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (!qteEl || qteEl.hidden) return;
      emit("struggle");
      qteBtn.classList.remove("tap");
      void qteBtn.offsetWidth;
      qteBtn.classList.add("tap");
    });
    qteBtn.addEventListener("click", (e) => {
      if (e.detail !== 0 || !qteEl || qteEl.hidden) return;
      emit("struggle");
    });
  }
  document.querySelectorAll("[data-auth-tab]").forEach((node) => {
      const on = node.dataset.authTab === authMode;
      node.classList.toggle("active", on);
      node.setAttribute("aria-selected", String(on));
    });
    const confirm = document.getElementById("auth-confirm-row");
    if (confirm) confirm.hidden = authMode !== "register";
    const pass = document.getElementById("auth-password");
    if (pass) pass.setAttribute("autocomplete", authMode === "register" ? "new-password" : "current-password");
    const text = document.getElementById("auth-submit-text");
    if (text) text.textContent = authMode === "register" ? "注册并登录" : "登录";
    const sub = document.getElementById("auth-submit-sub");
    if (sub) sub.textContent = authMode === "register" ? "注册后自动登录并绑定存档码" : "登录后带出账号的存档码";
    authError("");
  }

  function authError(message) {
    const box = document.getElementById("auth-error");
    if (!box) return;
    box.textContent = message || "";
    box.hidden = !message;
  }

  function authBusy(busy) {
    const btn = document.getElementById("auth-submit");
    if (!btn) return;
    btn.disabled = Boolean(busy);
    btn.classList.toggle("busy", Boolean(busy));
    const text = document.getElementById("auth-submit-text");
    if (text) text.textContent = busy ? "等一下…" : authMode === "register" ? "注册并登录" : "登录";
  }

  function renderAuth(account, note) {
    authAccount = account || null;
    const pass = document.getElementById("auth-password");
    const confirm = document.getElementById("auth-confirm");
    if (pass) pass.value = "";
    if (confirm) confirm.value = "";
    const guest = document.getElementById("auth-guest");
    const user = document.getElementById("auth-user");
    if (guest) guest.hidden = Boolean(authAccount);
    if (user) user.hidden = !authAccount;
    if (note) {
      const noteEl = document.getElementById("auth-note");
      if (noteEl) noteEl.textContent = note;
    }
    if (authAccount) {
      const qq = document.getElementById("auth-user-qq");
      if (qq) qq.textContent = `QQ ${authAccount.qq}`;
      const since = document.getElementById("auth-user-since");
      if (since) {
        const when = authAccount.createdAt ? new Date(authAccount.createdAt) : null;
        since.textContent = when && !Number.isNaN(when.getTime())
          ? `注册于 ${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}-${String(when.getDate()).padStart(2, "0")}`
          : "已登录";
      }
      const code = document.getElementById("auth-user-code");
      if (code) code.textContent = authAccount.cloudCode || "未绑定";
    }
    authError("");
  }

  function submitAuth() {
    if (document.getElementById("auth-submit")?.disabled) return;
    const qq = document.getElementById("auth-qq")?.value.trim() || "";
    const password = document.getElementById("auth-password")?.value || "";
    const confirm = document.getElementById("auth-confirm")?.value || "";
    if (!/^[1-9]\d{4,11}$/.test(qq)) {
      authError("QQ 号要填 5–12 位数字");
      return;
    }
    if (password.length < 6) {
      authError("密码至少 6 位");
      return;
    }
    if (authMode === "register" && password !== confirm) {
      authError("两次密码不一样");
      return;
    }
    authError("");
    emit("auth-submit", { mode: authMode, qq, password });
  }

  function setLobby({ code, isHost, hostName, guestName, status, canStart }) {
    document.getElementById("lobby-code").textContent = code || "------";
    document.getElementById("lobby-host-name").textContent = isHost ? hostName || "你" : hostName || "房主";
    document.getElementById("lobby-guest-name").textContent = isHost ? guestName || "等待室友" : hostName ? "已连接" : "连接中";
    document.getElementById("lobby-guest-sub").textContent = isHost
      ? guestName
        ? "已就位，可以开局"
        : "把房号发给他"
      : "已进入房间";
    const slot = document.getElementById("slot-guest");
    slot.classList.toggle("waiting", isHost ? !guestName : false);
    document.getElementById("lobby-status").textContent = status || "";
    document.getElementById("btn-start-duo").disabled = !canStart;
  }

  function showResult(result, isRecord) {
    const title = document.getElementById("over-title");
    const kicker = document.getElementById("over-kicker");
    if (result.mode === "duo") {
      if (result.won) {
        kicker.textContent = "室友先倒下了";
        title.textContent = "你活到了最后";
        title.classList.add("win");
      } else if (result.winner === null) {
        kicker.textContent = "同时被破门";
        title.textContent = "两扇门一起倒了";
        title.classList.remove("win");
      } else {
        kicker.textContent = "你的门先开了";
        title.textContent = "对手守到了最后";
        title.classList.remove("win");
      }
    } else {
      kicker.textContent = "守夜结束";
      title.textContent = "门被撞开了";
      title.classList.remove("win");
    }
    const stats = document.getElementById("over-stats");
    stats.innerHTML = "";
    const items = [
      [result.wave, "撑过波数"],
      [result.kills, "击杀"],
      [result.score, "得分"],
    ];
    for (const [v, label] of items) {
      const d = el("div", "over-stat");
      d.append(el("b", "", String(v)), el("span", "", label));
      stats.append(d);
    }
    document.getElementById("over-badge").hidden = !isRecord;
    document.getElementById("again-sub").textContent =
      result.mode === "duo" ? "回房间等室友一起" : "同样的规矩再来一次";
    show("over");
  }

  function setSound(on) {
    document.getElementById("btn-sound").classList.toggle("off", !on);
    const homeSound = document.getElementById("home-sound");
    if (homeSound) homeSound.classList.toggle("off", !on);
  }

  function disposeGame() {
    closeSheet();
    hideQte();
  }

  buildCards();
  buildChars();
  const homeSound = document.getElementById("home-sound");
  if (homeSound) homeSound.addEventListener("click", () => emit("toggle-sound"));
  document.querySelectorAll("[data-go]").forEach((node) => {
    node.addEventListener("click", () => {
      const go = node.dataset.go;
      if (go === "solo") {
        emit(node.id === "btn-continue" ? "continue" : "solo");
        return;
      }
      if (go === "home") {
        emit("leave");
        show("home");
        return;
      }
      if (go === "duo" && node.closest("#screen-lobby")) {
        emit("leave-lobby");
        show("duo");
        return;
      }
      show(go);
    });
  });

  document.querySelectorAll("[data-auth-tab]").forEach((node) => {
    node.addEventListener("click", () => setAuthMode(node.dataset.authTab));
  });
  document.getElementById("auth-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    submitAuth();
  });
  document.getElementById("btn-auth-logout")?.addEventListener("click", () => emit("auth-logout"));
  document.getElementById("beast-close")?.addEventListener("click", () => closeBeast());
  document.getElementById("btn-host").addEventListener("click", () => emit("host"));
  document.getElementById("btn-join").addEventListener("click", () => {
    const code = document.getElementById("join-code").value.trim().toUpperCase();
    if (code.length < 4) {
      toast("先填房号");
      return;
    }
    emit("join", code);
  });
  document.getElementById("join-code").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("btn-join").click();
  });
  document.getElementById("btn-start-duo").addEventListener("click", () => emit("start-duo"));
  document.getElementById("btn-copy-code").addEventListener("click", () => emit("copy-lobby"));
  document.getElementById("btn-again").addEventListener("click", () => emit("again"));
  document.getElementById("btn-home").addEventListener("click", () => {
    emit("leave");
    show("home");
  });
  document.getElementById("btn-pause").addEventListener("click", () => emit("pause"));
  document.getElementById("btn-resume").addEventListener("click", () => emit("resume"));
  document.getElementById("btn-quit").addEventListener("click", () => emit("quit"));
  document.getElementById("btn-sound").addEventListener("click", () => emit("toggle-sound"));
  document.getElementById("btn-gen-code").addEventListener("click", () => emit("gen-code"));
  document.getElementById("btn-copy-save").addEventListener("click", () => emit("copy-save"));
  document.getElementById("btn-upload").addEventListener("click", () => emit("upload"));
  document.getElementById("btn-download").addEventListener("click", () => emit("download"));
  document.getElementById("btn-restore").addEventListener("click", () => {
    const code = document.getElementById("restore-code").value.trim().toUpperCase();
    if (!code) {
      toast("先填存档码");
      return;
    }
    emit("restore", code);
  });
  document.getElementById("btn-wipe").addEventListener("click", () => emit("wipe"));
  document.getElementById("switch-sound").addEventListener("click", () => emit("toggle-sound"));
  document.getElementById("switch-vibrate").addEventListener("click", () => emit("toggle-vibrate"));
  document.getElementById("switch-music").addEventListener("click", () => emit("toggle-music"));
  document.getElementById("switch-mild")?.addEventListener("click", () => emit("toggle-mild"));
  document.getElementById("name-input").addEventListener("input", (e) => {
    emit("name", e.target.value);
  });
  sheetEl.addEventListener("click", (e) => {
    if (e.target === sheetEl) closeSheet();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (sheetOpen) closeSheet();
      else if (current === "game") emit("pause");
    }
  });

  return {
    on,
    show,
    toast,
    openSheet,
    closeSheet,
    setHud,
    renderActions,
    renderHome,
    renderSave,
    renderSettings,
    renderBestiary,
    renderAuth,
    authError,
    authBusy,
    setLobby,
    showResult,
    setSound,
    disposeGame,
    get screen() {
      return current;
    },
    get sheetOpen() {
      return sheetOpen;
    },
  };
}
