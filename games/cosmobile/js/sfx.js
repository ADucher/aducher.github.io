// Ship sound: a low engine rumble that grows with speed, plus a booster roar while the pilot is thrusting.
// Everything is synthesized (no sound files). Loud in the NAV view, quieter everywhere else on the ship.
let ac = null, humGain, humOn = false, master, motorGain, motorOsc, motorOsc2, motorFilter, boostGain, boostFilter;

function noiseBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown noise
  return b;
}

function start() {
  if (ac) return;
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);

  // motor: two detuned low saws through a low-pass, plus rumbling noise
  motorFilter = ac.createBiquadFilter(); motorFilter.type = 'lowpass'; motorFilter.frequency.value = 220; motorFilter.Q.value = 4;
  motorGain = ac.createGain(); motorGain.gain.value = 0;
  motorOsc = ac.createOscillator(); motorOsc.type = 'sawtooth'; motorOsc.frequency.value = 42;
  motorOsc2 = ac.createOscillator(); motorOsc2.type = 'sawtooth'; motorOsc2.frequency.value = 43.3;
  const rumble = ac.createBufferSource(); rumble.buffer = noiseBuffer(ac); rumble.loop = true;
  const rumbleGain = ac.createGain(); rumbleGain.gain.value = 0.6;
  motorOsc.connect(motorFilter); motorOsc2.connect(motorFilter); rumble.connect(rumbleGain); rumbleGain.connect(motorFilter);
  motorFilter.connect(motorGain); motorGain.connect(master);

  // boosters: brighter noise roar through a band-pass
  const hiss = ac.createBufferSource(); hiss.buffer = noiseBuffer(ac); hiss.loop = true;
  boostFilter = ac.createBiquadFilter(); boostFilter.type = 'bandpass'; boostFilter.frequency.value = 500; boostFilter.Q.value = 0.8;
  boostGain = ac.createGain(); boostGain.gain.value = 0;
  hiss.connect(boostFilter); boostFilter.connect(boostGain); boostGain.connect(master);

  motorOsc.start(); motorOsc2.start(); rumble.start(); hiss.start();

  // ambient ship hum: soft low drone + air vents, slowly breathing. Always on while aboard.
  humGain = ac.createGain(); humGain.gain.value = 0; humGain.connect(ac.destination);
  const swell = ac.createGain(); swell.gain.value = 0.75; swell.connect(humGain);
  const humFilter = ac.createBiquadFilter(); humFilter.type = 'lowpass'; humFilter.frequency.value = 320; humFilter.connect(swell);
  [[55, 0.5], [55.4, 0.35], [110.2, 0.18], [165, 0.06]].forEach(([f, v]) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(humFilter); o.start();
  });
  const air = ac.createBufferSource(); air.buffer = noiseBuffer(ac); air.loop = true;
  const airF = ac.createBiquadFilter(); airF.type = 'bandpass'; airF.frequency.value = 900; airF.Q.value = 0.6;
  const airG = ac.createGain(); airG.gain.value = 0.05; air.connect(airF); airF.connect(airG); airG.connect(humGain); air.start(0.37);
  const lfo = ac.createOscillator(), lfoG = ac.createGain(); lfo.frequency.value = 0.09; lfoG.gain.value = 0.25;   // slow swell
  lfo.connect(lfoG); lfoG.connect(swell.gain); lfo.start();
  setAmbient(humOn);
}
// browsers only allow sound after the player touches the page
['pointerdown', 'keydown'].forEach((e) => addEventListener(e, () => { start(); if (ac && ac.state === 'suspended') ac.resume(); }, { capture: true }));

