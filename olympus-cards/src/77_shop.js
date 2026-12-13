/* ============================== THE SHOP ==================================
   Gems come from selling spare cards. They buy power-ups for either game, and forge cards you're missing. Every action
   that spends asks once more first ("tap again"), and every action has its own sound and a little movement: a sold card
   flies into the gem counter, the forge rings three times and shows you the new card, a power-up glows when it's bought.
   The numbers live in shared/cards_data.js (SELL, FORGE, POWERUPS); the bank (server) checks every one of them.
   ========================================================================== */
const SHOP = { tab: 'power', game: null, armed: null, armT: 0, busy: false };

/* ---- the power-ups' pictures: 12x12 pixel art, drawn 4x ---- */
const PU_PAL = { k: '#140d0b', c: '#c9a46b', R: '#d9493b', O: '#e9a030', T: '#57c2b0', w: '#fff6d8', B: '#8a5a34', b: '#b07a48', Y: '#ebc152', y: '#8f6c1c',
  W: '#c9904a', d: '#6b4a22', F: '#e86a2b', S: '#85735d', P: '#f0e4cc', p: '#b9a78b', M: '#f0ecd8', m: '#b9b0a0', G: '#5b9bd5' };
const PU_ART = {
  potion: ['............', '.cc..cc..cc.', '.kk..kk..kk.', '.kk..kk..kk.', 'kRRkkOOkkTTk', 'kwRkkwOkkwTk', 'kRRkkOOkkTTk', 'kRRkkOOkkTTk', 'kRRkkOOkkTTk', '.kk..kk..kk.', '............', '............'],
  purse:  ['....kkkk....', '...kYYYYk...', '....kkkk....', '...kBBBBk...', '..kBbBBBBk..', '.kBbBBBBBBk.', '.kBBYYYYBBk.', '.kBBYyyYBBk.', '.kBBYYYYBBk.', '.kBBBBBBBBk.', '..kkkkkkkk..', '............'],
  crate:  ['............', '.kkkkkkkkkk.', '.kWWWWWWWWk.', '.kdkkkkkkdk.', '.kWkWWWWkWk.', '.kWWkWWkWWk.', '.kWWWkkWWWk.', '.kWWkWWkWWk.', '.kWkWWWWkWk.', '.kdkkkkkkdk.', '.kkkkkkkkkk.', '............'],
  flame:  ['.....F......', '....FF......', '....FYF.....', '...FYYF..F..', '..FYYwYF.F..', '..FYwwYFFF..', '.FYYwwwYYF..', '.FYwwwwwYF..', '.FYYwwwYYF..', '..FYYYYYF...', '..kkkkkkkk..', '.kSSSSSSSSk.'],
  titan:  ['............', '............', '.k...k...k..', 'kYk.kYk.kYk.', 'kYYkYYYkYYk.', 'kYYYYYYYYYk.', 'kYRYYGYYRYk.', 'kYYYYYYYYYk.', 'kkkkkkkkkkk.', 'kyyyyyyyyyk.', 'kkkkkkkkkkk.', '............'],
  bolt:   ['......kkkk..', '.....kYYk...', '....kYYk....', '...kYYk.....', '..kYYYkkk...', '..kYYYYYYk..', '...kkkYYk...', '.....kYYk...', '....kYYk....', '...kYYk.....', '...kYk......', '...kk.......'],
  scroll: ['............', '.kkkkkkkkk..', 'kPPPPPPPPPk.', '.kPPPPPPPk..', '.kPppppPPk..', '.kPPPPPPPk..', '.kPpppPPPk..', '.kPPPPPPPk..', '.kPpppppPk..', '.kPPPPPPPk..', 'kPPPPPPPPPk.', '.kkkkkkkkk..'],
  moon:   ['....kkkk....', '..kkMMMk....', '.kMMMMk.....', '.kMMMk......', 'kMMMMk...k..', 'kMmMMk..kYk.', 'kMMMMk...k..', 'kMMMMMk.....', '.kMMmMMk..kk', '.kMMMMMMkkMk', '..kkMMMMMMk.', '....kkkkkk..'],
  sun:    ['.....OO.....', '.O...OO...O.', '..O......O..', '....kkkk....', '...kYYYYk...', 'OO.kYwwYk.OO', 'OO.kYwYYk.OO', '...kYYYYk...', '....kkkk....', '..O......O..', '.O...OO...O.', '.....OO.....'],
};
function puIcon(name) {
  const c = mkCanvas(56, 56), x = c.getContext('2d'), art = PU_ART[name] || PU_ART.crate;
  art.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { x.fillStyle = PU_PAL[ch]; x.fillRect(4 + i * 4, 4 + j * 4, 4, 4); } }));
  return c;
}

