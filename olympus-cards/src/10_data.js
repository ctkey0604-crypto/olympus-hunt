/* ============================== THE BANK ==================================
   Where the coins and cards live. The card list and odds are in shared/cards_data.js (joined in before this file).
   - In a game (TC_CFG set by build.py): the game's own server. It rolls every pack and keeps the library; this page only
     shows what it's told. The player's sign-in is the game's (same site, same browser).
   - Standalone (olympus-cards/public/index.html, for quick tests): a pretend bank kept in this browser, with test coins.
   ========================================================================== */
const VERSION = '0.7';                  // 0.6: Divine cards and gilded copies (12 Dec 2026); 0.7: grand packs (13 Dec)
const CFG = Object.assign({ game: null, gameName: '', api: null, token: null, tokenJson: false, home: null, sets: ['oh1', 'bc1'] }, typeof TC_CFG === 'object' ? TC_CFG : {});
const SET = CFG.sets[0];                 // the pack first on show (this game's own)
const CARDS = CFG.sets.flatMap(id => SETS[id].cards);   // every card in every set this page shows
const setCards = set => SETS[set].cards;
const BASE_CARDS = CARDS.filter(c => c.r !== 'D');      // the sets to complete (each set's Divines come after it: 61/60)
const gOf = o => (o && o.g) || [];                      // the numbers of the gilded copies of a card someone has
const GAME_INFO = { oh: { name: 'Olympus Hunt', url: 'https://olympushunt.com' }, bc: { name: 'Brick & Coin', url: 'https://brickncoin.com' } };
const EMBED = window.parent !== window && !!CFG.game;  // opened inside the game (an overlay); not the test page in a viewer's frame
const SAVE_KEY = 'oh-cards-v1';          // the standalone library, and the sound setting (kept as it was in v0.2)

/* ---- this browser's own bits: the sound setting, and the standalone library ---- */
function blankSave() { return { v: 1, own: {}, packs: 0, mute: false, best: null, coins: 100000, gems: 2000, power: {}, trades: [], pythia: null, serial: {}, grands: [] }; }
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && s.v === 1 && s.own) {
      const out = Object.assign(blankSave(), s);
      if (out.own.boar && !out.own.calydon) out.own.calydon = out.own.boar;     // v0.2's Calydonian Boar had the id boar
      for (const id of Object.keys(out.own)) if (!CARD[id]) delete out.own[id];  // (Cronus left Series I for Series II)
      if (out.best === 'boar') out.best = 'calydon';                              // the best pull too: a v0.2 save whose best
      if (out.best && !CARD[out.best]) out.best = null;                           // was Cronus broke every pack after it
      return out;
    }
  } catch (e) {}
  return blankSave();
}
function storeSave(s) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {} }

