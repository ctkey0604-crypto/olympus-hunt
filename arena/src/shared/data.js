// CONTENT AS DATA: weapons, items, building pieces, teams, loot tables and names.
// A new weapon is a new row here (plus a drawing in client/render.js), not new game logic.

// Melee timing: windup (the warning, when an opponent can roll away), active (it hits), recover (you're open).
// reach: how far it hits; arc: how wide (radians, 3.14 = a half circle); moveMul: walking speed while swinging;
// knock: how hard it pushes; lunge: a small step forward as it lands. Damage is per hit.
export const WEAPONS = {
  fists:  { name: 'Fists',  kind: 'melee', dmg: 8,  reach: 15, arc: 1.7, windup: 0.08, active: 0.07, recover: 0.2,  moveMul: 0.8,  knock: 70,  lunge: 55, sfx: 'punch' },
  dagger: { name: 'Dagger', kind: 'melee', dmg: 10, reach: 18, arc: 1.5, windup: 0.05, active: 0.07, recover: 0.17, moveMul: 0.85, knock: 55,  lunge: 55, sfx: 'swing' },
  sword:  { name: 'Sword',  kind: 'melee', dmg: 18, reach: 24, arc: 2.3, windup: 0.1,  active: 0.09, recover: 0.27, moveMul: 0.6,  knock: 110, lunge: 60, sfx: 'swing' },
  spear:  { name: 'Spear',  kind: 'melee', dmg: 23, reach: 36, arc: 0.6, windup: 0.14, active: 0.1,  recover: 0.36, moveMul: 0.55, knock: 150, lunge: 40, sfx: 'thrust' },
  axe:    { name: 'Axe',    kind: 'melee', dmg: 38, reach: 25, arc: 2.6, windup: 0.32, active: 0.1,  recover: 0.5,  moveMul: 0.4,  knock: 230, lunge: 50, sfx: 'heavy' },
  // Bow: hold to draw, let go to shoot. A tap is a quick weak shot; a full draw flies faster, further and hits much harder.
  bow:    { name: 'Bow',    kind: 'bow', minDmg: 5, maxDmg: 34, drawTime: 0.75, minSpeed: 380, maxSpeed: 700, minRange: 220, maxRange: 400,
            recover: 0.3, drawMove: 0.5, knock: 60, sfx: 'bow' },
  // The Golem's fists (nobody carries it): a long windup you can see coming. What it does to walls is in config.js.
  slam:   { name: 'Golem', kind: 'melee', dmg: 42, reach: 38, arc: 2.2, windup: 0.55, active: 0.1, recover: 0.75, moveMul: 0.45, knock: 260, lunge: 20, sfx: 'slam' },
};
export const WEAPON_IDS = ['sword', 'spear', 'axe', 'bow', 'dagger'];
// How much a bot values each weapon (before rarity). Fists are almost nothing.
export const WEAPON_VALUE = { fists: 0.35, dagger: 0.85, sword: 1, spear: 1, axe: 1.05, bow: 1 };

export const RARITY = [
  { name: 'Common',    mult: 1,    color: '#d8ccb4' },
  { name: 'Fine',      mult: 1.12, color: '#9bbb55' },
  { name: 'Rare',      mult: 1.25, color: '#5b9bd5' },
  { name: 'Legendary', mult: 1.4,  color: '#ebc152' },
];

