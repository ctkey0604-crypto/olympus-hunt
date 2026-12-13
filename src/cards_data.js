// Made by olympus-cards/build.py from olympus-cards/shared/cards_data.js. Edit that file and build, not this one.
/* ============================== CARD DATA (shared) ==============================
   The one list of card sets, rarities and pack odds. Three places use it, so they always agree:
   - the Trading Cards page (olympus-cards/build.py joins it in),
   - Olympus Hunt's server, which rolls every pack (build.py writes it out as src/cards_data.js),
   - Brick & Coin, later, through Olympus Hunt's server.
   Plain data and pure functions only: no page, no server. Card ids are unique across every set.
   ========================================================================== */

// Rarities. Each is a frame material, from pottery clay up to ichor (the golden blood of the gods).
// base/lo/hi: the frame's colour, shade and light edge. glow: the light the card gives off before it turns over.
const RAR = {
  C: { name: 'Common',   mat: 'Clay',   rank: 0, base: '#cf6a2f', lo: '#86391a', hi: '#f09a5a', ink: '#1a1210', glow: '#f0e4cc', holo: '' },
  U: { name: 'Uncommon', mat: 'Bronze', rank: 1, base: '#b98a4a', lo: '#6b4a22', hi: '#f0c888', ink: '#24160c', glow: '#f0c888', holo: '' },
  R: { name: 'Rare',     mat: 'Silver', rank: 2, base: '#aab4c0', lo: '#5a6472', hi: '#f2f6fa', ink: '#141a22', glow: '#9fd0ff', holo: 'art' },
  E: { name: 'Epic',     mat: 'Gold',   rank: 3, base: '#e6b844', lo: '#8f6c1c', hi: '#fff2b8', ink: '#2a1e08', glow: '#ffcf4a', holo: 'art2' },
  M: { name: 'Mythic',   mat: 'Ichor',  rank: 4, base: '#fff0c0', lo: '#c99a2e', hi: '#ffffff', ink: '#2a1e08', glow: '#fff4d0', holo: 'full' },
  // Divine (12 Dec 2026): above Mythic, two a set, in about 1 pack in 150. Numbered past the end of the set (61/60, 62/60), so
  // a set is complete without them, and the forge can't make them: they only come out of packs, or in a trade.
  D: { name: 'Divine',   mat: 'Starlight', rank: 5, base: '#2c2560', lo: '#100c2a', hi: '#e4ecff', ink: '#100c2a', glow: '#d4c8ff', holo: 'divine' },
};
const RARS = ['C', 'U', 'R', 'E', 'M', 'D'];

// A pack: five slots, each a chance of each rarity. The best card always comes out last.
const SLOTS = [
  { C: 1 },
  { C: 1 },
  { C: .88, U: .12 },
  { U: .82, R: .18 },
  { R: .7133, E: .21, M: .07, D: .0067 },
];
const FOIL = .05;                       // any card, any slot
// Gilded (12 Dec 2026): about 1 card in 1,000 comes out gilded, any card in any slot (instead of foil). The server numbers
// every gilded copy of a card in the order they're pulled (Gilded Zeus No. 3), and the number goes with it in a trade.
const GILD = .001;
const PACK_PRICE = 100;                 // coins, for every series
// A grand pack (13 Dec 2026, Connor: "bigger expensive gem packs", "a chance it can pay back, but not much", "risk to reward"):
// eight cards for gems only, the last always Epic or better, a Divine in about 1 in 20, and more shine: a foil 1 card in 4,
// a gilded one 1 card in 100. Selling all of one brings back about 40% of its price on average (tools/pack_sim.js), so it's a
// gamble that loses on the whole: about 1 in 15 pays for itself, 1 in 60 doubles it, 1 in 2,500 brings back ten times.
// Up to perDay a day (midnight UTC).
const GRAND = {
  gems: 500, perDay: 2, foil: .25, gild: .01,
  slots: [
    { C: 1 },
    { C: 1 },
    { C: .6, U: .4 },
    { U: 1 },
    { U: .5, R: .5 },
    { R: 1 },
    { R: .55, E: .35, M: .09, D: .01 },
    { E: .7, M: .26, D: .04 },
  ],
};
const PITY = 40;                        // a player who opens PITY - 1 packs of a set without a Mythic gets one in the next

/* ---- gems (PLAN.md section 4): spare cards sell for gems; gems forge missing cards and buy power-ups ----
   Balance (node olympus-cards/tools/pack_sim.js): a player has about 70 gems after 10 packs, 450 after 30, then makes about
   30 a pack, which is about 35 a day in each game once the achievements are done. Power-ups cost about 3 gems for each minute
   of play they save: a small one is about a day's gems, a weekly one about four or five days'. */
const SELL = { C: 1, U: 3, R: 10, E: 30, M: 120, D: 600 };    // gems for one spare
const FOIL_SELL = 3;                                   // a foil spare sells for three times as much
const GILD_SELL = 10;                                  // a gilded one for ten times as much
const FORGE = { C: 10, U: 25, R: 60, E: 150, M: 500 }; // gems to make a card you don't have yet (never a Divine)

