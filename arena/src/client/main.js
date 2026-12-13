// STARTS EVERYTHING AND RUNS THE LOOP.
// Every frame: run the rules in fixed 1/60 s steps (your buttons + every bot's), turn what happened (events) into
// sparks, sounds and feed lines, move the camera, draw. Behind the title screen a bot-only match plays on its own.

import { makeConfig } from '../shared/config.js';
import { createMatch, stepMatch, shipCost } from '../shared/match.js';
import { botInputs } from '../shared/bots.js';
import { WEAPONS, RARITY, SPONSORS } from '../shared/data.js';
import { clamp, lerp } from '../shared/util.js';
import { createView, drawWorld } from './render.js';
import { makeTerrain } from './terrain.js';
import { Input, bindInput, sample } from './input.js';
import { initHud, updateHud, drawMini, setMiniMap, feed, toast, banner, bump, itemName, esc } from './hud.js';
import { buildMenu, Settings, howtoHTML, showResults, recordMatch, showRecords } from './menus.js';
import { play, unlockAudio, setMuted, isMuted } from './audio.js';
import { fighterFrames, iconURL } from './art.js';

const $ = id => document.getElementById(id);
const V = createView($('game'));
const newFx = () => ({ slashes: [], parts: [], rings: [], nums: [], corpses: [], flashes: new Map(), trails: new Map(), side: new Map(), flash: 0, hurt: 0 });
const G = {
  state: 'title', m: null, me: null, viewer: null, byId: new Map(), terrain: null, cam: { x: 0, y: 0 }, shake: 0, hitstop: 0,
  paused: false, acc: 0, last: 0, time: 0, fx: newFx(), ff: false, resultsAt: 0, recorded: false, watching: false,
  titleSwitch: 0, titleOverAt: 0, rotateOk: false, miniT: 0, alpha: 1,
};
const F = id => G.byId.get(id);

// ---------------- starting, ending ----------------
function useMatch(m) {
  G.m = m; G.byId = new Map(m.fighters.map(f => [f.id, f]));
  G.terrain = makeTerrain(m.map);
  G.fx = newFx(); G.acc = 0; G.hitstop = 0; G.ff = false;
}
function startTitle() {
  G.state = 'title'; G.paused = false; Input.enabled = false; G.me = null;
  useMatch(createMatch({ seed: (Math.random() * 2 ** 31) | 0, cfg: makeConfig({ players: 12 }) }));
  G.m.phase = 'live'; G.m.countdown = 0;
  G.viewer = G.m.fighters[0]; G.titleSwitch = 0; G.titleOverAt = 0;
  snapCam();
  $('hud').hidden = true; $('touch').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('menu').hidden = false;
  showRecords();
}
function startMatch() {
  unlockAudio(); play('click');
  const cfg = makeConfig(Settings.pt);
  useMatch(createMatch({ seed: (Math.random() * 2 ** 31) | 0, cfg, people: [{ name: 'You', sponsor: Settings.sponsor }] }));
  G.me = G.m.fighters.find(f => f.ctrl === 'human'); G.viewer = G.me;
  setMiniMap(G.terrain.minimap());
  G.state = 'play'; G.paused = false; G.recorded = false; G.resultsAt = 0; G.watching = false;
  Input.enabled = true; Input.latch = {}; Input.down.clear();
  $('menu').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('hud').hidden = false; $('spectate').hidden = true;
  initHud(); snapCam();
  $('pHowto').innerHTML = howtoHTML(Input.mode === 'touch');
  checkRotate();
}
function finishFor(won) {
  if (G.recorded) return;
  G.recorded = true;
  recordMatch(G.me, won);
  G.resultsAt = G.time + (won ? 3 : 2.4);
}
function openResults() {
  $('banner').hidden = true;
  G.resultsAt = 0; G.watching = false; $('spectate').hidden = true;
  showResults(G.m, G.me, { canWatch: G.m.phase !== 'over' });
}

