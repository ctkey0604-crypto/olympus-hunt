// Trading Cards: the card bank for both Inspirapixel games (olympus-cards/PLAN.md, section 8).
// Olympus Hunt's Worker keeps every account's coins, gems and cards, rolls every pack, and pays achievements and
// bounties from the saves it already stores. The client never says "give me coins".
//   - Achievements belong to the account, not the save: one row per (account, game, id), paid once (INSERT OR IGNORE).
//   - A bounty pays once too: its payment is a row like an achievement's, keyed by the day (or week).
//   - Every coin in or out is a ledger row with its reason.
// New tables only (CREATE TABLE IF NOT EXISTS). Nothing here reads or writes the existing tables, except reading saves.
import { SETS, CARD, PACK_PRICE, PITY, rollPack } from './cards_data.js';

const WELCOME = 300;                 // coins, the first time a logged-in player opens Trading Cards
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
];
export const CARD_USER_TABLES = ['card_wallet', 'card_own', 'card_ach', 'card_bounty', 'card_grant', 'card_pity', 'card_ledger'];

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
const rankOfId = id => id.startsWith('gr_') ? 2 : id.startsWith('hr_') ? 1 : 0;

// One achievement: id, what to do, coins, story or mastery, and m(save): how far a save has got (paid once it reaches t).
const OH_ACH = [
  { id: 'road_bandits', name: 'Clear “Bandits on the Road”', coins: 25, kind: 'story', t: 1, m: s => won(s, 'road_bandits') },
  ...OH_GODS.map(([g, coins]) => ({ id: 'god_' + g, name: 'Beat ' + cap(g), coins, kind: 'story', t: 1, m: s => won(s, g + '_hunt') })),
  ...OH_SIDE.map(g => ({ id: 'side_' + g, name: 'Beat ' + cap(g), coins: 75, kind: 'story', t: 1, m: s => won(s, g + '_hunt') })),
  { id: 'rank_high', name: 'Reach High Rank', coins: 200, kind: 'story', t: 1, m: s => n0(s.rank) >= 1 ? 1 : 0 },
  { id: 'rank_god', name: 'Reach God Rank', coins: 300, kind: 'story', t: 1, m: s => n0(s.rank) >= 2 ? 1 : 0 },
  ...OH_TITANS.map(t => ({ id: 'titan_' + t, name: 'Beat the Titan ' + cap(t), coins: 100, kind: 'story', t: 1, m: s => wonAnyRank(s, t + '_hunt') })),
  { id: 'typhon', name: 'Slay Typhon', coins: 500, kind: 'story', t: 1, m: s => won(s, TYPHON) },
  ...OH_NORSE.map(g => ({ id: 'norse_' + g, name: 'Beat ' + cap(g) + ' in the North', coins: 100, kind: 'story', t: 1, m: s => won(s, 'gr_' + g + '_hunt') })),
  { id: 'fenrir', name: 'Slay Fenrir', coins: 400, kind: 'story', t: 1, m: s => won(s, FENRIR) },
  ...[[10, 100], [20, 200], [30, 400]].map(([w, coins]) => ({ id: 'endless_' + w, name: `Reach wave ${w} in the Endless Hunt`, coins, kind: 'story', t: w,
    m: s => Math.floor(n0(obj(s.endless).best)) })),
  { id: 'armor_set', name: 'Forge a full armor set', coins: 75, kind: 'mastery', t: 4, m: s => {
    const per = {}; for (const p of arr(s.pieces)) { const set = String(p).split(':')[0]; if (set !== 'traveler') per[set] = (per[set] || 0) + 1; }
    return Math.min(4, Math.max(0, ...Object.values(per)));
  } },
  { id: 'refine_top', name: 'Refine a weapon to the top', coins: 100, kind: 'mastery', t: 5, m: s => {
    const weapons = new Set(arr(s.weapons)); let best = 0;
    for (const [k, v] of Object.entries(obj(s.refine))) if (weapons.has(k)) best = Math.max(best, Math.floor(n0(v)));
    return Math.min(5, best);
  } },
  ...[0, 1, 2].map(r => ({ id: 'all_' + r, name: `Clear every ${RANK_NAME[r]} hunt`, coins: [150, 250, 400][r], kind: 'mastery', t: OH_HUNTS.length,
    m: s => OH_HUNTS.filter(id => won(s, RANK_PRE[r] + id)).length })),
];