/* ---- the bank ----
   load() -> { coins, gems, own: {id: {n, f}}, ach, daily, weekly, guest, welcome, caught, power, trades }
   open(set, kind) -> { pull: [{id, foil, gild, isNew}], coins, gems, grand }  (kind 'grand': a grand pack for gems; grand:
   grand packs opened today)      reroll(i) -> the same as load()
   sell(cards) -> { sold, got, gems, own }   forge(id) -> { id, gems }   buy(item) -> { grant, gems, power }
   trades() -> { ready, why, incoming, outgoing, past, ... }   spares(name) -> { name, ready, spares }
   offer(to, give, get), accept(id), decline(id), cancel(id) -> trades() (accept also { own, got, gave })
   Errors come back as an Error with a plain message (and .status). */
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const DAY_MS = 86400000;
// The test page's pretend trading partner: her library is 30 packs, the same every time.
function pythiaOwn(s) {
  if (s.pythia) return s.pythia;
  let a = 7; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const own = {};
  for (let i = 0; i < 30; i++) for (const p of rollPack(i % 2 ? 'bc1' : 'oh1', rnd)) { const o = own[p.id] || (own[p.id] = { n: 0, f: 0 }); o.n++; if (p.gild) (o.g = o.g || []).push(900 + i); else if (p.foil) o.f++; }
  return (s.pythia = own);
}
function localPower(s, now = Date.now()) {
  const used = {};
  for (const [id, P] of Object.entries(POWERUP)) {
    const since = P.per === 'week' ? now - ((new Date(now).getUTCDay() + 6) % 7) * DAY_MS - now % DAY_MS : now - now % DAY_MS;
    used[id] = { n: (s.power[id] || []).filter(t => t >= since).length, reset: (P.per === 'week' ? since + 7 * DAY_MS : since + DAY_MS) - now };
  }
  return { used, waiting: {} };
}
function localGrands(s, now = Date.now()) { return (s.grands || []).filter(t => t >= now - now % DAY_MS).length; }
const LocalBank = {
  async load() {
    const s = G.save;
    return { local: true, coins: s.coins, gems: s.gems, own: s.own, gilt: Object.assign({}, s.serial), ach: [], daily: { list: [] }, weekly: { list: [] }, guest: false, welcome: 0, caught: [], power: localPower(s), trades: 0, grand: localGrands(s) };
  },
  async sell(cards) {      // spares, or with all: true every copy (the last one leaves the Library); gilded ones by number
    const s = G.save, own = s.own, gl = cards.filter(x => x.gild > 0), rest = cards.filter(x => !(x.gild > 0)); let got = 0, sold = 0;
    const gone = () => fail('Those spares aren’t there any more. One of every card stays unless you sell your last one.', 409);
    for (const x of rest) { const o = own[x.id], g = gOf(o).length, sp = !o ? { plain: 0, foil: 0 } : x.all ? { plain: o.n - o.f - g, foil: o.f } : spareOf(o.n, o.f, g); if (!o || x.plain > sp.plain || x.foil > sp.foil) throw gone(); }
    for (const x of gl) { const o = own[x.id]; if (!o || !gOf(o).includes(x.gild) || (!x.all && spareOf(o.n, o.f, gOf(o).length).gild < gl.filter(y => y.id === x.id).length)) throw gone(); }
    for (const x of rest) { const o = own[x.id]; o.n -= x.plain + x.foil; o.f -= x.foil; got += SELL[CARD[x.id].r] * (x.plain + x.foil * FOIL_SELL); sold += x.plain + x.foil; }
    for (const x of gl) { const o = own[x.id]; o.g = gOf(o).filter(n => n !== x.gild); o.n--; got += SELL[CARD[x.id].r] * GILD_SELL; sold++; }
    const out = Object.fromEntries(cards.map(x => { const o = own[x.id]; return [x.id, gOf(o).length ? [o.n, o.f, o.g] : [o.n, o.f]]; }));
    for (const x of cards) if (own[x.id].n <= 0) delete own[x.id];
    s.gems += got; storeSave(s);
    return { sold, got, gems: s.gems, own: out };
  },
  async forge(id) {
    const s = G.save, c = CARD[id], price = FORGE[c.r];
    if (s.own[id] && s.own[id].n > 0) throw fail('You have that card already. The forge only makes cards you’re missing.', 409);
    if (s.gems < price) throw fail(`Forging a ${c.name} takes ${price} gems. You have ${s.gems}.`, 402);
    s.gems -= price; s.own[id] = { n: 1, f: 0, t: Date.now() }; storeSave(s);
    return { id, gems: s.gems };
  },
  async buy(item) {
    const s = G.save, P = POWERUP[item], pw = localPower(s);
    if (pw.used[item].n >= P.limit) throw fail(`That’s all the ${P.name} you can have ${P.per === 'week' ? 'this week' : 'today'}.`, 429);
    if (s.gems < P.gems) throw fail(`${P.name} is ${P.gems} gems. You have ${s.gems}.`, 402);
    s.gems -= P.gems; (s.power[item] = s.power[item] || []).push(Date.now()); storeSave(s);
    return { grant: { id: 'local', item, game: item.slice(0, 2) }, gems: s.gems, power: localPower(s) };
  },
  async trades() {
    const s = G.save, list = s.trades.slice(-12).reverse();
    return { me: 'you', ready: true, local: true, today: 0, rules: TRADE, expires: TRADE.days * DAY_MS, incoming: [], outgoing: list.filter(t => t.status === 'open'), past: list.filter(t => t.status !== 'open') };
  },
  async spares(name) {
    if (name.trim().toLowerCase() !== 'pythia') throw fail('On this test page the only other player is Pythia. Type her name.', 404);
    const own = pythiaOwn(G.save);
    return { name: 'pythia', ready: true, spares: Object.entries(own).map(([id, o]) => { const g = gOf(o), sp = spareOf(o.n, o.f, g.length); return { id, plain: sp.plain, foil: sp.foil, gild: g.slice(g.length - sp.gild) }; })
      .filter(x => x.plain + x.foil + x.gild.length > 0) };
  },
  async offer(to, give, get) {
    const s = G.save, them = pythiaOwn(s), has = (own, list) => { const t = {}; for (const c of list) { const k = c.id + (c.gild ? '#' : c.foil ? '*' : ''); t[k] = (t[k] || 0) + 1; }
      return list.every(c => !c.gild || gOf(own[c.id]).includes(c.gild)) && Object.entries(t).every(([k, n]) => { const id = k.replace(/[*#]$/, ''), o = own[id], sp = spareOf(o ? o.n : 0, o ? o.f : 0, gOf(o).length); return n <= (k.endsWith('#') ? sp.gild : k.endsWith('*') ? sp.foil : sp.plain); }); };
    if (!tradeFair(tradeValue(give), tradeValue(get))) throw fail('That trade is too one-sided. Make the two sides closer in value.');
    if (!has(s.own, give)) throw fail('You can only trade spares: one of every card stays in your Library.', 409);
    if (!has(them, get)) throw fail('pythia doesn’t have those spares.', 409);
    const t = { id: 'l' + Date.now(), from: 'you', to: 'pythia', give, get, status: 'open', at: Date.now() };
    s.trades.push(t); storeSave(s);
    // she thinks about it for a moment, then takes any fair trade
    setTimeout(() => {
      if (t.status !== 'open') return;
      const move = (from, to, list) => { for (const c of list) {
        const o = from[c.id]; o.n--; if (c.gild) o.g = gOf(o).filter(n => n !== c.gild); else if (c.foil) o.f--;
        const q = to[c.id] || (to[c.id] = { n: 0, f: 0, t: Date.now() }); q.n++; if (c.gild) (q.g = q.g || []).push(c.gild); else if (c.foil) q.f++;
      } };
      move(s.own, them, give); move(them, s.own, get); t.status = 'done'; t.done = Date.now(); storeSave(s);
      if (typeof tradeSettled === 'function') tradeSettled(t);
    }, 1800);
    return this.trades();
  },
  async accept() { throw fail('That offer isn’t open any more.', 409); },
  async decline() { throw fail('That offer isn’t open any more.', 409); },
  async cancel(id) { const t = G.save.trades.find(x => x.id === id && x.status === 'open'); if (!t) throw fail('That offer isn’t open any more.', 409); t.status = 'cancelled'; storeSave(G.save); return this.trades(); },
  async open(set, kind) {
    const s = G.save, grand = kind === 'grand';
    if (grand && localGrands(s) >= GRAND.perDay) throw fail(`That’s ${GRAND.perDay} grand packs today, the most there can be. More tomorrow.`, 429);
    if (grand && s.gems < GRAND.gems) throw fail(`A grand pack is ${GRAND.gems} gems. You have ${s.gems}.`, 402);
    if (!grand && s.coins < PACK_PRICE) throw Object.assign(new Error(`You need ${PACK_PRICE} coins to open a pack.`), { status: 402 });
    // add #divine, #mythic or #epic to the address to see the big reveals, or #gilded for a gilded card third
    const force = { '#divine': 'D', '#mythic': 'M', '#epic': 'E' }[location.hash] || null;
    const pull = grand ? rollPack(set, Math.random, force, GRAND.slots, GRAND) : rollPack(set, Math.random, force), t = Date.now(), seen = new Set(), gilt = {};
    if (location.hash === '#gilded') Object.assign(pull[2], { gild: true, foil: false });
    for (const p of pull) {
      p.isNew = !s.own[p.id] && !seen.has(p.id); seen.add(p.id);
      const o = s.own[p.id] || (s.own[p.id] = { n: 0, f: 0, t });
      o.n++;
      if (p.gild) { s.serial = s.serial || {}; p.gild = gilt[p.id] = s.serial[p.id] = (s.serial[p.id] || 0) + 1; (o.g = o.g || []).push(p.gild); }   // numbered on this page only
      else { p.gild = 0; if (p.foil) o.f++; }
      const rank = id => (CARD[id] ? RAR[CARD[id].r].rank : -1);
      if (rank(p.id) > rank(s.best)) s.best = p.id;
    }
    if (grand) { s.gems -= GRAND.gems; (s.grands = (s.grands || []).slice(-20)).push(t); } else s.coins -= PACK_PRICE;
    s.packs++; storeSave(s);
    return { pull, coins: s.coins, gems: s.gems, grand: localGrands(s), gilt };
  },
  async reroll() { return this.load(); },
};
const ServerBank = {
  // the game's own sign-in: Olympus Hunt keeps the token as it is, Brick & Coin inside a little JSON object
  token() { try { const v = localStorage.getItem(CFG.token); return CFG.tokenJson ? (JSON.parse(v || 'null') || {}).token || null : v; } catch (e) { return null; } },
  async call(method, path, body) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 9000), tk = this.token();
    try {
      const res = await fetch(CFG.api + path, { method, signal: ctrl.signal, cache: 'no-store',
        headers: Object.assign({ 'Content-Type': 'application/json' }, tk ? { Authorization: 'Bearer ' + tk } : {}),
        body: body === undefined ? undefined : JSON.stringify(body) });
      let d = null; try { d = await res.json(); } catch (e) {}
      if (!res.ok) throw Object.assign(new Error((d && d.error) || `The server said no (${res.status}).`), { status: res.status, data: d });
      return d;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('The server took too long. Check your connection.');
      if (e instanceof TypeError) throw new Error('Can’t reach the server. Check your connection.');
      throw e;
    } finally { clearTimeout(timer); }
  },
  guest() { return { guest: true, coins: 0, gems: 0, own: {}, ach: [], daily: { list: [] }, weekly: { list: [] }, welcome: 0, caught: [] }; },
  shape(d) { const own = {}; for (const [id, v] of Object.entries(d.own || {})) own[id] = { n: v[0], f: v[1], g: v[2] || [] }; return Object.assign({}, d, { own, guest: false }); },
  async load(game = CFG.game) {
    if (!this.token()) return this.guest();
    try { return this.shape(await this.call('GET', `/me?game=${game}`)); }
    catch (e) { if (e.status === 401) return this.guest(); throw e; }
  },
  async open(set, kind) { return this.call('POST', `/open?game=${CFG.game}`, kind === 'grand' ? { set, kind } : { set }); },
  async reroll(i) { return this.shape(await this.call('POST', `/reroll?game=${CFG.game}`, { i })); },
  async sell(cards) { return this.call('POST', `/sell?game=${CFG.game}`, { cards }); },
  async forge(id) { return this.call('POST', `/forge?game=${CFG.game}`, { id }); },
  async buy(item) { return this.call('POST', `/buy?game=${CFG.game}`, { item }); },
  async trades() { return this.call('GET', `/trades?game=${CFG.game}`); },
  async spares(name) { return this.call('GET', `/trades/spares?game=${CFG.game}&name=${encodeURIComponent(name.trim().toLowerCase())}`); },
  async offer(to, give, get) { return this.call('POST', `/trades/offer?game=${CFG.game}`, { to, give, get }); },
  async accept(id) { return this.call('POST', `/trades/accept?game=${CFG.game}`, { id }); },
  async decline(id) { return this.call('POST', `/trades/decline?game=${CFG.game}`, { id }); },
  async cancel(id) { return this.call('POST', `/trades/cancel?game=${CFG.game}`, { id }); },
};
const Bank = CFG.api ? ServerBank : LocalBank;
function ownedCount(own = G.own, set = null) { return (set ? SETS[set].base : BASE_CARDS).filter(c => own[c.id]).length; }
const progText = (n = ownedCount()) => `${n}/${BASE_CARDS.length}`;
// what the bank says a card list now holds ({id: [n, foil, gilded numbers]}), into G.own
function ownIn(list) { for (const [id, v] of Object.entries(list || {})) { if (v[0] > 0) G.own[id] = Object.assign(G.own[id] || {}, { n: v[0], f: v[1], g: v[2] || [] }); else delete G.own[id]; } }
const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
