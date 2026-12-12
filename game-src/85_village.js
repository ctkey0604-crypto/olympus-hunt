/* ============================== VILLAGE ================================== */
// The village of Akros and the Temple of the Gods inside it. The Forge, the Tavern, Melita's Market and your home
// are rooms you walk into (85_rooms.js); Kleon hands out the hunts in the square, with his notice board beside him.
const VILLAGE_W = 52, VILLAGE_H = 34, VILLAGE_MID = 26;              // the street runs up the middle of this column
const BUILDINGS = [
  { id: 'temple', name: 'Temple of the Gods', kind: 'temple', x: 20.5, y: 3, w: 12, h: 5, goes: 'temple' },   // centred on the path, the fountain and the gate
  { id: 'forge',  name: 'The Forge',            kind: 'forge',  x: 12, y: 4, w: 7,  h: 5, goes: 'forge' },
  { id: 'coliseum', name: 'The Coliseum',       kind: 'coliseum', x: 4, y: 11, w: 13, h: 8, goes: 'coliseum' },
  { id: 'tavern', name: 'The Tavern',           kind: 'tavern', x: 37, y: 8, w: 7,  h: 5, goes: 'tavern' },
  { id: 'market', name: 'Melita’s Market',      kind: 'market', x: 12, y: 24, w: 6, h: 4, goes: 'market' },
  { id: 'home',   name: 'Your Home',            kind: 'home',   x: 38, y: 22, w: 6, h: 4, goes: 'home' },
];
const VILLAGE_PROPS = [
  ['fountain', 26, 18], ['board', 31, 16], ['stall', 22.5, 26], ['stall', 35, 22], ['crate', 21, 26], ['amphora', 24, 26], ['amphora', 37, 22], ['crate', 33.6, 22], ['cart', 20, 28],   // the stalls stand on the grass beside the roads, facing them
  ['rosebush', 45, 11], ['rosebush', 36, 13], ['rosebush', 45, 24],
  ['olive', 5, 5], ['tree', 8, 7], ['olive', 3, 8], ['pine', 7, 4], ['olive', 35, 5], ['tree', 41, 5], ['pine', 46, 7], ['olive', 47, 13], ['tree', 34, 10],
  ['olive', 47, 18], ['pine', 46, 21], ['olive', 5, 25], ['tree', 8, 28], ['pine', 4, 29], ['olive', 11, 30], ['olive', 17, 30], ['tree', 21, 12], ['olive', 31, 12],
  ['olive', 32, 29], ['pine', 37, 28], ['tree', 41, 30], ['olive', 47, 27], ['rock', 39, 19], ['stump', 43, 17], ['rock', 28, 28],
];
const NPCS = [
  { id: 'herald', name: 'Kleon the Herald', sprite: 'herald', tx: 33, ty: 17, opens: 'quests' },
  { id: 'oracle', name: 'The Oracle',       sprite: 'oracle', tx: 28, ty: 13 },
];
const PANEL_INFO = {
  quests:  { title: 'Quests' },
  market:  { title: 'Melita’s Market' },
  armory:  { title: 'The Forge' },
  stash:   { title: 'Your Chest' },
  tavern:  { title: 'The Tavern' },
  options: { title: 'Options' },
  shrine:  { title: 'Hestia’s Hearth' },
  oracle:  { title: 'The Oracle' },
  arena:   { title: 'The Coliseum' },
  pvpboard: { title: 'Leaderboards' },
};
// Rank progress. A rank is done when every god (side gods too) and every Titan has been hunted on it.
const rankDone = (r, save = G.save) => [...ALL_GOD_QUESTS, ...TITANS.map(t => t.quest)].every(id => save.cleared[rid(id, r)]);
const allGodsDone = (r, save = G.save) => ALL_GOD_QUESTS.every(id => save.cleared[rid(id, r)]);
// The rank the herald is waiting to open (shown as a ! over his head), or 0.
function rankReady(save = G.save) { return save && save.rank < RANKS.length - 1 && rankDone(save.rank, save) ? save.rank + 1 : 0; }
// Everything hunted on the last rank: Kleon has a word for you (the end of the Olympus Saga; the North comes after it).
// God Rank done: Typhon climbs out from under Etna, and Kleon has to tell you. Typhon down: Kleon's last word.
function typhonReady(save = G.save) { return !!save && save.rank === RANKS.length - 1 && rankDone(save.rank, save) && !save.cleared[TYPHON_Q] && !save.typhonTold; }
function finaleReady(save = G.save) { return !!save && !!save.cleared[TYPHON_Q] && !save.finale; }
// Typhon's statue stands in the Titans' hall once his hunt is open: stone until he falls, then amethyst.
function typhonShown(save = G.save) { return !!save && (!!save.cleared[TYPHON_Q] || save.typhonTold || (save.rank === RANKS.length - 1 && rankDone(save.rank, save))); }
const heraldNews = () => !!(rankReady() || typhonReady() || finaleReady());
function finishSaga() {
  const s = G.save; if (s.finale) return;
  s.finale = true; persist(true);
  banner('The Olympus Saga is complete', 'Thank you for playing', true); Sound.play('blessing'); CG.happy(); Music.play('credits');
}
function unlockRank(r) {
  const s = G.save; if (s.rank >= r) return;
  s.rank = r; G.boardRank = r; G.forgeRank = r; persist(true);
  banner(`${RANKS[r].name} unlocked`, r === 1 ? 'Every hunt starts over, harder' : 'The gods stop holding back', true);
  Sound.play('blessing'); CG.happy();
}
function npcLines(n) {
  const s = G.save, c = s.cleared;
  switch (n.id) {
    case 'herald': {
      const ready = rankReady();
      if (ready === 1) return ['Sit down a moment.', 'You’ve beaten every god on Olympus and every Titan under it. Word got around, and not the good kind.',
        'The gods are back, and they’re angry. Faster, meaner, hitting harder. Their beasts too.', 'High Rank is open. Every hunt on the board starts over, and none of it will go easy.'];
      if (ready === 2) return ['You did it again. Every god and every Titan, even the angry ones.', 'There’s one thing left. Until now the gods held back. Not anymore.',
        'God Rank is open. Good luck. I mean that.'];
      if (typhonReady()) return ['Every god and every Titan, on every rank. Even God Rank. I thought that was the end of it.',
        'Then Mount Etna split open. Zeus buried Typhon under it once, the father of every monster you’ve ever hunted.',
        'He’s out. A hundred serpent heads, wings like a storm, and he throws the mountain itself.', 'His hunt is on the board. This is the last one. Go finish it.'];
      if (finaleReady()) return ['You slew Typhon. The father of monsters, gone for good.', 'Every god, every Titan, and the father of monsters himself. Nobody has ever hunted like you.',
        'Congratulations. You finished the Olympus Saga. Thank you for playing.', 'The board still has work and the forge still has fire, whenever you want them.',
        'One more thing. Etna hasn’t gone quiet: monsters keep crawling out of the fire. The Endless Hunt is on the board. See how deep you can go.'];
      if (s.cleared[TYPHON_Q]) return [s.endless && s.endless.best ? `They’re still singing about how you slew Typhon. Your deepest run into Etna reached wave ${s.endless.best}. Think you can beat it?` : 'They’re still singing about how you slew Typhon. And Etna keeps spitting out monsters: the Endless Hunt is on the board.',
        ...(northOpen(s) ? [s.cleared[FENRIR_Q] ? 'And now they say you put down a wolf the size of a hill up north. I’d believe it.' : 'Sigrun’s longship is still down at the harbor, if the North is calling you.'] : [])];
      if (s.typhonTold) return ['Typhon’s hunt is on the board. The last one. Go finish it.'];
      if (s.finale) return ['You’ve hunted everything there is, on every rank. More is coming. Until then, the board still has work.'];
      if (!c.road_bandits) return ['You’re new here? Good. Bandits are robbing travelers on the Delphi road.', 'Pick a hunt from the board and I’ll send you out.'];
      if (s.rank === 0 && allGodsDone(0) && !s.stairs) return ['Every god on Olympus, beaten. The priests say the temple floor shook last night.', 'Something under it wants out. Go and see.'];
      if (s.rank === 0 && s.stairs && !rankDone(0)) return ['The Titans. I never thought I’d post their names on this board.', 'Their hunts are up. Be careful down there.'];
      if (s.rank > 0) return [`${RANKS[s.rank].name} work’s on the board. Everything out there hits harder now.`];
      if (c.zeus_hunt) {                                 // the twelve are down, but the temple waits on every god
        const left = ALL_GOD_QUESTS.filter(id => !c[id]).map(id => godName(QUEST_BY_ID[id].boss));
        if (left.length) return ['You’ve hunted all twelve gods of Olympus. The priests say the temple won’t settle until ' + (left.length > 1 ? left.slice(0, -1).join(', ') + ' and ' + left[left.length - 1] : left[0]) + (left.length > 1 ? ' are' : ' is') + ' hunted too.'];
        return ['You’ve hunted every god there is. The board still has work if you want parts.'];
      }
      return ['Work’s on the board. Pick a hunt and I’ll send you out.'];
    }
    case 'smith': return [Object.keys(s.inv).length ? 'Let’s see what you dragged home. Parts and drachmae, and I’ll make you something worth swinging.' : 'Bring me monster parts and drachmae and I’ll forge you something better than that bronze stick.'];
    case 'keeper': return [s.meal && MEALS[s.meal] ? `That ${mealName(s.meal)} will see you through your next hunt. Come back hungry after it.` : 'Sit anywhere, or order here. A good meal keeps you on your feet out there.'];
    case 'merchant': return ['Potions for the road, brewed this morning. And parts from any hunt you’ve cleared, if you’d rather not go back for them.', 'Got parts you don’t need? I’ll buy those too.'];
    case 'arena': {
      if (!netOn()) return ['Welcome to the Coliseum. Nobody fights here alone.', 'You can’t fight another player until you’re in a room with them. Talk to the Oracle in the square to host a room or join one, then come back.', 'The practice room is free any time, if you want to try out your gear.'];
      if (NET.room.members.length < 2) return ['You have a room, but nobody in it to fight.', 'You need at least two players. Share your room code or find another room at the Oracle, then come back.'];
      return ['Your room is here and the sand is raked.', 'Pick your fight. The gear rank you choose is the limit: anything stronger comes off first.'];
    }
    case 'oracle': {
      if (oracleOnline()) return ['I see other players, far away across the world. I can bring you together.', 'Host a hunting party, or join one.'];
      if (Store.api && !G.oracleHints && navigator.onLine === false) return ['The threads between players are cut. Check your connection, then ask me again.'];
      G.oracleHints = false;
      const unfound = QUESTS.filter(qd => isUnlocked(qd) && !s.chests[qd.id]);
      if (!unfound.length) return [QUESTS.every(qd => s.chests[qd.id]) ? 'Every hidden cache I can see has been opened. You have sharp eyes.' : 'I see no unopened caches on the paths you can walk. Unlock new hunts and ask me again.'];
      const pick = unfound[G.oracleIdx++ % unfound.length], A = ARENAS[pick.arena];
      return ['Every hunting ground hides a cache. Walk into the right wall and it gives way.', A.secret.hint || nookHint(A.name, A.theme, A.secret)];
    }
  }
  return northLines(n) || ['…'];                                // Sigrun, Brokk and Åsa (85_vindheim.js)
}
function godName(id) { return (BOSSES[id] || {}).name || id; }
// Under the temple: eight Titans along the walls and the gate their hunts start from.
function buildHall() {
  const props = [];
  TITANS.forEach((t, i) => { const left = i < 4, o = mkObstacle('tstatue', left ? 9.5 : 29.5, 7.6 + (i % 4) * 4.1, t.id); props.push(o); });
  const ty = typhonShown();
  if (ty) { const o = mkObstacle('tstatue', 19.5, 13.4, 'typhon'); o.box = { x: o.x - 18, y: o.y - 6, w: 36, h: 12 }; props.push(o); }   // in the middle of the eight, twice their size
  [[5, 6], [34, 6], [5, 14], [34, 14], [5, 21], [34, 21]].forEach(([tx, ty]) => props.push(mkObstacle('brazier', tx, ty)));
  [[14, 9], [25, 9], [14, 18], [25, 18]].forEach(([tx, ty]) => { const o = mkObstacle('column', tx, ty); o.variant = 'dark'; props.push(o); });
  const layers = genLayers('titanhall', null, { seed: 'hall' }), gx = tc(20) - 8;
  paintTartarusGate(layers.ground.getContext('2d'), mulberry(hashStr('tgate')), gx - 24, gx + 24, IPX.maxY, WORLD_H);
  const spots = [{ id: 'upstairs', name: 'the stairs', kind: 'stairs', goes: 'temple', x: tc(20) - 8, y: IPX.minY + 10 },
                 { id: 'tgate', name: 'the Gate of Tartarus', kind: 'tgate', opens: 'quests', x: gx, y: IPX.maxY - 4 }];
  for (const o of props) if (o.kind === 'tstatue') spots.push({ id: 'statue_' + o.variant, name: 'the statue', kind: 'statue', god: o.variant, x: o.x, y: o.y + 10 });
  return { id: 'hall', name: 'Hall of the Titans', theme: 'titanhall', night: true, typhon: ty, world: makeWorld(props.map(o => o.box)),
           ground: layers.ground, buildings: [], props, npcs: [], spots, parts: [], fx: [], texts: [], player: null, target: null, smokeT: 0 };
}
function buildVillage() {
  const buildings = BUILDINGS.map(b => ({ ...b, box: { x: b.x * TILE, y: b.y * TILE, w: b.w * TILE, h: b.h * TILE } }));
  const props = VILLAGE_PROPS.map(([k, tx, ty, v]) => mkObstacle(k, tx, ty, v));
  const gate = { x: VILLAGE_MID - 1, y: VILLAGE_H - 3, w: 3 }, layers = genLayers('village', null, { gate, gateRoad: true });   // gate.clean, gate.at: for the doors opening
  const npcs = NPCS.map(n => ({ ...n, x: tc(n.tx), y: tc(n.ty), r: 4, flip: n.tx > VILLAGE_MID, walkT: 0, moving: false, talkT: 0 }));
  const spots = [];
  for (const b of buildings) {
    spots.push({ id: b.id + '_door', name: /^(The |Your |\S+’s )/.test(b.name) ? b.name : 'the ' + b.name, kind: 'door', goes: b.goes, ...doorAt(b) });
  }
  return { id: 'village', name: 'Akros', theme: 'village', world: makeWorld([...buildings.map(b => b.box), ...props.filter(o => o.kind !== 'gatedoors').map(o => o.box), { x: (VILLAGE_MID - 1) * TILE, y: IPX.maxY - 6, w: 3 * TILE, h: 6 }]),
           ground: layers.ground, gate, gateK: 0, buildings, props, npcs, spots, parts: [], fx: [], texts: [], player: null, target: null, smokeT: 0 };
}
// Inside the temple: the twelve gods along the back wall, the side-hunt gods along the walls, Hestia's hearth in the middle.
function buildTemple() {
  const props = [];
  GODS.forEach((g, i) => { const o = mkObstacle('statue', 4.6 + i * 2.8, 4.4, g.id); o.trophy = true; props.push(o); });
  [[5, 9.5], [5, 13.5], [5, 17.5], [35, 9.5], [35, 13.5]].forEach(([tx, ty], i) => { const o = mkObstacle('statue', tx, ty, SIDE_GODS[i].id); o.trophy = true; props.push(o); });
  [[10, 9], [30, 9], [10, 18], [30, 18]].forEach(([tx, ty]) => props.push(mkObstacle('column', tx, ty)));
  props.push(mkObstacle('hearth', 20, 13));
  [[14.5, 20], [25.5, 20]].forEach(([tx, ty]) => props.push(mkObstacle('brazier', tx, ty)));
  // Everything in here lines up on the doorway: carpet, hearth, braziers, stairway, columns and statues.
  const layers = genLayers('hall', null, { gate: { x: 19, y: 23, w: 3 }, seed: 'temple', axis: tc(20) });
  const spots = [];
  // The stairway down to the Titans, behind Hestia's hearth. Only there once it has opened.
  const boxes = props.map(o => o.box);
  if (G.save && G.save.stairs) { boxes.push({ x: STAIRS.x, y: STAIRS.y, w: STAIRS.w, h: STAIRS.h - 4 }); spots.push({ id: 'downstairs', name: 'the stairs', kind: 'stairs', goes: 'hall', x: STAIRS.x + STAIRS.w / 2, y: STAIRS.y + STAIRS.h + 4 }); }
  for (const o of props) {
    if (o.kind === 'statue') spots.push({ id: 'statue_' + o.variant, name: 'the statue', kind: 'statue', god: o.variant, x: o.x, y: o.y + 10 });
    if (o.kind === 'hearth') spots.push({ id: 'hearth', name: 'Hestia’s hearth', kind: 'hearth', opens: 'shrine', x: o.x, y: o.y + 9 });
  }
  return { id: 'temple', name: 'Temple of the Gods', theme: 'hall', world: makeWorld(boxes, [{ x: 19, y: 23, w: 3, h: 2 }]), stairsOpen: !!(G.save && G.save.stairs),
           ground: layers.ground, buildings: [], props, npcs: [], spots, parts: [], fx: [], texts: [], player: null, target: null, smokeT: 0 };
}
const STAIRS = { x: 19 * 16, y: 7 * 16, w: 48, h: 30 };   // centred on the doorway, like the carpet
// The Gate of Tartarus, set into the hall's south wall like Akros' gate: the wall's cut ends on both sides, black stone
// steps going down into the dark, and heavy bronze doors shut across the top of them, with Tartarus' light at the seam.
function paintTartarusGate(x, R, x0, x1, yTop, yBot) {
  const dot = (px, py, col, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(px | 0, py | 0, w, h); }, len = yBot - yTop;
  for (let i = 0; i < len; i++) { const k = i / len, v = Math.round(58 * (1 - k) + 6); dot(x0, yTop + i, `rgb(${v},${Math.round(v * .86)},${Math.round(v * 1.12)})`, x1 - x0, 1); }
  for (let py = yTop + 12; py < yBot; py += 6) { const k = (py - yTop) / len; dot(x0 + 3, py, `rgba(120,100,150,${.35 * (1 - k)})`, x1 - x0 - 6, 1); dot(x0 + 3, py + 1, 'rgba(0,0,0,.5)', x1 - x0 - 6, 1); }   // step edges
  for (let i = 0; i < 26; i++) { const k = R(); dot(x0 + 4 + R() * (x1 - x0 - 8), yTop + 14 + k * (len - 16), `rgba(180,140,255,${.15 + k * .3})`); }   // the glow from below
  dot(x0 + 3, yBot - 10, 'rgba(140,90,220,.18)', x1 - x0 - 6, 10);
  for (const [fx, lit] of [[x0, true], [x1 - 3, false]]) { dot(fx, yTop, lit ? '#56525e' : '#1e1c22', 3, len); for (let py = yTop + 3; py < yBot; py += 7) dot(fx, py, lit ? '#3a3640' : '#141218', 3, 1); dot(lit ? fx + 3 : fx - 1, yTop, '#0a090c', 1, len); }
  dot(x0 + 3, yTop, '#a8842a', x1 - x0 - 6, 1);                                       // a bronze threshold
  const by = yTop + 3, w = x1 - x0 - 6;                                               // the doors, shut
  dot(x0 + 3, by + 8, 'rgba(0,0,0,.45)', w, 3);
  dot(x0 + 3, by - 1, '#0a090c', w, 10); dot(x0 + 4, by, '#4a3a24', w - 2, 8); dot(x0 + 4, by, '#7a5a2a', w - 2, 1); dot(x0 + 4, by + 7, '#2e2416', w - 2, 1);
  for (let px = x0 + 9; px < x1 - 6; px += 6) dot(px, by + 1, '#3a2e1c', 1, 6);
  const mid = Math.round((x0 + x1) / 2); dot(mid - 1, by - 1, '#0a090c', 2, 10); dot(mid - 1, by + 1, '#8a5ad8', 2, 6); dot(mid - 1, by + 3, '#b48cff', 2, 2);   // the seam, lit from below
  for (const px of [x0 + 8, x0 + 16, x1 - 10, x1 - 18]) { dot(px, by + 3, '#140d0b', 2, 2); dot(px, by + 3, '#e9c04f'); }
}
// Where a building's door is, out in the square.
function doorAt(b) { return { x: b.kind === 'temple' ? (b.x + b.w / 2) * TILE : tc(b.x + Math.floor(b.w / 2)), y: (b.y + b.h) * TILE + 6 }; }
function enterPlace(id, from) {
  anHit('play'); document.body.classList.remove('voyaging');   // (the voyage north hides the town HUD, 85_vindheim.js)
  // a brand-new hunter starts on the road outside the gate, where the controls are taught
  if (id === 'village' && G.save.tut === TUT.ROAD) { if (Settings.data.tips !== false) { startPrologue(); return; } G.save.tut = TUT.TALK; }
  const room = ROOMS[id];
  setWorldSize(room ? room.wt : id === 'village' ? VILLAGE_W : id === 'vindheim' ? VIND_W : 40, room ? room.ht : id === 'village' ? VILLAGE_H : id === 'vindheim' ? VIND_H : 26);
  // the temple is rebuilt when the stairway has opened since it was last built
  if (id === 'temple' && PLACES.temple && PLACES.temple.stairsOpen !== !!G.save.stairs) delete PLACES.temple;
  if (id === 'hall' && PLACES.hall && PLACES.hall.typhon !== typhonShown()) delete PLACES.hall;   // and the hall, once Typhon's statue goes up
  if (!PLACES[id]) PLACES[id] = id === 'temple' ? buildTemple() : id === 'hall' ? buildHall() : id === 'vindheim' ? buildVindheim() : room ? buildRoom(id) : buildVillage();
  V = PLACES[id]; sc = V; q = null; V.parts = []; V.fx = []; V.texts = []; V.eat = null; V.seat = null;
  const town = id === 'vindheim' || (room && room.north) ? 'vindheim' : 'akros'; if (G.save.town !== town) { G.save.town = town; persist(); }   // where Continue brings you back (85_vindheim.js)
  if (id === 'village') northAkros(V);                         // Sigrun at the gate, and the harbor road (85_vindheim.js)
  Music.play(V.music || (id === 'village' ? 'akros' : id));
  const p = makePlayer(), outOf = id === 'village' && BUILDINGS.find(b => b.goes === from);
  if (id === 'vindheim') vindheimArrive(p, from);
  else if (id === 'hall') { p.x = tc(20) - 8; p.y = IPX.minY + 24; p.face = Math.PI / 2; }
  else if (id === 'temple' && from === 'hall') { p.x = STAIRS.x + STAIRS.w / 2; p.y = STAIRS.y + STAIRS.h + 10; p.face = Math.PI / 2; }
  else if (id === 'temple' || room) { p.x = room ? WORLD_W / 2 : tc(20); p.y = IPX.maxY - 14; p.face = -Math.PI / 2; }
  else if (from === 'gate' || from === 'road') { p.x = tc(VILLAGE_MID); p.y = IPX.maxY - 14; p.face = -Math.PI / 2; }
  else if (outOf) { const d = doorAt(outOf); p.x = d.x; p.y = d.y + 8; p.face = Math.PI / 2; }      // stepping out of a door
  else { p.x = tc(VILLAGE_MID); p.y = tc(22); }
  V.player = p;
  G.cam.x = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W); G.cam.y = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  resumeVillage();
  $('vPlace').textContent = V.name;
  if (id === 'village' && !G.save.seenIntro) {
    G.save.seenIntro = true; persist(); banner('Akros', 'Talk to Kleon the Herald, east of the fountain');
    showHint(touchMode ? 'Drag on the left to walk · tap Use to talk' : `${moveKeysHTML()} to walk · ${kbd(Input.bind.guard[0])} to talk and open doors`, 9);
  }
  if (id === 'village' && heraldNews()) banner('Akros', 'Kleon the Herald wants a word');
  if (id === 'temple' && from !== 'hall' && from !== 'stairs') {
    if (!G.save.stairs && allGodsDone(0)) G.cutscene = { kind: 'stairs', t: 0 };   // every god is down: the floor opens
    else banner('Temple of the Gods', 'Every god you hunt is gilded here');
  }
  if (id === 'hall') {
    if (!G.save.seenHall) { G.save.seenHall = true; persist(); banner('Hall of the Titans', 'Their hunts start at the gate at the far end'); }
    else banner('Hall of the Titans', '');
  }
  if (room) banner(V.name, V.sub);
  if (id === 'vindheim') vindheimBanner(from);
  if (id === 'village') northStory();                          // after Typhon: the stranger at the gate
}
function enterVillage(from) { enterPlace('village', from); }
function resumeVillage() {
  sc = V; G.mode = 'village'; G.paused = false; G.dialog = null; G.panel = null;
  G.slowmo = 1; G.hitstop = 0; G.shake = 0; G.flash = 0;
  if (V.player) { V.player.st = playerStats(); V.player.look = heroLook(G.save); }
  hideScreens(); $('stage').hidden = false; $('pause').hidden = true; resize();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  Input.down.clear(); Input.endFrame();
  hudMode('village'); tutGoal(); netSendInfo(); inviteJoin();
  TC.grantDue = true;                                    // Trading Cards power-ups bought meanwhile arrive now (94_cards.js)
}
const oracleOnline = () => !!(Store.api && navigator.onLine !== false && !G.oracleHints);
function interactPressed() { return Input.hit('guard') || Input.hit('attack') || Input.enter; }
function nearestInteract(p) {
  let best = null, bd = 22;
  for (const n of V.npcs) { const d = dist(p, n); if (d < bd) { bd = d; best = { kind: 'npc', npc: n, name: n.name, x: n.x, y: n.y }; } }
  for (const s of V.spots) { const d = dist(p, s); if (d < bd) { bd = d; best = s; } }
  return best;
}
function startInteract(t) {
  Sound.play('click');
  if (t.kind === 'npc') {
    const n = t.npc; n.talkT = 4; n.flip = V.player.x < n.x;
    const ready = n.id === 'herald' ? rankReady() : 0, ty = n.id === 'herald' && typhonReady(), fin = n.id === 'herald' && finaleReady();
    const after = n.id === 'oracle' && oracleOnline() ? 'oracle' : n.id === 'arena' && netOn() && NET.room.members.length >= 2 ? 'arena' : ready ? () => unlockRank(ready) : ty ? () => { G.save.typhonTold = true; persist(true); G.boardRank = 2; G.selQuest = TYPHON_Q; openPanel('quests'); } : fin ? finishSaga : n.opens;
    openDialog(n.name, npcLines(n), after, n.sprite);
  } else if (t.kind === 'seat') sitAt(t);
  else if (t.kind === 'practice') fadeTo(startPractice);
  else if (t.kind === 'statue') { const r = godRank(t.god); openDialog('Statue', [r >= 0 ? `${TONE_WORD[statueTone(t.god, r)]} statue of ${godName(t.god)}.` : `Statue of ${godName(t.god)}.`], null); }
  else if (t.goes) { Sound.play('door'); fadeTo(() => enterPlace(t.goes, V.id)); }
  else if (t.kind === 'tgate') { G.boardTitans = true; openPanel('quests'); }
  else if (t.opens) openPanel(t.opens, t.title || null);
}
function openDialog(who, lines, after, face = null) {
  G.dialog = { who, lines, i: 0, chars: 0, after };
  $('dlgWho').textContent = who; $('dialog').hidden = false; $('prompt').hidden = true;
  // a small portrait of whoever is talking
  const c = $('dlgFace'), x = c.getContext('2d'); c.hidden = !face;
  if (face && SPR[face]) { const fr = SPR[face][0]; x.imageSmoothingEnabled = false; x.clearRect(0, 0, c.width, c.height); x.drawImage(fr.n, Math.round((c.width - fr.w) / 2), 1); }
  renderDialog();
}
function renderDialog() {
  const d = G.dialog; if (!d) return;
  const line = d.lines[d.i], shown = line.slice(0, Math.floor(d.chars));
  $('dlgLine').textContent = shown;
  const last = d.i >= d.lines.length - 1, done = d.chars >= line.length;
  $('dlgMore').innerHTML = done ? `${touchMode ? 'Tap:' : kbd(Input.bind.guard[0])} ${last ? (d.after ? 'Go in' : 'Close') : 'Next'}` : '';
}
function advanceDialog() {
  const d = G.dialog; if (!d) return;
  const line = d.lines[d.i];
  if (d.chars < line.length) { d.chars = line.length; renderDialog(); return; }
  d.i++;
  if (d.i >= d.lines.length) { const after = d.after; closeDialog(); if (typeof after === 'function') after(); else if (after) openPanel(after); return; }
  d.chars = 0; renderDialog();
}
function closeDialog() { G.dialog = null; $('dialog').hidden = true; }
function updateNpcs(dt) { for (const n of V.npcs) n.talkT = Math.max(0, n.talkT - dt); }
function villageMove(p, dt) {
  p.invuln = Math.max(0, p.invuln - dt); tickDashes(p, dt);
  const mv = moveVector();
  if (p.dodgeT > 0) { p.dodgeT -= dt; moveEntity(p, p.dvx * dt, p.dvy * dt); if (Math.random() < .5) dust(p.x, p.y, 1); return; }
  if (Input.hit('dodge') && canDash(p)) { startDodge(p, mv); return; }
  p.moving = !!(mv.x || mv.y);
  if (p.moving) { p.face = Math.atan2(mv.y, mv.x); p.walkT += dt; }
  moveEntity(p, mv.x * p.st.speed * dt, mv.y * p.st.speed * dt);
}
function tickVillage(dt) {
  G.time += dt;
  if (G.save) G.save.playtime += dt;
  const p = V.player;
  if (G.cutscene) { tickCutscene(dt); tickParticles(dt); Input.endFrame(); return; }
  if (V.eat) { tickEating(dt); updateNpcs(dt); netTownTick(dt); tickParticles(dt); followCam(p, dt); Input.endFrame(); return; }   // eating at the Tavern: hold still
  if (G.dialog) {
    const d = G.dialog, before = Math.floor(d.chars);
    d.chars = Math.min(d.lines[d.i].length, d.chars + 55 * dt);
    if (Math.floor(d.chars) !== before) { renderDialog(); if (Math.floor(d.chars) % 3 === 0) Sound.play('talk'); }
    if (interactPressed()) advanceDialog();
  } else if (V.seat) {                                  // sitting at a tavern table: order something, or move to get up
    const mv = moveVector();
    if (mv.x || mv.y || Input.hit('dodge')) { V.seat = null; villageMove(p, dt); }
    else { p.moving = false; V.target = { kind: 'order', name: 'a meal', x: p.x, y: p.y }; if (interactPressed()) { Sound.play('click'); openPanel('tavern', V.id === 'meadhall' ? 'The Mead Hall' : null); } }
  } else {
    villageMove(p, dt);
    V.target = nearestInteract(p);
    if (V.target && interactPressed()) startInteract(V.target);
    else if (!V.target && Input.enter && netOn() && netEnterKey()) {}   // Enter: ready up, or depart as host
    else if (p.y > IPX.maxY + 6 && (V.id === 'temple' || V.exitTo)) { Sound.play('door'); const from = V.id, to = V.exitTo === 'vindheim' ? 'vindheim' : 'village'; fadeTo(() => enterPlace(to, from)); Input.endFrame(); return; }
  }
  updateNpcs(dt); netTownTick(dt);
  if (V.tick) V.tick(dt);                                       // a place's own weather (Vindheim's snow)
  if (V.id === 'hall' && Math.random() < .25) V.parts.push({ x: tc(20) - 8 + rand(-18, 18), y: IPX.maxY + rand(10, 44), vx: rand(-3, 3), vy: rand(-16, -7), g: 0, life: 1.4, max: 1.4, c: Math.random() < .5 ? '#b48cff' : '#8a5ad8', s: 1 });   // Tartarus' light drifting up from the gate
  if (V.id === 'village') {
    V.smokeT -= dt;
    if (V.smokeT <= 0) { V.smokeT = .14; const b = V.buildings.find(b => b.kind === 'forge'); V.parts.push({ x: b.box.x + b.box.w - 18 + rand(-1, 1), y: b.box.y - 7 + rand(-1, 0),   // out of the forge chimney's mouth (drawn in drawBuilding)
      vx: rand(4, 10), vy: rand(-16, -10), g: 0, life: 2.2, max: 2.2, c: Math.random() < .5 ? '#8f8a82' : '#b5b0a6', s: 2 }); }
  }
  tickParticles(dt);
  followCam(p, dt);
  Input.endFrame();
}
// The floor of the temple opens: the camera goes to the slab behind the hearth, the ground shakes, the slab slides away.
function tickCutscene(dt) {
  if (G.cutscene.kind !== 'stairs') { NORTH_CUTSCENES[G.cutscene.kind](G.cutscene, dt); return; }   // the voyage, Sigrun's arrival (85_vindheim.js)
  const cs = G.cutscene, p = V.player; cs.t += dt;
  const tx = STAIRS.x + STAIRS.w / 2, ty = STAIRS.y + STAIRS.h / 2;
  G.cam.x += (clamp(tx - VIEW_W / 2, 0, WORLD_W - VIEW_W) - G.cam.x) * Math.min(1, dt * 3); G.cam.y += (clamp(ty - VIEW_H / 2, 0, WORLD_H - VIEW_H) - G.cam.y) * Math.min(1, dt * 3);
  if (cs.t > .6 && cs.t < 3.4) { G.shake = Math.max(G.shake, 1 + cs.t); if (Math.random() < .4) dust(tx + rand(-30, 30), ty + rand(-10, 16), 2); }
  if (cs.t > .6 && !cs.rumble) { cs.rumble = true; Sound.play('roar'); banner('The temple trembles', ''); }
  if (cs.t > 1.6 && !cs.crack) { cs.crack = true; Sound.play('break'); }
  cs.open = clamp((cs.t - 1.8) / 1.4, 0, 1);
  if (cs.t > 1.8 && Math.random() < .5) V.parts.push({ x: tx + rand(-20, 20), y: STAIRS.y + rand(0, STAIRS.h), vx: rand(-8, 8), vy: rand(-30, -10), g: 0, life: 1, max: 1, c: Math.random() < .5 ? '#b48cff' : '#8f8470', s: 1 });
  if (cs.t > 3.4 && !cs.done) { cs.done = true; Sound.play('blessing'); banner('A stairway opens', 'Down to the Titans, beneath the temple', true); }
  if (cs.t > 4.6) {
    G.save.stairs = true; persist(true); G.cutscene = null;
    delete PLACES.temple; const pos = { x: p.x, y: p.y, face: p.face }; enterPlace('temple', 'stairs');
    Object.assign(V.player, pos);
  }
}
function openPanel(kind, title = null) {
  closeDialog();
  G.panel = kind; G.panelTitle = title; G.mode = 'panel'; G.rebinding = null; bindNote = '';
  // the back button says where it goes: the square, or the room you're standing in
  const n = V ? V.name.replace(/^The /, 'the ') : '';
  $('btnPanelBack').textContent = !V || V.id === 'village' ? 'Back to the village' : V.id === 'home' ? 'Back home' : V.id === 'vindheim' ? 'Back to Vindheim' : 'Back to ' + (/^(the |\S+’s )/.test(n) ? n : 'the ' + n);
  Sound.play('door');
  show('scrHub'); tutPanel(kind); renderHub();
}
function closePanel() { if (G.mode !== 'panel') return; Sound.play('door'); resumeVillage(); }
// Hestia's blessing: one offering, and the next time you fall in a hunt you get back up.
function offeringCost() { return rankPrice(400); }      // fixed per rank, like the potions


