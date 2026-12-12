/* ============================== DATA ======================================
   Every card, rarity and pull rate. Most balancing happens here.
   ========================================================================== */
const VERSION = '0.2';
const SAVE_KEY = 'oh-cards-v1';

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

// Series I: Olympus. Sprites are Olympus Hunt's own (see build.py). bg: the scene behind the art (SCENES in 20_cards.js).
// title: shown above the flavour text, for gods and Titans (their titles in Olympus Hunt).
const CARDS = [
  { id: 'bandit',    name: 'Bandit',          r: 'C', kind: 'Monster',  pw: 2,  bg: 'road',       txt: 'Works the Delphi Road. Takes your coin, then your cloak.' },
  { id: 'crab',      name: 'Crab',            r: 'C', kind: 'Monster',  pw: 1,  bg: 'shore',      txt: 'Every shore has one. The Bay of Crabs has thousands.' },
  { id: 'wolf',      name: 'Grey Wolf',       r: 'C', kind: 'Monster',  pw: 2,  bg: 'night',      txt: 'Where there is one, the pack is already behind you.' },
  { id: 'satyr',     name: 'Satyr',           r: 'C', kind: 'Monster',  pw: 2,  bg: 'meadow',     txt: 'Follows Dionysus from feast to feast. Rarely sober.' },
  { id: 'harpy',     name: 'Harpy',           r: 'C', kind: 'Monster',  pw: 3,  bg: 'sky',        txt: 'Half bird, half woman, all appetite.' },
  { id: 'skeleton',  name: 'Skeleton',        r: 'C', kind: 'Monster',  pw: 2,  bg: 'underworld', txt: 'Risen from the Fields of Asphodel, still holding a grudge.' },
  { id: 'python',    name: 'Python',          r: 'C', kind: 'Monster',  pw: 3,  bg: 'road',       txt: 'The great serpent of Delphi, before Apollo came.' },
  { id: 'boar',      name: 'Calydonian Boar', r: 'C', kind: 'Monster',  pw: 3,  bg: 'meadow',     txt: 'Sent by Artemis to punish a king who forgot her.' },
  { id: 'hoplite',   name: 'Hoplite',         r: 'U', kind: 'Monster',  pw: 4,  bg: 'temple',     txt: 'Bronze shield, bronze spear, bronze nerve.' },
  { id: 'centaur',   name: 'Centaur',         r: 'U', kind: 'Monster',  pw: 4,  bg: 'meadow',     txt: 'Half horse, half man, never invited to weddings.' },
  { id: 'triton',    name: 'Triton',          r: 'U', kind: 'Monster',  pw: 4,  bg: 'shore',      txt: 'Blows the conch that calms the sea, or wakes it.' },
  { id: 'shade',     name: 'Shade',           r: 'U', kind: 'Monster',  pw: 3,  bg: 'underworld', txt: 'A soul who never paid the ferryman.' },
  { id: 'cyclops',   name: 'Cyclops',         r: 'U', kind: 'Monster',  pw: 5,  bg: 'forge',      txt: 'Forged the thunderbolts of Zeus. Has one eye on you.' },
  { id: 'automaton', name: 'Automaton',       r: 'U', kind: 'Monster',  pw: 5,  bg: 'forge',      txt: 'Built in the workshop of Hephaestus. It does not tire.' },
  { id: 'cerberus',  name: 'Cerberus',        r: 'R', kind: 'Monster',  pw: 7,  bg: 'underworld', txt: 'Three heads, one rule: nobody leaves.' },
  { id: 'argus',     name: 'Argus',           r: 'R', kind: 'Monster',  pw: 6,  bg: 'garden',     txt: 'A hundred eyes, and never all of them asleep.' },
  { id: 'talos',     name: 'Talos',           r: 'R', kind: 'Monster',  pw: 7,  bg: 'shore',      txt: 'The bronze giant who walks the shores of Crete.' },
  { id: 'fury',      name: 'Fury',            r: 'R', kind: 'Monster',  pw: 6,  bg: 'night',      txt: 'Avenger of broken oaths. She remembers yours.' },
  { id: 'hippocamp', name: 'Hippocamp',       r: 'R', kind: 'Monster',  pw: 5,  bg: 'shore',      txt: 'Half horse, half fish. Pulls the chariot of Poseidon.' },
  { id: 'athena',    name: 'Athena',          r: 'E', kind: 'Olympian', pw: 9,  bg: 'temple',     title: 'Goddess of Wisdom and War', txt: 'She wins the war before it starts.' },
  { id: 'poseidon',  name: 'Poseidon',        r: 'E', kind: 'Olympian', pw: 9,  bg: 'shore',      title: 'The Earth-Shaker',          txt: 'When the ground trembles, he is angry.' },
  { id: 'hades',     name: 'Hades',           r: 'E', kind: 'Olympian', pw: 10, bg: 'underworld', title: 'Lord of the Dead',          txt: 'Everyone visits his kingdom eventually.' },
  { id: 'artemis',   name: 'Artemis',         r: 'E', kind: 'Olympian', pw: 8,  bg: 'night',      title: 'Lady of the Hunt',          txt: 'Her arrows never miss.' },
  { id: 'zeus',      name: 'Zeus',            r: 'M', kind: 'Olympian', pw: 12, bg: 'storm',      title: 'King of Olympus',           txt: 'The sky is his, and so is the last word.' },
  { id: 'cronus',    name: 'Cronus',          r: 'M', kind: 'Titan',    pw: 12, bg: 'void',       title: 'Devourer of Time',          txt: 'He swallowed his own children. Time is all he has left.' },
];
CARDS.forEach((c, i) => { c.no = i + 1; c.spr = c.spr || c.id; });
const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));
const BY_RAR = Object.fromEntries(RARS.map(r => [r, CARDS.filter(c => c.r === r)]));

