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
};
const RARS = ['C', 'U', 'R', 'E', 'M'];

// A pack: five slots, each a chance of each rarity. The best card always comes out last.
const SLOTS = [
  { C: 1 },
  { C: 1 },
  { C: .88, U: .12 },
  { U: .82, R: .18 },
  { R: .72, E: .21, M: .07 },
];
const FOIL = .05;                       // any card, any slot
const PACK_PRICE = 100;                 // coins, for every series
const PITY = 40;                        // a player who opens PITY - 1 packs of a set without a Mythic gets one in the next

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
];

// Every set. A set's pack art and colours are picked by its game in the page; the cards and odds live here.
const SETS = {
  oh1: { id: 'oh1', game: 'oh', name: 'Series I · Olympus', short: 'Series I', cards: OH1 },
};
const SET_IDS = Object.keys(SETS);
const CARD = {};
for (const s of Object.values(SETS)) s.cards.forEach((c, i) => {
  if (CARD[c.id]) throw new Error('Two cards share the id ' + c.id);
  c.no = i + 1; c.set = s.id; c.spr = c.spr || c.id; CARD[c.id] = c;
});
const byRar = set => Object.fromEntries(RARS.map(r => [r, SETS[set].cards.filter(c => c.r === r)]));
const BY_RAR = Object.fromEntries(SET_IDS.map(id => [id, byRar(id)]));

// Chance that one pack holds a given card, and holds at least one card of a rarity (shown as the pack odds).
function cardOdds(c) {
  let miss = 1;
  for (const s of SLOTS) miss *= 1 - (s[c.r] || 0) / BY_RAR[c.set][c.r].length;
  return 1 - miss;
}
function rarOdds(r) { let miss = 1; for (const s of SLOTS) miss *= 1 - (s[r] || 0); return 1 - miss; }
function foilOdds() { return 1 - (1 - FOIL) ** SLOTS.length; }
function oneIn(p) { const n = 1 / p; return n < 1.5 ? 'nearly every pack' : `about 1 in ${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} packs`; }

function pickRar(slot, rnd) {
  let x = rnd(), last = 'C';
  for (const r of RARS) { if (!slot[r]) continue; last = r; if ((x -= slot[r]) < 0) return r; }
  return last;
}
// One pack of a set. rnd: a function giving 0..1 (the server passes one built on crypto.getRandomValues).
// force: 'M' or 'E' makes the last card that rarity (bad-luck protection, and #mythic in the standalone page).
function rollPack(set, rnd, force) {
  const out = [], seen = new Set(), pools = BY_RAR[set];
  SLOTS.forEach((s, i) => {
    const r = i === SLOTS.length - 1 && force ? force : pickRar(s, rnd);
    let c, tries = 0;
    do { const pool = pools[r]; c = pool[Math.floor(rnd() * pool.length)]; } while (seen.has(c.id) && ++tries < 20);
    seen.add(c.id);
    out.push({ id: c.id, foil: rnd() < FOIL });
  });
  // commons in a random order, then by rarity, so the best card is always the last one turned over
  return out.map((p, i) => ({ p, k: RAR[CARD[p.id].r].rank * 10 + (i < 3 ? rnd() : i) })).sort((a, b) => a.k - b.k).map(o => o.p);
}

export { RAR, RARS, SLOTS, FOIL, PACK_PRICE, PITY, SETS, SET_IDS, CARD, BY_RAR, cardOdds, rarOdds, foilOdds, oneIn, pickRar, rollPack };
