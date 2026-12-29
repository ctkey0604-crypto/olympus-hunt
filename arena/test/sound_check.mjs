// Sound, as far as a machine can tell: every sound the game asks for exists, and in a real match you hear music and the
// world, more of it when enemies are close, footsteps only when somebody walks, and nothing at all in a hidden tab.
// (Whether it's any good needs ears: `node tools/record_music.mjs`.)   node test/sound_check.mjs   (about 55 s)
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '../build.mjs';
const HERE = join(dirname(fileURLToPath(import.meta.url)), '..'), { chromium } = createRequire(import.meta.url)('playwright');
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };

// ---- names ----
const src = Object.fromEntries(readdirSync(join(HERE, 'src/client')).map(f => [f, readFileSync(join(HERE, 'src/client', f), 'utf8')]));
const { SOUNDS } = await import('../src/client/audio.js'), have = new Set(Array.isArray(SOUNDS) ? SOUNDS : Object.keys(SOUNDS)), want = new Set();
for (const [f, s] of Object.entries(src)) if (f !== 'audio.js') for (const m of s.matchAll(/\b(?:play|sfx)\(([^;]*?)[,)]/g)) for (const q of m[1].matchAll(/(?<![=!]= ?)'([a-zA-Z]+)'/g)) want.add(q[1]);
for (const m of src['main.js'].match(/const STEP = \{[^}]*\}/)[0].matchAll(/'(\w+)'/g)) want.add(m[1]);
const lost = [...want].filter(n => !have.has(n) && !/^(hearth|wood|stone|quarry|armory|tower|wall|door|fireball|mend|frost|blink|melee)$/.test(n));
check(want.size > 30 && !lost.length, `${want.size} sounds asked for, all of them exist${lost.length ? ': not ' + lost.join(', ') : ''}`);

// ---- blows, footsteps, the bow, wood and stone (foley.js): none silent, cut off or louder than meant, and neither the bow nor armor keeps ringing (Connor heard a guitar in one and a bell in the other) ----
const { FOLEY, made, loudest } = await import('../src/client/foley.js'), odd = [], ringing = [];
for (const n in FOLEY) for (let i = 0; i < 6; i++) {
  const { y, sr } = made(n), loud = loudest(y, sr) / FOLEY[n][0];
  if (!(loud > 0.8 && loud < 1.02) || y.some(q => !(Math.abs(q) <= 1.61)) || Math.abs(y[y.length - 1]) > 0.01) odd.push(n);
}
// (over 40 of each: armor's rattle is a little different every time)
for (const n of ['bow', 'armor']) { let a = 0, b = 0; for (let i = 0; i < 40; i++) { const { y, sr } = made(n); for (let j = 0; j < y.length; j++) { if (j < 0.05 * sr) a += y[j] * y[j]; else if (j >= 0.2 * sr && j < 0.25 * sr) b += y[j] * y[j]; } } if (b > a * 0.012) ringing.push(n); }
check(!odd.length, `${Object.keys(FOLEY).length} sounds from foley.js: none silent, cut off or louder than meant${odd.length ? ': not ' + odd.join(', ') : ''}`);
check(!ringing.length, `the bow and armor are over in a fifth of a second${ringing.length ? ': not ' + ringing.join(', ') : ''}`);

