const KEY = "ghostdorm.profile.v1";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const DEFAULT_PROFILE = {
  v: 1,
  name: "",
  char: "",
  settings: { sound: true, vibrate: true, music: true, mild: true },
  stats: { bestWave: 0, bestScore: 0, runs: 0, wins: 0, kills: 0, seconds: 0 },
  cloudCode: "",
  lastSync: 0,
  account: null,
  run: null,
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function newCode(len = 10) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return clone(DEFAULT_PROFILE);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return clone(DEFAULT_PROFILE);
    return {
      ...clone(DEFAULT_PROFILE),
      ...parsed,
      settings: { ...DEFAULT_PROFILE.settings, ...(parsed.settings || {}) },
      stats: { ...DEFAULT_PROFILE.stats, ...(parsed.stats || {}) },
    };
  } catch {
    return clone(DEFAULT_PROFILE);
  }
}

export function persist(profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function wipe() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function applyResult(profile, result) {
  const stats = profile.stats;
  stats.runs += 1;
  stats.kills += result.kills;
  stats.seconds += result.time;
  if (result.won) stats.wins += 1;
  const record = result.wave > stats.bestWave;
  if (record) stats.bestWave = result.wave;
  if (result.score > stats.bestScore) stats.bestScore = result.score;
  return record;
}

export function cloudPayload(profile) {
  return {
    name: profile.name,
    settings: { sound: !!profile.settings.sound, vibrate: !!profile.settings.vibrate, music: !!profile.settings.music, mild: profile.settings.mild !== false },
    stats: { ...profile.stats },
    savedAt: Date.now(),
  };
}

export function mergeCloud(profile, payload) {
  if (!payload || typeof payload !== "object") return profile;
  const incoming = payload.stats || {};
  const stats = { ...profile.stats };
  for (const k of Object.keys(stats)) {
    if (typeof incoming[k] === "number" && Number.isFinite(incoming[k])) {
      stats[k] = Math.max(stats[k], incoming[k]);
    }
  }
  return {
    ...profile,
    stats,
    name: profile.name || payload.name || "",
    settings: { ...profile.settings, ...(payload.settings || {}) },
    lastSync: Date.now(),
  };
}