// Things you carry. Heals take time to use; armor is put on at once; firebombs are thrown.
// SPELL SCROLLS (Connor, 16 Dec): one use each, one carried at a time (its own slot; R, or the Spell button). Found
// most at the golden chests in the middle, less in supply crates, rarely in chests. Fireball is the answer to stone.
export const SPELLS = {
  mend:     { name: 'Mending scroll',  short: 'Mending',  heal: 70, blurb: 'Heals you a lot, at once' },
  fireball: { name: 'Fireball scroll', short: 'Fireball', dmg: 45, r: 36, speed: 300, range: 260, wood: 200, stone: 300, building: 160, hearth: 60, windup: 0.26, moveMul: 0.6, kick: 60, knock: 130, blurb: 'Blows up on whatever it hits: throws everyone back, smashes stone and leaves a fire' },
  blink:    { name: 'Blink scroll',    short: 'Blink',    dist: 130, dmg: 25, r: 36, knock: 190, blurb: 'Jumps you straight through walls and trees, with a blast where you land' },
  ward:     { name: 'Ward scroll',     short: 'Ward',     time: 6, take: 0.5, blurb: 'Half damage for 6 seconds' },
  frost:    { name: 'Frost scroll',    short: 'Frost',    r: 72, time: 4, slow: 0.5, blurb: 'Slows the enemies around you for 4 seconds' },
  // The Golem's own, never a scroll: it charges in its chest (windup) while it turns to where you aimed, then a big ball of
  // fire: people near are hurt and thrown back, trees and rocks go down, and cinders fly out over the walls and burn where they land.
  bolt:     { name: 'Fire blast',      short: 'Blast',    dmg: 30, r: 34, speed: 300, range: 230, wood: 120, stone: 85, building: 65, hearth: 15, windup: 0.4, recover: 0.25, moveMul: 0.35, kick: 120, knock: 170, fire: { r: 14, t: 2.4, hot: 0.5 },
    cinder: { n: 5, dmg: 8, r: 15, time: 0.45, near: 26, far: 46, wood: 20, stone: 10, building: 10, hearth: 2, fire: { r: 9, t: 1.6, hot: 0.5 } }, blurb: 'The Golem throws a ball of fire from its chest' },
};
// Which things a page can draw. Raise it when a match gets something an older page would trip over (one left open from
// before can still join): the server then keeps that thing out of the matches such a page is in (loot.js oldPage).
export const PAGE = 2;                                      // 1: the Mortar scroll; 2: the Mortar is a building
export const SPELL_WEIGHTS = { mend: 3, fireball: 10, blink: 2, ward: 2, frost: 1.5 };
export const ITEMS = {
  herb:   { name: 'Herbs',  heal: 30, useTime: 1.3, max: 6 },
  elixir: { name: 'Elixir', heal: 85, useTime: 3.2, max: 3 },
  fire:   { name: 'Firebomb', max: 3 },
  scraps: { name: 'Leather scraps', armor: 25 },
  plate:  { name: 'Bronze plate',   armor: 50 },
};

