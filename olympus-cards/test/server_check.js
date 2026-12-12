#!/usr/bin/env node
// The card bank on Olympus Hunt's server, against a local copy (never the live site):
//   npx wrangler dev -c <a config like the repo's wrangler.jsonc, with absolute paths and any D1 id> --persist-to <fresh dir> --port 8788
//   node olympus-cards/test/server_check.js http://localhost:8788 [that config] [that persist dir] [Brick & Coin's local server]
// For Brick & Coin, a second wrangler dev of brick-and-coin/server/index.js with the service binding OH to this one (name the
// Olympus Hunt config "olympus-hunt") and the same CARDS_KEY var on both.
// With the config and persist dir it also gives a test account 5,000 coins and a 39-pack dry run in the local database,
// to check bad-luck protection. Exits 1 on any failure.
// Checks: the hunt lists the server pays for match the game's; guests can't use the bank; the welcome gift is paid once;
// packs cost 100 coins, are rolled on the server, only open with the coins, one at a time; achievements pay once, from the
// saves PUT, and catch up from saves stored before the first visit; bounties only count hunts with play time behind them,
// pay once and cap at their target; a bounty swaps once a day; no 39 packs in a row without a Mythic.
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const BASE = process.argv[2] || 'http://localhost:8788', CONFIG = process.argv[3], PERSIST = process.argv[4], BC = process.argv[5];
const ROOT = path.resolve(__dirname, '..', '..');
const fails = [];
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function call(method, p, body, token) {
  const r = await fetch(BASE + p, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
  let d = null; try { d = await r.json(); } catch {}
  return { status: r.status, d: d || {} };
}
const name = p => p + Math.random().toString(36).slice(2, 8);
async function account(p) { const r = await call('POST', '/api/register', { name: name(p), password: 'secret1' }); if (!r.d.token) throw new Error('register failed: ' + JSON.stringify(r)); return r.d.token; }
// a save the game could make: Normal Rank, some hunts cleared, enough play time for them
const save = (o = {}) => Object.assign({ v: 3, createdAt: 1765000000000, savedAt: Date.now(), playtime: 600, money: 1000, inv: {}, weapons: ['bronze_sword'], weapon: 'bronze_sword',
  pieces: ['traveler:head', 'traveler:chest', 'traveler:legs', 'traveler:feet'], equip: { head: 'traveler', chest: 'traveler', legs: 'traveler', feet: 'traveler' },
  shields: [], shield: null, potions: { health: 0, strength: 0, speed: 0 }, cleared: {}, rank: 0, refine: {}, endless: { best: 0, last: 0 } }, o);
async function put(token, slot, s, base) { const r = await call('PUT', '/api/saves/' + slot, { save: s, cv: 2, base }, token); if (!r.d.ok) throw new Error('save refused: ' + JSON.stringify(r)); return r.d; }

(async () => {
  const { OH_HUNTS, OH_NORSE, OH_TITANS, OH_GODS, OH_SIDE } = await import('file://' + path.join(ROOT, 'src', 'cards.js').replace(/\\/g, '/'));
  const { CARD, PITY } = await import('file://' + path.join(ROOT, 'src', 'cards_data.js').replace(/\\/g, '/'));

  console.log('The hunts the server pays for are the game’s');
  {
    const src = f => fs.readFileSync(path.join(ROOT, 'game-src', f), 'utf8');
    const d = src('10_data.js'), base = d.slice(d.indexOf('const QUESTS = ['), d.indexOf('const START_MONEY'));
    const t = src('15_titans.js'), tq = t.slice(t.indexOf('QUESTS.push('));
    const ids = [...base.matchAll(/\{ id: '([a-z_]+)'/g), ...tq.matchAll(/\{ id: '([a-z_]+)'/g)].map(m => m[1]);
    ok(ids.length === OH_HUNTS.length && ids.every(id => OH_HUNTS.includes(id)), `every Normal Rank hunt is listed (${ids.length} in the game, ${OH_HUNTS.length} in src/cards.js)`);
    const gods = [...OH_GODS.map(g => g[0]), ...OH_SIDE, ...OH_TITANS];
    ok(gods.every(g => ids.includes(g + '_hunt')), 'every god, side god and Titan has its hunt');
    const n = src('18b_norse.js');
    ok(OH_NORSE.every(g => n.includes(`Q('${g}_hunt', '${g}'`)) && n.includes("FENRIR_Q = 'gr_fenrir_hunt'") && src('18_typhon.js').includes("TYPHON_Q = 'gr_typhon_hunt'"), 'the North, Fenrir and Typhon ids match');
  }

  console.log('Guests');
  ok((await call('GET', '/api/cards/me')).status === 401, 'without an account the bank answers 401');

  console.log('Welcome gift, packs');
  const a = await account('ca');
  let r = await call('GET', '/api/cards/peek', undefined, a);
  ok(r.d.coins === 0 && r.d.gift === 300 && r.d.dot === true, 'before the first visit: no coins yet, a gift waiting, and a dot');
  r = await call('GET', '/api/cards/me?game=oh', undefined, a);
  ok(r.d.welcome === 300 && r.d.coins === 300, 'the first visit pays the 300-coin welcome gift');
  ok(r.d.daily.list.length === 3 && r.d.weekly.list.length === 1 && r.d.ach.length > 40, `three daily bounties, one weekly, ${r.d.ach.length} achievements`);
  r = await call('GET', '/api/cards/me?game=oh', undefined, a);
  ok(r.d.welcome === 0 && r.d.coins === 300, 'the gift is paid once');
  ok((await call('POST', '/api/cards/open', { set: 'nope' }, a)).status === 400, 'a pack that doesn’t exist is refused');
  const p1 = await call('POST', '/api/cards/open', { set: 'oh1' }, a);
  const quick = await call('POST', '/api/cards/open', { set: 'oh1' }, a);
  ok(p1.status === 200 && p1.d.pull.length === 5 && p1.d.pull.every(c => CARD[c.id]) && p1.d.coins === 200, 'a pack: five real cards, 100 coins');
  ok(quick.status === 429, 'a second pack in the same moment is refused (one at a time)');
  await wait(300); const p2 = await call('POST', '/api/cards/open', { set: 'oh1' }, a);
  await wait(300); const p3 = await call('POST', '/api/cards/open', { set: 'oh1' }, a);
  await wait(300); const p4 = await call('POST', '/api/cards/open', { set: 'oh1' }, a);
  ok(p2.d.coins === 100 && p3.d.coins === 0 && p4.status === 402, 'three packs spend the 300 coins, and a fourth is refused');
  const ranks = { C: 0, U: 1, R: 2, E: 3, M: 4 };
  ok([p1, p2, p3].every(p => { const k = p.d.pull.map(c => ranks[CARD[c.id].r]); return k.every((v, i) => !i || v >= k[i - 1]); }), 'the best card is always last');
  r = await call('GET', '/api/cards/me?game=oh', undefined, a);
  ok(Object.values(r.d.own).reduce((n, v) => n + v[0], 0) === 15 && r.d.packs === 3, 'the library holds the 15 cards');
  const firstNew = [p1, p2, p3].flatMap(p => p.d.pull).filter(c => c.isNew).length;
  ok(firstNew === Object.keys(r.d.own).length, 'a card is marked new only the first time it comes out');

  console.log('Achievements from saves');
  let s = save({ cleared: { road_bandits: 1 } });
  let w = await put(a, 1, s, null);
  ok(w.awards.some(x => x.coins === 25 && /Bandits on the Road/.test(x.why)), 'clearing the first hunt pays 25 coins, with the save');
  w = await put(a, 1, Object.assign({}, s, { savedAt: Date.now() }), w.at);
  ok(w.awards.length === 0, 'the same progress again pays nothing');
  // three more hunts with play time for them: the bounties that count hunts move
  s = save({ playtime: 800, cleared: { road_bandits: 2, stolen_herd: 1, hill_slingers: 1 } });
  w = await put(a, 1, s, w.at);
  r = await call('GET', '/api/cards/me?game=oh', undefined, a);
  const wk = r.d.weekly.list[0];
  ok(wk.p === 3 && !wk.done, 'three hunts count toward the weekly bounty (3/15)');
  for (const b of r.d.daily.list) {
    const want = { clear3: 3, top2: 2, god1: 0, forge1: 0, wave5: 0 }[b.id];
    ok(b.p === want && b.done === (b.p >= b.t), `daily bounty “${b.text}”: ${b.p}/${b.t}${b.done ? ', paid' : ''}`);
  }
  const paidDaily = w.awards.filter(x => /^Bounty/.test(x.why)).reduce((n, x) => n + x.coins, 0);
  ok(paidDaily === 30 * r.d.daily.list.filter(b => b.done).length, `finished bounties paid 30 each (${paidDaily})`);
  // ten more hunts in only one more minute of play: only one counts
  s = save({ playtime: 860, cleared: { road_bandits: 7, stolen_herd: 4, hill_slingers: 4 } });
  w = await put(a, 1, s, w.at);
  r = await call('GET', '/api/cards/me?game=oh', undefined, a);
  ok(r.d.weekly.list[0].p === 4, 'ten hunts in one minute of play count as one');
  // a god: the achievement and the "beat any god" bounty
  s = save({ playtime: 1000, cleared: { road_bandits: 7, stolen_herd: 4, hill_slingers: 4, hermes_hunt: 1 } });
  w = await put(a, 1, s, w.at);
  ok(w.awards.some(x => x.why === 'Beat Hermes' && x.coins === 50), 'beating Hermes pays 50');
  const before = (await call('GET', '/api/cards/me?game=oh', undefined, a)).d.coins;
  // another slot, a new game: the achievement doesn't pay twice, and nothing counts as new hunts
  const s2 = save({ createdAt: 1765000999000, playtime: 900, cleared: { road_bandits: 3, stolen_herd: 1, hill_slingers: 1, hermes_hunt: 1 } });
  const w2 = await put(a, 2, s2, null);
  ok(w2.awards.length === 0, 'the same achievement in another save slot pays nothing');
  ok((await call('GET', '/api/cards/me?game=oh', undefined, a)).d.coins === before, 'and no coins moved');

  console.log('Catch-up and a swap');
  const b = await account('cb');
  w = await put(b, 1, save({ playtime: 2000, cleared: { road_bandits: 1, stolen_herd: 1, hill_slingers: 1, hermes_hunt: 2, wolf_woods: 1 } }), null);
  ok(w.awards.reduce((n, x) => n + x.coins, 0) === 75, 'progress from before the first visit pays when the save syncs (25 + 50)');
  r = await call('GET', '/api/cards/me?game=oh', undefined, b);
  ok(r.d.coins === 375 && r.d.welcome === 300, 'and the first visit adds the welcome gift: 375 coins');
  const ids0 = r.d.daily.list.map(x => x.id);
  const sw = await call('POST', '/api/cards/reroll?game=oh', { i: 0 }, b);
  ok(sw.status === 200 && sw.d.daily.list[0].id !== ids0[0] && !ids0.includes(sw.d.daily.list[0].id) && !sw.d.daily.reroll, 'a bounty swaps for a different one');
  ok((await call('POST', '/api/cards/reroll?game=oh', { i: 1 }, b)).status === 409, 'only one swap a day');

  console.log('Calls that claim to be Brick & Coin');
  {
    const r1 = await fetch(BASE + '/api/cards/me?game=bc', { headers: { 'X-Cards-Key': 'wrong-key-wrong-key-wrong', 'X-Cards-User': 'nobody1' } });
    ok(r1.status === 403, 'a card call with the wrong key is refused');
    const r2 = await fetch(BASE + '/api/cards/bcsync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cards-Key': '' }, body: '{"summary":{"level":10}}' });
    ok(r2.status === 403, 'and one with no key');
    const src = fs.readFileSync(path.join(ROOT, 'brick-and-coin', 'src', '10_data.js'), 'utf8'), prods = src.slice(src.indexOf('const PRODUCTS = {'), src.indexOf('const PIDS'));
    const ids = [...prods.matchAll(/^\s+([a-z]+):\s+\{ name:/gm)].map(m => m[1]), raw = [...prods.matchAll(/^\s+([a-z]+):.*raw:true/gm)].map(m => m[1]);
    const srv = fs.readFileSync(path.join(ROOT, 'brick-and-coin', 'server', 'index.js'), 'utf8');
    const list = n => JSON.parse(srv.match(new RegExp(`const ${n} = (\\[[^\\]]+\\])`))[1].replace(/'/g, '"'));
    ok(JSON.stringify(list('PRODUCT_IDS')) === JSON.stringify(ids) && JSON.stringify(list('RAW_GOODS')) === JSON.stringify(raw), `Brick & Coin's server knows its ${ids.length} products and ${raw.length} producers`);
  }

  if (BC) {
    console.log('Brick & Coin, through its own server');
    const bc = async (method, p, body, token) => { const r = await fetch(BC + p, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body === undefined ? undefined : JSON.stringify(body) }); let d = {}; try { d = await r.json(); } catch {} return { status: r.status, d }; };
    const nm = name('bc'), reg = await bc('POST', '/api/register', { name: nm, password: 'secret1' });
    ok(!!reg.d.token, 'an account made in Brick & Coin is an Inspirapixel account (through Olympus Hunt)');
    const t = reg.d.token;
    let r = await bc('GET', '/api/cards/peek', undefined, t);
    ok(r.status === 200 && r.d.gift === 300, 'Brick & Coin’s server passes card calls on: a welcome gift is waiting');
    // a company: a Lumber Camp at Lv 2, a Sawmill, Level 2, one order delivered
    const co = o => JSON.stringify(Object.assign({ v: 4, company: 'Test Timber', start: 'wood', born: 1765000000000, level: 2, cash: 5000,
      lots: [{ b: 'wood', lv: 2 }, { b: 'planks', lv: 1 }, null, { b: 'hq', lv: 1 }], orders: { list: [], rep: 0, next: 0, done: 1, n: 1 },
      stats: { sales: 20000, built: 2 }, hold: {}, pubHold: {}, props: [], pub: null }, o));
    const body = (save, base) => ({ save, tab: 'testtab01', base, company: 'Test Timber', nw: 15000, level: 2, cos: 1 });
    r = await bc('POST', '/api/save', body(co({}), 0), t);
    const why = (r.d.awards || []).map(a => a.why);
    ok(r.status === 200 && ['Build your first producer', 'Build your first factory', 'Reach Level 2: Market Row', 'Deliver your first order'].every(w => why.includes(w)),
      `a Brick & Coin save pays its achievements: ${why.join(', ')}`);
    r = await bc('POST', '/api/save', body(co({}), r.d.savedAt), t);
    ok(r.status === 200 && !(r.d.awards || []).length, 'the same company again pays nothing');
    // two more orders, two upgrades, a new building, more sales: the bounties that count them move
    r = await bc('POST', '/api/save', body(co({ lots: [{ b: 'wood', lv: 3 }, { b: 'planks', lv: 2 }, { b: 'wood', lv: 1 }, { b: 'hq', lv: 1 }], orders: { list: [], rep: 0, next: 0, done: 3, n: 3 }, stats: { sales: 60000, built: 3 } }), r.d.savedAt), t);
    const me = await bc('GET', '/api/cards/me?game=bc', undefined, t);
    ok(me.status === 200 && me.d.welcome === 300 && me.d.ach.length === 24, `Brick & Coin’s achievements (${me.d.ach.length}) and the welcome gift`);
    for (const b of me.d.daily.list) {
      const want = { orders2: 2, up2: 2, build1: 1, stock1: 0, sales: 100 }[b.id];
      ok(b.p === want, `Brick & Coin bounty “${b.text}”: ${b.p}/${b.t}`);
    }
    ok(me.d.weekly.list[0] && me.d.weekly.list[0].id === 'orders10' && me.d.weekly.list[0].p === 2, 'the weekly bounty counts the orders (2/10)');
    // the same account seen from Olympus Hunt: one wallet, both games
    const ohTok = (await call('POST', '/api/login', { name: nm, password: 'secret1' })).d.token;
    const both = await call('GET', '/api/cards/me?game=bc', undefined, ohTok);
    ok(both.d.coins === me.d.coins && both.d.ach.filter(a => a.done).length === me.d.ach.filter(a => a.done).length, 'Olympus Hunt sees the same coins and Brick & Coin achievements');
    const p1 = await bc('POST', '/api/cards/open', { set: 'bc1' }, t);
    ok(p1.status === 200 && p1.d.pull.length === 5 && p1.d.pull.every(c => CARD[c.id] && CARD[c.id].set === 'bc1'), 'a Millbrook pack opens through Brick & Coin');
    await wait(300);
    const p2 = await call('POST', '/api/cards/open', { set: 'bc1' }, ohTok);
    ok(p2.status === 200 && p2.d.coins === p1.d.coins - 100, 'and through Olympus Hunt, from the same coins');
  } else console.log('  (skipped Brick & Coin: give its local server as the 4th argument)');

  if (CONFIG && PERSIST) {
    console.log('Bad-luck protection');
    const c = await account('cc'); await call('GET', '/api/cards/me?game=oh', undefined, c);
    const who = (await call('GET', '/api/me', undefined, c)).d.name.toLowerCase();
    // (test data in the local database only: 5,000 coins, and 39 packs of Series I already opened without a Mythic)
    const wr = path.join(path.dirname(CONFIG), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
    const sql = `UPDATE card_wallet SET coins = 5000 WHERE user = '${who}'; INSERT OR REPLACE INTO card_pity (user, card_set, since) VALUES ('${who}', 'oh1', ${PITY - 1});`;
    let out = '';
    try { out = execFileSync(process.execPath, [wr, 'd1', 'execute', 'DB', '-c', CONFIG, '--local', '--persist-to', PERSIST, '--command', sql], { stdio: 'pipe', cwd: path.dirname(CONFIG) }).toString(); }
    catch (e) { out = String(e.stdout || ''); }                     // (wrangler can exit non-zero over a harmless warning: go by its answer)
    ok((out.match(/"success": true/g) || []).length === 2, 'test coins and pity count set in the local database');
    const forced = await call('POST', '/api/cards/open', { set: 'oh1' }, c);
    ok(forced.status === 200 && CARD[forced.d.pull[4].id].r === 'M', `after ${PITY - 1} packs without one, the next has a Mythic (${forced.d.pull && CARD[forced.d.pull[4].id].name})`);
    let run = 0, worst = 0, mythics = 0;
    for (let i = 0; i < 30; i++) {
      await wait(270);
      const p = await call('POST', '/api/cards/open', { set: 'oh1' }, c);
      if (p.status !== 200) { ok(false, 'pack ' + (i + 1) + ' opened: ' + JSON.stringify(p.d)); break; }
      if (p.d.pull.some(x => CARD[x.id].r === 'M')) { mythics++; run = 0; } else worst = Math.max(worst, ++run);
    }
    ok(worst < PITY, `30 more packs open (${mythics} Mythics, longest run without one: ${worst})`);
  } else console.log('  (skipped bad-luck protection: give the wrangler config and persist dir to run it)');

  ok(true, 'done');
  console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