// Power-ups, bought with gems. Buying one makes a grant on the server; the game it's for applies it the next time it can,
// and keeps the grant's id in its save so it can never apply twice. A limit is per day or per week (midnight UTC; weeks start
// on Monday). Brick & Coin's never give cash or shares and never touch the market: they only speed up your own company.
const POWERUPS = {
  oh: [
    { id: 'oh_potions',  name: 'Potion bundle',     gems: 25,  limit: 3, per: 'day',  icon: 'potion', text: 'One of each potion: health, strength and speed, up to the three of each you can carry.' },
    { id: 'oh_purse',    name: 'Purse of drachmae', gems: 30,  limit: 2, per: 'day',  icon: 'purse',  text: 'Drachmae worth about one hunt’s pay on your rank.' },
    { id: 'oh_crate',    name: 'Material crate',    gems: 45,  limit: 1, per: 'day',  icon: 'crate',  text: 'Five parts from hunts you’ve cleared on your rank.' },
    { id: 'oh_blessing', name: 'Hestia’s blessing', gems: 25,  limit: 1, per: 'day',  icon: 'flame',  text: 'Get back up once the next time you fall in a hunt (not in the Coliseum). It waits if a blessing is already on you.' },
    { id: 'oh_favour',   name: 'Titan’s Favour',    gems: 150, limit: 1, per: 'week', icon: 'titan',  text: 'Double parts from the next 5 hunts you win.' },
  ],
  bc: [
    { id: 'bc_rush',     name: 'Rush',              gems: 30,  limit: 3, per: 'day',  icon: 'bolt',   text: 'Your buildings run twice as fast for your next 10 minutes of play.' },
    { id: 'bc_orders',   name: 'New orders',        gems: 20,  limit: 3, per: 'day',  icon: 'scroll', text: 'Every empty slot on the orders board fills right away (from Level 2).' },
    { id: 'bc_overtime', name: 'Overtime',          gems: 45,  limit: 1, per: 'day',  icon: 'moon',   text: 'The next time you close the game, your companies keep earning for up to 4 hours instead of 2.' },
    { id: 'bc_golden',   name: 'Golden Hour',       gems: 150, limit: 1, per: 'week', icon: 'sun',    text: 'Your buildings run twice as fast for your next hour of play.' },
  ],
};
const POWERUP = Object.fromEntries(Object.values(POWERUPS).flat().map(p => [p.id, p]));

// Trades between players: card for card (no coins or gems), spares only, up to 5 cards a side, and close in value (tradeFair).
// Both players need some play behind them, so a new account can't pass its welcome packs on.
const TRADE = { max: 5, perDay: 5, open: 10, days: 3, minPacks: 5, minEarned: 300 };