const gemSvg = () => document.querySelector('#gems .gem').outerHTML;
const gemTag = n => `<span class="gemtag">${Number(n).toLocaleString('en-US')}${gemSvg()}</span>`;
const fmtLeft = ms => { const h = Math.floor(ms / 3600000); return h >= 24 ? `${Math.ceil(ms / 86400000)} days` : h ? `${h}h` : `${Math.max(1, Math.ceil(ms / 60000))} min`; };

// "Tap again": the first tap on something that spends arms it; a second tap within a few seconds does it.
function armed(key) {
  if (SHOP.armed === key) { SHOP.armed = null; clearTimeout(SHOP.armT); return true; }
  SHOP.armed = key; clearTimeout(SHOP.armT); SFX.arm();
  SHOP.armT = setTimeout(() => { SHOP.armed = null; if (G.tab === 'shop') shopRender(); }, 3800);
  return false;
}
function refuse(text) { SFX.no(); note(text, 3600); }

// what of the library could be sold: a tile for plain spares and one for foil spares, per card
function spareTiles(set) {
  const out = [];
  for (const c of setCards(set)) {
    const o = G.own[c.id]; if (!o) continue;
    const g = gOf(o), sp = spareOf(o.n, o.f, g.length);
    for (const no of g.slice(g.length - sp.gild)) out.push({ id: c.id, foil: false, gild: no, n: 1, gems: SELL[c.r] * GILD_SELL });   // gilded: one tile each, never in Sell all
    if (sp.plain) out.push({ id: c.id, foil: false, n: sp.plain, gems: SELL[c.r] });
    if (sp.foil) out.push({ id: c.id, foil: true, n: sp.foil, gems: SELL[c.r] * FOIL_SELL });
  }
  return out;
}
// cards you have only one of (no spares left): that copy can be sold too, and then the card leaves the Library
// (Connor, 13 Dec 2026: "make sure you can sell your cards")
function lastTiles(set) {
  const out = [];
  for (const c of setCards(set)) {
    const o = G.own[c.id]; if (!o || o.n < 1) continue;
    const g = gOf(o), sp = spareOf(o.n, o.f, g.length); if (sp.plain + sp.foil + sp.gild) continue;
    if (o.n === g.length) out.push({ id: c.id, foil: false, gild: g[0], n: 1, gems: SELL[c.r] * GILD_SELL, last: true });   // only a gilded copy left
    else out.push({ id: c.id, foil: o.f > 0, n: 1, gems: SELL[c.r] * (o.f > 0 ? FOIL_SELL : 1), last: true });
  }
  return out;
}