// Building. Pieces sit on the tile grid inside your territory (near your Hearth or one of your buildings).
// kind numbers are what the map stores. door: your team walks through it, nobody else does.
// Buildings are 2x2: each claims ground round it (claim, in tiles) where your team may build, is worth points to
// whoever destroys it, and does a job: see BUILDINGS below. max: how many a team may have. anywhere: it may go
// anywhere outside enemy territory (and brings its own claim with it), which is how a team spreads out.
export const PIECES = {
  wall:    { kind: 1, name: 'Wooden wall', cost: { wood: 20 }, hp: 240, mat: 'wood' },
  stone:   { kind: 2, name: 'Stone wall',  cost: { stone: 25 }, hp: 550, mat: 'stone' },
  door:    { kind: 3, name: 'Door',        cost: { wood: 30 }, hp: 280, mat: 'wood' },
  hearth:  { kind: 5, name: 'Hearth', hp: 400, mat: 'hearth' },   // (one falls about twice a match, and a badly defended one again and again: Connor, 21 Dec. test/siege_check.mjs)
  armory:  { kind: 6, name: 'Armory',      size: 2, cost: { wood: 80, stone: 40 }, hp: 900, mat: 'stone', max: 1, points: 5, claim: 5,
             blurb: 'Your team’s weapons come from here. Build onto it to upgrade' },
  mill:    { kind: 7, name: 'Lumber mill', size: 2, cost: { wood: 50 }, hp: 600, mat: 'wood', max: 2, points: 3, claim: 5, near: 'tree', anywhere: true,
             blurb: 'Wood for your team every 10 s. Build it by trees, anywhere' },
  quarry:  { kind: 8, name: 'Quarry',      size: 2, cost: { wood: 60 }, hp: 700, mat: 'stone', max: 2, points: 3, claim: 5, near: 'rock', anywhere: true,
             blurb: 'Stone for your team every 10 s. Build it by rocks, anywhere' },
  tower:   { kind: 9, name: 'Watchtower',  size: 2, cost: { wood: 70, stone: 30 }, hp: 800, mat: 'wood', max: 4, points: 3, claim: 4,
             blurb: 'Shoots enemies that come close' },
  outpost: { kind: 10, name: 'Outpost',    size: 2, cost: { wood: 100, stone: 60 }, hp: 700, mat: 'wood', max: 2, points: 5, claim: 6, anywhere: true, raid: true,
             blurb: 'Your team can come back here. Build it anywhere, even in their territory, for a raid' },
  turret:  { kind: 12, name: 'Turret',     size: 2, cost: { wood: 40, stone: 80 }, hp: 700, mat: 'stone', max: 2, points: 3, claim: 4,
             blurb: 'Its embers stop a Golem, and burst among anyone who comes near' },
  // The Mortar (Connor, 24 Dec: "just turn it into a literal mortar that shoots magic crap", "you can put it anywhere", "you have to use it").
  // free: it goes anywhere, their ground too, and gives no territory (claim 0), so it's no way to start a second base there.
  mortar:  { kind: 13, name: 'Mortar',     size: 2, cost: { wood: 60, stone: 70 }, hp: 500, mat: 'stone', max: 2, points: 3, claim: 0, free: true,
             blurb: 'Get on it and pick a spot: a falling star comes down there, on people, walls and buildings. Build it anywhere, even in their territory' },
  mech:    { kind: 11, name: 'Golem',      size: 2, cost: { wood: 200, stone: 100, coins: 200 }, hp: 1, mat: 'stone',      // (never stands on the map as a piece: see mech.js)
             blurb: 'A stone giant: climb in and drive it. Its weak spot is the crystal on its back' },
};
export const BUILD_MENU = ['wall', 'stone', 'door', 'armory', 'mill', 'quarry', 'tower', 'outpost', 'turret', 'mech', 'mortar'];   // (keys 1-9, 0 and -; tap one of yours to upgrade or remove it)
// What the buildings do, tuned here.
export const BUILDINGS = {
  income: { every: 10, wood: 6, stone: 4 },                  // mills and quarries: to every teammate, every 10 s
  tower: { range: 140, every: 1.8, dmg: 12, speed: 260 },     // watchtowers: an arrow at the nearest enemy in range
  // turrets: a slow ember over the walls, at a Golem first, else the nearest enemy. It bursts where they were: keep moving.
  // It hurts nothing built, so it isn't a way to take a fort from an outpost beside it. mech: what a burst does to a Golem,
  // whichever side it lands on: Turrets are the answer to one (Connor, 23 Dec), two of them stop most: mech_check turrets.
  turret: { range: 125, every: 3.2, dmg: 15, r: 24, speed: 165, mech: 300, wood: 0, stone: 0, building: 0, hearth: 0 },
  // The Mortar: someone of the team stands at it, picks a spot between near and range px of it, and the shell comes down on that very spot
  // air s later, over whatever is in between. Everyone sees the ring where it will land. every: s between shots. ready: s from getting on to
  // the first. dmg to people in the middle, edge at the rim; mech: a Golem.
  // wood (walls, doors), stone (walls), building: what's built there loses that in the middle, half at the rim (Connor, 24 Dec: "it should
  // damage buildings"). A Hearth nothing at all: someone has to walk in and put it out.
  mortar: { range: 220, near: 52, every: 5, ready: 0.5, dmg: 60, edge: 30, mech: 200, r: 36, air: 0.8, knock: 150, seen: 0.3, wood: 90, stone: 75, building: 110 },
  // The armory: your team comes back holding the weapon each picked (on the death card), and can walk up and take
  // one. Its level sets how good they are; build an armory onto your armory to raise it (stone and coins).
  armory: {
    weapons: ['sword', 'spear', 'axe', 'bow', 'dagger'],
    levels: [{ r: 0 }, { r: 1, cost: { stone: 80, coins: 60 }, hp: 300 }, { r: 2, cost: { stone: 140, coins: 120 }, hp: 300 }],
    takeEvery: 1,                                            // seconds between taking weapons there
  },
  refund: 0.5,                                               // taking your own piece down gives back this much
};
export const PIECE_BY_KIND = {};
for (const [id, p] of Object.entries(PIECES)) PIECE_BY_KIND[p.kind] = id;

