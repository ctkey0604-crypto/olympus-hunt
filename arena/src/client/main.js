// STARTS EVERYTHING AND RUNS THE LOOP.
// Every frame: run the rules in fixed 1/60 s steps (your buttons + every bot's), turn what happened (events) into
// sparks, sounds and feed lines, move the camera, draw. In the lobby there's no match: your fort by the fire (fort.js).

import { piecesOf, Tick } from './pieces.js';
import { Birds, stepBirds } from './birds.js';
import { Land, setLand, clearPrints, stepPrint } from './land.js';
import { makeConfig } from '../shared/config.js';
import { CRATE_FIND } from '../shared/progress.js';
import { createMatch, stepMatch, shipCost } from '../shared/match.js';
import { botInputs } from '../shared/bots.js';
import { hurt, hiddenFrom } from '../shared/combat.js';
import { WEAPONS, RARITY, TEAMS, PIECES, BUILD_MENU, BUILDINGS, SPELLS, lookFrom } from '../shared/data.js';
import { buildCheck, sizeOf, pieceAt, replaces } from '../shared/build.js';
import { mechCheck } from '../shared/mech.js';
import { clamp, lerp } from '../shared/util.js';
import { T } from '../shared/map.js';
import { createView, drawWorld, makeMechs, newMechs, mechsKept, WOBBLE, FALL, LIE, FADE, GROW, FLY, crumbleFx, stepCrumble, HOP } from './render.js';
import { makeTerrain } from './terrain.js';
import { Input, bindInput, sample, setBuild, buildTile, mortarSpot, atMortar } from './input.js';
import { sizeHud, initHud, updateHud, updatePieceMenu, drawMini, setMiniMap, feed, toast, banner, bump, itemName, esc, fmtTime } from './hud.js';
import { buildMenu, Settings, saveSettings, matchRules, myLevel, Dev, setDev, howtoHTML, showResults, recordMatch, leaveCost, giveCrates, foundCrate, saveRecords, showRecords, teamTables } from './menus.js';
import { drawFolk } from './folk.js';
import { initLobby, drawLobby, fortView, nextTip, lookChoices, playerName, drawLocker, showRoom, autoJoin, startOver, plainRules } from './lobby.js';
import { updateGuide, guideInputs, guideOn, guideOver, Guide } from './guide.js';
import { SAYS, newLine, lineSign } from './line.js';
import { uiSounds, UiSaid } from './uisound.js';
import { play, unlockAudio, setMuted, isMuted, ambience, setPlace, SOUND_TEST } from './audio.js';
import { burst as burstIn, chips, sparks, dust, smoke, embers, leaves, motes, star, stepParts, worldParts, setBudget, B as Budget, isWood, WOOD, STONE, EARTH, FIRE } from './parts.js';
import { bodies } from '../shared/physics.js';
import { setSong, setMusic, isMusicOn, setDanger } from './music.js';
import { iconURL, SPELL_COL, STARRY, mortarMouth, weaponURL, ARMS_LIST } from './art.js';
import { initCrates, drawCrates, resultCrates } from './crates.js';
import { fireCols, spellCols, skinOf, slashTime, chopSide } from './skins.js';
import { bodyFrames, newFaces, makeFaces, looksKept } from './body.js';
import { STRIDE } from './gait.js';
import { showStart, starting, startPlace } from './start.js';
import { dip, dipping, reveal } from './fade.js';
import { Net, Acct, send, inRoom, iLead, hubRoom, joinRoom, leaveRoom, answerFriend, findMatch, cancelFind, finding, serverAnswers, spareLine } from './online.js';
import { ITCH, keepFull, pointers, goHome, toApp, news, cameBack } from './itch.js';
import { initAccount, firstAccount, closeAccount } from './account.js';
import { Keys, cap } from './keys.js';
import { initSettings, openSettings, closeSettings, settingsOpen, fpsMode, drawSettings } from './settings.js';
import { carryIn, carryOut } from './cloud.js';
import { fromKeyframe } from '../shared/net.js';
import { newPlay, arrive, uneven, press, rest, show, viewLag } from './netplay.js';
import { newPace, pace, frameTime } from './pace.js';
import { Perf, clock, took, frameStart, frameEnd, showPerf, initPerf } from './perf.js';
import { initChat, chatEvent, openChat, closeChat, resetChat, Chat, initPartyChat, partyLine } from './chatbox.js';

const $ = id => document.getElementById(id);
const V = createView($('game'), $('gameMe'), $('gameMarks')), Pace = newPace();
// Turrets wake when an enemy Golem comes near (a little before it is in range): their fire stands up and you hear them turn to it. Looked at four times a second.
const WAKE = BUILDINGS.turret.range + 50; let wakeT = 0;
function wakeTurrets(m, fx, dt) {
  if ((wakeT -= dt) > 0) return; wakeT = 0.25;
  const L = bodies(m).filter(g => g.mech && g.alive); if (!L.length && !fx.wakes.size) return;
  const near = new Set();
  if (L.length) for (const b of piecesOf(m)) if (b.kind === 'turret') {
    const x = (b.tx + 1) * m.map.tile, y = (b.ty + 1) * m.map.tile; if (!L.some(g => g.team !== b.team && Math.hypot(g.x - x, g.y - y) < WAKE)) continue;
    near.add(b.id); const w = fx.wakes.get(b.id); if (w) { w.last = G.time; continue; }
    fx.wakes.set(b.id, { at: G.time, last: G.time }); sfx('turretWake', x, y, 0.9); embers(fx.parts, x, y + 16, 44, 8, TEAMS[b.team].flame, 12, 50); fx.rings.push({ x, y: y - 27, r0: 5, r1: 22, life: 0.4, max: 0.4, col: '#ffb347' });
  }
  for (const [id, w] of fx.wakes) if (!near.has(id) && G.time - w.last > 2) fx.wakes.delete(id);   // (not on and off at the edge of it)
}
const newFx = () => ({ hops: [], slashes: [], clash: [], shocks: [], parts: [], rings: [], booms: [], spells: [], nums: [], corpses: [], flashes: new Map(), trails: new Map(), pose: new Map(), wobble: new Map(), grows: new Map(), pulse: new Map(), born: new Map(), falls: [], crumbles: [], whistled: new Set(), lobbed: new Map(), wakes: new Map(), burn: new Map(), flash: 0, hurt: 0 });
const G = {
  state: 'title', m: null, me: null, viewer: null, byId: new Map(), terrain: null, cam: { x: 0, y: 0 }, shake: 0, hitstop: 0,
  paused: false, acc: 0, last: 0, time: 0, fx: newFx(), resultsAt: 0, recorded: false,
  rotateOk: false, miniT: 0, alpha: 1, ghost: null, deathCamT: 0,
};
const F = id => G.byId.get(id);
const hide = (el, v) => { if (el.hidden !== v) el.hidden = v; };   // (writing it again, even the same, makes the browser work the page's styles out again)

