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
// pay once and cap at their target; a bounty swaps once a day; no 39 packs in a row without a Mythic; gods pay on any rank,
// and Endless waves, armor sets, refining, every hunt and another company can be done again, while a save the bank saw
// before that change (its record rewritten in the local database) gets nothing for what it had already done.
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
const T0 = Date.now();                                          // a game started now (after the bank's RESET_AT)
const save = (o = {}) => Object.assign({ v: 3, createdAt: T0, savedAt: Date.now(), playtime: 600, money: 1000, inv: {}, weapons: ['bronze_sword'], weapon: 'bronze_sword',
  pieces: ['traveler:head', 'traveler:chest', 'traveler:legs', 'traveler:feet'], equip: { head: 'traveler', chest: 'traveler', legs: 'traveler', feet: 'traveler' },
  shields: [], shield: null, potions: { health: 0, strength: 0, speed: 0 }, cleared: {}, rank: 0, refine: {}, endless: { best: 0, last: 0 } }, o);
async function put(token, slot, s, base) { const r = await call('PUT', '/api/saves/' + slot, { save: s, cv: 2, base }, token); if (!r.d.ok) throw new Error('save refused: ' + JSON.stringify(r)); return r.d; }

// Test data in the local database only (never the live one): coins, gems, and coins "earned by playing" for trading.
function sqlLocal(sql) {
  const wr = path.join(path.dirname(CONFIG), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  let out = '';
  try { out = execFileSync(process.execPath, [wr, 'd1', 'execute', 'DB', '-c', CONFIG, '--local', '--persist-to', PERSIST, '--command', sql], { stdio: 'pipe', cwd: path.dirname(CONFIG) }).toString(); }
  catch (e) { out = String(e.stdout || ''); }
  return (out.match(/"success": true/g) || []).length;
}
const whoIs = async t => (await call('GET', '/api/me', undefined, t)).d.name.toLowerCase();
async function packs(t, n, set = 'oh1') { for (let i = 0; i < n; i++) { await wait(270); const p = await call('POST', '/api/cards/open', { set }, t); if (p.status !== 200) throw new Error('pack: ' + JSON.stringify(p.d)); } }
const ownOf = async t => (await call('GET', '/api/cards/me?game=oh', undefined, t)).d.own;

// Step 4: gems from spares, the forge, power-ups and their grants, trades between players.
async function step4(BC) {
  const { CARD, SELL, FORGE, POWERUP, spareOf, cardValue, tradeFair } = await import('file://' + path.join(ROOT, 'src', 'cards_data.js').replace(/\\/g, '/'));
  console.log('Selling spares and the forge');
  const t1 = await account('ta'), t2 = await account('tb'), u1 = await whoIs(t1), u2 = await whoIs(t2);
  for (const t of [t1, t2]) await call('GET', '/api/cards/me?game=oh', undefined, t);
  ok(sqlLocal(`UPDATE card_wallet SET coins = 3000 WHERE user IN ('${u1}', '${u2}'); INSERT INTO card_ach (user, game, id, at, coins) VALUES ('${u1}', 'oh', 'test_played', 1, 300), ('${u2}', 'oh', 'test_played', 1, 300);`) === 2, 'test coins in the local database');
  await packs(t1, 12); await packs(t2, 12);
  let own = await ownOf(t1);
  const spareId = Object.keys(own).find(id => spareOf(own[id][0], own[id][1]).plain > 0), oneId = Object.keys(own).find(id => own[id][0] === 1 && own[id][1] === 0);
  const g0 = (await call('GET', '/api/cards/peek', undefined, t1)).d.gems;
  let r = await call('POST', '/api/cards/sell', { cards: [{ id: spareId, plain: 1, foil: 0 }] }, t1);
  ok(r.status === 200 && r.d.got === SELL[CARD[spareId].r] && r.d.gems === g0 + r.d.got && r.d.own[spareId][0] === own[spareId][0] - 1, `a spare ${CARD[spareId].name} sells for ${SELL[CARD[spareId].r]} gems`);
  ok(oneId && (await call('POST', '/api/cards/sell', { cards: [{ id: oneId, plain: 1, foil: 0 }] }, t1)).status === 409, 'the only copy of a card can’t be sold as a spare');
  // 13 Dec 2026: it can be sold when the player says so (all: true), and then it's gone from the Library
  const g1x = (await call('GET', '/api/cards/peek', undefined, t1)).d.gems;
  r = await call('POST', '/api/cards/sell', { cards: [{ id: oneId, plain: 1, foil: 0, all: true }] }, t1);
  const ownX = await ownOf(t1);
  ok(r.status === 200 && r.d.gems === g1x + SELL[CARD[oneId].r] && r.d.own[oneId][0] === 0 && !ownX[oneId], `a last copy sells when asked for (${CARD[oneId].name}), and leaves the Library`);
  ok((await call('POST', '/api/cards/sell', { cards: [{ id: oneId, plain: 1, foil: 0, all: true }] }, t1)).status === 409, 'and it can’t be sold twice');
  own = await ownOf(t1);
  const lastSpare = Object.keys(own).find(id => own[id][1] === 0 && own[id][0] === 2);
  if (lastSpare) {
    const both = await Promise.all([0, 1].map(() => call('POST', '/api/cards/sell', { cards: [{ id: lastSpare, plain: 1, foil: 0 }] }, t1)));
    own = await ownOf(t1);
    ok(both.filter(x => x.status === 200).length === 1 && own[lastSpare][0] === 1, 'selling the last spare twice at once: one sale, and the card stays');
  }
  r = await call('POST', '/api/cards/sell', { cards: [{ id: spareId, plain: 99, foil: 0 }] }, t1);
  ok(r.status === 409, 'more than the spares can’t be sold');
  const missing = Object.keys(CARD).find(id => CARD[id].set === 'oh1' && CARD[id].r === 'C' && !own[id]);
  sqlLocal(`UPDATE card_wallet SET gems = 5 WHERE user = '${u1}'`);
  ok((await call('POST', '/api/cards/forge', { id: missing }, t1)).status === 402, 'the forge needs the gems');
  sqlLocal(`UPDATE card_wallet SET gems = 1000 WHERE user = '${u1}'`);
  r = await call('POST', '/api/cards/forge', { id: missing }, t1);
  ok(r.status === 200 && r.d.gems === 1000 - FORGE.C && (await ownOf(t1))[missing][0] === 1, `forging a missing Common: ${FORGE.C} gems, and it’s in the library`);
  ok((await call('POST', '/api/cards/forge', { id: missing }, t1)).status === 409, 'a card you have can’t be forged again');

  console.log('Power-ups');
  r = await call('POST', '/api/cards/buy', { item: 'oh_blessing' }, t1);
  ok(r.status === 200 && r.d.gems === 1000 - FORGE.C - POWERUP.oh_blessing.gems && r.d.grant.game === 'oh', 'Hestia’s blessing: gems taken, a grant for Olympus Hunt');
  ok((await call('POST', '/api/cards/buy', { item: 'oh_blessing' }, t1)).status === 429, 'one a day');
  const rush = await Promise.all([0, 1, 2, 3].map(() => call('POST', '/api/cards/buy', { item: 'bc_rush' }, t1)));
  ok(rush.filter(x => x.status === 200).length === 3 && rush.filter(x => x.status === 429 || x.status === 409).length === 1, 'Rush, bought four times at once: three go through (three a day)');
  ok((await call('POST', '/api/cards/buy', { item: 'nope' }, t1)).status === 400, 'a power-up that doesn’t exist is refused');
  let gr = await call('GET', '/api/cards/grants?game=oh', undefined, t1);
  ok(gr.d.grants.length === 1 && gr.d.grants[0].item === 'oh_blessing', 'Olympus Hunt’s grants: the blessing');
  ok((await call('GET', '/api/cards/grants?game=bc', undefined, t1)).d.grants.length === 3, 'Brick & Coin’s: three Rushes, waiting there');
  r = await call('POST', '/api/cards/grants/done', { ids: [gr.d.grants[0].id] }, t1);
  gr = await call('GET', '/api/cards/grants?game=oh', undefined, t1);
  ok(r.d.done === 1 && gr.d.grants.length === 0, 'a grant the game has applied is done, and isn’t given again');
  const me1 = (await call('GET', '/api/cards/me?game=oh', undefined, t1)).d;
  ok(me1.power.used.oh_blessing.n === 1 && me1.power.used.bc_rush.n === 3 && me1.power.waiting.bc === 3 && !me1.power.waiting.oh, 'the page sees what’s been used and what’s waiting');
  sqlLocal(`UPDATE card_wallet SET gems = 5 WHERE user = '${u1}'`);
  ok((await call('POST', '/api/cards/buy', { item: 'oh_potions' }, t1)).status === 402, 'not enough gems: refused');

  console.log('Only progress made after the reset pays (12 Dec 2026)');
  {
    const o = await account('to'), old = 1765000000000;            // a game started long before Trading Cards
    await call('GET', '/api/cards/me?game=oh', undefined, o);
    let w = await put(o, 1, save({ createdAt: old, playtime: 3000, cleared: { road_bandits: 3, hermes_hunt: 1 } }), null);
    ok(!(w.awards || []).length, 'a save from before: what it had done pays nothing');
    w = await put(o, 1, save({ createdAt: old, playtime: 3200, cleared: { road_bandits: 4, hermes_hunt: 1 } }), w.at);
    ok((w.awards || []).some(x => x.coins === 25 && /Bandits/.test(x.why)) && !(w.awards || []).some(x => /Hermes/.test(x.why)), 'clearing a hunt again pays it; one not done again doesn’t');
    const who = await whoIs(o);
    ok(sqlLocal(`UPDATE card_wallet SET created = 1, prog = '{"oh":{"god_hermes":1}}', coins = 900, packs = 1 WHERE user = '${who}'; INSERT OR IGNORE INTO card_ach (user, game, id, at, coins) VALUES ('${who}', 'oh', 'god_zeus', 1, 200);`) === 2, 'a wallet from before the reset, with coins paid for old progress');
    const me2 = (await call('GET', '/api/cards/me?game=oh', undefined, o)).d;
    ok(me2.coins === 200 && !me2.ach.some(a => a.done), 'the reset leaves only the welcome gift less the pack opened (200), and achievements can be earned again');
    const me3 = (await call('GET', '/api/cards/me?game=oh', undefined, o)).d;
    ok(me3.coins === 200, 'and it happens once');
  }

  console.log('Trades');
  const t3 = await account('tc');
  await call('GET', '/api/cards/me?game=oh', undefined, t3);
  r = await call('GET', '/api/cards/trades', undefined, t3);
  ok(r.d.ready === false && /opened 5 packs/.test(r.d.why), 'a new account can’t trade yet');
  ok((await call('POST', '/api/cards/trades/offer', { to: u1, give: [{ id: 'bandit' }], get: [{ id: 'bandit' }] }, t3)).status === 403, 'and can’t make an offer');
  const sp = await call('GET', '/api/cards/trades/spares?name=' + u2, undefined, t1);
  ok(sp.status === 200 && sp.d.ready && sp.d.spares.length > 0, `another player’s spares can be looked up (${sp.d.spares && sp.d.spares.length})`);
  own = await ownOf(t1);
  const mine = Object.keys(own).filter(id => spareOf(own[id][0], own[id][1]).plain > 0);
  const theirs = (sp.d.spares || []).filter(x => x.plain > 0).map(x => x.id);
  // a fair pair: same rarity
  let pair = null;
  for (const m of mine) { const t = theirs.find(x => CARD[x].r === CARD[m].r && x !== m); if (t) { pair = [m, t]; break; } }
  ok(!!pair, 'two spares of the same rarity to swap');
  const unfair = theirs.find(x => cardValue(x) >= 10) && mine.find(x => CARD[x].r === 'C');
  if (unfair) ok((await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: unfair }], get: [{ id: theirs.find(x => cardValue(x) >= 10) }] }, t1)).status === 400, 'a one-sided offer is refused');
  const only = pair && Object.keys(own).find(id => own[id][0] === 1 && CARD[id].r === CARD[pair[1]].r);   // (same rarity: so it's refused as not a spare, not as unfair)
  if (only) ok((await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: only }], get: [{ id: pair[1] }] }, t1)).status === 409, 'a card you have only one of can’t be traded');
  ok((await call('POST', '/api/cards/trades/offer', { to: u1, give: [{ id: pair[0] }], get: [{ id: pair[1] }] }, t1)).status === 400, 'you can’t trade with yourself');
  const before1 = await ownOf(t1), before2 = await ownOf(t2);
  r = await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: pair[0] }], get: [{ id: pair[1] }] }, t1);
  ok(r.status === 200 && r.d.outgoing.length === 1, 'an offer is made');
  const inc = (await call('GET', '/api/cards/trades', undefined, t2)).d.incoming;
  ok(inc.length === 1 && inc[0].from === u1 && (await call('GET', '/api/cards/peek', undefined, t2)).d.trades === 1, 'it waits for the other player, with a dot');
  const both = await Promise.all([0, 1].map(() => call('POST', '/api/cards/trades/accept', { id: r.d.id }, t2)));
  ok(both.filter(x => x.status === 200).length === 1, 'accepted twice at once: it happens once');
  const after1 = await ownOf(t1), after2 = await ownOf(t2), n = (o, id) => (o[id] || [0])[0];
  ok(n(after1, pair[0]) === n(before1, pair[0]) - 1 && n(after1, pair[1]) === n(before1, pair[1]) + 1 && n(after2, pair[1]) === n(before2, pair[1]) - 1 && n(after2, pair[0]) === n(before2, pair[0]) + 1,
    `the cards swapped (${CARD[pair[0]].name} for ${CARD[pair[1]].name})`);
  r = await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: pair[1] }], get: [{ id: pair[0] }] }, t1);
  ok(r.status === 409 || r.status === 200, 'a second offer');
  if (r.status === 200) {
    ok((await call('POST', '/api/cards/trades/decline', { id: r.d.id }, t2)).status === 200, 'it can be declined');
    ok((await call('POST', '/api/cards/trades/accept', { id: r.d.id }, t2)).status === 409, 'and a declined offer can’t be accepted');
  }
  // an offer whose cards are sold meanwhile is called off when accepted, and nothing moves
  own = await ownOf(t1);
  const give = Object.keys(own).find(id => spareOf(own[id][0], own[id][1]).plain > 0 && CARD[id].r === 'C');
  const want = (await call('GET', '/api/cards/trades/spares?name=' + u2, undefined, t1)).d.spares.find(x => x.plain > 0 && CARD[x.id].r === 'C' && x.id !== give);
  if (give && want) {
    r = await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: give }], get: [{ id: want.id }] }, t1);
    const sp1 = spareOf(own[give][0], own[give][1]).plain;
    await call('POST', '/api/cards/sell', { cards: [{ id: give, plain: sp1, foil: 0 }] }, t1);
    const b2 = await ownOf(t2);
    const acc = await call('POST', '/api/cards/trades/accept', { id: r.d.id }, t2);
    ok(acc.status === 409 && /called off/.test(acc.d.error) && JSON.stringify(await ownOf(t2)) === JSON.stringify(b2), 'cards sold meanwhile: the trade is called off and nothing moves');
  }
  own = await ownOf(t1);
  const g2 = Object.keys(own).find(id => spareOf(own[id][0], own[id][1]).plain > 0 && CARD[id].r === 'C');
  const w2 = (await call('GET', '/api/cards/trades/spares?name=' + u2, undefined, t1)).d.spares.find(x => x.plain > 0 && CARD[x.id].r === 'C' && x.id !== g2);
  r = await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: g2 }], get: [{ id: w2 && w2.id }] }, t1);
  ok(r.status === 200 && (await call('POST', '/api/cards/trades/cancel', { id: r.d.id }, t1)).status === 200 && (await call('GET', '/api/cards/trades', undefined, t2)).d.incoming.length === 0, 'an offer can be cancelled');
  if (BC) {
    const bc = await fetch(BC + '/api/cards/grants?game=bc', { headers: { Authorization: 'Bearer nope' } });
    ok(bc.status === 401, 'Brick & Coin’s server passes the new routes on only for a signed-in player');
  }
  await rareCards(u2, t2);
}

