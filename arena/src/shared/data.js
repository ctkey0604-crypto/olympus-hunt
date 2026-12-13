// CONTENT AS DATA: weapons, items, rarities, sponsors, loot tables and names.
// A new weapon is a new row here (plus a drawing in client/art.js), not new game logic.

// Melee timing: windup (you can still turn), active (it hits), recover (you're open). Damage is per hit.
// reach: how far it hits; arc: how wide (in radians, 3.14 = a half circle); moveMul: walking speed while swinging;
// knock: how hard it pushes; lunge: a small step forward as it lands.
export const WEAPONS = {
  fists:  { name: 'Fists',  kind: 'melee', dmg: 7,  reach: 15, arc: 1.7, windup: 0.05, active: 0.07, recover: 0.22, moveMul: 0.8,  knock: 70,  lunge: 40, sfx: 'punch' },
  dagger: { name: 'Dagger', kind: 'melee', dmg: 10, reach: 18, arc: 1.5, windup: 0.04, active: 0.07, recover: 0.17, moveMul: 0.85, knock: 55,  lunge: 55, sfx: 'swing' },
  sword:  { name: 'Sword',  kind: 'melee', dmg: 18, reach: 24, arc: 2.3, windup: 0.09, active: 0.09, recover: 0.27, moveMul: 0.6,  knock: 110, lunge: 60, sfx: 'swing' },
  spear:  { name: 'Spear',  kind: 'melee', dmg: 23, reach: 36, arc: 0.6, windup: 0.14, active: 0.1,  recover: 0.36, moveMul: 0.55, knock: 150, lunge: 40, sfx: 'thrust' },
  axe:    { name: 'Axe',    kind: 'melee', dmg: 38, reach: 25, arc: 2.6, windup: 0.32, active: 0.1,  recover: 0.5,  moveMul: 0.4,  knock: 230, lunge: 50, sfx: 'heavy' },
  // Bow: hold to draw, let go to shoot. A tap is a quick weak shot; a full draw flies faster, further and hits much harder.
  bow:    { name: 'Bow',    kind: 'bow', minDmg: 9, maxDmg: 34, drawTime: 0.75, minSpeed: 230, maxSpeed: 400, minRange: 190, maxRange: 340,
            recover: 0.3, drawMove: 0.5, knock: 60, sfx: 'bow' },
};
export const WEAPON_IDS = ['dagger', 'sword', 'spear', 'axe', 'bow'];
// How much a bot values each weapon (before rarity). Fists are almost nothing.
export const WEAPON_VALUE = { fists: 0.35, dagger: 0.85, sword: 1, spear: 1, axe: 1.05, bow: 1 };

export const RARITY = [
  { name: 'Common',    mult: 1,    color: '#d8ccb4' },
  { name: 'Fine',      mult: 1.12, color: '#9bbb55' },
  { name: 'Rare',      mult: 1.25, color: '#5b9bd5' },
  { name: 'Legendary', mult: 1.4,  color: '#ebc152' },
];

// Things you carry. Heals take time to use; armor is put on at once.
export const ITEMS = {
  herb:   { name: 'Herbs',  heal: 25, useTime: 1.3, max: 6 },
  elixir: { name: 'Elixir', heal: 70, useTime: 3.2, max: 3 },
  scraps: { name: 'Leather scraps', armor: 25 },
  plate:  { name: 'Bronze plate',   armor: 50 },
};

