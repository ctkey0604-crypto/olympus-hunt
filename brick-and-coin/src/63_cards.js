/* ============================================================================
   TRADING CARDS (v0.52, olympus-cards/PLAN.md) — one card collection for both Inspirapixel games, on the same account.
   The Trading Cards page (public/cards.html, built from olympus-cards/) opens over the game in a frame on this site, so it
   uses this game's sign-in. This server passes the card calls on to Olympus Hunt's, which keeps everyone's cards and
   coins (server/index.js, cardsPass). Coins a save earns come back with the save (d.awards) and show as a toast.
   The start menu has a Trading Cards button, and the game's Menu a Trading Cards tab next to Community.
   ========================================================================== */
const TCB = { open: false, frame: null, peek: null, peekAt: 0 };
const cardsOn = () => !!NET_API;
// The start menu's line under the button: packs ready, coins, or a welcome gift
function cardsLine() {
  const p = TCB.peek, n = p ? Math.floor(p.coins / 100) : 0;
  if (!NET.token) return 'Collect 120 cards from both games · log in to earn coins';
  if (!p) return 'Collect cards from Millbrook and Olympus';
  if (p.gift) return `A welcome gift of ${p.gift} coins is waiting for you`;
  return n ? `${n} pack${n > 1 ? 's' : ''} ready to open · ${p.coins.toLocaleString('en-US')} coins` : `${p.coins.toLocaleString('en-US')} coins · a pack is 100`;
}
// asked at most every 30 s, while the start menu shows
function cardsPeek() {
  if (!cardsOn() || !NET.token || Date.now() - TCB.peekAt < 30000) return;
  TCB.peekAt = Date.now();
  netCall('/cards/peek').then(d => { TCB.peek = d; if (!running && UI.tpage === 'home' && !TCB.open) renderTitle(); }).catch(() => {});
}
function cardsOpen(hash = '') {
  if (TCB.open || !cardsOn()) return;
  sfx('tap'); TCB.open = true;
  const f = document.createElement('iframe'), layer = document.getElementById('cardsLayer');
  f.src = `/cards?sound=${AUD.set.sfxOn ? 1 : 0}${hash}`; f.title = 'Trading Cards'; f.allow = 'autoplay';
  f.addEventListener('load', () => { try { f.contentWindow.focus(); } catch (e) {} });
  layer.appendChild(f); layer.hidden = false; TCB.frame = f;
}
function cardsClose() {
  if (!TCB.open) return;
  TCB.open = false; const layer = document.getElementById('cardsLayer'); layer.hidden = true;
  if (TCB.frame) TCB.frame.remove(); TCB.frame = null;
  TCB.peekAt = 0; if (!running) { cardsPeek(); renderTitle(); }
}
// The page says when it's done, and the coins it has now (it's on this site: anything else is ignored).
addEventListener('message', ev => {
  if (ev.origin !== location.origin || !TCB.frame || ev.source !== TCB.frame.contentWindow) return;
  const d = ev.data || {};
  if (d.tc === 'close') cardsClose();
  else if (d.tc === 'coins' && typeof d.coins === 'number') TCB.peek = Object.assign(TCB.peek || {}, { coins: d.coins, gift: 0 });
});
// What a save just earned: [{coins, why}], a toast each with the coin sound
function cardsAwards(list) {
  const a = (Array.isArray(list) ? list : []).filter(x => x && x.coins > 0 && typeof x.why === 'string'); if (!a.length) return;
  if (TCB.peek) TCB.peek.coins = (TCB.peek.coins || 0) + a.reduce((n, x) => n + x.coins, 0);
  a.forEach((x, i) => setTimeout(() => { if (LOG.onToast) LOG.onToast(`+${x.coins.toLocaleString('en-US')} Trading Cards coins · ${x.why}`, 'big', 'coins'); }, i * 900));
}