// 13 Dec 2026 (Connor: "can't redo old ones", "did it, nothing paid", "wrong progress shown"): gods, side gods and Bandits
// count on any rank; an Endless run, another armor set, another weapon refined to the top, every hunt once more and another
// company pay again; a save the bank saw before this change (ACH_V) is measured again from where it is, so nothing it did
// before pays; milestones done before the reset say so on the page.
async function achAgain(BC, OH_HUNTS) {
  console.log('Achievements on any rank, and done again (13 Dec 2026)');
  const whyOf = w => (w.awards || []).map(x => x.why);
  const achOf = (me, id) => me.ach.find(a => a.id === id) || {};
  {
    // a new game on God Rank: 8 hunts on Normal and High Rank (no gods), then gods only on the higher ranks
    const g = await account('tr'); await call('GET', '/api/cards/me?game=oh', undefined, g);
    const eight = ['stolen_herd', 'hill_slingers', 'wolf_woods', 'golden_stag', 'vineyard_riot', 'panther_path', 'owl_grove', 'bronze_wall'];
    const cl = Object.fromEntries([...eight, ...eight.map(id => 'hr_' + id)].map(id => [id, 1]));
    let w = await put(g, 1, save({ rank: 2, playtime: 3000, cleared: cl }), null);
    ok(!whyOf(w).some(x => /^Beat /.test(x)), 'a new God Rank game with no gods beaten pays no gods');
    w = await put(g, 1, save({ rank: 2, playtime: 3200, cleared: { ...cl, gr_hermes_hunt: 1 } }), w.at);
    ok(whyOf(w).includes('Beat Hermes') && w.awards.find(x => x.why === 'Beat Hermes').coins === 50, `Hermes beaten on God Rank pays 50 (${whyOf(w).join(', ')})`);
    w = await put(g, 1, save({ rank: 2, playtime: 3400, cleared: { ...cl, gr_hermes_hunt: 1, hr_pan_hunt: 1, hr_road_bandits: 1 } }), w.at);
    ok(whyOf(w).includes('Beat Pan') && whyOf(w).some(x => /Bandits on the Road/.test(x)), 'Pan and the Bandits beaten on High Rank pay too');
    const me = (await call('GET', '/api/cards/me?game=oh', undefined, g)).d;
    ok(!me.ach.some(a => a.before), 'a game started after the reset has nothing marked done before it');
  }
  {
    // A game from before the reset at God Rank, already with High and God Rank gods, an Endless record of 25, one full armor
    // set, one weapon at the top and every Normal Rank hunt cleared once.
    const o = await account('tv'), who = await whoIs(o), OLDT = 1765000000000, run = `$.oh._base."o${OLDT}"`;
    await call('GET', '/api/cards/me?game=oh', undefined, o);
    const cl = { ...Object.fromEntries(OH_HUNTS.map(id => [id, 1])), hr_road_bandits: 1, hr_hermes_hunt: 2, hr_pan_hunt: 1, hr_stolen_herd: 1, hr_hill_slingers: 1,
      hr_wolf_woods: 1, hr_golden_stag: 1, hr_owl_grove: 1, gr_artemis_hunt: 1, gr_stolen_herd: 1, gr_hill_slingers: 1, gr_wolf_woods: 1, gr_golden_stag: 1,
      gr_owl_grove: 1, gr_bronze_wall: 1, gr_typhon_hunt: 1, gr_endless_hunt: 3 };
    const sets = ['traveler:head', 'traveler:chest', 'traveler:legs', 'traveler:feet', 'brigand:head', 'brigand:chest', 'brigand:legs', 'brigand:feet', 'herdsman:head'];
    let play = 20000;
    const old = (o = {}) => save({ createdAt: OLDT, rank: 2, playtime: play, cleared: cl, weapons: ['bronze_sword', 'bandit_spear', 'hill_bow'], refine: { bandit_spear: 5, hill_bow: 2 },
      pieces: sets, endless: { best: 25, last: 25 }, ...o });
    let w = await put(o, 1, old(), null);
    ok(!(w.awards || []).length, `a God Rank save from before the reset: what it had done pays nothing (${whyOf(w).join(', ') || 'nothing'})`);
    // As the bank kept it before this change: gods counted on Normal Rank only (1 each), the Endless record as a number (25),
    // "Typhon has fallen" kept under Slay Typhon's id, and no ACH_V. Measured the new way without the re-measure, it would
    // pay High and God Rank gods, waves 10 and 20, and Slay Typhon.
    const v1 = [['road_bandits', 1], ['god_hermes', 1], ['god_artemis', 1], ['side_pan', 1], ['endless_10', 25], ['endless_20', 25], ['endless_30', 25], ['armor_set', 4], ['refine_top', 5]];
    ok(sqlLocal(`UPDATE card_wallet SET prog = json_set(json_remove(prog, '$.oh._v', '${run}._v'), ${v1.map(([id, v]) => `'${run}.${id}', ${v}`).join(', ')}, '$.oh.endless_30', 25, '$.oh.typhon', 1) WHERE user = '${who}'`) === 1,
      'the bank’s record of it as it was before this change (local database)');
    const c0 = (await call('GET', '/api/cards/peek', undefined, o)).d.coins;
    let me = (await call('GET', '/api/cards/me?game=oh', undefined, o)).d;
    ok(!me.caught.length && me.coins === c0, `opening the page measures it again and pays nothing for what it had done (${me.caught.map(x => x.why).join(', ') || 'nothing'})`);
    ok(['endless_10', 'endless_20', 'endless_30', 'god_hermes'].every(id => achOf(me, id).p === 0 && !achOf(me, id).done),
      'the waves and Hermes show 0 until they’re done again');
    ok(achOf(me, 'armor_set').p === 1 && achOf(me, 'refine_top').p === 2 && achOf(me, 'all_0').p === 0,
      'armor shows the next set’s pieces (1/4), refine the next weapon (+2 of 5), every hunt 0/50');
    play += 60; w = await put(o, 1, old(), w.at);
    ok(!(w.awards || []).length, 'and its next save pays nothing either');
    ok(achOf(me, 'rank_high').before && achOf(me, 'rank_god').before && !achOf(me, 'god_hermes').before && !achOf(me, 'endless_10').before,
      'Reach High Rank and Reach God Rank say done before the reset; Hermes and the waves don’t');
    // done again, one at a time
    const pays = (w, why, coins) => (w.awards || []).some(x => x.why === why && x.coins === coins);
    play += 200; cl.gr_hermes_hunt = 1; w = await put(o, 1, old(), w.at);
    ok(pays(w, 'Beat Hermes', 50), 'Hermes beaten again, on God Rank: pays 50');
    play += 200; cl.gr_endless_hunt = 4; w = await put(o, 1, old({ endless: { best: 25, last: 12 } }), w.at);
    ok(pays(w, 'Reach wave 10 in the Endless Hunt', 100) && !whyOf(w).some(x => /wave 20/.test(x)), 'a new Endless run to wave 12 pays wave 10 (100), not wave 20');
    play += 200; sets.push('herdsman:chest', 'herdsman:legs'); w = await put(o, 1, old({ endless: { best: 25, last: 12 } }), w.at);
    ok(!whyOf(w).includes('Forge a full armor set') && achOf((await call('GET', '/api/cards/me?game=oh', undefined, o)).d, 'armor_set').p === 3, 'three pieces of a second set: 3/4, not paid yet');
    play += 200; sets.push('herdsman:feet'); w = await put(o, 1, old({ endless: { best: 25, last: 12 } }), w.at);
    ok(pays(w, 'Forge a full armor set', 75), 'the second full armor set pays 75');
    play += 200; w = await put(o, 1, old({ endless: { best: 25, last: 12 }, refine: { bandit_spear: 5, hill_bow: 5 } }), w.at);
    ok(pays(w, 'Refine a weapon to the top', 100), 'a second weapon refined to the top pays 100');
    play += 295; for (const id of OH_HUNTS) cl[id] = (cl[id] || 0) + 1;
    w = await put(o, 1, old({ endless: { best: 25, last: 12 }, refine: { bandit_spear: 5, hill_bow: 5 } }), w.at);
    ok(pays(w, 'Clear every Normal Rank hunt', 150), 'every Normal Rank hunt cleared once more pays 150');
    play += 200; cl.gr_typhon_hunt = 2; w = await put(o, 1, old({ endless: { best: 25, last: 12 }, refine: { bandit_spear: 5, hill_bow: 5 } }), w.at);
    ok(pays(w, 'Slay Typhon', 500), 'Typhon slain again pays 500');
    me = (await call('GET', '/api/cards/me?game=oh', undefined, o)).d;
    ok(achOf(me, 'endless_10').done && achOf(me, 'armor_set').done && achOf(me, 'endless_20').p === 12, 'the page agrees: done, and wave 12 of 20');
  }
  if (!BC) { console.log('  (skipped another company: give Brick & Coin’s local server as the 4th argument)'); return; }
  {
    const bc = async (method, p, body, token) => { const r = await fetch(BC + p, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body === undefined ? undefined : JSON.stringify(body) }); let d = {}; try { d = await r.json(); } catch {} return { status: r.status, d }; };
    const nm = name('be'), t = (await bc('POST', '/api/register', { name: nm, password: 'secret1' })).d.token;
    await bc('GET', '/api/cards/me?game=bc', undefined, t);
    const OLD = Date.UTC(2026, 10, 20), run = `$.bc._base."cLone Mill|wood|${OLD}"`;
    const sub = company => ({ company, start: 'wood', level: 1, cash: 1000, lots: [{ b: 'hq', lv: 1 }], news: [], stats: { sales: 0, built: 0 }, hold: {}, pubHold: {}, props: [], pub: null });
    const co = cos => JSON.stringify({ v: 4, company: 'Lone Mill', start: 'wood', born: OLD, level: 3, cash: 5000, lots: [{ b: 'hq', lv: 1 }], orders: { list: [], rep: 0, next: 0, done: 0, n: 0 },
      stats: { sales: 0, built: 1 }, hold: {}, pubHold: {}, props: [], pub: null, grp: { cos: cos.map(sub) } });
    const body = (save, base, n) => ({ save, tab: 'testtab03', base, company: 'Lone Mill', nw: 2e5, level: 3, cos: n });
    let r = await bc('POST', '/api/save', body(co([]), 0, 1), t);
    ok(r.status === 200 && !(r.d.awards || []).some(a => /company/.test(a.why)), 'Brick & Coin: one company from before the reset pays no company');
    // as the bank kept it before this change: "Start a second company" 1 of 2, and no ACH_V
    ok(sqlLocal(`UPDATE card_wallet SET prog = json_set(json_remove(prog, '$.bc._v', '${run}._v'), '${run}.company2', 1, '$.bc.company2', 1) WHERE user = '${nm}'`) === 1,
      'the bank’s record of it as it was before this change (local database)');
    let me = (await bc('GET', '/api/cards/me?game=bc', undefined, t)).d;
    ok(achOf(me, 'company2').p === 0 && !achOf(me, 'company2').done, 'the page doesn’t show the old 1 of 2 as done');
    r = await bc('POST', '/api/save', body(co([]), r.d.savedAt, 1), t);
    ok(r.status === 200 && !(r.d.awards || []).length, 'its next save pays nothing (the old 1 of 2 isn’t taken as done)');
    r = await bc('POST', '/api/save', body(co(['Second Co']), r.d.savedAt, 2), t);
    ok(r.status === 200 && (r.d.awards || []).some(a => a.why === 'Start another company' && a.coins === 100), `another company pays 100 (${(r.d.awards || []).map(a => a.why).join(', ') || 'nothing'})`);
    r = await bc('POST', '/api/save', body(co(['Second Co']), r.d.savedAt, 2), t);
    ok(r.status === 200 && !(r.d.awards || []).length, 'and only once');
  }
}