// A pack: five slots, each a chance of each rarity. The best card always comes out last.
const SLOTS = [
  { C: 1 },
  { C: 1 },
  { C: .88, U: .12 },
  { U: .82, R: .18 },
  { R: .72, E: .21, M: .07 },
];
const FOIL = .05;                       // any card, any slot

// Chance that one pack holds a given card, and holds at least one card of a rarity (for the library's "What's in a pack").
function cardOdds(c) {
  let miss = 1;
  for (const s of SLOTS) miss *= 1 - (s[c.r] || 0) / BY_RAR[c.r].length;
  return 1 - miss;
}
function rarOdds(r) { let miss = 1; for (const s of SLOTS) miss *= 1 - (s[r] || 0); return 1 - miss; }
function oneIn(p) { const n = 1 / p; return n < 1.5 ? 'nearly every pack' : `about 1 in ${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} packs`; }

function pickRar(slot, rnd) {
  let x = rnd(), last = 'C';
  for (const r of RARS) { if (!slot[r]) continue; last = r; if ((x -= slot[r]) < 0) return r; }
  return last;
}
// force: 'M' or 'E' makes the last slot that rarity (for trying out the big reveals: add #mythic or #epic to the address).
function rollPack(rnd = Math.random, force) {
  const out = [], seen = new Set();
  SLOTS.forEach((s, i) => {
    const r = i === SLOTS.length - 1 && force ? force : pickRar(s, rnd);
    let c, tries = 0;
    do { const pool = BY_RAR[r]; c = pool[Math.floor(rnd() * pool.length)]; } while (seen.has(c.id) && ++tries < 20);
    seen.add(c.id);
    out.push({ id: c.id, foil: rnd() < FOIL });
  });
  // commons in a random order, then by rarity, so the best card is always the last one turned over
  return out.map((p, i) => ({ p, k: RAR[CARD[p.id].r].rank * 10 + (i < 3 ? rnd() : i) })).sort((a, b) => a.k - b.k).map(o => o.p);
}

/* ---- the library, kept in this browser ---- */
function blankSave() { return { v: 1, own: {}, packs: 0, mute: false, best: null }; }
function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && s.v === 1 && s.own) return Object.assign(blankSave(), s); } catch (e) {}
  return blankSave();
}
function storeSave(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {} }
function ownedCount(s) { return CARDS.filter(c => s.own[c.id]).length; }
