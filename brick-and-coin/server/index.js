/* ============================================================================
   Brick & Coin server (v0.07-v0.08) at brickncoin.com/api/*. Everything else on the
   site is a static file that Cloudflare serves without running this code, so only the
   game's own calls (about one a minute per player) use the free plan's requests.

   - Accounts are Olympus Hunt accounts: a name and a password, no email. Logging in
     asks Olympus Hunt's own server (the OH service binding) whether they're right,
     so Olympus Hunt's code and database are never touched. Then this server gives
     the player its own session.
   - Each player has one company, saved here (the save is the same text as a save code).
   - The shared market: every minute a player's game reports how much of each good it
     sold and bought (in "building-level minutes", so the server needs no product list).
     The server keeps each player's flow fading with a 5-minute half-life and adds them
     up. Every game turns the total into a gentle price move (see crowdMult() in the game):
     one player barely moves a price, a crowd dumping the same good moves it a lot, and
     it's capped. Reports are capped too, so a doctored game can't crash a price alone.
   - The players' leaderboard: real players only, by net worth.
   - Going public (v0.08): a company can sell up to 49% of itself in new shares (v0.30; v0.18-v0.29 allowed 90%), one
     player can hold at most 25% of it, and players can offer to buy a whole public company (v0.30: offers). The server
     keeps the share register (how many shares exist, how many the owner has, which
     players hold the rest; Millbrook's simulated investors hold whatever players don't),
     the buying and selling pressure on each share (it fades over half an hour), and the
     dividends paid (as dividends per share, so paying them costs one row, not one per
     holder). Cash itself lives in each player's game, like everything else in the company.
   The totals, leaderboard and listings are worked out at most every 20 s and kept in
   one row, so a sync costs a few database rows whatever the number of players.
   ========================================================================== */
const SESSION_DAYS = 60;
const CROWD_HALF = 300;            // seconds: how fast a burst of selling fades (same as the game's CROWD_HALF)
const ACTIVE = 30 * 60e3;          // a player's flow counts while they've synced in the last 30 minutes
const ONLINE = 3 * 60e3;           // "online" on the leaderboard: synced in the last 3 minutes
const AWAY = 5 * 60e3;             // v0.34: online but "away": the game is open, and nobody has touched it for 5 minutes (the game says how long)
const BOARD_DAYS = 30;
// Accounts kept off everything other players see: the leaderboard, the player count and who's online (the site owner's own
// account, 2 Dec). Names as stored (lower case). The game itself works as usual for them.
const HIDDEN = ['theowner'];
const NOT_HIDDEN = `name NOT IN (${HIDDEN.map(() => '?').join(', ') || "''"})`;             // the leaderboard shows players seen in the last 30 days
const AGG_EVERY = 20e3;            // work the totals out again at most this often
const HIST_EVERY = 300e3, HIST_KEEP = 26 * 3600e3;   // v0.12: each listing's share price every 5 minutes, kept a day, for the charts
const FLOW_CAP = 400;              // most building-level minutes of one good a player can report per minute
const SYNC_MIN = 15e3;             // reports closer together than this are ignored (the market is still returned)
const SAVE_MAX = 400e3;            // characters
const NAME_RE = /^[A-Za-z0-9_]{3,20}$/, PID_RE = /^[a-z]{2,12}$/, TICK_RE = /^[A-Z0-9]{2,6}$/;
// going public (the game has the same numbers in 10_data.js)
const PUB_SHARES = 100000;         // an owner's shares before going public
const PUB_MAX = .49;               // the most of a company outside shareholders can own (v0.30: back to 49%, so the owner always has more than half;
                                   // v0.18-v0.29 allowed 90%). A company sold past it before keeps that, and can only buy back
const STAKE_MAX = .10;             // the most of a company one player can hold (v0.30: 25%; v0.33: 10%). Bigger stakes from before are kept
const PLAYERS_MAX = .20;           // v0.33: the most of a company all players together can hold (more from before is kept, but can't grow)
const OFFER_PREM = [.1, 1], OFFER_FOR = 24 * 3600e3;   // v0.30: an offer for a whole company: 10% to 100% over its market value, open a day
// v0.18, freer going public: the owner picks the price, the ticker and the dividend, and can offer to buy shares back from players
const IPO_PRICE = [.8, 1.25];      // an IPO's price, against what investors think a share is worth
const DIV_MAX = .8, DIV_STD = .3, DIV_WAIT = 3600e3, DIV_HALF = 12 * 3600e3;   // dividends: up to 80% of profit, changed at most once an hour; investors come to believe a change over half a day
const ISSUE_WAIT = 3600e3;         // one sale of new shares an hour
const TENDER = [1, 1.25], TENDER_FOR = 24 * 3600e3, TENDER_MAX = .1;   // an offer to players: up to 25% over the price, for a day, one a day, up to 10% of the company's value
const slow = (env, ms) => env.DEV_FAST === '1' ? Math.min(ms, 4000) : ms;   // local tests only (server_check.js): the waits take seconds
const OWN_TICK = /^[A-Z][A-Z0-9]{1,4}$/;
const PUB_HALF = 1800;             // seconds: buying and selling pressure on a share fades with a 30-minute half-life
const PUB_DEPTH = .05;             // buying 5% of a company's value pushes its price up about 41% (the square-root law)
const PUB_MOVE = [.6, 1.6];        // the most players' trading can move a share price
const PUB_PREMIUM = 15, PUB_PREM_CAP = .25;   // investors add 15 minutes of steady profit to a company's value, at most 25% more
const GROWTH = [.5, 1.5], PUB_REVERT = 3;      // v0.11: × its profit trend; trading pressure fades up to 4× faster when stretched
                                               // (v0.10; it was an hour, up to 3× its value, so share prices ran far ahead of the company)
const IPO_DISCOUNT = .9, IPO_FEE = .05, ISSUE_FEE = .05, BUYBACK_FEE = .005;
// v0.38: any of a player's companies can be public, more of them as their best company's level rises (the game has the same):
// the 1st at Level 3, a 2nd at 5, a 3rd at 6, a 4th at 7 and a 5th at 8. Going private buys every share outside at today's
// price (never one players have pushed down) plus PRIVATE_PREM.
const PUB_SLOT_LV = [0, 3, 5, 6, 7, 8], PRIVATE_PREM = .1;
const BAND = [.6, 1.7];            // a trade's price must be this close to the server's own idea of it
const RESERVED = ['MB10', 'TSW', 'FORG', 'CRMB', 'RDLN', 'SITW', 'GLDN', 'NOVA', 'PXC'];

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { await schema(env); return await api(req, env, url.pathname, req.method); }
    catch (e) { console.log('api error', e && e.stack || e); return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500); }
  },
};

/* ---------- tables (made the first time, kept after) ---------- */
let schemaReady = null;
function schema(env) {
  if (!schemaReady) schemaReady = env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS players (name TEXT PRIMARY KEY, display TEXT NOT NULL, company TEXT, nw REAL NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1, seen INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, flow TEXT, flow_t INTEGER NOT NULL DEFAULT 0,
      last_sync INTEGER NOT NULL DEFAULT 0, save TEXT, saved_at INTEGER NOT NULL DEFAULT 0, ticker TEXT, credit REAL NOT NULL DEFAULT 0)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS players_seen ON players(seen)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS players_nw ON players(nw)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL, expires INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT, t INTEGER NOT NULL DEFAULT 0)'),
    // v0.08: listed companies (dead = the buyout price per share once the owner has closed the company) and who holds them
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS listings (ticker TEXT PRIMARY KEY, owner TEXT NOT NULL, company TEXT, total REAL NOT NULL, own REAL NOT NULL,
      book REAL NOT NULL DEFAULT 0, profit REAL NOT NULL DEFAULT 0, fb REAL NOT NULL DEFAULT 0, fs REAL NOT NULL DEFAULT 0, ft INTEGER NOT NULL DEFAULT 0,
      dps REAL NOT NULL DEFAULT 0, paid REAL NOT NULL DEFAULT 0, listed INTEGER NOT NULL, dead REAL)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS listings_owner ON listings(owner)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS holdings (holder TEXT NOT NULL, ticker TEXT NOT NULL, shares REAL NOT NULL, cost REAL NOT NULL DEFAULT 0,
      seen REAL NOT NULL DEFAULT 0, PRIMARY KEY (holder, ticker))`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS holdings_ticker ON holdings(ticker)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pub_hist (ticker TEXT NOT NULL, t INTEGER NOT NULL, px REAL NOT NULL, PRIMARY KEY (ticker, t))'),
    // v0.30: offers to buy a whole public company. status: open, sold, refused, cancelled, expired. co = the company itself (its
    // part of the seller's save) on its way to the buyer; gets = what the seller is paid; *_done = that side's game has settled it
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS offers (id INTEGER PRIMARY KEY AUTOINCREMENT, buyer TEXT NOT NULL, seller TEXT NOT NULL, ticker TEXT NOT NULL,
      company TEXT, amount REAL NOT NULL, gets REAL NOT NULL DEFAULT 0, made INTEGER NOT NULL, until INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open',
      co TEXT, buyer_done INTEGER NOT NULL DEFAULT 0, seller_done INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS offers_buyer ON offers(buyer)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS offers_seller ON offers(seller)'),
    // v0.48: earlier saves: the save as it was just before something replaced it (another company, Start over, a copy kept over it)
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS save_bak (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, t INTEGER NOT NULL, company TEXT,
      level INTEGER, nw REAL, cos INTEGER, why TEXT, save TEXT NOT NULL)`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS save_bak_name ON save_bak(name)'),
  ]).then(async () => {   // v0.11: a listing's profit trend (added to tables made before it)
    const cols = (await env.DB.prepare('PRAGMA table_info(listings)').all()).results || [];
    if (!cols.some(c => c.name === 'growth')) await env.DB.prepare('ALTER TABLE listings ADD COLUMN growth REAL NOT NULL DEFAULT 1').run();
    // v0.18: the dividend rate, what it was and when it changed; money raised from investors; the last sale of new shares;
    // and an offer to buy shares from players (price, shares left, until)
    for (const [c, def] of [['divr', 'REAL NOT NULL DEFAULT 0.3'], ['divp', 'REAL NOT NULL DEFAULT 0.3'], ['divt', 'INTEGER NOT NULL DEFAULT 0'], ['raised', 'REAL NOT NULL DEFAULT 0'],
      ['issuet', 'INTEGER NOT NULL DEFAULT 0'], ['tp', 'REAL NOT NULL DEFAULT 0'], ['tn', 'REAL NOT NULL DEFAULT 0'], ['tt', 'INTEGER NOT NULL DEFAULT 0']])
      if (!cols.some(x => x.name === c)) await env.DB.prepare(`ALTER TABLE listings ADD COLUMN ${c} ${def}`).run();
    // v0.33: locked = the owner took back control (no new shares, ever); inflow = money from players' new shares, on its way to the company
    for (const [c, def] of [['locked', 'INTEGER NOT NULL DEFAULT 0'], ['inflow', 'REAL NOT NULL DEFAULT 0'], ['lost', 'INTEGER NOT NULL DEFAULT 0']])   // v0.48: lost, below
      if (!cols.some(x => x.name === c)) await env.DB.prepare(`ALTER TABLE listings ADD COLUMN ${c} ${def}`).run();
    // v0.30: how many companies a player has, for the leaderboard ("Hartley Works and 2 more")
    // v0.34: which copy of the game (a tab) wrote the save, and when the player last touched the game (seen = when it last synced)
    const pc = (await env.DB.prepare('PRAGMA table_info(players)').all()).results || [];
    for (const [c, def] of [['cos', 'INTEGER NOT NULL DEFAULT 1'], ['save_tab', 'TEXT'], ['active', 'INTEGER NOT NULL DEFAULT 0'], ['cos_list', 'TEXT']])
      if (!pc.some(x => x.name === c)) await env.DB.prepare(`ALTER TABLE players ADD COLUMN ${c} ${def}`).run();
    // v0.35: an offer can be for a company that isn't public (cid: which of its owner's companies; ticker '')
    const oc = (await env.DB.prepare('PRAGMA table_info(offers)').all()).results || [];
    if (!oc.some(x => x.name === 'cid')) await env.DB.prepare('ALTER TABLE offers ADD COLUMN cid TEXT').run();
    // v0.38: a player can list several companies: cid says which of theirs a listing is (empty for one listed before)
    if (!cols.some(x => x.name === 'cid')) await env.DB.prepare('ALTER TABLE listings ADD COLUMN cid TEXT').run();
  }).catch(e => { schemaReady = null; throw e; });
  return schemaReady;
}