// Olympus Hunt, Series I: Olympus. Sprites are Olympus Hunt's own (olympus-cards/build.py copies its art code).
// spr: the sprite (when it isn't the id). bg: the scene behind the art (SCENES in olympus-cards/src/20_cards.js).
// grp: the god chapter it first turns up in, for collections. big: drawn bigger in the game, so a step bigger on its card.
// title: shown above the flavour text, for gods (their titles in the game).
const OH1 = [
  // Common: the monsters you meet first and most
  { id: 'bandit',       name: 'Bandit',            r: 'C', kind: 'Monster', grp: 'hermes',     bg: 'road',       txt: 'Works the Delphi Road. Takes your coin, then your cloak.' },
  { id: 'slinger',      name: 'Slinger',           r: 'C', kind: 'Monster', grp: 'hermes',     bg: 'road',       txt: 'He never comes any closer. He doesn’t need to.' },
  { id: 'bull',         name: 'Sacred Bull',       r: 'C', kind: 'Monster', grp: 'hermes',     bg: 'meadow',     txt: 'One of Apollo’s stolen herd. It only charges in straight lines.' },
  { id: 'wolf',         name: 'Wolf',              r: 'C', kind: 'Monster', grp: 'artemis',    bg: 'night',      txt: 'Where there is one, the pack is already behind you.' },
  { id: 'huntress',     name: 'Huntress',          r: 'C', kind: 'Monster', grp: 'artemis',    bg: 'night',      txt: 'Sworn to Artemis. You hear the arrow before you see her.' },
  { id: 'stag',         name: 'Golden Stag',       r: 'C', kind: 'Monster', grp: 'artemis',    bg: 'meadow',     txt: 'Its antlers are gold. So is its temper.' },
  { id: 'satyr',        name: 'Satyr',             r: 'C', kind: 'Monster', grp: 'dionysus',   bg: 'meadow',     txt: 'Follows Dionysus from feast to feast. Rarely sober.' },
  { id: 'goat',         name: 'Wild Goat',         r: 'C', kind: 'Monster', grp: 'dionysus',   bg: 'meadow',     txt: 'Headbutts first. Never asks questions.' },
  { id: 'panther',      name: 'Panther',           r: 'C', kind: 'Monster', grp: 'dionysus',   bg: 'night',      txt: 'Dionysus’ big cat. When it pounces, it pounces twice.' },
  { id: 'maenad',       name: 'Maenad',            r: 'C', kind: 'Monster', grp: 'dionysus',   bg: 'meadow',     txt: 'She danced all night for Dionysus and isn’t tired yet.' },
  { id: 'owl',          name: 'War Owl',           r: 'C', kind: 'Monster', grp: 'athena',     bg: 'sky',        txt: 'Athena’s eyes in the dark. It swoops without a sound.' },
  { id: 'archer',       name: 'Athenian Archer',   r: 'C', kind: 'Monster', grp: 'athena',     bg: 'temple',     txt: 'Trained on the walls of Athens. Never wastes an arrow.' },
  { id: 'suitor',       name: 'Jealous Suitor',    r: 'C', kind: 'Monster', grp: 'aphrodite',  bg: 'garden',     txt: 'Lovesick and furious. A bad mix.' },
  { id: 'dove',         name: 'Dove',              r: 'C', kind: 'Monster', grp: 'aphrodite',  bg: 'sky',        txt: 'Aphrodite’s bird. Sweet, until it dives at your face.' },
  { id: 'plague',       name: 'Plague Wretch',     r: 'C', kind: 'Monster', grp: 'apollo',     bg: 'road',       txt: 'Struck by one of Apollo’s arrows of sickness. Keep away.' },
  { id: 'spartoi',      name: 'Spartoi',           r: 'C', kind: 'Monster', grp: 'ares',       bg: 'forge',      txt: 'Grown from dragon’s teeth sown in a field. They get back up.' },
  { id: 'crab',         name: 'Crab',              r: 'C', kind: 'Monster', grp: 'poseidon',   bg: 'shore',      txt: 'Every shore has one. The Bay of Crabs has thousands.' },
  { id: 'peacock',      name: 'Peacock',           r: 'C', kind: 'Monster', grp: 'hera',       bg: 'garden',     txt: 'Hera’s bird. Every eye on its tail is watching you.' },
  { id: 'bronze_hound', name: 'Bronze Hound',      r: 'C', kind: 'Monster', grp: 'hephaestus', bg: 'forge',      spr: 'hound', txt: 'Hephaestus built it to guard his forge. It never sleeps.' },
  { id: 'shade',        name: 'Shade',             r: 'C', kind: 'Monster', grp: 'hades',      bg: 'underworld', txt: 'A soul who never paid the ferryman.' },
  { id: 'skeleton',     name: 'Restless Dead',     r: 'C', kind: 'Monster', grp: 'hades',      bg: 'underworld', txt: 'Risen from the Fields of Asphodel, still holding a grudge.' },
  { id: 'eagle',        name: 'Eagle of Zeus',     r: 'C', kind: 'Monster', grp: 'zeus',       bg: 'sky',        txt: 'Zeus’ own eagle. It strikes like a bolt from the blue.' },
  // Uncommon: the tougher ones
  { id: 'centaur',      name: 'Drunken Centaur',   r: 'U', kind: 'Monster', grp: 'dionysus',   bg: 'meadow',     txt: 'Half horse, half man, never invited to weddings.' },
  { id: 'hoplite',      name: 'Hoplite',           r: 'U', kind: 'Monster', grp: 'athena',     bg: 'temple',     txt: 'Bronze shield, bronze spear, bronze nerve.' },
  { id: 'eros',         name: 'Eros',              r: 'U', kind: 'Monster', grp: 'aphrodite',  bg: 'garden',     txt: 'One of his arrows makes you fall in love. The rest just hurt.' },
  { id: 'sun_archer',   name: 'Sun Archer',        r: 'U', kind: 'Monster', grp: 'apollo',     bg: 'road',       txt: 'Looses three arrows at once, each as hot as noon.' },
  { id: 'python',       name: 'Python',            r: 'U', kind: 'Monster', grp: 'apollo',     bg: 'road',       txt: 'The great serpent of Delphi, before Apollo came.' },
  { id: 'war_boar',     name: 'War Boar',          r: 'U', kind: 'Monster', grp: 'ares',       bg: 'forge',      spr: 'warboar', txt: 'Ares rides into battle behind a herd of these.' },
  { id: 'berserker',    name: 'Berserker',         r: 'U', kind: 'Monster', grp: 'ares',       bg: 'forge',      txt: 'Fights for Ares, and won’t feel a thing until tomorrow.' },
  { id: 'gigas',        name: 'Gigas',             r: 'U', kind: 'Monster', grp: 'ares',       bg: 'forge',      txt: 'One of the giants the earth gave birth to, to fight the gods.' },
  { id: 'triton',       name: 'Triton',            r: 'U', kind: 'Monster', grp: 'poseidon',   bg: 'shore',      txt: 'Blows the conch that calms the sea, or wakes it.' },
  { id: 'hippocamp',    name: 'Hippocamp',         r: 'U', kind: 'Monster', grp: 'poseidon',   bg: 'shore',      txt: 'Half horse, half fish. Pulls the chariot of Poseidon.' },
  { id: 'priestess',    name: 'Priestess of Hera', r: 'U', kind: 'Monster', grp: 'hera',       bg: 'temple',     txt: 'Serves the Queen of the Gods, and calls her peacocks to fight.' },
  { id: 'automaton',    name: 'Automaton',         r: 'U', kind: 'Monster', grp: 'hephaestus', bg: 'forge',      txt: 'Built in the workshop of Hephaestus. It does not tire.' },
  { id: 'fury',         name: 'Fury',              r: 'U', kind: 'Monster', grp: 'hades',      bg: 'night',      txt: 'Avenger of broken oaths. She remembers yours.' },
  { id: 'cyclops',      name: 'Cyclops',           r: 'U', kind: 'Monster', grp: 'zeus',       bg: 'forge',      txt: 'Forged the thunderbolts of Zeus. Has one eye on you.' },
  { id: 'harpy',        name: 'Storm Harpy',       r: 'U', kind: 'Monster', grp: 'zeus',       bg: 'sky',        txt: 'Half bird, half woman, all appetite.' },
  { id: 'acolyte',      name: 'Storm Acolyte',     r: 'U', kind: 'Monster', grp: 'zeus',       bg: 'storm',      txt: 'Prays to Zeus for lightning, and gets it.' },
  // Rare: the great beasts, and the five side gods
  { id: 'calydon',      name: 'Calydonian Boar',   r: 'R', kind: 'Monster', grp: 'artemis',    bg: 'meadow',     spr: 'boar', big: true, txt: 'Sent by Artemis to punish a king who forgot her.' },
  { id: 'pan',          name: 'Pan',               r: 'R', kind: 'God',     grp: 'dionysus',   bg: 'meadow',     title: 'God of the Wild', txt: 'His shout sends armies running. That’s where “panic” comes from.' },
  { id: 'hecate',       name: 'Hecate',            r: 'R', kind: 'Goddess', grp: 'apollo',     bg: 'night',      title: 'Goddess of the Crossroads', txt: 'She holds a torch at every crossroads and knows where each road ends.' },
  { id: 'nemesis',      name: 'Nemesis',           r: 'R', kind: 'Goddess', grp: 'ares',       bg: 'temple',     title: 'Goddess of Retribution', txt: 'Too much good luck catches her eye. Then she evens things out.' },
  { id: 'argus',        name: 'Argus',             r: 'R', kind: 'Monster', grp: 'hera',       bg: 'garden',     txt: 'A hundred eyes, and never all of them asleep.' },
  { id: 'eris',         name: 'Eris',              r: 'R', kind: 'Goddess', grp: 'hera',       bg: 'garden',     title: 'Goddess of Discord', txt: 'One golden apple from her started the Trojan War.' },
  { id: 'talos',        name: 'Talos',             r: 'R', kind: 'Monster', grp: 'hephaestus', bg: 'shore',      big: true, txt: 'The bronze giant who walks the shores of Crete.' },
  { id: 'hypnos',       name: 'Hypnos',            r: 'R', kind: 'God',     grp: 'hades',      bg: 'night',      title: 'God of Sleep', txt: 'He can put the gods themselves to sleep. Try not to yawn.' },
  { id: 'cerberus',     name: 'Cerberus',          r: 'R', kind: 'Monster', grp: 'hades',      bg: 'underworld', big: true, txt: 'Three heads, one rule: nobody leaves.' },
  { id: 'storm_cyclops',name: 'Storm Cyclops',     r: 'R', kind: 'Monster', grp: 'zeus',       bg: 'storm',      txt: 'Its eye crackles with lightning borrowed from Zeus.' },
  // Epic: nine Olympians
  { id: 'hermes',       name: 'Hermes',            r: 'E', kind: 'Olympian', grp: 'hermes',    bg: 'road',       title: 'Messenger of the Gods', txt: 'Faster than any arrow. He only stops to catch his breath.' },
  { id: 'artemis',      name: 'Artemis',           r: 'E', kind: 'Olympian', grp: 'artemis',   bg: 'night',      title: 'Lady of the Hunt', txt: 'Her arrows never miss.' },
  { id: 'dionysus',     name: 'Dionysus',          r: 'E', kind: 'Olympian', grp: 'dionysus',  bg: 'meadow',     title: 'God of Wine and Madness', txt: 'Every party is his, and every party gets out of hand.' },
  { id: 'athena',       name: 'Athena',            r: 'E', kind: 'Olympian', grp: 'athena',    bg: 'temple',     title: 'Goddess of Wisdom and War', txt: 'She wins the war before it starts.' },
  { id: 'aphrodite',    name: 'Aphrodite',         r: 'E', kind: 'Olympian', grp: 'aphrodite', bg: 'garden',     title: 'Goddess of Love', txt: 'Born from the sea foam. Nobody can say no to her.' },
  { id: 'apollo',       name: 'Apollo',            r: 'E', kind: 'Olympian', grp: 'apollo',    bg: 'road',       title: 'The Far-Shooter', txt: 'God of the sun, music and plague. Mostly the sun.' },
  { id: 'ares',         name: 'Ares',              r: 'E', kind: 'Olympian', grp: 'ares',      bg: 'forge',      title: 'God of War', txt: 'The more you hurt him, the faster he gets.' },
  { id: 'hera',         name: 'Hera',              r: 'E', kind: 'Olympian', grp: 'hera',      bg: 'garden',     title: 'Queen of the Gods', txt: 'Proud, jealous and always watching. Mostly watching Zeus.' },
  { id: 'hephaestus',   name: 'Hephaestus',        r: 'E', kind: 'Olympian', grp: 'hephaestus',bg: 'forge',      title: 'Smith of the Gods', txt: 'Every weapon on Olympus came out of his forge.' },
  // Mythic: the three brothers, full art
  { id: 'poseidon',     name: 'Poseidon',          r: 'M', kind: 'Olympian', grp: 'poseidon',  bg: 'shore',      title: 'The Earth-Shaker', txt: 'When the ground trembles, he is angry.' },
  { id: 'hades',        name: 'Hades',             r: 'M', kind: 'Olympian', grp: 'hades',     bg: 'underworld', title: 'Lord of the Dead', txt: 'Everyone visits his kingdom eventually.' },
  { id: 'zeus',         name: 'Zeus',              r: 'M', kind: 'Olympian', grp: 'zeus',      bg: 'storm',      title: 'King of Olympus', txt: 'The sky is his, and so is the last word.' },
  // Divine: painted whole (paint: DIVINE_ART in olympus-cards/src/20_cards.js), numbered after the set
  { id: 'brothers',     name: 'The Three Brothers', r: 'D', kind: 'Olympians', grp: 'zeus',     paint: 'brothers', title: 'Sky, Sea and Underworld', txt: 'They drew lots for the world. Nobody asked for a redraw.' },
  { id: 'olympus',      name: 'Mount Olympus',     r: 'D', kind: 'Realm',    grp: 'zeus',      paint: 'olympus',  title: 'Home of the Gods', txt: 'Above the clouds, where the feast never ends.' },
];

