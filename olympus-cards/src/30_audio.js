/* ============================== SOUND =====================================
   Every sound is made in code with Web Audio, like Olympus Hunt's. Nothing plays until the first tap or key
   (browsers insist), and SND.muted is remembered with the library.
   ========================================================================== */
const SND = { ctx: null, out: null, noise: null, muted: false };

function sndInit() {
  if (SND.ctx) { if (SND.ctx.state === 'suspended') SND.ctx.resume().catch(() => {}); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = new C(), comp = ctx.createDynamicsCompressor(), out = ctx.createGain();
    comp.threshold.value = -14; comp.ratio.value = 4; out.gain.value = SND.muted ? 0 : .8;
    out.connect(comp); comp.connect(ctx.destination);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    Object.assign(SND, { ctx, out, noise: nb });
  } catch (e) { SND.ctx = null; }
}
function sndMute(m) { SND.muted = m; if (SND.out) SND.out.gain.setTargetAtTime(m ? 0 : .8, SND.ctx.currentTime, .02); }
const now = () => SND.ctx.currentTime;
const live = () => SND.ctx && !SND.muted && SND.ctx.state === 'running';

// a burst of filtered noise: paper, foil, air
function hiss(t, dur, vol, type, f0, f1 = f0, q = 1) {
  const s = SND.ctx.createBufferSource(), f = SND.ctx.createBiquadFilter(), g = SND.ctx.createGain();
  s.buffer = SND.noise; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.01, dur / 4)); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(SND.out); s.start(t, Math.random() * 1.5); s.stop(t + dur + .02);
}
// a note: wave type, frequency (and where it slides to), length, volume, attack
function tone(t, type, f0, dur, vol, f1 = f0, att = .005, dest = SND.out) {
  const o = SND.ctx.createOscillator(), g = SND.ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02); return o;
}
// a plucked string, a little like a lyre
function pluck(t, f, vol = .14, dur = .6) {
  const lp = SND.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.2, t + dur); lp.connect(SND.out);
  tone(t, 'triangle', f, dur, vol, f, .003, lp); tone(t, 'sawtooth', f * 1.003, dur * .5, vol * .25, f, .003, lp);
}
// a bell: a sine and a few inharmonic partials
function bell(t, f, vol = .1, dur = 1.4) { [[1, 1], [2.76, .35], [5.4, .15], [.5, .2]].forEach(([m, v]) => tone(t, 'sine', f * m, dur / Math.sqrt(m), vol * v, f * m, .002)); }
const NOTE = n => 440 * 2 ** ((n - 69) / 12);       // MIDI note to Hz