// ---------------- the loop ----------------
function frame(ts) {
  const now = ts / 1000, dt = Math.min(0.1, now - (G.last || now));
  G.last = now; G.time += dt;
  const m = G.m;
  if (m) {
    const step = 1 / m.cfg.tickRate, running = !G.paused;
    if (running) {
      G.acc += dt * (G.ff ? 14 : 1);
      let n = 0;
      const max = G.ff ? 300 : 6;
      while (G.acc >= step && n < max) {
        n++;
        if (G.hitstop > 0) { G.hitstop -= step; G.acc -= step; continue; }
        const inputs = botInputs(m, {});
        if (G.state === 'play' && G.me.alive && !G.autoplay) inputs[G.me.id] = sample(m, G.me, toWorld);
        stepMatch(m, inputs);
        for (const e of m.events) onEvent(e);
        G.acc -= step;
        if (m.phase === 'over') G.ff = false;
      }
      if (n >= max) G.acc = 0;
    }
    G.alpha = running ? clamp(G.acc / step, 0, 1) : 1;
    if (G.state === 'title') titleDirector();
    updateFx(dt);
    if (G.terrain) G.terrain.warmStep();
    moveCam(dt);
    const sx = (Math.random() - 0.5) * 2 * G.shake, sy = (Math.random() - 0.5) * 2 * G.shake;
    G.shake *= Math.exp(-dt * 14); if (G.shake < 0.2) G.shake = 0;
    const playing = G.state === 'play';
    const aimLine = playing && G.me.alive && (Input.mode === 'mouse' || Input.aimInfo.dragging || (G.me.act && G.me.act.type === 'draw')) ? Input.aimInfo : null;
    drawWorld(V, m, { x: G.cam.x + sx, y: G.cam.y + sy }, G.fx, { time: G.time, alpha: G.alpha, terrain: G.terrain, viewer: G.viewer, me: playing ? G.me : null, aimLine, mtime: m.time });
    if (playing) {
      updateHud(m, G.me, G.viewer, { touch: Input.mode === 'touch' });
      if (G.time - G.miniT > 0.1) { G.miniT = G.time; drawMini(m, G.me, G.viewer, G.time); }
      const c = $('count');
      if (m.phase === 'countdown') { c.hidden = false; const n = String(Math.ceil(m.countdown)); if (c.dataset.n !== n) { c.dataset.n = n; const sp = SPONSORS[G.me.sponsor]; c.innerHTML = `${n}<small>Rush the Cornucopia, or run for the trees</small><small class="spon" style="color:${sp.color}">Sponsored by ${sp.name}: ${esc(sp.bonus.toLowerCase())}</small>`; } }
      else c.hidden = true;
      $('touch').hidden = !(Input.mode === 'touch' && G.me.alive && !G.paused);
      if (G.resultsAt && G.time >= G.resultsAt && $('pause').hidden) openResults();
      if (G.watching) $('specName').textContent = G.viewer ? G.viewer.name : '';
    }
  }
  requestAnimationFrame(frame);
}

// Behind the title: follow whoever's interesting, start a new match when this one ends.
function titleDirector() {
  const m = G.m;
  if (m.phase === 'over') { if (!G.titleOverAt) G.titleOverAt = G.time + 4; else if (G.time > G.titleOverAt) { const keepMenu = !$('menu').hidden; startTitle(); $('menu').hidden = !keepMenu; } return; }
  if (!G.viewer || !G.viewer.alive || G.time > G.titleSwitch) {
    const alive = m.fighters.filter(f => f.alive);
    alive.sort((a, b) => b.kills - a.kills || b.hp - a.hp);
    G.viewer = alive[Math.floor(Math.random() * Math.min(3, alive.length))] || G.viewer;
    G.titleSwitch = G.time + 14;
  }
}

