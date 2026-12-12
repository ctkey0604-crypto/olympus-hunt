// How many packs does it take to finish a set? Run: node olympus-cards/tools/pack_sim.js
// Opens packs with the prototype's slot odds, sells every spare for gems and forges missing cards (rarest first) when it
// can afford them, with the Mythic guarantee every 40 packs. Change the numbers here and in PLAN.md together.
const SLOTS = [{ C: 1 }, { C: 1 }, { C: .88, U: .12 }, { U: .82, R: .18 }, { R: .72, E: .21, M: .07 }], FOIL = .05, PITY = 40;
const SELL = { C: 1, U: 3, R: 10, E: 30, M: 120 }, FOIL_SELL = 3;
const FORGE = { C: 10, U: 25, R: 60, E: 150, M: 500 };
const SET = { C: 22, U: 16, R: 10, E: 9, M: 3 };   // a 60-card series

function run(set, useForge, trials = 4000) {
  const total = Object.values(set).reduce((a, b) => a + b), out = [], gemsPerSparePack = [];
  for (let t = 0; t < trials; t++) {
    const own = {}; let gems = 0, packs = 0, have = 0, dry = 0;
    while (have < total && packs < 3000) {
      packs++; let gotM = false, packGems = 0;
      SLOTS.forEach((s, i) => {
        let r; if (i === SLOTS.length - 1 && dry >= PITY - 1) r = 'M';
        else { let x = Math.random(); for (const k in s) { x -= s[k]; if (x <= 0) { r = k; break; } } r = r || Object.keys(s).pop(); }
        if (r === 'M') gotM = true;
        const id = r + Math.floor(Math.random() * set[r]), g = SELL[r] * (Math.random() < FOIL ? FOIL_SELL : 1);
        if (!own[id]) { own[id] = 1; have++; } else { gems += g; packGems += g; }
      });
      dry = gotM ? 0 : dry + 1;
      if (have > total * .9) gemsPerSparePack.push(packGems);
      if (useForge) for (const r of ['M', 'E', 'R', 'U', 'C']) for (let i = 0; i < set[r]; i++) if (!own[r + i] && gems >= FORGE[r]) { gems -= FORGE[r]; own[r + i] = 1; have++; }
    }
    out.push(packs);
  }
  out.sort((a, b) => a - b);
  const q = f => out[Math.floor(out.length * f)];
  return `median ${q(.5)} packs (10% of players ${q(.1)}, 90% ${q(.9)})` +
    (gemsPerSparePack.length ? `, about ${Math.round(gemsPerSparePack.reduce((a, b) => a + b) / gemsPerSparePack.length)} gems a pack late on` : '');
}
console.log('Luck only:      ', run(SET, false, 1500));
console.log('With the forge: ', run(SET, true));