// ---------------- starting, ending ----------------
function useMatch(m) {
  G.m = m; G.byId = new Map(m.fighters.map(f => [f.id, f]));
  G.fx = newFx(); G.acc = 0; G.hitstop = 0; G.mini = null; newFaces(); newMechs();
  setLand(m.map); clearPrints();
  G.terrain = makeTerrain(m.map); G.terrain.growing = G.fx.grows;   // (what's growing back keeps its shadow off the ground till it's grown)
}
function startTitle() {
  G.online = false; G.rejoin = null;
  G.state = 'title'; G.paused = false; Input.enabled = false; G.me = null; G.ghost = null; setBuild(false);
  newFaces(); newMechs();                            // (what only the match needed is let go of)
  G.m = null; G.viewer = null; G.byId = new Map(); G.terrain = null; G.fx = newFx(); $('lobbyBg').hidden = false; $('game').classList.add('lobbybg');   // (your fort, in the land you last played: fort.js)
  $('hud').hidden = true; $('touch').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('menu').hidden = false; closeChat();
  showRecords(); drawLocker(); drawCrates(); fortView($('menu').dataset.page === 'locker' ? 'look' : 'home');   // (a level up may have unlocked something)
  if (G.showNote) G.showNote();   // notices from friends that came during the match
  setSong('lobby');
}
function startMatch(local) {
  if (inRoom()) return onlinePlay();                 // in a room with friends: the server runs the match
  const first = guideOn() && !Dev.on;                // (the tutorial: a match of your own, with gentle bots)
  if (local !== true && Net.ok && !Dev.on && !first) return searchMatch();   // (local: true only when a search found nothing; a click passes an event)   // online: first, is anybody else looking for a match right now?
  G.online = false;
  const cfg = makeConfig(first ? { ...matchRules(), foes: 'gentle', land: 'green' } : matchRules());
  dip(() => beginMatch(createMatch({ seed: (Math.random() * 2 ** 31) | 0, cfg, people: [{ name: playerName(), look: lookChoices(), lv: myLevel().level }] }), null));
}
// Matchmaking: a few seconds to find whoever else is pressing Play (they'll be on other teams), then into the match the
// server runs. No server answering: a match here with bots, straight away.
function searchMatch() {
  if (finding()) return;
  unlockAudio();
  const box = $('mmBox'), t0 = performance.now();
  const say = (others) => { $('mmText').textContent = others ? `Found ${others} other ${others === 1 ? 'player' : 'players'}…` : 'Looking for other players…'; };
  box.hidden = false; say(0); nextTip(); $('playBtn').disabled = true;
  const done = () => { box.hidden = true; $('playBtn').disabled = false; };
  G.mmDone = done;
  findMatch(matchRules().teamSize || 6, {
    wait: others => say(others),
    go: msg => { G.mmGoAt = performance.now(); $('mmText').textContent = msg.late ? 'Joining a match that just started…' : 'Match found!'; joinRoom(msg.code, { name: playerName(), look: lookChoices(), team: msg.team }); setTimeout(done, 1500); },
    fail: () => { done(); if (performance.now() - t0 < 6000 && G.state === 'title' && $('menu').hidden === false) startMatch(true); },
  });
}
// Online: the leader starts the room's match; anyone can step into one that's on. The server answers with the match.
function onlinePlay() {
  unlockAudio();
  if (Net.room.phase === 'match') send({ t: 'join' });
  else if (iLead()) send({ t: 'start', pt: matchRules() });
}
// A match to play: made here (on your own, with bots), or sent by the server (online; me: your seat's id).
function beginMatch(m, meId) {
  setSong('match'); unlockAudio();
  useMatch(m);
  G.me = meId ? G.m.fighters.find(f => f.id === meId) : G.m.fighters.find(f => f.ctrl === 'human'); G.viewer = G.me;
  G.say = []; Input.lag = 0;
  G.play = null;
  if (meId) { G.play = newPlay(m, G.me, told); G.me = G.viewer = G.play.me; G.byId.set(meId, G.me); }   // (online: netplay.js)
  resetChat();
  G.mini = G.terrain.minimap(); setMiniMap(G.mini);
  G.state = 'play'; G.paused = false; G.recorded = false; G.resultsAt = 0; G.ghost = null; G.boardTap = false; G.calls = null; G.moment = null; $('callout').hidden = true;
  Input.enabled = true; Input.latch = {}; Input.down.clear(); setBuild(false);
  $('menu').hidden = true; $('results').hidden = true; $('pause').hidden = true; $('hud').hidden = false;
  Input.spawn = 0; Input.pick = Settings.pick || 'sword';
  initHud(G.m, G.me, piece => { setBuild(true, piece); play('click', 0.6); }, id => { Input.spawn = id; play('click', 0.6); },
    Input.pickWeapon = w => { Input.pick = w; Settings.pick = w; saveSettings(); play('click', 0.6); },
    (k, tx, ty) => { Input.build.pending = { kind: k, tx, ty }; play('click', 0.6); },
    w => { Input.pick = w; Settings.pick = w; saveSettings(); Input.press('use'); });   // take a weapon at the armory
  snapCam();
  $('pHowto').innerHTML = howtoHTML(Input.mode === 'touch');
  checkRotate();
  reveal();                                           // (online the match starts when the server says: no time to dip first)
}
// Big short words for your own moments: two or three takedowns in a row, a streak, ending someone else's streak,
// getting back at whoever got you, and the first takedown of the match. One at a time, the biggest wins.
function callouts(g, k) {
  const isMe = id => G.me && id === G.me.id;
  const C = G.calls || (G.calls = { streak: {}, multi: 0, lastT: -9, first: false, nemesis: 0 });
  const was = C.streak[g.id] || 0;
  C.streak[g.id] = 0;
  if (k) C.streak[k.id] = (C.streak[k.id] || 0) + 1;
  const first = !C.first && !!k; if (k) C.first = true;
  if (isMe(g.id)) { C.multi = 0; C.nemesis = k ? k.id : 0; return; }
  if (!k || !isMe(k.id)) return;
  C.multi = G.time - C.lastT < 4.5 ? C.multi + 1 : 1; C.lastT = G.time;
  const run = C.streak[k.id];
  let word = '', sub = '';
  if (C.multi >= 4) word = 'Unstoppable';
  else if (C.multi === 3) word = 'Triple takedown';
  else if (C.multi === 2) word = 'Double takedown';
  else if (was >= 3) { word = 'Shutdown'; sub = `You ended ${g.name}'s run of ${was}`; }
  else if (C.nemesis && g.id === C.nemesis) { word = 'Revenge'; sub = `${g.name} got you last time`; }
  else if (run === 3) { word = 'On a roll'; sub = '3 without falling'; }
  else if (run === 5) { word = 'Rampage'; sub = '5 without falling'; }
  else if (run === 8 || (run > 8 && run % 4 === 0)) { word = 'Legendary'; sub = `${run} without falling`; }
  else if (first) { word = 'First takedown'; sub = 'of the match'; }
  if (g.id === C.nemesis) C.nemesis = 0;
  if (!word) return;
  moment(C.multi >= 4 ? 7 : C.multi === 3 ? 6 : run >= 8 ? 6 : run >= 5 ? 5 : C.multi === 2 ? 3 : 2, word);
  const el = $('callout');
  el.innerHTML = `<b>${esc(word)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
  el.hidden = false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  clearTimeout(G.calloutT); G.calloutT = setTimeout(() => { el.hidden = true; }, 1700);
  play('streak', 0.8);
}
// The best thing you did this match, for the results.
function moment(rank, text) { if (!G.moment || rank >= G.moment.rank) G.moment = { rank, text }; }
function finish(won) {
  if (G.recorded) return;
  G.recorded = true;
  G.progress = recordMatch(G.m, G.me, won); guideOver(!G.online);
  setSong(null);                                     // quiet for the win or loss tune
  G.resultsAt = G.time + 3;
}

// Leaving before the end counts as last place. Not if nothing's begun, the match is already counted, or it's the match or
// the connection that broke: that's nobody's fault. Returns the XP it costs (or would, only asking).
function leaveEarly(ask) {
  if (G.recorded || !G.me || G.m.phase === 'countdown' || G.m.phase === 'over') return 0;
  const broken = G.frameErr || (G.online && (!!G.rejoin || !inRoom())), cost = broken ? 0 : -leaveCost(G.m, G.me);
  if (!ask) { recordMatch(G.m, G.me, false, broken ? 'broken' : true); G.recorded = true; }
  return cost;
}

// ---------------- the loop ----------------
// A mistake in one frame must never freeze the game: it's reported (once) and the next frame carries on.
function frame(ts) {
  if (pace(Pace, ts)) {                                  // (a fast screen this device can't keep up with: every second one)
    frameStart(ts);
    try { frameBody(ts); } catch (e) { if (!G.frameErr) { G.frameErr = true; console.error(e); } }
    frameEnd(frameTime(Pace));
  }
  requestAnimationFrame(frame);
}
function frameBody(ts) {
  Tick.n++;
  const t0 = performance.now();
  const now = ts / 1000, real = Math.max(0, now - (G.last || now)), dt = Math.min(0.1, real);
  G.last = now; G.time += dt;
  const m = G.m;
  if (!m) drawLobby(dt);                                 // the lobby: your fort, you and your party by the fire
  else {
    const step = 1 / m.cfg.tickRate, running = !G.paused;
    const playing = G.state === 'play';
    if (running) {
      const fast = G.speed || 1;                             // (tests can run the match faster)
      G.acc += dt * fast;
      let n = 0;
      while (G.acc >= step && n < 6 * fast) {
        n++;
        if (G.online) {                                    // online: the server runs the match; we send our buttons (30 a second)
          if (playing && G.play) {
            const t = clock();
            press(G.play, () => (G.me.alive ? sample(m, G.me, toWorld) : { spawn: Input.spawn || 0, pick: Input.pick }), send);
            took('net', t);
          }
          G.acc -= step; continue;
        }
        if (G.hitstop > 0) { G.hitstop -= step; G.acc -= step; continue; }
        const inputs = botInputs(m, {});
        if (playing && G.me.ctrl !== 'bot') inputs[G.me.id] = G.me.alive ? sample(m, G.me, toWorld) : { spawn: Input.spawn || 0, pick: Input.pick };   // (tests can hand you to a bot)
        if (playing) { const q = guideInputs(m, G.me); if (q) Object.assign(inputs, q); }   // (the tutorial's visitor)
        if (G.say && G.say.length && G.me && G.me.ctrl === 'human') inputs[G.me.id] = Object.assign({}, inputs[G.me.id], { say: G.say.shift() });   // a chat line (one a tick)
        stepMatch(m, inputs);
        for (const e of m.events) onEvent(e);
        G.acc -= step;
      }
      if (n >= 6 * fast) G.acc = 0;
    }
    G.alpha = G.online && G.play ? 0 : running ? clamp(G.acc / step, 0, 1) : 1;
    if (G.online && G.play) { const t = clock(); show(G.play, now, real, running ? clamp(G.acc / step, 0, 1) : 1); took('net', t); Input.lag = viewLag(G.play, Net.ping); }   // (online: where everyone is right now)
    if (playing) watchWhileDown();
    updateFx(dt);
    // the building preview
    G.ghost = null;
    if (playing && Input.build.on && G.me.alive && m.phase === 'live') {
      const [px, py] = buildTile(m, G.me, toWorld, 1), mine = pieceAt(m, px, py), piece = Input.build.piece;
      const [tx, ty] = Input.build.cur || buildTile(m, G.me, toWorld, sizeOf(piece)), c = buildCheck(m, G.me, piece, tx, ty);
      const plan = Input.build.drawPlan || Input.build.plan;   // (a line drawn with a finger, or pointed out with the mouse)
      if (plan) {                                        // a line to fill in from your last piece: each spot, and what it all costs
        const cost = PIECES[piece].cost, can = k2 => Object.entries(cost).every(([r, v]) => (G.me[r] || 0) >= v * k2);
        let n = 0, blocked = 0;
        const line = plan.map(([x, y]) => { const cc = buildCheck(m, G.me, piece, x, y), ok = cc.ok && can(n + 1); if (ok) n++; else if (!cc.ok && cc.why !== 'Already built') blocked++; return { tx: x, ty: y, ok, have: cc.why === 'Already built', short: cc.ok && !ok }; });
        G.ghost = { tx, ty, kind: piece, ok: n > 0, line, count: n, blocked, short: line.some(l => l.short), cost: Object.entries(cost).map(([r, v]) => `${v * n} ${r}`).join(' + '), team: G.me.team, from: Input.build.drawPlan ? Input.build.drawFrom : Input.build.chain && Input.build.chain.at, touch: Input.mode === 'touch' };
      } else if (Input.mode === 'mouse' && !Input.build.cur && !Input.build.lock && mine && mine.team === G.me.team && mine.kind !== 'hearth' && !replaces(piece, mine.kind) && !(piece === 'armory' && mine.kind === 'armory'))
        G.ghost = { kind: 'select', piece: mine, tx: mine.tx, ty: mine.ty, ok: true, why: '', team: G.me.team };   // one of yours under the mouse: right-click it for its panel
      else G.ghost = { tx, ty, kind: Input.build.piece, locked: !!Input.build.lock && !Input.build.cur, ok: c.ok, why: c.why, upgrade: c.upgrade, level: c.level, cost: c.cost, piece: c.piece, team: G.me.team };
    }
    widen(); moveCam(dt);
    const shk = Settings.shake === false ? 0 : G.shake;     // (Settings: screen shake off)
    const sx = (Math.random() - 0.5) * 2 * shk, sy = (Math.random() - 0.5) * 2 * shk;
    G.shake *= Math.exp(-dt * 14); if (G.shake < 0.2) G.shake = 0;
    const aimLine = playing && G.me.alive && (Input.mode === 'mouse' || Input.aimInfo.dragging || Input.aimInfo.toss || (G.me.act && G.me.act.type === 'draw')) ? Input.aimInfo : null;
    // Behind the results the match is blurred and dark: 15 pictures a second is plenty there (a quarter
    // of the work, which a cheap Chromebook feels).
    const behind = !$('results').hidden;
    const skip = behind && G.time - (G.bgT ?? -1) < 0.064, tDraw = clock();   // (by the clock: a 120 Hz screen gets no more)
    if (behind && !skip) G.bgT = G.time;
    const lob = !!(aimLine && aimLine.toss && aimLine.toss.spot && Input.toss.dragged); if (lob !== G.lob) { G.lob = lob; $('touch').classList.toggle('lob', lob); $('hud').classList.toggle('lob', lob); }   // (aiming a mortar on a phone: the other buttons and the rest fade, so the ring shows through)
    if (aimLine && aimLine.toss && aimLine.toss.spot) { const me = G.me, at = mortarSpot(m, me, toWorld); if (at) aimLine.toss.spot = at; }
    if (!skip) drawWorld(V, m, { x: G.cam.x + sx, y: G.cam.y + sy }, G.fx, { time: G.time, dt, alpha: G.alpha, terrain: G.terrain, extra: G.online && G.play ? G.play.ghosts : null, viewer: G.viewer, me: playing ? G.me : null, aimLine, mtime: m.time, ghost: G.ghost, targetId: Input.aimInfo.target, guide: playing && !G.paused ? Guide : null, lobby: !$('menu').hidden, own: !behind });
    took('draw', tDraw);
    if (behind && !skip) soften(V);
    else if (!behind && !$('lobbyBg').hidden) $('lobbyBg').hidden = true;
    $('game').classList.toggle('lobbybg', behind);   // softened behind the results
    if (playing) {
      const tHud = clock();
      // frames a second (counted over half a second) and, online, the ping
      G.held = Math.max(G.held || 0, real); G.fpsN = (G.fpsN || 0) + 1; if (fpsMode() === 2) { const T = G.gaps || (G.gaps = []); T.push(real * 1000); if (T.length > 240) T.shift(); }
      if (G.time - (G.fpsT || 0) >= 0.5) {
        const fps = G.fps = Math.round(G.fpsN / (G.time - (G.fpsT || G.time - 0.5))); G.fpsN = 0; G.fpsT = G.time; setBudget(matchMedia('(pointer: coarse)').matches, G.paused ? 0 : fps);
        const p = Net.ping, cls = v => (v ? ` class="${v}"` : '');
        poorLine();
        const T = G.gaps, low = fpsMode() === 2 && T && T.length > 20 ? T.slice().sort((a, b) => b - a)[Math.floor(T.length / 100)] : 0;
        const line = `<b${cls(fps < 30 ? 'bad' : fps < 50 ? 'weak' : '')}>${fps}</b> fps` + (low ? ` · <b>${(T.reduce((a, b) => a + b, 0) / T.length).toFixed(1)}</b> ms · slowest <b${cls(low > 34 ? 'bad' : low > 20 ? 'weak' : '')}>${low.toFixed(1)}</b>` : '') + (G.online ? ` · <b${cls(p > 200 ? 'bad' : p > 110 ? 'weak' : '')}>${p || '…'}</b> ms` : '');
        if (G.perfLine !== line) $('perf').innerHTML = G.perfLine = line;
        if (Perf.on) showPerf({ pace: Pace, view: V, online: G.online, ping: p, behind: G.online && G.play ? (G.play.delay / 60) * 1000 : 0, version: ARENA_VERSION });
      }
      // (the numbers and bars: about 30 times a second is as good as 60 or 120)
      if (G.time - (G.hudT || 0) > 0.024 || G.hudUp !== G.me.alive) { G.hudT = G.time; G.hudUp = G.me.alive; updateHud(m, G.me, { touch: Input.mode === 'touch', building: Input.build.on, piece: Input.build.piece, ghost: G.ghost, death: G.death, pick: Input.pick, sel: Input.build.sel, spawn: Input.spawn && piecesOf(m).some(b => b.id === Input.spawn && b.kind === 'outpost') ? Input.spawn : 0 }); }
      $('game').classList.toggle('down', !G.me.alive && m.phase === 'live');   // the world greys while you're down
      const sel = Input.build.on ? Input.build.sel : null, TS = m.map.tile;
      if (sel) {
        const b = m.builds[sel.ty * m.map.n + sel.tx], sz = b ? sizeOf(b.kind) : 1, k = V.scale / V.dpr, x = ((sel.tx + sz / 2) * TS - G.cam.x) * k;
        const above = (sel.ty * TS - (sz > 1 ? 34 : 18) - G.cam.y) * k, below = ((sel.ty + sz) * TS + 4 - G.cam.y) * k;
        updatePieceMenu(m, G.me, sel, above > 120 ? { x, y: above } : { x, y: below, below: true });   // flips under the piece near the top
      }
      else updatePieceMenu(m, G.me, null);
      if (G.time - G.miniT > 0.1) { G.miniT = G.time; drawMini(m, G.me, G.time); }
      updateGuide(m, G.me, Input.mode === 'touch', G.time, !G.online);
      // the scoreboard: while Tab is held, or tapped open on a phone (tap the scores at the top)
      const showBoard = (G.boardKey || G.boardTap) && m.phase !== 'countdown' && $('results').hidden && !G.paused;
      hide($('board'), !showBoard);
      if (showBoard && G.time - (G.boardT || 0) > 0.4) { G.boardT = G.time; $('boardTeams').style.setProperty('--n', m.teams.length); $('boardTeams').innerHTML = teamTables(m, G.me, true); }
      const c = $('count');
      if (m.phase === 'countdown') {
        // The team reveal, short: which team you are, the friends you came with, the goal, and the count.
        hide(c, false);
        const n = String(Math.ceil(m.countdown));
        if (!c.firstChild || c.dataset.match !== String(m.seed)) {
          c.dataset.match = String(m.seed);
          const tm = TEAMS[G.me.team], names = m.fighters.filter(f => f.party && f !== G.me).map(f => esc(f.name)).join(', ');
          c.innerHTML = `<div class="intro" style="--c:${tm.color};--band:${tm.shade}cc;--light:${tm.light}"><b class="tname">You’re ${esc(tm.name)}</b>${names ? `<p class="mates">with ${names}</p>` : ''}<p class="goal">First to ${m.cfg.match.killsToWin} points wins</p><span class="num"></span></div>`;
        }
        const num = c.querySelector('.num');
        if (num.textContent !== n) { num.textContent = n; num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop'); }
      } else if (!c.hidden) { c.hidden = true; c.dataset.match = ''; }
      hide($('touch'), !(Input.mode === 'touch' && G.me.alive && !G.paused && m.phase !== 'over' && !showBoard));
      if (G.resultsAt && G.time >= G.resultsAt && $('pause').hidden) { G.resultsAt = 0; $('banner').hidden = true; setBuild(false); showResults(m, G.me, G.progress, G.moment); resultCrates(); }
      took('hud', tHud);
    }
    // What will be wanted soon, made ahead with the time this frame has left over: the ground round you, then everyone's pictures.
    const spare = clamp(11 - (performance.now() - t0), 0.5, m.phase === 'countdown' && playing ? 7 : 2.5);
    if (!(G.terrain && G.terrain.warmStep(G.cam.x + V.w / 2, G.cam.y + V.h / 2, spare)) && playing && m.phase === 'countdown') makeFaces(spare);
    if (playing && m.phase === 'live') makeMechs(m, spare);
  }
}

// After you fall: watch whoever got you for a moment, then look at where you'll come back.
function watchWhileDown() {
  const me = G.me;
  if (me.alive) { G.viewer = me; return; }
  if (G.time > G.deathCamT) {
    const fort = G.m.map.forts[me.team], tm = G.m.teams[me.team];
    G.viewer = { x: tm.hearth ? fort.x : fort.camp.x, y: tm.hearth ? fort.y : fort.camp.y, px: 0, py: 0, alive: false, team: me.team, fixed: true };
    G.viewer.px = G.viewer.x; G.viewer.py = G.viewer.y;
  }
}
// The match behind the results, softened: shrunk to a small picture, then stretched smoothly over a separate canvas the
// size of the screen (that blurs it; done on the game's own low-resolution canvas the blur came out in blocks), then
// darkened towards the edges. Only when the match behind is redrawn (15 times a second): a CSS blur on the canvas cost
// a cheap machine about half its frames, every frame.
function soften(V) {
  const c = V.canvas, small = globalThis.HF_NATIVE ? Math.max(2, innerWidth / 320) : 1, W = Math.round(innerWidth / small), H = Math.round(innerHeight / small);   // (small: the Windows program's chip does the stretching)
  // 1. the game picture at a quarter of the screen's size, blurred (where the browser can), 2. doubled, smoothly, 3. onto
  // the screen-size layer, smoothly. Two gentle stretches instead of one big one: no blocks.
  const mk = k => G[k] || (G[k] = document.createElement('canvas'));
  const q = mk('softQ'), h = mk('softH'), part = small > 1 ? 1.6 : 4, qw = Math.max(2, Math.round(W / part)), qh = Math.max(2, Math.round(H / part));
  if (q.width !== qw || q.height !== qh) { q.width = qw; q.height = qh; h.width = qw * 2; h.height = qh * 2; }
  const qx = q.getContext('2d'), hx = h.getContext('2d');
  qx.imageSmoothingEnabled = hx.imageSmoothingEnabled = true; qx.imageSmoothingQuality = hx.imageSmoothingQuality = 'high';
  if ('filter' in qx) qx.filter = 'blur(2px)';
  qx.drawImage(c, -qw * 0.03, -qh * 0.03, qw * 1.06, qh * 1.06);   // (a touch larger, so the soft edges stay off screen)
  if ('filter' in qx) qx.filter = 'none';
  hx.drawImage(q, 0, 0, h.width, h.height);
  const bg = $('lobbyBg');
  if (bg.width !== W || bg.height !== H) { bg.width = W; bg.height = H; bg.style.cssText = ''; G.vig = null; }
  const x = bg.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(h, 0, 0, W, H);
  x.fillStyle = 'rgba(14,10,8,0.36)'; x.fillRect(0, 0, W, H);
  if (!G.vig) {                                        // darker towards the edges, so you and the menus at the sides read well
    const g = x.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.2, W / 2, H * 0.55, Math.max(W, H) * 0.72);
    g.addColorStop(0, 'rgba(10,7,5,0)'); g.addColorStop(1, 'rgba(10,7,5,0.78)'); G.vig = g;
  }
  x.fillStyle = G.vig; x.fillRect(0, 0, W, H);
  bg.hidden = false;
}
// ---------------- camera ----------------
// The spot you're aiming a mortar at, and then of your shell until it has burst: the view stays on it, you see it land.
function lobAt(v) {
  const Z = Input.aimInfo.toss;
  if (Z && Z.spot && atMortar(v)) { G.lobCam = { x: Z.spot.x, y: Z.spot.y, till: G.time + 0.12 }; return G.lobCam; }
  const L = G.lobCam; if (!L) return null;
  const mine = p => p.kind === 'mortar' && p.owner === v.id && Math.hypot(p.tx - L.x, p.ty - L.y) < 30;
  if (G.m.projectiles.some(mine) || (G.online && G.play && G.play.ghosts.some(mine))) L.till = G.time + 0.35;
  if (G.time > L.till) G.lobCam = null;
  return G.lobCam;
}
function camTarget() {
  const v = G.viewer;
  if (!v) return { x: G.cam.x, y: G.cam.y };
  let x = lerp(v.px, v.x, G.alpha) - V.w / 2, y = lerp(v.py, v.y, G.alpha) - 8 - V.h / 2;
  if (G.state === 'play' && v === G.me && v.alive && !Input.build.on) {
    let ax = 0, ay = 0; const at = lobAt(v);
    if (at) {                                              // a mortar: towards the spot, always far enough that the whole ring is on the screen (and never so far that you aren't)
      const q = BUILDINGS.mortar.r + 4, sx = at.x - x, sy = at.y - y; ax = (at.x - v.x) * 0.45; ay = (at.y - v.y) * 0.5;
      ax = clamp(clamp(ax, sx + q - V.w, sx - q), 10 - V.w / 2, V.w / 2 - 10); ay = clamp(clamp(ay, sy + q - V.h, sy - q), 20 - V.h / 2, V.h / 2 - 4);
    }
    else if (Input.mode === 'mouse' && Input.mouse.t > 0) { const w = toWorld(Input.mouse.x, Input.mouse.y); ax = clamp((w.x - v.x) * 0.22, -44, 44); ay = clamp((w.y - v.y) * 0.22, -30, 30); }
    else if (Input.aimInfo.dragging || (v.act && v.act.type === 'draw')) { ax = Math.cos(Input.aimInfo.angle) * 34; ay = Math.sin(Input.aimInfo.angle) * 22; }
    x += ax; y += ay;
  }
  const map = G.m.map;
  x = map.w < V.w ? (map.w - V.w) / 2 : clamp(x, -24, map.w - V.w + 24);
  y = map.h < V.h ? (map.h - V.h) / 2 : clamp(y, -24, map.h - V.h + 24);
  return { x, y };
}
// At a mortar you see further (it reaches further than the screen does): the picture shrinks by a step of the pixel grid, so it stays as sharp,
// and the change is eased by stretching the canvases for a moment. Back to normal when you get off it, once your shell has landed.
const EASE = 240;
function widen() {
  const want = G.state === 'play' && !!G.me && G.me.alive && !Input.build.on && (!!atMortar(G.me) || (V.wide && !!G.lobCam && !G.me.act && Math.hypot(G.me.mx, G.me.my) < 0.1));
  if (want === !!V.wide) { if (G.unwide) { G.unwide = 0; stretch(null); } return; }
  if (want) { const was = V.scale; reView(true); stretch(was / V.scale, 1); return; }
  if (!G.unwide) { G.unwide = performance.now(); stretch(1, V.narrow / V.scale); }
  else if (performance.now() - G.unwide >= EASE || G.state !== 'play') { G.unwide = 0; reView(false); stretch(null); }
}
function reView(wide) {
  const w = V.w, h = V.h; V.wide = wide; V.resize();
  G.cam.x += (w - V.w) / 2; G.cam.y += (h - V.h) / 2; G.camTo = null;
}
function stretch(a, b) {
  for (const c of [V.canvas, V.mine, V.marks]) {
    if (c.wideAnim) { c.wideAnim.cancel(); c.wideAnim = null; }
    if (a === null || a === b || !c.animate) continue;
    c.style.transformOrigin = `${innerWidth / 2}px ${innerHeight / 2}px`;
    c.wideAnim = c.animate({ scale: [a, b] }, { duration: EASE, easing: 'ease-out', fill: 'forwards' });
  }
}
function snapCam() { G.alpha = 1; const t = camTarget(); G.cam.x = t.x; G.cam.y = t.y; G.camTo = t; }
// The camera eases towards what it follows. Worked out for a target that moved evenly since the last frame, so how far it
// trails doesn't depend on how long the frame took: your fighter holds still on the screen as you walk, uneven frames or not.
function moveCam(dt) {
  if (dt <= 0) return;
  const t = camTarget(), was = G.camTo || t, r = G.state === 'title' ? 3 : G.viewer && G.viewer.fixed ? 4 : 10, e = Math.exp(-dt * r);
  for (const a of ['x', 'y']) { const lag = (t[a] - was[a]) / dt / r; G.cam[a] = t[a] - lag - (was[a] - G.cam[a] - lag) * e; }
  G.camTo = t;
}
function toWorld(cx, cy) { return { x: G.cam.x + (cx * V.dpr) / V.scale, y: G.cam.y + (cy * V.dpr) / V.scale }; }

// ---------------- effects ----------------
const burst = (x, y, n, cols, speed, z, size) => burstIn(G.fx.parts, x, y, n, cols, speed, z, size);   // (every other kind: parts.js)
// Now and then there's a crate for you in there (to open in the lobby; the page keeps count of crates, not the match).
function lookForCrate(chance, e) {
  if (Math.random() >= chance || !foundCrate()) return;
  toast('You found a crate! Open it after the match', 'gold'); play('reveal2', 0.8); G.fx.rings.push({ x: e.x, y: e.y, r0: 4, r1: 26, life: 0.5, max: 0.5, col: '#ebc152' });
  G.fx.nums.push({ x: e.x, y: e.y - 14, dx: 0, text: 'A crate!', col: '#ebc152', t: 0, max: 1.6 });
}
function num(x, y, text, col) { G.fx.nums.push({ x: x + (Math.random() - 0.5) * 6, y, dx: (Math.random() - 0.5) * 12, text: String(text), col, t: 0, max: 0.8 }); }
function updateFx(dt) {
  const fx = G.fx;
  fx.slashes = fx.slashes.filter(s => (s.age += dt) < s.max); if (fx.clash.length) fx.clash = fx.clash.filter(q => (q.life -= dt) > 0); if (fx.shocks.length) fx.shocks = fx.shocks.filter(q => (q.life -= dt) > 0);
  stepParts(fx.parts, dt);
  if (G.m) { const view = { x: G.cam.x, y: G.cam.y, w: V.w, h: V.h }; worldParts(fx.parts, G.m, view, dt); if (G.state === 'play' && !G.paused) stepBirds(G.m, view, dt, G.viewer, fx.booms, V.hour, G.time); footsteps(); drips(dt); if ((Land.soft || (V.gfx && V.gfx.on && V.weather && V.weather.wet > 0.05)) && !G.paused) prints(); whistles(); if (G.time - (G.airT || 0) > 0.25) { G.airT = G.time; around(); } }
  fx.rings = fx.rings.filter(r => (r.life -= dt) > 0); if (fx.booms.length) fx.booms = fx.booms.filter(b => (b.life -= dt) > 0); if (fx.spells.length) fx.spells = fx.spells.filter(b => (b.life -= dt) > 0);
  fx.nums = fx.nums.filter(n => (n.t += dt) < n.max);
  if (fx.hops.length) fx.hops = fx.hops.filter(h => G.time - h.t < HOP);
  for (const [k, v] of fx.flashes) { if (v - dt <= 0) fx.flashes.delete(k); else fx.flashes.set(k, v - dt); }
  if (G.m) for (const f of G.m.fighters) {
    let tr = fx.trails.get(f.id);
    if (f.alive && f.rollT > 0) { if (!tr) fx.trails.set(f.id, (tr = [])); tr.push({ x: f.x, y: f.y, a: 1 }); }
    if (tr) { for (const p of tr) p.a -= dt * 5; while (tr.length && tr[0].a <= 0) tr.shift(); if (!tr.length) fx.trails.delete(f.id); }
  }
  fx.flash = Math.max(0, fx.flash - dt * 2.5); fx.hurt = Math.max(0, fx.hurt - dt * 2);
  for (const [k, w] of fx.wobble) if ((w.a += dt) >= WOBBLE) fx.wobble.delete(k);
  for (const [k, a] of fx.pulse) if (a + dt >= 0.4) fx.pulse.delete(k); else fx.pulse.set(k, a + dt);
  for (const [k, a] of fx.born) if (G.time - a > 1) fx.born.delete(k);
  for (const [k, a] of fx.grows) if (a + dt >= GROW) { fx.grows.delete(k); if (G.terrain) G.terrain.refresh(k % G.m.map.n, Math.floor(k / G.m.map.n)); }   // grown: its shadow goes into the ground
  else fx.grows.set(k, a + dt);
  fx.crumbles = fx.crumbles.filter(c => stepCrumble(c, dt));
  if (G.m) wakeTurrets(G.m, fx, dt);
  for (const [id, at] of fx.lobbed) {                   // a turret all but ready again: you hear it draw in
    const a = G.time - at, was = a - dt, R = BUILDINGS.turret.every; if (a > R + 0.5) { fx.lobbed.delete(id); continue; }
    if (was < R - 0.6 && a >= R - 0.6 && G.m) { const b = Object.values(G.m.builds).find(q => q.id === id); if (b) sfx('turretCharge', (b.tx + 1) * 16, (b.ty + 1) * 16, 0.8); }
  }
  if (G.m) for (const d of G.m.drops) if (d.state === 'flying' && d.t < FLY && !fx.whistled.has(d.id)) { fx.whistled.add(d.id); sfx('whistle', d.x, d.y, 0.8, 0.15); }
  fx.falls = fx.falls.filter(fl => {
    fl.a += dt;
    if (!fl.landed && fl.a >= FALL) {                   // it hits the ground: leaves and dust all along where it lands
      fl.landed = true;
      const TS = G.m ? G.m.map.tile : 16, x0 = (fl.tx + 0.5) * TS, y0 = (fl.ty + 1) * TS - 2;
      for (let d = 8; d <= 40; d += 8) { if (d > 20) leaves(fx.parts, x0 + fl.dir * d, y0, 9, 4, 12); dust(fx.parts, x0 + fl.dir * d, y0, 2); chips(fx.parts, x0 + fl.dir * d, y0, 3, d > 20 ? 1 : 2, WOOD); }
      sfx('timber', x0, y0);
      const [v] = where(x0, y0); G.shake = Math.max(G.shake, v * 2.5);
    }
    return fl.a < FALL + LIE + FADE;
  });
}

// Feet: a step every so often, on whatever they're walking on. Others' too, quieter, unless they're hidden from you.
const STEP = { [T.DIRT]: 'stepDirt', [T.SAND]: 'stepDirt', [T.RUBBLE]: 'stepStone', [T.PEBBLES]: 'stepStone', [T.MARBLE]: 'stepStone', [T.FLOOR]: 'stepStone' };
// A mortar shell on its way down whistles, louder the nearer the spot is to you.
const whistled = { m: null, id: 0 };
function whistles() { if (whistled.m !== G.m) { whistled.m = G.m; whistled.id = 0; } for (const p of G.m.projectiles) if (p.kind === 'mortar' && p.id > whistled.id && (p.left !== undefined ? p.left : p.life) < 0.46) { whistled.id = p.id; sfx('mortarFall', p.tx, p.ty, 0.8); } }
function prints() { const m = G.m, TS = m.map.tile; for (const f of m.fighters) { if (!f.alive) continue; const x = G.online ? f.px : f.x, y = G.online ? f.py : f.y, t = m.map.tiles[Math.floor(y / TS) * m.map.n + Math.floor(x / TS)]; if (t !== T.SAND && t !== T.MARBLE && t !== T.RUBBLE && (f === G.me || !hiddenFrom(m, f, G.viewer))) stepPrint(f.id, x, y, G.time, !!f.mech); } }   // (in snow; never those of somebody hiding from you)
// Drops into the puddles, each from its own: to the left or right, clear when it's at your feet, soft and dull farther off; a big puddle sounds deeper. More of them the harder it rains.
function drips(dt) {
  const X = V.gfx, m = G.m, wx = V.weather; if (!X || !X.on || !X.puddles || !wx || wx.rain < 0.05 || quiet() || G.paused || !m) return; const me = G.viewer || { x: G.cam.x + V.w / 2, y: G.cam.y + V.h / 2 };
  if (!G.pools || G.time - G.poolT > 0.7 || G.poolT > G.time) { G.poolT = G.time; const M = m.map, open = (x, y) => { const tx = Math.floor(x / M.tile), ty = Math.floor(y / M.tile); if (tx < 0 || ty < 0 || tx >= M.n || ty >= M.n) return false; const i = ty * M.n + tx, t = M.tiles[i]; return !M.sKind[i] && t !== T.TREE && t !== T.ROCK && t !== T.WATER && t !== T.WALL && t !== T.BUSH; }; G.pools = X.puddles(me.x, me.y, wx.wet, 150, open); }
  let n = 0; for (const p of G.pools) { const far = Math.hypot(p[0] - me.x, (p[1] - me.y) * 1.25) / 150; if (far > 1) continue; const often = wx.rain * Math.min(2.4, 0.5 + p[2] * 0.22) * (1.25 - far); if (Math.random() > often * dt || ++n > 2) continue; const deep = p[2] > 5, own = Math.sin(p[0] * 0.13 + p[1] * 0.71) * 0.22;      // (own: each puddle's own pitch)
    play(deep ? 'drip2' : 'drip', (1 - far) ** 1.7 * 0.55 * (0.55 + 0.45 * Math.random()), clamp((p[0] - me.x) / 110, -1, 1), far * 0.8, (1 + own) * (0.9 + 0.2 * Math.random())); }
}
function footsteps() {
  if (quiet() || G.paused) return;
  const m = G.m, feet = G.feet || (G.feet = new Map()), gap = Budget.k < 0.6 ? Infinity : 0.09;   // (others' steps: about 11 a second between them; none on a struggling device)
  for (const f of m.fighters) {
    const mine = f === G.me, x = G.online ? f.px : f.x, y = G.online ? f.py : f.y;
    let s = feet.get(f.id); if (!s) feet.set(f.id, s = { x, y, d: 0 });
    const d = Math.hypot(x - s.x, y - s.y); s.x = x; s.y = y;
    if (!f.alive || f.rollT > 0 || d > 12) { s.d = 0; continue; }
    s.d += d;
    if (f.mech) {                                         // a Golem: you feel it before you see it
      if (s.d < 19) continue;
      s.d = 0; const [v] = where(x, y); if (v < 0.05) continue;
      sfx('mechStep', x, y, mine ? 0.5 : 0.8); dust(G.fx.parts, x, y + 4, 2, 22, EARTH, 4); if (!mine) G.shake = Math.max(G.shake, v * 1.2);
      continue;
    }
    // a step is heard as the foot you see comes down (two a stride: gait.js); of somebody nobody's drawing, by the ground they cover
    const st = G.fx.pose.get(f.id), seen = st && st.x !== undefined && Math.hypot(st.x - x, st.y - y) < 12, half = seen ? Math.floor((st.walk || 0) * 2) : -1, was = s.half; s.half = half;
    if (seen && was >= 0 ? half === was : s.d < (f.sprinting ? STRIDE.run : STRIDE.walk) / 2) continue;
    s.d = 0;
    if (!mine) { if (G.time - (G.stepT ?? -9) < gap || where(x, y)[0] < 0.35 || hiddenFrom(m, f, G.viewer)) continue; G.stepT = G.time; }
    const t = m.map.tiles[Math.floor(y / m.map.tile) * m.map.n + Math.floor(x / m.map.tile)];
    sfx(V.gfx && V.gfx.on && V.gfx.puddle && V.weather && V.gfx.puddle(x, y, V.weather.wet) ? 'stepWater' : Land.desert && t === T.SAND ? 'stepGrass' : Land.desert && (t === T.GRASS || t === T.MEADOW || t === T.FOREST) ? 'stepSand' : Land.snow && t !== T.MARBLE && t !== T.RUBBLE ? (t === T.SAND ? 'stepStone' : t === T.DIRT ? 'stepDirt' : 'stepSnow') : STEP[t] || 'stepGrass', x, y, (mine ? 0.3 : 0.22) * (f.sprinting ? 1.4 : 1));
  }
}
// Online, when the connection is what's slow: a sign under the map (line.js says when).
function poorLine() {
  const P = G.online && !G.paused && G.play; if (!P) G.line = null; else if (!G.line) G.line = newLine();
  const last = P && P.late.length ? P.late[P.late.length - 1].at : 0, on = P ? lineSign(G.line, { pong: Net.pong, n: Net.pongs, quiet: last ? performance.now() / 1000 - last : 0, ran: P.shown > 0 ? P.guessed / P.shown : 0, held: G.held || 0 }) : 0; G.held = 0; if (P) P.shown = P.guessed = 0;
  const el = $('line'); if (el.dataset.on === String(on)) return; el.dataset.on = on; el.hidden = !on; if (on) $('lineText').textContent = SAYS[on];
}
// Four times a second: what's around you, for the ears. The nearest fire, a pond, birds when it's calm, and how
// dangerous it is for the music (only from what you can see: it never gives away someone hiding).
function around() {
  const m = G.m; setPlace(G.state === 'play' && m && $('results').hidden ? Land.id : 'camp'); if (G.state !== 'play' || !m) { ambience({ fire: 0.6, wind: Land.soft ? 0.9 : 0.5, birds: false, land: Land.id, hour: 1 }); setDanger(0); return; }   // (the lobby: the fire beside you, and the evening)
  if (!$('results').hidden) { const won = m.winner === G.me.team; ambience({ fire: won ? 0.85 : 0.28, wind: won ? 0.45 : 1.5, gust: won ? 0.3 : 0.8, birds: false, land: won ? 'green' : 'snow', hour: 1.4 }); setDanger(0); return; }      // (the results: the fire beside you if you won; cold wind over embers if you didn't)
  const map = m.map, TS = map.tile;
  const cx = G.cam.x + V.w / 2, cy = G.cam.y + V.h / 2;
  let trees = 0, fire = 0, firePan = 0, water = 0, waterPan = 0;
  const near = (x, y, far) => Math.max(0, 1 - Math.hypot(x - cx, y - cy) / far), side = x => (x - cx) / (V.w * 0.6);
  for (const b of piecesOf(m)) if (b.kind === 'hearth') { const x = (b.tx + 0.5) * TS, v = near(x, (b.ty + 0.5) * TS, 190); if (v > fire) { fire = v; firePan = side(x); } }
  for (const f of m.fires) { const v = Math.min(1, near(f.x, f.y, 240) * 1.3); if (v > fire) { fire = v; firePan = side(f.x); } }
  const tx = Math.floor(cx / TS), ty = Math.floor(cy / TS);
  for (let y = ty - 8; y <= ty + 8; y += 2) for (let x = tx - 8; x <= tx + 8; x += 2) if (x >= 0 && y >= 0 && x < map.n && y < map.n && (map.tiles[y * map.n + x] === T.TREE ? (trees++, 0) : map.tiles[y * map.n + x] === T.WATER)) { const v = near((x + 0.5) * TS, (y + 0.5) * TS, 130); if (v > water) { water = v; waterPan = side((x + 0.5) * TS); } }
  const me = G.me; let d = 0;
  if (me && me.alive && m.phase === 'live') {
    let close = 0, n = 0;
    for (const g of m.fighters) {
      if (!g.alive || g.team === me.team || hiddenFrom(m, g, me)) continue;
      if (Math.abs(g.x - cx) > V.w / 2 || Math.abs(g.y - cy) > V.h / 2) continue;
      close = Math.max(close, 1 - Math.hypot(g.x - me.x, g.y - me.y) / 260); n++;
    }
    d = close * 0.55 + Math.min(4, n) * 0.07 + (m.time - (me.hurtT ?? -9) < 5 ? 0.3 : 0) + (m.time < (G.hitAt || 0) + 5 ? 0.15 : 0);
    const top = Math.max(...m.teams.map(t => t.score)), left = m.cfg.match.timeLimit - (m.time - m.liveT);
    if (top > m.cfg.match.killsToWin * 0.85 || left < 60) d = Math.max(d, 0.35) + 0.1;            // the last stretch
  }
  setDanger(m.phase === 'over' ? 0 : d); const wx = V.gfx && V.gfx.on ? V.weather : null, thunder = wx && wx.at > 0 && wx.at !== G.heardBolt; if (thunder) G.heardBolt = wx.at;
  const flew = Birds.flew && G.time - Birds.flew.t < 0.3 ? { v: near(Birds.flew.x, Birds.flew.y, 260), pan: side(Birds.flew.x) } : null; Birds.flew = null;
  ambience({ fire, firePan, water, waterPan, wind: Land.soft ? 1.5 : 1, birds: d < 0.1 && m.phase !== 'over', flock: Birds.on, land: Land.id, hour: V.hour, flew, trees: Math.min(1, trees / 22), gust: 0.5 + 0.5 * Math.sin(G.time * 0.13) * Math.sin(G.time * 0.31 + 1), rain: wx ? wx.rain : 0, boom: !!thunder });      // (gust: the same as the grass in gfx.js)
}

// ---------------- what happened → what you see and hear ----------------
const awayFrom = (src, x, y) => (src ? Math.atan2(y - src.y, x - src.x) : Math.random() * 7);
const quiet = () => G.state !== 'play';
function where(x, y) {
  const cx = G.cam.x + V.w / 2, cy = G.cam.y + V.h / 2, d = Math.hypot(x - cx, y - cy);
  return [clamp(1 - d / (V.w * 0.95), 0, 1) ** 1.3, clamp((x - cx) / (V.w * 0.6), -1, 1)];
}
// Is there a wall between you and it? (a few looks along the way)
function walled(v, x, y) { const M = G.m && G.m.map; if (!M || !M.sKind) return false; const n = Math.min(10, Math.ceil(Math.hypot(x - v.x, y - v.y) / 15)); for (let i = 1; i < n; i++) { const tx = Math.floor((v.x + (x - v.x) * i / n) / M.tile), ty = Math.floor((v.y + (y - v.y) * i / n) / M.tile); if (tx < 0 || ty < 0 || tx >= M.n || ty >= M.n) continue; const k = M.sKind[ty * M.n + tx]; if ((k >= 1 && k <= 3) || M.tiles[ty * M.n + tx] === T.WALL) return true; } return false; }
// A sound out there, as you'd hear it from where you stand: right beside you sharp and loud; the farther off, the quieter, the duller and the more of the open air on it (play in audio.js).
const sfx = (name, x, y, vol = 1, min = 0) => {
  if (quiet() || G.late) return; const v = G.viewer && G.viewer.alive && !G.viewer.fixed ? G.viewer : { x: G.cam.x + V.w / 2, y: G.cam.y + V.h / 2 }, d = Math.hypot(x - v.x, y - v.y), wall = d > 40 && walled(v, x, y), far = clamp((d - 34) / (V.w * 0.92) + (wall ? 0.22 : 0), 0, 1);      // (from behind a wall it comes duller, as if from farther off)
  play(name, Math.max(min, (1 - far) ** 2.2) * vol, clamp((x - v.x) / (V.w * 0.55), -1, 1), far);
};
const wIcon = w => (w === 'mortar' ? `<img src="${iconURL('mortar')}" alt="mortar">` : WEAPONS[w] ? `<img class="wp" src="${weaponURL(w)}" alt="${w}">` : w === 'fire' || w === 'bolt' || w === 'ember' ? `<img src="${iconURL('fire')}" alt="fire">` : '');
// A blow lands: what it does to the weapon (render.js, recoil. 1: held in wood or a body, 2: thrown back by stone), and steel on stone (light and sparks on Windows).
const bite = (id, how) => { const st = G.fx.pose.get(id); if (st) st.bite = how; };
const clash = (f, x, y) => { if (f && where(x, y)[0] > 0.05 && !G.fx.clash.some(q => q.by === f.id && q.life > q.max - 0.1)) G.fx.clash.push({ by: f.id, x, y, a: Math.atan2(f.y - y, f.x - x), life: 0.16, max: 0.16 }); };
const dot = team => `<i style="--c:${TEAMS[team].color}"></i>`;
// Something you missed while the internet was gone (netplay.js, LATE): what it says and changes, but none of its flashes, bits, slashes, shakes and sounds: they'd go off now, where it was then.
const Knows = new Set();                                 // (buildings you've put up since the game opened: what each does is told the first time)
const LOUD = new Set(['win', 'start', 'safeOver', 'hearthDown', 'death', 'respawn']), playNow = play, hush1 = () => {}, SHORT = ['parts', 'booms', 'rings', 'spells', 'slashes', 'shocks', 'clash', 'nums', 'falls', 'crumbles', 'hops'];
function told(e, late) {
  if (!late) { onEvent(e); return; }
  const fx = G.fx, had = SHORT.map(k => fx[k].length), { shake, hitstop } = G, hurt = fx.hurt; G.late = true; try { onEvent(e); } finally { G.late = false; } if (G.fx !== fx) return;
  SHORT.forEach((k, i) => { fx[k].length = Math.min(fx[k].length, had[i]); }); G.shake = shake; G.hitstop = hitstop; if (e.type !== 'death') fx.hurt = hurt; fx.flashes.delete(e.id); fx.pulse.delete(e.id); fx.pulse.delete(e.b); if (e.pid) fx.born.delete(e.pid); if (e.tx !== undefined && G.m) fx.wobble.delete(e.ty * G.m.map.n + e.tx);
}
function onEvent(e) {
  const fx = G.fx, me = G.me, isMe = id => me && id === me.id, play = G.late && !LOUD.has(e.type) ? hush1 : playNow;
  switch (e.type) {
    case 'count': if (!quiet()) play('count', 0.8); break;
    case 'chat': chatEvent(e, F, me); break;
    case 'start': if (!quiet()) { play('start'); banner('Build your fort!', '', 'start', 2.2); } break;
    case 'safeOver': if (!quiet()) { play('start'); banner('Hearths are open!', 'Defend yours. Take theirs down.', 'red', 2.6); } break;
    case 'hearthSafe': {
      if (where(e.x, e.y)[0] > 0.1) burst(e.x, e.y - 8, 4, ['#ffffff', TEAMS[e.team].light], 40, 6);
      if (isMe(e.by) && G.time > (G.safeToastT || 0)) { G.safeToastT = G.time + 4; toast('Hearths can’t be hurt until the safe start ends', 'bad'); }
      break;
    }
    case 'swing': {
      const f = F(e.id), w = f.act ? f.act.r : 0;
      fx.slashes.push({ id: e.id, x: f.x, y: f.y, aim: e.aim, w: e.w, side: e.w === 'axe' || e.w === 'mace' ? chopSide(e.aim, WEAPONS[e.w].arc) : e.side ? -1 : 1, age: 0, pow: e.pow || 0, max: slashTime(skinOf(f.look, 'trail'), e.pow), skin: skinOf(f.look, 'trail'), col: (RARITY[w] || RARITY[0]).color });   // (online they may be on to something else already)
      sfx(e.pow > 0.3 ? 'whoosh' : WEAPONS[e.w].sfx, f.x, f.y, e.pow > 0.3 ? 0.7 + e.pow * 0.3 : 0.9);   // (a mace let go: a whoosh, bigger the longer it was held)
      if (e.w === 'slam') { const x = f.x + Math.cos(e.aim) * 24, y = f.y + Math.sin(e.aim) * 22, [v] = where(x, y); if (v > 0.05) { fx.shocks.push({ x, y, r: 70, life: 0.4, max: 0.4 }); fx.rings.push({ x, y, r0: 4, r1: 34, life: 0.35, max: 0.35, col: '#f0e4cc' }); dust(fx.parts, x, y, 9, 60, EARTH, 6); chips(fx.parts, x, y, 3, 8, STONE, 0, 7, 80); } G.shake = Math.max(G.shake, v * 4); }
      break;
    }
    case 'hit': {
      const g = F(e.id) || G.m.golems.find(q => q.id === e.id) || { id: e.id, x: e.x, y: e.y, aim: Math.PI / 2, team: -1 }, src = e.by ? F(e.by) : null;   // (or a Golem with nobody in it; or one just gone)
      fx.flashes.set(e.id, 0.09);
      const armorHit = e.armor > 0 || (e.mech && !e.back);
      // A hit shows as the white flash on the fighter and a small star where it landed (and the slash, and the number):
      // no spray of bits off them (Connor, 22 Dec: "a lot of particles coming off the players when you hit them ...
      // just looks dumb"), and none when their armor breaks either (24 Dec: "that can probably go"): the sound says it. Burning gives off a few embers.
      if (where(g.x, g.y)[0] > 0.05) {
        if (e.cause === 'fire') embers(fx.parts, g.x, g.y, 6, 1, FIRE, 8, 40);
        else {
          star(fx.parts, g.x, g.y, 9, armorHit ? '#ffffff' : '#ffe9c9', 3 + Math.min(4, e.amount / 9));
        }
      }
      if (src && isMe(src.id)) G.hitAt = G.m.time;
      if (src && e.cause === 'melee') { bite(src.id, e.mech && !e.back ? 2 : 1); if (e.mech && !e.back) clash(src, g.x, g.y); }
      if ((src && isMe(src.id)) || isMe(g.id) || e.cause === 'crate') num(g.x, g.y, e.amount, e.back ? '#7fe9ff' : isMe(g.id) ? '#ff8a6c' : armorHit ? '#c9d6e3' : '#ffffff');
      if (e.mech) {                                      // a Golem: stone from the front, its crystal ringing from behind
        if (e.back && where(g.x, g.y)[0] > 0.05) sparks(fx.parts, g.x - Math.cos(g.aim) * 10, g.y - Math.sin(g.aim) * 8, 26, 6, 0, 7, 110, ['#bdf6ff', '#4cc9e8', '#ffffff']);
        if (e.cause !== 'fire') sfx(e.back ? 'crystal' : 'golemHit', g.x, g.y, 0.8);
        if (isMe(e.id) && e.back) G.shake = Math.max(G.shake, 2);
        break;
      }
      if (e.cause !== 'fire') sfx(isMe(e.id) ? 'hitMe' : e.broke ? 'shatter' : armorHit ? 'armor' : 'hit', g.x, g.y);
      if (isMe(e.id) && e.cause !== 'fire') buzz(25);
      if (isMe(e.id)) { fx.hurt = e.cause === 'fire' ? Math.max(fx.hurt, 0.15) : 0.4; if (e.cause !== 'fire') { G.shake = Math.max(G.shake, 3); G.hitstop = Math.max(G.hitstop, 0.045); } if (e.broke) toast('Your armor broke!', 'bad'); }
      if (src && isMe(src.id) && e.cause === 'melee') { G.shake = Math.max(G.shake, e.w === 'axe' || e.w === 'mace' ? 3.5 : 1.6); G.hitstop = Math.max(G.hitstop, e.w === 'axe' || e.w === 'mace' ? 0.075 : 0.035); }
      break;
    }
    case 'death': {
      const g = F(e.id), k = e.by ? F(e.by) : null;
      fx.corpses.push({ x: g.x, y: g.y, spr: bodyFrames(g.look).dead, t: G.time });
      chips(fx.parts, g.x, g.y, 8, 14, [g.look.tunic[0], '#d9493b', '#f0e4cc'], awayFrom(k, g.x, g.y), 3, 95); motes(fx.parts, g.x, g.y, 14, TEAMS[g.team].flame, 7, 30); dust(fx.parts, g.x, g.y, 5);
      fx.rings.push({ x: g.x, y: g.y - 4, r0: 3, r1: 20, life: 0.35, max: 0.35, col: '#ffffff' });
      if (quiet()) break;
      sfx('cannon', g.x, g.y, 0.6, 0.12);
      const cl = isMe(e.id) || (k && isMe(k.id)) ? 'me' : '';
      if (k) feed(`${dot(k.team)}${esc(k.name)}${wIcon(e.w)}${dot(g.team)}${esc(g.name)}`, cl);
      else feed(`${dot(g.team)}${esc(g.name)} ${e.w === 'crate' ? 'was flattened by a shipment' : 'fell'}`, cl);
      if (k && isMe(k.id)) { toast(`You took down ${g.name}`, 'gold'); buzz([15, 40, 30]); }
      callouts(g, k);
      if (isMe(e.id)) {                                  // your fall: a jolt, the world greys, the camera stays on whoever got you
        play('lose', 0.5); buzz(90); setBuild(false); G.viewer = k && k.alive ? k : G.viewer;
        G.deathCamT = G.time + Math.max(1.8, me.respawnT - 1.3); G.hitstop = Math.max(G.hitstop, 0.12); G.shake = Math.max(G.shake, 4); fx.hurt = 0.8;
        G.death = { by: e.by, w: e.w, coins: e.coins || 0 };
      }
      break;
    }
    case 'respawn': {
      const f = F(e.id), tm = TEAMS[f.team];
      if (where(e.x, e.y)[0] > 0.05) {                     // back out of the flames, in the team's colour
        motes(fx.parts, e.x, e.y, 18, tm.flame, 9, 44); embers(fx.parts, e.x, e.y, 4, 8, tm.flame, 14, 40); fx.rings.push({ x: e.x, y: e.y, r0: 2, r1: 18, life: 0.4, max: 0.4, col: tm.flame[2] });
      }
      if (isMe(e.id)) { play('respawn'); G.viewer = me; G.death = null; if (e.camp) toast('Your Hearth is out: back at the camp', 'bad'); }
      break;
    }
    case 'win': {
      if (quiet()) break;
      const won = G.m.winner === me.team;
      if (G.m.winner === -2) banner('Time!', 'A draw', '', 3);
      else if (G.m.hearthWin) banner(won ? 'Victory!' : 'Defeat', `${G.m.teams[G.m.winner].name} put out ${G.m.teams[G.m.hearthWin.team].name}’s Hearth`, won ? 'gold' : 'red', 3);
      else banner(won ? 'Victory!' : 'Defeat', `${G.m.teams[G.m.winner].name} reached ${G.m.teams[G.m.winner].score} points`, won ? 'gold' : 'red', 3);
      play(won ? 'win' : 'lose');
      finish(won);
      break;
    }
    case 'roll': {
      const f = F(e.id); sfx('roll', f.x, f.y, 0.6);
      dust(fx.parts, f.x - (f.rdx || 0) * 3, f.y, 5, 22, EARTH, 3);        // a puff of dust as you push off
      break;
    }
    case 'smash':                                         // the mace lands: a ring on the ground as wide as its splash, wider and brighter from a full charge
      if (where(e.x, e.y)[0] > 0.05) fx.rings.push({ x: e.x, y: e.y + 3, r0: 6, r1: e.full ? 32 : 26, life: 0.28, max: 0.28, col: e.full ? '#ffd463' : '#d8ccb4' }), fx.shocks.push({ x: e.x, y: e.y + 3, r: e.full ? 56 : 40, life: 0.32, max: 0.32 });
      sfx('smash', e.x, e.y, e.full ? 1 : 0.6);
      break;
    case 'exhausted': if (isMe(e.id)) { play('pant', 0.8); toast('Out of breath!', 'bad'); } break;
    case 'dodge': { const f = F(e.id); if (where(f.x, f.y)[0] > 0.2) num(f.x, f.y - 4, 'DODGE', isMe(e.id) ? '#ffffff' : '#9fc8ef'); sfx('dodge', f.x, f.y, isMe(e.id) ? 1 : 0.7); break; }
    case 'charged': { const f = F(e.id); sfx('charged', f.x, f.y, isMe(e.id) ? 0.8 : 0.5); if (isMe(e.id)) buzz(12); break; }   // a mace all the way up
    case 'draw': if (isMe(e.id)) play('draw', 0.7); break;
    case 'shoot': { const f = e.id ? F(e.id) : e, held = e.id && fx.pose.get(e.id); if (held) held.twang = 0.28; sfx('bow', f.x, f.y, 0.5 + e.frac * 0.5); if (e.tower && where(e.x, e.y)[0] > 0.1) burst(e.x, e.y - 2, 5, ['#fff0b0', '#d5dbe5'], 30, 2); break; }
    case 'throw': { const f = F(e.id); sfx('swing', f.x, f.y, 0.7); break; }
    case 'raise': sfx('golemRaise', F(e.id).x, F(e.id).y, 0.9, isMe(e.id) ? 0.5 : 0); break;   // a Golem's fists going up
    case 'charge': if (e.s === 'fireball') { sfx('fireGather', F(e.id).x, F(e.id).y, 0.9, isMe(e.id) ? 0.6 : 0); break; } sfx('golemCharge', F(e.id).x, F(e.id).y, 1, isMe(e.id) ? 0.7 : 0); if (isMe(e.id)) buzz(25); break;   // a Golem's chest filling with fire (drawMech shows it)
    case 'cast': {                                       // a spell scroll read: a ring in its colour (blink: a puff where they were too)
      const f = F(e.id), fs = skinOf(f.look, 'fire'), ms = skinOf(f.look, 'magic'), col = ms && e.s !== 'mortar' ? spellCols(ms, e.s, G.time)[2] : SPELL_COL[e.s] || STARRY[2], FC = fs ? fireCols(fs, G.time) : FIRE, cols = fs ? t => fireCols(fs, t) : null;
      if (e.s === 'bolt') {                              // a Golem's fire blast leaves its chest: a flash, a gout of flame, smoke, and it kicks
        const c = Math.cos(f.aim), sn = Math.sin(f.aim), x = f.x + c * 14, y = f.y + sn * 9, [v] = where(x, y);
        if (v > 0.03) { fx.booms.push({ x, y: y - 20, r: 13, life: 0.16, max: 0.16, cols }); sparks(fx.parts, x, y, 20, 10, f.aim, 1.1, 230, FC); embers(fx.parts, x, y, 18, 5, FC, 14, 34); smoke(fx.parts, x, y, 18, 4, 7, undefined, 12); dust(fx.parts, f.x - c * 8, f.y + 5, 6, 48, EARTH, 6); fx.rings.push({ x, y: y - 14, r0: 4, r1: 26, life: 0.25, max: 0.25, col: FC[1] }); }
        sfx('golemFire', x, y, 1, isMe(e.id) ? 0.8 : 0); G.shake = Math.max(G.shake, isMe(e.id) ? 4 : v * 3); if (isMe(e.id)) buzz(45);
        break;
      }
      if (e.s === 'mortar') {                            // a mortar fires: a flash at its mouth, a fountain of sparks, smoke rolling out all round, and it kicks
        const [v] = where(e.x, e.y), y = e.y - 10; if (e.b) fx.pulse.set(e.b, 0);
        if (v > 0.03) {
          const gx = Math.cos(f.aim), [mx, my] = mortarMouth(Math.round(gx * 2)), X = e.x - 16 + mx, Y = e.y + 16 + my, out = mx < 16 ? -1 : 1;   // (out of its mouth, and on the way the barrel points)
          fx.booms.push({ x: X + out * 3, y: Y - 7, r: 21, life: 0.26, max: 0.26 }, { x: X + out * 11, y: Y - 22, r: 13, life: 0.26, max: 0.22 }); sparks(fx.parts, X, e.y, 24, 18, -Math.PI / 2 + out * 0.4, 1, 290, STARRY); embers(fx.parts, X, e.y, 24, 8, STARRY, 12, 60);
          smoke(fx.parts, e.x, e.y + 8, 2, 8, 14, ['#cfc9bc', '#a39d91', '#77716a'], 16); dust(fx.parts, e.x, e.y + 14, 9, 60, EARTH, 6);
          for (const [r, l, c] of [[24, 0.25, '#ffffff'], [44, 0.45, col]]) fx.rings.push({ x: e.x, y: e.y + 8, r0: 8, r1: r, life: l, max: l, col: c });
        }
        sfx('mortar', e.x, e.y, 1, isMe(e.id) ? 0.7 : 0); G.shake = Math.max(G.shake, isMe(e.id) ? 5 : v * 3); if (isMe(e.id)) buzz(40);
        break;
      }
      const [v] = where(e.x, e.y), MC = spellCols(ms, e.s, G.time), put = (k, max, o) => fx.spells.push(Object.assign({ k, x: e.tx, y: e.ty, life: max, max, skin: e.s === 'fireball' ? fs : ms }, o)), mine = isMe(e.id);
      if (e.s === 'fireball') { put('launch', 0.24, { aim: f.aim }); sparks(fx.parts, e.x + Math.cos(f.aim) * 10, e.y + Math.sin(f.aim) * 8, 9, 10, f.aim, 1, 220, FC); smoke(fx.parts, e.x, e.y, 6, 2, 6); }
      else if (e.s === 'mend') { put('mend', 1); motes(fx.parts, e.tx, e.ty, 10, [MC[2], MC[1]], 12, 46); }
      else if (e.s === 'frost') { put('frost', 1.6); burst(e.tx, e.ty, 14, [MC[0], MC[1], MC[2]], 170, 4, 2); }
      else if (e.s === 'ward') put('ward', 0.24);
      else if (e.s === 'blink') { put('blink', 0.45, { x: e.x, y: e.y, tx: e.tx, ty: e.ty, look: f.look }); motes(fx.parts, e.tx, e.ty, 8, [col, '#ffffff'], 9, 30); fx.booms.push({ x: e.tx, y: e.ty - 5, r: SPELLS.blink.r, life: 0.34, max: 0.34, arcane: true, cols: ms ? t => { const M = spellCols(ms, 'blink', t); return [M[0], M[1], M[2], M[2], M[3], M[3]]; } : null }); sparks(fx.parts, e.tx, e.ty, 6, 12, 0, 7, 240, [MC[0], MC[1], MC[2]]); fx.rings.push({ x: e.tx, y: e.ty - 2, r0: 6, r1: SPELLS.blink.r * 1.4, life: 0.4, max: 0.4, col: MC[1] }); G.shake = Math.max(G.shake, mine ? 4 : v * 3); }
      sfx({ fireball: 'fireLaunch', mend: 'mending', ward: 'wardUp', frost: 'frostNova', blink: 'blinkAway' }[e.s] || 'spell', e.x, e.y, 1, mine ? 0.7 : 0);
      if (e.s === 'fireball' || e.s === 'frost') G.shake = Math.max(G.shake, mine ? 3 : v * 2); if (mine) buzz(e.s === 'fireball' ? 35 : 20);
      if (isMe(e.id)) toast(SPELLS[e.s].name.replace(' scroll', '') + '!', 'gold');
      break;
    }
    case 'mechUp': {
      const f = F(e.id), tm = TEAMS[e.team];
      if (where(e.x, e.y)[0] > 0.02) { dust(fx.parts, e.x, e.y + 4, 18, 60, EARTH, 8); chips(fx.parts, e.x, e.y, 6, 16, STONE, 0, 7, 90); motes(fx.parts, e.x, e.y, 24, tm.flame, 18, 60); fx.rings.push({ x: e.x, y: e.y, r0: 6, r1: 46, life: 0.7, max: 0.7, col: tm.flame[2] }); }
      if (isMe(e.id)) setBuild(false);
      if (quiet()) break;
      sfx('mechUp', e.x, e.y, 1, 0.35); G.shake = Math.max(G.shake, where(e.x, e.y)[0] * 5);
      if (isMe(e.id)) toast(`Your Golem is up. Only you can drive it for ${G.m.cfg.mech.hold} s`, 'gold');   // (small: a banner would cover the very thing)
      else if (me && e.team === me.team) feed(`${dot(e.team)}${esc(f.name)} called up a Golem`);
      else if (me && G.time - (G.golemT || -99) < 40) toast(`${tm.name} called up another Golem`, 'bad');   // (the big warning once in a while: a team can have several)
      else if (me) { G.golemT = G.time; banner('A Golem is coming!', `${esc(tm.name)} called it up. Turrets hurt it most, and so do hits on the crystal on its back`, 'red', 3); }
      break;
    }
    case 'mechIn': {                                       // someone climbed in: they hop up, and it wakes: its eyes, its fire, a roar
      const f = F(e.id), tm = TEAMS[e.team];
      if (isMe(e.id)) setBuild(false);
      fx.hops.push({ look: f.look, x0: e.fx, y0: e.fy, x1: e.x, y1: e.y, t: G.time });
      if (where(e.x, e.y)[0] > 0.02) { motes(fx.parts, e.x, e.y - 20, 18, tm.flame, 14, 50); dust(fx.parts, e.x, e.y + 4, 8, 40, EARTH, 6); fx.rings.push({ x: e.x, y: e.y, r0: 6, r1: 30, life: 0.45, max: 0.45, col: tm.light }); }
      if (quiet()) break;
      sfx('mechIn', e.x, e.y, 1, 0.35); G.shake = Math.max(G.shake, where(e.x, e.y)[0] * 3);
      if (isMe(e.id)) banner('Drive the Golem!', `${Input.mode === 'touch' ? 'Red button: slam. Blast: a ball of fire' : 'Click: slam. R: fire blast'}. Keep them off your back`, 'gold', 3.5);
      else if (me && isMe(e.by)) toast(`${f.name} took the Golem you left standing`, 'bad');
      else if (me && e.team === me.team) toast(`${f.name} is driving a Golem: go along and guard its back`, 'gold');
      break;
    }
    case 'mechDown': {
      const f = F(e.id);
      if (where(e.x, e.y)[0] > 0.02) { chips(fx.parts, e.x, e.y, 16, 30, STONE, 0, 7, 130); sparks(fx.parts, e.x, e.y, 20, 18, 0, 7, 190, ['#bdf6ff', '#4cc9e8', '#ffffff']); smoke(fx.parts, e.x, e.y, 14, 14, 10, undefined, 26); dust(fx.parts, e.x, e.y + 4, 14, 60, ['#c8bfae', '#d8d0c0', '#a39d91'], 7); fx.rings.push({ x: e.x, y: e.y, r0: 6, r1: 50, life: 0.5, max: 0.5, col: '#bdf6ff' }); }
      if (quiet()) break;
      sfx('mechDown', e.x, e.y, 1, 0.3); G.shake = Math.max(G.shake, where(e.x, e.y)[0] * 7);
      const k = e.by ? F(e.by) : null, tm = G.m.teams[e.team], pts = e.points ? ` +${e.points}` : '';
      if (isMe(e.id)) toast(k ? (e.empty ? `${k.name} broke your Golem with nobody in it` : `${k.name} brought your Golem down. You got out!`) : 'Your Golem’s fire burned out', 'bad');
      else if (k && isMe(k.id)) { banner(`Golem down!${pts}`, `You broke ${esc(tm.name)}’s Golem`, 'gold', 2.6); buzz([20, 40, 60]); }
      else if (me && k) toast(k.team === me.team ? `${k.name} brought ${tm.name}’s Golem down${pts}` : e.team === me.team ? `${f.name}’s Golem is down (${e.empty ? 'nobody was in it' : 'they got out'})` : `${G.m.teams[k.team].name} brought ${tm.name}’s Golem down`, k.team === me.team ? 'gold' : e.team === me.team ? 'bad' : '');
      else if (me) toast(e.team === me.team ? `${f.name}’s Golem burned out` : `${tm.name}’s Golem burned out`);
      break;
    }
    case 'man': {                                          // someone gets on a mortar
      sfx('gunOn', e.x, e.y, 0.8, isMe(e.id) ? 0.6 : 0);
      if (isMe(e.id)) { setBuild(false); Input.toss.q = null; if ((G.manned = (G.manned || 0) + 1) <= 2) toast(Input.mode === 'touch' ? 'Drag the big button to pick the spot, let go to fire. Walk to get off' : Input.mode === 'keys' ? 'J fires at the ring. Walk to get off' : 'Aim with the mouse, click to fire. Walk to get off', 'gold'); }
      break;
    }
    case 'ember': {                                      // a turret fires: a flash up top, a gout of sparks the way it goes, a puff of smoke, and its ember starts gathering again (drawPiece)
      const y = e.y - 27, [v] = where(e.x, e.y), a = e.aim || 0; if (e.b) fx.lobbed.set(e.b, G.time);
      if (v > 0.03) {                                      // (it only ever fires at a Golem, so it can afford to be a big one)
        fx.booms.push({ x: e.x, y, r: 17, life: 0.24, max: 0.24 }); sparks(fx.parts, e.x, y + 16, 16, 16, a, 1.1, 260); embers(fx.parts, e.x, y + 16, 18, 10, TEAMS[e.team].flame, 14, 52); smoke(fx.parts, e.x, y + 16, 20, 7, 8, undefined, 14); chips(fx.parts, e.x, y + 16, 14, 4, STONE, a + Math.PI, 2, 70);
        for (const [r1, l, c] of [[20, 0.22, '#ffffff'], [30, 0.4, '#ffd463']]) fx.rings.push({ x: e.x, y, r0: 4, r1, life: l, max: l, col: c });
      }
      sfx('turretShot', e.x, e.y, 1.05); G.shake = Math.max(G.shake, v * 2.5); break; }
    case 'mortar': {                                       // and down: the shell bursts on its spot
      const [v] = where(e.x, e.y), R = BUILDINGS.mortar.r;
      if (v > 0.03) {
        // (pictures made once, not bits: one that fills the ring it was seen coming down in, fire thrown up over it, and four more going off round it)
        fx.booms.push({ x: e.x, y: e.y - 4, r: R + 3, life: 0.5, max: 0.5 }, { x: e.x, y: e.y - 24, r: 22, life: 0.5, max: 0.45 }, { x: e.x + 2, y: e.y - 42, r: 14, life: 0.54, max: 0.42 });
        for (const [dx, dy, r, w] of [[-25, 4, 14, 0.07], [24, -4, 15, 0.12], [-9, 13, 12, 0.17], [15, 12, 11, 0.22]]) fx.booms.push({ x: e.x + dx, y: e.y + dy - 4, r, life: 0.32 + w, max: 0.32 });
        fx.spells.push({ k: 'scorch', x: e.x, y: e.y, life: 5, max: 5 });
        sparks(fx.parts, e.x, e.y, 6, 18, 0, 7, 250, STARRY); embers(fx.parts, e.x, e.y, 10, 14, STARRY, 44, 50); chips(fx.parts, e.x, e.y, 3, 14, EARTH, 0, 7, 170); smoke(fx.parts, e.x, e.y, 8, 11, 14, ['#77716a', '#5a554f', '#3f3b37'], 40);
        for (const [q, l, c] of [[1.2, 0.25, '#ffffff'], [1.7, 0.45, '#ffd463'], [2.3, 0.65, '#ff8a2b']]) fx.rings.push({ x: e.x, y: e.y, r0: 5, r1: R * q, life: l, max: l, col: c });
      }
      sfx('mortarHit', e.x, e.y, 1.1); G.shake = Math.max(G.shake, v * 9); if (v > 0.6) buzz(60);
      break;
    }
    case 'fireball': {
      const o = e.by && G.byId.get(e.by), fs = o && e.s !== 'ember' ? skinOf(o.look, 'fire') : 0, FC = fs ? fireCols(fs, G.time) : FIRE, cols = fs ? t => fireCols(fs, t) : null, HOT = fs ? [FC[3], FC[1], FC[4]] : ['#ff7a2b', '#ffd463', '#d9493b'];
      if (e.s === 'bolt') {                              // a Golem's: the biggest there is
        const [v] = where(e.x, e.y);
        if (v > 0.03) { fx.booms.push({ x: e.x, y: e.y - 5, r: e.r, life: 0.36, max: 0.36, cols }); sparks(fx.parts, e.x, e.y, 7, 18, 0, 7, 260, FC); embers(fx.parts, e.x, e.y, 6, 12, FC, 40, 52); smoke(fx.parts, e.x, e.y, 9, 7, 10, undefined, 34); burst(e.x, e.y - 4, 6, HOT, 150, 8, 2); chips(fx.parts, e.x, e.y, 4, 7, EARTH, 0, 7, 130); for (const [q, t] of [[1, 0.32], [1.5, 0.5]]) fx.rings.push({ x: e.x, y: e.y - 2, r0: 6, r1: e.r * q, life: t, max: t, col: q > 1 ? FC[2] : FC[0] }); }
        sfx('golemBlast', e.x, e.y, 1.1); G.shake = Math.max(G.shake, v * 7); if (v > 0.6) buzz(35);
        break;
      }
      if (e.s === 'cinder') {                            // one of its cinders comes down
        if (where(e.x, e.y)[0] > 0.03) { fx.booms.push({ x: e.x, y: e.y - 3, r: 10, life: 0.2, max: 0.2, cols }); sparks(fx.parts, e.x, e.y, 4, 3, 0, 7, 130, FC); embers(fx.parts, e.x, e.y, 4, 2, FC, 10, 36); } sfx('fireHit', e.x, e.y, 0.45);
        break;
      }
      if (e.s === 'ember') {                               // a turret's comes down on a Golem: two bursts, a pillar of sparks, stone knocked off it, black smoke, a scorched ring
        const [v] = where(e.x, e.y), on = bodies(G.m).some(g => g.mech && g.alive && Math.hypot(g.x - e.x, g.y - e.y) < e.r + g.r);
        if (v > 0.03) {
          fx.booms.push({ x: e.x, y: e.y - 6, r: e.r + 2, life: 0.42, max: 0.42 }, { x: e.x + 3, y: e.y - 24, r: 15, life: 0.46, max: 0.36 }); fx.spells.push({ k: 'scorch', x: e.x, y: e.y, g: 0.65, life: 3, max: 3 });
          sparks(fx.parts, e.x, e.y, 10, 22, 0, 7, 270); embers(fx.parts, e.x, e.y, 10, 14, FIRE, 32, 60); smoke(fx.parts, e.x, e.y, 12, 8, 11, ['#77716a', '#5a554f', '#3f3b37'], 26); chips(fx.parts, e.x, e.y, on ? 22 : 3, on ? 16 : 7, on ? STONE : EARTH, 0, 7, 170);
          for (const [q, l, c] of [[1.1, 0.24, '#ffffff'], [1.6, 0.46, '#ffb347']]) fx.rings.push({ x: e.x, y: e.y - 3, r0: 5, r1: e.r * q, life: l, max: l, col: c });
        }
        sfx('turretHit', e.x, e.y, 1.1); G.shake = Math.max(G.shake, v * 6); if (v > 0.6) buzz(30);
        break;
      }
      const [v] = where(e.x, e.y);                       // a Fireball: a flash, a pillar, a bloom of fire with more going off round it, burning bits flung out over the walls, black smoke
      if (v > 0.03) {
        const turn = Math.random() * 6; fx.spells.push({ k: 'fireball', x: e.x, y: e.y, r: e.r, turn, skin: fs, life: 0.95, max: 0.95 }, { k: 'scorch', x: e.x, y: e.y, life: 7, max: 7 }); fx.booms.push({ x: e.x, y: e.y - 6, r: e.r + 4, life: 0.42, max: 0.42, cols });
        for (let i = 0; i < 4; i++) { const a = turn + i * 1.7, d = e.r * 0.8, max = 0.26; fx.booms.push({ x: e.x + Math.cos(a) * d, y: e.y - 6 + Math.sin(a) * d * 0.7, r: 15, life: max + 0.09 + i * 0.06, max, cols }); }
        sparks(fx.parts, e.x, e.y, 8, 16, 0, 7, 280, FC); smoke(fx.parts, e.x, e.y, 12, 7, 10, ['#6b5a50', '#4a3d38', '#958d83'], 34); embers(fx.parts, e.x, e.y, 6, 10, FC, 40, 54); chips(fx.parts, e.x, e.y, 4, 6, EARTH, 0, 7, 140);
      }
      sfx('fireBurst', e.x, e.y, 1.15); G.shake = Math.max(G.shake, v * 7); if (v > 0.6) buzz(45);
      break; }
    case 'fire': sparks(fx.parts, e.x, e.y, 3, 10, 0, 7, 110); embers(fx.parts, e.x, e.y, 3, 8, FIRE, 20, 40); burst(e.x, e.y, 8, ['#ff7a2b', '#ffd463', '#d9493b'], 60, 4); sfx('ignite', e.x, e.y); break;
    case 'noFire': if (isMe(e.id)) { play('deny'); toast('No firebombs', 'bad'); } break;
    case 'thunk': chips(fx.parts, e.x, e.y, 5, 4, WOOD, 0, 7, 35); sfx('thunk', e.x, e.y, 0.6); break;
    case 'arrowDrop': dust(fx.parts, e.x, e.y, 1, 8, EARTH, 2); break;
    case 'gather': {
      if (where(e.x, e.y)[0] > 0.05) {                     // chips fly back at whoever's cutting; stone sparks and dusts
        const dir = Math.PI + awayFrom(F(e.id), e.x, e.y);
        chips(fx.parts, e.x, e.y, 7, 5, e.res === 'wood' ? WOOD : STONE, dir, 2.2, 60);
        if (e.res !== 'wood') { sparks(fx.parts, e.x, e.y, 7, 3, dir, 2.6, 110); dust(fx.parts, e.x, e.y, 1, 10, STONE, 2); }
      }
      bite(e.id, e.res === 'wood' ? 1 : 2); if (e.res !== 'wood') clash(F(e.id), e.x, e.y);
      if (e.tx !== undefined) { const g = F(e.id); fx.wobble.set(e.ty * G.m.map.n + e.tx, { a: 0, dir: g && g.x > (e.tx + 0.5) * G.m.map.tile ? -1 : 1 }); }
      if (e.res === 'wood' && where(e.x, e.y)[0] > 0.2) leaves(fx.parts, e.x, e.y + 3, 28, 2);   // a few leaves shaken loose
      sfx(e.res === 'wood' ? 'chop' : 'pick', e.x, e.y, 0.8);
      if (isMe(e.id)) { if (e.amount) num(me.x, me.y - 6, `+${e.amount} ${e.res.toUpperCase()}`, e.res === 'wood' ? '#c09a63' : '#cfc9bc'); else if (e.full) toast(`You can't carry more ${e.res}`); bump(e.res === 'wood' ? 'hWood' : 'hStone'); }
      break;
    }
    case 'treeFall': {
      fx.falls.push({ tx: e.tx, ty: e.ty, dir: e.dir, a: 0, landed: false });
      G.terrain.refresh(e.tx, e.ty);
      sfx('creak', e.x, e.y, 0.9);
      if (G.mini) G.terrain.miniTile(G.mini, e.tx, e.ty);
      break;
    }
    case 'rockBreak': {
      fx.crumbles.push(crumbleFx(G.m.map, e.tx, e.ty));
      chips(fx.parts, e.x, e.y, 9, 12, STONE, 0, 7, 75);
      dust(fx.parts, e.x, e.y, 7, 30, ['#c8bfae', '#d8d0c0', '#a39d91'], 5);
      sfx('crumble', e.x, e.y, 1.1);
      G.terrain.refresh(e.tx, e.ty);                    // (its shadow is painted into the ground)
      const [v] = where(e.x, e.y); G.shake = Math.max(G.shake, v * 2);
      if (G.mini) G.terrain.miniTile(G.mini, e.tx, e.ty);
      break;
    }
    case 'regrow': {
      fx.grows.set(e.ty * G.m.map.n + e.tx, 0);
      G.terrain.refresh(e.tx, e.ty);                    // (a tree's forest floor, a tree's or rock's shadow)
      if (where(e.x, e.y)[0] > 0.1) burst(e.x, e.y - 4, 6, e.tile === T.TREE ? ['#5a8634', '#6d9a3e', '#8a9a6c'] : ['#a39d91', '#77716a'], 25, 4);
      if (G.mini) G.terrain.miniTile(G.mini, e.tx, e.ty);
      break;
    }
    case 'build': {
      const big = !!(PIECES[e.kind] && PIECES[e.kind].size);
      if (e.pid) fx.born.set(e.pid, G.time);             // it rises out of the ground (render.js)
      dust(fx.parts, e.x, e.y + (big ? 14 : 7), big ? 14 : 5, big ? 48 : 26, EARTH, big ? 5 : 3); chips(fx.parts, e.x, e.y + (big ? 10 : 4), 4, big ? 8 : 3, isWood(e.kind) ? WOOD : STONE, 0, 7, 45); sfx(e.kind === 'stone' || e.kind === 'quarry' || e.kind === 'armory' ? 'placeStone' : 'place', e.x, e.y, big ? 1 : 0.8);
      if (big && !quiet() && me && e.team === me.team) { if (isMe(e.id)) { const first = !Knows.has(e.kind); Knows.add(e.kind); toast(`${PIECES[e.kind].name} built${first ? '. ' + PIECES[e.kind].blurb : ''}`, 'gold'); } else feed(`${dot(e.team)}${esc(F(e.id).name)} built ${PIECES[e.kind].name === 'Armory' ? 'an' : 'a'} ${PIECES[e.kind].name.toLowerCase()}`); }
      break;
    }
    case 'armoryUp': {
      burst(e.x, e.y - 10, 18, ['#ebc152', '#fff0b0', '#d5dbe5'], 70, 10); sfx('hearthUp', e.x, e.y, 0.8);
      if (!quiet() && me && e.team === me.team) toast(`Armory level ${e.level}: ${RARITY[BUILDINGS.armory.levels[e.level - 1].r].name.toLowerCase()} weapons for everyone`, 'gold');
      break;
    }
    case 'unbuild': { dust(fx.parts, e.x, e.y + 6, 6, 28); chips(fx.parts, e.x, e.y, 6, 6, WOOD); sfx('splinter', e.x, e.y, 0.6); break; }
    case 'income': {                                     // mills and quarries paying out: show it, at the building and on you
      for (const [tx, ty] of e.mended || []) { const TS = G.m.map.tile, x = (tx + 0.5) * TS, y = (ty + 0.5) * TS; if (where(x, y)[0] > 0.05) chips(fx.parts, x, y, 6, 3, e.res === 'wood' ? ['#d8b98a', '#c09a63'] : ['#cfc9bc', '#a39d91'], 0, 7, 60); }   // (and what it mended: a few chips off each)
      if (where(e.x, e.y)[0] > 0.05) {                    // the building at work: a bounce, a ring, sawdust or chips, and what it made
        const col = e.res === 'wood' ? '#c09a63' : '#cfc9bc';
        fx.pulse.set(e.id, 0);
        burst(e.x, e.y - 6, 14, e.res === 'wood' ? ['#d8b98a', '#c09a63', '#8a5a34'] : ['#cfc9bc', '#a39d91', '#77716a'], 55, 10);
        fx.rings.push({ x: e.x, y: e.y + 6, r0: 6, r1: 26, life: 0.45, max: 0.45, col: TEAMS[e.team].light });
        num(e.x, e.y - 30, `+${e.n} ${e.res}`, col);
      }
      if (me && e.team === me.team && me.alive && !quiet()) { num(me.x, me.y + (e.res === 'wood' ? -6 : 3), `+${e.low && e.low.includes(me.id) ? e.n * BUILDINGS.income.more : e.n} ${e.res.toUpperCase()}`, e.res === 'wood' ? '#c09a63' : '#cfc9bc'); bump(e.res === 'wood' ? 'hWood' : 'hStone'); }
      break;
    }
    case 'buildNo': if (isMe(e.id) && e.why) { play('deny', 0.5); if (!(G.ghost && G.ghost.why === e.why)) toast(e.why, 'bad'); } break;   // (it already says so where you're pointing)
    case 'pieceHit': {
      if (e.cause === 'mortar' && me && e.team === me.team && !quiet() && G.time - (G.shelledT ?? -99) > 45) { G.shelledT = G.time; toast('A mortar is shelling your team! It flashes orange on the map', 'bad'); }
      const wood = isWood(e.kind) || e.kind === 'door', by = e.by ? F(e.by) : null;
      if (where(e.x, e.y)[0] > 0.1) {
        const dir = Math.PI + awayFrom(by, e.x, e.y);
        if (e.cause === 'fire') embers(fx.parts, e.x, e.y, 6, 1, FIRE, 12, 30);
        else if (e.kind === 'hearth') { sparks(fx.parts, e.x, e.y, 8, 6, dir, 3, 120, TEAMS[e.team].flame); embers(fx.parts, e.x, e.y, 10, 5, TEAMS[e.team].flame, 12, 46); }
        else { chips(fx.parts, e.x, e.y, 9, 4, wood ? WOOD : STONE, dir, 2.4, 60); if (!wood) sparks(fx.parts, e.x, e.y, 9, 2, dir, 2.4, 110); }
      }
      if (e.cause === 'melee' && by) { bite(e.by, wood || e.kind === 'hearth' ? 1 : 2); if (!wood && e.kind !== 'hearth') clash(by, e.x, e.y); }
      if (e.cause === 'melee') sfx(e.kind === 'hearth' ? 'fireHit' : wood ? 'woodHit' : 'stoneHit', e.x, e.y, e.kind === 'hearth' ? 0.8 : 0.6);
      break;
    }
    case 'pieceBreak': {
      const wood = e.kind === 'wall' || e.kind === 'door';
      if (where(e.x, e.y)[0] > 0.05) {
        const bigger = PIECES[e.kind].size ? 2 : 1;
        chips(fx.parts, e.x, e.y, 9, 18 * bigger, wood ? WOOD : STONE, 0, 7, 95 * Math.sqrt(bigger)); dust(fx.parts, e.x, e.y + 5, 6 * bigger, 34 * bigger, wood ? EARTH : ['#c8bfae', '#a39d91'], 5);
        if (e.kind === 'hearth') { sparks(fx.parts, e.x, e.y, 8, 24, 0, 7, 200, TEAMS[e.team].flame); smoke(fx.parts, e.x, e.y, 10, 14, 8, undefined, 20); motes(fx.parts, e.x, e.y, 20, TEAMS[e.team].flame, 14, 60); }
        else if (bigger > 1) smoke(fx.parts, e.x, e.y, 10, 7, 7, undefined, 24);
      }
      sfx(wood ? 'splinter' : 'crumble', e.x, e.y);
      if (PIECES[e.kind].size) { const [v] = where(e.x, e.y); G.shake = Math.max(G.shake, v * 4); }
      if (quiet() || !me) break;
      if (PIECES[e.kind].size && e.byTeam >= 0) {                // a building down: points for whoever did it
        const by = G.m.teams[e.byTeam], name = PIECES[e.kind].name.toLowerCase();
        if (e.team === me.team) toast(`${by.name} destroyed your ${name} (+${e.points})`, 'bad');
        else if (e.byTeam === me.team) toast(`You destroyed their ${name} +${e.points}`, 'gold');
        else feed(`${dot(e.byTeam)}${esc(by.name)} destroyed ${dot(e.team)}${esc(G.m.teams[e.team].name)}’s ${name}`);
      } else if (e.team === me.team && e.kind !== 'hearth' && where(e.x, e.y)[0] < 0.1) toast(`A ${PIECES[e.kind].name.toLowerCase()} of yours was destroyed`, 'bad');
      break;
    }
    case 'hearthDown': {
      if (quiet()) break;
      play('hearthDown', 0.9);
      const tm = G.m.teams[e.team];
      const by = e.byTeam >= 0 ? G.m.teams[e.byTeam] : null, pts = e.points ? ` +${e.points}` : '';
      if (e.win) break;                                    // the match is over: the win banner says it
      if (me && e.team === me.team) banner('Your Hearth is out!', `${by ? esc(by.name) + pts + '. ' : ''}You come back at the camp until it relights in ${G.m.cfg.match.hearthRelight} s`, 'red', 3.5);
      else if (me && e.byTeam === me.team) { banner(`Hearth destroyed!${pts}`, `${esc(tm.name)} respawn at their camp for a while`, 'gold', 3); bump('teams'); }
      else feed(`${by ? dot(e.byTeam) + esc(by.name) + ' put out ' : ''}${dot(e.team)}${esc(tm.name)}’s Hearth${pts}`);
      break;
    }
    case 'hearthUp': embers(fx.parts, e.x, e.y, 8, 26, TEAMS[e.team].flame, 18, 60); motes(fx.parts, e.x, e.y, 16, TEAMS[e.team].flame, 12, 50); if (!quiet()) { sfx('hearthUp', e.x, e.y, 1, 0.3); if (me && e.team === me.team) toast('Your Hearth is lit again', 'gold'); } break;
    case 'pickup': if (isMe(e.id)) { play('pickup', 0.7); toast('+ ' + itemName(e.item) , e.item.k === 'weapon' && e.item.r >= 2 ? 'gold' : ''); } break;
    case 'chest': burst(e.x, e.y - 4, 10, ['#ebc152', '#fff0b0', '#f0e4cc'], 50, 8); sfx('chest', e.x, e.y, 0.8); if (e.kind === 'big' && isMe(e.id)) lookForCrate(CRATE_FIND.big, e); break;
    case 'coins': if (isMe(e.id)) { play('coins', 0.5); num(me.x, me.y - 8, '+' + e.amount, '#ebc152'); bump('hCoins'); } break;
    case 'shipCall': {
      if (quiet()) break;
      const f = F(e.id);
      play('launch', 0.7);
      if (isMe(e.id)) toast('Your shipment is on its way. Don’t stand under it!', 'gold');
      else feed(`${dot(f.team)}<span style="color:#ebc152">A shipment is coming in</span>`);
      break;
    }
    case 'crateLand': {
      const [v] = where(e.x, e.y);
      G.shake = Math.max(G.shake, v * 4);
      fx.rings.push({ x: e.x, y: e.y, r0: 4, r1: 28, life: 0.45, max: 0.45, col: '#c8b48a' });
      dust(fx.parts, e.x, e.y, 16, 62, EARTH, 6); chips(fx.parts, e.x, e.y, 6, 9, WOOD, 0, 7, 70);
      sfx('land', e.x, e.y, 1, 0.2);
      break;
    }
    case 'crateStart': { const f = F(e.id); sfx('crackle', f.x, f.y); break; }
    case 'crateOpen': {
      burst(e.x, e.y - 4, 16, ['#a87a48', '#ebc152', '#fff0b0'], 70, 8); sfx('crate', e.x, e.y);
      if (isMe(e.id)) lookForCrate(CRATE_FIND.ship, e);
      if (quiet()) break;
      const f = F(e.id), o = F(e.owner);
      if (e.stolen) feed(`${dot(f.team)}${esc(f.name)} stole ${esc(o.name)}’s shipment!`, isMe(e.id) || isMe(e.owner) ? 'me' : '');
      if (e.stolen && isMe(e.owner)) toast('Your shipment was stolen!', 'bad');
      break;
    }
    case 'shipNo': if (isMe(e.id)) { play('deny'); toast(e.why === 'coins' ? `A shipment costs ${shipCost(G.m)} coins` : 'Your shipment is still on its way', 'bad'); } break;
    case 'heal': if (isMe(e.id)) { play('heal'); num(me.x, me.y - 6, '+' + e.amount, '#9bbb55'); } break;
    case 'assist': if (isMe(e.id)) toast(`Assist: ${F(e.of).name}`, 'gold'); break;
    case 'healFull': if (isMe(e.id)) toast('Already at full health'); break;
    case 'noHeal': if (isMe(e.id)) { play('deny'); toast('No heals left: find Herbs or an Elixir', 'bad'); } break;
    case 'swap': if (isMe(e.id)) play('click', 0.6); break;
  }
}