// ---------------- camera ----------------
function camTarget() {
  const v = G.viewer;
  if (!v) return { x: G.cam.x, y: G.cam.y };
  let x = lerp(v.px, v.x, G.alpha) - V.w / 2, y = lerp(v.py, v.y, G.alpha) - 8 - V.h / 2;
  if (G.state === 'play' && v === G.me && v.alive) {
    let ax = 0, ay = 0;
    if (Input.mode === 'mouse' && Input.mouse.t > 0) { const w = toWorld(Input.mouse.x, Input.mouse.y); ax = clamp((w.x - v.x) * 0.22, -44, 44); ay = clamp((w.y - v.y) * 0.22, -30, 30); }
    else if (Input.aimInfo.dragging || (v.act && v.act.type === 'draw')) { ax = Math.cos(Input.aimInfo.angle) * 34; ay = Math.sin(Input.aimInfo.angle) * 22; }
    x += ax; y += ay;
  }
  const map = G.m.map;
  x = map.w < V.w ? (map.w - V.w) / 2 : clamp(x, -24, map.w - V.w + 24);
  y = map.h < V.h ? (map.h - V.h) / 2 : clamp(y, -24, map.h - V.h + 24);
  return { x, y };
}
function snapCam() { G.alpha = 1; const t = camTarget(); G.cam.x = t.x; G.cam.y = t.y; }
function moveCam(dt) {
  const t = camTarget(), k = 1 - Math.exp(-dt * (G.state === 'title' ? 3 : 10));
  G.cam.x += (t.x - G.cam.x) * k; G.cam.y += (t.y - G.cam.y) * k;
}
function toWorld(cx, cy) { return { x: G.cam.x + (cx * V.dpr) / V.scale, y: G.cam.y + (cy * V.dpr) / V.scale }; }

// ---------------- effects ----------------
function burst(x, y, n, cols, speed = 60, z = 6, size = 1) {
  const P = G.fx.parts;
  for (let i = 0; i < n && P.length < 700; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
    P.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 30 + Math.random() * 60, g: 220, life: 0.35 + Math.random() * 0.35, max: 0.7, col: cols[(Math.random() * cols.length) | 0], s: size + (Math.random() < 0.3 ? 1 : 0) });
  }
}
function num(x, y, text, col) { G.fx.nums.push({ x: x + (Math.random() - 0.5) * 6, y, text: String(text), col, t: 0, max: 0.8 }); }
function updateFx(dt) {
  const fx = G.fx;
  fx.slashes = fx.slashes.filter(s => (s.age += dt) < s.max);
  for (const p of fx.parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt; p.life -= dt;
    if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
  }
  fx.parts = fx.parts.filter(p => p.life > 0);
  fx.rings = fx.rings.filter(r => (r.life -= dt) > 0);
  fx.nums = fx.nums.filter(n => (n.t += dt) < n.max);
  for (const [k, v] of fx.flashes) { if (v - dt <= 0) fx.flashes.delete(k); else fx.flashes.set(k, v - dt); }
  if (G.m) for (const f of G.m.fighters) {
    let tr = fx.trails.get(f.id);
    if (f.alive && f.dashT > 0) { if (!tr) fx.trails.set(f.id, (tr = [])); tr.push({ x: f.x, y: f.y, a: 1 }); }
    if (tr) { for (const p of tr) p.a -= dt * 5; while (tr.length && tr[0].a <= 0) tr.shift(); if (!tr.length) fx.trails.delete(f.id); }
  }
  fx.flash = Math.max(0, fx.flash - dt * 2.5); fx.hurt = Math.max(0, fx.hurt - dt * 2);
}