// ---- a real match, measured where it leaves for the speakers (the real ones: each sound is also recorded in the background,
// in a context of its own; --disable-audio-output plays to nowhere, for a computer without a sound card) ----
const b = await chromium.launch({ args: ['--disable-audio-output', '--autoplay-policy=no-user-gesture-required'] }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errs = [];
p.on('pageerror', e => errs.push(String(e)));
// The music by itself, the same 20 s of the tune with nobody about and with a fight on, worked out exactly (not played), while the match below runs.
// (In the match the two are different passages of it, and a passage alone is worth 6% either way: asking 20% of it there failed one run in two.)
const tune = (async () => {
  const q = await b.newPage(); await q.goto('about:blank'); await q.addScriptTag({ content: bundle(join(HERE, 'tools/listen.js')) });
  const level = d => q.evaluate(async d => { const L = window.LISTEN, sr = 22050, secs = 20, ac = new OfflineAudioContext(2, sr * secs, sr); L.A.recording = true; L.wire(ac); const go = L.stream('match', d); go(0.6); for (let k = 0.5; k < secs - 1; k += 0.5) ac.suspend(k).then(() => { go(k + 0.6); ac.resume(); });
    const a = (await ac.startRendering()).getChannelData(0); let e = 0; for (const v of a) e += v * v; return Math.sqrt(e / a.length); }, d);
  const r = [await level(0), await level(0.7)]; await q.close(); return r;
})();
await p.addInitScript(() => {
  localStorage.setItem('arena.guide', 'done');
  const join0 = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && to.context instanceof AudioContext && !(this instanceof AnalyserNode)) { const an = window.EAR = to.context.createAnalyser(); an.fftSize = 32768; join0.call(this, an); return join0.call(an, to); }
    return join0.call(this, to, ...rest);
  };
  let n = 0; const mk = BaseAudioContext.prototype.createBufferSource; BaseAudioContext.prototype.createBufferSource = function () { n++; window.STARTED = n; return mk.call(this); };
});
// how loud, over some seconds (each reading covers the last 0.7 s)
const loud = async secs => { const a = []; for (let i = 0; i < Math.ceil(secs / 0.7); i++) { await p.waitForTimeout(700); a.push(await p.evaluate(() => { if (!window.EAR || EAR.context.state !== 'running') return 0; const d = new Float32Array(EAR.fftSize); EAR.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length); })); } return a.reduce((x, y) => x + y) / a.length; };
await p.goto('file://' + join(HERE, 'public/index.html')); await p.waitForTimeout(800);
for (let i = 0; i < 2 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen'); await p.waitForTimeout(700); }
const lobby = await loud(4); check(lobby > 0.004, `music in the lobby (${lobby.toFixed(4)})`);
await p.click('#playBtn'); await p.waitForTimeout(1200);
await p.evaluate(() => {                                  // a calm spot, nobody about, nobody moving but you
  const G = window.ARENA, m = G.m, fo = m.map.forts[G.me.team]; m.phase = 'live'; m.countdown = 0;
  window.HOLD = setInterval(() => { for (const f of m.fighters) if (f !== G.me) { f.alive = false; f.respawnT = 999; } G.me.hp = G.me.maxHp || 125; }, 30);
  G.me.x = fo.x; G.me.y = fo.y + 40;
});
await p.waitForTimeout(6000);
const calm = await loud(6); check(calm > 0.002, `music and the world in a calm match (${calm.toFixed(4)})`);
const steps = async walk => { const a = await p.evaluate(() => window.STARTED); if (walk) await p.keyboard.down('KeyS'); await p.waitForTimeout(1600); if (walk) await p.keyboard.up('KeyS'); return (await p.evaluate(() => window.STARTED)) - a; };
const still = await steps(false), walking = await steps(true); check(walking >= still + 4, `footsteps when you walk (${still} sounds started standing still, ${walking} walking)`);
// Settings' Effects and Music sliders each do their own thing (moved with the arrow keys: all the way down, or up); M does both, and brings back what was on.
const open = tab => p.evaluate(tab => { document.getElementById('pSettings').click(); document.querySelector(`#setTabs [data-tab="${tab}"]`).click(); }, tab), shut = () => p.evaluate(() => { document.getElementById('setX').click(); if (window.ARENA.paused) document.getElementById('pResume').click(); });
const at = id => p.evaluate(id => +document.querySelectorAll('#setBody .slide')[id === 'pSound' ? 0 : 1].getAttribute('aria-valuenow'), id);
const press = async id => { await open('sound'); const down = (await at(id)) > 0; for (let i = 0; i < 30 && (down ? (await at(id)) > 0 : (await at(id)) < 100); i++) await p.evaluate(([id, k]) => document.querySelectorAll('#setBody .slide')[id === 'pSound' ? 0 : 1].dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), [id, down ? 'ArrowLeft' : 'ArrowRight']); await shut(); await p.waitForTimeout(2600); }, says = async () => { await open('sound'); const a = await at('pSound'), b = await at('pMusic'); await shut(); return `Sound: ${a ? 'on' : 'off'}, Music: ${b ? 'on' : 'off'}`; };
await press('pMusic'); { const v = await loud(1.4), b = await steps(true); check(v > 0.0001 && b >= 4, `Music off: you still hear the world (${v.toFixed(5)}) and your footsteps (${b} sounds)`); }
await press('pSound'); { const b = await steps(true), v = await loud(1.4); check(v < 0.00005 && !b, `Sound off too: nothing (${v.toFixed(5)}, ${b} sounds)`); }
await press('pMusic'); { const v = await loud(2.8); check(v > 0.002, `Music on, Sound off: the music plays (${v.toFixed(4)})`); }
await p.keyboard.press('KeyM'); await p.waitForTimeout(2600); { const v = await loud(1.4); check(v < 0.00005, `M: nothing (${v.toFixed(5)})`); }
await p.keyboard.press('KeyM'); await p.waitForTimeout(300); check(await says() === 'Sound: off, Music: on', `M again: as it was (${await says()})`); await press('pSound');
await p.evaluate(() => {                                  // four enemies in your face, who never land a blow
  clearInterval(window.HOLD); const G = window.ARENA, m = G.m, foes = m.fighters.filter(f => f.team !== G.me.team).slice(0, 4);
  setInterval(() => { G.me.hp = G.me.maxHp || 125; for (const f of m.fighters) if (f !== G.me && !foes.includes(f)) { f.alive = false; f.respawnT = 999; } foes.forEach((f, i) => { f.alive = true; f.hp = 100; f.act = null; f.swingCd = 9; f.x = G.me.x + (i < 2 ? -50 : 50); f.y = G.me.y + (i % 2 ? -34 : 34); }); }, 30);
});
await p.waitForTimeout(2500);
const danger = await loud(6); check(danger > calm * 1.05, `more of it with enemies close (${danger.toFixed(4)} against ${calm.toFixed(4)})`);
const kept = await p.evaluate(L => L.map(n => [n, (window.ARENA.soundTest.TAKES.get(n) || []).length]), Object.keys(FOLEY)), few = kept.filter(q => q[1] < 4); check(!few.length, `each of those ready four times over${few.length ? ': not ' + few.join(' ') : ''}`);
const [t0, t1] = await tune; check(t0 > 0.002 && t1 > t0 * 1.2, `the same passage of the music is fuller in a fight (${t1.toFixed(4)} against ${t0.toFixed(4)})`);
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForTimeout(500); check(await p.evaluate(() => EAR.context.state) === 'suspended', 'quiet in a hidden tab');
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForTimeout(500); check(await p.evaluate(() => EAR.context.state) === 'running', 'back when you come back');
check(!errs.length, 'no errors' + (errs[0] ? ': ' + errs[0] : ''));
await b.close();
console.log(bad ? `${bad} FAILED` : 'Sound works'); process.exit(bad ? 1 : 0);