// Brick & Coin, Series I: Millbrook. The art is Brick & Coin's own (olympus-cards/build.py copies its art code):
// art.k says what's drawn: icon (a product's 16 px icon), bld (a building at a level), hq, rival (a tycoon's portrait),
// zone (a stretch of town), lm (a landmark), boom, slump or pixcoin (the market). grp: the supply chain or set it belongs to.
const BC1 = [
  // Common: the first goods and the buildings that make them, where everyone starts, and the newest tycoon in town
  { id: 'bc_wood',      name: 'Wood',            r: 'C', kind: 'Goods',    grp: 'wood',   bg: 'forest', art: { k: 'icon', id: 'wood' },     txt: 'Where every Millbrook fortune starts: a stack of logs and a good axe.' },
  { id: 'bc_wheat',     name: 'Wheat',           r: 'C', kind: 'Goods',    grp: 'food',   bg: 'fields', art: { k: 'icon', id: 'wheat' },    txt: 'Grows in the sun, sells by the sack, ends up as bread.' },
  { id: 'bc_ore',       name: 'Iron Ore',        r: 'C', kind: 'Goods',    grp: 'metal',  bg: 'works',  art: { k: 'icon', id: 'ore' },      txt: 'Rock with ambition. A smelter brings it out.' },
  { id: 'bc_planks',    name: 'Planks',          r: 'C', kind: 'Goods',    grp: 'wood',   bg: 'street', art: { k: 'icon', id: 'planks' },   txt: 'Two logs in, one plank out. Straight, sanded, ready.' },
  { id: 'bc_flour',     name: 'Flour',           r: 'C', kind: 'Goods',    grp: 'food',   bg: 'fields', art: { k: 'icon', id: 'flour' },    txt: 'Wheat, ground fine by the windmill on the hill.' },
  { id: 'bc_charcoal',  name: 'Charcoal',        r: 'C', kind: 'Goods',    grp: 'metal',  bg: 'works',  art: { k: 'icon', id: 'charcoal' }, txt: 'Burns hotter than wood. Every smelter wants it.' },
  { id: 'bc_chair',     name: 'Chair',           r: 'C', kind: 'Goods',    grp: 'wood',   bg: 'street', art: { k: 'icon', id: 'chair' },    txt: 'Three planks and a steady hand. Everybody needs somewhere to sit.' },
  { id: 'bc_paper',     name: 'Paper',           r: 'C', kind: 'Goods',    grp: 'wood',   bg: 'street', art: { k: 'icon', id: 'paper' },    txt: 'Every deal in Millbrook ends with a signature on one of these.' },
  { id: 'bc_bread',     name: 'Bread',           r: 'C', kind: 'Goods',    grp: 'food',   bg: 'street', art: { k: 'icon', id: 'bread' },    txt: 'Warm from the oven at six, sold out by nine.' },
  { id: 'bc_pasta',     name: 'Pasta',           r: 'C', kind: 'Goods',    grp: 'food',   bg: 'street', art: { k: 'icon', id: 'pasta' },    txt: 'Flour and water, rolled thin, sold by the pound.' },
  { id: 'bc_iron',      name: 'Iron',            r: 'C', kind: 'Goods',    grp: 'metal',  bg: 'works',  art: { k: 'icon', id: 'iron' },     txt: 'Ore and charcoal go in. Bars come out, still glowing.' },
  { id: 'bc_nails',     name: 'Nails',           r: 'C', kind: 'Goods',    grp: 'metal',  bg: 'works',  art: { k: 'icon', id: 'nails' },    txt: 'Five from every bar of iron. Millbrook is held together by them.' },
  { id: 'bc_camp',      name: 'Lumber Camp',     r: 'C', kind: 'Building', grp: 'wood',   bg: 'forest', art: { k: 'bld', id: 'wood', lv: 1 },     txt: 'Saws, sweat and pine needles. The first building most tycoons own.' },
  { id: 'bc_farm',      name: 'Wheat Farm',      r: 'C', kind: 'Building', grp: 'food',   bg: 'fields', art: { k: 'bld', id: 'wheat', lv: 1 },    txt: 'A red barn and as much sky as you could want.' },
  { id: 'bc_mine',      name: 'Iron Mine',       r: 'C', kind: 'Building', grp: 'metal',  bg: 'works',  art: { k: 'bld', id: 'ore', lv: 1 },      txt: 'Dig, haul, repeat. The carts never stop rolling.' },
  { id: 'bc_sawmill',   name: 'Sawmill',         r: 'C', kind: 'Building', grp: 'wood',   bg: 'street', art: { k: 'bld', id: 'planks', lv: 1 },   txt: 'You can hear it from Main Street, and that means money.' },
  { id: 'bc_windmill',  name: 'Windmill',        r: 'C', kind: 'Building', grp: 'food',   bg: 'fields', art: { k: 'bld', id: 'flour', lv: 1 },    txt: 'Free power, as long as the wind keeps blowing.' },
  { id: 'bc_kiln',      name: 'Charcoal Kiln',   r: 'C', kind: 'Building', grp: 'metal',  bg: 'works',  art: { k: 'bld', id: 'charcoal', lv: 1 }, txt: 'Wood goes in, smoke goes up, charcoal comes out.' },
  { id: 'bc_hq',        name: 'Headquarters',    r: 'C', kind: 'Building', grp: 'town',   bg: 'street', art: { k: 'hq' },                         txt: 'Your desk, your name on the door, and room for more.' },
  { id: 'bc_mainst',    name: 'Main Street',     r: 'C', kind: 'Place',    grp: 'town',   bg: 'street', art: { k: 'zone', lv: 1 },                txt: 'Level 1. Twelve empty lots and a dream.' },
  { id: 'bc_marketrow', name: 'Market Row',      r: 'C', kind: 'Place',    grp: 'town',   bg: 'street', art: { k: 'zone', lv: 2 },                txt: 'Level 2. Bigger lots, busier buyers, and orders on the board.' },
  { id: 'bc_ned',       name: 'NewbieNed',       r: 'C', kind: 'Tycoon',   grp: 'rivals', bg: 'street', art: { k: 'rival', id: 'ned' },           title: 'Ned’s Bread', txt: 'Opened yesterday. Already talks like he owns the town.' },
  // Uncommon: the next goods and the workshops behind them, the industrial side of town, and the market's moods
  { id: 'bc_sofa',      name: 'Furniture Set',   r: 'U', kind: 'Goods',    grp: 'wood',   bg: 'street', art: { k: 'icon', id: 'sofa' },     txt: 'Four chairs and some iron, sold as a set to people with big houses.' },
  { id: 'bc_books',     name: 'Books',           r: 'U', kind: 'Goods',    grp: 'wood',   bg: 'street', art: { k: 'icon', id: 'books' },    txt: 'Four sheets of paper each, and every one a best seller in Millbrook.' },
  { id: 'bc_lunchbox',  name: 'Lunch Box',       r: 'U', kind: 'Goods',    grp: 'food',   bg: 'street', art: { k: 'icon', id: 'lunchbox' }, txt: 'Bread, a napkin and a little note. The factory crowd loves them.' },
  { id: 'bc_canned',    name: 'Canned Food',     r: 'U', kind: 'Goods',    grp: 'food',   bg: 'works',  art: { k: 'icon', id: 'canned' },   txt: 'Pasta that keeps for a year. Harbour ships buy them by the crate.' },
  { id: 'bc_steel',     name: 'Steel',           r: 'U', kind: 'Goods',    grp: 'metal',  bg: 'works',  art: { k: 'icon', id: 'steel' },    txt: 'Iron that went to finishing school.' },
  { id: 'bc_tools',     name: 'Tools',           r: 'U', kind: 'Goods',    grp: 'metal',  bg: 'works',  art: { k: 'icon', id: 'tools' },    txt: 'Steel heads, plank handles. Every builder in town needs a set.' },
  { id: 'bc_chairshop', name: 'Chair Workshop',  r: 'U', kind: 'Building', grp: 'wood',   bg: 'street', art: { k: 'bld', id: 'chair', lv: 2 },    txt: 'Smells of sawdust and varnish. The chairs go out the back door.' },
  { id: 'bc_papermill', name: 'Paper Mill',      r: 'U', kind: 'Building', grp: 'wood',   bg: 'street', art: { k: 'bld', id: 'paper', lv: 2 },    txt: 'Turns three logs into two reams, and the river downstream white.' },
  { id: 'bc_bakery',    name: 'Bakery',          r: 'U', kind: 'Building', grp: 'food',   bg: 'street', art: { k: 'bld', id: 'bread', lv: 2 },    txt: 'Open before dawn. The whole street smells of it.' },
  { id: 'bc_pastashop', name: 'Pasta Kitchen',   r: 'U', kind: 'Building', grp: 'food',   bg: 'street', art: { k: 'bld', id: 'pasta', lv: 2 },    txt: 'Flour on every surface, and a line out the door at noon.' },
  { id: 'bc_smelter',   name: 'Smelter',         r: 'U', kind: 'Building', grp: 'metal',  bg: 'works',  art: { k: 'bld', id: 'iron', lv: 2 },     txt: 'The hottest place in Millbrook, all day and all night.' },
  { id: 'bc_nailworks', name: 'Nail Works',      r: 'U', kind: 'Building', grp: 'metal',  bg: 'works',  art: { k: 'bld', id: 'nails', lv: 2 },    txt: 'A thousand nails a minute, and every one the same.' },
  { id: 'bc_indpark',   name: 'Industrial Park', r: 'U', kind: 'Place',    grp: 'town',   bg: 'works',  art: { k: 'zone', lv: 3 },                txt: 'Level 3. Smokestacks, freight and money that never sleeps.' },
  { id: 'bc_boom',      name: 'Market Boom',     r: 'U', kind: 'Market',   grp: 'market', bg: 'board',  art: { k: 'boom' },                       txt: 'Everyone’s buying. Sell into it while it lasts.' },
  { id: 'bc_slump',     name: 'Market Slump',    r: 'U', kind: 'Market',   grp: 'market', bg: 'board',  art: { k: 'slump' },                      txt: 'Prices fall, nerves fray. Patient tycoons go shopping.' },
  { id: 'bc_copper',    name: 'CopperKid',       r: 'U', kind: 'Tycoon',   grp: 'rivals', bg: 'street', art: { k: 'rival', id: 'copper' },        title: 'Kid Copper Co.', txt: 'Fourteen years old, two companies, no plans to slow down.' },
  // Rare: Gold Hill's goods and the biggest works, Gold Hill itself, and the tycoons people talk about
  { id: 'bc_piano',     name: 'Grand Piano',     r: 'R', kind: 'Goods',    grp: 'wood',   bg: 'hill',   art: { k: 'icon', id: 'piano' },    txt: 'A furniture set, two bars of steel, and someone who can play.' },
  { id: 'bc_hamper',    name: 'Gift Hamper',     r: 'R', kind: 'Goods',    grp: 'food',   bg: 'hill',   art: { k: 'icon', id: 'hamper' },   txt: 'Cans, a lunch box and a good book, tied with a ribbon.' },
  { id: 'bc_car',       name: 'Motor Car',       r: 'R', kind: 'Goods',    grp: 'metal',  bg: 'hill',   art: { k: 'icon', id: 'car' },      txt: 'Steel, tools and two chairs on wheels. The talk of Gold Hill.' },
  { id: 'bc_steelmill', name: 'Steel Mill',      r: 'R', kind: 'Building', grp: 'metal',  bg: 'works',  art: { k: 'bld', id: 'steel', lv: 3 },    txt: 'Two chimneys, a furnace you can feel from the road, and steel by the ton.' },
  { id: 'bc_motorworks',name: 'Motor Works',     r: 'R', kind: 'Building', grp: 'metal',  bg: 'hill',   art: { k: 'bld', id: 'car', lv: 3 },      txt: 'A car rolls out of the doors every fifteen seconds.' },
  { id: 'bc_goldhill',  name: 'Gold Hill',       r: 'R', kind: 'Place',    grp: 'town',   bg: 'hill',   art: { k: 'zone', lv: 4 },                txt: 'Level 4. Villas, pianos and motor cars. You’ve made it.' },
  { id: 'bc_pete',      name: 'PlankPete',       r: 'R', kind: 'Tycoon',   grp: 'rivals', bg: 'forest', art: { k: 'rival', id: 'pete' },          title: 'Pete’s Planks', txt: 'Knows every tree in the forest by name, and its price.' },
  { id: 'bc_oscar',     name: 'OreOscar',        r: 'R', kind: 'Tycoon',   grp: 'rivals', bg: 'works',  art: { k: 'rival', id: 'oscar' },         title: 'Oscar Mining', txt: 'Hasn’t seen daylight in a week. Doesn’t miss it.' },
  { id: 'bc_gary',      name: 'GrainGary',       r: 'R', kind: 'Tycoon',   grp: 'rivals', bg: 'fields', art: { k: 'rival', id: 'gary' },          title: 'Golden Grain Co.', txt: 'Owns every field you can see from the windmill.' },
  { id: 'bc_chairman',  name: 'ChairMan',        r: 'R', kind: 'Tycoon',   grp: 'rivals', bg: 'street', art: { k: 'rival', id: 'chairman' },      title: 'Sitwell Furniture', txt: 'Has never once stood up in a meeting.' },
  { id: 'bc_pam',       name: 'PaperPam',        r: 'R', kind: 'Tycoon',   grp: 'rivals', bg: 'street', art: { k: 'rival', id: 'pam' },           title: 'Redline Paper', txt: 'Reads the contract twice. Then reads you.' },
  { id: 'bc_mike',      name: 'MoonMike',        r: 'R', kind: 'Tycoon',   grp: 'rivals', bg: 'board',  art: { k: 'rival', id: 'mike' },          title: 'PixCoin trader', txt: 'Bought PixCoin at the top. Says it’s going to the moon.' },
  // Epic: four landmarks, the four biggest tycoons, and PixCoin
  { id: 'bc_clock',     name: 'Clock Tower',     r: 'E', kind: 'Landmark', grp: 'landmarks', bg: 'street', art: { k: 'lm', id: 'clock' },      txt: 'Millbrook keeps time by it, and your buildings keep pace.' },
  { id: 'bc_station',   name: 'Grand Station',   r: 'E', kind: 'Landmark', grp: 'landmarks', bg: 'street', art: { k: 'lm', id: 'station' },    txt: 'Trains to everywhere. Your goods go further from here.' },
  { id: 'bc_opera',     name: 'Opera House',     r: 'E', kind: 'Landmark', grp: 'landmarks', bg: 'night',  art: { k: 'lm', id: 'opera' },      txt: 'The finest seats in town, and every one paid for.' },
  { id: 'bc_hall',      name: 'Exhibition Hall', r: 'E', kind: 'Landmark', grp: 'landmarks', bg: 'hill',   art: { k: 'lm', id: 'hall' },       txt: 'Buyers come from far away to see what Millbrook makes.' },
  { id: 'bc_baron',     name: 'BreadBaron',      r: 'E', kind: 'Tycoon',   grp: 'rivals', bg: 'street', art: { k: 'rival', id: 'baron' },         title: 'Crumb & Co.', txt: 'Every loaf in Millbrook passes through his hands, one way or another.' },
  { id: 'bc_rita',      name: 'RoboRita',        r: 'E', kind: 'Tycoon',   grp: 'rivals', bg: 'works',  art: { k: 'rival', id: 'rita' },          title: 'Nova Robotics', txt: 'Her machines build machines. She’s working on one that sells them.' },
  { id: 'bc_tom',       name: 'TycoonTom',       r: 'E', kind: 'Tycoon',   grp: 'rivals', bg: 'hill',   art: { k: 'rival', id: 'tom' },           title: 'Forgeline Tools', txt: 'Started with one toolbox. Now he owns the street it was sold on.' },
  { id: 'bc_queen',     name: 'SteelQueen',      r: 'E', kind: 'Tycoon',   grp: 'rivals', bg: 'works',  art: { k: 'rival', id: 'queen' },         title: 'Titan Steel Works', txt: 'The richest tycoon in Millbrook, and she’d like to keep it that way.' },
  { id: 'bc_pixcoin',   name: 'PixCoin',         r: 'E', kind: 'Market',   grp: 'market', bg: 'board',  art: { k: 'pixcoin' },                    txt: 'Up thirty percent, down forty, up again by lunch. Hold on tight.' },
  // Mythic: the tallest thing for a hundred miles
  { id: 'bc_tower',     name: 'Tycoon Tower',    r: 'M', kind: 'Landmark', grp: 'landmarks', bg: 'night', art: { k: 'lm', id: 'tower' },       txt: 'The tallest thing for a hundred miles. Your name is at the top.' },
  // Divine: the brick and the coin the town was built on
  { id: 'bc_brick',     name: 'The Golden Brick', r: 'D', kind: 'Relic',    grp: 'landmarks', paint: 'brick', title: 'The First Brick', txt: 'Laid where Millbrook began. Solid gold, of course.' },
  { id: 'bc_coin',      name: 'The Lucky Coin',   r: 'D', kind: 'Relic',    grp: 'landmarks', paint: 'coin',  title: 'The First Coin', txt: 'It picked where the town would stand. Never once tails.' },
];