/* ---------- the API ---------- */
async function api(req, env, path, method) {
  if (path === '/api/health') return json({ ok: true, game: 'brick-and-coin' });
  if (path === '/api/market' && method === 'GET') { const m = await market(env, Date.now()); return json(publicMarket(m, null)); }
  if (path === '/api/pubhist' && method === 'GET') {   // v0.12: a listing's share prices over the last day, oldest first
    const t = new URL(req.url).searchParams.get('t') || '';
    if (!TICK_RE.test(t)) return json({ error: 'Which company?' }, 400);
    const rows = (await env.DB.prepare('SELECT t, px FROM pub_hist WHERE ticker = ? AND t > ? ORDER BY t').bind(t, Date.now() - HIST_KEEP).all()).results || [];
    return json({ t, every: HIST_EVERY, pts: rows.map(r => [r.t, r4(r.px)]) });
  }
  if ((path === '/api/login' || path === '/api/register') && method === 'POST') return signIn(req, env, path === '/api/register');

  const user = await authed(req, env);
  if (!user) return json({ error: 'Please log in again.' }, 401);
  if (path === '/api/me' && method === 'GET') {
    const r = await env.DB.prepare('SELECT company, level, nw, saved_at, ticker FROM players WHERE name = ?').bind(user.name).first();
    return json({ name: user.display, company: r && r.company, level: r && r.level, nw: r && r.nw, savedAt: r && r.saved_at || 0, ticker: r && r.ticker });
  }
  if (path === '/api/save' && method === 'GET') {
    const r = await env.DB.prepare('SELECT save, saved_at FROM players WHERE name = ?').bind(user.name).first();
    return json({ save: r && r.save || null, savedAt: r && r.saved_at || 0, now: Date.now() });
  }
  if (path === '/api/save' && method === 'POST') {   // a save on its own: leaving the page, the main menu, a new company
    const b = await readJson(req), now = Date.now(), s = saveOf(b);
    if (b.clear === true) return startOver(env, user, now);
    if (s === false) return json({ error: 'That save is too big.' }, 413);
    if (!s) return json({ error: 'No save sent.' }, 400);
    const clash = saveClash(await env.DB.prepare(`SELECT ${CLASH_COLS} FROM players WHERE name = ?`).bind(user.name).first(), b);
    if (clash) return json({ error: CLASH_SAYS, clash }, 409);   // v0.34
    const row = await env.DB.prepare(`SELECT ${CLASH_COLS} FROM players WHERE name = ?`).bind(user.name).first(), why = bakWhy(row, b, s);
    await env.DB.batch([...(why ? bakStmts(env, user.name, why) : []), env.DB.prepare('UPDATE players SET save = ?, saved_at = ?, save_tab = ?, company = ?, nw = ?, level = ?, seen = ?, active = ?, cos = ? WHERE name = ?')
      .bind(s, now, tabOf(b), str(b.company, 24), num(b.nw), lvl(b.level), b.left === true ? now - ONLINE : now, activeAt(b, now), cosOf(b), user.name)]);   // (leaving: offline at once)
    return json({ ok: true, savedAt: now });
  }
  if (path === '/api/sync' && method === 'POST') return sync(req, env, user);
  if (path === '/api/backups' && method === 'GET') {   // v0.48: earlier saves, newest first (with ?id=: that one's save)
    const id = Math.floor(+new URL(req.url).searchParams.get('id'));
    if (id > 0) { const r = await env.DB.prepare('SELECT save, t FROM save_bak WHERE id = ? AND name = ?').bind(id, user.name).first(); return r ? json({ save: r.save, t: r.t }) : json({ error: 'That earlier save is gone.' }, 404); }
    const rs = (await env.DB.prepare('SELECT id, t, company, level, nw, cos, why FROM save_bak WHERE name = ? ORDER BY id DESC').bind(user.name).all()).results || [];
    return json({ list: rs.map(r => ({ id: r.id, t: r.t, company: r.company, level: r.level, nw: Math.round(r.nw || 0), cos: r.cos || 1, why: r.why })) });
  }
  if (path === '/api/ipo' && method === 'POST') return ipo(req, env, user);
  if (path === '/api/float' && method === 'POST') return float(req, env, user);
  if (path === '/api/reclaim' && method === 'POST') return reclaim(req, env, user);          // v0.33: take back control
  if (path === '/api/private' && method === 'POST') return goPrivate(req, env, user);       // v0.38: buy every share back
  if (path === '/api/shares' && method === 'POST') return trade(req, env, user);
  if (path === '/api/dividend' && method === 'POST') return dividend(req, env, user);       // v0.18
  if (path === '/api/tender' && method === 'POST') return tender(req, env, user);
  if (path === '/api/tender/sell' && method === 'POST') return tenderSell(req, env, user);
  if (path === '/api/offer' && method === 'POST') return offerMake(req, env, user);          // v0.30: offers for a whole company
  if (path === '/api/offer/cancel' && method === 'POST') return offerCancel(req, env, user);
  if (path === '/api/offer/answer' && method === 'POST') return offerAnswer(req, env, user);
  if (path === '/api/offer/done' && method === 'POST') return offerDone(req, env, user);
  if (path === '/api/logout' && method === 'POST') { await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(user.tokenHash).run(); return json({ ok: true }); }
  return json({ error: 'Not found.' }, 404);
}

/* ---------- accounts: the Olympus Hunt login ---------- */
async function signIn(req, env, create) {
  const b = await readJson(req), name = typeof b.name === 'string' ? b.name.trim() : '', password = typeof b.password === 'string' ? b.password : '';
  if (!NAME_RE.test(name)) return json({ error: 'Names are 3 to 20 letters, numbers or underscores.' }, 400);
  if (password.length < 6 || password.length > 100) return json({ error: create ? 'Passwords need at least 6 characters.' : 'Wrong name or password.' }, create ? 400 : 401);
  const r = await ohAsk(env, create ? '/api/register' : '/api/login', { name, password });
  if (r.status !== 200 || !r.data || typeof r.data.name !== 'string') return json({ error: (r.data && r.data.error) || 'Couldn’t reach the account server. Try again in a minute.' }, r.status === 200 ? 502 : r.status);
  const display = r.data.name, key = display.toLowerCase(), now = Date.now();
  await env.DB.prepare('INSERT INTO players (name, display, created) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET display = excluded.display').bind(key, display, now).run();
  const token = randomB64(32);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (token, name, expires) VALUES (?, ?, ?)').bind(await sha256(token), key, now + SESSION_DAYS * 86400e3),
    env.DB.prepare('DELETE FROM sessions WHERE name = ? AND expires < ?').bind(key, now),
  ]);
  const p = await env.DB.prepare('SELECT company, level, saved_at FROM players WHERE name = ?').bind(key).first();
  return json({ name: display, token, company: p && p.company, level: p && p.level, savedAt: p && p.saved_at || 0 });
}
// Olympus Hunt's own login/register, through the service binding (no public request, no change to Olympus Hunt).
// Local testing (wrangler dev with --var DEV_LOGIN:1 and no binding): any name, password "secret1".
async function ohAsk(env, path, body) {
  if (!env.OH) {
    if (env.DEV_LOGIN !== '1') return { status: 503, data: { error: 'The account server isn’t connected.' } };
    return body.password === 'secret1' ? { status: 200, data: { name: body.name, token: 'dev' } } : { status: 401, data: { error: 'Wrong name or password.' } };
  }
  const r = await env.OH.fetch('https://olympushunt.com' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let data = null; try { data = await r.json(); } catch (e) {}
  return { status: r.status, data };
}
async function authed(req, env) {
  const h = req.headers.get('Authorization') || '', token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token || token.length > 100) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare('SELECT s.name, s.expires, p.display FROM sessions s JOIN players p ON p.name = s.name WHERE s.token = ?').bind(tokenHash).first();
  if (!row || row.expires < Date.now()) return null;
  return { name: row.name, display: row.display, tokenHash };
}
// Start over: the company leaves the server and the leaderboard. If it was listed, its shareholders are bought out at
// today's price, or its fair one if players have pushed it above that (paid to them the next time their game syncs).
async function startOver(env, user, now) {
  const Ls = (await env.DB.prepare('SELECT * FROM listings WHERE owner = ? AND dead IS NULL').bind(user.name).all()).results || [];   // v0.38: all of them
  const q = [...bakStmts(env, user.name, 'over'), env.DB.prepare('UPDATE players SET save = NULL, saved_at = ?, company = NULL, nw = 0, level = 1, ticker = NULL WHERE name = ?').bind(now, user.name)];   // v0.48: kept as an earlier save
  for (const L of Ls) q.push(env.DB.prepare('UPDATE listings SET dead = ? WHERE ticker = ?').bind(r4(ownerPrice(L, now, true)), L.ticker), offersEnd(env, L.ticker));
  const L = Ls[0];
  // v0.30: offers this player made go with the save (there's no game left to take the money back), and nothing comes to it
  q.push(env.DB.prepare("UPDATE offers SET status = CASE WHEN status = 'open' THEN 'cancelled' ELSE status END, buyer_done = 1 WHERE buyer = ?").bind(user.name));
  q.push(env.DB.prepare("UPDATE offers SET status = 'cancelled' WHERE seller = ? AND status = 'open'").bind(user.name), env.DB.prepare('UPDATE players SET cos_list = NULL WHERE name = ?').bind(user.name));   // v0.35: and offers for its companies end
  await env.DB.batch(q);
  if (L) MEM = null;
  return json({ ok: true });
}