// ---------------- what happened → what you see and hear ----------------
const quiet = () => G.state !== 'play';
function where(x, y) {
  const cx = G.cam.x + V.w / 2, cy = G.cam.y + V.h / 2, d = Math.hypot(x - cx, y - cy);
  return [clamp(1 - d / (V.w * 0.95), 0, 1) ** 1.3, clamp((x - cx) / (V.w * 0.6), -1, 1)];
}
const sfx = (name, x, y, vol = 1, min = 0) => { if (quiet()) return; const [v, p] = where(x, y); play(name, Math.max(min, v) * vol, p); };
const wIcon = w => (WEAPONS[w] ? `<img src="${iconURL(w)}" alt="${w}">` : '');
function onEvent(e) {
  const fx = G.fx, me = G.me, isMe = id => me && id === me.id;
  switch (e.type) {
    case 'count': if (!quiet()) play('count', 0.8); break;
    case 'start': if (!quiet()) { play('start'); banner('The Games begin', '', 'gold', 2); } break;
    case 'swing': {
      const f = F(e.id), side = -(fx.side.get(e.id) || -1);
      fx.side.set(e.id, side);
      const w = f.act ? f.act.r : 0;
      fx.slashes.push({ x: f.x, y: f.y, aim: e.aim, w: e.w, side, age: 0, max: 0.14, col: RARITY[w].color });
      sfx(WEAPONS[e.w].sfx, f.x, f.y, 0.9);
      break;
    }
    case 'hit': {
      const g = F(e.id), src = e.by ? F(e.by) : null;
      fx.flashes.set(e.id, 0.09);
      if (e.cause === 'fog') {
        if (isMe(e.id)) { fx.hurt = Math.max(fx.hurt, 0.12); num(g.x, g.y, e.amount, '#c8d4b0'); }
        break;
      }
      const armorHit = e.armor > 0;
      burst(g.x, g.y, Math.min(12, 3 + e.amount / 4), armorHit ? ['#c9d6e3', '#ffffff', '#a7c4d8'] : ['#d9493b', '#ff7a5c', '#7f2618'], 70, 8);
      if (src && (isMe(src.id) || isMe(g.id) || e.cause === 'strike' || (G.state === 'play' && !me.alive))) num(g.x, g.y, e.amount, isMe(g.id) ? '#ff8a6c' : armorHit ? '#c9d6e3' : '#ffffff');
      else if (!src && e.cause === 'strike') num(g.x, g.y, e.amount, '#9fc8ef');
      sfx(isMe(e.id) ? 'hitMe' : e.broke ? 'shatter' : armorHit ? 'armor' : 'hit', g.x, g.y);
      if (isMe(e.id)) { fx.hurt = 0.4; G.shake = Math.max(G.shake, 3); G.hitstop = Math.max(G.hitstop, 0.045); if (e.broke) toast('Your armor broke!', 'bad'); }
      if (src && isMe(src.id)) {
        if (e.cause === 'melee') { G.shake = Math.max(G.shake, e.w === 'axe' ? 3.5 : 1.6); G.hitstop = Math.max(G.hitstop, e.w === 'axe' ? 0.075 : 0.035); }
        else G.shake = Math.max(G.shake, 1);
        if (e.broke) toast('Armor broken!', 'gold');
      }
      break;
    }
    case 'death': {
      const g = F(e.id), k = e.by ? F(e.by) : null;
      fx.corpses.push({ x: g.x, y: g.y, spr: fighterFrames(g.look).dead, t: G.time });
      burst(g.x, g.y, 18, [g.look.tunic[0], '#d9493b', '#f0e4cc'], 90, 8);
      fx.rings.push({ x: g.x, y: g.y - 4, r0: 3, r1: 20, life: 0.35, max: 0.35, col: '#ffffff' });
      if (!quiet()) play('cannon', 0.5);
      if (quiet()) break;
      const cl = isMe(e.id) || (k && isMe(k.id)) ? 'me' : me && g.team === me.team ? 'ally' : '';
      if (e.w === 'fog') feed(`${esc(g.name)} was lost in the fog`, cl);
      else if (e.w === 'strike') feed(`${esc(g.name)} was struck by lightning`, cl);
      else feed(`${esc(k ? k.name : '?')}${wIcon(e.w)}${esc(g.name)}`, cl);
      if (k && isMe(k.id)) { toast(`You took down ${g.name}`, 'gold'); if (e.bounty) banner('Bounty claimed!', 'The crowned leader has fallen', 'gold', 2.5); }
      if (isMe(e.id)) {
        play('lose'); banner('Fallen', `#${me.place}`, 'red', 2.4);
        finishFor(false);
        G.viewer = k && k.alive ? k : nextAlive(null);
      } else if (G.viewer === g && (!me || !me.alive)) setTimeout(() => { if (G.viewer === g) G.viewer = k && k.alive ? k : nextAlive(g); }, 1200);
      break;
    }
    case 'win': {
      if (quiet()) break;
      if (me.alive && G.m.winner === me.team) { banner(G.m.cfg.match.teamSize > 1 ? 'Champions!' : 'Champion!', 'The last one standing', 'gold', 4); play('win'); finishFor(true); }
      else if (!G.recorded) finishFor(false);
      else if (G.watching) G.resultsAt = G.time + 3;
      break;
    }
    case 'dash': { const f = F(e.id); sfx('dash', f.x, f.y, 0.7); break; }
    case 'dodge': { const f = F(e.id); if (where(f.x, f.y)[0] > 0.2) num(f.x, f.y - 4, 'DODGE', '#9fc8ef'); sfx('dodge', f.x, f.y); break; }
    case 'draw': if (isMe(e.id)) play('draw', 0.7); break;
    case 'shoot': { const f = F(e.id); sfx('bow', f.x, f.y, 0.5 + e.frac * 0.5); break; }
    case 'thunk': burst(e.x, e.y, 4, ['#8a6b42', '#c09a63'], 30, 2); sfx('thunk', e.x, e.y, 0.6); break;
    case 'arrowDrop': burst(e.x, e.y, 2, ['#8a6b42'], 15, 1); break;
    case 'pickup': if (isMe(e.id)) { play('pickup', 0.7); toast('+ ' + itemName(e.item), e.item.k === 'weapon' && e.item.r >= 2 ? 'gold' : ''); } break;
    case 'chest': burst(e.x, e.y - 4, 10, ['#ebc152', '#fff0b0', '#f0e4cc'], 50, 8); sfx('chest', e.x, e.y, 0.8); break;
    case 'favor': if (isMe(e.id)) { play('favor', 0.6); num(me.x, me.y - 8, '+' + e.amount + ' FAVOR', '#ebc152'); bump('hFavor'); } break;
    case 'bounty': {
      if (quiet()) break;
      const f = F(e.id);
      if (isMe(e.id)) { banner('You wear the crown', 'You lead in kills: taking you down pays extra Favor', 'gold', 3); play('bounty'); }
      else { feed(`${esc(f.name)} wears the crown`); play('bounty', 0.35); }
      break;
    }
    case 'beam': {
      if (quiet()) break;
      const f = F(e.id), [v, p] = where(e.x, e.y);
      play('beam', Math.max(0.3, v), p);
      if (isMe(e.id)) toast('Shipment on its way. Everyone can see the beam!', 'gold');
      else feed(`<span style="color:#9fc8ef">A shipment beam lights up</span>`, me && f.team === me.team ? 'ally' : '');
      break;
    }
    case 'strike': {
      const [v] = where(e.x, e.y);
      fx.flash = Math.max(fx.flash, v * 0.6); G.shake = Math.max(G.shake, v * 5);
      fx.rings.push({ x: e.x, y: e.y, r0: 4, r1: 40, life: 0.5, max: 0.5, col: '#c8e6ff' });
      burst(e.x, e.y, 24, ['#e6f2ff', '#5b9bd5', '#ffffff'], 120, 4);
      sfx('strike', e.x, e.y, 1, 0.3);
      break;
    }
    case 'crateStart': { const f = F(e.id); sfx('crackle', f.x, f.y); break; }
    case 'crateOpen': {
      burst(e.x, e.y - 4, 16, ['#5b9bd5', '#ebc152', '#ffffff'], 70, 8); sfx('crate', e.x, e.y);
      if (quiet()) break;
      const f = F(e.id), o = F(e.owner);
      if (e.stolen) feed(`${esc(f.name)} stole ${esc(o.name)}’s shipment!`, isMe(e.id) || isMe(e.owner) ? 'me' : '');
      if (e.stolen && isMe(e.owner)) toast('Your shipment was stolen!', 'bad');
      break;
    }
    case 'shipNo': if (isMe(e.id)) { play('deny'); toast(e.why === 'favor' ? `A shipment costs ${shipCost(G.m, me)} Favor` : 'Your shipment is still on its way', 'bad'); } break;
    case 'ringShrink': if (!quiet()) { banner('The fog is closing in', '', '', 2.2); play('fog', 0.7); } break;
    case 'feastCall': if (!quiet()) { banner('The Feast', `The best loot appears at the Cornucopia in ${e.t} s`, 'gold', 3.5); play('feast'); } break;
    case 'feast': if (!quiet()) { feed('The Feast is laid out at the Cornucopia', 'me'); play('feast', 0.5); } break;
    case 'heal': if (isMe(e.id)) { play('heal'); num(me.x, me.y - 6, '+' + e.amount, '#9bbb55'); } break;
    case 'healFull': if (isMe(e.id)) toast('Already at full health'); break;
    case 'noHeal': if (isMe(e.id)) { play('deny'); toast('No heals left: find Herbs or an Elixir', 'bad'); } break;
    case 'swap': if (isMe(e.id)) play('click', 0.6); break;
  }
}