// Every set. A set's pack art and colours are picked by its game in the page; the cards and odds live here.
const SETS = {
  oh1: { id: 'oh1', game: 'oh', name: 'Series I · Olympus', short: 'Series I', brand: 'OLYMPUS HUNT', cards: OH1 },
  bc1: { id: 'bc1', game: 'bc', name: 'Series I · Millbrook', short: 'Series I', brand: 'BRICK & COIN', cards: BC1 },
};
const SET_IDS = Object.keys(SETS);
const CARD = {};
for (const s of Object.values(SETS)) {
  s.cards.forEach((c, i) => {
    if (CARD[c.id]) throw new Error('Two cards share the id ' + c.id);
    c.no = i + 1; c.set = s.id; if (!c.art && !c.paint) c.spr = c.spr || c.id; CARD[c.id] = c;
  });
  s.base = s.cards.filter(c => c.r !== 'D');      // the set to complete; its Divines come after it (61/60)
  s.size = s.base.length;
}
const byRar = set => Object.fromEntries(RARS.map(r => [r, SETS[set].cards.filter(c => c.r === r)]));
const BY_RAR = Object.fromEntries(SET_IDS.map(id => [id, byRar(id)]));

// Chance that one pack holds a given card, and holds at least one card of a rarity (shown as the pack odds).
function cardOdds(c) {
  let miss = 1;
  for (const s of SLOTS) miss *= 1 - (s[c.r] || 0) / BY_RAR[c.set][c.r].length;
  return 1 - miss;
}
function rarOdds(r, slots = SLOTS) { let miss = 1; for (const s of slots) miss *= 1 - (s[r] || 0); return 1 - miss; }
function foilOdds() { return 1 - (1 - FOIL) ** SLOTS.length; }
function gildOdds() { return 1 - (1 - GILD) ** SLOTS.length; }
// What of a card a player may sell or trade: every copy but one, and the one kept is a foil if they have a foil.
// n counts every copy, gilded ones too; g of them are gilded. A gilded copy is extra: it can go as long as a plain or foil
// copy stays; if gilded copies are all there is, the first (lowest number) stays. gild: how many gilded may go.
function spareOf(n, f, g = 0) {
  n = Math.max(0, Math.floor(n) || 0); g = Math.max(0, Math.min(n, Math.floor(g) || 0));
  const b = n - g; f = Math.max(0, Math.min(b, Math.floor(f) || 0));
  const out = f > 0 ? { plain: b - f, foil: f - 1 } : { plain: Math.max(0, b - 1), foil: 0 };
  out.gild = b > 0 ? g : Math.max(0, g - 1);
  return out;
}
const cardValue = (id, foil, gild) => SELL[CARD[id].r] * (gild ? GILD_SELL : foil ? FOIL_SELL : 1);      // in gems, as a spare sells
const tradeValue = list => list.reduce((n, c) => n + cardValue(c.id, c.foil, c.gild), 0);
// Neither side may be worth more than about twice the other (a little slack so Commons can be swapped two for one).
const tradeFair = (a, b) => a > 0 && b > 0 && Math.max(a, b) <= 2 * Math.min(a, b) + 3;
function oneIn(p) { const n = 1 / p; return n < 1.5 ? 'nearly every pack' : `about 1 in ${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} packs`; }