// 12 Dec 2026: genuinely rare cards. Gilded copies are numbered by the server, sell for ten times, and trade with their
// number; Divines come last in a pack and can't be forged. (The local server needs the var CARDS_TEST = '1' to force them.)
async function rareCards(u2, t2) {
  const { CARD, SELL, GILD_SELL, PITY, spareOf } = await import('file://' + path.join(ROOT, 'src', 'cards_data.js').replace(/\\/g, '/'));
  console.log('Gilded and Divine cards');
  const tg = await account('tg'), ug = await whoIs(tg);
  await call('GET', '/api/cards/me?game=oh', undefined, tg);
  ok(sqlLocal(`UPDATE card_wallet SET coins = 3000 WHERE user = '${ug}'; INSERT INTO card_ach (user, game, id, at, coins) VALUES ('${ug}', 'oh', 'test_played', 1, 300);`) === 2, 'test coins in the local database');
  await packs(tg, 6);
  const force = async test => { await wait(270); const r = await fetch(BASE + '/api/cards/open', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tg, 'X-Cards-Test': test }, body: '{"set":"oh1"}' }); return r.json(); };
  const p1 = await force('gild'), gc = p1.pull && p1.pull[2];
  if (!gc || !gc.gild) { ok(false, 'a forced gilded card (start the local server with the var CARDS_TEST = "1")'); return; }
  ok(gc.gild >= 1 && !gc.foil && p1.gilt[gc.id] >= gc.gild, `a gilded card comes numbered: ${CARD[gc.id].name} No. ${gc.gild}`);
  const p1b = await force('gild'), gd = p1b.pull[2];
  ok(gd.id !== gc.id || gd.gild === gc.gild + 1, gd.id === gc.id ? 'the next gilded copy of the same card takes the next number' : 'another gilded card numbers on its own');
  let me = await call('GET', '/api/cards/me?game=oh', undefined, tg);
  ok(me.d.own[gc.id][2] && me.d.own[gc.id][2].includes(gc.gild) && me.d.gilt[gc.id] >= gc.gild, 'the Library knows its number, and how many have been pulled');
  const p2 = await force('divine'), dv = p2.pull[4];
  ok(CARD[dv.id].r === 'D' && p2.pity === PITY - 1, `a Divine comes last (${CARD[dv.id].name}), and counts as a Mythic for bad-luck protection`);
  const other = ['brothers', 'olympus'].find(id => id !== dv.id);
  ok((await call('POST', '/api/cards/forge', { id: other }, tg)).status === 409, 'a Divine can’t be forged');
  // an extra plain copy (test data, local database only), so the gilded one is a spare and can be traded
  ok(sqlLocal(`UPDATE card_own SET n = n + 1 WHERE user = '${ug}' AND card = '${gc.id}';`) === 1, 'an extra plain copy in the local database');
  const v = SELL[CARD[gc.id].r] * GILD_SELL, need = Math.ceil((v - 3) / 2);
  const theirs = (await call('GET', '/api/cards/trades/spares?name=' + u2, undefined, tg)).d.spares || [];
  const get = []; let got = 0;
  for (const x of theirs.filter(x => x.plain > 0).sort((a, b) => SELL[CARD[b.id].r] - SELL[CARD[a.id].r])) { if (got >= need || get.length >= 5) break; if (got + SELL[CARD[x.id].r] <= 2 * v + 3) { get.push({ id: x.id }); got += SELL[CARD[x.id].r]; } }
  let r = await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: gc.id, gild: gc.gild }, { id: gc.id, gild: gc.gild }], get }, tg);
  ok(r.status === 400, 'the same gilded card can’t go in twice');
  r = await call('POST', '/api/cards/trades/offer', { to: u2, give: [{ id: gc.id, gild: gc.gild }], get }, tg);
  ok(r.status === 200, `a gilded card can be offered (worth ${v}, for ${get.length} of theirs worth ${got})`);
  const acc = await call('POST', '/api/cards/trades/accept', { id: r.d.id }, t2);
  const mine = (await ownOf(tg))[gc.id], theirsNow = (await ownOf(t2))[gc.id];
  ok(acc.status === 200 && !(mine[2] || []).includes(gc.gild) && theirsNow && (theirsNow[2] || []).includes(gc.gild), 'traded: the gilded card and its number move to the other player');
  // sold: as a spare if they have another copy, or as their last copy when they say so
  const t2own = theirsNow, sp = spareOf(t2own[0], t2own[1], (t2own[2] || []).length), g0 = (await call('GET', '/api/cards/peek', undefined, t2)).d.gems;
  if (sp.gild > 0) r = await call('POST', '/api/cards/sell', { cards: [{ id: gc.id, gild: gc.gild }] }, t2);
  else {
    ok((await call('POST', '/api/cards/sell', { cards: [{ id: gc.id, gild: gc.gild }] }, t2)).status === 409, 'a gilded card that’s someone’s only copy isn’t a spare');
    r = await call('POST', '/api/cards/sell', { cards: [{ id: gc.id, gild: gc.gild, all: true }] }, t2);
  }
  ok(r.status === 200 && r.d.got === v && r.d.gems === g0 + v && !((r.d.own[gc.id] || [])[2] || []).includes(gc.gild), `a gilded card sells for ${GILD_SELL} times (${v} gems)`);
  ok((await call('POST', '/api/cards/sell', { cards: [{ id: gc.id, gild: gc.gild, all: true }] }, t2)).status === 409, 'and only once');
  me = await call('GET', '/api/cards/me?game=oh', undefined, tg);
  ok(me.d.gilt[gc.id] === undefined || me.d.gilt[gc.id] >= gc.gild, 'its number is never given again (the count only goes up)');

  // 13 Dec 2026: grand packs, for gems only: eight cards, the last Epic or better, two a day
  console.log('Grand packs');
  const { GRAND } = await import('file://' + path.join(ROOT, 'src', 'cards_data.js').replace(/\\/g, '/'));
  ok(sqlLocal(`UPDATE card_wallet SET gems = ${GRAND.gems * 2 + 100}, coins = 1000 WHERE user = '${ug}';`) === 1, 'test gems in the local database');
  const grand = async () => { await wait(270); return call('POST', '/api/cards/open', { set: 'bc1', kind: 'grand' }, tg); };
  let gp = await grand();
  ok(gp.status === 200 && gp.d.pull.length === GRAND.slots.length && ['E', 'M', 'D'].includes(CARD[gp.d.pull[gp.d.pull.length - 1].id].r) && gp.d.pull.every(c => CARD[c.id].set === 'bc1'),
    `a grand pack has ${GRAND.slots.length} cards, the last Epic or better (${CARD[gp.d.pull[gp.d.pull.length - 1].id].name})`);
  ok(gp.d.gems === GRAND.gems + 100 && gp.d.coins === 1000 && gp.d.grand === 1, `it costs ${GRAND.gems} gems and no coins`);
  gp = await grand();
  ok(gp.status === 200 && gp.d.grand === 2 && gp.d.gems === 100, 'a second one the same day');
  ok(sqlLocal(`UPDATE card_wallet SET gems = 5000 WHERE user = '${ug}';`) === 1, 'more test gems');
  gp = await grand();
  ok(gp.status === 429 && /grand packs today/.test(gp.d.error) && (await call('GET', '/api/cards/peek', undefined, tg)).d.gems === 5000, `not a third: ${GRAND.perDay} a day, and the gems stay`);
  const tz = await account('tz'); await call('GET', '/api/cards/me?game=oh', undefined, tz);
  gp = await call('POST', '/api/cards/open', { set: 'oh1', kind: 'grand' }, tz);
  ok(gp.status === 402 && /gems/.test(gp.d.error), 'without the gems, no grand pack');
  ok((await call('GET', '/api/cards/me?game=oh', undefined, tg)).d.grand === 2, 'the page knows how many grand packs are left today');
}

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
    const co = o => JSON.stringify(Object.assign({ v: 4, company: 'Test Timber', start: 'wood', born: T0, level: 2, cash: 5000,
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

    // 13 Dec 2026 (Connor reached Market Row with another company and nothing paid): levels count company by company
    console.log('Brick & Coin levels, company by company');
    const t3 = (await bc('POST', '/api/register', { name: name('bd'), password: 'secret1' })).d.token;
    await bc('GET', '/api/cards/me?game=bc', undefined, t3);
    const OLD = Date.UTC(2026, 10, 20), wt = ms => ms / 1000 - Date.UTC(2026, 10, 1) / 1000, DAYMS = 86400000;
    const sub = (company, level, news = []) => ({ company, start: 'wood', level, cash: 1000, lots: [{ b: 'hq', lv: 1 }], news, stats: { sales: 0, built: 0 }, hold: {}, pubHold: {}, props: [], pub: null });
    // a company from before the reset at Level 5 (its level-up news is from before it too), and a second company at Level 1
    const grp = (...cos) => co({ company: 'Old Mill', born: OLD, level: 5, news: [{ text: 'Old Mill reaches Level 5: Harbour is open!', kind: 'you', wt: wt(OLD + DAYMS) }], grp: { cos } });
    const gsave = (save, base) => ({ save, tab: 'testtab02', base, company: 'Old Mill', nw: 6e6, level: 5, cos: 3 });
    const lvWhy = r => (r.d.awards || []).map(a => a.why).filter(w => /^Reach Level/.test(w));
    let g = await bc('POST', '/api/save', gsave(grp(sub('Second Co', 1)), 0), t3);
    ok(g.status === 200 && !lvWhy(g).length, 'a company that was past Market Row before the reset pays no levels');
    g = await bc('POST', '/api/save', gsave(grp(sub('Second Co', 2, [{ text: 'Second Co reaches Level 2: Market Row is open!', kind: 'you', wt: wt(Date.now()) }])), g.d.savedAt), t3);
    ok(g.status === 200 && lvWhy(g).join() === 'Reach Level 2: Market Row', `the second company reaching Market Row pays it (${lvWhy(g).join(', ') || 'nothing'})`);
    // a company the bank first sees already at Level 3: its "reaches Level 3" since the reset still counts, nothing below it
    g = await bc('POST', '/api/save', gsave(grp(sub('Second Co', 2), sub('Third Co', 3, [{ text: 'Third Co reaches Level 3: Industrial Park is open!', kind: 'you', wt: wt(Date.now() - 60000) }])), g.d.savedAt), t3);
    ok(g.status === 200 && lvWhy(g).join() === 'Reach Level 3: Industrial Park', `a level-up since the reset still in a company’s news counts (${lvWhy(g).join(', ') || 'nothing'})`);
    g = await bc('POST', '/api/save', gsave(grp(sub('Second Co', 2), sub('Third Co', 3)), g.d.savedAt), t3);
    ok(g.status === 200 && !(g.d.awards || []).length, 'and the same companies again pay nothing');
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
      if (p.d.pull.some(x => ['M', 'D'].includes(CARD[x.id].r))) { mythics++; run = 0; } else worst = Math.max(worst, ++run);
    }
    ok(worst < PITY, `30 more packs open (${mythics} Mythics, longest run without one: ${worst})`);
  } else console.log('  (skipped bad-luck protection: give the wrangler config and persist dir to run it)');

  if (CONFIG && PERSIST) { await achAgain(BC, OH_HUNTS); await step4(BC); }
  else console.log('  (skipped redoing achievements, gems, power-ups and trades: give the wrangler config and persist dir to run them)');

  ok(true, 'done');
  console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