// v0.38: players.ticker is the player's first live listing (games from before v0.38 know only one). When one ends, the next.
function tickerNext(env, name, gone) { return env.DB.prepare('UPDATE players SET ticker = (SELECT l.ticker FROM listings l WHERE l.owner = ? AND l.dead IS NULL AND l.ticker != ? ORDER BY l.listed LIMIT 1) WHERE name = ?').bind(name, gone, name); }

/* ---------- the minute-by-minute sync ---------- */
async function sync(req, env, user) {
  const b = await readJson(req), now = Date.now();
  const row = await env.DB.prepare(`SELECT flow, flow_t, last_sync, ticker, credit, ${CLASH_COLS} FROM players WHERE name = ?`).bind(user.name).first() || {};
  const clash = saveClash(row, b); if (clash) return json({ error: CLASH_SAYS, clash }, 409);   // v0.34: a copy that's behind changes nothing
  const old = decayFlow(parseFlow(row.flow), now - (row.flow_t || now));
  const m = await market(env, now);
  // what everyone else is doing: the total minus this player's own part of it
  const mine = decayFlow(parseFlow(row.flow), m.t - (row.flow_t || m.t)), others = {};
  for (const p in m.crowd) { const s = Math.max(0, m.crowd[p][0] - (mine[p] ? mine[p][0] : 0)), q = Math.max(0, m.crowd[p][1] - (mine[p] ? mine[p][1] : 0)); if (s > .01 || q > .01) others[p] = [r3(s), r3(q)]; }
  // add this report (capped, and ignored if it comes too soon after the last)
  const gap = now - (row.last_sync || 0), counts = gap >= SYNC_MIN, flow = old;
  if (counts && b.flow && typeof b.flow === 'object') {
    const cap = FLOW_CAP * Math.min(5, Math.max(.25, gap / 60e3));
    let n = 0;
    for (const p in b.flow) {
      if (!PID_RE.test(p) || ++n > 40) continue;
      const v = b.flow[p]; if (!Array.isArray(v)) continue;
      const s = Math.min(cap, Math.max(0, +v[0] || 0)), q = Math.min(cap, Math.max(0, +v[1] || 0));
      if (s + q <= 0) continue;
      const f = flow[p] || (flow[p] = [0, 0]); f[0] += s; f[1] += q;
    }
  }
  for (const p in flow) if (flow[p][0] < .01 && flow[p][1] < .01) delete flow[p];
  const s = saveOf(b);
  if (s === false) return json({ error: 'That save is too big.' }, 413);
  const q = [];
  // v0.34: a charge (credit below 0) goes only to a game that knows to pay it; one from before leaves it waiting
  const owed = row.credit || 0, debit = owed < 0 && b.debit === true ? -owed : 0;
  const sets = ['company = ?', 'nw = ?', 'level = ?', 'seen = ?', 'active = ?', 'flow = ?', 'flow_t = ?', owed < 0 && !debit ? 'credit = credit' : 'credit = 0', 'cos = ?'],
    vals = [str(b.company, 24), num(b.nw), lvl(b.level), now, activeAt(b, now), JSON.stringify(roundFlow(flow)), now, cosOf(b)];
  if (counts) { sets.push('last_sync = ?'); vals.push(now); }
  if (s) { sets.push('save = ?', 'saved_at = ?', 'save_tab = ?'); vals.push(s, now, tabOf(b)); const why = bakWhy(row, b, s); if (why) q.push(...bakStmts(env, user.name, why)); }   // v0.48
  const cl = cosListOf(b); if (cl) { sets.push('cos_list = ?'); vals.push(cl); }   // v0.35
  q.push(env.DB.prepare(`UPDATE players SET ${sets.join(', ')} WHERE name = ?`).bind(...vals, user.name));
  // v0.08, an owner: the company's value and profit (they set its share price) and the dividends it paid since the last sync
  // v0.38: every listing the player owns. A game from v0.38 on reports each (b.pubs: ticker, company, book, profit, growth, div);
  // one from before reports one, at the top level, for players.ticker.
  let own = null, refund = 0, inflow = 0; const mines = [], inflows = {}, refunds = {}, many = Array.isArray(b.pubs);
  const owns = (await env.DB.prepare('SELECT * FROM listings WHERE owner = ? AND dead IS NULL ORDER BY listed').bind(user.name).all()).results || [];
  for (const L of owns) {
    const e = many ? b.pubs.find(x => x && x.ticker === L.ticker) : L.ticker === row.ticker ? b : null;
    if (many && !e && L.listed < now - slow(env, LOST_AFTER)) {   // v0.48
      if (!L.lost) q.push(env.DB.prepare('UPDATE listings SET lost = ? WHERE ticker = ?').bind(now, L.ticker));
      else if (now - L.lost >= slow(env, LOST_AFTER)) { q.push(env.DB.prepare('UPDATE listings SET dead = ?, tn = 0 WHERE ticker = ? AND dead IS NULL').bind(r4(ownerPrice(L, now, true)), L.ticker), offersEnd(env, L.ticker)); if (L.ticker === row.ticker) q.push(tickerNext(env, user.name, L.ticker));
        if (L.tn > 0) { const r = L.tn * L.tp * (1 + BUYBACK_FEE); refunds[L.ticker] = r2(r); refund += r; }   // its buyback offer's money comes back
        MEM = null; continue; }
    } else if (L.lost) q.push(env.DB.prepare('UPDATE listings SET lost = 0 WHERE ticker = ?').bind(L.ticker));
    if (e) {
      // v0.41: plus a special dividend (a one-off payout from its cash, at most what it's worth), counted however soon the sync
      const out = L.total - L.own, div = (counts ? Math.min(Math.max(0, +e.div || 0), Math.max(0, num(e.profit)) * 5 + 1) : 0) + (many ? Math.min(Math.max(0, +e.special || 0), Math.max(0, num(e.book))) : 0);
      // v0.33: money players paid for new shares goes to the company now (it's in the value at once: the game's figure doesn't have it yet)
      const inf = b.inflow === true && L.inflow > 0 ? L.inflow : 0;   // only to a game that knows to collect it (one from before keeps it waiting)
      q.push(env.DB.prepare('UPDATE listings SET book = ?, profit = ?, growth = ?, company = ?, dps = dps + ?, paid = paid + ?, inflow = MAX(0, inflow - ?) WHERE ticker = ?')
        .bind(Math.max(0, num(e.book)) + inf, num(e.profit), growthOf(e), str(e.company, 24) || L.company, out > 0 ? div / out : 0, div, inf, L.ticker));
      if (inf > 0) { inflows[L.ticker] = r2(inf); inflow += inf; L.book = Math.max(0, num(e.book)) + inf; }
      L.paid = (L.paid || 0) + div;
    }
    if (L.tn > 0 && now >= L.tt) { const r = L.tn * L.tp * (1 + BUYBACK_FEE); refunds[L.ticker] = r2(r); refund += r; L.tn = 0; q.push(env.DB.prepare('UPDATE listings SET tn = 0 WHERE ticker = ?').bind(L.ticker)); }   // v0.18: an offer that ended: what wasn't used comes back
    mines.push(mineOf(L));
    if (L.ticker === row.ticker || !own) own = L;
  }
  if (!many && own && own.ticker !== row.ticker) own = owns.find(L => L.ticker === row.ticker) || null;   // a game from before hears only about its own
  // v0.08, a shareholder: dividends since the last look, buyouts of closed companies, and the holdings themselves
  const hold = await holdingsOf(env, user.name, q);
  await env.DB.batch(q);
  const offers = await offersOf(env, user.name, now);   // v0.30
  return json({ ...publicMarket(m, user.display), crowd: others, savedAt: s ? now : undefined,
    credit: r2(Math.max(0, owed) + hold.credit), debit: debit > 0 ? r2(debit) : undefined, holdings: hold.list, mine: own ? mineOf(own) : null, paidOut: hold.paidOut, refund: refund ? r2(refund) : undefined, offers,
    inflow: inflow > 0 ? r2(inflow) : undefined,   // v0.33
    mines: many ? mines : undefined, inflows: many ? inflows : undefined, refunds: many ? refunds : undefined,   // v0.38: each listing
    credits: hold.byT });   // v0.39: dividends and buyouts by ticker (the game shares them between the companies that hold them)
}
// a player's holdings, settling what's owed (dividends per share since last seen; buyouts) into q
async function holdingsOf(env, name, q) {
  const rows = (await env.DB.prepare('SELECT h.ticker, h.shares, h.cost, h.seen, l.dps, l.dead, l.company FROM holdings h JOIN listings l ON l.ticker = h.ticker WHERE h.holder = ?').bind(name).all()).results || [];
  let credit = 0; const list = [], paidOut = [], byT = {};   // v0.39: byT = what each ticker paid
  for (const h of rows) {
    const div = h.shares * Math.max(0, h.dps - h.seen);
    if (h.dead != null) {   // the company closed: bought out at its last price
      const cash = h.shares * h.dead + div; credit += cash; byT[h.ticker] = r2(cash); paidOut.push([h.ticker, h.company, r2(cash)]);
      q.push(env.DB.prepare('DELETE FROM holdings WHERE holder = ? AND ticker = ?').bind(name, h.ticker));
      continue;
    }
    if (div > 0) { credit += div; byT[h.ticker] = r2(div); q.push(env.DB.prepare('UPDATE holdings SET seen = ? WHERE holder = ? AND ticker = ?').bind(h.dps, name, h.ticker)); }
    list.push([h.ticker, r4(h.shares), r2(h.cost)]);
  }
  return { credit, list, paidOut, byT };
}
function mineOf(L) { return { ticker: L.ticker, cid: L.cid || '', total: r4(L.total), own: r4(L.own), listed: L.listed, paid: r2(L.paid), divr: r4(divr(L)), divp: r4(L.divp == null ? divr(L) : L.divp), divt: L.divt || 0, raised: r2(L.raised || 0), issuet: L.issuet || 0, tp: r4(L.tp || 0), tn: r4(L.tn || 0), tt: L.tt || 0, locked: L.locked ? 1 : 0 }; }

