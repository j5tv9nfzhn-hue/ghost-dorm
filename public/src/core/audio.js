import { createMusic } from "./music.js";

const SHOT_GAP = 0.045;

export function createAudio() {
  let ac = null;
  let master = null;
  let masterFilter = null;
  let musicBus = null;
  let noiseBuf = null;
  let enabled = true;
  let musicOn = true;
  let mild = true;
  const music = createMusic();
  const last = new Map();

  function ensure() {
    if (ac) return ac;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ac = new Ctor();
    master = ac.createGain();
    master.gain.value = 0.55;
    masterFilter = ac.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.value = mild ? 9000 : 16000;
    master.connect(masterFilter);
    masterFilter.connect(ac.destination);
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

  function entrance(kind, elite = false) {
    if (!enabled || !gate(`entrance:${kind}`, 7)) return;
    music.duck(3.4);
    switch (kind) {
      case "wraith":
        // 裂口：先是一声抓门，再是两条不和谐的铜管
        noise({ dur: 0.5, gain: 0.11, freq: 1800, q: 1.4, type: "bandpass" });
        tone({ freq: 466, to: 415, dur: 1.2, type: "sawtooth", gain: 0.06 });
        tone({ freq: 440, to: 392, dur: 1.5, type: "sawtooth", gain: 0.045, delay: 0.18 });
        tone({ freq: 92, to: 58, dur: 1.6, type: "sine", gain: 0.08, delay: 0.1 });
        noise({ dur: 0.9, gain: 0.035, freq: 620, q: 0.7, type: "bandpass", delay: 0.7 });
        break;
      case "shade":
        // 长腿：一串很快的高音，像脚步从走廊尽头逼近
        [1180, 1480, 1760, 2210].forEach((f, i) =>
          tone({ freq: f, to: f * 0.92, dur: 0.16, type: "triangle", gain: 0.055, delay: i * 0.11 }),
        );
        noise({ dur: 0.7, gain: 0.05, freq: 3200, q: 0.5, type: "highpass", delay: 0.1 });
        tone({ freq: 180, to: 120, dur: 1.2, type: "sine", gain: 0.04, delay: 0.2 });
        break;
      case "hulk":
        // 缝合：三下低频砸地，越来越近
        [0, 0.42, 0.86].forEach((d, i) => {
          tone({ freq: 92 - i * 8, to: 40, dur: 0.55, type: "sawtooth", gain: 0.1 + i * 0.02, delay: d });
          noise({ dur: 0.4, gain: 0.09, freq: 180, q: 0.8, type: "lowpass", delay: d });
        });
        tone({ freq: 54, to: 42, dur: 2.4, type: "sine", gain: 0.1, delay: 0.05 });
        break;
      case "sadako":
        // 贞子：水声、下降的铃音、电视失谐
        noise({ dur: 1.5, gain: 0.075, freq: 900, q: 0.8, type: "lowpass" });
        tone({ freq: 233, to: 218, dur: 1.3, type: "triangle", gain: 0.035, delay: 0.1 });
        [880, 740, 622, 523].forEach((f, i) =>
          tone({ freq: f, to: f * 0.94, dur: 0.75, type: "sine", gain: 0.055, delay: 0.32 + i * 0.34 }),
        );
        tone({ freq: 108, to: 58, dur: 3.2, type: "sine", gain: 0.075, delay: 0.2 });
        noise({ dur: 0.25, gain: 0.06, freq: 3800, q: 3.5, type: "bandpass", delay: 1.35 });
        break;
      case "bixian":
        // 笔仙：五声音阶的拨弦，纸页翻动
        [660, 784, 990, 1320, 990].forEach((f, i) =>
          tone({ freq: f, to: f * 1.01, dur: 0.42, type: "triangle", gain: 0.05, delay: 0.12 + i * 0.2 }),
        );
        for (let i = 0; i < 4; i += 1) {
          noise({ dur: 0.12, gain: 0.03, freq: 4200 + i * 400, q: 3, type: "bandpass", delay: 0.22 + i * 0.24 });
        }
        tone({ freq: 196, to: 174, dur: 1.8, type: "sine", gain: 0.035, delay: 0.3 });
        break;
      case "bride":
        // 鬼新娘：小调婚礼铃、低锣、红盖头的布料摩擦
        [1568, 1480, 1318, 1174].forEach((f, i) =>
          tone({ freq: f, to: f * 0.97, dur: 0.9, type: "sine", gain: 0.04, delay: 0.1 + i * 0.26 }),
        );
        tone({ freq: 96, to: 48, dur: 3.0, type: "sine", gain: 0.09, delay: 0.05 });
        tone({ freq: 392, to: 330, dur: 1.8, type: "triangle", gain: 0.03, delay: 0.45 });
        noise({ dur: 1.4, gain: 0.035, freq: 1200, q: 0.6, type: "bandpass", delay: 0.8 });
        break;
      default:
        break;
    }
    if (elite) {
      tone({ freq: 58, to: 34, dur: 1.8, type: "sawtooth", gain: 0.08, delay: 0.1 });
      noise({ dur: 0.8, gain: 0.04, freq: 420, q: 0.7, type: "lowpass", delay: 0.2 });
    }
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
      case "spawn:wraith":
        if (!gate("spawn-wraith", 0.55)) return;
        noise({ dur: 0.5, gain: 0.045, freq: 1100, q: 0.9, type: "bandpass" });
        tone({ freq: 150, to: 78, dur: 0.8, type: "sine", gain: 0.035 });
        break;
      case "spawn:shade":
        if (!gate("spawn-shade", 0.5)) return;
        noise({ dur: 0.32, gain: 0.045, freq: 2600, q: 0.5, type: "highpass" });
        tone({ freq: 720, to: 210, dur: 0.32, type: "triangle", gain: 0.028 });
        break;
      case "spawn:hulk":
        if (!gate("spawn-hulk", 0.7)) return;
        tone({ freq: 86, to: 42, dur: 0.75, type: "sawtooth", gain: 0.075 });
        noise({ dur: 0.45, gain: 0.06, freq: 170, q: 0.8, type: "lowpass" });
        break;
      case "spawn:sadako":
        if (!gate("spawn-sadako", 0.9)) return;
        noise({ dur: 0.75, gain: 0.055, freq: 1700, q: 0.65, type: "bandpass" });
        tone({ freq: 108, to: 58, dur: 1.15, type: "sine", gain: 0.06 });
        tone({ freq: 233, to: 218, dur: 1.0, type: "triangle", gain: 0.018, delay: 0.16 });
        break;
      case "spawn:bixian":
        if (!gate("spawn-bixian", 0.75)) return;
        noise({ dur: 0.28, gain: 0.04, freq: 3400, q: 1.8, type: "bandpass" });
        noise({ dur: 0.16, gain: 0.03, freq: 5400, q: 3.2, type: "bandpass", delay: 0.13 });
        noise({ dur: 0.1, gain: 0.025, freq: 4800, q: 4, type: "bandpass", delay: 0.3 });
        tone({ freq: 392, to: 362, dur: 0.9, type: "sine", gain: 0.016, delay: 0.08 });
        break;
      case "spawn:bride":
        if (!gate("spawn-bride", 0.9)) return;
        tone({ freq: 1568, to: 1500, dur: 1.4, type: "sine", gain: 0.028 });
        tone({ freq: 784, to: 760, dur: 1.6, type: "sine", gain: 0.03, delay: 0.04 });
        tone({ freq: 96, to: 54, dur: 0.9, type: "sine", gain: 0.05, delay: 0.05 });
        noise({ dur: 0.35, gain: 0.025, freq: 900, q: 0.6 });
        break;
      case "qte:start":
        tone({ freq: 92, to: 46, dur: 0.75, type: "sawtooth", gain: 0.14 });
        noise({ dur: 0.55, gain: 0.12, freq: 500, q: 0.7, type: "lowpass" });
        tone({ freq: 740, to: 520, dur: 0.3, type: "triangle", gain: 0.04, delay: 0.08 });
        break;
      case "qte:tap":
        if (!gate("qte-tap", 0.028)) return;
        tone({ freq: 740 + Math.random() * 220, to: 560, dur: 0.05, type: "square", gain: 0.035 });
        noise({ dur: 0.035, gain: 0.025, freq: 2600, q: 2 });
        break;
      case "qte:success":
        [523, 659, 784, 1046].forEach((f, i) =>
          tone({ freq: f, dur: 0.18, type: "triangle", gain: 0.075, delay: i * 0.07 }),
        );
        noise({ dur: 0.22, gain: 0.04, freq: 2200, q: 1.2, type: "bandpass" });
        break;
      case "qte:fail":
        tone({ freq: 180, to: 44, dur: 1.0, type: "sawtooth", gain: 0.15 });
        noise({ dur: 0.8, gain: 0.16, freq: 240, q: 0.8, type: "lowpass" });
        tone({ freq: 300, to: 150, dur: 0.6, type: "square", gain: 0.05, delay: 0.1 });
        break;
      case "spawn:elite":
        tone({ freq: 58, to: 34, dur: 1.2, type: "sawtooth", gain: 0.08 });
        tone({ freq: 330, to: 220, dur: 0.9, type: "triangle", gain: 0.03 });
        noise({ dur: 0.5, gain: 0.04, freq: 500, q: 0.7, type: "lowpass" });
        break;
      case "attack:wraith":
        if (!gate("atk-wraith", 0.1)) return;
        noise({ dur: 0.16, gain: 0.1, freq: 2400, q: 1.2, type: "bandpass" });
        tone({ freq: 220, to: 120, dur: 0.12, type: "square", gain: 0.035 });
        break;
      case "attack:shade":
        if (!gate("atk-shade", 0.1)) return;
        noise({ dur: 0.1, gain: 0.07, freq: 3300, q: 2, type: "bandpass" });
        break;
      case "attack:hulk":
        if (!gate("atk-hulk", 0.14)) return;
        tone({ freq: 92, to: 46, dur: 0.3, type: "sawtooth", gain: 0.12 });
        noise({ dur: 0.26, gain: 0.1, freq: 220, q: 0.8, type: "lowpass" });
        break;
      case "attack:sadako":
        if (!gate("atk-sadako", 0.14)) return;
        noise({ dur: 0.3, gain: 0.08, freq: 520, q: 0.8, type: "lowpass" });
        tone({ freq: 240, to: 74, dur: 0.32, type: "sine", gain: 0.055 });
        break;
      case "attack:bixian":
        if (!gate("atk-bixian", 0.12)) return;
        noise({ dur: 0.12, gain: 0.06, freq: 4600, q: 3, type: "bandpass" });
        noise({ dur: 0.08, gain: 0.04, freq: 5200, q: 4, type: "bandpass", delay: 0.09 });
        break;
      case "attack:bride":
        if (!gate("atk-bride", 0.16)) return;
        tone({ freq: 1244, to: 1180, dur: 0.4, type: "sine", gain: 0.035 });
        tone({ freq: 196, to: 120, dur: 0.26, type: "triangle", gain: 0.05 });
        noise({ dur: 0.16, gain: 0.05, freq: 700, q: 1.1 });
        break;
      case "feast":
        if (!gate("feast", 0.45)) return;
        tone({ freq: 74, to: 58, dur: 0.5, type: "sine", gain: 0.035 });
        noise({ dur: 0.35, gain: 0.022, freq: 340, q: 1.4, type: "lowpass" });
        break;
      case "kill:wraith":
        if (!gate("kill", 0.06)) return;
        noise({ dur: 0.22, gain: 0.07, freq: 700, q: 1.4 });
        tone({ freq: 420, to: 180, dur: 0.2, type: "sine", gain: 0.05 });
        break;
      case "kill:shade":
        noise({ dur: 0.24, gain: 0.06, freq: 2800, q: 1.6, type: "bandpass" });
        break;
      case "kill:hulk":
        tone({ freq: 70, to: 36, dur: 0.45, type: "sawtooth", gain: 0.1 });
        noise({ dur: 0.4, gain: 0.08, freq: 200, q: 0.8, type: "lowpass" });
        break;
      case "kill:sadako":
        noise({ dur: 0.55, gain: 0.045, freq: 1500, q: 0.9, type: "bandpass" });
        tone({ freq: 300, to: 60, dur: 0.6, type: "sine", gain: 0.03 });
        break;
      case "kill:bixian":
        noise({ dur: 0.22, gain: 0.035, freq: 3800, q: 2.2, type: "bandpass" });
        noise({ dur: 0.18, gain: 0.025, freq: 5000, q: 3, type: "bandpass", delay: 0.12 });
        break;
      case "kill:bride":
        tone({ freq: 1318, to: 980, dur: 0.7, type: "sine", gain: 0.028 });
        tone({ freq: 660, to: 494, dur: 0.8, type: "sine", gain: 0.02, delay: 0.06 });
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
    entrance,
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
    setMild(v) {
      mild = !!v;
      if (masterFilter && ac) {
        masterFilter.frequency.cancelScheduledValues(ac.currentTime);
        masterFilter.frequency.setTargetAtTime(mild ? 9000 : 16000, ac.currentTime, 0.08);
      }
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
    get mild() {
      return mild;
    },
  };
}
