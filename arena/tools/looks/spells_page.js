// (Runs inside the game's page, for spells.mjs.) Every spell and every kind of particle, staged the same way each time: you in the middle of a clearing, trees round it, somebody of the other team to the right.
window.HOLD = () => {                                     // the clock is ours: a frame comes when one is asked for
  const real = window.requestAnimationFrame, pn = performance.now.bind(performance); let q = [], now = pn(); window.requestAnimationFrame = f => q.push(f); window.ASKED = [];
  window.SEED = n => { let s = n; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const step = ms => { now += ms; const l = q; q = []; for (const f of l) f(now); }, beat = () => { real(beat); const a = window.ASKED.shift(); if (a) { try { a.ok(a.run(step)); } catch (e) { a.no(e); } } }; real(beat);
  window.ASK = run => new Promise((ok, no) => window.ASKED.push({ run, ok, no }));
};
window.STAGES = (() => {
  const M = window.MOD, G = window.ARENA, { T } = M.map, { emit } = M.events, TS = 16; let S = null;
  const put = (f, x, y, w = null, r = 0, aim = 0) => Object.assign(f, { x, y, px: x, py: y, aim, alive: true, hp: f.maxHp, vx: 0, vy: 0, wx: 0, wy: 0, act: null, weapons: [w ? { w, r } : null, null], slot: 0, stamina: 100, cd: 0, mode: '', spell: '' });
  // each: at: what happens when (seconds: what), box: how much of the picture to keep, about you [left, top, wide, high]
  const cast = s => (m, me) => { me.spell = s; S.press = 'cast'; }, piece = (kind, x, y, t = 1) => (m, me) => { const b = M.build.addPiece(m, Math.floor(S.x / TS) + x, Math.floor(S.y / TS) + y, kind, t); b.cd = 0; b.ready = 0; b.level = 1; S[kind] = b; };
  const shoot = (s, dx, dy, o) => (m, me) => { const D = s === 'cinder' ? M.data.SPELLS.bolt.cinder : s === 'ember' ? M.data.BUILDINGS.turret : M.data.SPELLS[s], sp = s === 'cinder' ? 90 : D.speed; m.projectiles.push({ id: m.nextId++, kind: 'fireball', x: S.x + dx, y: S.y + dy, px: S.x + dx, py: S.y + dy, vx: sp, vy: 0, owner: me.id, team: me.team, life: s === 'cinder' ? 0.45 : 110 / sp, dodged: [], s, high: s === 'ember' || s === 'cinder', ...o }); };
  const ev = (k, o) => (m, me) => emit(m, k, { id: me.id, x: S.x + 40, y: S.y, team: me.team, ...o });
  const L = {
    fireball: { foe: 105, box: [-60, -80, 260, 150], secs: 2.6, at: { 0.1: cast('fireball') } },
    fireballfar: { box: [-40, -70, 340, 130], secs: 1.9, at: { 0.1: cast('fireball') } },
    mend: { box: [-60, -90, 120, 130], secs: 1.4, at: { 0.1: cast('mend') } }, frost: { foe: 55, box: [-90, -80, 180, 150], secs: 2, at: { 0.1: cast('frost') } },
    ward: { box: [-60, -60, 120, 100], secs: 1.6, at: { 0.1: cast('ward') } }, blink: { box: [-40, -80, 230, 140], secs: 1, at: { 0.1: cast('blink') } },
    bolt: { box: [-60, -80, 260, 150], secs: 1.8, at: { 0.1: shoot('bolt', 0, 0) } }, ember: { box: [-60, -80, 260, 150], secs: 1.8, at: { 0.1: shoot('ember', 0, 0, { life: 0.6 }) } },
    firebomb: { box: [-60, -80, 200, 140], secs: 3, at: { 0.1: (m, me) => { me.items.fire = 1; S.press = 'fire'; } } },
    mortar: { box: [-60, -110, 260, 190], secs: 2.6, at: { 0.1: (m, me) => m.projectiles.push({ id: m.nextId++, kind: 'mortar', x: S.x - 160, y: S.y, px: S.x - 160, py: S.y, vx: 230 / 1.2, vy: 0, high: true, owner: me.id, team: me.team, life: 1.2, max: 1.2, tx: S.x + 70, ty: S.y, dodged: [] }) } },
    parts: { box: [-120, -90, 240, 150], secs: 1.4, at: { 0.1: () => { const P = M.parts, q = G.fx.parts, y = S.y + 10; let x = S.x - 100; for (const f of [() => P.chips(q, x, y, 6, 14, P.WOOD), () => P.sparks(q, x, y, 8, 14), () => P.dust(q, x, y, 10), () => P.smoke(q, x, y, 8, 8, 7), () => P.embers(q, x, y, 4, 14), () => P.leaves(q, x, y, 30, 12), () => P.motes(q, x, y, 14, ['#9fc8ef', '#ffffff']), () => P.burst(q, x, y, 12, ['#d9493b', '#ffd463'])]) { f(); x += 28; } } } },
    // online your own shot is drawn from your computer's guess at first, and its id is a word ('g12'), not a number: its light came out as "not a number", a big black circle (Connor, 29 Dec)
    ghost: { box: [-90, -90, 300, 180], secs: 0.9, at: { 0.1: (m, me) => { shoot('fireball', 6, 0)(m, me); m.projectiles[m.projectiles.length - 1].id = 'g12'; } } },
    // you and somebody else walking through the shade of trees: what the light does on people as they move (film it with --full)
    walk: { box: [-30, -40, 60, 62], secs: 1.6, walk: 1, trees: 1, foe: 22, at: {} },
    // the shadow people throw, running and swinging, on open ground
    run: { box: [-34, -44, 92, 70], secs: 1.7, walk: 1, foe: 30, at: { 0.02: (m, me) => { me.weapons[0] = { w: 'spear', r: 2 }; S.foe.weapons[0] = { w: 'axe', r: 1 }; }, 0.7: () => { S.press = 'atk'; } } },
    calm: { box: [-60, -60, 160, 110], secs: 1.5, at: {} },
    clash: { box: [-60, -60, 160, 110], secs: 0.8, foe: 24, at: { 0.1: (m, me) => { me.weapons[0] = { w: 'sword', r: 2 }; S.press = 'atk'; } } },
  };
  return {
    list: Object.keys(L),
    set(name, land, skin = 0, seed = 11, foe = 0) {
      const m = M.match.createMatch({ seed, cfg: M.config.makeConfig({ land }), people: [{ name: 'You' }] }), n = m.map.n; m.phase = 'live'; m.countdown = 0; m.time = 200; m.tick = 1; m.liveT = 0; m.safeOver = true; m.chests.length = 0; m.cfg.match.killsToWin = m.cfg.match.timeLimit = 1e6;
      for (const f of m.fighters) { put(f, -900 - f.id * 40, -900 - f.id * 40); if (f.ctrl !== 'human') f.ctrl = 'none'; f.shieldT = 0; f.name = ''; } for (const b of Object.values(m.builds)) if (b.kind === 'wall') M.build.removePiece(m, b);
      const cx = Math.floor(m.map.cx / TS), cy = Math.floor(m.map.cy / TS) + 9; for (let y = -12; y <= 10; y++) for (let x = -20; x <= 24; x++) { const i = (cy + y) * n + cx + x; m.map.tiles[i] = T.GRASS; const far = Math.max(Math.abs(x - 3) / 9, Math.abs(y) / 5); if (far > 1 && (x * 7 + y * 13 + x * y) % 5 === 0) m.map.tiles[i] = T.TREE; }
      if (L[name].trees) for (const [x, y] of [[-1, -1], [0, -2], [2, -1], [3, -2], [5, -1], [6, -2], [8, -1]]) m.map.tiles[(cy + y) * n + cx + x] = T.TREE; window.SEED(5); window.GO(m); S = { m, L: L[name], x: cx * TS + 8, y: cy * TS + 8, t: -0.6, done: new Set(), press: '' }; const me = G.me; put(me, S.x, S.y); if (me.look) { const K = Object.keys(M.data.SKINS), l = (me.look.skins || K.map(() => 0)).slice(); l[K.indexOf('fire')] = l[K.indexOf('magic')] = skin; me.look = Object.assign({}, me.look, { skins: l }); }
      if (foe || S.L.foe) { const f = m.fighters.find(q => q.team !== me.team); put(f, S.x + (foe || S.L.foe), S.y, null, 0, Math.PI); f.hp = f.maxHp = 400; S.foe = f; }
      window.CAMERA = () => S.L.walk ? { x: me.px + 0.0001, y: me.py } : ({ x: S.x + (name === 'fireballfar' ? 90 : 20), y: S.y }); window.GOING = () => { const I = { [me.id]: { mx: S.L.walk && S.t > 0 ? 1 : 0, my: 0, aim: 0 } }; if (S.L.walk && S.foe && S.t > 0) I[S.foe.id] = { mx: 1, my: 0, aim: 0 }; if (S.press) { I[me.id][S.press] = true; S.press = ''; } return I; };
      document.getElementById('hud').style.visibility = 'hidden'; if (window.HF_GFX) { HF_GFX.view.auto = false; } if (window.HF_BIRDS) { HF_BIRDS.on = false; HF_BIRDS.list.length = 0; } return S.L;
    },
    step(dt, step) { S.t += dt; for (const [at, f] of Object.entries(S.L.at)) if (S.t >= +at && !S.done.has(at)) { S.done.add(at); f(S.m, G.me); } step(dt * 1000); G.state = 'play'; G.paused = false; if (G.fx.nums) G.fx.nums.length = 0; G.shake = 0; const V = G.view; const at = S.L.walk ? G.me : S; return { t: S.t, x: at.x - G.cam.x, y: at.y - G.cam.y, scale: V.scale, w: V.w, h: V.h }; },
  };
})();
