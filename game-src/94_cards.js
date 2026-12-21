/* ============================== TRADING CARDS ============================== */
// The Trading Cards menu is its own page (public/cards.html, served as /cards; built from olympus-cards/), opened over the game in a frame
// on the same site, so it shares the player's sign-in and the game keeps its place underneath. Only on olympushunt.com
// (Store.api: the card bank is this site's server); on other builds the Brick & Coin banner stays.
// Coins come from the server with each save it takes (res.awards in Store.push): a toast with a chime, held during a hunt
// and shown on the results screen instead, so it never covers a fight.
const TC = { open: false, frame: null, peek: null, held: [], res: [], toasts: [], toastOn: false, toastT: 0 };
const TC_COIN = '<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path fill="#140d0b" d="M3 0h3v1H3zM1 1h2v1H1zM6 1h2v1H6zM0 3h1v3H0zM8 3h1v3H8zM1 2h1v1H1zM7 2h1v1H7zM1 6h1v1H1zM7 6h1v1H7zM1 7h2v1H1zM6 7h2v1H6zM3 8h3v1H3z"/><path fill="#ebc152" d="M3 1h3v1H3zM2 2h5v5H2zM1 3h1v3H1zM7 3h1v3H7zM3 7h3v1H3z"/><path fill="#fff2b8" d="M3 2h1v1H3zM2 3h1v2H2z"/><path fill="#8f6c1c" d="M4 3h1v3H4zM6 5h1v1H6zM5 6h1v1H5z"/></svg>';
// Dec 2026: Trading Cards are switched off for now (Connor: "remove the cards from both games for now"). While this is false
// there's no button, no Trading Cards banner (Brick & Coin's is back) and no coin toasts. Set it to true to bring them back.
// Nobody's cards, coins or gems are touched: they stay in the card bank. Power-ups already paid for still arrive (cardsGrants).
const CARDS_OPEN = false;
const cardsOn = () => CARDS_OPEN && !!Store.api;

// The title screen: the button (with a dot when there's something new) and the banner (packs ready, or coins).
async function cardsTitle() {
  await Store.ready;
  const on = cardsOn();
  $('btnCards').hidden = !on; $('adCards').hidden = !on; $('adBrick').hidden = on;
  if (!on) return;
  if (!q && TC.held.length) { const a = TC.held; TC.held = []; coinToasts(a); }
  TC.peek = null;
  if (Store.user) try { TC.peek = await Store.call('GET', 'cards/peek'); } catch (e) {}
  cardsBanner();
}
function cardsBanner() {
  const p = TC.peek, n = p ? Math.floor(p.coins / 100) : 0;
  $('adCards').querySelector('small').textContent = !Store.user ? 'Collect all 60 cards of Olympus · log in to earn coins'
    : !p ? 'Collect all 60 cards of Olympus'
    : p.gift ? `A welcome gift of ${p.gift} coins is waiting for you`
    : n ? `${n} pack${n > 1 ? 's' : ''} ready to open · ${fmtMoney(p.coins)} coins`
    : `${fmtMoney(p.coins)} coins · a pack is 100`;
  $('cardsDot').hidden = !(p && p.dot);
}

// Open the Trading Cards page over the game. hash: '#achievements' or '#library' to start on that tab.
function cardsOpen(hash = '') {
  if (TC.open || !cardsOn()) return;
  Sound.init(); Sound.play('click');
  TC.open = true; Music.duck(true);
  const f = document.createElement('iframe');
  f.src = `/cards?sound=${Settings.data.sound ? 1 : 0}${hash}`; f.title = 'Trading Cards'; f.allow = 'autoplay';
  f.addEventListener('load', () => { try { f.contentWindow.focus(); } catch (e) {} });
  $('cardsLayer').appendChild(f); $('cardsLayer').hidden = false; TC.frame = f;
}
function cardsClose() {
  if (!TC.open) return;
  TC.open = false; Music.duck(!!G.paused);
  $('cardsLayer').hidden = true; if (TC.frame) TC.frame.remove(); TC.frame = null; TC.grantDue = true;
  if (!$('scrTitle').hidden) { cardsTitle(); $('btnCards').focus({ preventScroll: true }); }
}
// The page says when it's done, and how many coins there are now (it's on this site: anything else is ignored).
addEventListener('message', ev => {
  if (ev.origin !== location.origin || !TC.frame || ev.source !== TC.frame.contentWindow) return;
  const d = ev.data || {};
  if (d.tc === 'close') cardsClose();
  else if (d.tc === 'grant' && d.game === 'oh') TC.grantDue = true;           // a power-up was bought: it arrives once the page closes
  else if (d.tc === 'coins' && typeof d.coins === 'number') { TC.peek = Object.assign(TC.peek || {}, { coins: d.coins, gift: 0 }); cardsBanner(); }
});
$('btnCards').onclick = () => cardsOpen();
$('adCards').onclick = ev => { ev.preventDefault(); cardsOpen(); };