const SFX = {
  crinkle(speed) {                      // foil being torn: called as the tear moves, faster drag = brighter, louder
    if (!live()) return; const t = now(), v = Math.min(1, .25 + speed * .9);
    hiss(t, .025 + Math.random() * .03, .1 + v * .22, 'bandpass', 2200 + Math.random() * 3800 * v, 1800, 1.4);
    if (Math.random() < .5) hiss(t + .012, .02, .08 * v, 'highpass', 5000, 7000);
  },
  rip() {
    if (!live()) return; const t = now();
    hiss(t, .22, .55, 'bandpass', 1400, 5200, .8); hiss(t + .04, .18, .3, 'highpass', 3000, 8000);
    tone(t + .02, 'sine', 160, .16, .35, 55);
  },
  whoosh(vol = .2, dur = .25, f0 = 500, f1 = 2400) { if (live()) hiss(now(), dur, vol, 'bandpass', f0, f1, .7); },
  slide() { if (!live()) return; const t = now(); for (let i = 0; i < 5; i++) hiss(t + i * .045, .09, .12, 'bandpass', 900 + i * 260, 2400, 1.2); },
  flip() { if (!live()) return; const t = now(); hiss(t, .012, .35, 'highpass', 3000, 3000); hiss(t, .14, .18, 'bandpass', 700, 2600, .9); },
  thud() { if (!live()) return; const t = now(); tone(t, 'sine', 120, .1, .3, 50); hiss(t, .05, .15, 'lowpass', 900, 300); },
  tap() { if (live()) tone(now(), 'square', 1320, .04, .04, 990); },
  stamp() { if (!live()) return; const t = now(); tone(t, 'square', 523, .08, .06); tone(t + .07, 'square', 784, .14, .06); },
  // the moment before a big card turns: a hum that climbs. Returns a function that stops it.
  tell(r) {
    if (!live()) return () => {};
    const t = now(), ctx = SND.ctx, dur = { R: .55, E: .95, M: 1.6, D: 2.35 }[r] || .5, base = { R: 220, E: 196, M: 110, D: 82 }[r];
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(r === 'D' ? .18 : r === 'M' ? .16 : .1, t + dur); g.connect(SND.out);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.setValueAtTime(5, t); lfo.frequency.linearRampToValueAtTime(16, t + dur); lg.gain.value = .5; lfo.connect(lg);
    const oscs = [1, 1.5, 2.003].map(m => { const o = ctx.createOscillator(); o.type = m === 1 ? 'sawtooth' : 'sine'; o.frequency.setValueAtTime(base * m, t); o.frequency.exponentialRampToValueAtTime(base * m * 2, t + dur); return o; });
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(3000, t + dur); lp.connect(g);
    const trem = ctx.createGain(); trem.gain.value = .6; lg.connect(trem.gain); trem.connect(lp);
    oscs.forEach(o => { o.connect(trem); o.start(t); }); lfo.start(t);
    if (r === 'M' || r === 'D') hiss(t, dur, r === 'D' ? .16 : .12, 'bandpass', 300, r === 'D' ? 7000 : 4000, 2);
    return () => { const e = now(); g.gain.cancelScheduledValues(e); g.gain.setTargetAtTime(0, e, .03); oscs.forEach(o => o.stop(e + .2)); lfo.stop(e + .2); };
  },
  // the card turns over: the sound says how good it is
  reveal(r) {
    if (!live()) return; const t = now();
    if (r === 'C') { pluck(t, NOTE(67), .12); }
    else if (r === 'U') { pluck(t, NOTE(67), .12); pluck(t + .08, NOTE(74), .12); }
    else if (r === 'R') { [67, 71, 74, 79].forEach((n, i) => pluck(t + i * .06, NOTE(n), .13, .9)); bell(t + .24, NOTE(91), .05); hiss(t, .4, .1, 'highpass', 6000, 9000); }
    else if (r === 'E') {
      tone(t, 'sine', 90, .5, .35, 45); hiss(t, .5, .2, 'lowpass', 2000, 200);
      [62, 66, 69, 74, 78, 81].forEach((n, i) => pluck(t + .05 + i * .055, NOTE(n), .12, 1.2));
      [50, 57, 62, 66].forEach(n => tone(t + .1, 'sawtooth', NOTE(n), 1.8, .025, NOTE(n), .25));
      bell(t + .36, NOTE(86), .08, 2);
    } else if (r === 'D') {        // Divine: a choir of open fifths swells under a long fall of bells, like stars coming out
      tone(t, 'sine', 55, 2.4, .6, 27); hiss(t, 1.4, .35, 'lowpass', 4000, 150); hiss(t + .1, 1.3, .18, 'highpass', 5000, 11000);
      [38, 45, 50, 57, 62].forEach((n, i) => tone(t + .04 * i, 'sawtooth', NOTE(n), 4.2, .03, NOTE(n), .9));
      [62, 69, 74, 78, 81, 86, 90, 93, 98].forEach((n, i) => pluck(t + .15 + i * .07, NOTE(n), .12, 2));
      [98, 102, 105, 110, 105, 98].forEach((n, i) => bell(t + .8 + i * .2, NOTE(n), .06, 3));
    } else {
      tone(t, 'sine', 70, 1.4, .55, 28); hiss(t, .9, .4, 'lowpass', 3000, 120); hiss(t, .5, .25, 'highpass', 4000, 9000);
      [38, 45, 50, 57].forEach(n => tone(t + .05, 'sawtooth', NOTE(n), 3, .035, NOTE(n), .4));
      [62, 66, 69, 74, 78, 81, 86, 90].forEach((n, i) => pluck(t + .12 + i * .06, NOTE(n), .12, 1.6));
      [86, 93, 98].forEach((n, i) => bell(t + .5 + i * .18, NOTE(n), .08, 2.4));
    }
  },
  dup() { if (live()) pluck(now() + .05, NOTE(60), .06, .3); },
  gild() {                                        // a gilded card: a bright shower of coins and bells
    if (!live()) return; const t = now();
    [88, 91, 95, 100, 103, 107].forEach((n, i) => bell(t + i * .06, NOTE(n), .06, 1.4));
    for (let i = 0; i < 8; i++) { const f = NOTE(96 + (i % 4) * 3); tone(t + .05 + i * .045, 'square', f, .05, .02, f); }
    hiss(t, .5, .08, 'highpass', 6000, 10000);
  },
  /* ---- the shop and trades (step 4): every action has its own sound ---- */
  arm() { if (!live()) return; const t = now(); tone(t, 'square', 880, .035, .035, 880); tone(t + .05, 'square', 1175, .05, .035, 1175); },   // "tap again to confirm"
  no() { if (!live()) return; const t = now(); tone(t, 'square', 190, .09, .05, 150); tone(t + .1, 'square', 150, .14, .05, 110); },       // refused: a soft low buzz
  pick(on) { if (live()) tone(now(), 'triangle', on ? 990 : 660, .07, .07, on ? 1320 : 495); },                                              // a card picked for a trade, or put back
  gem(i = 0) {                                    // one gem: a bright glassy ping, a step higher each time
    if (!live()) return; const t = now() + i * .055, f = NOTE(84 + [0, 2, 4, 7, 9, 12, 14, 16][i % 8]);
    tone(t, 'sine', f, .25, .07, f); tone(t, 'sine', f * 2.01, .12, .025, f * 2.01); hiss(t, .04, .04, 'highpass', 7000, 9000);
  },
  sell(n = 1) {                                   // cards into the brazier: a whoosh, a crackle of flame, then the gems
    if (!live()) return; const t = now(), k = Math.min(8, Math.max(1, n));
    hiss(t, .3, .18, 'bandpass', 600, 2200, .8);
    for (let i = 0; i < 6; i++) hiss(t + .08 + i * .045 + Math.random() * .03, .05, .12, 'bandpass', 1500 + Math.random() * 2500, 900, 2);
    tone(t + .05, 'sine', 110, .3, .18, 70);
    for (let i = 0; i < k; i++) SFX.gem(i + 4);
  },
  forge() {                                       // three blows on the anvil, then the new card shimmers
    if (!live()) return; const t = now();
    [0, .26, .52].forEach((d, i) => { const f = 330 - i * 20; [[1, .14], [2.4, .06], [3.9, .04], [5.6, .025]].forEach(([m, v]) => tone(t + d, 'square', f * m, .32 / Math.sqrt(m), v, f * m * .99, .001)); hiss(t + d, .07, .2, 'highpass', 2500, 6000); tone(t + d, 'sine', 90, .12, .2, 50); });
    [72, 76, 79, 84].forEach((n, i) => bell(t + .85 + i * .07, NOTE(n), .06, 1.2));
  },
  buy() {                                         // a power-up: a rising chime and a puff of light
    if (!live()) return; const t = now();
    [64, 68, 71, 76, 80].forEach((n, i) => pluck(t + i * .05, NOTE(n), .11, .8)); bell(t + .26, NOTE(88), .07, 1.6);
    hiss(t, .35, .12, 'bandpass', 800, 5000, .8);
  },
  sent() { if (!live()) return; const t = now(); SFX.slide(); bell(t + .25, NOTE(79), .06, 1); },                     // an offer goes out
  traded() {                                      // a trade goes through: two plucks pass each other, then a chord
    if (!live()) return; const t = now();
    [[67, 74], [74, 67], [71, 79]].forEach(([a, b2], i) => { pluck(t + i * .09, NOTE(a), .11, .7); pluck(t + i * .09 + .03, NOTE(b2), .09, .7); });
    [67, 71, 74, 79].forEach(n => bell(t + .32, NOTE(n), .045, 1.6)); hiss(t, .3, .08, 'highpass', 5000, 9000);
  },
  declined() { if (!live()) return; const t = now(); pluck(t, NOTE(64), .09, .5); pluck(t + .1, NOTE(60), .09, .7); },
  drop() { if (!live()) return; const t = now(); hiss(t, .3, .14, 'bandpass', 2400, 600, .8); tone(t + .26, 'sine', 140, .12, .25, 60); },
};