function pickRar(slot, rnd) {
  let x = rnd(), last = 'C';
  for (const r of RARS) { if (!slot[r]) continue; last = r; if ((x -= slot[r]) < 0) return r; }
  return last;
}
// One pack of a set. rnd: a function giving 0..1 (the server passes one built on crypto.getRandomValues).
// force: 'M' or 'E' makes the last card that rarity (bad-luck protection, and #mythic in the standalone page).
// slots: SLOTS for a pack, GRAND.slots for a grand pack; shine: the foil and gilded odds (a grand pack's are GRAND's).
function rollPack(set, rnd, force, slots = SLOTS, shine = { foil: FOIL, gild: GILD }) {
  const out = [], seen = new Set(), pools = BY_RAR[set];
  slots.forEach((s, i) => {
    const r = i === slots.length - 1 && force ? force : pickRar(s, rnd);
    let c, tries = 0;
    do { const pool = pools[r]; c = pool[Math.floor(rnd() * pool.length)]; } while (seen.has(c.id) && ++tries < 20);
    seen.add(c.id);
    const x = rnd(), gild = x < shine.gild;           // one draw for the finish: gilded, foil or plain
    out.push({ id: c.id, foil: !gild && x < shine.gild + shine.foil, gild });
  });
  // commons in a random order, then by rarity, so the best card is always the last one turned over
  return out.map((p, i) => ({ p, k: RAR[CARD[p.id].r].rank * 10 + (i < slots.length - 2 ? rnd() : i) })).sort((a, b) => a.k - b.k).map(o => o.p);
}

export { RAR, RARS, SLOTS, FOIL, GILD, PACK_PRICE, GRAND, PITY, SETS, SET_IDS, CARD, BY_RAR, cardOdds, rarOdds, foilOdds, gildOdds, oneIn, pickRar, rollPack, SELL, FOIL_SELL, GILD_SELL, FORGE, POWERUPS, POWERUP, TRADE, spareOf, cardValue, tradeValue, tradeFair };