/* ---- coins from the server ---- */
// Called by Store.push with what a save just paid: [{coins, why}].
function cardsAwards(list) {
  if (!cardsOn()) return;
  const a = (Array.isArray(list) ? list : []).filter(x => x && x.coins > 0 && typeof x.why === 'string'); if (!a.length) return;
  if (TC.peek) { TC.peek.coins = (TC.peek.coins || 0) + a.reduce((n, x) => n + x.coins, 0); TC.peek.dot = true; cardsBanner(); }
  if (q) { TC.held.push(...a); return; }                       // mid-hunt: they wait for the results
  if (G.mode === 'results') { resCoins(a); return; }
  coinToasts(a);
}
// The results screen: "Coins earned", with any that came in during the hunt. finishQuest calls this as it shows it.
function resCoinsReset() {
  TC.res = []; $('resCoins').hidden = true; $('resCoins').innerHTML = '';
  if (TC.held.length) { const a = TC.held; TC.held = []; resCoins(a); }
}
function resCoins(a) {
  TC.res = TC.res.concat(a);
  const total = TC.res.reduce((n, x) => n + x.coins, 0), box = $('resCoins');
  box.innerHTML = `<div class="rc-head"><span>Coins earned</span><b>+${fmtMoney(total)}</b></div>`
    + TC.res.map(x => `<div class="rc-row"><span>${esc(x.why)}</span><b>+${fmtMoney(x.coins)}</b></div>`).join('')
    + `<button class="btn ghost small" type="button" data-cards="#achievements">See them in Trading Cards</button>`;
  box.hidden = false; Sound.play('coin');
}
// Anywhere else (the village, the title): one toast at a time. Tapping one opens Achievements.
function coinToasts(a) { TC.toasts.push(...a); if (!TC.toastOn) coinToastNext(); }
function coinToastNext() {
  const t = $('coinToast');
  if (q) { TC.held.push(...TC.toasts); TC.toasts = []; }             // a hunt began: the rest wait for its results
  const x = TC.toasts.shift(); TC.cur = x || null;
  if (!x) { TC.toastOn = false; t.classList.remove('on'); setTimeout(() => { if (!TC.toastOn) t.hidden = true; }, 350); return; }
  TC.toastOn = true;
  t.innerHTML = `${TC_COIN}<span><b>+${fmtMoney(x.coins)} coins</b> · ${esc(x.why)}</span>`;
  t.hidden = false; void t.offsetWidth; t.classList.add('on'); Sound.play('coin');
  clearTimeout(TC.toastT); TC.toastT = setTimeout(() => { t.classList.remove('on'); setTimeout(coinToastNext, 380); }, 3200);
}
setInterval(() => {                                               // a hunt starting under a toast takes it off the screen
  if (!q || !TC.toastOn) return;
  clearTimeout(TC.toastT); if (TC.cur) TC.held.push(TC.cur); TC.held.push(...TC.toasts); TC.toasts = []; TC.cur = null;
  TC.toastOn = false; $('coinToast').classList.remove('on'); $('coinToast').hidden = true;
}, 250);
$('coinToast').onclick = () => { clearTimeout(TC.toastT); TC.toasts = []; TC.toastOn = false; $('coinToast').classList.remove('on'); $('coinToast').hidden = true; cardsOpen('#achievements'); };
document.addEventListener('click', ev => { const b = ev.target.closest('[data-cards]'); if (b) cardsOpen(b.dataset.cards); });