/* ---------- going public ---------- */
// What a share is worth to investors: the company's value plus 15 minutes of steady profit (at most 25% more), split
// over every share, then moved by players' buying and selling (square-root law, fading over half an hour). The game adds
// the market's mood and each company's own day-to-day wander on top, so the server checks trades within a wide band.
function growthOf(b) { const g = +b.growth; return Number.isFinite(g) ? Math.min(GROWTH[1], Math.max(GROWTH[0], g)) : 1; }
// v0.18: the dividend rate now, and the one investors believe in: it moves to a new rate over half a day, so a rate can't be put
// up to sell shares dear and straight down again to buy them back cheap. Steadier dividends are worth more: from 0.6x the
// minutes of profit at none, through 1x at 30% (what every company paid before), to 1.67x at 80%.
function divr(L) { return L.divr == null ? DIV_STD : L.divr; }
function divSeen(L, now) { const r = divr(L), p = L.divp == null ? r : L.divp; return r + (p - r) * Math.pow(.5, Math.max(0, now - (L.divt || 0)) / DIV_HALF); }
function fairPerShare(L, now = Date.now()) {
  const book = Math.max(0, L.book), g = L.growth == null ? 1 : L.growth, d = .6 + .4 * divSeen(L, now) / DIV_STD;
  return Math.max(.01, (book + Math.min(PUB_PREM_CAP * book, PUB_PREMIUM * Math.max(0, L.profit) * g * d)) / L.total);
}
// v0.18: how much of an offering investors take at a price (against what they think it's worth): all of it at 10% under, none at
// 30% over; they pay up for a company whose profit is climbing. And selling most of a company in one go costs up to 25% more off.
function ipoTaken(m, growth) { return Math.min(1, Math.max(0, (1.3 * (1 + .2 * (growth - 1)) - m) / .4)); }
function bigSale(f) { return 1 - .25 * Math.min(1, Math.max(0, (f - .5) / .4)); }
function moveOf(L, fb, fs) { const D = PUB_DEPTH * fairPerShare(L) * L.total; return Math.min(PUB_MOVE[1], Math.max(PUB_MOVE[0], Math.sqrt((1 + fb / D) / (1 + fs / D)))); }
// players' pressure fades with a 30-minute half-life, faster the further it had pushed the price (v0.11: investors lean against it)
function pressure(L, now) {
  const s = Math.min(1, Math.abs(Math.log(moveOf(L, L.fb, L.fs))) / Math.log(PUB_MOVE[1]));
  const k = Math.pow(.5, Math.max(0, now - L.ft) / 1000 / (PUB_HALF / (1 + PUB_REVERT * s))); return [L.fb * k, L.fs * k];
}
function sharePrice(L, now) { const [fb, fs] = pressure(L, now); return fairPerShare(L) * moveOf(L, fb, fs); }
// v0.17: a trade pays the price it makes. The shares go through a bit at a time, each bit at the price the ones before it left.
// (Until then a whole order was filled at the price from before it moved the market, so buying and selling straight back
// made money from nothing.) asked is the game's price now: this one times the market's mood and the company's own wander.
const FILL_STEPS = 40;
function fill(L, now, n, side, asked) {
  let [fb, fs] = pressure(L, now), cash = 0; const m0 = moveOf(L, fb, fs), dn = n / FILL_STEPS, buy = side === 'buy';
  for (let k = 0; k < FILL_STEPS; k++) {
    const half = dn * asked * moveOf(L, fb, fs) / m0 / 2, c = dn * asked * moveOf(L, fb + (buy ? half : 0), fs + (buy ? 0 : half)) / m0;
    cash += c; if (buy) fb += c; else fs += c;
  }
  return { cash, fb, fs };
}
// what the owner deals at: the fair price, never one that players' trading has pushed their way (v0.17)
function ownerPrice(L, now, sell) { const [fb, fs] = pressure(L, now), m = moveOf(L, fb, fs); return fairPerShare(L) * (sell ? Math.min(1, m) : Math.max(1, m)); }
async function ipo(req, env, user) {
  const b = await readJson(req), now = Date.now(), f = +b.f, book = num(b.book), profit = num(b.profit), growth = growthOf(b);
  const p = await env.DB.prepare('SELECT company, ticker, level FROM players WHERE name = ?').bind(user.name).first();
  if (!p || !p.company) return json({ error: 'Save your company online first (it saves every few minutes).' }, 400);
  // v0.38: a game from v0.38 on says which company (cid); one from before can have one listing, as it always could
  const cid = typeof b.cid === 'string' && /^[\w-]{1,24}$/.test(b.cid) ? b.cid : '';
  const live = (await env.DB.prepare('SELECT ticker, cid FROM listings WHERE owner = ? AND dead IS NULL').bind(user.name).all()).results || [];
  if (!cid && live.length) return json({ error: 'Your company is already public.' }, 409);
  if (cid && live.some(x => x.cid === cid)) return json({ error: 'That company is already public.' }, 409);
  const need = PUB_SLOT_LV[Math.min(PUB_SLOT_LV.length - 1, live.length + 1)];
  if (live.length >= PUB_SLOT_LV.length - 1) return json({ error: `You have ${live.length} public companies, the most there can be.` }, 409);
  const plv = Math.max(p.level || 1, b.level != null ? lvl(b.level) : 1);   // the game's own level: it can be ahead of the last sync
  if (live.length && !(plv >= need)) return json({ error: `A ${['', 'first', 'second', 'third', 'fourth', 'fifth'][live.length + 1]} public company takes Level ${need}.` }, 409);
  if (!(f >= .05 && f <= PUB_MAX)) return json({ error: `You can sell 5% to ${PUB_MAX * 100}% of your company.` }, 400);
  // v0.18: the owner's price, dividend and ticker (a game from before it sends none of them: 10% under, 30%, and one made up)
  const own = b.m != null, m = own ? +b.m : IPO_DISCOUNT, dv = b.div != null ? +b.div : DIV_STD, want = typeof b.ticker === 'string' ? b.ticker.trim().toUpperCase() : '';
  if (!(m >= IPO_PRICE[0] - 1e-9 && m <= IPO_PRICE[1] + 1e-9)) return json({ error: 'Pick a price from 20% under to 25% over.' }, 400);
  if (!(dv >= 0 && dv <= DIV_MAX + 1e-9)) return json({ error: `Dividends can be 0% to ${DIV_MAX * 100}% of profit.` }, 400);
  if (want && (!OWN_TICK.test(want) || RESERVED.includes(want))) return json({ error: RESERVED.includes(want) ? 'That ticker is taken.' : 'A ticker is 2 to 5 letters or numbers, starting with a letter.' }, 400);
  if (want && await env.DB.prepare('SELECT 1 FROM listings WHERE ticker = ?').bind(want).first()) return json({ error: 'That ticker is taken.' }, 409);
  if (!(book >= 1e5)) return json({ error: 'A company needs to be worth $100,000 (Level 3) to go public.' }, 400);
  const ticker = want || await newTicker(env, str(b.company, 24) || p.company);
  const L = { total: PUB_SHARES, own: PUB_SHARES, book, profit, growth, fb: 0, fs: 0, ft: now, divr: dv, divp: dv, divt: 0 };
  const pre = fairPerShare(L, now), taken = own ? ipoTaken(m, growth) : 1, issued = PUB_SHARES * f / (1 - f) * taken, price = pre * m * (own ? bigSale(f) : 1), raised = issued * price * (1 - IPO_FEE);
  if (issued < 100) return json({ error: 'No investor takes it at that price. Try a lower one.' }, 409);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO listings (ticker, owner, company, total, own, book, profit, growth, ft, listed, divr, divp, raised, issuet, cid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(ticker, user.name, str(b.company, 24) || p.company, PUB_SHARES + issued, PUB_SHARES, book + raised, profit, growth, now, now, dv, dv, raised, now, cid),
    env.DB.prepare('UPDATE players SET ticker = COALESCE(ticker, ?) WHERE name = ?').bind(ticker, user.name),
  ]);
  MEM = null;
  return json({ ok: true, ticker, issued: r4(issued), price: r4(price), raised: r2(raised), taken: r4(taken), mine: mineOf({ ...L, ticker, cid, total: PUB_SHARES + issued, listed: now, paid: 0, raised, issuet: now }) });
}
// The owner sells more new shares (up to 90% outside, once an hour) or buys shares back from Millbrook's investors, at today's price.
async function float(req, env, user) {
  const b = await readJson(req), now = Date.now(), target = +b.f;
  const L = await ownListing(env, user, b);   // v0.38: the one the game names
  if (!L) return json({ error: 'Your company isn’t public.' }, 400);
  if (b.book != null) { L.book = Math.max(0, num(b.book)); L.profit = num(b.profit); L.growth = growthOf(b); }
  const held = (await env.DB.prepare('SELECT COALESCE(SUM(shares), 0) AS n FROM holdings WHERE ticker = ?').bind(L.ticker).first()).n;
  const out = L.total - L.own, price = ownerPrice(L, now, target > out / L.total);
  if (!(target >= 0 && target <= 1)) return json({ error: 'That doesn’t make sense.' }, 400);
  if (target > out / L.total + 1e-9 && target > PUB_MAX + 1e-9) return json({ error: `Outside shareholders can own at most ${PUB_MAX * 100}%.` }, 400);   // v0.30: buying back is fine from any level
  let total = L.total, cash = 0; const [fb, fs] = pressure(L, now);   // an offering or a buyback goes through the bank: it doesn't push the price (v0.17)
  if (target > out / L.total + 1e-9) {          // issue new shares
    if (L.locked) return json({ error: 'You took back control of the company: it can’t sell new shares any more.' }, 400);   // v0.33
    const free = (L.issuet || 0) + slow(env, ISSUE_WAIT); if (now < free) return json({ error: `Investors need a while between sales: wait ${Math.ceil((free - now) / 60e3)} min.` }, 429);
    const n = (target * L.total - out) / (1 - target);
    total += n; cash = n * price * bigSale(n / total) * (1 - ISSUE_FEE);
  } else if (target < out / L.total - 1e-9) {   // buy back from the investors (players' shares can't be bought back)
    const n = Math.min(out - held, (out - target * L.total) / (1 - target));
    if (n <= 1e-6) return json({ error: 'Players hold all the other shares: there are none to buy back.' }, 400);
    total -= n; cash = -n * price * (1 + BUYBACK_FEE);
  } else return json({ error: 'Nothing to change.' }, 400);
  if (total - L.own < 1e-6) {   // all bought back: the company is private again
    await env.DB.batch([env.DB.prepare('DELETE FROM listings WHERE ticker = ?').bind(L.ticker), tickerNext(env, user.name, L.ticker), offersEnd(env, L.ticker)]);
    MEM = null;
    return json({ ok: true, cash: r2(cash), price: r4(price), mine: null, refund: L.tn > 0 ? r2(L.tn * L.tp * (1 + BUYBACK_FEE)) : undefined });   // an offer nobody's left to take
  }
  const raised = Math.max(0, (L.raised || 0) + cash), issuet = cash > 0 ? now : L.issuet || 0;
  await env.DB.prepare('UPDATE listings SET total = ?, book = ?, fb = ?, fs = ?, ft = ?, raised = ?, issuet = ? WHERE ticker = ?').bind(total, L.book + cash, fb, fs, now, raised, issuet, L.ticker).run();
  MEM = null;
  return json({ ok: true, cash: r2(cash), price: r4(price), mine: mineOf({ ...L, total, raised, issuet }) });
}
// v0.33: take back control. Up to v0.29 an owner could sell 90% of a company; from v0.30 nobody can sell past 49%. A company
// sold past it before buys Millbrook's investors' shares back at what it got for each share outside on average (raised ÷ shares
// outside), until the owner has 51% again. Players keep theirs. Once only: after it the company can never sell new shares.
function reclaimPrice(L) { const out = L.total - L.own; return (L.raised || 0) > 0 && out > 0 ? L.raised / out : fairPerShare(L); }
async function reclaim(req, env, user) {
  const L = await ownListing(env, user, await readJson(req));
  if (!L) return json({ error: 'Your company isn’t public.' }, 400);
  if (L.locked) return json({ error: 'You’ve taken back control already.' }, 400);
  const out = L.total - L.own;
  if (!(out / L.total > PUB_MAX + 1e-9)) return json({ error: `You own more than half already: buy shares back at today’s price instead.` }, 400);
  const held = (await env.DB.prepare('SELECT COALESCE(SUM(shares), 0) AS n FROM holdings WHERE ticker = ?').bind(L.ticker).first()).n;
  const n = Math.min((1 - PUB_MAX) * L.total - L.own, out - held);   // the owner gets them, so every other holder keeps their part
  if (!(n > 1e-6)) return json({ error: 'Players hold all the other shares: there are none to take back.' }, 400);
  const px = reclaimPrice(L), cash = -n * px * (1 + BUYBACK_FEE), own = L.own + n, raised = Math.max(0, (L.raised || 0) - n * px), book = Math.max(0, L.book + cash);
  const r = await env.DB.prepare('UPDATE listings SET own = ?, raised = ?, book = ?, locked = 1 WHERE ticker = ? AND own = ? AND locked = 0 AND dead IS NULL').bind(own, raised, book, L.ticker, L.own).run();
  if (!(r.meta && r.meta.changes === 1)) return json({ error: 'Your shares just changed. Try again.' }, 409);
  MEM = null;
  return json({ ok: true, cash: r2(cash), shares: r4(n), price: r4(px), mine: mineOf({ ...L, own, raised, locked: 1 }) });
}
// v0.18: the owner sets how much of its profit the company pays out.
async function dividend(req, env, user) {
  const b = await readJson(req), now = Date.now(), rate = +b.rate, L = await ownListing(env, user, b);
  if (!L) return json({ error: 'Your company isn’t public.' }, 400);
  if (!(rate >= 0 && rate <= DIV_MAX + 1e-9)) return json({ error: `Dividends can be 0% to ${DIV_MAX * 100}% of profit.` }, 400);
  const free = (L.divt || 0) + slow(env, DIV_WAIT); if (now < free) return json({ error: `You can change it again in ${Math.ceil((free - now) / 60e3)} min.` }, 429);
  const seen = divSeen(L, now);
  await env.DB.prepare('UPDATE listings SET divr = ?, divp = ?, divt = ? WHERE ticker = ?').bind(rate, seen, now, L.ticker).run();
  MEM = null;
  return json({ ok: true, mine: mineOf({ ...L, divr: rate, divp: seen, divt: now }) });
}
async function ownListing(env, user, b) {   // v0.38: the listing the game names (b.ticker), if it's this player's; a game from before names none
  if (b && typeof b.ticker === 'string' && b.ticker) return TICK_RE.test(b.ticker) ? env.DB.prepare('SELECT * FROM listings WHERE ticker = ? AND owner = ? AND dead IS NULL').bind(b.ticker, user.name).first() : null;
  const p = await env.DB.prepare('SELECT ticker FROM players WHERE name = ?').bind(user.name).first();
  return p && p.ticker ? env.DB.prepare('SELECT * FROM listings WHERE ticker = ? AND dead IS NULL').bind(p.ticker).first() : null;
}
// v0.38: go private. Every share outside is bought at today's price (never one players have pushed down) plus PRIVATE_PREM:
// Millbrook's investors are paid now (the game pays the whole cost), players at their next sync (the listing's dead price),
// and an offer to players that's still open comes back.
async function goPrivate(req, env, user) {
  const b = await readJson(req), now = Date.now(), L = await ownListing(env, user, b);
  if (!L) return json({ error: 'That company isn’t public.' }, 400);
  if (b.book != null) { L.book = Math.max(0, num(b.book)); L.profit = num(b.profit); L.growth = growthOf(b); }
  const px = ownerPrice(L, now, false) * (1 + PRIVATE_PREM), out = L.total - L.own, cost = out * px * (1 + BUYBACK_FEE), back = L.tn > 0 ? L.tn * L.tp * (1 + BUYBACK_FEE) : 0;
  if (b.most != null && cost > +b.most + .01) return json({ error: 'The price moved: it costs more now. Try again.', cost: r2(cost) }, 409);
  const done = await env.DB.batch([
    env.DB.prepare('UPDATE listings SET dead = ?, tn = 0 WHERE ticker = ? AND dead IS NULL').bind(r4(px), L.ticker),   // holders are paid this a share on their next sync
    tickerNext(env, user.name, L.ticker), offersEnd(env, L.ticker)]);
  if (!(done[0].meta && done[0].meta.changes === 1)) return json({ error: 'That just changed. Try again.' }, 409);
  MEM = null;
  return json({ ok: true, cost: r2(cost), price: r4(px), shares: r4(out), refund: back > 0 ? r2(back) : undefined });
}
// v0.18: an offer to buy the company's shares from the players who hold them, for a day. The game pays for all of it when it's
// made; what isn't used comes back when it ends (sync) or is called off. One a day, for up to 10% of the company's value.
async function tender(req, env, user) {
  const b = await readJson(req), now = Date.now(), L = await ownListing(env, user, b);
  if (!L) return json({ error: 'Your company isn’t public.' }, 400);
  if (b.cancel === true) {
    if (!(L.tn > 0)) return json({ error: 'There’s no offer to call off.' }, 400);
    const back = L.tn * L.tp * (1 + BUYBACK_FEE);
    await env.DB.prepare('UPDATE listings SET tn = 0 WHERE ticker = ?').bind(L.ticker).run();
    MEM = null;
    return json({ ok: true, refund: r2(back), mine: mineOf({ ...L, tn: 0 }) });
  }
  if (now < (L.tt || 0)) return json({ error: `One offer a day: the next can start in ${Math.ceil((L.tt - now) / 3600e3)} h.` }, 429);
  const prem = +b.prem, px = +b.price, mk = sharePrice(L, now);
  if (!(prem >= TENDER[0] - 1e-9 && prem <= TENDER[1] + 1e-9)) return json({ error: 'Offer from today’s price to 25% over it.' }, 400);
  if (!(px > 0) || px / mk < BAND[0] || px / mk > BAND[1]) return json({ error: 'The price moved. Try again.', price: r4(mk) }, 409);
  const held = (await env.DB.prepare('SELECT COALESCE(SUM(shares), 0) AS n FROM holdings WHERE ticker = ?').bind(L.ticker).first()).n, n = Math.min(+b.shares || 0, held), tp = px * prem;
  if (!(n > 1e-3)) return json({ error: 'No player holds your shares.' }, 400);
  const cost = n * tp * (1 + BUYBACK_FEE);
  if (cost > TENDER_MAX * Math.max(0, L.book) + .01) return json({ error: `An offer can be worth up to ${TENDER_MAX * 100}% of the company.` }, 400);
  const old = L.tn > 0 ? L.tn * L.tp * (1 + BUYBACK_FEE) : 0;   // an ended one whose money hasn't gone back yet
  await env.DB.prepare('UPDATE listings SET tp = ?, tn = ?, tt = ? WHERE ticker = ?').bind(tp, n, now + slow(env, TENDER_FOR), L.ticker).run();
  MEM = null;
  return json({ ok: true, cost: r2(cost), refund: r2(old), mine: mineOf({ ...L, tp, tn: n, tt: now + slow(env, TENDER_FOR) }) });
}
// A player sells into an offer: the shares are cancelled, and the money was set aside when the offer was made.
async function tenderSell(req, env, user) {
  const b = await readJson(req), now = Date.now(), ticker = String(b.ticker || '');
  if (!TICK_RE.test(ticker) || !(+b.shares > 0)) return json({ error: 'That doesn’t make sense.' }, 400);
  const L = await env.DB.prepare('SELECT * FROM listings WHERE ticker = ? AND dead IS NULL').bind(ticker).first();
  if (!L || !(L.tn > 0) || now >= L.tt) return json({ error: 'That offer has ended.' }, 409);
  const h = await env.DB.prepare('SELECT * FROM holdings WHERE holder = ? AND ticker = ?').bind(user.name, ticker).first();
  const n = Math.min(+b.shares, h ? h.shares : 0, L.tn);
  if (!(n > 1e-6)) return json({ error: 'You own none of it.' }, 400);
  // both sides change together or not at all: only if this player still holds exactly what was read, and the offer still has
  // room (changes() is 1 when the line before it went through). Two sells at once can't both count the same shares.
  const owed = h.shares * Math.max(0, L.dps - h.seen), left = h.shares - n, cost = h.cost * Math.max(0, left / h.shares), total = L.total - n;
  const done = await env.DB.batch([
    env.DB.prepare('UPDATE holdings SET shares = ?, cost = ?, seen = ? WHERE holder = ? AND ticker = ? AND shares = ? AND seen = ? AND EXISTS (SELECT 1 FROM listings WHERE ticker = ? AND dead IS NULL AND tt > ? AND tn >= ?)')
      .bind(left, cost, L.dps, user.name, ticker, h.shares, h.seen, ticker, now, n - 1e-6),
    env.DB.prepare('UPDATE listings SET tn = MAX(0, tn - ?), total = total - ?, raised = MAX(0, raised - ?) WHERE ticker = ? AND changes() = 1').bind(n, n, n * L.tp, ticker),
  ]);
  if (!(done[0].meta && done[0].meta.changes === 1)) return json({ error: 'The offer just changed. Try again.' }, 409);
  const q = [env.DB.prepare('DELETE FROM holdings WHERE holder = ? AND ticker = ? AND shares < 1e-6').bind(user.name, ticker)];
  if (total - L.own < 1e-6) {   // that was the last share outside: the company is private again, and what's left of the offer goes back
    const rest = Math.max(0, L.tn - n);
    q.push(env.DB.prepare('DELETE FROM listings WHERE ticker = ?').bind(ticker), env.DB.prepare('UPDATE players SET credit = credit + ? WHERE name = ?').bind(rest > 1e-6 ? rest * L.tp * (1 + BUYBACK_FEE) : 0, L.owner), tickerNext(env, L.owner, ticker), offersEnd(env, ticker));
  }
  await env.DB.batch(q);
  MEM = null;
  return json({ ok: true, cash: r2(n * L.tp), shares: r4(n), credit: r2(owed), holding: left < 1e-6 ? null : [ticker, r4(left), r2(cost)] });
}
// v0.33: how many new shares a player can buy: n after which outside shareholders own at most 49%, this player 10% and all
// players 20% (each counted with the new shares in the total), and the reason for the tightest one. The game has the same.
function buyRoom(L, held, mine) {
  const out = L.total - L.own, r = [
    [(PUB_MAX * L.total - out) / (1 - PUB_MAX), `${L.company}’s owner keeps 51%: no new shares are for sale.`],
    [(STAKE_MAX * L.total - mine) / (1 - STAKE_MAX), `One player can own at most ${STAKE_MAX * 100}% of a company.`],
    [(PLAYERS_MAX * L.total - held) / (1 - PLAYERS_MAX), `Players together can own at most ${PLAYERS_MAX * 100}% of a company.`]];
  r.sort((a, b) => a[0] - b[0]);
  return { n: Math.max(0, r[0][0]), why: r[0][1] };
}
// A player buys new shares from another player's company (v0.33), or sells shares to Millbrook's investors, at today's price.
async function trade(req, env, user) {
  const b = await readJson(req), now = Date.now(), ticker = String(b.ticker || ''), side = b.side; let n = +b.shares;
  if (!TICK_RE.test(ticker) || !(n > 0) || (side !== 'buy' && side !== 'sell')) return json({ error: 'That trade doesn’t make sense.' }, 400);
  const L = await env.DB.prepare('SELECT * FROM listings WHERE ticker = ? AND dead IS NULL').bind(ticker).first();
  if (!L) return json({ error: 'That company isn’t listed any more.' }, 404);
  if (L.owner === user.name) return json({ error: 'That’s your own company: buy shares back from Your company instead.' }, 400);
  const price = sharePrice(L, now), asked = +b.price;
  if (!(asked > 0) || asked / price < BAND[0] || asked / price > BAND[1]) return json({ error: 'The price moved. Try again.', price: r4(price) }, 409);
  const h = await env.DB.prepare('SELECT * FROM holdings WHERE holder = ? AND ticker = ?').bind(user.name, ticker).first();
  const owed = h ? h.shares * Math.max(0, L.dps - h.seen) : 0;
  let shares = h ? h.shares : 0, cost = h ? h.cost : 0, F;
  if (side === 'buy') {
    // v0.33: players buy NEW shares from the company, and what they pay goes to it (inflow, at the owner's next sync). Until then
    // they bought Millbrook's investors' shares, so the money went nowhere while the buyers shared in the owner's work. The owner
    // always keeps 51%; one player holds at most 10% and players together 20% (counted after the new shares). A company whose
    // owner took back control sells none.
    if (L.locked) return json({ error: `${L.company}’s owner took back control: it sells no new shares.` }, 400);
    const held = (await env.DB.prepare('SELECT COALESCE(SUM(shares), 0) AS n FROM holdings WHERE ticker = ?').bind(ticker).first()).n;
    const R = buyRoom(L, held, shares);
    if (R.n < 1e-6) return json({ error: R.why }, 400);
    if (n > R.n + .01) return json({ error: `${R.why} You can buy ${Math.floor(R.n)} more shares.` }, 400);
    n = Math.min(n, R.n);   // a game knows the numbers to 4 places: buying the very last share shouldn't trip on the fifth (v0.18)
    F = fill(L, now, n, side, asked);
    shares += n; cost += F.cash;
  } else {
    if (n > shares + 1e-6) return json({ error: 'You don’t have that many shares.' }, 400);
    F = fill(L, now, n, side, asked);
    cost *= Math.max(0, 1 - n / shares); shares -= n;
  }
  const q = [side === 'buy'   // v0.33: new shares; the money goes to the company, and is in its value at once
    ? env.DB.prepare('UPDATE listings SET fb = ?, fs = ?, ft = ?, total = total + ?, book = book + ?, raised = raised + ?, inflow = inflow + ? WHERE ticker = ?').bind(F.fb, F.fs, now, n, F.cash, F.cash, F.cash, ticker)
    : env.DB.prepare('UPDATE listings SET fb = ?, fs = ?, ft = ? WHERE ticker = ?').bind(F.fb, F.fs, now, ticker)];
  if (shares < 1e-6) q.push(env.DB.prepare('DELETE FROM holdings WHERE holder = ? AND ticker = ?').bind(user.name, ticker));
  else q.push(env.DB.prepare('INSERT INTO holdings (holder, ticker, shares, cost, seen) VALUES (?, ?, ?, ?, ?) ON CONFLICT(holder, ticker) DO UPDATE SET shares = excluded.shares, cost = excluded.cost, seen = excluded.seen')
    .bind(user.name, ticker, shares, cost, L.dps));
  await env.DB.batch(q);
  MEM = null;
  return json({ ok: true, price: r6(F.cash / n), credit: r2(owed), holding: shares < 1e-6 ? null : [ticker, r4(shares), r2(cost)] });
}
/* ---------- v0.30: offers to buy a whole public company ----------
   A player offers to buy every share of another player's public company, 10% to 100% over its market value, for a day. Their
   game sets the money aside when the offer is made (cash lives in the games, as with share trades and tenders). The owner says
   yes or no: they always own more than half, so nobody can be taken over. On a yes the owner's game sends the company itself
   (its part of the save), the owner is paid for their shares, the players who hold shares are paid the same price for theirs
   when they next sync (as when a company closes), and the buyer's game picks the company up on its next sync. A refused,
   ended or cancelled offer gives the buyer their money back. Each game tells the server once it has settled its side (done). */