// Colors v colors: a team is its colour, and that's its name. Picked to stand out on grass (so no green team).
// flame: the team's Hearth burns in its own colour (outer, middle, core).
export const TEAMS = [
  { name: 'Red',    color: '#d8443a', shade: '#8c2420', light: '#ff978c', flame: ['#b8261c', '#ff5a3c', '#ffd2a8'] },
  { name: 'Blue',   color: '#3f82d8', shade: '#20468c', light: '#96c4ff', flame: ['#1f4fb0', '#4f9cff', '#d8f0ff'] },
  { name: 'Yellow', color: '#e8c23a', shade: '#9c7c12', light: '#fff0a0', flame: ['#c08a10', '#ffd23f', '#fff6c8'] },
  { name: 'Purple', color: '#9b5fd0', shade: '#55307c', light: '#d2b0f2', flame: ['#6a2a9a', '#b46cf0', '#f0d8ff'] },
];

// Loot tables. rarity: chances of Common, Fine, Rare, Legendary. Each roll is one item.
export const WEAPON_WEIGHTS = { dagger: 3, sword: 3, spear: 2.5, axe: 2, bow: 2.5 };
// Weapons come mostly from your armory; a chest holds one only now and then (Common or Fine, rarely Rare). The only
// Legendary weapons: the golden chests in the middle (sometimes) and supply crates. And every weapon breaks when its holder falls, so they never pile up on the ground.
export const LOOT = {
// Every chest is worth opening and none is a jackpot: coins, a heal, and one useful extra. Golden chests (the middle):
  // coins, a Legendary weapon now and then (else armor), an elixir, and fire or herbs.
  chest:  { rarity: [60, 35, 5, 0], rolls: [{ herb: 70, elixir: 30 }, { scraps: 38, fire: 24, plate: 10, herb: 21, weapon: 7, spell: 20 }] },   // a spell scroll about 1 in 6   // a weapon now and then (about 1 in 15)
  big:    { rarity: [0, 0, 0, 100], rolls: [{ weapon: 30, plate: 70 }, { elixir: 100 }, { fire: 45, herb: 30, spell: 60 }] },   // a spell scroll 4 in 9
  ship:   { rarity: [0, 0, 0, 100] },
};
export const SHIPMENT = { weapons: WEAPON_WEIGHTS, extras: ['plate', 'fire', 'fire', 'herb', 'elixir'] };

// Short, plain names for bots.
export const NAMES = ['Ash', 'Bea', 'Cole', 'Dex', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jax', 'Kit', 'Lou', 'Max', 'Nell',
  'Oz', 'Pip', 'Quinn', 'Rex', 'Sky', 'Tess', 'Uma', 'Vic', 'Wren', 'Yuri', 'Zed', 'Ada', 'Bo', 'Cy', 'Dot', 'Ezra',
  'Flo', 'Gil', 'Hux', 'Ike', 'Jo', 'Kai', 'Lux', 'Mo', 'Nico', 'Otto', 'Pia', 'Ray', 'Sol', 'Tam', 'Vi', 'Wes', 'Ari',
  'Bex', 'Cal', 'Dee', 'Finn', 'Gem', 'Hank', 'Iris', 'June', 'Kip', 'Lars', 'Mae', 'Ned', 'Ora', 'Pax', 'Rue'];