// ---------------- pause, rotate, wiring ----------------
function setPause(on) {
  if (G.state !== 'play') return;
  if (on !== G.paused) play(on ? 'menuOpen' : 'menuBack', 0.7);
  G.paused = on; $('pause').hidden = !on;
  if (on) { closeChat(); const c = leaveEarly(true); $('pLeave').textContent = c ? `Leaving now counts as last place: −${c} XP.` : 'Leaving now earns no XP.'; $('pLeave').hidden = G.m.phase === 'over'; }
  $('pRestart').hidden = !!G.online;                 // online the match runs on for everyone: no restart, and you stand still
  $('pTitle').textContent = G.online ? 'Menu' : 'Paused'; $('pNote').hidden = !G.online;   // (a live match can't be paused, so it doesn't say so: Connor, 27 Dec)
  if (on && G.online && G.play) rest(G.play, send);
  if (on) { $('pHowto').innerHTML = howtoHTML(Input.mode === 'touch' || matchMedia('(pointer: coarse)').matches); $('pHowto').hidden = true; $('pControls').classList.remove('on'); }
}
// Full screen (where the browser allows it; an iPhone doesn't). On a phone it also tries to hold the screen sideways.
const inApp = /HearthenfellApp\//.test(navigator.userAgent);   // the Android app: always full screen already
const fsOk = !inApp && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function toggleFs() {
  try {
    if (isFs()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
    const p = req.call(el, { navigationUI: 'hide' });
    if (p && p.then) p.then(() => { try { const o = screen.orientation; if (o && o.lock && matchMedia('(pointer: coarse)').matches) o.lock('landscape').catch(() => {}); } catch (e) { /* fine */ } }).catch(() => {});
  } catch (e) { /* not allowed here: nothing happens */ }
}
function fsLabels() {
  document.body.classList.toggle('fs-on', isFs());
  $('pFull').textContent = isFs() ? 'Exit full screen' : 'Full screen';
  for (const id of ['fsBtn', 'lobbyFs']) $(id).setAttribute('aria-label', isFs() ? 'Exit full screen' : 'Full screen');
}
// A short buzz on phones that can (Settings: Vibration): hit, a takedown, a fall.
function buzz(ms) { if (!G.late && Settings.buzz !== false && Input.mode === 'touch' && G.state === 'play') try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not on this phone */ } }
// M: everything off, or back the way it was. (The buttons are for one of the two.)
let hushed = null;
function hush() {
  const on = !isMuted() || isMusicOn(), was = on ? null : hushed || [true, true];
  if (on) hushed = [!isMuted(), isMusicOn()];
  setMuted(on || !was[0]); setMusic(!on && was[1]); drawSettings(true);
  if (G.state === 'play') toast(on ? 'Sound and music off' : was[0] && was[1] ? 'Sound and music on' : was[0] ? 'Sound on' : 'Music on');
}
function checkRotate() {
  $('rotate').hidden = !(G.state === 'play' && Input.mode === 'touch' && innerHeight > innerWidth && !G.rotateOk);
}
const canBuild = () => G.state === 'play' && G.me && G.me.alive && !G.me.mech && G.m.phase === 'live' && $('results').hidden && !G.paused;