// Sponsors: the city-state you compete for. Each gives a passive bonus (mods) and fills your shipments its own way.
// mods: meleeDmg, bowDmg, drawSpeed, speed, dashCd, startArmor, armorGain, healSpeed, healAmt, favor, shipCost
export const SPONSORS = {
  sparta:    { name: 'Sparta',    color: '#c0412e', bonus: 'Melee hits 12% harder', mods: { meleeDmg: 1.12 },
               ship: { weapons: { axe: 3, sword: 3, spear: 2 }, extras: ['plate', 'herb', 'herb'] } },
  athens:    { name: 'Athens',    color: '#5b9bd5', bonus: 'Start with 25 armor; armor gives 20% more', mods: { startArmor: 25, armorGain: 1.2 },
               ship: { weapons: { spear: 4, sword: 2 }, extras: ['plate', 'plate', 'herb'] } },
  crete:     { name: 'Crete',     color: '#57c2b0', bonus: 'Bows hit 15% harder and draw 15% faster', mods: { bowDmg: 1.15, drawSpeed: 1.15 },
               ship: { weapons: { bow: 6, dagger: 1 }, extras: ['scraps', 'herb', 'herb'] } },
  thessaly:  { name: 'Thessaly',  color: '#d9822b', bonus: '8% faster; dash recharges 25% sooner', mods: { speed: 1.08, dashCd: 0.75 },
               ship: { weapons: { dagger: 3, sword: 2, bow: 1 }, extras: ['scraps', 'herb', 'elixir'] } },
  epidaurus: { name: 'Epidaurus', color: '#9bbb55', bonus: 'Heal 40% faster; heals restore 20% more', mods: { healSpeed: 1.4, healAmt: 1.2 },
               ship: { weapons: { sword: 2, spear: 2, bow: 2 }, extras: ['elixir', 'elixir', 'herb', 'scraps'] } },
  corinth:   { name: 'Corinth',   color: '#ebc152', bonus: '30% more Favor; shipments cost 20% less', mods: { favor: 1.3, shipCost: 0.8 },
               ship: { weapons: { sword: 1, spear: 1, axe: 1, bow: 1, dagger: 1 }, extras: ['plate', 'herb'] } },
};
export const SPONSOR_IDS = Object.keys(SPONSORS);
export const mod = (f, key, base = 1) => { const s = SPONSORS[f.sponsor]; return s && s.mods[key] !== undefined ? s.mods[key] : base; };

// Loot tables. rarity: chances of Common, Fine, Rare, Legendary. Each roll is one item.
export const WEAPON_WEIGHTS = { dagger: 3, sword: 3, spear: 2.5, axe: 2, bow: 2.5 };
export const LOOT = {
  chest:  { rarity: [55, 32, 11, 2], rolls: [{ weapon: 70, scraps: 20, plate: 4, herb: 6 }, { herb: 50, elixir: 8, scraps: 22, weapon: 20 }] },
  big:    { rarity: [12, 45, 34, 9], rolls: [{ weapon: 100 }, { herb: 40, elixir: 15, scraps: 25, plate: 20 }, { herb: 60, scraps: 40 }] },
  feast:  { rarity: [0, 20, 50, 30], rolls: [{ weapon: 100 }, { elixir: 60, plate: 40 }, { herb: 70, plate: 30 }] },
  ground: { rarity: [65, 30, 5, 0],  rolls: [{ weapon: 100 }] },
  ship:   { rarity: [0, 0, 62, 38] },
};

// Greek names for bots (people, not gods).
export const NAMES = ['Kallias', 'Thalia', 'Doros', 'Ione', 'Nikias', 'Phaedra', 'Leandros', 'Myrto', 'Theron', 'Xanthe',
  'Damon', 'Eirene', 'Lykos', 'Melina', 'Orestes', 'Stavros', 'Zoe', 'Ariston', 'Chloe', 'Demos', 'Galene', 'Hektor',
  'Iason', 'Kleon', 'Lysandra', 'Milo', 'Nysa', 'Pelias', 'Sophia', 'Timon', 'Xenia', 'Yannis', 'Zeno', 'Agatha',
  'Basil', 'Kyra', 'Dion', 'Elpis', 'Phoebe', 'Gaios', 'Helena', 'Ilias', 'Kassia', 'Mikos', 'Nikandros', 'Petra',
  'Sappho', 'Thekla', 'Vasos', 'Alexis', 'Daphne', 'Evander', 'Irene', 'Korinna', 'Lukas', 'Maia', 'Philon', 'Rhodope'];

// Looks: each fighter gets a skin tone, hair and tunic. Your own tunic is always the clay red.
export const LOOKS = {
  skin: [['#e8b796', '#b97f5f'], ['#d9a27a', '#a8714e'], ['#b98257', '#8a5a34'], ['#8a5a3a', '#5e3a22'], ['#f0c8a8', '#c99a7a']],
  hair: [['#5a3a22', '#3a2416'], ['#2a2420', '#14100e'], ['#a8742a', '#7a5218'], ['#d8b860', '#a8884a'], ['#8a3a1e', '#5a2410'], ['#c8c0b0', '#8f877a']],
  tunic: [['#4f8fc7', '#2c5684'], ['#7fa548', '#4e6e2b'], ['#9a6bc0', '#5a3b78'], ['#57c2b0', '#2c7a70'], ['#d9822b', '#9c5419'],
          ['#e9c04f', '#a8842a'], ['#a7adb3', '#636a72'], ['#8a5a34', '#5a3a22'], ['#f3e9d4', '#c2b293'], ['#3a3a48', '#22222c']],
  you: ['#cf6a2f', '#86391a'],
};