// ---------------- watching after you fall ----------------
function nextAlive(after) {
  const alive = G.m.fighters.filter(f => f.alive && f !== G.me);
  if (!alive.length) return G.viewer;
  const mate = alive.find(f => G.me && f.team === G.me.team);
  if (mate && !after) return mate;
  const i = after ? alive.indexOf(after) : -1;
  return alive[(i + 1) % alive.length];
}
function watch() { $('results').hidden = true; G.watching = true; $('spectate').hidden = false; if (!G.viewer || !G.viewer.alive) G.viewer = nextAlive(null); }

// ---------------- pause, rotate, wiring ----------------
function setPause(on) {
  if (G.state !== 'play') return;
  G.paused = on; $('pause').hidden = !on;
  $('pSound').textContent = isMuted() ? 'Sound: off' : 'Sound: on';
  if (on) $('pHowto').innerHTML = howtoHTML(Input.mode === 'touch');
}
function checkRotate() {
  const show = G.state === 'play' && Input.mode === 'touch' && innerHeight > innerWidth && !G.rotateOk;
  $('rotate').hidden = !show;
}

function boot() {
  bindInput($('game'), {
    moveZone: $('moveZone'), stickBase: $('stickBase'), stickKnob: $('stickKnob'), atkBtn: $('tAtk'), atkKnob: $('tAtkKnob'),
    dashBtn: $('tDash'), swapBtn: $('tSwap'), healBtn: $('tHeal'), shipBtn: $('tShip'), useBtn: $('tUse'),
  });
  Input.onKey = e => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (G.state === 'play' && $('results').hidden) { setPause(!G.paused); return true; } return false; }
    if (e.code === 'KeyM') { setMuted(!isMuted()); if (G.state === 'play') toast(isMuted() ? 'Sound off' : 'Sound on'); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (G.state === 'title' && !$('menu').hidden && document.activeElement === document.body) { startMatch(); return true; }
      if (G.state === 'play' && !$('results').hidden) { startMatch(); return true; }
      return false;
    }
    if ((e.code === 'Digit1' || e.code === 'Digit2') && G.state === 'play' && G.me.alive) { if (G.me.slot !== (e.code === 'Digit1' ? 0 : 1)) Input.press('swap'); return true; }
    if (e.code === 'Tab' && G.watching) { G.viewer = nextAlive(G.viewer); return true; }
    if (e.code === 'Space' && G.watching) { G.viewer = nextAlive(G.viewer); return true; }
    return false;
  };
  buildMenu(startMatch);
  $('howto').innerHTML = howtoHTML(matchMedia('(pointer: coarse)').matches);
  $('pauseBtn').addEventListener('click', () => setPause(true));
  $('pResume').addEventListener('click', () => setPause(false));
  $('pSound').addEventListener('click', () => { setMuted(!isMuted()); $('pSound').textContent = isMuted() ? 'Sound: off' : 'Sound: on'; });
  $('pRestart').addEventListener('click', () => { if (!G.recorded && G.me) recordMatch(G.me, false); startMatch(); });
  $('pMenu').addEventListener('click', () => { if (!G.recorded && G.me && G.m.phase !== 'countdown') recordMatch(G.me, false); startTitle(); });
  $('rAgain').addEventListener('click', startMatch);
  $('rMenu').addEventListener('click', startTitle);
  $('rWatch').addEventListener('click', watch);
  $('specNext').addEventListener('click', () => { G.viewer = nextAlive(G.viewer); });
  $('specSkip').addEventListener('click', () => { G.ff = true; });
  $('specDone').addEventListener('click', openResults);
  $('slot0').addEventListener('click', () => { if (G.me && G.me.slot !== 0) Input.press('swap'); });
  $('slot1').addEventListener('click', () => { if (G.me && G.me.slot !== 1) Input.press('swap'); });
  $('itHerb').addEventListener('click', () => Input.press('heal', 'herb'));
  $('itElixir').addEventListener('click', () => Input.press('heal', 'elixir'));
  $('itShip').addEventListener('click', () => Input.press('call'));
  $('rotateAnyway').addEventListener('click', () => { G.rotateOk = true; checkRotate(); });
  addEventListener('resize', () => { V.resize(); checkRotate(); });
  addEventListener('pointerdown', unlockAudio, { once: true });
  addEventListener('keydown', unlockAudio, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.paused && $('results').hidden) setPause(true); });
  startTitle();
  requestAnimationFrame(frame);
  window.ARENA = G;   // for tests and tinkering in the browser console
}
boot();