// Bots go by names like the ones people pick for themselves (a word, a word and a number, two words run together), so
// a name on its own doesn't say "bot". r is a function giving numbers 0..1 (the match's seeded dice).
const NM_A = ['moss', 'fern', 'pip', 'wren', 'juniper', 'pebble', 'sunny', 'cobalt', 'mango', 'pixel', 'ember', 'frost',
  'otter', 'badger', 'maple', 'biscuit', 'nova', 'echo', 'rook', 'quill', 'sprout', 'tofu', 'waffle', 'kiwi', 'comet',
  'acorn', 'basil', 'clover', 'dusk', 'hazel', 'jinx', 'nimbus', 'pico', 'ruby', 'sage', 'tango', 'zest', 'bramble',
  'cricket', 'dune', 'gizmo', 'honey', 'koi', 'lark', 'mochi', 'noodle', 'olive', 'poppy', 'rune', 'thistle', 'willow',
  'ziggy', 'bean', 'cinder', 'drift', 'flint', 'gravy', 'muffin', 'peach', 'radish', 'storm', 'turnip', 'velvet'];
const NM_B = ['fox', 'wolf', 'bear', 'cat', 'owl', 'bee', 'toad', 'crab', 'duck', 'moth', 'frog', 'hawk', 'yak', 'newt',
  'bat', 'elk', 'lynx', 'orca', 'pug', 'ram', 'seal', 'goat', 'mole', 'slug'];
const NM_ADJ = ['sly', 'tiny', 'big', 'lazy', 'quick', 'sleepy', 'grumpy', 'lucky', 'brave', 'silent', 'swift', 'fuzzy',
  'salty', 'spicy', 'sneaky', 'cozy', 'odd', 'mighty', 'dizzy', 'humble'];
const cap = s => s[0].toUpperCase() + s.slice(1);
export function botName(r) {
  const of = L => L[Math.floor(r() * L.length)], n = () => String(Math.floor(r() * (r() < 0.5 ? 100 : 1000)));
  const k = r();
  let s;
  if (k < 0.16) s = cap(of(NM_A));
  else if (k < 0.32) s = of(NM_A) + n();
  else if (k < 0.48) s = cap(of(NM_ADJ)) + cap(of(NM_B));
  else if (k < 0.6) s = of(NM_ADJ) + '_' + of(NM_B);
  else if (k < 0.72) s = cap(of(NM_A)) + cap(of(NM_B));
  else if (k < 0.82) s = of(NAMES) + '_' + n();
  else if (k < 0.9) s = of(NM_A) + of(NM_A);
  else if (k < 0.96) s = cap(of(NM_A)) + n();
  else s = of(NAMES).toLowerCase();
  return s.length > 12 ? s.slice(0, 12) : s;
}
// A bot name nobody in the match has yet.
export function freshBotName(m, r) {
  const used = new Set(m.fighters.map(g => g.name.toLowerCase()));
  for (let i = 0; i < 20; i++) { const s = botName(r); if (!used.has(s.toLowerCase())) return s; }
  return 'player' + Math.floor(r() * 10000);
}

