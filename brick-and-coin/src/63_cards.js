/* ============================================================================
   TRADING CARDS (v0.52, olympus-cards/PLAN.md) — one card collection for both Inspirapixel games, on the same account.
   The Trading Cards page (public/cards.html, built from olympus-cards/) opens over the game in a frame on this site, so it
   uses this game's sign-in. This server passes the card calls on to Olympus Hunt's, which keeps everyone's cards and
   coins (server/index.js, cardsPass). Coins a save earns come back with the save (d.awards) and show as a toast.
   The start menu has a Trading Cards button, and the game's Menu a Trading Cards tab next to Community.
   ========================================================================== */
const TCB = { open: false, frame: null, peek: null, peekAt: 0 };
const cardsOn = () => CARDS_OPEN && !!NET_API;   // CARDS_OPEN: 10_data.js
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
  TCB.peekAt = 0; TCB.grantDue = true; if (!running) { cardsPeek(); renderTitle(); }
}
// The page says when it's done, and the coins it has now (it's on this site: anything else is ignored).
addEventListener('message', ev => {
  if (ev.origin !== location.origin || !TCB.frame || ev.source !== TCB.frame.contentWindow) return;
  const d = ev.data || {};
  if (d.tc === 'close') cardsClose();
  else if (d.tc === 'grant' && d.game === 'bc') TCB.grantDue = true;     // a power-up was bought: it arrives once the page closes
  else if (d.tc === 'coins' && typeof d.coins === 'number') TCB.peek = Object.assign(TCB.peek || {}, { coins: d.coins, gift: 0 });
});
// What a save just earned: [{coins, why}], a toast each with the coin sound
function cardsAwards(list) {
  if (!cardsOn()) return;
  const a = (Array.isArray(list) ? list : []).filter(x => x && x.coins > 0 && typeof x.why === 'string'); if (!a.length) return;
  if (TCB.peek) TCB.peek.coins = (TCB.peek.coins || 0) + a.reduce((n, x) => n + x.coins, 0);
  a.forEach((x, i) => setTimeout(() => { if (LOG.onToast) LOG.onToast(`+${x.coins.toLocaleString('en-US')} Trading Cards coins · ${x.why}`, 'big', 'coins'); }, i * 900));
}

/* ---- power-ups bought with gems (v0.52, Trading Cards step 4) ----
   The card bank keeps a grant for each power-up bought for Brick & Coin (on either game's Trading Cards page). The game
   asks for them while it's running, applies each to the save, keeps its id in the save (ROOT.cardGrants) so it can never
   apply twice, saves, and tells the bank it's done. One that can't apply yet waits: New orders while the board is full or
   before Level 2, Overtime while one is already set. None of them give cash or shares, or touch the market. */
TCB.grantDue = true; TCB.grantAt = 0; TCB.grantBusy = false;
async function cardsGrants() {
  if (!NET_API || !NET.token || !running || !ROOT || TCB.open || TCB.grantBusy) return;
  TCB.grantDue = false; TCB.grantBusy = true; TCB.grantAt = Date.now();
  try {
    const r = await netCall('/cards/grants?game=bc'), list = r && Array.isArray(r.grants) ? r.grants : [];
    if (!list.length || !ROOT) return;
    if (!Array.isArray(ROOT.cardGrants)) ROOT.cardGrants = [];             // (a company started this session never went through adopt())
    const done = [], said = [];
    for (const g of list) {
      if (ROOT.cardGrants.includes(g.id)) { done.push(g.id); continue; }   // applied before, but the bank never heard
      const msg = cardsApply(g.item); if (!msg) continue;                  // can't apply yet: it waits for next time
      ROOT.cardGrants.push(g.id); done.push(g.id); said.push(msg);
    }
    if (!done.length) return;
    ROOT.cardGrants = ROOT.cardGrants.slice(-100);
    saveLocal(); netSaveNow();
    said.forEach((m, i) => setTimeout(() => { if (LOG.onToast) LOG.onToast(m, 'big', 'coins'); }, i * 1200));
    netCall('/cards/grants/done', { ids: done }).catch(() => {});
  } catch (e) {} finally { TCB.grantBusy = false; }
}
function cardsApply(item) {
  if (item === 'bc_rush' || item === 'bc_golden') {
    const add = item === 'bc_rush' ? 600 : 3600; ROOT.rush = Math.min(4 * 3600, (ROOT.rush || 0) + add);
    return `${item === 'bc_rush' ? 'Rush' : 'Golden Hour'}: your buildings run twice as fast for ${Math.round(ROOT.rush / 60)} minutes of play`;
  }
  if (item === 'bc_orders') { const n = ordersFillNow(); return n ? `New orders: ${n} more on the board` : null; }
  if (item === 'bc_overtime') { if (ROOT.overtime) return null; ROOT.overtime = 1; return 'Overtime: next time you close the game, your companies earn for up to 4 hours'; }
  return null;
}
setInterval(() => { if (TCB.grantDue || (cardsOn() && Date.now() - TCB.grantAt > 120000)) cardsGrants(); }, 3000);   // (switched off: asked once a visit, for power-ups bought before)