// call every frame. speed 0..1, thrust = boosters firing, inNav = the player is looking at the NAV screen
export function updateShipSound(speed, thrust, inNav) {
  if (!ac) return;
  const t = ac.currentTime, k = 0.12;
  master.gain.setTargetAtTime(inNav ? 0.55 : 0.14, t, 0.25);
  motorGain.gain.setTargetAtTime(speed > 0.01 ? 0.25 + speed * 0.55 : 0, t, k * 3);
  motorOsc.frequency.setTargetAtTime(40 + speed * 55, t, k * 2);
  motorOsc2.frequency.setTargetAtTime(41.3 + speed * 57, t, k * 2);
  motorFilter.frequency.setTargetAtTime(160 + speed * 520, t, k * 2);
  boostGain.gain.setTargetAtTime(thrust ? 0.55 : 0, t, thrust ? 0.06 : 0.18);
  boostFilter.frequency.setTargetAtTime(thrust ? 380 + speed * 700 + Math.random() * 80 : 300, t, 0.05);
}

// ambient hum on/off (on while the player is aboard)
export function setAmbient(on) {
  humOn = on;
  if (ac && humGain) humGain.gain.setTargetAtTime(on ? 0.25 : 0, ac.currentTime, 1.2);
}

// random terminal sounds around the ship: typing, disk drive seeks, data chatter, relay clicks
let clickBuf = null;
function out(vol) {
  const g = ac.createGain(); g.gain.value = vol;
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p); p.connect(ac.destination); } else g.connect(ac.destination);
  return g;
}
function click(dst, at, freq = 2500, len = 0.012, vol = 1) {   // one sharp mechanical tick
  if (!clickBuf) { clickBuf = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate); const d = clickBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.004)); }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = clickBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2; g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(dst); src.start(at); src.stop(at + len + 0.04);
}
const TERMINAL = {
  typing(t) {        // someone typing on a chunky keyboard
    const o = out(0.22); let at = t;
    for (let i = 0, n = 5 + Math.floor(Math.random() * 14); i < n; i++) { click(o, at, 1800 + Math.random() * 1500, 0.01, 0.6 + Math.random() * 0.4); at += 0.06 + Math.random() * 0.14 + (Math.random() < 0.12 ? 0.3 : 0); }
  },
  disk(t) {          // floppy / hard drive seeking
    const o = out(0.16); let at = t;
    for (let i = 0, n = 4 + Math.floor(Math.random() * 10); i < n; i++) { click(o, at, 600 + Math.random() * 400, 0.02, 1); at += 0.025 + Math.random() * 0.05; }
    const b = ac.createOscillator(), g = ac.createGain(); b.type = 'square'; b.frequency.value = 95; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; b.connect(f); f.connect(g); g.connect(o); b.start(t); b.stop(at + 0.15);
  },
  data(t) {          // modem-like data chatter from a console
    const o = out(0.025), d = 0.25 + Math.random() * 0.6, osc = ac.createOscillator(), g = ac.createGain();
    osc.type = 'square'; for (let x = t; x < t + d; x += 0.018) osc.frequency.setValueAtTime(Math.random() < 0.5 ? 1070 : 1270, x);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.01); g.gain.setValueAtTime(1, t + d - 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g); g.connect(o); osc.start(t); osc.stop(t + d + 0.02);
  },
  relay(t) {         // relay / switch clicks
    const o = out(0.3); click(o, t, 1200, 0.015, 1); if (Math.random() < 0.6) click(o, t + 0.08 + Math.random() * 0.1, 900, 0.015, 0.8);
  },
};
function terminalSound() {
  if (!ac || !humOn) return;
  const r = Math.random(), k = r < 0.4 ? 'typing' : r < 0.65 ? 'disk' : r < 0.85 ? 'relay' : 'data';
  TERMINAL[k](ac.currentTime + 0.02);
}
(function loop() { terminalSound(); setTimeout(loop, 3000 + Math.random() * 9000); })();

// SHLEEP: springy little jump
export function sfxJump() {
  if (!ac) return;
  const t = ac.currentTime + 0.005, o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = 'square'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.13);
  f.type = 'lowpass'; f.frequency.value = 2200;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(f); f.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.2);
}