function shopRender() {
  const box = $('shopBody'), gems = G.gems;
  const tiles = CFG.sets.flatMap(spareTiles), nSpare = tiles.filter(t => !t.gild).reduce((n, t) => n + t.n, 0), lasts = CFG.sets.flatMap(lastTiles);
  const seg = [['power', 'Power-ups'], ['sell', `Sell cards${nSpare ? ` <i>${nSpare}</i>` : ''}`], ['forge', 'Forge']]
    .map(([k, t]) => `<button type="button" data-shop="${k}" aria-pressed="${SHOP.tab === k}">${t}</button>`).join('');
  const head = `<div class="ach-head"><div><h2>Shop</h2><p>You have ${gemTag(gems)} · gems come from selling cards</p></div></div><div class="seg" role="group" aria-label="Shop">${seg}</div>`;
  if (G.guest) { box.innerHTML = head + `<div class="guest"><h3>Log in to use the shop</h3><p>Sell cards for gems, then spend them on power-ups in both games, or forge cards you’re missing. Log in to ${esc(CFG.gameName || 'the game')} with your Inspirapixel account.</p></div>`; return; }
  box.innerHTML = head + (SHOP.tab === 'sell' ? sellHtml(tiles, nSpare, lasts) : SHOP.tab === 'forge' ? forgeHtml() : powerHtml());
  if (SHOP.tab === 'power') for (const el of box.querySelectorAll('[data-icon]')) el.replaceWith(Object.assign(puIcon(el.dataset.icon), { className: '' }));
  for (const el of box.querySelectorAll('[data-card]')) {
    const id = el.dataset.card, cv = el.dataset.miss ? cardMissing(id) : cardFront(id, el.dataset.foil === '1', Number(el.dataset.gild) || 0);
    el.replaceWith(copyCv(cv));
  }
}

/* ---- power-ups ---- */
function powerHtml() {
  const game = SHOP.game || CFG.game || 'oh', P = G.power || { used: {}, waiting: {} }, info = GAME_INFO[game];
  const sw = `<div class="ach-switch" role="group" aria-label="Which game">${['oh', 'bc'].map(g => `<button type="button" data-pgame="${g}" aria-pressed="${g === game}">${GAME_INFO[g].name}</button>`).join('')}</div>`;
  const where = G.state && G.state.local ? 'On this test page they go nowhere: in the games they arrive the next time you play.'
    : game === CFG.game ? `A power-up you buy here arrives in ${info.name} in a moment.` : `A power-up you buy here waits in ${info.name} and arrives the next time you play it.`;
  const wait = (P.waiting || {})[game] || 0;
  return sw + `<p class="lead-p">${where} Limits reset at midnight UTC, and the weekly ones on Monday.</p>`
    + (wait ? `<p class="waiting">${wait} power-up${wait > 1 ? 's are' : ' is'} waiting in ${info.name}. ${game === CFG.game ? 'It arrives in a moment.' : 'Play it to use them.'}</p>` : '')
    + `<div class="pugrid">${POWERUPS[game].map(p => {
      const u = (P.used || {})[p.id] || { n: 0, reset: 0 }, left = Math.max(0, p.limit - u.n), when = p.per === 'week' ? 'this week' : 'today';
      const lim = left ? `<b>${left} of ${p.limit}</b> left ${when}` : `None left ${when} · more in ${fmtLeft(u.reset)}`;
      const arm = SHOP.armed === 'buy:' + p.id;
      return `<div class="pu${left ? '' : ' used'}" data-pu="${p.id}"><i data-icon="${p.icon}"></i><h4>${esc(p.name)}</h4><p>${esc(p.text)}</p>`
        + `<div class="row"><span class="lim">${lim}</span><button class="btn buy${arm ? ' armed' : ''}" type="button" data-buy="${p.id}"${left ? '' : ' disabled'}>`
        + (arm ? `Buy for ${p.gems}?` : left ? `Buy · ${gemTag(p.gems)}` : 'Used') + `</button></div></div>`;
    }).join('')}</div>`;
}
async function buyPowerup(id, btn) {
  const P = POWERUP[id], u = ((G.power || {}).used || {})[id] || { n: 0 };
  if (u.n >= P.limit) return refuse(`That’s all the ${P.name} you can have ${P.per === 'week' ? 'this week' : 'today'}.`);
  if (G.gems < P.gems) return refuse(`${P.name} is ${P.gems} gems: you need ${P.gems - G.gems} more. Sell some spares to get gems.`);
  if (!armed('buy:' + id)) return shopRender();
  if (SHOP.busy) return; SHOP.busy = true; btn.disabled = true;
  try {
    const r = await Bank.buy(id);
    G.power = r.power || G.power; setGems(r.gems, 'drop'); SFX.buy();
    const here = P.game === CFG.game || id.slice(0, 2) === CFG.game, game = GAME_INFO[id.slice(0, 2)].name;
    note(G.state && G.state.local ? `${P.name} bought (on the test page it goes nowhere).` : here ? `${P.name} bought: it arrives in ${game} in a moment.` : `${P.name} bought: it’s waiting for you in ${game}.`, 4200);
    if (EMBED) try { parent.postMessage({ tc: 'grant', game: id.slice(0, 2) }, location.origin); } catch (e) {}
    shopRender();
    const card = $('shopBody').querySelector(`[data-pu="${id}"]`); if (card) { card.classList.add('bought'); burstAt(card, ['#ebc152', '#fff2b8', '#8fe0f8']); }
  } catch (e) { refuse(e.message); shopRender(); }
  finally { SHOP.busy = false; }
}

