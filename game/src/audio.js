// Lantern Light: every sound is synthesised live with the Web Audio API; there are no audio
// files and nothing is fetched. A storm bed (wind that gusts, rain hiss, the sea's slow swell)
// starts on the first click or key press, as browsers require, and one-shot effects play on the
// world's events: click, pickup chime, door creak, lock clunk, oil squelch, drawer slide, lamp
// ignite, a cat's meow, footsteps on the stair, thunder, and the ship's horn at the end.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;

  function makeNoise() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function noiseSource(loop = false) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = loop;
    return src;
  }

  /** A gain envelope: up to `peak` over `attack` s, then down to silence by `end` s. */
  function env(start, peak, attack, end) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + end);
    return g;
  }

  function tone(type, freq, start, peak, attack, end, dest = master) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    const g = env(start, peak, attack, end);
    o.connect(g).connect(dest);
    o.start(start);
    o.stop(start + end + 0.05);
    return o;
  }

  function burst(start, filterType, freq, q, peak, attack, end) {
    const src = noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, start);
    f.Q.value = q;
    const g = env(start, peak, attack, end);
    src.connect(f).connect(g).connect(master);
    src.start(start, Math.random());
    src.stop(start + end + 0.05);
    return f;
  }

  function startStorm() {
    // Wind: band-passed noise whose pitch and loudness drift with two slow LFOs.
    const wind = noiseSource(true);
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 420;
    wf.Q.value = 0.8;
    const wg = ctx.createGain();
    wg.gain.value = 0.11;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 220;
    lfo.connect(lfoAmt).connect(wf.frequency);
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.13;
    const gustAmt = ctx.createGain();
    gustAmt.gain.value = 0.06;
    gust.connect(gustAmt).connect(wg.gain);
    wind.connect(wf).connect(wg).connect(master);
    // Rain: a soft high hiss.
    const rain = noiseSource(true);
    const rf = ctx.createBiquadFilter();
    rf.type = 'highpass';
    rf.frequency.value = 3200;
    const rg = ctx.createGain();
    rg.gain.value = 0.035;
    rain.connect(rf).connect(rg).connect(master);
    // Sea: low rumble swelling every few seconds.
    const sea = noiseSource(true);
    const sf = ctx.createBiquadFilter();
    sf.type = 'lowpass';
    sf.frequency.value = 260;
    const sg = ctx.createGain();
    sg.gain.value = 0.12;
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.16;
    const swellAmt = ctx.createGain();
    swellAmt.gain.value = 0.09;
    swell.connect(swellAmt).connect(sg.gain);
    sea.connect(sf).connect(sg).connect(master);
    for (const node of [wind, lfo, gust, rain, sea, swell]) node.start();
  }

  /** Create the audio graph on the first user gesture (and resume it if the tab suspended it). */
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ctx.destination);
      noise = makeNoise();
      startStorm();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  const SOUNDS = {
    click(t) {
      tone('sine', 880, t, 0.12, 0.004, 0.06);
    },
    pickup(t) {
      [880, 1320, 1760].forEach((f, i) => tone('triangle', f, t + i * 0.07, 0.16, 0.01, 0.5));
    },
    creak(t) {
      const o = tone('sawtooth', 95, t, 0.1, 0.08, 1.1);
      o.frequency.linearRampToValueAtTime(140, t + 0.35);
      o.frequency.linearRampToValueAtTime(80, t + 0.7);
      o.frequency.linearRampToValueAtTime(120, t + 1.05);
      burst(t, 'bandpass', 900, 4, 0.05, 0.05, 1.0);
    },
    unlock(t) {
      burst(t, 'bandpass', 2400, 6, 0.3, 0.002, 0.08);
      burst(t + 0.09, 'bandpass', 1600, 6, 0.25, 0.002, 0.1);
    },
    clunk(t) {
      const o = tone('sine', 140, t, 0.3, 0.004, 0.18);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.18);
      burst(t, 'lowpass', 900, 1, 0.2, 0.002, 0.12);
      burst(t + 0.14, 'bandpass', 1800, 5, 0.12, 0.002, 0.06);
    },
    oil(t) {
      const f = burst(t, 'bandpass', 500, 8, 0.25, 0.02, 0.45);
      f.frequency.exponentialRampToValueAtTime(1400, t + 0.4);
      [0, 0.12, 0.22].forEach((d) => {
        const o = tone('sine', 300, t + d, 0.12, 0.01, 0.09);
        o.frequency.exponentialRampToValueAtTime(160, t + d + 0.09);
      });
    },
    drawer(t) {
      burst(t, 'bandpass', 650, 2, 0.2, 0.05, 0.35);
      burst(t + 0.34, 'lowpass', 400, 1, 0.25, 0.003, 0.1);
    },
    ignite(t) {
      burst(t, 'highpass', 4000, 1, 0.35, 0.002, 0.05);
      burst(t + 0.18, 'highpass', 4000, 1, 0.35, 0.002, 0.05);
      const f = burst(t + 0.32, 'lowpass', 200, 1, 0.5, 0.15, 1.6);
      f.frequency.exponentialRampToValueAtTime(3500, t + 0.9);
      tone('sine', 110, t + 0.35, 0.25, 0.4, 2.2);
      [523, 659, 784, 1047].forEach((fr, i) => tone('triangle', fr, t + 0.6 + i * 0.12, 0.09, 0.02, 1.4));
    },
    meow(t) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(480, t);
      o.frequency.linearRampToValueAtTime(820, t + 0.16);
      o.frequency.linearRampToValueAtTime(560, t + 0.5);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 3;
      f.frequency.setValueAtTime(900, t);
      f.frequency.linearRampToValueAtTime(1600, t + 0.2);
      f.frequency.linearRampToValueAtTime(800, t + 0.5);
      const g = env(t, 0.12, 0.05, 0.55);
      o.connect(f).connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.6);
    },
    steps(t) {
      for (let i = 0; i < 4; i++) burst(t + i * 0.16, 'lowpass', 500, 1, 0.22, 0.004, 0.09);
    },
    scene() {},
    thunder(t) {
      const d = 0.4 + Math.random() * 0.6;
      const f = burst(t + d, 'lowpass', 300, 0.7, 0.55, 0.08, 2.8);
      f.frequency.exponentialRampToValueAtTime(90, t + d + 2.6);
    },
    horn(t) {
      for (const fr of [110, 111.5, 165]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = fr;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 520;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.09, t + 0.2);
        g.gain.setValueAtTime(0.09, t + 1.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
        o.connect(lp).connect(g).connect(master);
        o.start(t);
        o.stop(t + 2.1);
      }
    },
    won(t) {
      [392, 494, 587, 784].forEach((fr, i) => tone('triangle', fr, t + 0.3 + i * 0.18, 0.1, 0.02, 1.6));
    },
  };

  function play(name) {
    if (!ctx || muted || !SOUNDS[name]) return;
    SOUNDS[name](ctx.currentTime + 0.01);
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
    return muted;
  }

  return { unlock, play, toggleMute };
}
