/**
 * 程序化背景音乐。
 * 不用任何音频文件：和弦、铃音、低频、心跳、噪声全部由 WebAudio 现场合成。
 * 场景：home（宿舍夜）、lobby（等室友）、game（守夜）、over（结算）。
 * game 场景会随波次强度逐层加入脉冲、镲片和琶音。
 */

const A3 = 57;

function freq(semi, base = A3) {
  return 440 * Math.pow(2, (base + semi - 69) / 12);
}

const SCENES = {
  home: {
    tempo: 54,
    base: 45,
    chords: [
      [0, 3, 7, 14],
      [-4, 0, 3, 7],
      [5, 8, 12, 15],
      [-5, -1, 2, 5],
    ],
    pad: 0.055,
    bell: 0.5,
    bass: 0,
    drums: 0,
    creak: 0.5,
  },
  lobby: {
    tempo: 58,
    base: 45,
    chords: [
      [0, 3, 7, 14],
      [-4, 0, 3, 7],
      [5, 8, 12, 15],
      [-5, -1, 2, 5],
    ],
    pad: 0.042,
    bell: 0.28,
    bass: 0,
    drums: 0,
    creak: 0.25,
  },
  game: {
    tempo: 74,
    base: 45,
    chords: [
      [0, 3, 7],
      [-4, 0, 3],
      [5, 8, 12],
      [7, 11, 14],
    ],
    pad: 0.05,
    bell: 0.42,
    bass: 0.5,
    drums: 1,
    creak: 0.12,
  },
  over: {
    tempo: 46,
    base: 45,
    chords: [[0, 3, 7, 14]],
    pad: 0.06,
    bell: 0.22,
    bass: 0.18,
    drums: 0,
    creak: 0,
  },
};

