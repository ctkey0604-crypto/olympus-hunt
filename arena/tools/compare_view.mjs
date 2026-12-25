// The picture, old against new: the same moments of the same match drawn by two versions of the source, compared pixel by
// pixel (camera and fighter on whole picture pixels, where both should be the same). For any change to the drawing that
// shouldn't show.
//   git archive <commit> arena | tar x -C /some/folder;  node tools/compare_view.mjs /some/folder/arena [moments 40] [save this moment]
// Saves the worst moment (or the one asked for) to test/shots/compare-old.png, compare-new.png.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { bundle } from '../build.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), OLD = resolve(process.argv[2] || '.'), N = +(process.argv[3] || 40), KEEP = process.argv[4], SHOTS = join(HERE, '..', 'test', 'shots');
mkdirSync(SHOTS, { recursive: true });

const entry = root => {                                  // what the page needs from one version's source
  const from = p => `'${join(root, 'src', p)}'`, f = join(tmpdir(), `compare-${process.pid}-${root === OLD ? 'old' : 'new'}.js`);
  writeFileSync(f, `import { makeConfig } from ${from('shared/config.js')};
import { createMatch, stepMatch } from ${from('shared/match.js')};
import { botInputs } from ${from('shared/bots.js')};
import { createView, drawWorld, crumbleFx } from ${from('client/render.js')};
import { makeTerrain } from ${from('client/terrain.js')};
window.X = { makeConfig, createMatch, stepMatch, botInputs, createView, drawWorld, crumbleFx, makeTerrain };`);
  return bundle(f);
};
const b = await chromium.launch(), pages = [];
for (const root of [OLD, join(HERE, '..')]) {
  const p = await b.newPage({ viewport: { width: 1100, height: 620 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => { console.log('ERROR', e.message); process.exitCode = 1; });
  await p.setContent('<style>body{margin:0;overflow:hidden}canvas{position:fixed;left:0;top:0;image-rendering:pixelated}[hidden]{display:none}</style><canvas id="a"></canvas><canvas id="b" hidden></canvas><canvas id="c" hidden></canvas>');
  await p.addScriptTag({ content: entry(root) });
  await p.evaluate(() => {
    let s = 7; const seed = v => { s = v; }; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const $ = id => document.getElementById(id), m = X.createMatch({ seed: 9018, cfg: X.makeConfig({}) }), V = X.createView($('a'), $('b'), $('c')), terrain = X.makeTerrain(m.map);
    m.phase = 'live'; m.countdown = 0;
    window.moment = i => {
      seed(i + 1);
      for (let k = 0; k < (i ? 150 : 900); k++) { X.stepMatch(m, X.botInputs(m, {})); for (const e of m.events) if (e.tx !== undefined && (e.type === 'treeFall' || e.type === 'rockBreak' || e.type === 'regrow')) terrain.refresh(e.tx, e.ty); }
      const up = m.fighters.filter(f => f.alive), me = up[i * 5 % up.length], R = Math.random, foe = up.find(f => f.team !== me.team);
      for (const f of m.fighters) { f.x = f.px = Math.round(f.x); f.y = f.py = Math.round(f.y); }
      if (i % 4 === 1) { me.hp = 20; } if (i % 4 === 2) { foe.x = foe.px = me.x + 6; foe.y = foe.py = me.y + (i % 8 === 2 ? 5 : -5); }   // someone right in front of you, or behind
      if (i % 5 === 3) m.fires.push({ id: 900 + i, x: me.x + 8, y: me.y + 6, r: 22, t: 1, max: 1, team: foe.team, by: foe.id });
      if (i % 5 === 4) me.items.fire = 1;
      const at = (x, y) => ({ x: me.x + (R() - 0.5) * x, y: me.y + (R() - 0.5) * y }), cols = ['#8a5a34', '#ffd463', '#d9493b'], kinds = ['chip', 'spark', 'ember', 'smoke', 'dust', 'leaf', 'mote', 'star'];
      const parts = Array.from({ length: 60 }, (_, k) => ({ k: kinds[k % 8], ...at(90, 70), z: R() * 20, vx: 20, vy: 10, vz: 5, g: 0, life: 0.5, max: 0.8, col: cols[k % 3], s: 3, r: 0.4 + (k % 4), w: 1 }));
      const fx = { spells: [], booms: [], hops: [], lobbed: new Map(), whistled: new Set(), slashes: i % 3 ? [{ x: me.x, y: me.y, aim: 1, w: ['sword', 'spear', 'axe'][i % 3], side: 1, age: 0.05, max: 0.14, col: '#ffffff' }] : [], parts, rings: [{ ...at(20, 20), r0: 3, r1: 26, life: 0.2, max: 0.4, col: '#ffffff' }], nums: [{ x: me.x + 3, y: me.y, dx: 2, text: '+5 WOOD', col: '#c09a63', t: 0.2, max: 0.8 }],
        corpses: [], flashes: new Map(i % 6 === 5 ? [[me.id, 0.05]] : []), trails: new Map(), pose: new Map(), wobble: new Map(), grows: new Map(), pulse: new Map(), born: new Map(), falls: i % 7 === 6 ? [{ tx: Math.floor(me.x / 16) - 1, ty: Math.floor(me.y / 16) + 1, dir: 1, a: 0.6 }] : [], crumbles: [], whistled: new Set(), flash: 0, hurt: i % 9 === 8 ? 0.2 : 0 };
      const cam = { x: Math.round(me.x - V.w / 2), y: Math.round(me.y - 8 - V.h / 2) };
      X.drawWorld(V, m, cam, fx, { time: 100 + i * 0.37, dt: 1 / 60, alpha: 1, terrain, extra: null, viewer: me, me, own: true, aimLine: i % 2 ? { angle: i, dragging: i % 4 === 1 } : null, mtime: m.time, ghost: i % 6 === 4 ? { tx: Math.floor(me.x / 16), ty: Math.floor(me.y / 16) + 1, kind: 'wall', ok: true, locked: true, team: me.team } : null, targetId: foe.id, lobby: false });
      return `${me.name} ${me.act ? me.act.type : me.rollT > 0 ? 'roll' : me.moving ? 'walk' : 'stand'}`;
    };
  });
  pages.push(p);
}
const cmp = await b.newPage(); await cmp.setContent('<canvas></canvas>');
let worst = { n: -1 }, total = 0, off = 0;
for (let i = 0; i < N; i++) {
  const [what] = await Promise.all(pages.map(p => p.evaluate(i => window.moment(i), i))), [a, c] = await Promise.all(pages.map(p => p.screenshot()));
  const d = await cmp.evaluate(async urls => {
    const [x, y] = await Promise.all(urls.map(async u => { const im = new Image(); im.src = 'data:image/png;base64,' + u; await im.decode(); const k = document.createElement('canvas'); k.width = im.width; k.height = im.height; const g = k.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, k.width, k.height); }));
    let n = 0, max = 0, bx = [1e9, 1e9, 0, 0]; for (let i = 0; i < x.data.length; i++) { const v = Math.abs(x.data[i] - y.data[i]); if (v > max) max = v; if (v > 3 && i % 4 < 3) { n++; const X = (i >> 2) % x.width, Y = Math.floor((i >> 2) / x.width); bx = [Math.min(bx[0], X), Math.min(bx[1], Y), Math.max(bx[2], X), Math.max(bx[3], Y)]; } } return { n, max, where: bx };
  }, [a.toString('base64'), c.toString('base64')]);
  total += d.n; if (d.n) { off++; console.log(`moment ${i} (${what}): ${d.n} colour values differ by more than 3 of 255, most ${d.max}, inside ${d.where}`); }
  if (KEEP ? +KEEP === i : d.n > worst.n) { worst = d; writeFileSync(join(SHOTS, 'compare-old.png'), a); writeFileSync(join(SHOTS, 'compare-new.png'), c); }
}
console.log(`${N} moments: ${N - off} the same (within 3 of 255), ${off} not`);
await b.close();
