// CONTENT AS DATA: weapons, items, building pieces, teams, loot tables and names.
// A new weapon is a new row here (plus a drawing in client/render.js), not new game logic.

// Melee timing: windup (the warning, when an opponent can roll away), active (it hits), recover (you're open).
// reach: how far it hits; arc: how wide (radians, 3.14 = a half circle); moveMul: walking speed while swinging;
// knock: how hard it pushes; lunge: a small step forward as it lands. Damage is per hit.
export const WEAPONS = {
  fists:  { name: 'Fists',  kind: 'melee', dmg: 8,  reach: 15, arc: 1.7, windup: 0.08, active: 0.07, recover: 0.2,  moveMul: 0.8,  knock: 70,  lunge: 55, sfx: 'punch' },
  dagger: { name: 'Dagger', kind: 'melee', dmg: 13, reach: 18, arc: 1.5, windup: 0.05, active: 0.07, recover: 0.17, moveMul: 0.85, knock: 55,  lunge: 55, sfx: 'swing' },
  sword:  { name: 'Sword',  kind: 'melee', dmg: 18, reach: 24, arc: 2.3, windup: 0.1,  active: 0.09, recover: 0.27, moveMul: 0.6,  knock: 110, lunge: 60, sfx: 'swing' },
  spear:  { name: 'Spear',  kind: 'melee', dmg: 23, reach: 36, arc: 0.6, windup: 0.14, active: 0.1,  recover: 0.4, moveMul: 0.55, knock: 150, lunge: 40, sfx: 'thrust' },
  axe:    { name: 'Axe',    kind: 'melee', dmg: 38, reach: 25, arc: 2.6, windup: 0.32, active: 0.1,  recover: 0.54,  moveMul: 0.4,  knock: 150, lunge: 50, sfx: 'heavy' },
  // Mace: hold to charge it up, let go to swing (a tap: a quick, light blow). It goes up as usual, waits at the top while you hold (charge.time
  // seconds to full: charge.mul times dmg; charge.hold more and it swings by itself), and comes down charge.lash after you let go. Everyone
  // else within splash.r of whoever it hits takes splash.dmg of the blow.
  mace:   { name: 'Mace',   kind: 'melee', dmg: 24, reach: 21, arc: 2.4, windup: 0.3, active: 0.08, recover: 0.6, moveMul: 0.45, knock: 120, lunge: 50, sfx: 'heavy', charge: { time: 0.6, mul: 2.25, hold: 0.9, lash: 0.1, move: 0.75 }, splash: { r: 26, dmg: 0.4 } },
  // Scythe: a wide, slow sweep in two halves. The outer half (beyond tip of its reach) hooks: far times the damage, and it drags them in
  // (hook: how hard) to where the next one lands in full. Connor: more damage further away made no sense with a pull.
  scythe: { name: 'Scythe', kind: 'melee', dmg: 33, reach: 31, arc: 2.8, windup: 0.26, active: 0.1, recover: 0.34, moveMul: 0.5, knock: 30, lunge: 20, sfx: 'reap', tip: 0.5, far: 0.6, hook: 150 },
  // Bow: hold to draw, let go to shoot. A tap is a quick weak shot; a full draw flies faster, further and hits much harder.
  bow:    { name: 'Bow',    kind: 'bow', minDmg: 5, maxDmg: 34, drawTime: 0.75, minSpeed: 380, maxSpeed: 700, minRange: 220, maxRange: 400,
            recover: 0.3, drawMove: 0.5, knock: 60, sfx: 'bow' },
  // The Golem's fists (nobody carries it): a long windup you can see coming. What it does to walls is in config.js.
  slam:   { name: 'Golem', kind: 'melee', dmg: 42, reach: 38, arc: 2.2, windup: 0.55, active: 0.1, recover: 0.75, moveMul: 0.45, knock: 260, lunge: 20, sfx: 'slam' },
};
export const WEAPON_IDS = ['sword', 'spear', 'axe', 'bow', 'dagger', 'mace', 'scythe'];
// How much a bot values each weapon (before rarity). Fists are almost nothing.
export const WEAPON_VALUE = { fists: 0.35, dagger: 0.85, sword: 1, spear: 1, axe: 1.05, bow: 1, mace: 1, scythe: 1 };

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
export const PAGE = 4;                                      // 1: the Mortar scroll; 2: the Mortar is a building; 3: the mace and the scythe; 4: the mace charges up
export const OLD_FOR = { mace: 'axe', scythe: 'spear' };     // what an older page gets instead (it can't draw these)
// The weapon as everyone's page in this match can draw it (m.noNew: someone has a page from before the mace and the scythe as they are now).
export const fits = (m, w) => (m.noNew && OLD_FOR[w]) || w;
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
  hearth:  { kind: 5, name: 'Hearth', hp: 360, mat: 'hearth' },   // (400 until 0.13.1. one falls about twice a match, and a badly defended one again and again: Connor, 21 Dec. test/siege_check.mjs)
  armory:  { kind: 6, name: 'Armory',      size: 2, cost: { wood: 80, stone: 40 }, hp: 900, mat: 'stone', max: 1, points: 5, claim: 5,
             blurb: 'Your team’s weapons come from here. Build onto it to upgrade' },
  mill:    { kind: 7, name: 'Lumber mill', size: 2, cost: { wood: 50 }, hp: 600, mat: 'wood', max: 2, points: 3, claim: 5, near: 'tree', anywhere: true,
             blurb: '10 wood for each of your team every 10 s, double under 100. Mends wood. Build it by trees, anywhere' },
  quarry:  { kind: 8, name: 'Quarry',      size: 2, cost: { wood: 60 }, hp: 700, mat: 'stone', max: 2, points: 3, claim: 5, near: 'rock', anywhere: true,
             blurb: '8 stone for each of your team every 10 s, double under 100. Mends stone. Build it by rocks, anywhere' },
  tower:   { kind: 9, name: 'Watchtower',  size: 2, cost: { wood: 70, stone: 30 }, hp: 800, mat: 'wood', max: 4, points: 3, claim: 4,
             blurb: 'Shoots enemies that come close' },
  outpost: { kind: 10, name: 'Outpost',    size: 2, cost: { wood: 80, stone: 40 }, hp: 700, mat: 'wood', max: 2, points: 5, claim: 6, anywhere: true, raid: true,
             blurb: 'Your team can come back here. Build it anywhere, even in their territory, for a raid' },
  turret:  { kind: 12, name: 'Turret',     size: 2, cost: { wood: 30, stone: 60 }, hp: 700, mat: 'stone', max: 2, points: 3, claim: 4,
             blurb: 'Shoots Golems, and only Golems. For people, build a Watchtower' },
  // The Mortar (Connor, 24 Dec: "just turn it into a literal mortar that shoots magic crap", "you can put it anywhere", "you have to use it").
  // free: it goes anywhere, their ground too, and gives no territory (claim 0), so it's no way to start a second base there.
  mortar:  { kind: 13, name: 'Mortar',     size: 2, cost: { wood: 60, stone: 70 }, hp: 500, mat: 'stone', max: 2, points: 3, claim: 0, free: true,
             blurb: 'Get on it and pick a spot: a burning shell comes down there, on people, walls and buildings. Build it anywhere, even in their territory' },
  mech:    { kind: 11, name: 'Golem',      size: 2, cost: { wood: 200, stone: 100, coins: 200 }, hp: 1, mat: 'stone',      // (never stands on the map as a piece: see mech.js)
             blurb: 'A stone giant: climb in and drive it. Its weak spot is the crystal on its back' },
};
export const BUILD_MENU = ['wall', 'stone', 'door', 'armory', 'mill', 'quarry', 'tower', 'outpost', 'turret', 'mech', 'mortar'];   // (keys 1-9, 0 and -; tap one of yours to upgrade or remove it)
// What the buildings do, tuned here.
export const BUILDINGS = {
  // Mills and quarries: to every teammate, every 10 s. (6 and 4 until 25 Dec. Connor: "they don't really help a whole lot". Past 10 wood, packs fill up and it's wasted.)
  // low, more: whoever holds less than low of it gets more times as much, so it goes to who's building (0.13.1: "the producers are still lacking").
  income: { every: 10, wood: 10, stone: 8, low: 100, more: 2 },
  // and with every payout, each piece of your team's that's worn gets this share of its health back: a mill the wooden ones, a quarry the stone ones, once
  // nobody has hit it for quiet seconds. Never a Hearth. (0.14: nothing in the game mended anything.)
  mend: { share: 0.1, quiet: 8 },
  tower: { range: 140, every: 1.8, dmg: 12, speed: 260 },     // watchtowers: an arrow at the nearest enemy in range
  // turrets: a slow ember over the walls, at Golems and nothing else (someone driving first, then an empty one). People are the watchtowers'
  // job: an ember that lands beside them does nothing (Connor, 27 Dec: "it also hits players ... kind of annoying", "Make it Golem-only").
  // It hurts nothing built either. mech: what a burst does to a Golem, whichever side it lands on: Turrets are the answer to one
  // (Connor, 23 Dec), two of them stop most: mech_check turrets.
  turret: { range: 125, every: 3.2, dmg: 0, r: 24, speed: 165, mech: 300, wood: 0, stone: 0, building: 0, hearth: 0 },
  // The Mortar: someone of the team stands at it, picks a spot between near and range px of it, and the shell comes down on that very spot
  // air s later, over whatever is in between. Everyone sees the ring where it will land. every: s between shots. ready: s from getting on to
  // the first. dmg to people in the middle, edge at the rim; mech: a Golem.
  // wood (walls, doors), stone (walls), building: what's built there loses that in the middle, half at the rim (Connor, 24 Dec: "it should
  // damage buildings"). A Hearth nothing at all: someone has to walk in and put it out.
  // 90, 75, 110 until 0.13.1: whoever is at one gets off two or three shells before they're stopped, and a wooden wall took three, stone eight.
  // every 5 s until 0.14: a turn at one was a single shell and a wait.
  // dmg, edge 60, 30 until 0.13.1: walking clears the ring in 0.6 s, so one that lands has to count. Never full health (125) in one.
  mortar: { range: 220, near: 52, every: 4, ready: 0.5, dmg: 95, edge: 40, mech: 200, r: 36, air: 0.8, knock: 150, seen: 0.3, wood: 125, stone: 112, building: 150, cover: 0.7 },   // (cover: whoever is at it takes this much of a hit: half of them were killed before their second shell)
  // The armory: when it goes up (or up a level) everyone alive gets their weapon at once (armTeam, build.js); your team comes back holding the weapon each picked (on the death card), and can walk up and take
  // one. Its level sets how good they are; build an armory onto your armory to raise it (stone and coins).
  armory: {
    weapons: ['sword', 'spear', 'axe', 'bow', 'dagger', 'mace', 'scythe'],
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
export const WEAPON_WEIGHTS = { dagger: 3, sword: 3, spear: 2.5, axe: 2, bow: 2.5, mace: 2, scythe: 2 };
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
// SKINS, out of crates (client/crates.js): how your Golem, the buildings you put up, your Fireball, your other spells, your swings and you look, to everybody. Looks only:
// nothing here changes a rule. (Buildings: the big ones, each in its builder's skin. Walls,
// fences and doors are shared and join up, so they're always plain: teammates' skins can't clash. Connor, 24 Dec.) 0 is the plain one everyone has. Saves keep the number: add new ones at the end of a list. tier: SKIN_TIERS.
//   golem, build   cols: stone and wood, dark to light. gem: crystal, light to dark. fleck, every: a pixel here and there in another colour.
//                  pat: that other colour as a pattern instead (stripes, check, drip, shine, spots, patches). bands: several sets of cols, in slanting bands.
//   fire           bit: little leaves, petals, stars... that fly with it (BITS in client/skins.js; magic too).
//                  cols: white-hot, then cooler: six. magic: brightest to deepest: four. sets: several of those, one after another.
const RAINBOW = [['#ffffff', '#ffd1d1', '#ff6a6a', '#e03a4a', '#a8203a', '#5a1020'], ['#ffffff', '#fff0b0', '#ffc23c', '#f08a1e', '#b85a12', '#5e2c0a'], ['#ffffff', '#e0ffc8', '#8fe65a', '#46b83a', '#23802e', '#0f401c'],
  ['#ffffff', '#c8fff6', '#4fe0d8', '#22a8c0', '#176a94', '#0c3450'], ['#ffffff', '#d4e0ff', '#7aa0ff', '#4a6af0', '#3040b0', '#181f5e'], ['#ffffff', '#ffd6fa', '#f07ae0', '#c444c0', '#842a90', '#401248']];
const AURORA = [['#ffffff', '#d0ffe8', '#6af0b0', '#2cb888', '#1c7a6c', '#0c3a3c'], ['#ffffff', '#c8fbff', '#5cd8e8', '#2c9ac8', '#20609c', '#0e2a50'], ['#ffffff', '#e8d4ff', '#b48cff', '#7c50e0', '#4c2c9c', '#22124e']];
export const SKIN_TIERS = [{ name: 'Everyone’s', color: '#d8ccb4', odds: 0 }, { name: 'Fine', color: '#9bbb55', odds: 50 }, { name: 'Rare', color: '#5b9bd5', odds: 28 }, { name: 'Epic', color: '#b46aff', odds: 14 }, { name: 'Legendary', color: '#ebc152', odds: 6.5 }, { name: 'Mythic', color: '#ff4a6e', odds: 1.5 }];   // odds: of 100 crates
export const SKINS = {
  golem: [{ name: 'Stone' },
    { name: 'Sandstone', tier: 1, cols: ['#6e4a26', '#9a6c38', '#c49352', '#e0b874', '#f6dea6'], gem: ['#fff6d0', '#ffd463', '#e08a2a'] },
    { name: 'Mossback', tier: 1, cols: ['#27391f', '#3d5a2a', '#5c7d38', '#85a350', '#b4c878'], gem: ['#f0ffd0', '#c4f06a', '#6cb83a'], fleck: '#c4e07a', pat: 'drip' },
    { name: 'Frostbound', tier: 2, cols: ['#2e5278', '#4a80aa', '#7cb2d6', '#b4dcf2', '#f2fbff'], gem: ['#ffffff', '#d8f0ff', '#7fb8ff'] },
    { name: 'Rose quartz', tier: 2, cols: ['#6a2a4c', '#9c4870', '#cc7a9c', '#eaaac2', '#ffe0ea'], gem: ['#ffffff', '#ffd1f3', '#ff6ad5'] },
    { name: 'Bone', tier: 1, cols: ['#5c5444', '#8c8268', '#beb490', '#e2dab8', '#fbf6e0'], gem: ['#ffffff', '#ffb8a0', '#d9493b'] },
    { name: 'Tiger', tier: 3, cols: ['#7a3a10', '#b85e18', '#e8892a', '#ffae48', '#ffe0a0'], gem: ['#ffffff', '#fff0a8', '#ebc152'], fleck: '#2a1a14', pat: 'stripes' },
    { name: 'Cobalt check', tier: 3, cols: ['#1a2c6a', '#28469c', '#3c68cc', '#6c98ee', '#c0dcff'], gem: ['#ffffff', '#fff0a8', '#ebc152'], fleck: '#e8f0ff', pat: 'check' },
    { name: 'Molten', tier: 4, cols: ['#1d1416', '#33201f', '#4a2c26', '#6a3a2a', '#ff8a2b'], gem: ['#fff6d0', '#ffd463', '#ff5a1e'], fleck: '#ff7a2b', every: 9 },
    { name: 'Solid gold', tier: 4, cols: ['#7a4a10', '#b0761a', '#e2ac34', '#ffd463', '#fff6c8'], gem: ['#ffffff', '#ffc8d0', '#e03a4a'], fleck: '#ffffff', pat: 'shine' },
    { name: 'Starforged', tier: 5, cols: ['#141432', '#22224e', '#343674', '#4e52a0', '#8c92e0'], gem: ['#ffffff', '#ffe8ff', '#ff8fe0'], fleck: '#ffffff', every: 21 },
    { name: 'Copper', tier: 1, cols: ['#5a2a18', '#8c4a28', '#c0703c', '#e09a64', '#f8d0a8'], gem: ['#f0fffc', '#a8f0e4', '#3cc4b8'], fleck: '#6cc4a8', pat: 'drip' },
    { name: 'Cookie', tier: 2, cols: ['#7a4a22', '#a8703a', '#d09a58', '#e8c084', '#fae4b8'], gem: ['#ffffff', '#ffd1e0', '#ff82ac'], fleck: '#4a2814', pat: 'spots' },
    { name: 'Slime', tier: 2, cols: ['#1c5a2c', '#2c8a3c', '#4cc04c', '#8ce86a', '#dcffb0'], gem: ['#ffffff', '#f0ffd0', '#c4f06a'], fleck: '#c8ff8c', pat: 'drip' },
    { name: 'Cow', tier: 3, cols: ['#8c8478', '#bcb4a6', '#e2dccf', '#f6f2ea', '#ffffff'], gem: ['#ffffff', '#ffd1dc', '#ff8fa8'], fleck: '#2c2628', pat: 'patches' },
    { name: 'Candy cane', tier: 3, cols: ['#a89c98', '#cfc6c0', '#efe8e2', '#fbf8f4', '#ffffff'], gem: ['#f0ffe8', '#a8f08a', '#3cb84a'], fleck: '#e0364a', pat: 'stripes' },
    { name: 'Poison', tier: 4, cols: ['#161a14', '#242c20', '#36422e', '#4c5c3e', '#a4ff3c'], gem: ['#fbffd8', '#d4ff5a', '#86e01c'], fleck: '#9cff2c', pat: 'drip' },
    { name: 'Rainbow', tier: 5, gem: ['#ffffff', '#fff6d0', '#ffe07a'], bands: RAINBOW.map(r => [r[4], r[3], r[2], r[1], '#ffffff']) }],
  build: [{ name: 'Plain' }],                              // (no building skins any more, 0.12.0. The place stays: a look's skins go by their order, on older pages too)
  fire: [{ name: 'Fire' },
    { name: 'Emerald', tier: 1, cols: ['#f2ffe0', '#c4f58a', '#7ddc4a', '#46b83a', '#23802e', '#123f1c'] },
    { name: 'Azure', tier: 1, cols: ['#f0fbff', '#b0e4ff', '#5cb8ff', '#2f86f0', '#2450b4', '#14265c'] },
    { name: 'Rose', tier: 2, cols: ['#fff4fa', '#ffc4e2', '#ff82bc', '#f04a94', '#b02868', '#561234'] },
    { name: 'Arcane', tier: 2, cols: ['#fbf4ff', '#e0c0ff', '#b880ff', '#8a4cf0', '#5c2ab8', '#2c145e'] },
    { name: 'Autumn leaves', tier: 2, bit: 'leaf', cols: ['#fff2c0', '#f6c04a', '#e08a2a', '#c05a1e', '#8a3218', '#4a1c12'] },
    { name: 'Cherry blossom', tier: 3, bit: 'petal', cols: ['#ffffff', '#ffe0ec', '#ffb8d4', '#f48ab4', '#c85a88', '#6a2c4c'] },
    { name: 'Snowball', tier: 3, bit: 'flake', cols: ['#ffffff', '#f2fbff', '#cfeaff', '#9ccdf0', '#6a9cc8', '#35587c'] },
    { name: 'Shadow', tier: 4, cols: ['#ffffff', '#d8b0ff', '#7a2ad0', '#3c1466', '#241038', '#0e0816'] },
    { name: 'Shooting star', tier: 4, bit: 'star', cols: ['#ffffff', '#fff6b0', '#ffd463', '#7a9cff', '#3c50c0', '#181f5e'] },
    { name: 'Rainbow', tier: 5, sets: RAINBOW },
    { name: 'Mint', tier: 1, cols: ['#f4fffa', '#c0ffe4', '#6ef0c0', '#30c498', '#1c7e68', '#0e3e38'] },
    { name: 'Poison', tier: 2, bit: 'bubble', cols: ['#fbffd8', '#dcff6a', '#a4f02c', '#66b81c', '#3a6c1c', '#1c3414'] },
    { name: 'Lucky clover', tier: 3, bit: 'clover', cols: ['#fbffe8', '#c4f58a', '#6cd04c', '#3a9c3c', '#226a30', '#103a20'] },
    { name: 'Bats', tier: 3, bit: 'bat', cols: ['#fff0d0', '#ffae48', '#8a4cc8', '#5a2a94', '#38185e', '#180a2c'] },
    { name: 'Ghost fire', tier: 4, bit: 'ghost', cols: ['#ffffff', '#e4fff8', '#a0f4ec', '#54bcd0', '#2c6e94', '#142c48'] },
    { name: 'Butterflies', tier: 4, bit: 'butterfly', cols: ['#ffffff', '#ffe28a', '#ff9a5c', '#e05a9c', '#8a3aa8', '#3a1658'] },
    { name: 'Aurora', tier: 5, sets: AURORA }],
  magic: [{ name: 'Plain magic' },
    { name: 'Amber', tier: 1, cols: ['#fff6d0', '#ffd48a', '#e8963a', '#9c5419'] },
    { name: 'Tide', tier: 1, cols: ['#f0fffc', '#a8f0e4', '#3cc4b8', '#1d6e7a'] },
    { name: 'Crimson', tier: 2, cols: ['#fff0f0', '#ff9c9c', '#e03a4a', '#7e1830'] },
    { name: 'Orchid', tier: 2, cols: ['#fff4ff', '#ffb8f4', '#e05ccc', '#7a2a84'] },
    { name: 'Frostfire', tier: 4, sets: [['#ffffff', '#d8f4ff', '#6cc4ff', '#2450b4'], ['#ffffff', '#ffe0a0', '#ff8a3c', '#a8301e']] },
    { name: 'Woodland', tier: 2, bit: 'leaf', cols: ['#f6ffd8', '#c8e86a', '#7fae3a', '#48662a'] },
    { name: 'Blossom', tier: 3, bit: 'petal', cols: ['#ffffff', '#ffe0ec', '#ff9cc4', '#a83a6c'] },
    { name: 'Heartfelt', tier: 3, bit: 'heart', cols: ['#fff0f4', '#ffb0c4', '#ff5a80', '#a01c44'] },
    { name: 'Starlight', tier: 4, bit: 'star', cols: ['#ffffff', '#cfd8ff', '#5a68d8', '#1e2260'] },
    { name: 'Rainbow', tier: 5, sets: RAINBOW.map(r => [r[0], r[1], r[2], r[4]]) },
    { name: 'Citrus', tier: 1, cols: ['#fdffe0', '#f0f58a', '#c8d83c', '#7a8a1c'] },
    { name: 'Moonlight', tier: 1, cols: ['#ffffff', '#e4e8f4', '#a8b4d0', '#5a6484'] },
    { name: 'Bubbles', tier: 2, bit: 'bubble', cols: ['#ffffff', '#d4f6ff', '#7ccff0', '#3a86b8'] },
    { name: 'Melody', tier: 3, bit: 'note', cols: ['#fff8e0', '#ffd98a', '#f0a03c', '#8a4c9c'] },
    { name: 'Bats', tier: 3, bit: 'bat', cols: ['#f4e4ff', '#c49af0', '#7a48b8', '#341858'] },
    { name: 'Butterflies', tier: 4, bit: 'butterfly', cols: ['#ffffff', '#ffe28a', '#ff8ac0', '#7a3ab0'] },
    { name: 'Aurora', tier: 5, sets: AURORA.map(r => [r[0], r[1], r[2], r[4]]) }],
};
// Auras (only Legendary and Mythic: Connor wants them rare): round you as you go about (drawAura in client/skins.js). cols: brightest to deepest. move: rise (up from your feet), orbit (round you), fall, bolt.
SKINS.aura = [{ name: 'None' },
  { name: 'Embers', tier: 4, move: 'rise', cols: ['#fff0b0', '#ffb347', '#ff7a2b', '#d9493b'] },
  { name: 'Fireflies', tier: 4, move: 'orbit', cols: ['#fbffd0', '#d8f06a', '#9bbb55', '#4e6e2b'] },
  { name: 'Falling leaves', tier: 4, move: 'fall', bit: 'leaf', cols: ['#fff2c0', '#f6b04a', '#d9742a', '#8a3218'] },
  { name: 'Snowfall', tier: 4, move: 'fall', bit: 'flake', cols: ['#ffffff', '#f2fbff', '#a8d8f8', '#5a94c8'] },
  { name: 'Petals', tier: 4, move: 'orbit', bit: 'petal', cols: ['#ffffff', '#ffe0ec', '#ff9cc4', '#c85a88'] },
  { name: 'Lovestruck', tier: 4, move: 'rise', bit: 'heart', cols: ['#fff0f4', '#ffb0c4', '#ff5a80', '#a01c44'] },
  { name: 'Storm', tier: 5, move: 'bolt', cols: ['#ffffff', '#cfe4ff', '#7aa8ff', '#3a50c8'] },
  { name: 'Halo of stars', tier: 5, move: 'orbit', bit: 'star', cols: ['#ffffff', '#fff6b0', '#ffd463', '#b8862a'] },
  { name: 'Void', tier: 5, move: 'rise', cols: ['#f0d8ff', '#b46aff', '#6a24c0', '#1e0c38'] },
  { name: 'Bubbles', tier: 4, move: 'rise', bit: 'bubble', cols: ['#ffffff', '#d4f6ff', '#7ccff0', '#3a86b8'] },
  { name: 'Butterflies', tier: 4, move: 'orbit', bit: 'butterfly', cols: ['#ffffff', '#ffd98a', '#ff8ac0', '#7a3ab0'] },
  { name: 'Melody', tier: 4, move: 'rise', bit: 'note', cols: ['#fff8e0', '#ffe28a', '#f0a03c', '#8a4c1c'] },
  { name: 'Bat swarm', tier: 4, move: 'orbit', bit: 'bat', cols: ['#e4d0ff', '#9a6ad0', '#54308a', '#1c0c34'] },
  { name: 'Haunted', tier: 5, move: 'orbit', bit: 'ghost', cols: ['#ffffff', '#f0fffc', '#a8f0ec', '#2c4a64'] },
  { name: 'Rainbow', tier: 5, move: 'orbit', bit: 'star', sets: RAINBOW.map(r => [r[0], r[1], r[2], r[4]]) }];
// Weapon trails: the sweep behind your swings and the streak behind your arrows (drawSlash and drawStreak in client/skins.js). cols: the edge, then inward.
SKINS.trail = [{ name: 'Plain' },
  { name: 'Ember', tier: 1, cols: ['#fff0c0', '#ffae48', '#e8632a', '#8a2c1a'] },
  { name: 'Tide', tier: 1, cols: ['#f0fffc', '#8af0e4', '#30b8b4', '#1d5e74'] },
  { name: 'Moss', tier: 1, cols: ['#fbffe0', '#c4e86a', '#7aae3a', '#3e5e24'] },
  { name: 'Violet', tier: 2, cols: ['#fbf4ff', '#d8b0ff', '#9a5cf0', '#4c2494'] },
  { name: 'Coral', tier: 2, cols: ['#fff4f0', '#ffb8a4', '#ff6c6a', '#9c2c4c'] },
  { name: 'Leaves', tier: 2, bit: 'leaf', cols: ['#fff2c0', '#f6b04a', '#d9742a', '#8a3218'] },
  { name: 'Petals', tier: 3, bit: 'petal', cols: ['#ffffff', '#ffe0ec', '#ff9cc4', '#c85a88'] },
  { name: 'Frost', tier: 3, bit: 'flake', cols: ['#ffffff', '#e4f6ff', '#94ccf4', '#4a7eb4'] },
  { name: 'Hearts', tier: 3, bit: 'heart', cols: ['#fff0f4', '#ffb0c4', '#ff5a80', '#a01c44'] },
  { name: 'Bats', tier: 3, bit: 'bat', cols: ['#f4e4ff', '#b48ae8', '#6a3ca8', '#281048'] },
  { name: 'Stardust', tier: 4, bit: 'star', cols: ['#ffffff', '#fff6b0', '#ffd463', '#6a70e0'] },
  { name: 'Butterflies', tier: 4, bit: 'butterfly', cols: ['#ffffff', '#ffd98a', '#ff8ac0', '#7a3ab0'] },
  { name: 'Rainbow', tier: 5, sets: RAINBOW.map(r => [r[0], r[1], r[2], r[4]]) }];
// Headwear that only comes out of crates: worn in place of what you have on (hat: its shape, in client/body.js). Customize has it under Headwear.
SKINS.head = [{ name: 'None' },
  { name: 'Straw hat', tier: 1, hat: 'straw' }, { name: 'Laurel wreath', tier: 1, hat: 'laurel' },
  { name: 'Flower crown', tier: 2, hat: 'flower' }, { name: 'Fox ears', tier: 2, hat: 'fox' }, { name: 'Party hat', tier: 2, hat: 'party' },
  { name: 'Bunny ears', tier: 3, hat: 'bunny' }, { name: 'Witch hat', tier: 3, hat: 'witch' }, { name: 'Top hat', tier: 3, hat: 'tophat' }, { name: 'Santa hat', tier: 3, hat: 'santa' },
  { name: 'Champion’s helm', tier: 4, hat: 'plume' }, { name: 'Antlers', tier: 4, hat: 'antlers' }, { name: 'Halo', tier: 5, hat: 'halo' }];
export const SKIN_KINDS = Object.keys(SKINS);
// The look to draw from saved choices. team (one of TEAMS): wear its colour on the tunic, your outfit colour as trim.
export function lookFrom(c = {}, team = null) {
  const pick = k => { const o = CUSTOM[k].options, i = Number.isInteger(c[k]) && c[k] >= 0 && c[k] < o.length ? c[k] : DEFAULT_LOOK[k]; return o[i]; };
  const outfit = pick('outfit'), skins = SKIN_KINDS.map(k => (Number.isInteger(c[k]) && c[k] > 0 && c[k] < SKINS[k].length ? c[k] : 0));
  return { body: pick('body'), style: pick('style'), skin: pick('skin'), hair: pick('hair'), eyes: pick('eyes'), hat: SKINS.head[skins[SKIN_KINDS.indexOf('head')]].hat || pick('hat'),
    tunic: team ? [team.color, team.shade] : outfit, trim: team ? outfit[0] : '#5a3a22', outfit, ...(skins.some(Boolean) ? { skins } : {}) };
}

// Looks: a skin tone and hair each; the tunic is the team's colour.
export const LOOKS = {
  skin: [['#e8b796', '#b97f5f'], ['#d9a27a', '#a8714e'], ['#b98257', '#8a5a34'], ['#8a5a3a', '#5e3a22'], ['#f0c8a8', '#c99a7a']],
  hair: [['#5a3a22', '#3a2416'], ['#2a2420', '#14100e'], ['#a8742a', '#7a5218'], ['#d8b860', '#a8884a'], ['#8a3a1e', '#5a2410'], ['#c8c0b0', '#8f877a']],
  tunic: [['#4f8fc7', '#2c5684'], ['#7fa548', '#4e6e2b'], ['#9a6bc0', '#5a3b78'], ['#cf6a2f', '#86391a']],
  you: ['#cf6a2f', '#86391a'],
};
