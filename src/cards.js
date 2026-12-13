// Trading Cards: the card bank for both Inspirapixel games (olympus-cards/PLAN.md, section 8).
// Olympus Hunt's Worker keeps every account's coins, gems and cards, rolls every pack, and pays achievements and
// bounties from the saves it already stores. The client never says "give me coins".
//   - Achievements belong to the account, not the save: one row per (account, game, id), paid once (INSERT OR IGNORE).
//   - A bounty pays once too: its payment is a row like an achievement's, keyed by the day (or week).
//   - Every coin in or out is a ledger row with its reason.
// New tables only (CREATE TABLE IF NOT EXISTS). Nothing here reads or writes the existing tables, except reading saves.
import { RAR, SETS, CARD, PACK_PRICE, GRAND, SLOTS, PITY, rollPack, SELL, FOIL_SELL, GILD_SELL, FORGE, POWERUPS, POWERUP, TRADE, spareOf, tradeValue, tradeFair } from './cards_data.js';

const WELCOME = 300;                 // coins, the first time a logged-in player opens Trading Cards
// 12 Dec 2026 (Connor): achievements pay only for progress made from now on. A game started before RESET_AT (an Olympus
// Hunt save's createdAt, a Brick & Coin company's born) counts from where it was when the bank first sees it after this; one
// started later counts from zero. Wallets from before it were reset once (resetWallet): the coins paid for earlier progress
// went, leaving only the welcome gift (less the packs already opened); cards and gems stayed.
const RESET_AT = Date.UTC(2026, 11, 12, 23, 0);
const BOUNTY_COINS = 30, WEEKLY_COINS = 200, DAILY_N = 3;
const OPEN_GAP = 250;                // ms between two packs, at least (a light rate limit)
const HUNT_SECS = 60;                // a hunt counts toward a bounty only with this much new play time per hunt
const DAY = 86400000;

export const CARD_TABLES = [
  `CREATE TABLE IF NOT EXISTS card_wallet (user TEXT PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0, gems INTEGER NOT NULL DEFAULT 0,
    packs INTEGER NOT NULL DEFAULT 0, welcomed INTEGER NOT NULL DEFAULT 0, prog TEXT NOT NULL DEFAULT '{}', seen INTEGER NOT NULL DEFAULT 0,
    last INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS card_own (user TEXT NOT NULL, card TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, foil INTEGER NOT NULL DEFAULT 0,
    at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user, card))`,
  // achievements, and bounty payments (id d:<day>:<slot> or w:<week>). tok marks the rows one award run added, so they're paid in the same batch.
  `CREATE TABLE IF NOT EXISTS card_ach (user TEXT NOT NULL, game TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, coins INTEGER NOT NULL,
    tok TEXT NOT NULL DEFAULT '', PRIMARY KEY (user, game, id))`,
  `CREATE INDEX IF NOT EXISTS card_ach_tok ON card_ach (tok)`,
  `CREATE TABLE IF NOT EXISTS card_bounty (user TEXT NOT NULL, game TEXT NOT NULL, day TEXT NOT NULL, ids TEXT NOT NULL, prog TEXT NOT NULL,
    rerolled INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user, game, day))`,
  `CREATE TABLE IF NOT EXISTS card_grant (id TEXT PRIMARY KEY, user TEXT NOT NULL, game TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL,
    claimed INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS card_pity (user TEXT NOT NULL, card_set TEXT NOT NULL, since INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user, card_set))`,
  `CREATE TABLE IF NOT EXISTS card_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, at INTEGER NOT NULL, coins INTEGER NOT NULL DEFAULT 0,
    gems INTEGER NOT NULL DEFAULT 0, why TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS card_ledger_by_user ON card_ledger (user, at)`,
  `CREATE INDEX IF NOT EXISTS card_grant_by_user ON card_grant (user, game, claimed)`,
  // trades between players (step 4): user offers give and asks for get from other. status: open, done, declined, cancelled, expired, failed
  `CREATE TABLE IF NOT EXISTS card_trade (id TEXT PRIMARY KEY, user TEXT NOT NULL, other TEXT NOT NULL, give TEXT NOT NULL, get TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS card_trade_by_user ON card_trade (user, status)`,
  `CREATE INDEX IF NOT EXISTS card_trade_by_other ON card_trade (other, status)`,
  // A batch that must happen whole (a sale, a forge, a purchase, a trade) writes a row here after each step that has to change
  // exactly one row: ok = changes(). If a step changed nothing (the cards or gems were gone meanwhile) the CHECK fails and the
  // whole batch rolls back. The batch empties the table at its end, so it never holds anything.
  `CREATE TABLE IF NOT EXISTS card_guard (ok INTEGER NOT NULL CHECK (ok = 1))`,
  // Gilded copies (12 Dec 2026). card_serial counts the gilded copies of each card ever pulled, so a number is never given
  // twice, even after a copy is sold. card_gilded is who holds each one now. A gilded copy also counts in card_own.n.
  `CREATE TABLE IF NOT EXISTS card_serial (card TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS card_gilded (card TEXT NOT NULL, no INTEGER NOT NULL, user TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (card, no))`,
  `CREATE INDEX IF NOT EXISTS card_gilded_by_user ON card_gilded (user, card)`,
];
export const CARD_USER_TABLES = ['card_wallet', 'card_own', 'card_ach', 'card_bounty', 'card_grant', 'card_pity', 'card_ledger', 'card_trade', 'card_gilded'];
// Deleting an account: its rows in every table above (by user), and trades offered to it.
export const CARD_USER_SQL = [...CARD_USER_TABLES.map(t => `DELETE FROM ${t} WHERE user = ?`), 'DELETE FROM card_trade WHERE other = ?'];

/* ---------- Olympus Hunt: what pays ---------- */
// Quest ids from the game (game-src/10_data.js, 15_titans.js, 18_typhon.js, 18b_norse.js). olympus-cards/test/server_check.js
// checks these lists against the built game, so a renamed hunt can't quietly stop paying.
export const OH_GODS = [['hermes', 50], ['artemis', 60], ['dionysus', 70], ['athena', 80], ['aphrodite', 90], ['apollo', 100], ['ares', 110],
  ['poseidon', 125], ['hera', 140], ['hephaestus', 155], ['hades', 175], ['zeus', 200]];
export const OH_SIDE = ['pan', 'hecate', 'nemesis', 'eris', 'hypnos'];
export const OH_TITANS = ['atlas', 'hyperion', 'oceanus', 'coeus', 'mnemosyne', 'themis', 'rhea', 'cronus'];
export const OH_NORSE = ['heimdall', 'freyja', 'tyr', 'loki', 'thor', 'odin'];
// every hunt a rank has (the same 50 on Normal, High and God Rank: 17_ranks.js copies them)
export const OH_HUNTS = ['road_bandits', 'stolen_herd', 'hill_slingers', 'hermes_hunt', 'wolf_woods', 'golden_stag', 'artemis_hunt', 'vineyard_riot',
  'panther_path', 'dionysus_hunt', 'pan_hunt', 'owl_grove', 'bronze_wall', 'athena_hunt', 'jealous_suitors', 'doves_darts', 'aphrodite_hunt',
  'plague_arrows', 'python_lair', 'apollo_hunt', 'hecate_hunt', 'sown_men', 'giants_march', 'ares_hunt', 'nemesis_hunt', 'crab_shore', 'triton_reef',
  'poseidon_hunt', 'peacock_court', 'hundred_eyes', 'hera_hunt', 'eris_hunt', 'bronze_hounds', 'automaton_works', 'hephaestus_hunt', 'restless_dead',
  'furies_flight', 'hades_hunt', 'hypnos_hunt', 'harpy_storm', 'cyclops_forge', 'zeus_hunt', ...OH_TITANS.map(t => t + '_hunt')];
const RANK_PRE = ['', 'hr_', 'gr_'], RANK_NAME = ['Normal Rank', 'High Rank', 'God Rank'];
const TYPHON = 'gr_typhon_hunt', FENRIR = 'gr_fenrir_hunt', ENDLESS = 'gr_endless_hunt';
const cap = s => s[0].toUpperCase() + s.slice(1);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const arr = v => Array.isArray(v) ? v : [];
const n0 = v => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
const won = (s, id) => n0(obj(s.cleared)[id]) > 0 ? 1 : 0;
const wonAnyRank = (s, id) => Math.max(...RANK_PRE.map(p => won(s, p + id)));
const cnt = (s, id) => Math.floor(n0(obj(s.cleared)[id]));          // times a hunt has been cleared
const cntAll = (s, id) => RANK_PRE.reduce((n, pre) => n + cnt(s, pre + id), 0);   // on any rank (13 Dec 2026: High and God Rank count too)
const rankOfId = id => id.startsWith('gr_') ? 2 : id.startsWith('hr_') ? 1 : 0;