const OFFER_COLS = 'o.id, o.buyer, o.seller, o.ticker, o.cid, o.company, o.amount, o.gets, o.made, o.until, o.status, o.buyer_done, o.seller_done, b.display AS bd, s.display AS sd';
function offersEnd(env, ticker) { return env.DB.prepare("UPDATE offers SET status = 'cancelled' WHERE ticker = ? AND status = 'open'").bind(ticker); }   // the listing went: open offers for it end
function offerRow(r, me, co) { return { id: r.id, role: r.buyer === me ? 'buyer' : 'seller', buyer: r.bd || r.buyer, seller: r.sd || r.seller, ticker: r.ticker, cid: r.cid || undefined, company: r.company, amount: r2(r.amount), gets: r2(r.gets), made: r.made, until: r.until, status: r.status, co: co || undefined }; }
// what a player's game needs to see: offers it made that are open or not yet settled, and offers for its company that are open
// (or sold and not yet settled). The company itself goes only to its buyer.
async function offersOf(env, me, now) {
  await env.DB.prepare("UPDATE offers SET status = 'expired' WHERE (buyer = ? OR seller = ?) AND status = 'open' AND until < ?").bind(me, me, now).run();
  const rows = (await env.DB.prepare(`SELECT ${OFFER_COLS}, CASE WHEN o.buyer = ? AND o.status = 'sold' THEN o.co END AS co FROM offers o
    LEFT JOIN players b ON b.name = o.buyer LEFT JOIN players s ON s.name = o.seller
    WHERE (o.buyer = ? AND (o.status = 'open' OR o.buyer_done = 0)) OR (o.seller = ? AND (o.status = 'open' OR (o.status = 'sold' AND o.seller_done = 0)))
    ORDER BY o.id LIMIT 30`).bind(me, me, me).all()).results || [];
  return rows.map(r => offerRow(r, me, r.co));
}
async function offerMake(req, env, user) {
  const b = await readJson(req), now = Date.now(), ticker = String(b.ticker || ''), prem = +b.prem, px = +b.price;
  if (typeof b.cid === 'string') return offerMakePriv(env, user, b, now);   // v0.35: one of a player's companies that isn't public
  if (!TICK_RE.test(ticker)) return json({ error: 'Which company?' }, 400);
  const L = await env.DB.prepare('SELECT * FROM listings WHERE ticker = ? AND dead IS NULL').bind(ticker).first();
  if (!L) return json({ error: 'That company isn’t listed any more.' }, 404);
  if (L.owner === user.name) return json({ error: 'That’s your own company.' }, 400);
  if (!(prem >= OFFER_PREM[0] - 1e-9 && prem <= OFFER_PREM[1] + 1e-9)) return json({ error: `Offer ${OFFER_PREM[0] * 100}% to ${OFFER_PREM[1] * 100}% over its market value.` }, 400);
  const mk = sharePrice(L, now);
  if (!(px > 0) || px / mk < BAND[0] || px / mk > BAND[1]) return json({ error: 'The price moved. Try again.', price: r4(mk) }, 409);
  if (await env.DB.prepare("SELECT 1 FROM offers WHERE buyer = ? AND status = 'open' AND until > ?").bind(user.name, now).first()) return json({ error: 'You have an offer out already: one at a time.' }, 409);
  const amount = r2(px * L.total * (1 + prem)), until = now + slow(env, OFFER_FOR);
  const r = await env.DB.prepare('INSERT INTO offers (buyer, seller, ticker, company, amount, made, until) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user.name, L.owner, ticker, L.company, amount, now, until).run();
  return json({ ok: true, id: r.meta && r.meta.last_row_id, amount, until });
}
// v0.35: an offer for a company that isn't public: its value is what its owner's game last said (each sync sends a short list of
// a player's companies). No shareholders: on a yes the whole price goes to the owner. Not one that's public (offer for its
// shares), one that a public company owns or that owns others, or a player's only company.
async function offerMakePriv(env, user, b, now) {
  const prem = +b.prem, seller = String(b.seller || '').toLowerCase(), cid = String(b.cid);
  if (!NAME_RE.test(seller) || !CID_RE.test(cid)) return json({ error: 'Which company?' }, 400);
  if (seller === user.name) return json({ error: 'That’s your own company.' }, 400);
  if (!(prem >= OFFER_PREM[0] - 1e-9 && prem <= OFFER_PREM[1] + 1e-9)) return json({ error: `Offer ${OFFER_PREM[0] * 100}% to ${OFFER_PREM[1] * 100}% over what it’s worth.` }, 400);
  const p = await env.DB.prepare('SELECT name, cos_list FROM players WHERE name = ?').bind(seller).first();
  const list = parseList(p && p.cos_list), e = list.find(x => x[0] === cid);
  if (!e) return json({ error: 'That company isn’t there any more.' }, 404);
  if (e[5]) return json({ error: 'It’s public: make your offer for its shares.' }, 400);
  if (e[6]) return json({ error: 'It belongs to another of their companies, or owns one, so it can’t be sold on its own.' }, 400);
  if (list.length < 2) return json({ error: 'That’s their only company.' }, 400);
  const v = e[3], bv = +b.value;
  if (!(v > 0)) return json({ error: 'That company isn’t worth anything yet.' }, 400);
  if (!(bv > 0) || bv / v < BAND[0] || bv / v > BAND[1]) return json({ error: 'Its value moved. Try again.', value: v }, 409);
  if (await env.DB.prepare("SELECT 1 FROM offers WHERE buyer = ? AND status = 'open' AND until > ?").bind(user.name, now).first()) return json({ error: 'You have an offer out already: one at a time.' }, 409);
  const amount = r2(v * (1 + prem)), until = now + slow(env, OFFER_FOR);
  const r = await env.DB.prepare("INSERT INTO offers (buyer, seller, ticker, cid, company, amount, made, until) VALUES (?, ?, '', ?, ?, ?, ?, ?)").bind(user.name, seller, cid, e[1], amount, now, until).run();
  return json({ ok: true, id: r.meta && r.meta.last_row_id, amount, until });
}
async function offerCancel(req, env, user) {   // the buyer calls it off; their game takes the money back when it settles the offer
  const b = await readJson(req), id = Math.floor(+b.id), now = Date.now();
  const r = await env.DB.prepare("UPDATE offers SET status = 'cancelled' WHERE id = ? AND buyer = ? AND status = 'open'").bind(id, user.name).run();
  if (!(r.meta && r.meta.changes === 1)) return json({ error: 'That offer has ended already.' }, 409);
  return json({ ok: true, offers: await offersOf(env, user.name, now) });
}
async function offerAnswer(req, env, user) {
  const b = await readJson(req), id = Math.floor(+b.id), now = Date.now();
  const o = await env.DB.prepare("SELECT * FROM offers WHERE id = ? AND seller = ? AND status = 'open' AND until > ?").bind(id, user.name, now).first();
  if (!o) return json({ error: 'That offer has ended.' }, 409);
  if (b.accept !== true) {
    await env.DB.prepare("UPDATE offers SET status = 'refused' WHERE id = ? AND status = 'open'").bind(id).run();
    return json({ ok: true });
  }
  const co = typeof b.co === 'string' ? b.co : '';
  if (!co || co.length > SAVE_MAX) return json({ error: co ? 'That company is too big to send.' : 'No company sent.' }, 400);
  if (!o.ticker) {   // v0.35: a company that isn't public: the whole price to its owner, and other offers for it end
    const d = await env.DB.prepare("UPDATE offers SET status = 'sold', co = ?, gets = amount WHERE id = ? AND status = 'open'").bind(co, id).run();
    if (!(d.meta && d.meta.changes === 1)) return json({ error: 'That offer just changed. Try again.' }, 409);
    await env.DB.batch([env.DB.prepare("UPDATE offers SET status = 'cancelled' WHERE seller = ? AND cid = ? AND status = 'open'").bind(user.name, o.cid), env.DB.prepare('DELETE FROM save_bak WHERE name = ?').bind(user.name)]);   // v0.48: sold: no getting it back
    return json({ ok: true, gets: r2(o.amount) });
  }
  const L = await env.DB.prepare('SELECT * FROM listings WHERE ticker = ? AND dead IS NULL AND owner = ?').bind(o.ticker, user.name).first();
  if (!L) return json({ error: 'That company isn’t listed any more.' }, 409);
  const per = o.amount / L.total, gets = per * L.own, back = L.tn > 0 ? L.tn * L.tp * (1 + BUYBACK_FEE) : 0;   // an offer of the owner's own to players: its money comes back
  const done = await env.DB.batch([
    env.DB.prepare("UPDATE offers SET status = 'sold', co = ?, gets = ? WHERE id = ? AND status = 'open'").bind(co, gets, id),
    env.DB.prepare('UPDATE listings SET dead = ?, tn = 0 WHERE ticker = ? AND dead IS NULL AND changes() = 1').bind(per, o.ticker),   // holders are paid this a share on their next sync
    env.DB.prepare('UPDATE players SET ticker = (SELECT l.ticker FROM listings l WHERE l.owner = ? AND l.dead IS NULL AND l.ticker != ? ORDER BY l.listed LIMIT 1), credit = credit + ? WHERE name = ? AND changes() = 1').bind(user.name, o.ticker, back, user.name),
  ]);
  if (!(done[0].meta && done[0].meta.changes === 1 && done[1].meta && done[1].meta.changes === 1)) return json({ error: 'That offer just changed. Try again.' }, 409);
  await env.DB.batch([env.DB.prepare("UPDATE offers SET status = 'cancelled' WHERE ticker = ? AND status = 'open'").bind(o.ticker), env.DB.prepare('DELETE FROM save_bak WHERE name = ?').bind(user.name)]);   // the other bidders get theirs back (v0.48: and the seller's earlier saves go)
  MEM = null;
  return json({ ok: true, gets: r2(gets) });
}
async function offerDone(req, env, user) {   // a game has settled its side: the money back, the company picked up, or the company handed over
  const b = await readJson(req), id = Math.floor(+b.id);
  await env.DB.batch([
    env.DB.prepare("UPDATE offers SET buyer_done = 1, co = NULL WHERE id = ? AND buyer = ? AND status <> 'open'").bind(id, user.name),
    env.DB.prepare("UPDATE offers SET seller_done = 1 WHERE id = ? AND seller = ? AND status = 'sold'").bind(id, user.name),
  ]);
  return json({ ok: true });
}
async function newTicker(env, company) {
  const words = company.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  let base = words.length > 1 ? words.map(w => w[0]).join('').slice(0, 4) : (words[0] || 'CO').slice(0, 4);
  if (base.length < 3 && words[0]) base = (base + words[0].slice(1)).slice(0, 4);
  base = (base + 'XX').slice(0, Math.max(3, Math.min(4, base.length)));
  for (let k = 0; k < 40; k++) {
    const t = k ? base.slice(0, 4) + (k + 1) : base;
    if (RESERVED.includes(t)) continue;
    if (!(await env.DB.prepare('SELECT 1 FROM listings WHERE ticker = ?').bind(t).first())) return t;
  }
  return 'P' + Math.floor(Math.random() * 90000 + 10000);
}

/* ---------- the totals, the leaderboard and the listings, kept in one row ---------- */
let MEM = null;   // this server copy's last look at that row
async function market(env, now) {
  if (MEM && now - MEM.t < AGG_EVERY / 2) return MEM;
  const row = await env.DB.prepare("SELECT v, t FROM meta WHERE k = 'market'").first();
  if (row && now - row.t < AGG_EVERY) { try { MEM = JSON.parse(row.v); return MEM; } catch (e) {} }
  const act = (await env.DB.prepare('SELECT name, flow, flow_t, seen, active FROM players WHERE seen > ?').bind(now - ACTIVE).all()).results || [];
  const crowd = {}; let online = 0, away = 0;
  for (const r of act) {
    const st = presence(r.seen, r.active, now)[0]; if (HIDDEN.includes(r.name)) {} else if (st === 2) online++; else if (st === 1) away++;   // v0.34: online = playing now
    const f = decayFlow(parseFlow(r.flow), now - r.flow_t);
    for (const p in f) { const c = crowd[p] || (crowd[p] = [0, 0]); c[0] += f[p][0]; c[1] += f[p][1]; }
  }
  const top = (await env.DB.prepare('SELECT display, company, nw, level, seen, active, cos, cos_list FROM players WHERE seen > ? AND company IS NOT NULL AND ' + NOT_HIDDEN + ' ORDER BY nw DESC LIMIT 25').bind(now - BOARD_DAYS * 86400e3, ...HIDDEN).all()).results || [];
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE seen > ? AND company IS NOT NULL AND ' + NOT_HIDDEN).bind(now - BOARD_DAYS * 86400e3, ...HIDDEN).first();
  const lst = (await env.DB.prepare(`SELECT l.ticker, l.company, p.display, l.total, l.own, l.book, l.profit, l.growth, l.fb, l.fs, l.ft, l.paid, l.listed, p.seen, p.active, l.divr, l.divp, l.divt, l.tp, l.tn, l.tt, l.locked,
      (SELECT COALESCE(SUM(h.shares), 0) FROM holdings h WHERE h.ticker = l.ticker) AS held,
      (SELECT COUNT(*) FROM holdings h WHERE h.ticker = l.ticker) AS holders
    FROM listings l JOIN players p ON p.name = l.owner WHERE l.dead IS NULL ORDER BY l.book DESC LIMIT 40`).all()).results || [];
  MEM = { t: now, crowd: roundFlow(crowd), online, away, players: total ? total.n : top.length,
    // v0.30: and how many companies; v0.34: [4] is 1 only while they're playing (a game from before shows that as online), then
    // playing 2 / away 1 / offline 0, and the minutes since they last touched the game
    board: top.map(r => { const [st, m] = presence(r.seen, r.active, now); return [r.display, r.company, Math.round(r.nw), r.level, st === 2 ? 1 : 0, r.cos || 1, st, m, parseList(r.cos_list)]; }),   // v0.35: [8] their companies
    // a listing: ticker, company, owner, shares, owner's shares, value, profit/min, buying, selling (both $, at ft), ft, dividends paid, listed, players' shares, holders, owner online, profit trend (v0.11), dividend rate, what it was, when it changed, offer to players: price, shares left, until (v0.18), owner took back control (v0.33), the owner playing / away / offline and minutes since (v0.34)
    listings: lst.map(L => { const [st, m] = presence(L.seen, L.active, now); return [L.ticker, L.company, L.display, r4(L.total), r4(L.own), r2(L.book), r2(L.profit), r2(L.fb), r2(L.fs), L.ft, r2(L.paid), L.listed, r4(L.held), L.holders, st === 2 ? 1 : 0, r4(L.growth == null ? 1 : L.growth), r4(divr(L)), r4(L.divp == null ? divr(L) : L.divp), L.divt || 0, r4(L.tp || 0), r4(L.tn > 0 && L.tt > now ? L.tn : 0), L.tt || 0, L.locked ? 1 : 0, st, m]; }) };
  await env.DB.prepare("INSERT INTO meta (k, v, t) VALUES ('market', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, t = excluded.t").bind(JSON.stringify(MEM), now).run();
  // v0.12: once every 5 minutes, each listing's share price for the charts (before the market's mood and the company's own
  // wander, which the game adds, as it does for today's price). A second server copy's try for the same slot is ignored.
  const slot = Math.floor(now / HIST_EVERY) * HIST_EVERY;
  if (lst.length && slot > HIST_T) {
    HIST_T = slot;
    await env.DB.batch([...lst.map(L => env.DB.prepare('INSERT OR IGNORE INTO pub_hist (ticker, t, px) VALUES (?, ?, ?)').bind(L.ticker, slot, r4(sharePrice(L, now)))),
      env.DB.prepare('DELETE FROM pub_hist WHERE t < ?').bind(now - HIST_KEEP)]);
  }
  return MEM;
}
let HIST_T = 0;
function publicMarket(m, me) { return { now: Date.now(), t: m.t, crowd: m.crowd, online: m.online, away: m.away || 0, players: m.players, board: m.board, listings: m.listings || [], me }; }

/* ---------- helpers ---------- */
function parseFlow(s) { try { const o = JSON.parse(s || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function decayFlow(f, ms) { const k = Math.pow(.5, Math.max(0, ms) / 1000 / CROWD_HALF), o = {}; for (const p in f) if (Array.isArray(f[p])) o[p] = [(+f[p][0] || 0) * k, (+f[p][1] || 0) * k]; return o; }
function roundFlow(f) { const o = {}; for (const p in f) o[p] = [r3(f[p][0]), r3(f[p][1])]; return o; }
const r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000, r6 = x => Math.round(x * 1e6) / 1e6;
const num = x => (Number.isFinite(+x) ? Math.max(-1e15, Math.min(1e15, +x)) : 0);
const lvl = x => Math.max(1, Math.min(10, Math.floor(+x) || 1));   // v0.30: players go to Level 10 (v0.23)
const cosOf = b => Math.max(1, Math.min(5, Math.floor(+b.cos) || 1));   // v0.30: companies a player has (a game from before sends none: 1)
const str = (x, n) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, n) : null);
// v0.34: a save from a copy of the game that's behind: another tab or device has saved since the copy this one started from
// (base: the saved_at it knows). Refused, so a tab left open can't put an old company over a newer one (on 1 Dec one did). The
// player picks which to keep (force). A game from before v0.34 sends no base: taken as before.
const CLASH_COLS = 'saved_at, save_tab, save IS NOT NULL AS has, company, nw, level, cos, cos_list';   // (v0.50: cos_list, for bakWhy)
/* v0.48: earlier saves (the owner: players "accidentally overriding save files"). Before a save is replaced by a different
   company (a new one, the other one picked on a second device or browser), by a copy kept over a newer one, by Start over or
   by restoring an earlier save, the save as it was goes into save_bak: the BAK_KEEP newest per player. Only then, not as you
   play: an older copy of the same company would undo trades the server has already settled (shares, offers). Selling a
   company to another player drops the seller's earlier saves, so it can't be sold and then got back. */
const BAK_KEEP = 10;
/* v0.48: a listing its owner's game no longer has (the owner started a new company over it, or picked another one: Odysseus's
   four and one of JNF's stayed on the market under their names, frozen). A game from v0.38 on reports every public company it
   has (b.pubs); a listing missing from those reports for LOST_AFTER, since the first one that missed it, is closed as Start
   over closes one: its shareholders are bought out (paid on their next sync) and its offers end. The wait keeps a sync that
   crossed a new listing on the way from closing it. */
const LOST_AFTER = 10 * 60e3;
function bakWhy(row, b, s) {
  if (!row || !row.has || !s) return null;
  if (b.restore === true) return 'restore';
  if (b.fresh === true) return 'new';   // a new company, even of the same name
  if (b.force === true) return 'kept';
  if (str(b.company, 24) === row.company) return null;
  // v0.50: the same first company under another name is the same save. Games before v0.50 named a save after its first public
  // company, so taking another company public (and, once, updating to v0.50) looked like a new company and kept a copy for nothing.
  const was = parseList(row.cos_list)[0], to = Array.isArray(b.list) && Array.isArray(b.list[0]) ? b.list[0] : null;
  return was && to && typeof to[0] === 'string' && to[0] === was[0] ? null : 'new';
}
function bakStmts(env, name, why) {
  return [env.DB.prepare('INSERT INTO save_bak (name, t, company, level, nw, cos, why, save) SELECT name, saved_at, company, level, nw, cos, ?, save FROM players WHERE name = ? AND save IS NOT NULL').bind(why, name),
    env.DB.prepare('DELETE FROM save_bak WHERE name = ? AND id NOT IN (SELECT id FROM save_bak WHERE name = ? ORDER BY id DESC LIMIT ?)').bind(name, name, BAK_KEEP)];
}
const CLASH_SAYS = 'Your company was saved from another device or tab since this copy was opened.';
function saveClash(row, b) {
  if (!row || !row.has || typeof b.base !== 'number' || b.force === true) return null;
  if (b.base >= row.saved_at || (tabOf(b) && tabOf(b) === row.save_tab)) return null;
  return { savedAt: row.saved_at, company: row.company, nw: Math.round(row.nw || 0), level: row.level, cos: row.cos || 1 };
}
const tabOf = b => (typeof b.tab === 'string' && /^[a-z0-9]{6,16}$/.test(b.tab) ? b.tab : null);
// v0.34: when the player last touched the game: now, less how long the game says it's been left alone (a game from before: now)
const activeAt = (b, now) => now - (Number.isFinite(+b.idle) ? Math.max(0, Math.min(30 * 86400, +b.idle)) * 1000 : 0);
// playing (2), away (1: the game is open but left alone) or offline (0), and the minutes since they last touched the game
function presence(seen, active, now) {
  const last = active > 0 ? active : seen;   // (leaving moves seen back, so it shows offline at once: last played is still then)
  return [seen > now - ONLINE ? (last > now - AWAY ? 2 : 1) : 0, Math.max(0, Math.round((now - last) / 60e3))];
}
// v0.35: a player's companies, sent with each sync, for offers: [id, name, level, value, profit/min, public, tied to another]
const CID_RE = /^[a-z0-9]{2,24}$/;
function cosListOf(b) {
  if (!Array.isArray(b.list)) return null;
  const out = [];
  for (const e of b.list.slice(0, 5)) {
    if (!Array.isArray(e) || typeof e[0] !== 'string' || !CID_RE.test(e[0])) continue;
    const n = str(e[1], 24); if (!n) continue;
    out.push([e[0], n, lvl(e[2]), Math.max(0, Math.round(num(e[3]))), r2(num(e[4])), e[5] ? 1 : 0, e[6] ? 1 : 0]);
  }
  return JSON.stringify(out);
}
function parseList(s) { try { const l = JSON.parse(s || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function saveOf(b) { if (typeof b.save !== 'string' || !b.save) return null; return b.save.length > SAVE_MAX ? false : b.save; }
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
async function readJson(req) { try { return await req.json(); } catch (e) { return {}; } }
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sha256(s) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
function randomB64(n) { return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
