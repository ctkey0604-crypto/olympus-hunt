/* ============================== TRADING CARDS ============================== */
// The Trading Cards menu is its own page (public/cards.html, served as /cards; built from olympus-cards/), opened over the game in a frame
// on the same site, so it shares the player's sign-in and the game keeps its place underneath. Only on olympushunt.com
// (Store.api: the card bank is this site's server); on other builds the Brick & Coin banner stays.
// Coins come from the server with each save it takes (res.awards in Store.push): a toast with a chime, held during a hunt
// and shown on the results screen instead, so it never covers a fight.
const TC = { open: false, frame: null, peek: null, held: [], res: [], toasts: [], toastOn: false, toastT: 0 };
const TC_COIN = '<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path fill="#140d0b" d="M3 0h3v1H3zM1 1h2v1H1zM6 1h2v1H6zM0 3h1v3H0zM8 3h1v3H8zM1 2h1v1H1zM7 2h1v1H7zM1 6h1v1H1zM7 6h1v1H7zM1 7h2v1H1zM6 7h2v1H6zM3 8h3v1H3z"/><path fill="#ebc152" d="M3 1h3v1H3zM2 2h5v5H2zM1 3h1v3H1zM7 3h1v3H7zM3 7h3v1H3z"/><path fill="#fff2b8" d="M3 2h1v1H3zM2 3h1v2H2z"/><path fill="#8f6c1c" d="M4 3h1v3H4zM6 5h1v1H6zM5 6h1v1H5z"/></svg>';
const cardsOn = () => !!Store.api;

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
  $('cardsLayer').hidden = true; if (TC.frame) TC.frame.remove(); TC.frame = null;
  if (!$('scrTitle').hidden) { cardsTitle(); $('btnCards').focus({ preventScroll: true }); }
}
// The page says when it's done, and how many coins there are now (it's on this site: anything else is ignored).
addEventListener('message', ev => {
  if (ev.origin !== location.origin || !TC.frame || ev.source !== TC.frame.contentWindow) return;
  const d = ev.data || {};
  if (d.tc === 'close') cardsClose();
  else if (d.tc === 'coins' && typeof d.coins === 'number') { TC.peek = Object.assign(TC.peek || {}, { coins: d.coins, gift: 0 }); cardsBanner(); }
});
$('btnCards').onclick = () => cardsOpen();
$('adCards').onclick = ev => { ev.preventDefault(); cardsOpen(); };

/* ---- coins from the server ---- */
// Called by Store.push with what a save just paid: [{coins, why}].
function cardsAwards(list) {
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
