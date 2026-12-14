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
  bow:    { name: 'Bow',    kind: 'bow', minDmg: 9, maxDmg: 34, drawTime: 0.75, minSpeed: 230, maxSpeed: 400, minRange: 190, maxRange: 340,
            recover: 0.3, drawMove: 0.5, knock: 60, sfx: 'bow' },
};
export const WEAPON_IDS = ['sword', 'spear', 'axe', 'bow', 'dagger'];
export const LOADOUT = ['sword', 'spear', 'axe', 'bow', 'dagger'];   // what you can choose to come back with
// How much a bot values each weapon (before rarity). Fists are almost nothing.
export const WEAPON_VALUE = { fists: 0.35, dagger: 0.85, sword: 1, spear: 1, axe: 1.05, bow: 1 };

export const RARITY = [
  { name: 'Common',    mult: 1,    color: '#d8ccb4' },
  { name: 'Fine',      mult: 1.12, color: '#9bbb55' },
  { name: 'Rare',      mult: 1.25, color: '#5b9bd5' },
  { name: 'Legendary', mult: 1.4,  color: '#ebc152' },
];

// Things you carry. Heals take time to use; armor is put on at once; firebombs are thrown.
export const ITEMS = {
  herb:   { name: 'Herbs',  heal: 25, useTime: 1.3, max: 6 },
  elixir: { name: 'Elixir', heal: 70, useTime: 3.2, max: 3 },
  fire:   { name: 'Firebomb', max: 3 },
  scraps: { name: 'Leather scraps', armor: 25 },
  plate:  { name: 'Bronze plate',   armor: 50 },
};

// Building. Pieces sit on the tile grid inside your fort's area. kind numbers are what the map stores.
// door: your team walks through it. slit: your team's arrows and spears go through it, nobody walks through.
export const PIECES = {
  wall:   { kind: 1, name: 'Wooden wall', cost: { wood: 20 }, hp: 240, mat: 'wood' },
  stone:  { kind: 2, name: 'Stone wall',  cost: { stone: 25 }, hp: 700, mat: 'stone' },
  door:   { kind: 3, name: 'Door',        cost: { wood: 30 }, hp: 280, mat: 'wood' },
  slit:   { kind: 4, name: 'Arrow slit',  cost: { stone: 15, wood: 10 }, hp: 480, mat: 'stone' },
  hearth: { kind: 5, name: 'Hearth', hp: 1300, mat: 'hearth' },
};
export const BUILD_MENU = ['wall', 'stone', 'door', 'slit'];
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
export const LOOT = {
  chest:  { rarity: [40, 40, 17, 3], rolls: [{ weapon: 60, scraps: 20, plate: 5, herb: 15 }, { herb: 45, elixir: 8, scraps: 20, weapon: 17, fire: 10 }] },
  big:    { rarity: [5, 40, 42, 13], rolls: [{ weapon: 100 }, { herb: 30, elixir: 15, scraps: 25, plate: 30 }, { fire: 55, herb: 45 }] },
  ship:   { rarity: [0, 0, 62, 38] },
};
export const SHIPMENT = { weapons: WEAPON_WEIGHTS, extras: ['plate', 'fire', 'fire', 'herb', 'elixir'] };

// Short, plain names for bots.
export const NAMES = ['Ash', 'Bea', 'Cole', 'Dex', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jax', 'Kit', 'Lou', 'Max', 'Nell',
  'Oz', 'Pip', 'Quinn', 'Rex', 'Sky', 'Tess', 'Uma', 'Vic', 'Wren', 'Yuri', 'Zed', 'Ada', 'Bo', 'Cy', 'Dot', 'Ezra',
  'Flo', 'Gil', 'Hux', 'Ike', 'Jo', 'Kai', 'Lux', 'Mo', 'Nico', 'Otto', 'Pia', 'Ray', 'Sol', 'Tam', 'Vi', 'Wes', 'Ari',
  'Bex', 'Cal', 'Dee', 'Finn', 'Gem', 'Hank', 'Iris', 'June', 'Kip', 'Lars', 'Mae', 'Ned', 'Ora', 'Pax', 'Rue'];

// Looks: a skin tone and hair each; the tunic is the team's colour.
export const LOOKS = {
  skin: [['#e8b796', '#b97f5f'], ['#d9a27a', '#a8714e'], ['#b98257', '#8a5a34'], ['#8a5a3a', '#5e3a22'], ['#f0c8a8', '#c99a7a']],
  hair: [['#5a3a22', '#3a2416'], ['#2a2420', '#14100e'], ['#a8742a', '#7a5218'], ['#d8b860', '#a8884a'], ['#8a3a1e', '#5a2410'], ['#c8c0b0', '#8f877a']],
  tunic: [['#4f8fc7', '#2c5684'], ['#7fa548', '#4e6e2b'], ['#9a6bc0', '#5a3b78'], ['#cf6a2f', '#86391a']],
  you: ['#cf6a2f', '#86391a'],
};
