/* ============================== THE BANK ==================================
   Where the coins and cards live. The card list and odds are in shared/cards_data.js (joined in before this file).
   - In a game (TC_CFG set by build.py): the game's own server. It rolls every pack and keeps the library; this page only
     shows what it's told. The player's sign-in is the game's (same site, same browser).
   - Standalone (olympus-cards/public/index.html, for quick tests): a pretend bank kept in this browser, with test coins.
   ========================================================================== */
const VERSION = '0.4';
const CFG = Object.assign({ game: null, gameName: '', api: null, token: null, tokenJson: false, home: null, sets: ['oh1', 'bc1'] }, typeof TC_CFG === 'object' ? TC_CFG : {});
const SET = CFG.sets[0];                 // the pack first on show (this game's own)
const CARDS = CFG.sets.flatMap(id => SETS[id].cards);   // every card in every set this page shows
const setCards = set => SETS[set].cards;
const GAME_INFO = { oh: { name: 'Olympus Hunt', url: 'https://olympushunt.com' }, bc: { name: 'Brick & Coin', url: 'https://brickncoin.com' } };
const EMBED = window.parent !== window && !!CFG.game;  // opened inside the game (an overlay); not the test page in a viewer's frame
const SAVE_KEY = 'oh-cards-v1';          // the standalone library, and the sound setting (kept as it was in v0.2)

/* ---- this browser's own bits: the sound setting, and the standalone library ---- */
function blankSave() { return { v: 1, own: {}, packs: 0, mute: false, best: null, coins: 100000 }; }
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
   load() -> { coins, gems, own: {id: {n, f}}, ach, daily, weekly, guest, welcome, caught }
   open(set) -> { pull: [{id, foil, isNew}], coins }      reroll(i) -> the same as load()
   Errors come back as an Error with a plain message (and .status). */
const LocalBank = {
  async load() {
    const s = G.save;
    return { local: true, coins: s.coins, gems: 0, own: s.own, ach: [], daily: { list: [] }, weekly: { list: [] }, guest: false, welcome: 0, caught: [] };
  },
  async open(set) {
    const s = G.save;
    if (s.coins < PACK_PRICE) throw Object.assign(new Error(`You need ${PACK_PRICE} coins to open a pack.`), { status: 402 });
    const force = { '#mythic': 'M', '#epic': 'E' }[location.hash] || null;   // add #mythic or #epic to the address to see the big reveals
    const pull = rollPack(set, Math.random, force), t = Date.now(), seen = new Set();
    for (const p of pull) {
      p.isNew = !s.own[p.id] && !seen.has(p.id); seen.add(p.id);
      const o = s.own[p.id] || (s.own[p.id] = { n: 0, f: 0, t });
      o.n++; if (p.foil) o.f++;
      const rank = id => (CARD[id] ? RAR[CARD[id].r].rank : -1);
      if (rank(p.id) > rank(s.best)) s.best = p.id;
    }
    s.coins -= PACK_PRICE; s.packs++; storeSave(s);
    return { pull, coins: s.coins };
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
  shape(d) { const own = {}; for (const [id, v] of Object.entries(d.own || {})) own[id] = { n: v[0], f: v[1] }; return Object.assign({}, d, { own, guest: false }); },
  async load(game = CFG.game) {
    if (!this.token()) return this.guest();
    try { return this.shape(await this.call('GET', `/me?game=${game}`)); }
    catch (e) { if (e.status === 401) return this.guest(); throw e; }
  },
  async open(set) { return this.call('POST', `/open?game=${CFG.game}`, { set }); },
  async reroll(i) { return this.shape(await this.call('POST', `/reroll?game=${CFG.game}`, { i })); },
};
const Bank = CFG.api ? ServerBank : LocalBank;
function ownedCount(own = G.own, set = null) { return (set ? setCards(set) : CARDS).filter(c => own[c.id]).length; }
const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