/* ---- power-ups bought with gems (Trading Cards step 4) ----
   The card bank keeps a grant for every power-up bought for Olympus Hunt. The game asks for them when it's safe (in
   town, not in a hunt, with a save loaded), applies each to the save, keeps the grant's id in the save (s.cardGrants) so
   it can never apply twice, saves, and tells the bank they're done. One that can't apply yet waits: a blessing while one
   is already on you, a crate before you've cleared a hunt on your rank, potions when the bag is full. */
let grantBusy = false, grantAt = 0;
async function cardsGrants() {
  if (!Store.api || !Store.user || !G.save || q || grantBusy || TC.open || !(G.mode === 'village' || G.mode === 'panel')) return;
  TC.grantDue = false; grantBusy = true; grantAt = Date.now();
  try {
    const r = await Store.call('GET', 'cards/grants?game=oh'), list = r && Array.isArray(r.grants) ? r.grants : [];
    if (!list.length || !G.save || q) return;
    const s = G.save, done = [], said = [];
    if (!Array.isArray(s.cardGrants)) s.cardGrants = [];
    for (const g of list) {
      if (s.cardGrants.includes(g.id)) { done.push(g.id); continue; }   // applied before, but the bank never heard
      const msg = applyGrant(s, g.item); if (!msg) continue;           // can't apply yet: it waits for next time
      s.cardGrants.push(g.id); done.push(g.id); said.push(msg);
    }
    if (!done.length) return;
    s.cardGrants = s.cardGrants.slice(-100);
    persist(true);
    if (G.mode === 'panel') renderHub();
    said.forEach((m, i) => setTimeout(() => { toast(m, 3400); Sound.play('blessing'); }, i * 1600));
    Store.call('POST', 'cards/grants/done', { ids: done }).catch(() => {});
  } catch (e) {} finally { grantBusy = false; }
}
// Drachmae worth about one hunt's pay on your rank: the best plain (not a god's) hunt you've cleared there.
function grantPurse(s) {
  const pays = QUESTS.filter(qd => s.cleared[qd.id] && qd.rank === s.rank && !qd.boss && !qd.north && !qd.endless).map(qd => qd.reward);
  return Math.round((pays.length ? Math.max(...pays) : huntPay(RANKS[s.rank].off + 1)) / 10) * 10;
}
// Five parts from hunts you've cleared on your rank, the common ones more often (as hunting gives them).
function grantCrate(s) {
  const ids = [...new Set(QUESTS.filter(qd => s.cleared[qd.id] && qd.rank === s.rank && !qd.north).flatMap(questParts))].filter(id => partItem(id) && !partItem(id).trophy);
  if (!ids.length) return null;
  const w = ids.map(id => [0, 6, 4, 2, 1][partItem(id).rarity || 1] || 1), tot = w.reduce((a, b) => a + b, 0), got = {};
  for (let i = 0; i < 5; i++) { let x = Math.random() * tot, k = 0; while ((x -= w[k]) > 0) k++; got[ids[k]] = (got[ids[k]] || 0) + 1; }
  for (const [id, n] of Object.entries(got)) s.inv[id] = (s.inv[id] || 0) + n;
  return Object.entries(got).map(([id, n]) => `${n > 1 ? n + ' ' : ''}${partItem(id).name}`).join(', ');
}
function applyGrant(s, item) {
  if (item === 'oh_potions') {
    let n = 0; for (const id of Object.keys(POTIONS)) if ((s.potions[id] || 0) < POTION_MAX) { s.potions[id] = (s.potions[id] || 0) + 1; n++; }
    return n ? 'Power-up: a potion bundle is in your bag' : null;
  }
  if (item === 'oh_purse') { const pay = grantPurse(s); s.money += pay; return `Power-up: a purse of ${fmtMoney(pay)} drachmae`; }
  if (item === 'oh_crate') { const got = grantCrate(s); return got ? `Power-up: a material crate (${got})` : null; }
  if (item === 'oh_blessing') { if (s.blessing) return null; s.blessing = true; s.blessGod = 'hestia'; return 'Power-up: Hestia will get you back up once in your next hunt'; }
  if (item === 'oh_favour') { s.favour = Math.min(50, (s.favour || 0) + 5); return 'Power-up: Titan’s Favour: double parts from your next 5 hunts won'; }
  return null;
}
setInterval(() => { if (TC.grantDue || (cardsOn() && Date.now() - grantAt > 120000)) cardsGrants(); }, 3000);   // (switched off: asked once a visit, for power-ups bought before)