/* ---- selling cards: spares first (extra copies), then your last copies, which leave the Library ---- */
function sellHtml(tiles, nSpare, lasts) {
  if (!lasts.length && !tiles.length) return `<p class="empty">No cards yet. Open a pack, then sell cards here for gems.</p>`;
  const bulk = tiles.filter(t => !t.gild), worth = bulk.reduce((n, t) => n + t.n * t.gems, 0), arm = SHOP.armed === 'sellall', gilt = tiles.some(t => t.gild);
  let out = nSpare ? `<div class="sellbar"><p>You have <b>${nSpare} spare${nSpare > 1 ? 's' : ''}</b> worth ${gemTag(worth)}. A spare is an extra copy: selling spares never takes a card out of your Library.${gilt ? ' Gilded cards never go in Sell all: sell those one at a time.' : ''}</p>`
    + `<div class="acts"><button class="btn main${arm ? ' armed' : ''}" type="button" data-sellall>${arm ? `Sell all ${nSpare} for ${worth}?` : 'Sell all spares'}</button>${arm ? '<button class="btn" type="button" data-unarm>Keep them</button>' : ''}</div></div>`
    : `<p class="empty">No spares right now. When a pack gives you a card you already have, the extra copy is a <b>spare</b>. You can still sell your last copy of a card below: it leaves your Library.</p>`;
  out += `<p class="lead-p">A card sells for ${RARS.map(r => `${RAR[r].name} ${SELL[r]}`).join(' · ')} gems, a foil one for ${FOIL_SELL} times as much and a gilded one for ${GILD_SELL} times. Tap a card to sell one.</p>`;
  const tile = t => { const key = `sell:${t.id}:${t.foil ? 1 : 0}:${t.last ? 1 : 0}:${t.gild || 0}`, arm = SHOP.armed === key, name = (t.gild ? 'Gilded ' : '') + esc(CARD[t.id].name) + (t.gild ? ` No. ${t.gild}` : '');
    return `<button class="tile${t.last ? ' last' : ''}${arm ? ' armed' : ''}" type="button" data-sell="${t.id}" data-foil="${t.foil ? 1 : 0}"${t.gild ? ` data-gild="${t.gild}"` : ''}${t.last ? ' data-last="1"' : ''} aria-label="${name}${t.foil ? ', foil' : ''}: ${t.last ? 'your last one' : `${t.n} spare${t.n > 1 ? 's' : ''}`}, ${t.gems} gems${t.last ? '' : ' each'}">`
      + `<i data-card="${t.id}" data-foil="${t.foil ? 1 : 0}"${t.gild ? ` data-gild="${t.gild}"` : ''}></i>${t.last ? '' : `<span class="n">×${t.n}</span>`}${t.gild ? `<span class="f g">No. ${t.gild}</span>` : t.foil ? '<span class="f">Foil</span>' : ''}`
      + `<small>+${gemTag(t.gems)}${t.last ? '' : ' each'}</small><span class="ask">${t.last ? `Sell your last ${name} for <b>${t.gems} gems</b>? It leaves your Library.` : t.gild ? `Sell ${name} for <b>${t.gems} gems</b>? Its number goes with it.` : `Sell one for <b>${t.gems} gems</b>?`}<br>Tap again</span></button>`; };
  for (const set of CFG.sets) {
    const ts = tiles.filter(t => CARD[t.id].set === set), ls = lasts.filter(t => CARD[t.id].set === set); if (!ts.length && !ls.length) continue;
    if (ts.length) out += `<h3 class="sec-h">${esc(SETS[set].name)}<small>${ts.reduce((n, t) => n + t.n, 0)} spare${ts.reduce((n, t) => n + t.n, 0) > 1 ? 's' : ''}</small></h3><div class="tiles">${ts.map(tile).join('')}</div>`;
    if (ls.length) out += `<h3 class="sec-h">${ts.length ? 'Only one left' : esc(SETS[set].name)}<small>${ls.length} card${ls.length > 1 ? 's' : ''} you have one of · selling it takes it out of your Library</small></h3><div class="tiles">${ls.map(tile).join('')}</div>`;
  }
  return out;
}
async function sellSome(list, els) {
  if (SHOP.busy) return; SHOP.busy = true;
  try {
    const r = await Bank.sell(list);
    ownIn(r.own);
    els.forEach((el, i) => setTimeout(() => flyToGems(el), i * 70));
    SFX.sell(r.sold);
    setTimeout(() => { setGems(r.gems, 'bump'); plusAt($('gems'), `+${r.got}`); shopRender(); }, Math.min(900, 380 + els.length * 70));
    const gone = list.filter(x => x.all && !G.own[x.id]).map(x => CARD[x.id].name);
    note(gone.length ? `Sold your last ${gone.join(', ')} for ${r.got} gems. ${gone.length > 1 ? 'They’ve' : 'It’s'} left your Library.` : `Sold ${r.sold} ${list.some(x => x.all) ? 'card' : 'spare'}${r.sold > 1 ? 's' : ''} for ${r.got} gems.`);
    $('prog').textContent = progText();
  } catch (e) { refuse(e.message); refresh(); }
  finally { SHOP.busy = false; }
}
function sellOne(btn) {
  const id = btn.dataset.sell, foil = btn.dataset.foil === '1', last = btn.dataset.last === '1', gild = Number(btn.dataset.gild) || 0, key = `sell:${id}:${foil ? 1 : 0}:${last ? 1 : 0}:${gild}`;
  if (!armed(key)) return shopRender();
  // all: the last copy may go too (a spare tile asks for spares only, so it can never take the last one by mistake)
  sellSome([Object.assign(gild ? { id, gild } : { id, plain: foil ? 0 : 1, foil: foil ? 1 : 0 }, last ? { all: true } : {})], [btn.querySelector('canvas')]);
}
function sellAll() {
  if (!armed('sellall')) return shopRender();
  const tiles = CFG.sets.flatMap(spareTiles).filter(t => !t.gild), list = {};
  for (const t of tiles) { const x = list[t.id] || (list[t.id] = { id: t.id, plain: 0, foil: 0 }); if (t.foil) x.foil += t.n; else x.plain += t.n; }
  sellSome(Object.values(list), [...$('shopBody').querySelectorAll('.tile:not([data-gild]) canvas')].slice(0, 14));
}