// Daily bounties: three a day from this pool, picked for each player. ok(prog): whether it suits how far they've got.
// d: how much of it a newly synced save did since the server's last copy of that game (see ohDelta).
const OH_BOUNTY = {
  clear3: { t: 3, text: () => 'Clear 3 hunts', d: x => x.clears },
  top2: { t: 2, text: p => `Clear 2 hunts on ${RANK_NAME[p.rank || 0]}`, d: x => x.top },
  god1: { t: 1, text: () => 'Beat any god or Titan', d: x => x.gods },
  wave5: { t: 1, text: () => 'Reach wave 5 in the Endless Hunt', d: x => x.wave5, ok: p => (p.typhon || 0) >= 1 },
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
// The progress a game keeps for its bounties: its rank, and whether Typhon has fallen (the Endless Hunt).
function ohProg(s) { return { rank: Math.min(2, Math.floor(n0(s.rank))), typhon: won(s, TYPHON) }; }

const GAMES = { oh: { ach: OH_ACH, bounty: OH_BOUNTY, weekly: OH_WEEKLY, delta: ohDelta, prog: ohProg } };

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

async function ensureWallet(env, user, now) {
  const w = await env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
  if (w) return w;
  await env.DB.prepare('INSERT OR IGNORE INTO card_wallet (user, created) VALUES (?, ?)').bind(user, now).run();
  return env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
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
  await env.DB.batch([make(day, pickDaily(G, user, day, prog, 0)), make(week, Object.keys(G.weekly))]);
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

/* ---------- awards from a stored save ---------- */
// Called by the saves PUT (src/index.js) once a save is stored. prev: the server's copy it replaced (null if none, or if the
// player picked another device's copy). Returns [{coins, why}] for the game's toasts. Never throws past the caller's catch.
export async function cardsOnSave(env, user, game, save, prev, now = Date.now()) {
  const G = GAMES[game]; if (!G || !save) return [];
  const w = await ensureWallet(env, user, now), allProg = parse(w.prog, {}), old = obj(allProg[game]);
  // progress only goes up: the best each achievement has reached in any save, plus what bounties need to know
  const p = { ...old, ...G.prog(save) };
  for (const a of G.ach) p[a.id] = Math.max(n0(old[a.id]), Math.min(a.t, n0(a.m(save))));
  for (const k of Object.keys(G.prog(save))) p[k] = Math.max(n0(old[k]), n0(p[k]));
  allProg[game] = p;
  const progText = JSON.stringify(allProg);
  if (progText !== w.prog) await env.DB.prepare('UPDATE card_wallet SET prog = ? WHERE user = ?').bind(progText, user).run();
  const { results: doneRows } = await env.DB.prepare('SELECT id FROM card_ach WHERE user = ? AND game = ?').bind(user, game).all();
  const done = new Set((doneRows || []).map(r => r.id));
  const owed = G.ach.filter(a => !done.has(a.id) && p[a.id] >= a.t).map(a => ({ id: a.id, coins: a.coins, why: a.name }));
  // bounties: add what this save did to today's and this week's
  const x = G.delta(prev, save);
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
      const ids = parse(row.ids, []), pr = parse(row.prog, []), next = ids.map((id, i) => defs[id] ? Math.min(defs[id].t, n0(pr[i]) + n0(defs[id].d(x))) : n0(pr[i]));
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

/* ---------- routes ---------- */
// /api/cards/* for a signed-in Olympus Hunt account. (Brick & Coin's server will forward to these with CARDS_KEY.)
export async function cardsRoute(req, env, url, user) {
  const path = url.pathname, method = req.method, now = Date.now();
  const game = url.searchParams.get('game') || 'oh';
  if (!GAMES[game]) return json({ error: 'No such game.' }, 400);
  if (path === '/api/cards/peek' && method === 'GET') return json(await peek(env, user.name, game, now));
  if (path === '/api/cards/me' && method === 'GET') return json(await me(env, user.name, game, now));
  if (path === '/api/cards/open' && method === 'POST') { const b = await body(req); const r = await openPack(env, user.name, String(b.set || ''), now); return json(r, r.status || 200); }
  if (path === '/api/cards/reroll' && method === 'POST') { const b = await body(req); const r = await reroll(env, user.name, game, Number(b.i), now); return json(r, r.status || 200); }
  return json({ error: 'Not found.' }, 404);
}
async function body(req) { try { return await req.json(); } catch { return {}; } }

// Cheap, for the game's title screen: coins, and whether the Trading Cards button gets its dot.
async function peek(env, user, game, now) {
  const w = await env.DB.prepare('SELECT coins, gems, welcomed, seen FROM card_wallet WHERE user = ?').bind(user).first();
  if (!w) return { coins: 0, gems: 0, dot: true, gift: WELCOME };
  const fresh = await env.DB.prepare('SELECT COUNT(*) AS n FROM card_ach WHERE user = ? AND game = ? AND at > ?').bind(user, game, w.seen).first();
  const dot = !w.welcomed || w.coins >= PACK_PRICE || (fresh && fresh.n > 0) || dayKey(w.seen) !== dayKey(now);
  return { coins: w.coins, gems: w.gems, dot: !!dot, gift: w.welcomed ? 0 : WELCOME };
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
  if (game === 'oh' && !allProg.oh) {
    const { results } = await env.DB.prepare('SELECT data FROM saves WHERE name = ?').bind(user).all();
    for (const row of results || []) { const s = parse(row.data, null); if (s) caught.push(...await cardsOnSave(env, user, 'oh', s, null, now)); }
  }
  w = await env.DB.prepare('SELECT * FROM card_wallet WHERE user = ?').bind(user).first();
  const G = GAMES[game], prog = obj(parse(w.prog, {})[game]);
  const [{ results: own }, { results: ach }, b, { results: pity }] = await Promise.all([
    env.DB.prepare('SELECT card, n, foil FROM card_own WHERE user = ?').bind(user).all(),
    env.DB.prepare('SELECT id FROM card_ach WHERE user = ? AND game = ?').bind(user, game).all(),
    bountyRows(env, user, game, now, prog),
    env.DB.prepare('SELECT card_set, since FROM card_pity WHERE user = ?').bind(user).all(),
  ]);
  await env.DB.prepare('UPDATE card_wallet SET seen = ? WHERE user = ?').bind(now, user).run();
  const done = new Set((ach || []).map(r => r.id));
  const bounties = (row, defs, coins, idOf) => row ? parse(row.ids, []).map((id, i) => ({ i, id, text: defs[id] ? defs[id].text(prog) : id, t: defs[id] ? defs[id].t : 1,
    p: n0(parse(row.prog, [])[i]), coins, done: done.has(idOf(i)) })) : [];
  return {
    game, coins: w.coins, gems: w.gems, packs: w.packs, welcome, caught,
    own: Object.fromEntries((own || []).filter(r => CARD[r.card]).map(r => [r.card, [r.n, r.foil]])),
    pity: Object.fromEntries((pity || []).map(r => [r.card_set, PITY - 1 - r.since])),
    ach: G.ach.map(a => ({ id: a.id, name: a.name, coins: a.coins, kind: a.kind, t: a.t, p: Math.min(a.t, n0(prog[a.id])), done: done.has(a.id) })),
    daily: { reset: nextDay(now) - now, reroll: !!b.daily && !b.daily.rerolled, list: bounties(b.daily, G.bounty, BOUNTY_COINS, i => `d:${b.day}:${i}`) },
    weekly: { reset: nextWeek(now) - now, list: bounties(b.weekly, G.weekly, WEEKLY_COINS, () => 'w:' + b.week) },
  };
}

// Open a pack: take the coins, roll it here, put the cards in the library. Bad-luck protection: after PITY - 1 packs of a
// set without a Mythic, the next has one.
async function openPack(env, user, set, now) {
  if (!SETS[set]) return { error: 'There’s no pack like that.', status: 400 };
  await ensureWallet(env, user, now);
  const take = await env.DB.prepare('UPDATE card_wallet SET coins = coins - ?, packs = packs + 1, last = ? WHERE user = ? AND coins >= ? AND last <= ?')
    .bind(PACK_PRICE, now, user, PACK_PRICE, now - OPEN_GAP).run();
  if (!take.meta.changes) {
    const w = await env.DB.prepare('SELECT coins FROM card_wallet WHERE user = ?').bind(user).first();
    return w && w.coins < PACK_PRICE ? { error: `You need ${PACK_PRICE} coins to open a pack.`, coins: w.coins, status: 402 } : { error: 'One pack at a time.', status: 429 };
  }
  try {
    const p = await env.DB.prepare('SELECT since FROM card_pity WHERE user = ? AND card_set = ?').bind(user, set).first(), since = p ? p.since : 0;
    const pull = rollPack(set, rnd, since >= PITY - 1 ? 'M' : null), mythic = pull.some(c => CARD[c.id].r === 'M');
    const ids = [...new Set(pull.map(c => c.id))];
    const { results: had } = await env.DB.prepare(`SELECT card FROM card_own WHERE user = ? AND card IN (${ids.map(() => '?').join(',')})`).bind(user, ...ids).all();
    const have = new Set((had || []).map(r => r.card));
    const DB = env.DB;
    await DB.batch([
      ...pull.map(c => DB.prepare(`INSERT INTO card_own (user, card, n, foil, at) VALUES (?, ?, 1, ?, ?)
        ON CONFLICT(user, card) DO UPDATE SET n = n + 1, foil = foil + excluded.foil`).bind(user, c.id, c.foil ? 1 : 0, now)),
      DB.prepare(`INSERT INTO card_pity (user, card_set, since) VALUES (?, ?, ?) ON CONFLICT(user, card_set) DO UPDATE SET since = excluded.since`).bind(user, set, mythic ? 0 : since + 1),
      DB.prepare('INSERT INTO card_ledger (user, at, coins, why) VALUES (?, ?, ?, ?)').bind(user, now, -PACK_PRICE, 'pack:' + set),
    ]);
    const seen = new Set();
    const out = pull.map(c => { const isNew = !have.has(c.id) && !seen.has(c.id); seen.add(c.id); return { id: c.id, foil: c.foil, isNew }; });
    const w = await DB.prepare('SELECT coins FROM card_wallet WHERE user = ?').bind(user).first();
    return { pull: out, coins: w.coins, pity: mythic ? PITY - 1 : PITY - 2 - since };
  } catch (e) {
    await env.DB.prepare('UPDATE card_wallet SET coins = coins + ?, packs = packs - 1 WHERE user = ?').bind(PACK_PRICE, user).run();   // the pack never opened: the coins go back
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