function boot() {
  Net.lv = myLevel().level; setInterval(() => { Net.lv = myLevel().level; }, 5000);   // (online: your level goes with you, for the bots)
  // chat: offline the line goes into the match with your buttons; online, to the server
  initChat((text, all) => { if (G.state !== 'play') return; if (G.online) send({ t: 'chat', text, all }); else (G.say = G.say || []).push({ text, all }); });
  bindInput($('game'), {
    moveZone: $('moveZone'), stickBase: $('stickBase'), stickKnob: $('stickKnob'), atkBtn: $('tAtk'), atkKnob: $('tAtkKnob'),
    rollBtn: $('tRoll'), swapBtn: $('tSwap'), healBtn: $('tHeal'), shipBtn: $('tShip'), useBtn: $('tUse'), upBtn: $('tUp'), fireBtn: $('tFire'), spellBtn: $('tSpell'), buildBtn: $('tBuild'), holdRing: $('holdRing'), nextBtn: $('tNext'),
  });
  $('tShipIc').src = iconURL('ship');
  Input.onNotReady = () => play('deny', 0.35);
  Input.onNoSpot = kind => { play('deny', 0.5); toast(kind === 'mech' ? mechCheck(G.m, G.me.team, G.me) || 'No room for a Golem here: somewhere open in your territory, away from their Hearths' : kind === 'wall' || kind === 'stone' || kind === 'door' ? 'Nothing to build here: walk closer to your walls' : kind === 'mill' ? 'Walk up to some trees to build a lumber mill' : kind === 'quarry' ? 'Walk up to some rocks to build a quarry' : kind === 'mortar' ? 'No room for a mortar here: walk somewhere open' : 'No room for it here: walk somewhere open in your territory', 'bad'); };
  Input.onBuild = on => { if (on && !canBuild()) { Input.build.on = false; document.body.classList.remove('building'); return; } if (G.state === 'play') play('click', 0.5); };
  Input.onKey = e => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (G.state !== 'play' || !$('results').hidden) return false;
      if (Input.build.on && e.code === 'Escape') { setBuild(false); return true; }
      setPause(!G.paused); return true;
    }
    if (Keys.by[e.code] === 'mute') { hush(); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (G.state === 'title' && !$('menu').hidden && document.activeElement === document.body) { startMatch(); return true; }
      if (G.state === 'play' && !$('results').hidden) { startMatch(); return true; }
      if (G.state === 'play' && !G.paused) { openChat(e.shiftKey); return true; }   // chat: your team (Shift: everyone)
      return false;
    }
    if (Keys.by[e.code] === 'build' && G.state === 'play') { setBuild(!Input.build.on); return true; }
    const digit = e.code === 'Minus' && Input.build.on ? ['', 11] : /^Digit([0-9])$/.exec(e.code);
    if (digit && G.state === 'play' && !G.me.alive) { const b = $('weaponPick').children[+digit[1] - 1]; if (b && !$('respawn').hidden) Input.pickWeapon(b.dataset.w); return true; }   // (down: 1 to 7 pick what you come back with)
    if (digit && G.state === 'play' && G.me.alive) {
      const i = +digit[1] === 11 ? 10 : (+digit[1] + 9) % 10;   // (0 is the tenth, - the eleventh)
      if (Input.build.on) {
        // the piece you already hold: build it (on the locked spot, or where the mouse points); another piece: pick it
        // (its locked spot shows first, so what a key does is always on screen before you press it)
        if (BUILD_MENU[i] === Input.build.piece) Input.build.key = e.repeat ? 'hold' : 'press';
        else if (BUILD_MENU[i]) setBuild(true, BUILD_MENU[i]);
        return true;
      }
      if (i < 2) { if (G.me.slot !== i) Input.press('swap'); return true; }
    }
    return false;
  };
  addEventListener('keydown', e => { if (Keys.by[e.code] === 'board' && G.state === 'play') { e.preventDefault(); if (!G.boardKey) G.boardT = 0; G.boardKey = true; } });
  addEventListener('keyup', e => { if (Keys.by[e.code] === 'board') G.boardKey = false; });
  addEventListener('blur', () => { G.boardKey = false; });
  $('score').addEventListener('click', () => { G.boardTap = !G.boardTap; G.boardT = 0; play('click', 0.5); });
  $('board').addEventListener('click', () => { G.boardTap = false; });
  buildMenu(startMatch);
  // developer mode (the Playtest panel): ?dev=1, or five quick taps on the version number
  setDev(Dev.on);
  // In a browser it says so, on the title and in the lobby; and on a Windows computer, where to get the version with its own graphics (Connor, 28 Dec). Nowhere else: a school Chromebook can't run it.
  if (!inApp && !globalThis.HF_NATIVE) {
    $('ssKind').hidden = false; $('ver').textContent = 'Web version · ' + $('ver').textContent;
    const win = $('getWin'); win.hidden = !/Windows NT/.test(navigator.userAgent); if (ITCH) win.href += '/purchase';   // (from itch.io's own page: straight to buying it, they've just seen the page)
  }
  let verTaps = [];
  $('ver').addEventListener('click', () => {
    const now = performance.now(); verTaps = verTaps.filter(t => now - t < 2500); verTaps.push(now);
    if (verTaps.length >= 5) { verTaps = []; setDev(!Dev.on); toast(Dev.on ? 'Developer mode on: Playtest is in the menu' : 'Developer mode off'); showRoom(); }
  });
  // ---- online rooms ----
  initPartyChat(text => send({ t: 'chat', text }));
  Net.on.chat = msg => partyLine(msg, msg.pid === Net.you);
  Net.on.room = room => {
    // Reconnected too late: the server has forgotten the match and its room, and this is a new, empty room by the same code.
    if (room.phase === 'lobby' && G.state === 'play' && G.online && G.rejoin && G.rejoin.auto && !room.auto) { Net.on.back(); return; }
    G.roomAuto = !!room.auto;
    if (G.rejoin && (G.state !== 'play' || room.phase === 'lobby')) G.rejoin = null;   // (back in the room)
    showRoom(); hubRoom(room.code);
    if (G.state === 'play' && G.online && room.phase === 'lobby' && $('results').hidden) { startTitle(); tell('That match ended while you were away', 'bad'); }
  };
  // A party's leader pressed Play: the matchmaker found a match; everyone in the party goes, and comes back after.
  Net.on.move = msg => { Net.party = msg.party || ''; joinRoom(msg.code, { name: playerName(), look: lookChoices(), team: msg.team, party: msg.party }); };
  const toMyRoom = () => { G.rejoin = null; const p = Net.party; Net.party = ''; leaveRoom(); if (p) joinRoom(p, { name: playerName(), look: lookChoices() }); showRoom(); };
  Net.on.back = () => {
    const p = Net.party, gone = G.state === 'play' && G.online && G.m && G.m.phase !== 'over';
    toMyRoom();
    if (gone) { startTitle(); tell('That match closed while you were away', 'bad'); return; }   // (reconnected too late)
    // sent into a match that had just ended (before you got in): look again, once, rather than leave you in the lobby
    if (!p && G.state === 'title' && G.mmGoAt && performance.now() - G.mmGoAt < 8000) { G.mmGoAt = 0; startMatch(); }
  };
  $('mmCancel').addEventListener('click', () => { cancelFind(); if (G.mmDone) G.mmDone(); });
  Net.on.key = msg => { if (G.rejoin) { G.rejoin = null; toast('Back in the match', 'gold'); } if (G.mmDone) G.mmDone(); G.online = true; $('menu').hidden = true; beginMatch(fromKeyframe(msg.k), msg.you); };
  Net.at = () => (G.online && G.state === 'play' && G.play && G.play.m === G.m && G.m.phase !== 'over' ? G.play.top ?? G.play.t1 : undefined);      // (how far this match has got here: online.js, quietWatch)
  Net.on.delta = d => {
    const m = G.m; if (!G.online || !m || G.state !== 'play') return;
    if (G.play && G.play.m === m) { arrive(G.play, d, performance.now() / 1000); if (!Net.spare && uneven(G.play, performance.now() / 1000)) spareLine(); }
  };
  // A short message: in a match, a toast; in the lobby (where the match's toasts are hidden), a line at the bottom.
  const tell = (text, kind) => {
    if (G.state === 'play') { toast(text, kind); return; }
    const el = $('lobbyMsg'); el.textContent = text; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(tell.t); tell.t = setTimeout(() => { el.hidden = true; }, 4000);
    const fm = $('netMsg'); if (fm) fm.textContent = text;
  };
  Net.on.note = text => tell(text, 'bad');
  // Notices from friends: an invite to play, or a friend request. A banner at the top of the lobby with its buttons;
  // during a match only a short message, and the banner waits until you're back in the lobby. One at a time.
  G.notes = [];
  const seenReq = new Set();
  const showNote = () => {
    const box = $('inviteBox'), n = G.notes[0];
    if (!n || G.state === 'play') { box.hidden = true; return; }
    $('inviteText').innerHTML = n.html; $('inviteJoin').textContent = n.yesLabel; $('inviteNo').textContent = n.noLabel;
    box.hidden = false;
  };
  G.showNote = showNote;
  const note = n => {
    if (G.notes.some(o => o.key === n.key)) return;
    G.notes.push(n); play('streak', 0.6);
    if (G.state === 'play') toast(n.inMatch, 'gold');
    showNote();
  };
  Acct.on.invite = (from, code) => note({ key: 'inv' + from, html: `<b>${esc(from)}</b> invites you to play`, inMatch: `${from} invites you to play: answer in the lobby`, yesLabel: 'Join', noLabel: 'Not now',
    yes: () => joinRoom(code, { name: playerName(), look: lookChoices() }) });
  const friendsChanged = () => {
    const inc = (Acct.data && Acct.data.incoming) || [];
    for (const name of inc) if (!seenReq.has(name)) {
      seenReq.add(name);
      note({ key: 'req' + name, html: `<b>${esc(name)}</b> wants to be your friend`, inMatch: `${name} wants to be your friend`, yesLabel: 'Accept', noLabel: 'No',
        yes: () => answerFriend(name, true), no: () => answerFriend(name, false) });
    }
    G.notes = G.notes.filter(n => !n.key.startsWith('req') || inc.includes(n.key.slice(3)));   // answered elsewhere: gone
    showNote();
    const b = document.querySelector('[data-panel="friends"]');
    if (b) { b.dataset.count = inc.length || ''; b.classList.toggle('has-count', inc.length > 0); }
  };
  Acct.on.friends = friendsChanged;
  Acct.on.note = text => tell(text);
  $('inviteJoin').addEventListener('click', () => { const n = G.notes.shift(); if (n && n.yes) n.yes(); showNote(); });
  $('inviteNo').addEventListener('click', () => { const n = G.notes.shift(); if (n && n.no) n.no(); showNote(); });
  // A dropped connection: back into the same room (in a match, the same seat), a try every 2 s for about
  // 14 s (the server keeps an empty room's match for 15), before giving up.
  Net.on.closed = had => {
    const R = G.rejoin, inMatch = G.online && G.state === 'play' && G.m && G.m.phase !== 'over';
    const inLobby = G.state === 'title';
    if ((inMatch || inLobby) && (had || R) && (!R || R.n < 8)) {
      const r = G.rejoin = R || { code: Net.lastCode, party: Net.party, team: inMatch && G.me ? G.me.team : undefined, back: inMatch && G.me ? G.me.id : undefined, auto: G.roomAuto, n: 0 };
      if (r.code) {
        if (!r.n) { if (inMatch) toast('Connection lost. Reconnecting…', 'bad'); else tell('Connection lost. Reconnecting…', 'bad'); }
        r.n++;
        setTimeout(() => { if (G.rejoin === r) joinRoom(r.code, { name: playerName(), look: lookChoices(), team: r.team, back: r.back, party: r.party || undefined }); }, r.n === 1 ? 300 : 2000);
        return;
      }
    }
    G.rejoin = null;
    if (G.online && G.state === 'play' && !(G.m && G.m.phase === 'over')) startTitle();
    showRoom(); hubRoom(''); if (had || R) tell('Lost the connection to the room', 'bad');   // (in the lobby: the match's own messages are hidden there)
  };
  carryIn(); initAccount({ look: lookChoices, tell }); autoJoin(); initPerf();
  initLobby(Settings, saveSettings); if (giveCrates().length) saveRecords(); initCrates(); document.addEventListener('cloud', e => { if (e.detail === 'new') showRecords(); });
  $('howto').innerHTML = howtoHTML(matchMedia('(pointer: coarse)').matches);
  $('pauseBtn').addEventListener('click', () => setPause(true));
  $('pResume').addEventListener('click', () => setPause(false));
  $('pSettings').addEventListener('click', () => openSettings()); document.addEventListener('opensettings', () => openSettings());
  const W = globalThis.HF_NATIVE && globalThis.HF_NATIVE.full ? globalThis.HF_NATIVE : null, X = V.gfx, fps = () => { document.body.classList.toggle('noperf', !fpsMode()); G.perfLine = ''; };
  if (X) { const g = Settings.gfx || {}; X.auto = g.auto !== false; X.set(g.n ?? 3); X.tuned = () => { Settings.gfx = { n: X.level(), auto: true }; saveSettings(); drawSettings(true); }; V.noFlash = Settings.flash === false; }
  if (W && Settings.cap) W.cap(Settings.cap); if (W && Settings.window) W.full(false);
  initSettings({ fps, guide: () => showRoom(), look: startOver, playtest: plainRules, closed: () => { V.noFlash = Settings.flash === false; },
    gfx: X ? { steps: X.steps, level: X.level, set: n => { X.auto = false; X.set(n); Settings.gfx = { n, auto: false }; saveSettings(); }, auto: () => X.auto, setAuto: on => { X.auto = on; if (on) X.again(); Settings.gfx = { n: X.level(), auto: on }; saveSettings(); } } : null,
    window: W ? { isFull: W.isFull, full: on => { W.full(on); Settings.window = !on; saveSettings(); }, cap: () => Settings.cap || 0, setCap: n => { Settings.cap = n; W.cap(n); saveSettings(); } } : null,
    fullBtn: !W && fsOk && !ITCH ? toggleFs : null });
  fps();
  document.body.classList.toggle('fs-ok', fsOk && !ITCH);   // (the itch.io version is always full screen: no buttons for it)
  for (const id of ['fsBtn', 'lobbyFs', 'pFull']) $(id).addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', fsLabels); document.addEventListener('webkitfullscreenchange', fsLabels);
  fsLabels();
  $('pControls').addEventListener('click', () => { const h = $('pHowto'); h.hidden = !h.hidden; $('pControls').classList.toggle('on', !h.hidden); });
  $('rAll').addEventListener('click', () => { const t = $('rTeams'); t.hidden = !t.hidden; $('rAll').classList.toggle('on', !t.hidden); });
  $('pRestart').addEventListener('click', () => { if (G.online) return; leaveEarly(); startMatch(); });
  $('pMenu').addEventListener('click', () => dip(() => { const lost = leaveEarly(); if (G.online) { if (G.rejoin || (Net.room && Net.room.auto)) toMyRoom(); else send({ t: 'out' }); G.online = false; } startTitle(); if (lost) tell(`You left early, which counts as last place: −${lost} XP`, 'bad'); }));   // (a matchmaker's match: back to your own lobby and party)
  $('rAgain').addEventListener('click', startMatch);
  $('rMenu').addEventListener('click', () => dip(() => { G.online = false; startTitle(); }));
  $('slot0').addEventListener('click', () => { if (G.me && G.me.slot !== 0) Input.press('swap'); });
  $('slot1').addEventListener('click', () => { if (G.me && G.me.slot !== 1) Input.press('swap'); });
  $('itHerb').addEventListener('click', () => Input.press('heal', 'herb'));
  $('itElixir').addEventListener('click', () => Input.press('heal', 'elixir'));
  $('itFire').addEventListener('click', () => Input.press('fire'));
  $('itSpell').addEventListener('click', () => Input.press('cast', 'click'));
  $('itShip').addEventListener('click', () => Input.press('call'));
  $('itBuild').addEventListener('click', () => setBuild(!Input.build.on));
  $('buildDone').addEventListener('click', () => setBuild(false));
  $('rotateAnyway').addEventListener('click', () => { G.rotateOk = true; checkRotate(); });
  addEventListener('resize', () => { V.resize(); checkRotate(); sizeHud(); });
  sizeHud();
  addEventListener('pointerdown', unlockAudio, { once: true });
  addEventListener('keydown', unlockAudio, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !G.paused && $('results').hidden) setPause(true); });
  // The Android app: its Back button asks here first (true: handled: the chat closes, a match pauses or resumes, a
  // panel closes, the results go back to the lobby; false: the app steps aside), and it pauses when you leave the app.
  window.hfBack = () => {
    if (closeAccount()) return true;
    if (closeSettings()) return true;
    if (!$('chatBox').hidden) { closeChat(); return true; }
    if (!$('results').hidden) { $('rMenu').click(); return true; }
    if (G.state === 'play') { setPause(!G.paused); return true; }
    if ($('partyChat').contains(document.activeElement)) { document.activeElement.blur(); return true; }
    if (!$('lobbyPanel').hidden) { $('panelClose').click(); return true; }
    return false;
  };
  // a phone turned upright mid-match: pause (the page asks to turn it back)
  const upright = matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 700px)');
  upright.addEventListener('change', () => { if (upright.matches && window.hfPause) window.hfPause(); });
  window.hfPause = () => { if (G.state === 'play' && !G.paused && $('results').hidden) setPause(true); };
  startTitle();
  pointers(); $('quitBtn').addEventListener('click', () => toApp('quit'));
  const full = keepFull({ live: () => !!G.online, playing: () => G.state === 'play' && $('results').hidden, pause: () => setPause(true), resume: () => setPause(false), starting: () => document.body.classList.contains('starting') });   // (the itch.io version: full screen only)
  showStart(null, () => { if (full) full.look(); firstAccount(); }, cameBack);        // InspiraPixel, the title, "tap to start" (once, on opening)
  document.documentElement.classList.remove('early');   // (dark till here: style.css)
  // The Windows app got a newer game, or the internet's back: the page loads again when you're on the title, or in the lobby with nothing
  // open and nobody waiting for you. (With no server, Friends and the account box only say so: those may be open.)
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  news({
    free: () => starting() || (G.state === 'title' && !$('menu').hidden && !dipping() && !inRoom() && !Net.ws && !G.rejoin && !finding() && !typing() && ['mmBox', 'crateBox', 'inviteBox', 'results'].every(id => $(id).hidden) &&
      ($('account').hidden || Net.ok === false) && ($('lobbyPanel').hidden || (Net.ok === false && $('lobbyPanel').dataset.open === 'friends'))),
    place: startPlace, offline: () => Net.ok === false, answers: serverAnswers, away: fn => (starting() ? fn() : dip(() => { fn(); document.body.style.visibility = 'hidden'; })),   // (dark till the new page is there)
  });
  if (cameBack && cameBack.at === 'lobby') setTimeout(() => tell(cameBack.why === 'online' ? 'You’re back online' : cameBack.was === ARENA_VERSION ? 'The game was updated' : `Updated to version ${ARENA_VERSION}`), 700);
  uiSounds(); requestAnimationFrame(frame);
  G.art = { bodyFrames, lookFrom, drawFolk, BIG: ARMS_LIST, weaponURL, iconURL };   // tests: draw any look
  G.toScreen = (x, y) => ({ x: ((x - G.cam.x) * V.scale) / V.dpr, y: ((y - G.cam.y) * V.scale) / V.dpr });   // tests: where a map point is on screen
  G.hurtMe = n => hurt(G.m, G.me, n, null, 'test');   // tests: lets the browser check die on purpose
  G.feed = feed; G.toast = toast;                     // tests: fill the kill feed and the messages
  G.soundTest = SOUND_TEST; G.uiSaid = UiSaid;                           // tests: the recorded sounds
  G.view = V; G.pace = Pace; G.perf = Perf;           // tests: the canvases, the frame pacing, the breakdown
  window.ARENA = G; window.HF_BIRDS = Birds; G.input = Input; G.net = Net; G.looksKept = looksKept; G.mechsKept = mechsKept;   // for tests and tinkering in the browser console
}
const away = goHome(carryOut);                          // (the file on itch.io: on to olympushunt.com, if it answers)
if (away) away.then(gone => { if (!gone) boot(); }); else boot();