// CUSTOMIZING your fighter. Choices are stored as numbers (indexes into these lists), so a saved look is tiny and a
// server can check it. In a match the tunic shows your team's colour (colors v colors has to read at a glance) and
// your outfit colour goes on the trim; in the lobby you wear your outfit colour all over.
export const CUSTOM = {
  body:   { name: 'Body', options: ['a', 'b'], names: ['Body 1', 'Body 2'] },
  skin:   { name: 'Skin', options: [['#f0c8a8', '#c99a7a'], ['#e8b796', '#b97f5f'], ['#d9a27a', '#a8714e'], ['#c8946a', '#946a48'], ['#b98257', '#8a5a34'], ['#8a5a3a', '#5e3a22'], ['#6b4630', '#4a2e1e']],
            names: ['Fair', 'Light', 'Warm', 'Tan', 'Bronze', 'Brown', 'Deep'] },
  style:  { name: 'Hair', options: ['short', 'long', 'ponytail', 'bun', 'spiky', 'bald', 'mohawk'], names: ['Short', 'Long', 'Ponytail', 'Bun', 'Spiky', 'Bald', 'Mohawk'] },
  hair:   { name: 'Hair colour', options: [['#5a3a22', '#3a2416'], ['#2a2420', '#14100e'], ['#a8742a', '#7a5218'], ['#d8b860', '#a8884a'], ['#8a3a1e', '#5a2410'], ['#c8c0b0', '#8f877a'], ['#e07aa8', '#a8507a'], ['#5b8fd6', '#34588f'], ['#5aa05a', '#356b35']],
            names: ['Brown', 'Black', 'Chestnut', 'Blond', 'Copper', 'Grey', 'Pink', 'Blue', 'Green'] },
  eyes:   { name: 'Eyes', options: ['#1a1210', '#3f6fb0', '#3f7a3a', '#6b4528', '#6f7378', '#7a45a8'], names: ['Dark', 'Blue', 'Green', 'Brown', 'Grey', 'Violet'] },
  outfit: { name: 'Outfit colour', options: [['#c0392b', '#7b241c'], ['#d9782e', '#8a4518'], ['#e8c23a', '#9c7c12'], ['#3f8a4a', '#245230'], ['#2f9d9d', '#1d6262'],
            ['#3f82d8', '#20468c'], ['#9b5fd0', '#55307c'], ['#e07aa8', '#9a4a70'], ['#e8e2d4', '#a89e88'], ['#3a3436', '#1e1a1c'],
            ['#2f5d34', '#18351c'], ['#8fd0ff', '#4f86b8'], ['#e8a38a', '#9a5c48'], ['#3b3fa8', '#1f2160']],
            names: ['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Bone', 'Charcoal', 'Forest', 'Sky', 'Rose', 'Royal'] },
  hat:    { name: 'Headwear', options: ['none', 'band', 'hood', 'cap', 'helm', 'horns', 'crown'], names: ['None', 'Headband', 'Hood', 'Feather cap', 'Iron helm', 'Horned helm', 'Crown'] },
};
export const DEFAULT_LOOK = { body: 0, skin: 1, style: 0, hair: 0, eyes: 0, outfit: 5, hat: 0 };
// The level a choice unlocks at (anything not listed is open from the start). Levels come from playing: see progress.js.
export const UNLOCKS = {
  hat: [1, 2, 4, 6, 9, 13, 18],
  style: [1, 1, 1, 1, 1, 1, 3],
  outfit: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 5, 8, 11, 15],
};
export const unlockLevel = (k, i) => (UNLOCKS[k] && UNLOCKS[k][i]) || 1;
// The look to draw from saved choices. team (one of TEAMS): wear its colour on the tunic, your outfit colour as trim.
export function lookFrom(c = {}, team = null) {
  const pick = k => { const o = CUSTOM[k].options, i = Number.isInteger(c[k]) && c[k] >= 0 && c[k] < o.length ? c[k] : DEFAULT_LOOK[k]; return o[i]; };
  const outfit = pick('outfit');
  return { body: pick('body'), style: pick('style'), skin: pick('skin'), hair: pick('hair'), eyes: pick('eyes'), hat: pick('hat'),
    tunic: team ? [team.color, team.shade] : outfit, trim: team ? outfit[0] : '#5a3a22', outfit };
}

// Looks: a skin tone and hair each; the tunic is the team's colour.
export const LOOKS = {
  skin: [['#e8b796', '#b97f5f'], ['#d9a27a', '#a8714e'], ['#b98257', '#8a5a34'], ['#8a5a3a', '#5e3a22'], ['#f0c8a8', '#c99a7a']],
  hair: [['#5a3a22', '#3a2416'], ['#2a2420', '#14100e'], ['#a8742a', '#7a5218'], ['#d8b860', '#a8884a'], ['#8a3a1e', '#5a2410'], ['#c8c0b0', '#8f877a']],
  tunic: [['#4f8fc7', '#2c5684'], ['#7fa548', '#4e6e2b'], ['#9a6bc0', '#5a3b78'], ['#cf6a2f', '#86391a']],
  you: ['#cf6a2f', '#86391a'],
};
