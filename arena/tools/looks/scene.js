// The lobby as a place in the game: your own fort in the evening, you by the Hearth, room round the fire for friends. Drawn with the game's own pictures,
// every pixel the same size. What stands still is drawn once; only the fire, its light and the people move, on a canvas about 270 pixels wide.
// (A try-out for tools/looks/shoot.mjs, which gives it M: the game's own modules.)
window.lookScene = (M, opt = {}) => {
  const { treeSprite, rockSprite, palisadeTile, buildingSprite, hearthSprite, hearthFlag, ellipse } = M.art, { bodyFrames } = M.body, { bonfire } = M.parts, T = M.data.TEAMS[0];
  const c = document.createElement('canvas'), px = Math.max(3, Math.round(innerHeight / 168)), W = Math.ceil(innerWidth / px), H = Math.ceil(innerHeight / px); c.id = 'lookScene'; c.width = W; c.height = H;
  Object.assign(c.style, { position: 'fixed', left: 0, top: 0, width: W * px + 'px', height: H * px + 'px', imageRendering: 'pixelated', zIndex: 0 });
  const x = c.getContext('2d'), still = document.createElement('canvas'); still.width = W; still.height = H; const g = still.getContext('2d'), front = document.createElement('canvas'); front.width = W; front.height = H; const f = front.getContext('2d');
  let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, fx = Math.round(W * (opt.fire || 0.56)), fy = Math.round(H * 0.67), pic = (q, s, X, Y) => q.drawImage(s.c, Math.round(X) - s.ax, Math.round(Y) - s.ay);
  // the ground, trodden bare round the fire
  g.fillStyle = '#4d7a34'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H * 0.10; i++) { const X = (R() * W) | 0, Y = (R() * H) | 0; g.fillStyle = ['#446d2e', '#578640', '#5f8f45', '#3f662b'][(R() * 4) | 0]; g.fillRect(X, Y, 1 + (R() * 2 | 0), 1); }
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const d = Math.hypot((X - fx + 6) / 78, (Y - fy - 4) / 30) + (R() - 0.5) * 0.16; if (d < 1) { const n = R(); g.fillStyle = d < 0.86 ? (n < 0.08 ? '#8d6a42' : n > 0.93 ? '#6a4c2f' : '#7a593a') : '#6b5a36'; g.fillRect(X, Y, 1, 1); } }
  for (let i = 0; i < 90; i++) { const X = (R() * W) | 0, Y = (R() * H) | 0; if (Math.hypot((X - fx) / 90, (Y - fy) / 38) < 1) continue; g.fillStyle = '#35582a'; g.fillRect(X, Y, 1, 2); g.fillRect(X + 2, Y - 1, 1, 3); if (i % 6 === 0) { g.fillStyle = ['#f0e4cc', '#ebc152', '#e88aa8'][i % 3]; g.fillRect(X + 1, Y - 2, 1, 1); } }
  // the forest behind the wall, the wall, what's built inside it
  const wall = Math.round(H * 0.36), trees = []; for (let X = -10; X < W + 16; X += 11 + R() * 9) trees.push([X, wall - 14 - R() * 9, (R() * 9) | 0], [X + 6, wall - 30 - R() * 10, (R() * 9) | 0]);
  trees.sort((a, b) => a[1] - b[1]); for (const [X, Y, v] of trees) pic(g, treeSprite(v), X, Y);
  for (let X = -4, i = 0; X < W + 16; X += 16, i++) { const s = palisadeTile(10, T.color); g.drawImage(s.c, X - s.ax, wall - 16 - s.ay); }
  g.globalAlpha = 0.28; g.fillStyle = '#0c1410'; g.fillRect(0, wall, W, 3); g.globalAlpha = 1;
  const B = (k, X, Y, odds) => { const s = buildingSprite(k, T.color, T.shade, T.light, 0, 0, odds); g.drawImage(s.c, Math.round(X) - s.ax, Math.round(Y) - s.ay); return [Math.round(X), Math.round(Y), k]; };
  const lit = [B('armory', fx + 44, wall + 22, 1), B('mill', fx - 82, wall + 18, 1), B('tower', fx + 92, wall + 26, 2)];
  pic(g, rockSprite(1), fx - 104, wall + 34); const seat = (X, Y, w) => { ellipse(g, X + 1, Y + 2, w, 3, '#2a1d14'); g.fillStyle = '#1c1512'; g.fillRect(X - w, Y - 4, w * 2, 7); g.fillStyle = '#6b4528'; g.fillRect(X - w + 1, Y - 3, w * 2 - 2, 5); g.fillStyle = '#8a5a34'; g.fillRect(X - w + 1, Y - 3, w * 2 - 2, 1); g.fillStyle = '#d8b98a'; g.fillRect(X - w + 1, Y - 2, 2, 3); };
  seat(fx - 52, fy - 13, 11); seat(fx + 44, fy - 12, 11);
  // near the edges, dark leaves close to you
  for (const [X, Y, v] of [[-2, H + 6, 0], [16, H + 16, 5], [W + 2, H + 10, 6], [W - 20, H + 20, 2], [2, H * 0.62, 8]]) pic(f, treeSprite(v, false), X, Y); f.globalCompositeOperation = 'source-atop'; f.fillStyle = 'rgba(12,16,34,.72)'; f.fillRect(0, 0, W, H);
  const hs = hearthSprite(T.color), F = M.lookFrame, night = document.createElement('canvas'); night.width = W; night.height = H; const n = night.getContext('2d'), bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const light = []; for (let k = 0; k < 3; k++) { const D = n.createImageData(W, H); for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const d = Math.hypot(X - fx, (Y - fy) * 1.5) / (92 + k * 5), q = (bayer[(Y & 3) * 4 + (X & 3)] / 16 - 0.5) * 0.13; let a = Math.max(0, 1 - d); a = Math.max(0, Math.min(1, Math.round((a * a * 1.25 + q) * 8) / 8)); for (const [lx, ly, kind] of lit) { const w = kind === 'armory' ? 14 : 20, e = Math.hypot(X - lx - w, (Y - ly - 2) * 1.6) / 24; if (e < 1) a = Math.max(a, Math.round(((1 - e) * 0.45 + q) * 8) / 8); }
    const i = (Y * W + X) * 4; D.data[i] = 92 + 163 * a; D.data[i + 1] = 98 + 118 * a; D.data[i + 2] = 158 - 6 * a; D.data[i + 3] = 255; } light.push(D); }
  const lights = light.map(D => { const q = document.createElement('canvas'); q.width = W; q.height = H; q.getContext('2d').putImageData(D, 0, 0); return q; }), sparks = Array.from({ length: 16 }, (_, i) => ({ p: i / 16, s: R() * 6 }));
  const who = [{ look: opt.look || {}, x: fx - 31, y: fy + 9, dir: 'fdiag' }, ...(opt.friends || [])];
  const draw = t => {
    x.drawImage(still, 0, 0); pic(x, hs, fx, fy); const all = [...who].sort((a, b) => a.y - b.y);
    for (const p of all) { const dx = p.x - fx, dy = (p.y - fy) * 1.3, L = Math.hypot(dx, dy) || 1; x.globalAlpha = 0.3; for (let i = 0; i < 12; i++) ellipse(x, Math.round(p.x + dx / L * i * 1.4), Math.round(p.y + dy / L * i * 0.8), Math.max(1, 5 - i * 0.2), 2, '#0b0d18'); x.globalAlpha = 1; F(x, p, t); }
    x.globalCompositeOperation = 'multiply'; x.drawImage(lights[[0, 1, 2, 1][Math.floor(t * 9) & 3]], 0, 0); x.globalCompositeOperation = 'source-over';
    for (const [lx, ly, k] of lit) for (const [a, b, w, h] of M.art.PANES[k] || []) { x.fillStyle = '#ff9a3c'; x.fillRect(lx + a, ly + b, w, h); x.fillStyle = '#ffd463'; x.fillRect(lx + a + 1, ly + b, Math.max(1, w - 2), Math.max(1, h - 1)); }
    bonfire(x, fx, fy - 6, 1, t, T.flame, 1); hearthFlag(x, fx + 16, fy - 35, t, T.color, T.shade, T.light);
    for (const s of sparks) { const p = (t * 0.32 + s.p) % 1; x.globalAlpha = 1 - p; x.fillStyle = p < 0.4 ? '#ffd463' : '#ff7a2b'; x.fillRect(Math.round(fx + Math.sin(s.s + t * 1.4 + p * 5) * (3 + p * 14)), Math.round(fy - 18 - p * 62), 1, 1); } x.globalAlpha = 1;
    x.drawImage(front, 0, 0);
  };
  document.body.insertBefore(c, document.getElementById('menu')); let on = true; const loop = () => { if (on) { draw(performance.now() / 1000); requestAnimationFrame(loop); } }; loop();
  return { stop() { on = false; c.remove(); }, px, W, H, fx, fy, cost() { const a = performance.now(); for (let i = 0; i < 60; i++) draw(i / 20); x.getImageData(0, 0, 1, 1); return (performance.now() - a) / 60; } };
};
// one person standing in the scene (feet at p.x, p.y)
window.lookPerson = M => (x, p, t) => { const Fr = M.body.bodyFrames(M.data.lookFrom({ ...M.data.DEFAULT_LOOK, ...p.look })), flip = !!p.flip, s = Fr[p.dir] || Fr.front, fr = s.idle, img = flip ? fr.f : fr.n, q = M.body.place(fr, p.x, p.y, flip), b = Math.sin(t * 2.2 + p.x) > 0.3 ? 1 : 0, hip = Math.max(4, fr.foot - 2); x.drawImage(img, 0, hip, img.width, img.height - hip, q.dx, q.dy + hip, img.width, img.height - hip); x.drawImage(img, 0, 0, img.width, hip, q.dx, q.dy + b, img.width, hip); };