// One achievement: id, what to do, coins, story or mastery, and m(save): how far a save has got (paid once it reaches t).
// count: m counts things done (hunts cleared, orders delivered), so a save from before the reset (RESET_AT) has to do them
// again; any other achievement is a milestone, which a save that had reached it before the reset no longer pays for.
// base(save) and prog(save, b) (13 Dec 2026, Connor: "can't redo old ones"): an achievement that can be done again in its
// own way. base is what the bank keeps from a save when it first sees it (undefined for a game started after the reset);
// prog is the progress since then. v2: its measure changed on 13 Dec 2026, so saves seen before then are measured again
// from where they are now (ACH_V), and nothing done before then pays twice.
const ACH_V = 2;
const fullSets = s => { const per = {}; for (const p of arr(s.pieces)) { const set = String(p).split(':')[0]; if (set !== 'traveler') per[set] = (per[set] || 0) + 1; } return per; };
const tops = s => { const weapons = new Set(arr(s.weapons)); return Object.entries(obj(s.refine)).filter(([k, v]) => weapons.has(k)).map(([, v]) => Math.floor(n0(v))); };
const OH_ACH = [
  { id: 'road_bandits', name: 'Clear “Bandits on the Road”', coins: 25, kind: 'story', t: 1, count: true, v2: true, m: s => cntAll(s, 'road_bandits') },
  ...OH_GODS.map(([g, coins]) => ({ id: 'god_' + g, name: 'Beat ' + cap(g), coins, kind: 'story', t: 1, count: true, v2: true, m: s => cntAll(s, g + '_hunt') })),
  ...OH_SIDE.map(g => ({ id: 'side_' + g, name: 'Beat ' + cap(g), coins: 75, kind: 'story', t: 1, count: true, v2: true, m: s => cntAll(s, g + '_hunt') })),
  { id: 'rank_high', name: 'Reach High Rank', coins: 200, kind: 'story', t: 1, m: s => n0(s.rank) >= 1 ? 1 : 0 },
  { id: 'rank_god', name: 'Reach God Rank', coins: 300, kind: 'story', t: 1, m: s => n0(s.rank) >= 2 ? 1 : 0 },
  ...OH_TITANS.map(t => ({ id: 'titan_' + t, name: 'Beat the Titan ' + cap(t), coins: 100, kind: 'story', t: 1, count: true, m: s => RANK_PRE.reduce((n, pre) => n + cnt(s, pre + t + '_hunt'), 0) })),
  { id: 'typhon', name: 'Slay Typhon', coins: 500, kind: 'story', t: 1, count: true, v2: true, m: s => cnt(s, TYPHON) },
  ...OH_NORSE.map(g => ({ id: 'norse_' + g, name: 'Beat ' + cap(g) + ' in the North', coins: 100, kind: 'story', t: 1, count: true, m: s => cnt(s, 'gr_' + g + '_hunt') })),
  { id: 'fenrir', name: 'Slay Fenrir', coins: 400, kind: 'story', t: 1, count: true, m: s => cnt(s, FENRIR) },
  // a run of the Endless Hunt since the bank first saw the game (each run adds to its clear count, and leaves its wave in last)
  ...[[10, 100], [20, 200], [30, 400]].map(([w, coins]) => ({ id: 'endless_' + w, name: `Reach wave ${w} in the Endless Hunt`, coins, kind: 'story', t: w, v2: true,
    m: s => Math.floor(n0(obj(s.endless).best)),
    base: s => [cnt(s, ENDLESS), Math.floor(n0(obj(s.endless).best))],
    prog: (s, b) => { const [runs, best] = Array.isArray(b) ? b : [0, 0], e = obj(s.endless); if (cnt(s, ENDLESS) <= runs) return 0;
      return Math.max(Math.floor(n0(e.last)), Math.floor(n0(e.best)) > best ? Math.floor(n0(e.best)) : 0); } })),
  // another full set (pieces of a set not yet whole show as progress)
  { id: 'armor_set', name: 'Forge a full armor set', coins: 75, kind: 'mastery', t: 4, v2: true,
    m: s => Math.min(4, Math.max(0, ...Object.values(fullSets(s)))),
    base: s => Object.values(fullSets(s)).filter(n => n >= 4).length,
    prog: (s, b) => { const v = Object.values(fullSets(s)); return v.filter(n => n >= 4).length > n0(b) ? 4 : Math.min(3, Math.max(0, ...v.filter(n => n < 4))); } },
  // another weapon refined to the top
  { id: 'refine_top', name: 'Refine a weapon to the top', coins: 100, kind: 'mastery', t: 5, v2: true,
    m: s => Math.min(5, Math.max(0, ...tops(s))),
    base: s => tops(s).filter(v => v >= 5).length,
    prog: (s, b) => { const v = tops(s); return v.filter(x => x >= 5).length > n0(b) ? 5 : Math.min(4, Math.max(0, ...v.filter(x => x < 5))); } },
  // every hunt of a rank cleared once more than the fewest any of them had been
  ...[0, 1, 2].map(r => ({ id: 'all_' + r, name: `Clear every ${RANK_NAME[r]} hunt`, coins: [150, 250, 400][r], kind: 'mastery', t: OH_HUNTS.length, v2: true,
    m: s => OH_HUNTS.filter(id => won(s, RANK_PRE[r] + id)).length,
    base: s => Math.min(...OH_HUNTS.map(id => cnt(s, RANK_PRE[r] + id))),
    prog: (s, b) => OH_HUNTS.filter(id => cnt(s, RANK_PRE[r] + id) > n0(b)).length })),
];

// Daily bounties: three a day from this pool, picked for each player. ok(prog): whether it suits how far they've got.
// d: how much of it a newly synced save did since the server's last copy of that game (see ohDelta).
const OH_BOUNTY = {
  clear3: { t: 3, text: () => 'Clear 3 hunts', d: x => x.clears },
  top2: { t: 2, text: p => `Clear 2 hunts on ${RANK_NAME[p.rank || 0]}`, d: x => x.top },
  god1: { t: 1, text: () => 'Beat any god or Titan', d: x => x.gods },
  wave5: { t: 1, text: () => 'Reach wave 5 in the Endless Hunt', d: x => x.wave5, ok: p => (p.slew || p.typhon || 0) >= 1 },   // (typhon: as kept before 13 Dec 2026)
  forge1: { t: 1, text: () => 'Forge or refine a piece of gear', d: x => x.forge },
};
const OH_WEEKLY = { clear15: { t: 15, text: () => 'Clear 15 hunts this week', d: x => x.clears } };

// What a save did since the server's last copy of the same game. Nothing counts across a new game in the slot, and a
// hunt only counts with real play time behind it (HUNT_SECS each).
function ohDelta(prev, s) {
  const z = { clears: 0, top: 0, gods: 0, wave5: 0, forge: 0 };
  if (!prev || prev.createdAt !== s.createdAt) return z;
  const pc = obj(prev.cleared), sc = obj(s.cleared), play = Math.max(0, n0(s.playtime) - n0(prev.playtime)), room = Math.floor(play / HUNT_SECS);
  const rank = Math.min(2, Math.floor(n0(s.rank)));
  let clears = 0, top = 0, gods = 0;
  for (const [id, v] of Object.entries(sc)) {
    const d = Math.max(0, Math.floor(n0(v)) - Math.floor(n0(pc[id]))); if (!d) continue;
    clears += d;
    if (rankOfId(id) === rank) top += d;                             // (on God Rank that includes the North and the Endless Hunt)
    if (id.endsWith('_hunt') && id !== ENDLESS) gods += d;           // every god, side god, Titan, Typhon, Norse god and Fenrir
  }
  z.clears = Math.min(clears, room); z.top = Math.min(top, room); z.gods = Math.min(gods, room);
  const ran = Math.floor(n0(sc[ENDLESS])) > Math.floor(n0(pc[ENDLESS]));
  z.wave5 = ran && n0(obj(s.endless).last) >= 5 ? 1 : 0;
  const gear = x => arr(x.weapons).length + arr(x.shields).length + arr(x.pieces).length + Object.values(obj(x.refine)).reduce((a, v) => a + Math.floor(n0(v)), 0);
  z.forge = gear(s) > gear(prev) ? 1 : 0;
  return z;
}
// The progress a game keeps for its bounties: its rank, and whether Typhon has fallen (the Endless Hunt). Its keys must not
// be achievement ids: until 13 Dec 2026 "whether Typhon has fallen" was kept as typhon, the id of Slay Typhon, so any save
// with Typhon slain paid it, even one from before the reset (Slay Typhon is v2 for that, so the mixed-up value goes once).
function ohProg(s) { return { rank: Math.min(2, Math.floor(n0(s.rank))), slew: won(s, TYPHON) }; }

/* ---------- Brick & Coin: what pays ----------
   Brick & Coin's own server works these numbers out from the saves it stores (bcSummary in brick-and-coin/server/index.js)
   and sends them here, signed with the shared CARDS_KEY. A summary: co (which company, so a new one starts the counters
   again), level (the best of your companies), producer and factory (1 once you've built one), orders (delivered in all),
   pub, stock, prop (1 once you've gone public, hold shares, own a property), cos (companies), lm (finished landmark ids),
   top10 (1 if you're in the players' top 10), and the running totals bounties count: ups (building levels above 1), sales
   (dollars of sales), built (buildings ever built) and shares (shares held, to see a trade).
   cl (13 Dec 2026): each company on its own: k (name|start|born), lv, producer, factory, pub, stock, prop, and up: [level,
   time] for each "reaches Level" still in its news. The levels and firsts (co below) count company by company: a company
   pays for getting past where it stood when the bank first saw it, so reaching Market Row with a second company pays even
   though your first company was past it before the reset. A level-up since the reset that's still in a company's news counts
   too, for companies the bank only sees from now on. */
