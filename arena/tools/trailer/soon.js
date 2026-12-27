// THE "COMING SOON" FILM (node tools/trailer.mjs out.mp4 --edit soon [--tall]). Its shots, light, captions and title; the score is score.py.
// It runs in the game's page after shots.js. Everything filmed is the real game; on top of it goes only a film's finish: a dusk grade,
// with the light coming from what burns in the game (Hearths, blasts, burning ground), and no names, bars or numbers.
// 100 beats a minute, so a beat is 0.6 s: 36 pictures at 60 a second, and every cut falls on a whole one. All times below are in seconds.
window.SOON = (() => {
  const { world, side, put, clear, again, raise, fort, PLAN, stone, to, bots, clamp, lerp, ease } = SHOTS.kit, M = window.MOD, D = M.data, G = window.ARENA, TS = 16, S = SHOTS;
  const { addPiece, pieceCenter } = M.build, { stepMatch } = M.match, T = M.map.T;
  let h = null, tall = false; const $ = id => document.getElementById(id);
  // Everyone's look: [skin, hair style, hair, hat, outfit trim, trail, headwear out of SKINS.head]
  const LOOKS = [[1, 1, 4, 0, 0, 1, 10], [5, 6, 7, 0, 6, 4, 0], [2, 0, 2, 3, 3, 2, 0], [6, 0, 1, 4, 1, 11, 0], [0, 2, 3, 0, 9, 8, 4], [3, 4, 0, 5, 10, 5, 0]];
  const dress = m => { for (const t of [0, 1, 2]) side(m, t).forEach((f, i) => { const [skin, style, hair, hat, outfit, trail, head] = LOOKS[(i + t * 2) % LOOKS.length]; f.look = D.lookFrom({ ...D.DEFAULT_LOOK, skin, style, hair, hat, outfit, trail, head }, D.TEAMS[t]); f.maxHp = 125; }); };
  const land = (l, seed) => { const m = world(l, seed); dress(m); return m; };
  const golem = (m, f, x, y, skin) => { M.mech.callMech(m, f, x, y); f.mech.wakeT = f.mech.boltT = 0; f.cd = 0; f.mech.skin = skin; f.aim = 0; return f; };
  const open = (m, x, y, r, k = T.MARBLE) => { const n = m.map.n; for (let ty = Math.floor((y - r) / TS); ty <= (y + r) / TS; ty++) for (let tx = Math.floor((x - r) / TS); tx <= (x + r) / TS; tx++) if (m.map.tiles[ty * n + tx] === T.WALL) m.map.tiles[ty * n + tx] = k; };   // (the ring without its stones: nobody hidden behind one)
  const late = (m, f) => { m.events.length = 0; f(); (window.LATE = window.LATE || []).push(...m.events.splice(0).map(e => (e.id === -1 ? { ...e, id: side(m, 0)[0].id } : e))); };   // a shot's own doing (a tree felled, a wall put up): kept for the page, which would miss it
  const still = aim => ({ mx: 0, my: 0, aim });
  const slow = (from, till, k) => t => (t < from ? 1 : t < till ? k : lerp(k, 1, ease((t - till) / 0.5)));   // full speed, then slowly from a blow till a moment later
  const punch = (t, at, k = 0.07) => (t < at ? 0 : k * Math.exp(-(t - at) * 5));                             // the camera kicks in on a blow

  // wide: how many of the map's pixels across the picture is, [upright, wide]. night: how dark the dusk is, 0 to 1. pre: played this long before the cut, unseen.
  const def = (name, o) => { S[name] = { night: 0.55, pre: 0, cam: () => ({ x: 0, y: 0 }), go: () => ({}), ...o }; };

  // 1. A Golem comes through a stone wall. The blow is on 0.3: something has to happen before anyone can scroll on.
  def('hook', { pre: 1.5, night: 0.5, wide: t => [lerp(128, 112, ease(t / 2.2)), lerp(250, 222, ease(t / 2.2))], rate: slow(0.34, 1.6, 0.27), kick: t => punch(t, 0.3, 0.12), black: t => (t > 2.02 ? 1 : 0),
    set() { const m = land('green', 23), o = m.map.forts[1]; fort(m, 1, stone); clear(m, o.x - 170, o.y, 130, 100); again(m); for (const b of Object.values(m.builds)) if (b.team === 1 && b.kind === 'stone') b.hp = 200;
      const f = golem(m, side(m, 0)[0], o.x - 160, o.y + 4, 8), L = side(m, 1).slice(0, 4); L.forEach((g, i) => put(g, o.x - 82 + (i % 2) * 13, o.y - 20 + i * 15, ['sword', 'axe', 'spear', 'sword'][i], 1, Math.PI)); h = { m, o, f, L }; return m; },
    go(m, t) { const I = { [h.f.id]: { mx: t < 0 ? 1 : 0, my: 0, aim: 0, atk: t > -0.27 && t < 0 } }; h.L.forEach(g => { I[g.id] = still(Math.PI); }); return I; },
    cam: () => ({ x: h.o.x - 98, y: h.o.y - 6 }) });

  // 2. One small fire in the dark, and the ones it belongs to come in to it.
  def('lone', { night: 0.97, pre: 0.5, soft: true, wide: t => [lerp(92, 130, ease(t / 3.8)), lerp(204, 262, ease(t / 3.8))],
    set() { const m = land('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 230, 200); again(m); h = { m, o, L: side(m, 0).slice(0, 5) }; h.L.forEach((f, i) => { const a = 0.25 + i * 0.66; h['a' + i] = a; put(f, o.x + Math.cos(a) * 112, o.y + Math.sin(a) * 92, null, 0, a + Math.PI); }); return m; },
    go(m, t) { const I = {}; h.L.forEach((f, i) => { const a = h['a' + i], x = h.o.x + Math.cos(a) * 40, y = h.o.y + Math.sin(a) * 31; I[f.id] = t > 0.35 + (i % 3) * 0.12 ? to(f, x, y, { aim: a + Math.PI }) : still(a + Math.PI); }); return I; },
    cam: () => ({ x: h.o.x, y: h.o.y - 2 }) });

  // 3. Gathering: trees coming down
  def('chop', { night: 0.42, pre: 0.8, wide: t => [lerp(136, 128, t / 2.4), lerp(244, 230, t / 2.4)],
    set() { const m = land('green', 11), o = m.map.forts[0], n = m.map.n, tile = (x, y, k) => { m.map.tiles[(o.ty + y) * n + o.tx + x] = k; }; clear(m, o.x, o.y, 260, 190);
      for (const [x, y] of [[-5, -5], [-3, -4], [-1, -5], [1, -4], [3, -5], [5, -4], [-6, -3], [-4, -7], [-2, -7], [0, -8], [2, -7], [4, -7], [6, -6], [-7, -6], [7, -8], [-6, -9], [-9, -5], [-8, -8], [9, -5], [8, -3], [10, -7], [-3, -9], [3, -9], [5, -10], [-1, -10], [1, -11]]) tile(x, y, T.TREE); for (const [x, y] of [[-4, -1], [4, -1]]) tile(x, y, T.ROCK); again(m);
      const at = [[-3, -4, 1, 0.5], [1, -4, -1, 0.6], [5, -4, -1, 0.5], [-4, -1, 1, 0.4], [4, -1, -1, 0.3]]; h = { m, o, A: at.map(([x, y, dx, dy], i) => { const X = (o.tx + x + 0.5) * TS, Y = (o.ty + y + 0.5) * TS; return [put(side(m, 0)[i], X + dx * 17, Y + dy * 19, 'axe', 0, Math.atan2(-dy, -dx)), X, Y]; }) }; return m; },
    go(m, t) { const I = {}; h.A.forEach(([f, X, Y], i) => { I[f.id] = { mx: 0, my: 0, aim: Math.atan2(Y - f.y + 4, X - f.x), atk: t > -0.8 + i * 0.12 }; }); [[0.6, 0, -3, -4], [1.2, 1, 1, -4], [1.8, 2, 5, -4]].forEach(([w, i, x, y]) => { if (t >= w - 0.01 && !h['cut' + i]) { h['cut' + i] = 1; late(m, () => M.nature.fell(m, h.A[i][0], h.o.tx + x, h.o.ty + y)); } }); return I; }, cam: t => ({ x: h.o.x + 8, y: h.o.y - 50 + t * 4 }) });

  // 4. The fort goes up round the fire, in time with the drums: a few stones every quarter beat, a building on every beat.
  const BUILD = [...stone.slice(0, 48), ...stone.slice(48)], ringN = stone.filter(p => p[0] === 'stone' || p[0] === 'door').length;
  def('raise', { night: 0.5, wide: t => [lerp(196, 246, ease(t / 3)), lerp(340, 478, ease(t / 3))],
    set() { const m = land('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 230, 200); again(m); side(m, 0).slice(0, 5).forEach((f, i) => { const a = i * 1.25 + 0.3; put(f, o.x + Math.cos(a) * 34, o.y + Math.sin(a) * 32, 'axe', 0, a); }); h = { m, o, w: 0, b: 0 }; return m; },
    go(m, t) { const q = Math.floor(t / 0.15 + 0.12), wantW = Math.min(ringN, Math.floor((q + 1) * ringN / 18)), wantB = Math.min(5, Math.floor(t / 0.6 + 0.03)); late(m, () => { while (h.w < wantW) raise(m, 0, BUILD[h.w++], true); while (h.b < wantB) raise(m, 0, BUILD[ringN + h.b++], true); });
      const I = {}; side(m, 0).slice(0, 5).forEach((f, i) => { const a = i * 1.25 + 0.3 + t * 0.5; I[f.id] = to(f, h.o.x + Math.cos(a) * 36, h.o.y + Math.sin(a) * 34); }); return I; }, cam: () => ({ x: h.o.x, y: h.o.y + (tall ? 22 : 10) }) });

  // 5. At the gate, armed, waiting
  def('gate', { night: 0.66, pre: 0.4, wide: t => [lerp(152, 138, ease(t / 1.9)), lerp(330, 312, ease(t / 1.9))],
    set() { const m = land('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 230, 220); fort(m, 0, stone); again(m); const W = ['mace', 'sword', 'scythe', 'spear', 'axe']; side(m, 0).slice(0, 5).forEach((f, i) => put(f, o.x + (i - 2) * 21, o.y + 122 + (2 - Math.abs(i - 2)) * 9, W[i], 3, Math.PI / 2 + (i - 2) * 0.12)); h = { m, o }; return m; },
    go() { const I = {}; side(h.m, 0).slice(0, 5).forEach(f => { I[f.id] = still(f.aim); }); return I; }, cam: () => ({ x: h.o.x, y: h.o.y + (tall ? 114 : 94) }),
    lights: () => [[h.o.x, h.o.y + 128, 74, '#ffb46a', 0.8]] });

  // 6. THE DROP. Three teams run in from three sides and meet in the middle on the second beat.
  def('three', { night: 0.36, pre: 0.25, wide: t => [lerp(158, 116, ease(t / 1.6)), lerp(290, 212, ease(t / 1.6))], kick: t => punch(t, 0.6, 0.06),
    set() { const m = land('green', 23), x = m.map.cx, y = m.map.cy + 20; clear(m, x, y, 230, 190); open(m, x, y, 170); again(m); const W = [['mace', 'sword', 'scythe', 'spear', 'axe'], ['scythe', 'axe', 'sword', 'sword', 'mace'], ['sword', 'scythe', 'spear', 'axe', 'sword']]; h = { m, x, y, L: [] };
      // one of each team in the middle; and a pair where each two teams meet. Nine, not fifteen: people follow a simple picture better
      for (const t of [0, 1, 2]) side(m, t).slice(0, 3).forEach((f, i) => { const a = Math.PI / 2 + t * 2.0944, c = Math.cos(a), s = Math.sin(a), sd = i % 2 ? -1 : 1, off = i ? sd * (i > 2 ? 44 : 20) : 0, back = i > 2 ? 118 : 98; put(f, x + c * back - s * off, y + s * back + c * off, W[t][i], 3, a + Math.PI); f.maxHp = f.hp = 900;
        const b = a + sd * Math.PI / 3, R = i > 2 ? 68 : 40, bx = i ? Math.cos(b) * R : 0, by = i ? Math.sin(b) * R * (tall ? 1 : 0.7) : 0, k = i ? 11 : 13; h.L.push([f, x + bx + c * k, y + by + s * k, x + bx, y + by, t * 3 + i]); }); return m; },
    go(m, t) { const I = {}; for (const [f, X, Y, U, V, n] of h.L) { const a = Math.atan2(V - f.y, U - f.x), far = Math.hypot(X - f.x, Y - f.y); I[f.id] = to(f, X, Y, { run: t < 0.6, aim: far > 24 ? undefined : a, atk: t > 0.42 + (n % 3) * 0.06 && (t < 0.9 || Math.sin(t * 5.2 + n * 2.1) > -0.2) }); } return I; }, cam: () => ({ x: h.x, y: h.y - 2 }), lights: () => [[h.x, h.y, 90, '#ffb878', 0.5]] });

  // 7. The mace, wound right up, let go on 1.2: everyone round it goes flying.
  def('mace', { night: 0.5, pre: 0.2, wide: t => [lerp(142, 112, ease(t / 1.25)), lerp(262, 205, ease(t / 1.25))], rate: slow(1.24, 1.95, 0.28), kick: t => punch(t, 1.2, 0.12),
    set() { const m = land('desert', 37), o = m.map.forts[1], x = o.x - 4, y = o.y + 46; clear(m, o.x, o.y, 230, 200); fort(m, 1, stone.filter(p => p[0] === 'stone' || p[0] === 'door' || p[0] === 'armory' || p[0] === 'tower')); again(m); const f = put(side(m, 0)[0], x, y, 'mace', 3, 0.25), L = side(m, 1).slice(0, 4); f.look = D.lookFrom({ ...D.DEFAULT_LOOK, skin: 1, style: 1, hair: 4, trail: 1, head: 10 }, D.TEAMS[0]);
      const A = [-0.75, -0.1, 0.55, 1.2]; L.forEach((g, i) => { put(g, x + Math.cos(A[i]) * 62, y + Math.sin(A[i]) * 44, ['sword', 'axe', 'spear', 'scythe', 'sword', 'axe'][i], 1, A[i] + Math.PI); g.maxHp = 125; g.hp = 12; }); h = { m, x, y, f, L, A }; return m; },
    go(m, t) { const I = { [h.f.id]: { mx: 0, my: 0, aim: 0.2, atk: t > 0.18 && t < 1.12 } }; h.L.forEach((g, i) => { const a = h.A[i]; I[g.id] = t < 1.2 ? to(g, h.x + Math.cos(a) * 22, h.y + Math.sin(a) * 20, { aim: a + Math.PI }) : still(a + Math.PI); }); h.f.hp = 125; return I; },
    cam: () => ({ x: h.x + 10, y: h.y - 10 }) });

  // 8. The Mortar: fired on 0.6, down on their wall on 1.8 (the shell's own flight is 0.8 s, a little stretched), then everyone through the gap.
  def('shell', { night: 0.55, pre: 0.2, wide: t => [lerp(lerp(106, 146, ease(t / 1.2)), 136, ease((t - 1.8) / 1.6)), lerp(205, 262, ease(t / 1.4))], rate: t => (t < 0.6 ? 1 : t < 1.8 ? 0.8 / 1.2 : t < 2.4 ? 0.4 : lerp(0.4, 1, ease((t - 2.4) / 0.3))), kick: t => punch(t, 1.8, 0.14),
    set() { const m = land('green', 11), o = m.map.forts[1]; clear(m, o.x - 150, o.y, 220, 170); fort(m, 1); const b = addPiece(m, o.tx - 17, o.ty - 1, 'mortar', 0); again(m); const c = pieceCenter(m, b), L = side(m, 0), E = side(m, 1), f = put(L[0], c.x - 2, c.y + 8, 'sword', 2); M.combat.manMortar(m, f, b); f.act.ready = m.time;
      for (const p of Object.values(m.builds)) if (p.team === 1 && p.kind === 'wall') p.hp = 60;
      L.slice(1, 5).forEach((g, i) => put(g, o.x - 210 + (i % 2) * 20, o.y - 30 + i * 22, ['axe', 'sword', 'scythe', 'mace'][i], 2)); E.slice(0, 4).forEach((g, i) => { put(g, o.x - 76 + (i % 2) * 14, o.y - 24 + i * 16, ['sword', 'axe', 'spear', 'axe'][i], 1, Math.PI); }); h = { m, o, c, f, L: L.slice(1, 5), E: E.slice(0, 4), n: 0 }; return m; },
    go(m, t) { const { o, f, L, E } = h, I = {}, fire = t >= 0.58 && !h.n; if (fire) { h.n = 1; f.act.ready = 0; } I[f.id] = { mx: 0, my: 0, aim: 0, cast: fire, to: { x: o.x - 5.6 * TS, y: o.y + 2 } };
      L.forEach((g, i) => { I[g.id] = t > 1.95 ? to(g, o.x - 34, o.y - 18 + i * 12, { run: true, atk: g.x > o.x - 78 }) : still(0); }); E.forEach(g => { I[g.id] = still(Math.PI); }); return I; },
    cam: t => ({ x: lerp(h.c.x + 16, h.o.x - 84, ease((t - 0.62) / 1.0)), y: h.o.y - 6 }) });

  // 9. Golem on Golem: a step a beat, a blow on 1.2
  def('titans', { night: 0.52, pre: 0.6, wide: t => [lerp(146, 118, ease(t / 2.2)), lerp(280, 222, ease(t / 2.2))], rate: slow(1.24, 1.75, 0.35), kick: t => punch(t, 1.2, 0.12),
    set() { const m = land('snow', 31), x = m.map.cx, y = m.map.cy + 230; clear(m, x, y, 150, 90); open(m, x, y, 150, T.GRASS); again(m); const a = golem(m, side(m, 0)[0], x - 78, y, 8), b = golem(m, side(m, 1)[0], x + 78, y, 3); b.aim = Math.PI; const L = side(m, 0).slice(1, 3), E = side(m, 1).slice(1, 3); L.forEach((g, i) => put(g, x - 120 - (i % 2) * 14, y - 34 + i * 34, ['sword', 'scythe', 'axe'][i], 2)); E.forEach((g, i) => put(g, x + 120 + (i % 2) * 14, y - 34 + i * 34, ['spear', 'sword', 'mace'][i], 2, Math.PI)); h = { m, x, y, a, b, L, E }; return m; },
    go(m, t) { const { a, b, L, E, x, y } = h, I = {}; I[a.id] = { mx: t < 0.62 ? 1 : 0, my: 0, aim: 0, atk: t > 0.62 && t < 0.9 }; I[b.id] = { mx: t < 0.62 ? -1 : 0, my: 0, aim: Math.PI, atk: t > 0.8 && t < 1.1 };
      const run = (g, i, s) => { I[g.id] = to(g, x - s * (22 - (t > 0.9 ? 16 : 0)), y - 44 + i * 44, { run: t > 0.3, atk: t > 1.2 }); }; L.forEach((g, i) => run(g, i, 1)); E.forEach((g, i) => run(g, i, -1)); return I; }, cam: () => ({ x: h.x, y: h.y - 14 }) });

  // The burst: four quick ones
  def('blaze', { night: 0.5, pre: 0.3, wide: () => [150, 275], kick: t => punch(t, 0.28, 0.1),
    set() { const m = land('snow', 31), o = m.map.forts[1]; fort(m, 1, stone); clear(m, o.x - 150, o.y, 110, 110); again(m); for (const b of Object.values(m.builds)) if (b.kind === 'stone' && b.team === 1) b.hp = 260; const f = put(side(m, 0)[0], o.x - 158, o.y + 4, 'sword', 3); f.spell = 'fireball'; side(m, 1).slice(0, 3).forEach((g, i) => put(g, o.x - 72 + i * 6, o.y - 18 + i * 20, 'sword', 1, Math.PI)); h = { m, o, f }; return m; },
    go(m, t) { const I = { [h.f.id]: { mx: 0, my: 0, aim: 0, cast: t > -0.24 && t < 0.1 } }; side(m, 1).slice(0, 3).forEach(g => { I[g.id] = still(Math.PI); }); return I; }, cam: () => ({ x: h.o.x - 104, y: h.o.y - 2 }) });
  const duel = (l, seed, wA, wB, W) => ({ night: 0.45, pre: 0.55, wide: () => W, kick: t => punch(t, 0, 0.06),
    set() { const m = land(l, seed), x = m.map.cx, y = m.map.cy + 220; clear(m, x, y, 120, 70); open(m, x, y, 130, T.GRASS); again(m); const a = side(m, 0).slice(0, wA.length), b = side(m, 1).slice(0, wB.length); a.forEach((f, i) => put(f, x - 62 - (i % 2) * 8, y - (wA.length - 1) * 12 + i * 24, wA[i], 3, 0)); b.forEach((f, i) => put(f, x + 62 + (i % 2) * 8, y - (wB.length - 1) * 12 + i * 24, wB[i], 1, Math.PI)); h = { m, x, y, a, b }; return m; },
    go(m, t) { const I = {}; for (const f of h.a) I[f.id] = to(f, h.x - 13, f.y, { run: t < -0.2, atk: t > -0.32, aim: 0 }); for (const f of h.b) I[f.id] = to(f, h.x + 13, f.y, { run: t < -0.2, atk: t > -0.1, aim: Math.PI }); return I; }, cam: () => ({ x: h.x, y: h.y - 6 }) });
  def('dunes', duel('desert', 37, ['sword', 'scythe', 'axe', 'spear'], ['axe', 'sword', 'mace', 'sword'], [140, 250]));
  def('reap', duel('green', 23, ['scythe'], ['sword', 'axe', 'sword'], [104, 190]));
  def('fist', { night: 0.5, pre: 0.62, wide: () => [118, 215], kick: t => punch(t, 0, 0.1),
    set() { const m = land('snow', 31), o = m.map.forts[1]; clear(m, o.x, o.y, 230, 200); fort(m, 1, stone); again(m); for (const b of Object.values(m.builds)) if (b.kind === 'armory' && b.team === 1) b.hp = 100; const f = golem(m, side(m, 0)[0], o.x - 14, o.y - 44, 1); f.aim = Math.PI; side(m, 1).slice(0, 2).forEach((g, i) => put(g, o.x - 44, o.y - 24 + i * 16, 'sword', 1, 0)); h = { m, o, f }; return m; },
    go(m, t) { const I = { [h.f.id]: { mx: 0, my: 0, aim: Math.PI, atk: t > -0.6 && t < -0.2 } }; side(m, 1).slice(0, 2).forEach(g => { I[g.id] = still(0); }); return I; }, cam: () => ({ x: h.o.x - 34, y: h.o.y - 48 }) });

  // 11. Their fire. The last blow lands on 1.2 and it goes out: the light goes with it.
  def('last', { night: 0.68, dim: true, pre: 1.0, wide: t => [lerp(118, 92, ease(t / 2.6)), lerp(215, 170, ease(t / 2.6))], rate: slow(1.22, 9, 0.35), kick: t => punch(t, 1.2, 0.08), black: t => 0.92 * ease((t - 1.9) / 1.0),
    set() { const m = land('green', 11), o = m.map.forts[1]; clear(m, o.x, o.y, 230, 200); fort(m, 1, stone); again(m); h = { m, o, L: side(m, 0).slice(0, 4), b: Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === 1), out: false }; h.b.maxHp = h.b.hp = 1600; h.L.forEach((f, i) => { const a = [2.7, 3.7, 0.45, -0.5][i]; put(f, o.x + Math.cos(a) * 40, o.y + Math.sin(a) * 30, ['axe', 'sword', 'mace', 'sword'][i], 2, a + Math.PI); }); return m; },
    go(m, t) { const { o, L, b } = h, I = {}; if (!m.teams[1].hearth) h.out = true; if (!h.out) { b.hp = t > 1.17 ? 0.5 : Math.max(b.hp, 300); if (t > 1.17) late(m, () => M.build.damagePiece(m, b, 99, L[0], 'melee')); if (!m.teams[1].hearth) h.out = true; }
      L.forEach((f, i) => { const a = [2.7, 3.7, 0.45, -0.5][i]; I[f.id] = h.out ? still(Math.atan2(o.y - f.y, o.x - f.x)) : to(f, o.x + Math.cos(a) * 26, o.y + Math.sin(a) * 20, { aim: Math.atan2(o.y - f.y, o.x - f.x), atk: t < 1.15 }); }); return I; }, cam: () => ({ x: h.o.x, y: h.o.y - 6 }) });

  // 12. The title. Behind it, your own fort at night, nearly lost in the dark.
  def('title', { night: 0.93, title: true, wide: t => [lerp(236, 250, t / 5), lerp(400, 424, t / 5)], set() { const m = land('green', 11), o = m.map.forts[0]; clear(m, o.x, o.y, 230, 200); fort(m, 0, stone); M.build.removePiece(m, Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === 0)); again(m); h = { m, o }; return m; }, cam: () => ({ x: h.o.x, y: h.o.y + 20 }), lights: () => [[h.o.x, h.o.y - 6, 118, '#ffa04a', 1], [h.o.x, h.o.y - 8, 44, '#ffe0a8', 0.9]] });   // (its own Hearth away: the title's flame burns in its place)

  // ---- THE EDIT ---- keep: which of the game's own sounds are kept in a shot, and how loud.
  const SFX = { slam: 0.8, crumble: 0.7, shatter: 0.6, stoneHit: 0.5 };
  S.EDITS.soon = [['hook', 2.4, SFX], ['lone', 3.6, {}], ['chop', 2.4, { chop: 0.55, timber: 0.6, creak: 0.4, pick: 0.35 }], ['raise', 3.0, { place: 0.3, placeStone: 0.45 }], ['gate', 1.8, {}],
    ['three', 3.6, { hit: 0.35, heavy: 0.3, reap: 0.35, smash: 0.4 }], ['mace', 2.4, { charged: 0.6, whoosh: 0.8, smash: 0.8, hit: 0.4 }], ['shell', 3.6, { mortar: 0.8, whistle: 0.35, mortarFall: 0.5, mortarHit: 0.9, crumble: 0.5, splinter: 0.5 }], ['titans', 2.4, { mechStep: 0.6, slam: 0.8, golemHit: 0.6 }],
    ['blaze', 0.6, { fireBurst: 0.8 }], ['dunes', 0.6, { hit: 0.4, swing: 0.3 }], ['reap', 0.3, { reap: 0.6, hit: 0.4 }], ['fist', 0.3, { slam: 0.8 }], ['last', 3.0, { fireHit: 0.5, hearthDown: 0.7 }], ['title', 4.8, {}]].map(([n, secs, keep]) => [n, 0, { secs, keep }]);
  // What it says, in the film's own time: [text, from, till, how: soft or hit, small]
  const at = {}; { let q = 0; for (const [n, , o] of S.EDITS.soon) { at[n] = q; q += o.secs; } }
  const LINES = [['HEARTHENFELL', at.lone + 0.15, at.lone + 1.35, 'name'], ['Every team has a fire', at.lone + 1.4, at.lone + 3.58, 'soft'], ['Protect yours', at.raise + 0.0, at.raise + 2.9, 'hit'], ['Bring your friends', at.gate + 0.0, at.gate + 1.78, 'hit'], ['Put out theirs', at.three + 1.2, at.three + 3.55, 'hit'], ['Break their walls', at.shell + 1.8, at.shell + 3.58, 'hit'], ['Drive a Golem', at.titans + 0.0, at.titans + 2.35, 'hit']];

  // ---- light ----
  const hex = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const flick = (t, k) => 1 + 0.05 * Math.sin(t * 9 + k) + 0.04 * Math.sin(t * 23 + k * 3);
  function lights(t) {                                    // [x, y, how far, colour, how strong]
    const L = [], m = h.m; for (const b of Object.values(m.builds)) { if (b.kind === 'hearth') { const c = pieceCenter(m, b), w = b.team === 0 ? '#ffa04a' : D.TEAMS[b.team].flame[1]; L.push([c.x, c.y - 6, 118 * flick(t, b.id), w, 1], [c.x, c.y - 8, 44 * flick(t, b.id + 2), b.team === 0 ? '#ffe0a8' : '#d8f0ff', 0.9]); } else if (b.kind === 'turret') { const c = pieceCenter(m, b); L.push([c.x, c.y - 18, 40, '#ff9a4a', 0.7]); } }
    for (const b of G.fx.booms || []) L.push([b.x, b.y, b.r * 6, '#ffb060', 1.3 * clamp(b.life / b.max, 0, 1)]);
    for (const p of m.projectiles) if (p.kind !== 'arrow') L.push([p.x, p.y - (p.high ? 60 * Math.sin(Math.PI * clamp(1 - p.life / (p.max || p.life), 0, 1)) : 0), 78, '#ff9a4a', 1]);
    for (const f of m.fires || []) L.push([f.x, f.y, f.r * 4, '#ff8a3a', 0.9 * clamp(f.t, 0, 1)]);
    for (const f of [...m.fighters, ...m.golems]) if (f.mech && f.alive !== false) { const s = D.SKINS.golem[f.mech.skin || 0]; L.push([f.x, f.y - 20, 86, s.gem ? s.gem[1] : '#8fe8ff', 0.75]); }
    return L;
  }

  function stage() {
    const o = $('over'), st = document.createElement('style'), W = innerWidth, H = innerHeight; for (const id of ['dark', 'flash', 'cap', 'card', 'black']) $(id).remove(); o.querySelectorAll('.edge').forEach(e => e.remove());
    o.innerHTML = '<canvas id="night"></canvas><canvas id="glow"></canvas><div id="black"></div><div id="tt" hidden><canvas id="sparks"></canvas><canvas id="flame" width="24" height="34"></canvas><h1>HEARTHENFELL</h1><h2>COMING SOON</h2></div><div id="line"></div><div id="white"></div>';
    st.textContent = `#film{filter:brightness(1.1) contrast(1.06) saturate(1.1)} #night,#glow{position:fixed;inset:0;width:100%;height:100%} #night{mix-blend-mode:multiply} #glow{mix-blend-mode:screen} #black{position:fixed;inset:0;background:#000;opacity:0} #white{position:fixed;inset:0;background:#fff0d0;opacity:0}
#over{display:contents} #over>*{z-index:99;color:#f6ead2;font-family:"Jersey 10";text-align:center}
#line{position:fixed;left:0;right:0;bottom:${tall ? 24.5 : 6.5}%;font-size:${tall ? 118 : 124}px;line-height:1;letter-spacing:.01em;white-space:nowrap;text-shadow:6px 0 0 #120a08,-6px 0 0 #120a08,0 -6px 0 #120a08,6px 6px 0 #120a08,-6px 6px 0 #120a08,0 12px 0 #120a08,0 0 40px #000c;opacity:0;color:#fff2d6}
#line.name{bottom:auto;top:${tall ? 21 : 9}%;font-size:${tall ? 96 : 92}px;letter-spacing:.1em;text-indent:.1em;color:#ffc878;text-shadow:0 4px 0 #120a08,0 0 60px #ff8a3a66}
#tt{position:fixed;inset:0} #tt h1,#tt h2{position:absolute;left:0;right:0;margin:0;font-weight:400;line-height:.8;white-space:nowrap} #sparks{position:absolute;inset:0;width:100%;height:100%}
#flame{position:absolute;left:50%;image-rendering:pixelated;width:${tall ? 312 : 264}px;height:${tall ? 442 : 374}px;margin-left:-${tall ? 156 : 132}px;top:${tall ? 25.5 : 11}%}
#tt h1{top:${tall ? 51.5 : 50}%;font-size:${tall ? 202 : 290}px;letter-spacing:.005em;background:linear-gradient(#fff3cf 8%,#ffd37a 38%,#f08a35 78%,#b44a1e);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 ${tall ? 8 : 10}px 0 #2a0f08) drop-shadow(0 0 46px #ff7a2a77);padding:.1em 0}
#tt h2{top:${tall ? 65 : 76}%;font-size:${tall ? 122 : 128}px;letter-spacing:.2em;text-indent:.2em;color:#fff2d6;text-shadow:0 6px 0 #120a08,0 0 50px #000}`;
    document.head.append(st); for (const id of ['night', 'glow']) { $(id).width = Math.round(W / 6); $(id).height = Math.round(H / 6); } $('sparks').width = Math.round(W / 6); $('sparks').height = Math.round(H / 6); $('sparks').style.imageRendering = 'pixelated';
  }
  function paintLight(t, s, c, k, dusk) {                 // k: picture pixels to a map pixel
    const n = $('night'), W = n.width, H = n.height, x = n.getContext('2d'), g = $('glow').getContext('2d'), q = W / innerWidth, a = s.night * (s.soft || s.title || s.dim ? 1 : 0.62), sx = X => W / 2 + (X - c.x) * k * q, sy = Y => H / 2 + (Y - c.y) * k * q;
    const mix = (p, r) => Math.round(255 * lerp(p, r, a)); x.globalCompositeOperation = 'source-over'; x.fillStyle = `rgb(${mix(1, 0.10)},${mix(0.98, 0.075)},${mix(0.95, 0.16)})`; x.fillRect(0, 0, W, H); g.clearRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter'; g.globalCompositeOperation = 'lighter';
    const spot = (ctx, X, Y, R, col, v) => { if (!(v > 0 && R > 0)) return; if (!Number.isFinite(X + Y)) return; const r = ctx.createRadialGradient(X, Y, 0, X, Y, R); r.addColorStop(0, hex(col, Math.min(1, v))); r.addColorStop(0.45, hex(col, Math.min(1, v) * 0.5)); r.addColorStop(1, hex(col, 0)); ctx.fillStyle = r; ctx.fillRect(X - R, Y - R, R * 2, R * 2); };
    if (!s.soft && !s.title) spot(x, W / 2, H * 0.49, Math.max(W, H) * (tall ? 0.42 : 0.42), '#ffdcb0', 0.62 * a);   // a soft light on whoever it's about
    for (const [X, Y, R, col, v] of [...lights(t), ...(s.lights ? s.lights() : [])]) { spot(x, sx(X), sy(Y), R * k * q, col, v); spot(g, sx(X), sy(Y), R * k * q * 0.7, col, v * 0.2); }
    x.globalCompositeOperation = 'multiply'; const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.hypot(W, H) * 0.56); v.addColorStop(0, '#ffffff'); v.addColorStop(1, '#5c4c58'); x.fillStyle = v; x.fillRect(0, 0, W, H);
  }
  function sparks(t, amount) {                            // embers going up from the title's flame
    const c = $('sparks'), x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H); const cx = W / 2, base = H * (tall ? 0.47 : 0.42);
    for (let i = 0; i < 46; i++) { const r = k => { const q = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return q - Math.floor(q); }, life = 1.8 + r(1) * 2.4, p = ((t + r(2) * life) / life) % 1, y = base - p * H * (0.3 + 0.2 * r(3)), X = cx + (r(4) - 0.5) * W * (0.12 + p * 0.75) + Math.sin(t * 1.6 + i) * 3; x.globalAlpha = amount * (1 - p) * (0.5 + 0.5 * r(5)); x.fillStyle = ['#ffd27a', '#ff9a3c', '#ff6a2a'][i % 3]; const z = r(6) > 0.8 ? 2 : 1; x.fillRect(Math.round(X), Math.round(y), z, z); } x.globalAlpha = 1;
  }

  function start({ name, at: cutAt, tall: up }) {
    tall = up; window.CLEAN = true; stage(); const s = S[name], m = s.set(); let time = 0; window.HEARD = []; window.GOING = m2 => s.go(m2, time) || {}; window.CAMERA = () => s.cam(time);
    const film = $('film'), V0 = () => Math.max(1, G.V ? G.V.scale : tall ? 3 : 4), seen = {};
    window.SHOOT = (t, dt) => {
      time = t; window.VT = t; window.STEP(dt * 1000 * (s.rate ? s.rate(t) : 1)); G.state = 'play'; G.paused = false; if (G.fx.nums) G.fx.nums.length = 0; G.fx.hurt = 0;
      const across = s.wide(t)[tall ? 0 : 1] / (1 + (s.kick ? s.kick(t) : 0)), z = Math.max(1, innerWidth / (V0() * across)); film.style.transform = `scale(${z})`; paintLight(cutAt + t, s, s.cam(t), z * V0());
      $('black').style.opacity = s.black ? s.black(t) : 0; $('white').style.opacity = 0;
      const u = cutAt + t, L = LINES.find(l => u >= l[1] - 1e-4 && u < l[2]), c = $('line'); if (L) { const e = u - L[1], out = clamp((L[2] - u) / 0.2, 0, 1); c.className = L[3]; if (c.textContent !== L[0]) c.textContent = L[0]; c.style.opacity = L[3] === 'hit' ? Math.min(out, clamp(e / 0.04 + 0.3, 0, 1)) : Math.min(ease(e / 0.45), out); c.style.transform = L[3] === 'hit' ? `scale(${1 + 0.35 * Math.exp(-e * 18)})` : ''; } else c.style.opacity = 0;
      if (s.title) { $('tt').hidden = false; $('black').style.opacity = 0.45; D && M.lobby.drawEmblem($('flame'), t + 1); const hit = Math.exp(-t * 3.2), k = 1 + 0.1 * Math.exp(-t * 9) + t * 0.006, H1 = document.querySelector('#tt h1'), H2 = document.querySelector('#tt h2'), e2 = t - 1.2;
        H1.style.transform = `scale(${k})`; H1.style.filter = `brightness(${1 + 1.6 * hit}) drop-shadow(0 ${tall ? 8 : 10}px 0 #2a0f08) drop-shadow(0 0 ${46 + 60 * hit}px #ff7a2a)`; H2.style.opacity = e2 < 0 ? 0 : clamp(e2 / 0.05, 0, 1); H2.style.transform = `scale(${1 + (e2 < 0 ? 0 : 0.22 * Math.exp(-e2 * 14))})`; sparks(t, 1); $('white').style.opacity = 0.75 * Math.exp(-t * 11); if (t > 4.3) { $('tt').style.opacity = 1 - ease((t - 4.3) / 0.48); $('black').style.opacity = lerp(0.45, 1, ease((t - 4.3) / 0.48)); } }
    };
    for (let i = Math.round(s.pre * 60); i > 0; i--) window.SHOOT(-i / 60, 1 / 60);
    window.HEARD = [];
  }
  return { start, LINES };
})();
