// The gem economy, simulated: node olympus-cards/tools/pack_sim.js
// Reads the real odds and prices from shared/cards_data.js, so a change there shows here. It prints:
//   1. how many gems a player has after N packs, selling every spare as it comes (and the gems a pack brings by then);
//   2. how many packs it takes to finish a set, on luck alone and with the forge (selling spares, forging missing cards);
//   4. how rare the rare ones are: a Divine (and each one), a gilded card, a gilded Divine;
//   3. each power-up's price in days of play, for someone who has finished the achievements (about DAY_PACKS packs a day
//      in each game from bounties), so prices can be kept at "a small one is about a day, a weekly one about 4-5 days".
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'shared', 'cards_data.js'), 'utf8');
const D = new Function(src + '; return { SETS, SLOTS, FOIL, GILD, GRAND, PITY, SELL, FOIL_SELL, GILD_SELL, FORGE, POWERUPS, rarOdds, gildOdds, pickRar };')();
const { SETS, SLOTS, FOIL, GILD, GRAND, PITY, SELL, FOIL_SELL, GILD_SELL, FORGE, POWERUPS, rarOdds, gildOdds, pickRar } = D;
// what one copy sells for: gilded, foil or plain (one draw, as rollPack does)
const value = r => { const x = Math.random(); return SELL[r] * (x < GILD ? GILD_SELL : x < GILD + FOIL ? FOIL_SELL : 1); };
const DAY_PACKS = 1.2;                     // 3 daily bounties x 30 coins + the weekly 200 / 7, a pack being 100 coins

function roll(dry) {                       // one pack's rarities, with the Mythic guarantee
  return SLOTS.map((s, i) => {
    if (i === SLOTS.length - 1 && dry >= PITY - 1) return 'M';   // (a Divine counts as a Mythic for it)
    let x = Math.random(); for (const r in s) { x -= s[r]; if (x <= 0) return r; } return Object.keys(s).pop();
  });
}
function sizes(set) { const n = {}; for (const c of SETS[set].cards) n[c.r] = (n[c.r] || 0) + 1; return n; }

for (const set of Object.keys(SETS)) {
  const n = sizes(set), total = SETS[set].size;               // finishing a set: its Divines are extra, and can't be forged
  // 1. gems by packs opened
  const marks = [5, 10, 20, 30, 45, 60, 90], at = {}, per = {};
  for (let t = 0; t < 2000; t++) {
    const own = {}; let gems = 0, dry = 0;
    for (let k = 1; k <= 90; k++) {
      const g0 = gems, rs = roll(dry);
      for (const r of rs) { const id = r + Math.floor(Math.random() * n[r]); if (own[id]) gems += value(r); else own[id] = 1; }
      dry = rs.includes('M') || rs.includes('D') ? 0 : dry + 1;
      if (marks.includes(k)) { (at[k] = at[k] || []).push(gems); (per[k] = per[k] || []).push(gems - g0); }
    }
  }
  const avg = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  console.log(`\n${SETS[set].name} (${total} cards: ${Object.entries(n).map(([r, k]) => k + ' ' + r).join(', ')})`);
  console.log('  Gems after:   ' + marks.map(m => `${m} packs ${avg(at[m])}`).join(' · '));
  console.log('  Gems a pack:  ' + marks.map(m => `${m}: ${avg(per[m])}`).join(' · '));
  // 2. finishing the set
  for (const forge of [false, true]) {
    const out = [];
    for (let t = 0; t < (forge ? 3000 : 1000); t++) {
      const own = {}; let gems = 0, packs = 0, have = 0, dry = 0;
      while (have < total && packs < 3000) {
        packs++; const rs = roll(dry);
        for (const r of rs) { const id = r + Math.floor(Math.random() * n[r]); if (own[id]) gems += value(r); else { own[id] = 1; if (r !== 'D') have++; } }
        dry = rs.includes('M') || rs.includes('D') ? 0 : dry + 1;
        if (forge) for (const r of ['M', 'E', 'R', 'U', 'C']) for (let i = 0; i < (n[r] || 0); i++) if (!own[r + i] && gems >= FORGE[r]) { gems -= FORGE[r]; own[r + i] = 1; have++; }
      }
      out.push(packs);
    }
    out.sort((a, b) => a - b); const q = f => out[Math.floor(out.length * f)];
    console.log(`  Finishing it ${forge ? 'with the forge:' : 'on luck alone:'} median ${q(.5)} packs (10% of players ${q(.1)}, 90% ${q(.9)})`);
  }
}

// 3. power-ups in days of play, late on (about 30 gems a pack)
const late = 30, perDay = late * DAY_PACKS;
console.log(`\nPower-ups, late on (${late} gems a pack, ${DAY_PACKS} packs a day in a game: about ${Math.round(perDay)} gems a day)`);
for (const [game, list] of Object.entries(POWERUPS)) for (const p of list)
  console.log(`  ${game}  ${p.name.padEnd(18)} ${String(p.gems).padStart(4)} gems  ${(p.gems / perDay).toFixed(1).padStart(4)} days of play  (${p.limit} a ${p.per})`);
console.log(`\nThe rare ones: a Divine in about 1 pack in ${Math.round(1 / rarOdds('D'))} (each one 1 in ${Math.round(2 / rarOdds('D'))}), a gilded card 1 in ${Math.round(1 / gildOdds())} packs (1 card in ${Math.round(1 / GILD)}), a gilded Divine 1 in ${Math.round(1 / (rarOdds('D') * GILD)).toLocaleString('en-US')} packs`);
console.log(`  Forging: ${Object.entries(FORGE).map(([r, g]) => `${r} ${g} (${(g / perDay).toFixed(1)} days)`).join(' · ')}`);

// 5. a grand pack, as a gamble: what selling all of one brings back, against its price
{
  const N = 200000, v = []; let sum = 0;
  for (let i = 0; i < N; i++) { let g = 0; for (const s of GRAND.slots) { const r = pickRar(s, Math.random), x = Math.random(); g += SELL[r] * (x < GRAND.gild ? GILD_SELL : x < GRAND.gild + GRAND.foil ? FOIL_SELL : 1); } sum += g; v.push(g); }
  v.sort((a, b) => a - b); const at = k => { const n = v.filter(g => g >= k).length; return n ? `1 in ${Math.round(N / n).toLocaleString('en-US')}` : 'never'; };
  console.log(`\nA grand pack (${GRAND.gems} gems, ${GRAND.slots.length} cards), selling every card: ${Math.round(sum / N)} gems back on average (${Math.round(sum / N / GRAND.gems * 100)}%), median ${v[N >> 1]}`);
  console.log(`  pays for itself ${at(GRAND.gems)} · doubles ${at(GRAND.gems * 2)} · triples ${at(GRAND.gems * 3)} · ten times ${at(GRAND.gems * 10)}`);
}