export const BC_LEVELS = ['', 'Main Street', 'Market Row', 'Industrial Park', 'Gold Hill', 'Harbour', 'Railway', 'Bank Street', 'Research Lab', 'Grand Exchange', 'Tycoon Row'];
const BC_LEVEL_NW = [0, 0, 1e4, 1e5, 1e6, 5e6, 25e6, 1e8, 5e8, 2.5e9, 1e10];
export const BC_LANDMARKS = [['clock', 'Clock Tower'], ['station', 'Grand Station'], ['opera', 'Opera House'], ['hall', 'Exhibition Hall'], ['tower', 'Tycoon Tower']];
const BC_ACH = [
  { id: 'producer', name: 'Build your first producer', coins: 25, kind: 'story', t: 1, co: 'producer', m: s => n0(s.producer) ? 1 : 0 },
  { id: 'factory', name: 'Build your first factory', coins: 25, kind: 'story', t: 1, co: 'factory', m: s => n0(s.factory) ? 1 : 0 },
  ...[[2, 75], [3, 150], [4, 300], [5, 400], [6, 500], [7, 600], [8, 700], [9, 800], [10, 1000]].map(([n, coins]) =>
    ({ id: 'lv' + n, name: `Reach Level ${n}: ${BC_LEVELS[n]}`, coins, kind: 'story', t: 1, co: 'lv', lv: n, m: s => n0(s.level) >= n ? 1 : 0 })),
  { id: 'order1', name: 'Deliver your first order', coins: 50, kind: 'mastery', t: 1, count: true, m: s => Math.floor(n0(s.orders)) },
  { id: 'order10', name: 'Deliver 10 orders', coins: 100, kind: 'mastery', t: 10, count: true, m: s => Math.floor(n0(s.orders)) },
  { id: 'order50', name: 'Deliver 50 orders', coins: 200, kind: 'mastery', t: 50, count: true, m: s => Math.floor(n0(s.orders)) },
  { id: 'public', name: 'Take a company public', coins: 200, kind: 'mastery', t: 1, co: 'pub', m: s => n0(s.pub) ? 1 : 0 },
  { id: 'stock', name: 'Buy into a stock', coins: 25, kind: 'mastery', t: 1, co: 'stock', m: s => n0(s.stock) ? 1 : 0 },
  { id: 'property', name: 'Buy your first property', coins: 50, kind: 'mastery', t: 1, co: 'prop', m: s => n0(s.prop) ? 1 : 0 },
  { id: 'company2', name: 'Start another company', coins: 100, kind: 'mastery', t: 1, count: true, v2: true, m: s => Math.max(0, Math.floor(n0(s.cos)) - 1) },
  ...BC_LANDMARKS.map(([id, name]) => ({ id: 'lm_' + id, name: `Finish the ${name}`, coins: 200, kind: 'mastery', t: 1, m: s => arr(s.lm).includes(id) ? 1 : 0 })),
  { id: 'top10', name: 'Make the players’ top 10', coins: 300, kind: 'mastery', t: 1, m: s => n0(s.top10) ? 1 : 0 },
];
// Sales worth about 15 minutes of play at your level: a sixth of the way to the next level's net worth (Tycoon Row: of its own).
const bcSales = p => { const L = Math.max(1, Math.min(10, p.level || 1)); return Math.max(2000, Math.round(BC_LEVEL_NW[Math.min(10, L + 1)] / 6 / 1000) * 1000); };
const money = n => n >= 1e9 ? '$' + Math.round(n / 1e8) / 10 + 'B' : n >= 1e6 ? '$' + Math.round(n / 1e5) / 10 + 'M' : n >= 1e3 ? '$' + Math.round(n / 100) / 10 + 'k' : '$' + n;
const BC_BOUNTY = {
  orders2: { t: 2, text: () => 'Deliver 2 orders', d: x => x.orders, ok: p => (p.level || 1) >= 2 },
  up2: { t: 2, text: () => 'Upgrade buildings 2 times', d: x => x.ups },
  sales: { t: 100, text: p => `Make ${money(bcSales(p))} in sales`, d: (x, p) => Math.floor(x.sales / bcSales(p) * 100), pct: true },
  build1: { t: 1, text: () => 'Build a new building', d: x => x.built },
  stock1: { t: 1, text: () => 'Buy or sell a stock', d: x => x.trade },
};
const BC_WEEKLY = {
  orders10: { t: 10, text: () => 'Deliver 10 orders this week', d: x => x.orders, ok: p => (p.level || 1) >= 2 },
  up15: { t: 15, text: () => 'Upgrade buildings 15 times this week', d: x => x.ups, ok: p => (p.level || 1) < 2 },
};
// What a summary did since the last one: Brick & Coin sends totals, so the server keeps the last ones (prog._last) and
// counts the difference. A new company (another co) starts again. Each sync is capped, so a doctored save can't fill a day.
const BC_CAP = { orders: 5, ups: 40, built: 20 };
function bcDelta(_prev, s, old) {
  const last = obj(old._last), z = { orders: 0, ups: 0, sales: 0, built: 0, trade: 0 };
  if (!last.co || last.co !== String(s.co || '')) return z;
  for (const k of ['orders', 'ups', 'built']) z[k] = Math.min(BC_CAP[k], Math.max(0, Math.floor(n0(s[k]) - n0(last[k]))));
  z.sales = Math.max(0, n0(s.sales) - n0(last.sales));
  z.trade = n0(s.shares) !== n0(last.shares) ? 1 : 0;
  return z;
}
// The levels and firsts, company by company (see cl above). _co keeps where each company stood when the bank first saw it.
const BC_CO = ['producer', 'factory', 'pub', 'stock', 'prop'];
function bcPerCo(s, old, p) {
  const seen = { ...obj(old._co) };
  for (const c of arr(s.cl).slice(0, 12)) {
    const k = String(obj(c).k || '').slice(0, 80); if (!k) continue;
    const lv = Math.min(10, Math.max(1, Math.floor(n0(c.lv)) || 1));
    if (!obj(seen[k]).lv) {
      if (n0(Number(k.split('|')[2])) >= RESET_AT) seen[k] = { lv: 1, ...Object.fromEntries(BC_CO.map(f => [f, 0])) };   // a game started since the reset: all of it counts
      else {
        let b = lv;
        for (const u of arr(c.up)) { const n = Math.floor(n0(arr(u)[0])); if (n0(arr(u)[1]) >= RESET_AT && n >= 2 && n <= lv) b = Math.min(b, n - 1); }
        seen[k] = { lv: Math.max(1, b), ...Object.fromEntries(BC_CO.map(f => [f, n0(c[f]) ? 1 : 0])) };
      }
    }
    const b = seen[k];
    for (const a of BC_ACH) if (a.co && (a.co === 'lv' ? lv >= a.lv && b.lv < a.lv : n0(c[a.co]) && !b[a.co])) p[a.id] = a.t;
  }
  const ks = Object.keys(seen); while (ks.length > 24) delete seen[ks.shift()];
  p._co = seen;
}
function bcProg(s) { return { level: Math.min(10, Math.max(1, Math.floor(n0(s.level)) || 1)), _last: { co: String(s.co || '').slice(0, 80), orders: n0(s.orders), ups: n0(s.ups), sales: n0(s.sales), built: n0(s.built), shares: n0(s.shares) } }; }

// Each game's rules. weeklyFor: which weekly bounty a player gets (the first that suits them).
const GAMES = {
  oh: { ach: OH_ACH, bounty: OH_BOUNTY, weekly: OH_WEEKLY, delta: ohDelta, prog: ohProg },
  bc: { ach: BC_ACH, bounty: BC_BOUNTY, weekly: BC_WEEKLY, delta: bcDelta, prog: bcProg, perCo: bcPerCo },
};
const weeklyFor = (G, prog) => [Object.keys(G.weekly).find(id => !G.weekly[id].ok || G.weekly[id].ok(prog))].filter(Boolean);

/* ---------- time ---------- */
// One reset for everyone: midnight UTC (Connor's choice, 12 Dec 2026). Weeks start on Monday.
const dayKey = now => new Date(now).toISOString().slice(0, 10);
const weekKey = now => 'w' + dayKey(now - ((new Date(now).getUTCDay() + 6) % 7) * DAY);
const nextDay = now => Math.floor(now / DAY) * DAY + DAY;
const nextWeek = now => Math.floor(now / DAY) * DAY + (7 - (new Date(now).getUTCDay() + 6) % 7) * DAY;

/* ---------- helpers ---------- */
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const parse = (t, d) => { try { const v = JSON.parse(t); return v ?? d; } catch { return d; } };
function hash32(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function rnd() { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] / 4294967296; }
const tok = () => [...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(16).padStart(2, '0')).join('');
const dayStart = now => Math.floor(now / DAY) * DAY;
const periodStart = (per, now) => per === 'week' ? Date.parse(weekKey(now).slice(1) + 'T00:00:00Z') : dayStart(now);
const periodEnd = (per, now) => per === 'week' ? nextWeek(now) : nextDay(now);
// the guard rows (see card_guard): after a step that must change exactly one row, and for a condition that must hold
const guardChanged = DB => DB.prepare('INSERT INTO card_guard (ok) VALUES (changes())');
const guardTrue = (DB, sql, ...args) => DB.prepare(`INSERT INTO card_guard (ok) SELECT (${sql})`).bind(...args);
const guardClear = DB => DB.prepare('DELETE FROM card_guard');

async function ensureWallet(env, user, now) {
  let w = await env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
  if (!w) {
    await env.DB.prepare('INSERT OR IGNORE INTO card_wallet (user, created) VALUES (?, ?)').bind(user, now).run();
    w = await env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
  }
  return needsReset(w) ? resetWallet(env, user, w, now) : w;
}
const needsReset = w => w && w.created < RESET_AT && !parse(w.prog, {})._reset;
// Once per wallet from before RESET_AT: only the welcome gift's coins stay (less 100 for each pack opened), achievement and
// bounty payments are forgotten so they can be earned again, and the progress the bank kept starts over.
async function resetWallet(env, user, w, now) {
  const keep = Math.max(0, (w.welcomed ? WELCOME : 0) - w.packs * PACK_PRICE), DB = env.DB;
  try {
    await DB.batch([
      DB.prepare('UPDATE card_wallet SET coins = ?, prog = ? WHERE user = ? AND prog = ?').bind(keep, JSON.stringify({ _reset: now }), user, w.prog), guardChanged(DB),
      DB.prepare('DELETE FROM card_ach WHERE user = ?').bind(user),
      DB.prepare('INSERT INTO card_ledger (user, at, coins, why) VALUES (?, ?, ?, ?)').bind(user, now, keep - w.coins, 'reset: achievements pay for new progress only'),
      guardClear(DB),
    ]);
  } catch (e) {}                                                     // (another request reset it first)
  return DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
}

