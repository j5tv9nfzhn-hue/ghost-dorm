import { createMusic } from "./music.js";

const SHOT_GAP = 0.045;

export function createAudio() {
  let ac = null;
  let master = null;
  let musicBus = null;
  let noiseBuf = null;
  let enabled = true;
  let musicOn = true;
  const music = createMusic();
  const last = new Map();

  function ensure() {
    if (ac) return ac;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ac = new Ctor();
    master = ac.createGain();
    master.gain.value = 0.55;
    master.connect(ac.destination);
    musicBus = ac.createGain();
    musicBus.gain.value = musicOn ? 0.32 : 0.0001;
    musicBus.connect(master);
    music.attach(ac, musicBus);
    music.setEnabled(musicOn);
    const len = Math.floor(ac.sampleRate * 0.5);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ac;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === "suspended") c.resume();
  }

  function tone({ freq = 440, to = 0, dur = 0.14, type = "sine", gain = 0.2, delay = 0 }) {
    const c = ensure();
    if (!c || !enabled) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.14, gain = 0.2, freq = 1200, q = 1, type = "bandpass", delay = 0 }) {
    const c = ensure();
    if (!c || !enabled || !noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function gate(key, gap) {
    const now = performance.now() / 1000;
    const prev = last.get(key) || 0;
    if (now - prev < gap) return false;
    last.set(key, now);
    return true;
  }

  function play(name) {
    if (!enabled) return;
    switch (name) {
      case "ui":
        tone({ freq: 620, to: 760, dur: 0.06, type: "triangle", gain: 0.1 });
        break;
      case "build":
        if (!gate("build", 0.06)) return;
        tone({ freq: 210, to: 130, dur: 0.16, type: "square", gain: 0.13 });
        noise({ dur: 0.16, gain: 0.12, freq: 900 });
        break;
      case "upgrade":
        tone({ freq: 320, to: 640, dur: 0.18, type: "triangle", gain: 0.14 });
        tone({ freq: 640, to: 960, dur: 0.16, type: "sine", gain: 0.09, delay: 0.06 });
        break;
      case "coin":
        if (!gate("coin", 0.08)) return;
        tone({ freq: 1050, to: 1550, dur: 0.09, type: "triangle", gain: 0.08 });
        break;
      case "shot:gun":
        if (!gate("gun", SHOT_GAP)) return;
        noise({ dur: 0.05, gain: 0.07, freq: 2200, q: 0.8 });
        tone({ freq: 900, to: 300, dur: 0.05, type: "square", gain: 0.05 });
        break;
      case "shot:frost":
        if (!gate("frost", SHOT_GAP * 2)) return;
        tone({ freq: 1500, to: 900, dur: 0.12, type: "sine", gain: 0.06 });
        break;
      case "shot:tesla":
        if (!gate("tesla", SHOT_GAP * 2)) return;
        noise({ dur: 0.1, gain: 0.06, freq: 3200, q: 3 });
        break;
      case "hit":
        if (!gate("hit", 0.12)) return;
        noise({ dur: 0.18, gain: 0.16, freq: 380, q: 0.7, type: "lowpass" });
        break;
      case "kill":
        if (!gate("kill", 0.06)) return;
        noise({ dur: 0.22, gain: 0.09, freq: 700, q: 1.4 });
        tone({ freq: 420, to: 180, dur: 0.2, type: "sine", gain: 0.06 });
        break;
      case "wave":
        tone({ freq: 120, to: 90, dur: 1.1, type: "sawtooth", gain: 0.09 });
        tone({ freq: 60, to: 48, dur: 1.4, type: "sine", gain: 0.12 });
        break;
      case "flash":
        noise({ dur: 0.35, gain: 0.16, freq: 4200, q: 0.5, type: "highpass" });
        tone({ freq: 1800, to: 700, dur: 0.3, type: "sine", gain: 0.07 });
        break;
      case "shield":
        tone({ freq: 240, to: 520, dur: 0.35, type: "triangle", gain: 0.1 });
        break;
      case "dead":
        tone({ freq: 220, to: 55, dur: 1.2, type: "sawtooth", gain: 0.16 });
        noise({ dur: 1.0, gain: 0.12, freq: 200, type: "lowpass" });
        break;
      case "breach":
        tone({ freq: 96, to: 38, dur: 0.7, type: "sawtooth", gain: 0.15 });
        noise({ dur: 0.55, gain: 0.18, freq: 260, q: 0.7, type: "lowpass" });
        break;
      case "drain":
        if (!gate("drain", 0.3)) return;
        tone({ freq: 210, to: 120, dur: 0.22, type: "triangle", gain: 0.055 });
        noise({ dur: 0.2, gain: 0.05, freq: 420, q: 1.2, type: "lowpass" });
        break;
      case "win":
        [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.24, type: "triangle", gain: 0.11, delay: i * 0.11 }));
        break;
      case "lose":
        [392, 330, 262].forEach((f, i) => tone({ freq: f, dur: 0.32, type: "sine", gain: 0.12, delay: i * 0.16 }));
        break;
      default:
        break;
    }
  }

  return {
    unlock,
    play,
    setEnabled(v) {
      enabled = !!v;
      if (master) master.gain.value = enabled ? 0.55 : 0;
    },
    setScene(name) {
      music.setScene(name);
    },
    setIntensity(v) {
      music.setIntensity(v);
    },
    setPaused(v) {
      music.setPaused(v);
    },
    setMusicEnabled(v) {
      musicOn = !!v;
      if (musicBus) {
        const t = ac.currentTime;
        musicBus.gain.cancelScheduledValues(t);
        musicBus.gain.setValueAtTime(musicBus.gain.value, t);
        musicBus.gain.linearRampToValueAtTime(musicOn ? 0.32 : 0.0001, t + 0.5);
      }
      music.setEnabled(musicOn);
    },
    get enabled() {
      return enabled;
    },
    get musicEnabled() {
      return musicOn;
    },
  };
}
