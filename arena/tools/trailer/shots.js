// THE TRAILER'S SHOTS, run inside the real game's page by tools/trailer.mjs. Everything on screen is the game itself: its rules, art, camera
// and effects. A shot sets up a match (set), says who does what each tick (go) and where the camera is (cam). Times are seconds from the cut.
window.SHOTS = (() => {
  const M = window.MOD, { createMatch, stepMatch } = M.match, { addPiece, pieceCenter, pieceAt } = M.build, { botInputs } = M.bots, { makeConfig } = M.config, { emit } = M.events, { T } = M.map, G = window.ARENA, TS = 16;
  const BAR = 60 / 104 * 4;                              // the battle music's bar: every cut lands on one
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  let hold = null; M.data.BUILDINGS.income.every = 1e9;   // (no +10 wood floating about)
  // a match past the count, with everyone put away: a shot brings on who it needs
  function world(land, seed, team = 6) {
    const m = createMatch({ seed, cfg: makeConfig({ land }), people: [{ name: 'You' }] });
    m.phase = 'live'; m.countdown = 0; m.time = 200; m.tick = 1; m.liveT = 0; m.safeOver = true; m.chests.length = 0; m.cfg.match.killsToWin = 1e6; m.cfg.match.timeLimit = 1e6;
    for (const f of m.fighters) { f.x = f.px = f.y = f.py = -900 - f.id * 40; if (f.ctrl !== 'human') f.ctrl = 'none'; f.shieldT = 0; f.name = ''; }
    for (const b of Object.values(m.builds)) if (b.kind === 'wall') M.build.removePiece(m, b);   // (the corner posts a match starts with)
    window.GO(m); return m;
  }
  const side = (m, t) => m.fighters.filter(f => f.team === t && f.ctrl !== 'human');
  function put(f, x, y, w, r = 0, aim = 0) { Object.assign(f, { x, y, px: x, py: y, aim, alive: true, hp: f.maxHp, vx: 0, vy: 0, wx: 0, wy: 0, act: null, weapons: [w ? { w, r } : null, null], slot: 0, stamina: 100, cd: 0, mode: '' }); return f; }
  // open ground: no trees, rocks or water within r of here
  function clear(m, x, y, rx, ry = rx) { const n = m.map.n; for (let ty = Math.floor((y - ry) / TS); ty <= (y + ry) / TS; ty++) for (let tx = Math.floor((x - rx) / TS); tx <= (x + rx) / TS; tx++) if (tx > 0 && ty > 0 && tx < n && ty < n) { const i = ty * n + tx, t = m.map.tiles[i]; if (t === T.TREE || t === T.ROCK || t === T.WATER || t === T.BUSH) m.map.tiles[i] = T.GRASS; } }
  const again = m => window.GO(m);                       // (the ground is drawn once, when a match comes on: after changing it, once more)
  // A fort: [kind, x, y] from the Hearth, in tiles, in the order it goes up.
  const ring = (R, kind, doors) => { const o = []; for (let i = -R; i <= R; i++) for (const [x, y] of [[i, -R], [R, i], [-i, R], [-R, -i]]) if (!o.some(p => p[1] === x && p[2] === y)) o.push([doors.some(d => d[0] === x && d[1] === y) ? 'door' : kind, x, y]); return o; };
  const PLAN = [...ring(6, 'wall', [[0, 6], [6, 0]]), ['armory', -4, -4], ['tower', 3, -4], ['mill', -4, 3], ['turret', 3, 3], ['mortar', 3, -1]];
  function raise(m, t, [kind, x, y], loud) { const o = m.map.forts[t], tx = o.tx + x, ty = o.ty + y, was = pieceAt(m, tx, ty); if (was) { if (was.kind === kind || was.kind === 'hearth') return null; M.build.removePiece(m, was); } const b = addPiece(m, tx, ty, kind, t); b.cd = 0; if (kind === 'armory') b.level = 1; const at = pieceCenter(m, b); if (loud) emit(m, 'build', { id: -1, kind, team: t, x: at.x, y: at.y, pid: b.id }); return b; }
  const fort = (m, t, plan = PLAN) => { const o = m.map.forts[t]; clear(m, o.x, o.y, 150, 130); for (const p of plan) raise(m, t, p); };
  const stone = PLAN.map(p => (p[0] === 'wall' ? ['stone', p[1], p[2]] : p));
  const to = (f, x, y, o = {}) => { const a = Math.atan2(y - f.y, x - f.x), d = Math.hypot(x - f.x, y - f.y); return { mx: d > 6 ? Math.cos(a) : 0, my: d > 6 ? Math.sin(a) : 0, aim: o.aim ?? a, sprint: !!o.run, atk: !!o.atk, cast: !!o.cast, to: o.to }; };
  const bots = (m, list) => { const all = botInputs(m, {}), I = {}; for (const f of list) if (all[f.id]) { I[f.id] = all[f.id]; I[f.id].build = null; I[f.id].call = false; } return I; };
  const S = {};

  S.ember = { bars: 2, line: ['Every team has a fire', 1.2, 4.3], dark: t => 0.62 - 0.12 * ease(t / 4), zoom: t => lerp(2.7, 1.9, ease(t / 4.6)),
    set() { const m = world('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 170, 130); again(m); side(m, 0).slice(0, 5).forEach((f, i) => { const a = 0.35 + i * 0.62; put(f, o.x + Math.cos(a) * 46, o.y + Math.sin(a) * 34, null, 0, a + Math.PI); }); hold = { m, o }; return m; },
    go: () => ({}), cam: () => ({ x: hold.o.x, y: hold.o.y + 17 }) };

  S.gather = { bars: 2, line: ['Chop', 0.3, 2.0], line2: ['Mine', 2.3, 4.2],
    set() { const m = world('green', 11), o = m.map.forts[0], cx = o.x, cy = o.y; clear(m, cx, cy, 260, 150); const n = m.map.n, A = [], tile = (x, y, k) => { m.map.tiles[(o.ty + y) * n + o.tx + x] = k; };
      for (const [x, y] of [[-9, -5], [-7, -6], [-5, -4], [-3, -6], [-11, -3], [-1, -5], [-8, -3], [1, -6], [-10, -6]]) tile(x, y, T.TREE); for (const [x, y] of [[6, -4], [8, -5], [9, -3], [11, -5], [7, -2]]) tile(x, y, T.ROCK); again(m);
      const spots = [[-5, -4, -1, 0.6], [-8, -3, 1, 0.8], [-1, -5, 0, 1], [6, -4, -1, 0.7], [9, -3, 0, 1], [7, -2, -1, 0.4]]; side(m, 0).forEach((f, i) => { const [x, y, dx, dy] = spots[i % spots.length]; const X = (o.tx + x + 0.5) * TS, Y = (o.ty + y + 0.5) * TS; put(f, X + dx * 17 + 0.1, Y + dy * 19, 'axe', 0, Math.atan2(-dy * 19, -dx * 17)); A.push([f, X, Y]); }); hold = { m, o, A }; return m; },
    go(m, t) { const I = {}; hold.A.forEach(([f, X, Y], i) => { I[f.id] = { aim: Math.atan2(Y - f.y + 4, X - f.x), mx: 0, my: 0, atk: t > i * 0.13 }; }); return I; },
    cam: t => ({ x: hold.o.x + lerp(-88, 118, ease((t - 1.75) / 0.9)), y: hold.o.y - 58 }), zoom: t => 1.75 };

  S.build = { bars: 2, line: ['Build', 0.4, 2.2], zoom: t => lerp(1.3, 1, ease(t / 4)),
    set() { const m = world('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 190, 150); again(m); side(m, 0).forEach((f, i) => { const a = i * 1.05 + 0.3; put(f, o.x + Math.cos(a) * 50, o.y + Math.sin(a) * 44, 'axe', 0, a); }); hold = { m, o, i: 0 }; return m; },
    go(m, t) { const n = PLAN.length, want = t < 3.4 ? Math.floor((n - 5) * clamp((t + 0.35) / 3.5, 0, 1)) : n - 5 + Math.floor(clamp((t - 3.4) / 0.2, 0, 4)); const I = {}; while (hold.i < want) raise(m, 0, PLAN[hold.i++], true); side(m, 0).forEach((f, i) => { const a = i * 1.05 + 0.3 + t * 0.55; I[f.id] = to(f, hold.o.x + Math.cos(a) * 62, hold.o.y + Math.sin(a) * 58, { atk: false }); }); return I; }, cam: () => ({ x: hold.o.x, y: hold.o.y - 6 }) };

  S.arm = { bars: 1, line: ['Arm up', 0.15, 2.1], zoom: t => lerp(1.5, 1.62, t / 2.3),
    set() { const m = world('green', 11), o = m.map.forts[0]; fort(m, 0, PLAN.filter(p => p[0] !== 'armory')); again(m); side(m, 0).forEach((f, i) => { put(f, o.x - 78 + i * 20, o.y - 14 + (i % 2) * 14, null, 0, -1.6); f.pick = ['sword', 'spear', 'axe', 'bow', 'dagger'][i % 5]; }); hold = { m, o, up: 0 }; return m; },
    go(m, t) { if (!hold.up && t > 0.3) { hold.up = 1; const b = raise(m, 0, ['armory', -4, -4], true); b.level = 1; const kinds = ['sword', 'spear', 'axe', 'bow', 'dagger']; side(m, 0).forEach((f, i) => { f.weapons = [{ w: kinds[i % 5], r: 2 }, null]; }); } const I = {}; side(m, 0).forEach((f, i) => { I[f.id] = { mx: 0, my: 0, aim: t < 0.9 + i * 0.05 ? -1.6 : 1.3, atk: t > 1.45 && t < 1.55 + i * 0.03 && i % 5 !== 3 }; }); return I; }, cam: () => ({ x: hold.o.x - 30, y: hold.o.y - 22 }) };

  S.march = { bars: 2, line: ['Then go put out theirs', 0.7, 4.0], zoom: t => lerp(1.9, 1.55, ease(t / 4.4)),
    set() { const m = world('green', 23), o = m.map.forts[0], e = m.map.forts[1], a = Math.atan2(e.y - o.y, e.x - o.x), x = m.map.cx, y = m.map.cy + 190; clear(m, x, y, 420, 34); again(m); side(m, 0).forEach((f, i) => put(f, x - 250 - (i % 3) * 26 - (i > 2 ? 14 : 0), y - 22 + Math.floor(i / 2) * 22, ['sword', 'spear', 'axe', 'bow', 'dagger', 'sword'][i], 2)); hold = { m, x, y }; return m; },
    go(m, t) { const I = {}; side(m, 0).forEach((f, i) => { I[f.id] = to(f, f.x + 90, hold.y - 22 + Math.floor(i / 2) * 22, { run: true, aim: 0 }); }); return I; }, cam: () => { const L = side(hold.m, 0); return { x: L.reduce((s, f) => s + f.x, 0) / L.length + 22, y: hold.y + 6 }; } };

  // the camera on a crowd: it drifts after them, it doesn't jump when somebody falls
  const drift = c => { const o = hold.at || (hold.at = { ...c }); o.x += (c.x - o.x) * 0.04; o.y += (c.y - o.y) * 0.04; return { x: o.x, y: o.y }; };
  // two teams' own bots, let loose on each other
  const clash = (land, seed, line) => ({ bars: 1, line, zoom: t => 1.65 + t * 0.05,
    set() { const m = world(land, seed), x = m.map.cx, y = m.map.cy + 40; clear(m, x, y, 200, 110); m.map.forts.forEach(() => {}); again(m); const W = ['sword', 'axe', 'spear', 'dagger', 'sword', 'bow']; for (const t of [0, 1]) side(m, t).forEach((f, i) => { const s = t ? 1 : -1; put(f, x + s * (34 + (i % 3) * 20 + (i === 5 ? 40 : 0)), y - 44 + i * 18, W[i], 1 + (i % 2), t ? Math.PI : 0); f.ctrl = 'bot'; }); hold = { m, x, y }; for (let i = 0; i < 50; i++) { stepMatch(m, bots(m, [...side(m, 0), ...side(m, 1)])); } return m; },
    go: m => bots(m, [...side(m, 0), ...side(m, 1)]), cam: () => { const A = [...side(hold.m, 0), ...side(hold.m, 1)].filter(f => f.alive), L = A.filter(f => A.some(g => g.team !== f.team && Math.hypot(f.x - g.x, f.y - g.y) < 48)), n = L.length;   // (whoever is in it: not the archers off to the side)
      return n ? drift({ x: L.reduce((q, f) => q + f.x, 0) / n, y: 6 + L.reduce((q, f) => q + f.y, 0) / n }) : hold.at || { x: hold.x, y: hold.y }; } });
  S.clash = Object.assign(clash('green', 23, ['Fight as one', 0.3, 3.2]), { bars: 2 });
  S.snow = clash('snow', 31, ['Across snow', 0.2, 2.1]);
  S.desert = clash('desert', 37, ['And sand', 0.2, 2.1]);

  S.mortar = { bars: 2, line: ['Break their walls', 0.5, 3.9], zoom: t => lerp(1.45, 1.3, ease((t - 0.8) / 1)),
    set() { const m = world('green', 11), o = m.map.forts[1]; fort(m, 1); clear(m, o.x - 190, o.y, 160, 110); const b = addPiece(m, o.tx - 17, o.ty - 1, 'mortar', 0); again(m); const c = pieceCenter(m, b), L = side(m, 0), D = side(m, 1); const f = put(L[0], c.x - 2, c.y + 8, 'sword', 2); M.combat.manMortar(m, f, b); f.act.ready = m.time; L.slice(1, 5).forEach((g, i) => put(g, c.x + 40 + (i % 2) * 18, c.y - 40 + i * 26, ['axe', 'sword', 'spear', 'axe'][i], 2)); D.slice(0, 4).forEach((g, i) => put(g, o.x - 72 + (i % 2) * 14, o.y - 34 + i * 20, ['sword', 'bow', 'spear', 'axe'][i], 1, Math.PI)); hold = { m, o, c, f, L, D, n: 0 }; return m; },
    go(m, t) { const { o, f, L, D } = hold, I = {}, wall = { x: o.x - 6 * TS, y: o.y + 4 }; const fire = (t > 0.75 && hold.n === 0) || (t > 2.0 && hold.n === 1); if (fire) { hold.n++; f.act.ready = 0; } I[f.id] = { mx: 0, my: 0, aim: 0, cast: fire, to: hold.n < 2 ? wall : { x: wall.x + 14, y: wall.y } };
      L.slice(1, 5).forEach((g, i) => { I[g.id] = t > 2.9 ? to(g, o.x - 60, o.y - 14 + i * 9, { run: true, atk: t > 3.7 }) : { mx: 0, my: 0, aim: 0 }; }); D.slice(0, 4).forEach(g => { I[g.id] = { mx: 0, my: 0, aim: Math.PI }; }); return I; },
    cam: t => ({ x: lerp(hold.c.x + 34, hold.o.x - 92, ease((t - 0.8) / 1.0)), y: hold.o.y - 8 }) };

  S.fire = { bars: 1, line: ['Throw fire', 0.15, 2.1], zoom: () => 1.7,
    set() { const m = world('snow', 31), o = m.map.forts[1]; fort(m, 1, stone); clear(m, o.x - 150, o.y, 110, 90); again(m); for (const b of Object.values(m.builds)) if (b.kind === 'stone' && b.team === 1) b.hp = 260; const f = put(side(m, 0)[0], o.x - 176, o.y + 6, 'sword', 3); f.spell = 'fireball'; const D = side(m, 1).slice(0, 3); D.forEach((g, i) => put(g, o.x - 70 + i * 6, o.y - 18 + i * 20, 'sword', 0, Math.PI)); hold = { m, o, f, D }; return m; },
    go(m, t) { const I = { [hold.f.id]: { mx: t < 0.45 ? 1 : 0, my: 0, aim: 0, cast: t > 0.45 && t < 0.6 } }; for (const g of hold.D) I[g.id] = { mx: 0, my: 0, aim: Math.PI }; return I; }, cam: t => ({ x: hold.o.x - lerp(138, 100, ease((t - 0.5) / 0.6)), y: hold.o.y }) };

  S.golem = { bars: 2, line: ['Drive a Golem', 0.4, 3.6], zoom: t => lerp(1.75, 1.5, ease(t / 3)),
    set() { const m = world('green', 23), o = m.map.forts[1]; fort(m, 1); clear(m, o.x - 170, o.y, 130, 90); again(m); const f = put(side(m, 0)[0], o.x - 172, o.y + 8, 'sword', 2); M.mech.callMech(m, f, f.x, f.y); f.mech.wakeT = f.mech.boltT = 0; f.cd = 0; const L = side(m, 0).slice(1, 5), D = side(m, 1).slice(0, 5); L.forEach((g, i) => put(g, f.x - 30 - (i % 2) * 18, f.y - 40 + i * 26, ['axe', 'sword', 'spear', 'sword'][i], 2)); D.forEach((g, i) => put(g, o.x - 58 + (i % 2) * 20, o.y - 40 + i * 20, ['sword', 'axe', 'spear', 'sword', 'dagger'][i], 1, Math.PI)); hold = { m, o, f, L, D }; return m; },
    go(m, t) { const { o, f, L, D } = hold, I = {}; I[f.id] = { mx: t < 3.9 ? 1 : 0, my: 0, aim: 0, atk: f.x > o.x - 128 }; if (t < 0.35) I[f.id].cast = false; L.forEach((g, i) => { I[g.id] = f.x < o.x - 100 ? to(g, f.x - 26 - (i % 2) * 16, f.y - 40 + i * 26, { aim: 0 }) : to(g, o.x - 30, o.y - 30 + i * 20, { run: true, atk: t > 3 }); }); D.forEach((g, i) => { I[g.id] = to(g, f.x + 40, f.y - 30 + i * 15, { atk: Math.abs(g.x - f.x) < 56 }); }); return I; }, cam: t => ({ x: hold.f.x + 34, y: hold.f.y - 24 }) };

  // Their Hearth: the last blow, slowly
  S.hearth = { bars: 3, line: ['Put out their fire', 0.4, 3.0], zoom: t => lerp(1.5, 2.3, ease(t / 4.4)), rate: t => (t < 3.3 ? 1 : lerp(1, 0.28, ease((t - 3.3) / 0.35))), dark: t => (t > 4.6 ? 0.45 * ease((t - 4.6) / 1.4) : 0.05),
    set() { const m = world('green', 11), o = m.map.forts[1]; fort(m, 1, PLAN.filter(p => !(p[1] === -6 && Math.abs(p[2]) < 3))); again(m); const L = side(m, 0).slice(0, 5); L.forEach((f, i) => { put(f, o.x - 92 - (i % 2) * 18, o.y - 24 + i * 13, ['axe', 'sword', 'spear', 'axe', 'sword'][i], 2); }); hold = { m, o, L, b: Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === 1), out: 0 }; hold.b.maxHp = hold.b.hp = 1200; return m; },
    go(m, t) { const { o, L } = hold, I = {}; if (!hold.out) { hold.b.hp = Math.min(hold.b.hp, 1200); if (t > 3.95) hold.b.hp = 1; else hold.b.hp = Math.max(hold.b.hp, 90); if (!m.teams[1].hearth) hold.out = t; } L.forEach((f, i) => { const a = [3.5, 2.75, -0.45, 4.25, 0.4][i], x = o.x + Math.cos(a) * 27, y = o.y + Math.sin(a) * 20; I[f.id] = hold.out ? { mx: 0, my: 0, aim: Math.atan2(o.y - f.y, o.x - f.x) } : to(f, x, y, { run: Math.hypot(x - f.x, y - f.y) > 14, aim: Math.atan2(o.y - f.y, o.x - f.x), atk: Math.hypot(o.x - f.x, o.y - f.y) < 34 }); }); return I; }, cam: () => ({ x: hold.o.x - 4, y: hold.o.y }) };

  S.keep = { bars: 2, line: ['Keep yours burning', 0.7, 4.2], dark: t => 0.35, zoom: t => lerp(1.5, 1.12, ease(t / 4.6)),
    set() { const m = world('green', 11), o = m.map.forts[0]; fort(m, 0, stone); again(m); side(m, 0).forEach((f, i) => { const a = 0.2 + i * 0.55; put(f, o.x + Math.cos(a) * 44, o.y + Math.sin(a) * 36, ['sword', 'spear', 'axe', 'bow', 'dagger', 'axe'][i], 2, a); }); hold = { m, o }; return m; }, go: () => ({}), cam: () => ({ x: hold.o.x, y: hold.o.y - 4 }) };

  S.end = { bars: 3, card: true, dark: () => 1, zoom: t => lerp(1.12, 1.2, t / 7), set: S.keep.set, go: () => ({}), cam: S.keep.cam };
  // ---- online ----
  const FRIENDS = [['Mika', { skin: 1, style: 1, hair: 4, hat: 0, outfit: 0 }], ['Jax', { skin: 5, style: 6, hair: 7, hat: 0, outfit: 6 }], ['Wren', { skin: 2, style: 0, hair: 2, hat: 3, outfit: 3 }], ['Theo', { skin: 6, style: 0, hair: 1, hat: 4, outfit: 1 }]];
  // The real lobby: friends come into your party one by one, then a match is found. (Their names are made up.)
  S.party = { bars: 2, ui: true, set() { const m = world('green', 11), $ = id => document.getElementById(id), N = M.online.Net; ARENA.state = 'title'; ARENA.me = null; ARENA.landAt = 1e9; document.body.classList.remove('starting'); document.body.classList.add('party'); for (const id of ['menu', 'lobbyBg', 'mmBox']) $(id).classList.add('kept'); $('menu').hidden = false; $('hud').hidden = true; $('meName').textContent = 'You'; const me = { pid: 1, name: 'You', leader: true }; N.you = 1; N.room = { code: 'x', size: 6, phase: 'lobby', people: [me] }; M.lobby.showRoom(); hold = { m, N, n: 0 }; return m; },
    go: () => ({}), cam: () => ({ x: hold.m.map.forts[0].x + 40, y: hold.m.map.forts[0].y }),
    each(t) { const n = Math.min(4, Math.floor((t - 0.05) / (BAR / 4)) + 0), $ = id => document.getElementById(id); if (n > hold.n) { hold.n = n; hold.N.room = { ...hold.N.room, people: [hold.N.room.people[0], ...FRIENDS.slice(0, n).map(([name, look], i) => ({ pid: i + 2, name, look }))] }; M.lobby.showRoom(); window.HEARD.push([window.VT, 'streak', 0.8, 0]); }
      const f = t > BAR * 1.35; if (f && !hold.f) { hold.f = 1; $('mmBox').hidden = false; $('mmText').textContent = 'Match found!'; window.HEARD.push([window.VT, 'begin', 1, 0]); } } };
  // The game's own team reveal, with your party in gold
  S.reveal = { bars: 1, zoom: () => 1.25, set() { const m = world('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 170, 130); squad(m); m.phase = 'countdown'; m.countdown = 2.95; again(m); side(m, 0).forEach((f, i) => put(f, o.x - 68 + i * 34, o.y + 54, null, 0, 1.3)); document.getElementById('hud').classList.add('kept'); document.body.classList.add('count'); hold = { m, o }; return m; }, go: () => ({}), cam: () => ({ x: hold.o.x, y: hold.o.y - 14 }) };
  const squad = m => { const me = m.fighters.find(f => f.ctrl === 'human'); me.party = 1; side(m, me.team).forEach((f, i) => { if (FRIENDS[i]) { f.name = FRIENDS[i][0]; f.party = 1; f.look = M.data.lookFrom({ ...M.data.DEFAULT_LOOK, ...FRIENDS[i][1] }, M.data.TEAMS[f.team]); } else f.name = 'Nova'; }); };
  const march = S.march.set; S.march.set = () => { const m = march(); squad(m); return m; };
  // three teams at once
  S.brawl = { bars: 2, zoom: t => 1.6 + t * 0.04, set() { const m = world('green', 23), x = m.map.cx, y = m.map.cy + 20; clear(m, x, y, 210, 150); squad(m); again(m); const W = ['sword', 'axe', 'spear', 'dagger', 'sword']; for (const t of [0, 1, 2]) { const a = -2.6 + t * 2.094; side(m, t).slice(0, 5).forEach((f, i) => { put(f, x + Math.cos(a) * 50 + (i % 3 - 1) * 20, y + Math.sin(a) * 44 + (i > 2 ? 18 : -6), W[(i + t) % 5], 1 + (i % 2), a + Math.PI); f.ctrl = 'bot'; }); } hold = { m, x, y }; for (let i = 0; i < 40; i++) stepMatch(m, S.brawl.go(m)); return m; },
    go: m => bots(m, m.fighters.filter(f => f.ctrl === 'bot' && f.alive)), cam: () => { const A = hold.m.fighters.filter(f => f.ctrl === 'bot' && f.alive), L = A.filter(f => A.some(g => g.team !== f.team && Math.hypot(f.x - g.x, f.y - g.y) < 48)), n = L.length; return n ? drift({ x: L.reduce((q, f) => q + f.x, 0) / n, y: 6 + L.reduce((q, f) => q + f.y, 0) / n }) : hold.at || { x: hold.x, y: hold.y }; } };

  // ---- THE EDITS ---- [shot, bars, what else]: from: where in the shot the cut comes in, secs; speed: how fast it all goes; line: what it says; feel: the music, 0 calm to 1 battle.
  S.EDITS = {
    hype: [
      ['golem', 0.5, { from: 2.2, line: '' }], ['mortar', 0.5, { from: 1.3, line: '' }], ['brawl', 0.5, { from: 0.4, line: '' }], ['fire', 0.5, { from: 0.55, line: '' }],
      ['ember', 1, { from: 1.7, line: 'Every team has a fire', feel: 0.15, soft: true }], ['gather', 0.5, { from: 0.5, line: 'Gather', feel: 0.7 }], ['build', 1, { from: 0.1, speed: 1.9, line: 'Build', feel: 0.7 }], ['arm', 0.5, { from: 0.8, line: 'Arm up', feel: 0.8 }],
      ['party', 2, { line: 'Party up with friends', feel: 0.75 }], ['reveal', 1, { line: '', feel: 0.8 }], ['march', 1, { from: 0.4, line: 'Go put out theirs' }],
      ['brawl', 1.5, { from: 0.1, line: 'Battle other players online' }], ['mortar', 1, { from: 1.75, line: 'Break their walls' }], ['fire', 0.5, { from: 0.5, line: 'Throw fire' }], ['golem', 1, { from: 1.2, line: 'Drive a Golem' }],
      ['snow', 0.5, { from: 0.2, line: 'Across snow' }], ['desert', 0.5, { from: 0.5, line: 'And sand' }], ['hearth', 2, { from: 1.35, line: 'Put out their fire' }], ['end', 2.5, { line: '' }]],
    story: ['ember', 'gather', 'build', 'arm', 'march', 'clash', 'mortar', 'fire', 'golem', 'snow', 'desert', 'hearth', 'keep', 'end'].map(n => [n, S[n].bars, { soft: true }]),
  };
  // Upright (--tall): how many of the map's pixels wide each shot is, from its start to its end, and the seconds it takes to get there.
  const TALL = { ember: [165, 200, 4.6], gather: [185, 185, 1], build: [185, 245, 4], arm: [178, 168, 2.3], march: [170, 195, 4.4], clash: [195, 180, 4], mortar: [200, 215, 1.8], fire: [190, 190, 1], golem: [185, 210, 3], brawl: [215, 195, 3], party: [230, 230, 1], reveal: [200, 200, 1], snow: [195, 185, 2], desert: [195, 185, 2], hearth: [180, 120, 4.4], keep: [180, 245, 4.6], end: [245, 230, 7] };
  S.tall = (name, t) => { const [a, b, d] = TALL[name]; return 360 / lerp(a, b, ease(t / d)); };
  S.kit = { world, side, put, clear, again, raise, fort, ring, PLAN, stone, to, bots, clamp, lerp, ease };   // (for soon.js, the "Coming soon" film)
  S.BAR = BAR; return S;
})();