// Today's bounties (and this week's) for a game, made the first time they're asked for. Picks are steady for the day.
function pickDaily(G, user, day, prog, n, not = []) {
  const pool = Object.keys(G.bounty).filter(id => !G.bounty[id].ok || G.bounty[id].ok(prog)), out = [];
  const order = pool.map(id => [hash32(user + '|' + day + '|' + n + '|' + id), id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  for (const id of order) if (out.length < DAILY_N && !not.includes(id)) out.push(id);
  return out;
}
async function bountyRows(env, user, game, now, prog) {
  const G = GAMES[game], day = dayKey(now), week = weekKey(now);
  const make = (key, ids) => env.DB.prepare('INSERT OR IGNORE INTO card_bounty (user, game, day, ids, prog, at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(user, game, key, JSON.stringify(ids), JSON.stringify(ids.map(() => 0)), now);
  await env.DB.batch([make(day, pickDaily(G, user, day, prog, 0)), make(week, weeklyFor(G, prog))]);
  const { results } = await env.DB.prepare('SELECT day, ids, prog, rerolled FROM card_bounty WHERE user = ? AND game = ? AND day IN (?, ?)').bind(user, game, day, week).all();
  const by = Object.fromEntries((results || []).map(r => [r.day, r]));
  return { day, week, daily: by[day], weekly: by[week] };
}

// Pay whatever a game's achievements and bounties now owe. Achievement and bounty rows are inserted with a fresh token,
// and the same batch adds up only the rows that token marks, so a payment can never be counted twice.
async function payOut(env, user, game, rows, now) {
  if (!rows.length) return [];
  const t = tok(), DB = env.DB;
  const res = await DB.batch([
    ...rows.map(r => DB.prepare('INSERT OR IGNORE INTO card_ach (user, game, id, at, coins, tok) VALUES (?, ?, ?, ?, ?, ?)').bind(user, game, r.id, now, r.coins, t)),
    DB.prepare('UPDATE card_wallet SET coins = coins + (SELECT COALESCE(SUM(coins), 0) FROM card_ach WHERE tok = ?) WHERE user = ?').bind(t, user),
    DB.prepare(`INSERT INTO card_ledger (user, at, coins, gems, why) SELECT user, ?, coins, 0, ? || id FROM card_ach WHERE tok = ?`).bind(now, game + ':', t),
    DB.prepare('SELECT id, coins FROM card_ach WHERE tok = ?').bind(t),
  ]);
  const paid = new Set((res[res.length - 1].results || []).map(r => r.id));
  return rows.filter(r => paid.has(r.id)).map(r => ({ coins: r.coins, why: r.why }));
}

// One game's run: an Olympus Hunt save (by when it was started) or a Brick & Coin company (name, start, born).
const runOf = (game, s) => game === 'oh' ? 'o' + n0(s.createdAt) : 'c' + String(s.co || '').slice(0, 80);
const runStart = (game, s) => game === 'oh' ? n0(s.createdAt) : n0(Number(String(s.co || '').split('|')[2]));

/* ---------- awards from a stored save ---------- */
// Called by the saves PUT (src/index.js) once a save is stored. prev: the server's copy it replaced (null if none, or if the
// player picked another device's copy). Returns [{coins, why}] for the game's toasts. Never throws past the caller's catch.
export async function cardsOnSave(env, user, game, save, prev, now = Date.now()) {
  const G = GAMES[game]; if (!G || !save || typeof save !== 'object') return [];
  let p, x;
  for (let tries = 0; ; tries++) {
    const w = await ensureWallet(env, user, now), allProg = parse(w.prog, {}), old = obj(allProg[game]), fresh = G.prog(save);
    // progress only goes up: the best each achievement has reached in any save, plus what bounties need to know
    p = { ...old, ...fresh };
    // achievements whose measure changed (v2) start over, once
    if (old._v !== ACH_V) { for (const a of G.ach) if (a.v2) delete p[a.id]; p._v = ACH_V; }
    // where this game (save or company) stood when the bank first saw it, if it was started before RESET_AT (see there)
    const base = { ...obj(old._base) }, run = runOf(game, save), newer = runStart(game, save) >= RESET_AT, baseOf = a => a.base ? a.base(save) : n0(a.m(save));
    if (!(run in base)) base[run] = newer ? { _v: ACH_V } : { ...Object.fromEntries(G.ach.map(a => [a.id, baseOf(a)])), _v: ACH_V };
    else if (obj(base[run])._v !== ACH_V) {                          // seen before the measures changed: those are measured from now
      const b = { ...obj(base[run]), _v: ACH_V }; if (!newer) for (const a of G.ach) if (a.v2) b[a.id] = baseOf(a); base[run] = b;
    }
    const runs = Object.keys(base); if (runs.length > 12) delete base[runs[0]];
    p._base = base;
    const perCo = G.perCo && Array.isArray(save.cl);                 // (a Brick & Coin server from before cl: as one company)
    for (const a of G.ach) {
      if (perCo && a.co) continue;
      const b = base[run] && base[run][a.id], mv = n0(a.m(save)), b0 = n0(b);
      const got = a.prog ? a.prog(save, newer ? undefined : b) : a.count ? mv - b0 : b0 >= a.t ? 0 : mv;
      p[a.id] = Math.max(n0(p[a.id]), Math.min(a.t, Math.max(0, got)));
    }
    if (perCo) G.perCo(save, old, p);
    for (const k of Object.keys(fresh)) if (typeof fresh[k] === 'number') p[k] = Math.max(n0(old[k]), n0(fresh[k]));
    x = G.delta(prev, save, old);
    allProg[game] = p;
    const progText = JSON.stringify(allProg);
    if (progText === w.prog) break;
    // written only if nothing else changed it since it was read (Brick & Coin's bounties count from the last totals)
    const r = await env.DB.prepare('UPDATE card_wallet SET prog = ? WHERE user = ? AND prog = ?').bind(progText, user, w.prog).run();
    if (r.meta.changes) break;
    if (tries >= 3) return [];                                       // another save kept changing it: this one counts next time
  }
  const { results: doneRows } = await env.DB.prepare('SELECT id FROM card_ach WHERE user = ? AND game = ?').bind(user, game).all();
  const done = new Set((doneRows || []).map(r => r.id));
  const owed = G.ach.filter(a => !done.has(a.id) && p[a.id] >= a.t).map(a => ({ id: a.id, coins: a.coins, why: a.name }));
  // bounties: add what this save did to today's and this week's
  if (Object.values(x).some(v => v > 0)) owed.push(...await bountyStep(env, user, game, now, p, x, done));
  return payOut(env, user, game, owed, now);
}
async function bountyStep(env, user, game, now, prog, x, done) {
  const G = GAMES[game], out = [];
  for (let tries = 0; tries < 3; tries++) {
    const b = await bountyRows(env, user, game, now, prog); out.length = 0;
    let lost = false;
    for (const [row, defs, coins, idOf] of [[b.daily, G.bounty, BOUNTY_COINS, i => `d:${b.day}:${i}`], [b.weekly, G.weekly, WEEKLY_COINS, () => 'w:' + b.week]]) {
      if (!row) continue;
      const ids = parse(row.ids, []), pr = parse(row.prog, []), next = ids.map((id, i) => defs[id] ? Math.min(defs[id].t, n0(pr[i]) + n0(defs[id].d(x, prog))) : n0(pr[i]));
      if (next.every((v, i) => v === n0(pr[i]))) continue;
      const r = await env.DB.prepare('UPDATE card_bounty SET prog = ? WHERE user = ? AND game = ? AND day = ? AND prog = ?')
        .bind(JSON.stringify(next), user, game, row.day, row.prog).run();
      if (!r.meta.changes) { lost = true; break; }                 // another save changed it meanwhile: start again
      ids.forEach((id, i) => { const k = idOf(i); if (defs[id] && next[i] >= defs[id].t && !done.has(k)) out.push({ id: k, coins, why: 'Bounty: ' + defs[id].text(prog) }); });
    }
    if (!lost) return out;
  }
  return out;
}

/* ---------- calls from Brick & Coin's server ----------
   Brick & Coin's players log in there, so its server (never the browser) calls these routes over the service binding,
   saying which account with X-Cards-User and proving it's Brick & Coin with X-Cards-Key: the secret CARDS_KEY, set on both
   Workers. Without the right key nothing happens. POST /api/cards/bcsync takes a summary of the player's saved game
   (see the Brick & Coin section above) and pays what it owes; every other route works as it does for Olympus Hunt. */
function sameText(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function cardsForwarded(req, env, url) {
  // The key, if it's set here. Without it, a call over a service binding is trusted: such a call has no cf object, while
  // every request from the internet does (Cloudflare adds it at the edge), and only Connor's own Workers can bind to this one.
  const keyOk = !!env.CARDS_KEY && env.CARDS_KEY.length >= 16 && sameText(req.headers.get('X-Cards-Key') || '', env.CARDS_KEY);
  if (!keyOk && !(!env.CARDS_KEY && !req.cf)) return json({ error: 'Not allowed.' }, 403);
  if (url.pathname === '/api/cards/ping') return json({ ok: true });       // Brick & Coin's health check: can it reach the bank?
  const name = String(req.headers.get('X-Cards-User') || '').toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name) || !(await env.DB.prepare('SELECT 1 FROM users WHERE name = ?').bind(name).first())) return json({ error: 'No such account.' }, 404);
  if (url.pathname === '/api/cards/bcsync' && req.method === 'POST') {
    const b = await body(req), sum = b && typeof b.summary === 'object' && b.summary && !Array.isArray(b.summary) ? b.summary : null;
    if (!sum) return json({ error: 'No summary.' }, 400);
    return json({ awards: await cardsOnSave(env, name, 'bc', sum, null) });
  }
  return cardsRoute(req, env, url, { name });
}

/* ---------- routes ---------- */
// /api/cards/* for a signed-in Olympus Hunt account. (Brick & Coin's server will forward to these with CARDS_KEY.)
export async function cardsRoute(req, env, url, user) {
  const path = url.pathname, method = req.method, now = Date.now();
  const game = url.searchParams.get('game') || 'oh';
  if (!GAMES[game]) return json({ error: 'No such game.' }, 400);
  if (path === '/api/cards/peek' && method === 'GET') return json(await peek(env, user.name, game, now));
  if (path === '/api/cards/me' && method === 'GET') return json(await me(env, user.name, game, now));
  if (path === '/api/cards/open' && method === 'POST') {
    // test only: a local server started with the var CARDS_TEST = '1' forces a gilded third card or a Divine when the request
    // asks (X-Cards-Test: gild or divine), so test/server_check.js needn't open a thousand packs. Never set on the live Workers.
    const b = await body(req), test = env.CARDS_TEST === '1' ? String(req.headers.get('X-Cards-Test') || '') : '';
    const r = await openPack(env, user.name, String(b.set || ''), now, test, b.kind === 'grand' ? 'grand' : 'pack'); return json(r, r.status || 200);
  }
  if (path === '/api/cards/reroll' && method === 'POST') { const b = await body(req); const r = await reroll(env, user.name, game, Number(b.i), now); return json(r, r.status || 200); }
  // step 4: gems, power-ups and trades
  const post = method === 'POST', b = post ? await body(req) : null, out = r => json(r, r.status || 200);
  if (path === '/api/cards/sell' && post) return out(await sell(env, user.name, b.cards, now));
  if (path === '/api/cards/forge' && post) return out(await forge(env, user.name, String(b.id || ''), now));
  if (path === '/api/cards/buy' && post) return out(await buyPowerup(env, user.name, String(b.item || ''), now));
  if (path === '/api/cards/grants' && method === 'GET') return out(await grantsFor(env, user.name, game));
  if (path === '/api/cards/grants/done' && post) return out(await grantsDone(env, user.name, b.ids, now));
  if (path === '/api/cards/trades' && method === 'GET') return out(await trades(env, user.name, now));
  if (path === '/api/cards/trades/spares' && method === 'GET') return out(await sparesOf(env, user.name, String(url.searchParams.get('name') || ''), now));
  if (path === '/api/cards/trades/offer' && post) return out(await offer(env, user.name, b, now));
  if (path === '/api/cards/trades/accept' && post) return out(await accept(env, user.name, String(b.id || ''), now));
  if (path === '/api/cards/trades/decline' && post) return out(await tradeEnd(env, user.name, String(b.id || ''), 'declined', now));
  if (path === '/api/cards/trades/cancel' && post) return out(await tradeEnd(env, user.name, String(b.id || ''), 'cancelled', now));
  return json({ error: 'Not found.' }, 404);
}
async function body(req) { try { return await req.json(); } catch { return {}; } }

// Cheap, for the game's title screen: coins, and whether the Trading Cards button gets its dot.
async function peek(env, user, game, now) {
  let w = await env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
  if (!w) return { coins: 0, gems: 0, dot: true, gift: WELCOME, trades: 0 };
  if (needsReset(w)) w = await resetWallet(env, user, w, now);
  const [fresh, tr] = await Promise.all([env.DB.prepare('SELECT COUNT(*) AS n FROM card_ach WHERE user = ? AND game = ? AND at > ?').bind(user, game, w.seen).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM card_trade WHERE other = ? AND status = 'open' AND at > ?").bind(user, now - TRADE.days * DAY).first()]);
  const trades = tr ? tr.n : 0;
  const dot = !w.welcomed || w.coins >= PACK_PRICE || (fresh && fresh.n > 0) || dayKey(w.seen) !== dayKey(now) || trades > 0;
  return { coins: w.coins, gems: w.gems, dot: !!dot, gift: w.welcomed ? 0 : WELCOME, trades };
}

// Everything the Trading Cards page shows. The first visit pays the welcome gift, and catches up on achievements from the
// saves the server already has (players who reached them before Trading Cards existed).
async function me(env, user, game, now) {
  let w = await ensureWallet(env, user, now);
  let welcome = 0, caught = [];
  if (!w.welcomed) {
    const r = await env.DB.prepare('UPDATE card_wallet SET coins = coins + ?, welcomed = 1 WHERE user = ? AND welcomed = 0').bind(WELCOME, user).run();
    if (r.meta.changes) { welcome = WELCOME; await env.DB.prepare('INSERT INTO card_ledger (user, at, coins, why) VALUES (?, ?, ?, ?)').bind(user, now, WELCOME, 'welcome gift').run(); }
  }
  const allProg = parse(w.prog, {});
  // (and once more after the measures changed (ACH_V), so the page shows the new ones, and pays what they now owe, at once)
  if (game === 'oh' && (!allProg.oh || obj(allProg.oh)._v !== ACH_V)) {
    const { results } = await env.DB.prepare('SELECT data FROM saves WHERE name = ?').bind(user).all();
    for (const row of results || []) { const s = parse(row.data, null); if (s) caught.push(...await cardsOnSave(env, user, 'oh', s, null, now)); }
  }
  w = await env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
  const G = GAMES[game], prog = obj(parse(w.prog, {})[game]);
  const [{ results: own }, { results: ach }, b, { results: pity }, power, tr, { results: gl }, { results: gilt }, gt] = await Promise.all([
    env.DB.prepare('SELECT card, n, foil FROM card_own WHERE user = ?').bind(user).all(),
    env.DB.prepare('SELECT id FROM card_ach WHERE user = ? AND game = ?').bind(user, game).all(),
    bountyRows(env, user, game, now, prog),
    env.DB.prepare('SELECT card_set, since FROM card_pity WHERE user = ?').bind(user).all(),
    powerState(env, user, now),
    env.DB.prepare("SELECT COUNT(*) AS n FROM card_trade WHERE other = ? AND status = 'open' AND at > ?").bind(user, now - TRADE.days * DAY).first(),
    env.DB.prepare('SELECT card, no FROM card_gilded WHERE user = ? ORDER BY no').bind(user).all(),
    env.DB.prepare('SELECT card, n FROM card_serial WHERE card IN (SELECT card FROM card_gilded WHERE user = ?)').bind(user).all(),
    env.DB.prepare(GRAND_TODAY).bind(user, dayStart(now)).first(),
  ]);
  await env.DB.prepare('UPDATE card_wallet SET seen = ? WHERE user = ?').bind(now, user).run();
  const done = new Set((ach || []).map(r => r.id));
  const bounties = (row, defs, coins, idOf) => row ? parse(row.ids, []).map((id, i) => ({ i, id, text: defs[id] ? defs[id].text(prog) : id, t: defs[id] ? defs[id].t : 1,
    p: n0(parse(row.prog, [])[i]), coins, done: done.has(idOf(i)), pct: !!(defs[id] && defs[id].pct) })) : [];
  return {
    game, coins: w.coins, gems: w.gems, packs: w.packs, welcome, caught, power, trades: tr ? tr.n : 0, grand: gt ? gt.n : 0,
    own: ownOut(new Map([...withGilded(own, gl)].filter(([, r]) => r.n > 0))), gilt: Object.fromEntries((gilt || []).map(r => [r.card, r.n])),
    pity: Object.fromEntries((pity || []).map(r => [r.card_set, PITY - 1 - r.since])),
    // before: a milestone a game had reached before the reset (it pays again in a new game)
    // (progress kept before the measures changed (ACH_V) isn't shown: it's measured again at the game's next sync)
    ach: G.ach.map(a => { const p = a.v2 && prog._v !== ACH_V ? 0 : Math.min(a.t, n0(prog[a.id])), d = done.has(a.id);
      const before = !d && p < a.t && !a.count && !a.prog && !a.co && Object.values(obj(prog._base)).some(b => n0(obj(b)[a.id]) >= a.t);
      return { id: a.id, name: a.name, coins: a.coins, kind: a.kind, t: a.t, p, done: d, ...(before ? { before: true } : {}) }; }),
    daily: { reset: nextDay(now) - now, reroll: !!b.daily && !b.daily.rerolled, list: bounties(b.daily, G.bounty, BOUNTY_COINS, i => `d:${b.day}:${i}`) },
    weekly: { reset: nextWeek(now) - now, list: bounties(b.weekly, G.weekly, WEEKLY_COINS, () => 'w:' + b.week) },
  };
}

// Open a pack: take the coins, roll it here, put the cards in the library. Bad-luck protection: after PITY - 1 packs of a
// set without a Mythic, the next has one. kind 'grand': a grand pack, eight cards for GRAND.gems gems, GRAND.perDay a day
// (counted by its ledger rows, written in the same batch that takes the gems).
const GRAND_TODAY = "SELECT COUNT(*) AS n FROM card_ledger WHERE user = ? AND why LIKE 'grand:%' AND at >= ?";
async function openPack(env, user, set, now, test = '', kind = 'pack') {
  if (!SETS[set]) return { error: 'There’s no pack like that.', status: 400 };
  const grand = kind === 'grand', DB = env.DB;
  await ensureWallet(env, user, now);
  if (grand) {
    let took = true;
    try {
      await DB.batch([
        DB.prepare(`UPDATE card_wallet SET gems = gems - ?, packs = packs + 1, last = ? WHERE user = ? AND gems >= ? AND last <= ? AND (${GRAND_TODAY}) < ?`)
          .bind(GRAND.gems, now, user, GRAND.gems, now - OPEN_GAP, user, dayStart(now), GRAND.perDay), guardChanged(DB),
        DB.prepare('INSERT INTO card_ledger (user, at, gems, why) VALUES (?, ?, ?, ?)').bind(user, now, -GRAND.gems, 'grand:' + set),
        guardClear(DB),
      ]);
    } catch (e) { took = false; }
    if (!took) {
      const [w, c] = await Promise.all([DB.prepare('SELECT gems FROM card_wallet WHERE user = ?').bind(user).first(), DB.prepare(GRAND_TODAY).bind(user, dayStart(now)).first()]);
      if (c.n >= GRAND.perDay) return { error: `That’s ${GRAND.perDay} grand packs today, the most there can be. More tomorrow.`, gems: w.gems, status: 429 };
      if (w.gems < GRAND.gems) return { error: `A grand pack is ${GRAND.gems} gems. You have ${w.gems}.`, gems: w.gems, status: 402 };
      return { error: 'One pack at a time.', status: 429 };
    }
  } else {
    const take = await DB.prepare('UPDATE card_wallet SET coins = coins - ?, packs = packs + 1, last = ? WHERE user = ? AND coins >= ? AND last <= ?')
      .bind(PACK_PRICE, now, user, PACK_PRICE, now - OPEN_GAP).run();
    if (!take.meta.changes) {
      const w = await DB.prepare('SELECT coins FROM card_wallet WHERE user = ?').bind(user).first();
      return w && w.coins < PACK_PRICE ? { error: `You need ${PACK_PRICE} coins to open a pack.`, coins: w.coins, status: 402 } : { error: 'One pack at a time.', status: 429 };
    }
  }
  try {
    const p = await env.DB.prepare('SELECT since FROM card_pity WHERE user = ? AND card_set = ?').bind(user, set).first(), since = p ? p.since : 0;
    // a Divine counts as a Mythic for the bad-luck protection
    const pull = grand ? rollPack(set, rnd, test === 'divine' ? 'D' : since >= PITY - 1 ? 'M' : null, GRAND.slots, GRAND)
      : rollPack(set, rnd, test === 'divine' ? 'D' : since >= PITY - 1 ? 'M' : null);
    if (test === 'gild') Object.assign(pull[2], { gild: true, foil: false });
    const mythic = pull.some(c => RAR[CARD[c.id].r].rank >= RAR.M.rank);
    const ids = [...new Set(pull.map(c => c.id))];
    const { results: had } = await DB.prepare(`SELECT card FROM card_own WHERE user = ? AND n > 0 AND card IN (${ids.map(() => '?').join(',')})`).bind(user, ...ids).all();
    const have = new Set((had || []).map(r => r.card));
    await DB.batch([
      ...pull.map(c => DB.prepare(`INSERT INTO card_own (user, card, n, foil, at) VALUES (?, ?, 1, ?, ?)
        ON CONFLICT(user, card) DO UPDATE SET n = n + 1, foil = foil + excluded.foil`).bind(user, c.id, c.foil ? 1 : 0, now)),
      // a gilded copy takes the card's next number
      ...pull.filter(c => c.gild).flatMap(c => [
        DB.prepare('INSERT INTO card_serial (card, n) VALUES (?, 1) ON CONFLICT(card) DO UPDATE SET n = n + 1').bind(c.id),
        DB.prepare('INSERT INTO card_gilded (card, no, user, at) SELECT card, n, ?, ? FROM card_serial WHERE card = ?').bind(user, now, c.id)]),
      DB.prepare(`INSERT INTO card_pity (user, card_set, since) VALUES (?, ?, ?) ON CONFLICT(user, card_set) DO UPDATE SET since = excluded.since`).bind(user, set, mythic ? 0 : since + 1),
      ...(grand ? [] : [DB.prepare('INSERT INTO card_ledger (user, at, coins, why) VALUES (?, ?, ?, ?)').bind(user, now, -PACK_PRICE, 'pack:' + set)]),
    ]);
    const seen = new Set(), nos = {}, gi = [...new Set(pull.filter(c => c.gild).map(c => c.id))];
    if (gi.length) {
      const { results } = await DB.prepare(`SELECT g.card, MAX(g.no) AS no, s.n AS of FROM card_gilded g JOIN card_serial s ON s.card = g.card
        WHERE g.user = ? AND g.at = ? AND g.card IN (${gi.map(() => '?').join(',')}) GROUP BY g.card`).bind(user, now, ...gi).all();
      for (const r of results || []) nos[r.card] = r;
    }
    const out = pull.map(c => {
      const isNew = !have.has(c.id) && !seen.has(c.id); seen.add(c.id);
      return c.gild && nos[c.id] ? { id: c.id, foil: false, gild: nos[c.id].no, isNew } : { id: c.id, foil: c.foil, isNew };
    });
    const [w, gt] = await Promise.all([DB.prepare('SELECT coins, gems FROM card_wallet WHERE user = ?').bind(user).first(), DB.prepare(GRAND_TODAY).bind(user, dayStart(now)).first()]);
    return { pull: out, coins: w.coins, gems: w.gems, grand: gt ? gt.n : 0, pity: mythic ? PITY - 1 : PITY - 2 - since, gilt: Object.fromEntries(Object.values(nos).map(r => [r.card, r.of])) };
  } catch (e) {
    // the pack never opened: the coins (or gems) go back
    if (grand) await DB.batch([DB.prepare('UPDATE card_wallet SET gems = gems + ?, packs = packs - 1 WHERE user = ?').bind(GRAND.gems, user),
      DB.prepare('DELETE FROM card_ledger WHERE user = ? AND at = ? AND why = ?').bind(user, now, 'grand:' + set)]);
    else await DB.prepare('UPDATE card_wallet SET coins = coins + ?, packs = packs - 1 WHERE user = ?').bind(PACK_PRICE, user).run();
    throw e;
  }
}

// Swap one of today's bounties for another, once a day. A finished one can't be swapped.
async function reroll(env, user, game, i, now) {
  const G = GAMES[game], w = await ensureWallet(env, user, now), prog = obj(parse(w.prog, {})[game]);
  const b = await bountyRows(env, user, game, now, prog), row = b.daily;
  if (!row || row.rerolled) return { error: 'You’ve already swapped a bounty today.', status: 409 };
  const ids = parse(row.ids, []), pr = parse(row.prog, []);
  if (!(i >= 0 && i < ids.length)) return { error: 'No such bounty.', status: 400 };
  if (G.bounty[ids[i]] && n0(pr[i]) >= G.bounty[ids[i]].t) return { error: 'That one’s done already.', status: 409 };
  const pick = pickDaily(G, user, b.day, prog, 1, ids)[0];
  if (!pick) return { error: 'There’s nothing to swap it for yet.', status: 409 };
  const ni = ids.slice(), np = pr.slice(); ni[i] = pick; np[i] = 0;
  const r = await env.DB.prepare('UPDATE card_bounty SET ids = ?, prog = ?, rerolled = 1 WHERE user = ? AND game = ? AND day = ? AND rerolled = 0 AND ids = ?')
    .bind(JSON.stringify(ni), JSON.stringify(np), user, game, b.day, row.ids).run();
  if (!r.meta.changes) return { error: 'You’ve already swapped a bounty today.', status: 409 };
  return { ok: true, ...(await me(env, user, game, now)) };
}

// For the owner's dashboard: coins handed out and packs opened, all time.
export async function cardsTotals(env) {
  const r = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM card_wallet) AS players, (SELECT COALESCE(SUM(packs), 0) FROM card_wallet) AS packs,
    (SELECT COALESCE(SUM(coins), 0) FROM card_ledger WHERE coins > 0) AS issued, (SELECT COALESCE(SUM(coins), 0) FROM card_wallet) AS held`).first();
  return r || { players: 0, packs: 0, issued: 0, held: 0 };
}

/* ---------- gems: selling spares and forging (step 4) ---------- */
// What a card list asks for, by card: { id: { plain, foil } }, from [{id, foil}] (one entry a copy) or [{id, plain, foil}] (counts).
function tally(list, most = 200) {
  const out = new Map();
  for (const x of Array.isArray(list) ? list.slice(0, most) : []) {
    const id = String(x && x.id || ''); if (!CARD[id] || Number(x.gild) > 0) continue;     // gilded copies: gildList
    const t = out.get(id) || { plain: 0, foil: 0 };
    if ('plain' in x || typeof x.foil === 'number') { t.plain += Math.max(0, Math.floor(Number(x.plain) || 0)); t.foil += Math.max(0, Math.floor(Number(x.foil) || 0)); }
    else if (x.foil === true) t.foil++; else t.plain++;
    out.set(id, t);
  }
  for (const [id, t] of out) if (!t.plain && !t.foil) out.delete(id);
  return out;
}
// The gilded copies a card list names, each once: [{id, no}] from entries {id, gild: no}.
function gildList(list, most = 200) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(list) ? list.slice(0, most) : []) {
    const id = String(x && x.id || ''), no = Math.floor(Number(x && x.gild) || 0), k = id + '#' + no;
    if (!CARD[id] || !(no > 0) || seen.has(k)) continue;
    seen.add(k); out.push({ id, no });
  }
  return out;
}
const idsOf = (want, gl) => [...new Set([...want.keys(), ...gl.map(x => x.id)])];
// card_own rows with g: the numbers of the gilded copies
function withGilded(rows, gl) {
  const m = new Map((rows || []).filter(r => CARD[r.card]).map(r => [r.card, { card: r.card, n: r.n, foil: r.foil, g: [] }]));
  for (const r of gl || []) { const o = m.get(r.card); if (o) o.g.push(r.no); }
  return m;
}
async function ownRows(env, user, ids) {
  if (!ids.length) return new Map();
  const q = ids.map(() => '?').join(',');
  const [{ results }, { results: gl }] = await Promise.all([
    env.DB.prepare(`SELECT card, n, foil FROM card_own WHERE user = ? AND card IN (${q})`).bind(user, ...ids).all(),
    env.DB.prepare(`SELECT card, no FROM card_gilded WHERE user = ? AND card IN (${q}) ORDER BY no`).bind(user, ...ids).all()]);
  return withGilded(results, gl);
}
// Spares a user holds of the wanted cards (and gilded copies, by number)? The first copy of every card is never sold or traded.
function hasSpares(rows, want, gl = []) {
  for (const id of idsOf(want, gl)) {
    const r = rows.get(id), g = r ? r.g : [], sp = spareOf(r ? r.n : 0, r ? r.foil : 0, g.length), t = want.get(id) || { plain: 0, foil: 0 }, mine = gl.filter(x => x.id === id);
    if (t.plain > sp.plain || t.foil > sp.foil || mine.length > sp.gild || mine.some(x => !g.includes(x.no))) return false;
  }
  return true;
}
// SQL that takes copies of a card away only if they're spares (the same rule as spareOf), for a guard to check. Plain and
// foil copies are counted without the gilded ones (G_HERE).
const G_HERE = '(SELECT COUNT(*) FROM card_gilded WHERE card_gilded.user = card_own.user AND card_gilded.card = card_own.card)';
const TAKE_SPARES = `UPDATE card_own SET n = n - ?, foil = foil - ? WHERE user = ? AND card = ?
  AND (CASE WHEN foil > 0 THEN n - ${G_HERE} - foil >= ? AND foil - 1 >= ? ELSE n - ${G_HERE} - 1 >= ? AND ? = 0 END)`;
// A gilded copy may go while a plain or foil copy of the card stays, or another gilded one does. (?1 user, ?2 card, ?3 number)
const GILD_FREE = `((SELECT n FROM card_own WHERE user = ?1 AND card = ?2) - (SELECT COUNT(*) FROM card_gilded WHERE user = ?1 AND card = ?2) >= 1
  OR (SELECT COUNT(*) FROM card_gilded WHERE user = ?1 AND card = ?2) >= 2)`;
const dropOne = (DB, user, id) => [DB.prepare('UPDATE card_own SET n = n - 1 WHERE user = ? AND card = ? AND n >= 1').bind(user, id), guardChanged(DB)];
// (any: the player asked to sell it even if it's their last copy)
const sellGilded = (DB, user, x, any = false) => [DB.prepare(`DELETE FROM card_gilded WHERE user = ?1 AND card = ?2 AND no = ?3 AND ${any ? '1' : GILD_FREE}`).bind(user, x.id, x.no), guardChanged(DB), ...dropOne(DB, user, x.id)];
// (the copy keeps its number, and counts for its new holder at once, so neither side's plain and foil counts move)
const moveGilded = (DB, from, to, x, now) => [DB.prepare(`UPDATE card_gilded SET user = ?4 WHERE user = ?1 AND card = ?2 AND no = ?3 AND ${GILD_FREE}`).bind(from, x.id, x.no, to),
  guardChanged(DB), ...dropOne(DB, from, x.id), giveCards(DB, to, x.id, { plain: 1, foil: 0 }, now)];
const takeSpares = (DB, user, id, t) => DB.prepare(TAKE_SPARES).bind(t.plain + t.foil, t.foil, user, id, t.plain, t.foil, t.plain + t.foil, t.foil);
const giveCards = (DB, user, id, t, now) => DB.prepare(`INSERT INTO card_own (user, card, n, foil, at) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(user, card) DO UPDATE SET n = n + excluded.n, foil = foil + excluded.foil`).bind(user, id, t.plain + t.foil, t.foil, now);
const ownOut = rows => Object.fromEntries([...rows.values()].map(r => [r.card, r.g && r.g.length ? [r.n, r.foil, r.g] : [r.n, r.foil]]));

// Sell cards for gems: cards [{id, plain, foil}] (how many plain and foil copies of each), and gilded copies [{id, gild: no}].
// Spares only, unless the entry says all: true (13 Dec 2026, Connor: "make sure you can sell your cards"): then every copy
// may go, the last one too, and the card leaves the Library (its row stays at n = 0, which reads as not owned).
const TAKE_ANY = `UPDATE card_own SET n = n - ?, foil = foil - ? WHERE user = ? AND card = ? AND n - ${G_HERE} - foil >= ? AND foil >= ?`;
async function sell(env, user, cards, now) {
  const list = Array.isArray(cards) ? cards : [], every = new Set(list.filter(x => x && x.all === true).map(x => String(x.id)));
  const want = tally(list), gl = gildList(list), ids = idsOf(want, gl);
  if (!ids.length) return { error: 'Pick some cards to sell.', status: 400 };
  await ensureWallet(env, user, now);
  const rows = await ownRows(env, user, ids);
  const spares = new Map([...want].filter(([id]) => !every.has(id))), whole = [...want].filter(([id]) => every.has(id));
  const gSpare = gl.filter(x => !every.has(x.id)), gWhole = gl.filter(x => every.has(x.id));
  if (!hasSpares(rows, spares, gSpare)) return { error: 'Those spares aren’t there any more. One of every card stays unless you sell your last one.', status: 409 };
  if (whole.some(([id, t]) => { const r = rows.get(id); return !r || t.plain > r.n - r.foil - r.g.length || t.foil > r.foil; })
    || gWhole.some(x => { const r = rows.get(x.id); return !r || !r.g.includes(x.no); })) return { error: 'You don’t have that many of that card.', status: 409 };
  let gems = 0, n = 0;
  for (const [id, t] of want) { gems += SELL[CARD[id].r] * (t.plain + t.foil * FOIL_SELL); n += t.plain + t.foil; }
  for (const x of gl) { gems += SELL[CARD[x.id].r] * GILD_SELL; n++; }
  const gone = [...every].filter(id => rows.get(id) && rows.get(id).n === ((want.get(id) || { plain: 0, foil: 0 }).plain + (want.get(id) || { foil: 0 }).foil + gWhole.filter(x => x.id === id).length));
  const DB = env.DB, why = `sold ${n} card${n > 1 ? 's' : ''}` + (gl.length ? ` (gilded ${gl.map(x => `${x.id} No. ${x.no}`).join(', ')})` : '') + (gone.length ? ` (last copy: ${gone.join(', ')})` : '');
  try {
    await DB.batch([
      ...[...spares].flatMap(([id, t]) => [takeSpares(DB, user, id, t), guardChanged(DB)]),
      ...whole.flatMap(([id, t]) => [DB.prepare(TAKE_ANY).bind(t.plain + t.foil, t.foil, user, id, t.plain, t.foil), guardChanged(DB)]),
      ...gSpare.flatMap(x => sellGilded(DB, user, x)),
      ...gWhole.flatMap(x => sellGilded(DB, user, x, true)),
      DB.prepare('UPDATE card_wallet SET gems = gems + ? WHERE user = ?').bind(gems, user), guardChanged(DB),
      DB.prepare('INSERT INTO card_ledger (user, at, gems, why) VALUES (?, ?, ?, ?)').bind(user, now, gems, why),
      guardClear(DB),
    ]);
  } catch (e) { return { error: 'Your cards changed meanwhile. Try again.', status: 409 }; }
  const w = await DB.prepare('SELECT gems FROM card_wallet WHERE user = ?').bind(user).first();
  return { ok: true, sold: n, got: gems, gems: w.gems, own: ownOut(await ownRows(env, user, ids)) };
}

// Forge a card you don't have yet, for gems.
async function forge(env, user, id, now) {
  const c = CARD[id]; if (!c) return { error: 'There’s no card like that.', status: 400 };
  const price = FORGE[c.r];
  if (!price) return { error: `A ${RAR[c.r].name} card can’t be forged. It only comes out of packs, or in a trade.`, status: 409 };
  const w = await ensureWallet(env, user, now);
  const had = await env.DB.prepare('SELECT n FROM card_own WHERE user = ? AND card = ? AND n > 0').bind(user, id).first();
  if (had) return { error: 'You have that card already. The forge only makes cards you’re missing.', status: 409 };
  if (w.gems < price) return { error: `Forging a ${c.name} takes ${price} gems. You have ${w.gems}.`, gems: w.gems, status: 402 };
  const DB = env.DB;
  try {
    await DB.batch([
      guardTrue(DB, 'NOT EXISTS (SELECT 1 FROM card_own WHERE user = ? AND card = ? AND n > 0)', user, id),
      DB.prepare('UPDATE card_wallet SET gems = gems - ? WHERE user = ? AND gems >= ?').bind(price, user, price), guardChanged(DB),
      DB.prepare(`INSERT INTO card_own (user, card, n, foil, at) VALUES (?, ?, 1, 0, ?) ON CONFLICT(user, card) DO UPDATE SET n = 1, foil = 0, at = excluded.at`).bind(user, id, now),
      DB.prepare('INSERT INTO card_ledger (user, at, gems, why) VALUES (?, ?, ?, ?)').bind(user, now, -price, 'forge:' + id),
      guardClear(DB),
    ]);
  } catch (e) { return { error: 'That didn’t work: try again.', status: 409 }; }
  const g = await DB.prepare('SELECT gems FROM card_wallet WHERE user = ?').bind(user).first();
  return { ok: true, id, gems: g.gems };
}

/* ---------- power-ups (step 4) ---------- */
const GAME_OF = Object.fromEntries(Object.entries(POWERUPS).flatMap(([g, list]) => list.map(p => [p.id, g])));
// How many of each power-up a user has bought this day or week, when each limit resets, and grants waiting in each game.
async function powerState(env, user, now) {
  const since = Math.min(periodStart('day', now), periodStart('week', now));
  const [{ results: bought }, { results: wait }] = await Promise.all([
    env.DB.prepare('SELECT item, at FROM card_grant WHERE user = ? AND at >= ?').bind(user, since).all(),
    env.DB.prepare('SELECT game, COUNT(*) AS n FROM card_grant WHERE user = ? AND claimed = 0 GROUP BY game').bind(user).all(),
  ]);
  const used = {};
  for (const [id, P] of Object.entries(POWERUP)) used[id] = { n: (bought || []).filter(r => r.item === id && r.at >= periodStart(P.per, now)).length, reset: periodEnd(P.per, now) - now };
  return { used, waiting: Object.fromEntries((wait || []).map(r => [r.game, r.n])) };
}
async function buyPowerup(env, user, item, now) {
  const P = POWERUP[item]; if (!P) return { error: 'There’s no power-up like that.', status: 400 };
  const w = await ensureWallet(env, user, now), since = periodStart(P.per, now);
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM card_grant WHERE user = ? AND item = ? AND at >= ?').bind(user, item, since).first();
  if (c.n >= P.limit) return { error: `That’s all the ${P.name} you can have ${P.per === 'week' ? 'this week' : 'today'}.`, status: 429 };
  if (w.gems < P.gems) return { error: `${P.name} is ${P.gems} gems. You have ${w.gems}.`, gems: w.gems, status: 402 };
  const DB = env.DB, id = 'g' + tok();
  try {
    await DB.batch([
      guardTrue(DB, '(SELECT COUNT(*) FROM card_grant WHERE user = ? AND item = ? AND at >= ?) < ?', user, item, since, P.limit),
      DB.prepare('UPDATE card_wallet SET gems = gems - ? WHERE user = ? AND gems >= ?').bind(P.gems, user, P.gems), guardChanged(DB),
      DB.prepare('INSERT INTO card_grant (id, user, game, item, at, claimed) VALUES (?, ?, ?, ?, ?, 0)').bind(id, user, GAME_OF[item], item, now),
      DB.prepare('INSERT INTO card_ledger (user, at, gems, why) VALUES (?, ?, ?, ?)').bind(user, now, -P.gems, 'power-up:' + item),
      guardClear(DB),
    ]);
  } catch (e) { return { error: 'That didn’t work: try again.', status: 409 }; }
  const g = await DB.prepare('SELECT gems FROM card_wallet WHERE user = ?').bind(user).first();
  return { ok: true, grant: { id, item, game: GAME_OF[item] }, gems: g.gems, power: await powerState(env, user, now) };
}
// The game asks for its waiting grants, applies them to its save (keeping their ids there), then says they're done.
async function grantsFor(env, user, game) {
  const { results } = await env.DB.prepare('SELECT id, item, at FROM card_grant WHERE user = ? AND game = ? AND claimed = 0 ORDER BY at LIMIT 50').bind(user, game).all();
  return { grants: (results || []).filter(r => POWERUP[r.item]) };
}
async function grantsDone(env, user, ids, now) {
  const list = (Array.isArray(ids) ? ids : []).map(String).filter(x => /^g[0-9a-f]{18}$/.test(x)).slice(0, 50);
  if (!list.length) return { ok: true, done: 0 };
  const r = await env.DB.prepare(`UPDATE card_grant SET claimed = ? WHERE user = ? AND claimed = 0 AND id IN (${list.map(() => '?').join(',')})`).bind(now, user, ...list).run();
  return { ok: true, done: r.meta.changes || 0 };
}

/* ---------- trades between players (step 4) ----------
   Card for card, spares only, up to TRADE.max a side, close in value (tradeFair). Both players need TRADE.minPacks packs
   opened and TRADE.minEarned coins earned from playing (achievements and bounties), so a fresh account's welcome gift can't
   be passed on. An offer waits TRADE.days days. Accepting swaps the cards in one batch, which fails whole if either player
   no longer has the spares. */
async function tradeReady(env, user) {
  const [w, e] = await Promise.all([env.DB.prepare('SELECT packs FROM card_wallet WHERE user = ?').bind(user).first(),
    env.DB.prepare('SELECT COALESCE(SUM(coins), 0) AS c FROM card_ach WHERE user = ?').bind(user).first()]);
  const packs = w ? w.packs : 0, earned = e ? e.c : 0;
  return { ok: packs >= TRADE.minPacks && earned >= TRADE.minEarned, packs, earned };
}
const notReady = r => `Trading opens once you’ve opened ${TRADE.minPacks} packs and earned ${TRADE.minEarned} coins by playing (you’re at ${Math.min(r.packs, TRADE.minPacks)} packs and ${Math.min(r.earned, TRADE.minEarned)} coins).`;
// a side of a trade: [{id, foil}], or {id, foil: false, gild: no} for a gilded copy
const cardList = list => (Array.isArray(list) ? list : []).slice(0, TRADE.max + 1).map(c => {
  const id = String(c && c.id || ''), g = Math.floor(Number(c && c.gild) || 0);
  return g > 0 ? { id, foil: false, gild: g } : { id, foil: !!(c && c.foil) };
});
const tradeRow = r => ({ id: r.id, from: r.user, to: r.other, give: parse(r.give, []), get: parse(r.get, []), status: r.status, at: r.at, done: r.done || 0 });
async function trades(env, user, now) {
  await env.DB.prepare("UPDATE card_trade SET status = 'expired' WHERE status = 'open' AND at <= ? AND (user = ? OR other = ?)").bind(now - TRADE.days * DAY, user, user).run();
  const [ready, { results: open }, { results: past }, today] = await Promise.all([
    tradeReady(env, user),
    env.DB.prepare("SELECT * FROM card_trade WHERE status = 'open' AND (user = ? OR other = ?) ORDER BY at DESC LIMIT 40").bind(user, user).all(),
    env.DB.prepare("SELECT * FROM card_trade WHERE status != 'open' AND (user = ? OR other = ?) AND MAX(at, done) > ? ORDER BY MAX(at, done) DESC LIMIT 12").bind(user, user, now - 14 * DAY).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM card_trade WHERE status = 'done' AND (user = ? OR other = ?) AND done >= ?").bind(user, user, dayStart(now)).first(),
  ]);
  return { me: user, ready: ready.ok, why: ready.ok ? '' : notReady(ready), packs: ready.packs, earned: ready.earned, today: today.n, rules: TRADE, expires: TRADE.days * DAY,
    incoming: (open || []).filter(r => r.other === user).map(tradeRow), outgoing: (open || []).filter(r => r.user === user).map(tradeRow), past: (past || []).map(tradeRow) };
}
async function userExists(env, name) { return /^[a-z0-9_]{3,20}$/.test(name) && !!(await env.DB.prepare('SELECT 1 FROM users WHERE name = ?').bind(name).first()); }
// Another player's spares, to pick what to ask for.
async function sparesOf(env, user, name, now) {
  name = name.trim().toLowerCase();
  if (name === user) return { error: 'That’s you! Type the name of the player you want to trade with.', status: 400 };
  if (!(await userExists(env, name))) return { error: 'There’s no player with that name.', status: 404 };
  const [me, them] = await Promise.all([tradeReady(env, user), tradeReady(env, name)]);
  if (!me.ok) return { error: notReady(me), status: 403 };
  const [{ results }, { results: gl }] = await Promise.all([env.DB.prepare('SELECT card, n, foil FROM card_own WHERE user = ? AND n > 1').bind(name).all(),
    env.DB.prepare('SELECT card, no FROM card_gilded WHERE user = ? ORDER BY no').bind(name).all()]);
  // gilded spares by number: all of them, or all but the first when gilded copies are all they have
  const spares = [...withGilded(results, gl).values()].map(r => { const sp = spareOf(r.n, r.foil, r.g.length); return { id: r.card, plain: sp.plain, foil: sp.foil, gild: r.g.slice(r.g.length - sp.gild) }; })
    .filter(x => x.plain + x.foil + x.gild.length > 0);
  return { name, ready: them.ok, spares };
}
async function offer(env, user, b, now) {
  const to = String(b.to || '').trim().toLowerCase(), give = cardList(b.give), get = cardList(b.get);
  if (to === user) return { error: 'You can’t trade with yourself.', status: 400 };
  if (!(await userExists(env, to))) return { error: 'There’s no player with that name.', status: 404 };
  if (!give.length || !get.length) return { error: 'A trade needs at least one card on each side.', status: 400 };
  if (give.length > TRADE.max || get.length > TRADE.max) return { error: `Up to ${TRADE.max} cards a side.`, status: 400 };
  if ([...give, ...get].some(c => !CARD[c.id])) return { error: 'There’s no card like that.', status: 400 };
  const vg = tradeValue(give), vt = tradeValue(get);
  if (!tradeFair(vg, vt)) return { error: 'That trade is too one-sided. Make the two sides closer in value.', status: 400 };
  const [me, them] = await Promise.all([tradeReady(env, user), tradeReady(env, to)]);
  if (!me.ok) return { error: notReady(me), status: 403 };
  if (!them.ok) return { error: `${to} can’t trade yet: they need ${TRADE.minPacks} packs opened and ${TRADE.minEarned} coins earned by playing.`, status: 403 };
  const mine = tally(give), theirs = tally(get), gMine = gildList(give), gTheirs = gildList(get);
  if (gMine.length + gTheirs.length !== [...give, ...get].filter(c => c.gild).length) return { error: 'Each gilded card can only go in once.', status: 400 };
  if (!hasSpares(await ownRows(env, user, idsOf(mine, gMine)), mine, gMine)) return { error: 'You can only trade spares: one of every card stays in your Library.', status: 409 };
  if (!hasSpares(await ownRows(env, to, idsOf(theirs, gTheirs)), theirs, gTheirs)) return { error: `${to} doesn’t have those spares.`, status: 409 };
  const [open, sent] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM card_trade WHERE user = ? AND status = 'open' AND at > ?").bind(user, now - TRADE.days * DAY).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM card_trade WHERE user = ? AND at >= ?').bind(user, dayStart(now)).first()]);
  if (open.n >= TRADE.open) return { error: `You have ${TRADE.open} offers waiting already. Cancel one, or wait for answers.`, status: 429 };
  if (sent.n >= TRADE.open * 2) return { error: 'That’s enough offers for today. Try again tomorrow.', status: 429 };
  const id = 't' + tok();
  await env.DB.prepare('INSERT INTO card_trade (id, user, other, give, get, status, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, user, to, JSON.stringify(give), JSON.stringify(get), 'open', now).run();
  return { ok: true, id, ...(await trades(env, user, now)) };
}
async function accept(env, user, id, now) {
  const r = await env.DB.prepare('SELECT * FROM card_trade WHERE id = ? AND other = ?').bind(id, user).first();
  if (!r || r.status !== 'open' || r.at <= now - TRADE.days * DAY) return { error: 'That offer isn’t open any more.', status: 409 };
  const from = r.user, give = cardList(parse(r.give, [])), get = cardList(parse(r.get, []));
  const [a, b] = await Promise.all([tradeReady(env, from), tradeReady(env, user)]);
  if (!b.ok) return { error: notReady(b), status: 403 };
  if (!a.ok) return { error: `${from} can’t trade at the moment.`, status: 403 };
  const day = dayStart(now), count = n => env.DB.prepare("SELECT COUNT(*) AS n FROM card_trade WHERE status = 'done' AND (user = ? OR other = ?) AND done >= ?").bind(n, n, day).first();
  const [ca, cb] = await Promise.all([count(from), count(user)]);
  if (cb.n >= TRADE.perDay) return { error: `That’s ${TRADE.perDay} trades today, the most there can be. Try again tomorrow.`, status: 429 };
  if (ca.n >= TRADE.perDay) return { error: `${from} has made ${TRADE.perDay} trades today. Try again tomorrow.`, status: 429 };
  const out = tally(give), back = tally(get), gOut = gildList(give), gBack = gildList(get), DB = env.DB;
  try {
    await DB.batch([
      DB.prepare("UPDATE card_trade SET status = 'done', done = ? WHERE id = ? AND other = ? AND status = 'open'").bind(now, id, user), guardChanged(DB),
      ...[...out].flatMap(([cid, t]) => [takeSpares(DB, from, cid, t), guardChanged(DB)]),
      ...[...back].flatMap(([cid, t]) => [takeSpares(DB, user, cid, t), guardChanged(DB)]),
      ...gOut.flatMap(x => moveGilded(DB, from, user, x, now)),
      ...gBack.flatMap(x => moveGilded(DB, user, from, x, now)),
      ...[...out].map(([cid, t]) => giveCards(DB, user, cid, t, now)),
      ...[...back].map(([cid, t]) => giveCards(DB, from, cid, t, now)),
      guardClear(DB),
    ]);
  } catch (e) {
    const now2 = await DB.prepare('SELECT status FROM card_trade WHERE id = ?').bind(id).first();
    if (now2 && now2.status === 'open') { await DB.prepare("UPDATE card_trade SET status = 'failed', done = ? WHERE id = ? AND status = 'open'").bind(now, id).run(); return { error: 'One of you doesn’t have those spares any more, so the trade was called off.', status: 409 }; }
    return { error: 'That offer isn’t open any more.', status: 409 };
  }
  const own = await ownRows(env, user, [...new Set([...idsOf(out, gOut), ...idsOf(back, gBack)])]);
  return { ok: true, own: ownOut(own), got: give, gave: get, ...(await trades(env, user, now)) };
}
async function tradeEnd(env, user, id, status, now) {
  const who = status === 'cancelled' ? 'user' : 'other';
  const r = await env.DB.prepare(`UPDATE card_trade SET status = ?, done = ? WHERE id = ? AND ${who} = ? AND status = 'open'`).bind(status, now, id, user).run();
  if (!r.meta.changes) return { error: 'That offer isn’t open any more.', status: 409 };
  return { ok: true, ...(await trades(env, user, now)) };
}