/* ---- the forge ---- */
function forgeHtml() {
  let out = `<p class="lead-p">Make a card you’re missing. It goes straight into your Library. Forging costs ${RARS.filter(r => FORGE[r]).map(r => `${RAR[r].name} ${FORGE[r]}`).join(' · ')} gems. Divine cards can’t be forged: they only come out of packs.</p>`, any = false;
  for (const set of CFG.sets) {
    const miss = SETS[set].base.filter(c => !G.own[c.id]); if (!miss.length) continue; any = true;
    out += `<h3 class="sec-h">${esc(SETS[set].name)}<small>${miss.length} missing</small></h3><div class="tiles">`
      + miss.map(c => { const price = FORGE[c.r], key = 'forge:' + c.id, arm = SHOP.armed === key;
        return `<button class="tile${arm ? ' armed' : ''}${G.gems < price ? ' poor' : ''}" type="button" data-forge="${c.id}" aria-label="Forge card ${c.no}, ${RAR[c.r].name}, for ${price} gems">`
          + `<i data-card="${c.id}" data-miss="1"></i><small>${gemTag(price)}</small><span class="ask">Forge this ${RAR[c.r].name} for <b>${price} gems</b>?<br>Tap again</span></button>`; }).join('') + '</div>';
  }
  return any ? out : out + `<p class="empty"><b>You have every card.</b> There’s nothing to forge.</p>`;
}
async function forgeOne(btn) {
  const id = btn.dataset.forge, c = CARD[id], price = FORGE[c.r];
  if (G.gems < price) return refuse(`Forging this ${RAR[c.r].name} takes ${price} gems: you need ${price - G.gems} more.`);
  if (!armed('forge:' + id)) return shopRender();
  if (SHOP.busy) return; SHOP.busy = true;
  try {
    const r = await Bank.forge(id);
    G.own[id] = { n: 1, f: 0, g: [], t: Date.now() }; setGems(r.gems, 'drop'); SFX.forge();
    btn.classList.add('gone'); burstAt(btn, ['#ff8a2b', '#ffd463', '#fff6d8']);
    $('prog').textContent = progText();
    setTimeout(() => { shopRender(); inspectOpen(id, false); SFX.reveal(c.r); note(`Forged: ${c.name}. It’s in your Library now.`); }, 900);
  } catch (e) { refuse(e.message); refresh(); }
  finally { setTimeout(() => { SHOP.busy = false; }, 900); }
}