export function createMusic() {
  let ac = null;
  let bus = null;
  let noiseBuf = null;
  let timer = null;
  let sceneGain = null;
  let sceneName = "home";
  let intensity = 0;
  let enabled = true;
  let paused = false;
  let nextBeat = 0;
  let beatIndex = 0;

  function scene() {
    return SCENES[sceneName] || SCENES.home;
  }

  function makeNoise(context) {
    const len = Math.floor(context.sampleRate * 2);
    const buf = context.createBuffer(1, len, context.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.92 + white * 0.08;
      data[i] = last * 2.4;
    }
    return buf;
  }

  function pad(t, semis, dur, gain) {
    if (!ac || !sceneGain) return;
    for (const semi of semis) {
      const f = freq(semi, scene().base);
      for (const det of [-4, 4]) {
        const o = ac.createOscillator();
        const g = ac.createGain();
        const filter = ac.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(420 + intensity * 520, t);
        filter.Q.value = 0.6;
        o.type = "sawtooth";
        o.frequency.setValueAtTime(f, t);
        o.detune.setValueAtTime(det, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain, t + dur * 0.32);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(filter);
        filter.connect(g);
        g.connect(sceneGain);
        o.start(t);
        o.stop(t + dur + 0.08);
      }
    }
  }

  function bell(t, semi, gain) {
    if (!ac || !sceneGain) return;
    const f = freq(semi, scene().base + 12);
    for (const [mult, amp] of [
      [1, 1],
      [2.01, 0.3],
      [3.02, 0.12],
    ]) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f * mult, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 + 2.2 / mult);
      o.connect(g);
      g.connect(sceneGain);
      o.start(t);
      o.stop(t + 2.4);
    }
  }

  function sub(t, semi, dur, gain) {
    if (!ac || !sceneGain) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq(semi, scene().base - 12), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(sceneGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function thump(t, gain) {
    if (!ac || !sceneGain || !noiseBuf) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(72, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(sceneGain);
    o.start(t);
    o.stop(t + 0.36);

    const src = ac.createBufferSource();
    const filter = ac.createBiquadFilter();
    const ng = ac.createGain();
    src.buffer = noiseBuf;
    filter.type = "lowpass";
    filter.frequency.value = 180;
    ng.gain.setValueAtTime(gain * 0.5, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(sceneGain);
    src.start(t);
    src.stop(t + 0.2);
  }

  function hat(t, gain) {
    if (!ac || !sceneGain || !noiseBuf) return;
    const src = ac.createBufferSource();
    const filter = ac.createBiquadFilter();
    const g = ac.createGain();
    src.buffer = noiseBuf;
    filter.type = "highpass";
    filter.frequency.value = 6800;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(filter);
    filter.connect(g);
    g.connect(sceneGain);
    src.start(t);
    src.stop(t + 0.1);
  }

  function creak(t, gain) {
    if (!ac || !sceneGain || !noiseBuf) return;
    const src = ac.createBufferSource();
    const filter = ac.createBiquadFilter();
    const g = ac.createGain();
    src.buffer = noiseBuf;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.linearRampToValueAtTime(760, t + 1.1);
    filter.Q.value = 9;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    src.connect(filter);
    filter.connect(g);
    g.connect(sceneGain);
    src.start(t);
    src.stop(t + 1.6);
  }

  function scheduleBeat(t, step) {
    const cfg = scene();
    const local = step % 16;
    const bar = Math.floor(step / 4);
    if (step % 4 === 0) {
      const chord = cfg.chords[bar % cfg.chords.length];
      pad(t, chord, (60 / cfg.tempo) * 4 * 1.12, cfg.pad);
      if (cfg.bass) sub(t, chord[0] - 12, 3.2, 0.05 + cfg.bass * 0.03);
      if (cfg.creak && Math.random() < cfg.creak * 0.35) creak(t + 0.2, 0.018);
    }

    if (sceneName === "game") {
      if (local === 0 || local === 6 || local === 10) sub(t, scene().chords[bar % 4][0], 0.55, 0.05 + intensity * 0.03);
      if (local % 4 === 0) thump(t, 0.06 + intensity * 0.09);
      if (local % 2 === 0 && intensity > 0.28) hat(t, 0.008 + intensity * 0.02);
      if (intensity > 0.5 && local % 2 === 1) {
        const scale = [0, 3, 5, 7, 10, 12, 15, 19];
        bell(t, scale[(local + bar) % scale.length] + 12, 0.012 + intensity * 0.014);
      }
    }

    if (local === 0 || local === 8) {
      if (cfg.bell > 0) {
        const scale = [0, 3, 7, 10, 14];
        const pick = scale[(bar + local / 8) % scale.length];
        bell(t, pick, 0.03 * cfg.bell);
      }
    }
    if (local === 14 && cfg.bell > 0.4) {
      bell(t, 10, 0.018 * cfg.bell);
    }
  }

  function tick() {
    if (!ac || !sceneGain) return;
    const now = ac.currentTime;
    if (nextBeat < now - 0.6) nextBeat = now + 0.08;
    const beatDur = 60 / (scene().tempo + (sceneName === "game" ? intensity * 10 : 0));
    while (nextBeat < now + 0.45) {
      scheduleBeat(nextBeat, beatIndex);
      beatIndex += 1;
      nextBeat += beatDur;
    }
  }

  function startLoop() {
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 120);
    tick();
  }

  function applyScene() {
    if (!ac || !bus) return;
    const old = sceneGain;
    if (old) {
      old.gain.cancelScheduledValues(ac.currentTime);
      old.gain.setValueAtTime(old.gain.value, ac.currentTime);
      old.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 1.1);
      setTimeout(() => {
        try {
          old.disconnect();
        } catch {
          /* ignore */
        }
      }, 4200);
    }
    sceneGain = ac.createGain();
    sceneGain.gain.setValueAtTime(0.0001, ac.currentTime);
    sceneGain.gain.linearRampToValueAtTime(paused ? 0.2 : 1, ac.currentTime + 2.2);
    sceneGain.connect(bus);
    beatIndex = 0;
    nextBeat = ac.currentTime + 0.12;
    startLoop();
  }

  function setScene(name) {
    if (!SCENES[name] || name === sceneName) return;
    sceneName = name;
    if (ac) applyScene();
  }

  function attach(context, destination) {
    ac = context;
    bus = destination;
    noiseBuf = makeNoise(ac);
    applyScene();
  }

  let duckTimer = 0;

  function duck(seconds = 3) {
    if (!ac || !sceneGain) return;
    const target = sceneGain;
    const now = ac.currentTime;
    const base = paused ? 0.2 : 1;
    target.gain.cancelScheduledValues(now);
    target.gain.setValueAtTime(target.gain.value, now);
    target.gain.linearRampToValueAtTime(base * 0.22, now + 0.18);
    const token = ++duckTimer;
    setTimeout(() => {
      if (token !== duckTimer || !ac || sceneGain !== target) return;
      const t = ac.currentTime;
      target.gain.cancelScheduledValues(t);
      target.gain.setValueAtTime(target.gain.value, t);
      target.gain.linearRampToValueAtTime(paused ? 0.2 : 1, t + 1.2);
    }, Math.max(400, seconds * 1000));
  }

  function setIntensity(v) {
    intensity = Math.max(0, Math.min(1, Number(v) || 0));
  }

  function setPaused(v) {
    paused = Boolean(v);
    if (!ac || !sceneGain) return;
    const now = ac.currentTime;
    sceneGain.gain.cancelScheduledValues(now);
    sceneGain.gain.setValueAtTime(sceneGain.gain.value, now);
    sceneGain.gain.linearRampToValueAtTime(paused ? 0.2 : 1, now + 0.9);
  }

  function setEnabled(v) {
    enabled = Boolean(v);
    if (!ac || !bus) return;
    const now = ac.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(enabled ? 0.32 : 0.0001, now + 0.6);
  }

  return {
    attach,
    setScene,
    setIntensity,
    setPaused,
    duck,
    setEnabled,
    get scene() {
      return sceneName;
    },
    get playing() {
      return Boolean(ac && timer);
    },
  };
}