/* ---- the little movements ---- */
function flyToGems(cv) {
  if (!cv || REDUCED) return;
  const a = cv.getBoundingClientRect(), b = $('gems').getBoundingClientRect(), f = copyCv(cv);
  f.className = 'fly'; Object.assign(f.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  document.body.appendChild(f);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  f.animate([{ transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 }, { transform: `translate(${dx * .4}px,${dy * .4 - 40}px) scale(.6) rotate(-8deg)`, opacity: 1, offset: .45 },
    { transform: `translate(${dx}px,${dy}px) scale(.12) rotate(10deg)`, opacity: .2 }], { duration: 560, easing: 'cubic-bezier(.5,0,.6,1)' }).onfinish = () => f.remove();
}
function plusAt(el, text) {
  if (REDUCED) return;
  const r = el.getBoundingClientRect(), p = document.createElement('div');
  p.className = 'plus'; p.textContent = text; Object.assign(p.style, { left: r.left + r.width / 2 - 14 + 'px', top: r.bottom + 4 + 'px' });
  document.body.appendChild(p);
  p.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(18px)', opacity: 0 }], { duration: 1100, easing: 'ease-out' }).onfinish = () => p.remove();
}
// a puff of pixel sparks around an element (the page's particle canvas sits under the sheets, so these are little divs)
function burstAt(el, cols) {
  if (REDUCED) return;
  const r = el.getBoundingClientRect(), n = LITE ? 8 : 16;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div'), a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 60;
    Object.assign(d.style, { position: 'fixed', zIndex: 96, pointerEvents: 'none', width: '6px', height: '6px', background: cols[i % cols.length],
      left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px' });
    document.body.appendChild(d);
    d.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v - 10}px)`, opacity: 0 }], { duration: 500 + Math.random() * 300, easing: 'ease-out' }).onfinish = () => d.remove();
  }
}

function shopClick(e) {
  const t = e.target;
  const tab = t.closest('[data-shop]'); if (tab) { SHOP.tab = tab.dataset.shop; SHOP.armed = null; SFX.tap(); shopRender(); return; }
  const g = t.closest('[data-pgame]'); if (g) { SHOP.game = g.dataset.pgame; SHOP.armed = null; SFX.tap(); shopRender(); return; }
  const b = t.closest('[data-buy]'); if (b) return buyPowerup(b.dataset.buy, b);
  if (t.closest('[data-sellall]')) return sellAll();
  if (t.closest('[data-unarm]')) { SHOP.armed = null; SFX.tap(); return shopRender(); }
  const s = t.closest('[data-sell]'); if (s) return sellOne(s);
  const f = t.closest('[data-forge]'); if (f) return forgeOne(f);
}
