// THE ITCH.IO VERSION, and THE WINDOWS ONE: the same game, played only in full screen. In every other place ITCH is false and nothing here runs.
//   - Windows (windows/Hearthenfell.cs): a window over the whole screen with the game that's on the computer, shown under the address
//     olympushunt.com/hearthenfell/. It says so in its name (APP), and gets newer versions while it's open (news).
//   - node build.mjs also writes dist/itch/index.html, the file on itch.io. When olympushunt.com answers, that page goes there
//     at once (goHome), in the same frame: olympushunt.com/hearthenfell/?from=itch. So people always get the newest version, and
//     can log in safely: every game on itch.io shares one storage area, where a login could be read by any other game.
//     No answer: the file's own copy plays, against bots, with nobody logged in.
//   - The first click on the title goes to full screen. Leaving it (Esc, or the browser's own way out) pauses the match
//     and puts a screen over the game until you're back. A browser always lets people leave: a page can't stop that.
//   - Where a browser has no full screen for games (iPhones), or refuses it twice, the game plays in its window.
//   - Friends join with the party's 5-letter code, or by an invite when logged in. The file's own copy isn't on
//     olympushunt.com, so it can't read the server's plain answers, only hold live connections: there a code is made in the page.

const COPY = typeof ARENA_ITCH !== 'undefined' && ARENA_ITCH;   // the file on itch.io itself
const Q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search), LOCAL = /^(127\.0\.0\.1|localhost)$/, framed = (() => { try { return self !== top; } catch (e) { return true; } })();
export const APP = typeof navigator !== 'undefined' && / HearthenfellApp\//.test(navigator.userAgent);
export const SELF = APP && !/ HearthenfellApp\/1\./.test(navigator.userAgent);   // (the first one showed the site's page, and only looked when it was opened)
export const toApp = m => { try { window.chrome.webview.postMessage(m); } catch (e) { /* not in the app */ } };   // 'quit', 'full', 'ready'
export const ITCH = COPY || APP || (framed && Q.get('from') === 'itch');
// The server's address, when this page isn't on it (for testing on this computer: ?server=http://127.0.0.1:8787/hearthenfell/)
export const HOME = COPY ? (LOCAL.test(location.hostname) && Q.get('server')) || 'https://olympushunt.com/hearthenfell/' : '';
if (ITCH) document.documentElement.classList.add('itch');
if (APP) document.documentElement.classList.add('app');

// The file on itch.io: on to olympushunt.com, in the same frame, if it answers within 2.5 seconds. It takes along what was played in the
// file's own copy. Returns null when there's nowhere to go, else a promise: true when the page is on its way. No answer: the file's own
// title comes up, and it keeps asking until somebody presses it (one slow moment, 1 in 35 here, shouldn't cost anyone the log in).
export function goHome(bundle) {
  if (!COPY || !framed || (LOCAL.test(location.hostname) && !Q.get('server'))) return null;
  const root = document.documentElement, ask = ms => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(new URL('api/ping', HOME), { mode: 'no-cors', cache: 'no-store', signal: c.signal }).finally(() => clearTimeout(t)); };
  const go = () => { location.replace(HOME + '?from=itch#itch=' + encodeURIComponent(JSON.stringify(bundle()))); return true; };
  let begun = false; const begin = () => { begun = true; }, again = () => { if (!begun) ask(8000).then(() => { if (!begun) go(); }, () => setTimeout(again, 1000)); };
  root.classList.add('going');
  return ask(2500).then(go).catch(() => { root.classList.remove('going'); for (const t of ['pointerdown', 'keydown']) addEventListener(t, begin, { capture: true, once: true }); again(); return false; });
}
// On olympushunt.com, come from there: what it brought along (only taken from itch.io's own pages).
export function carried() {
  if (COPY || !ITCH || !location.hash.startsWith('#itch=')) return null;
  const raw = location.hash.slice(6);
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ }
  try { const from = new URL(document.referrer).hostname; if (!/(^|\.)itch\.(io|zone)$/.test(from) && !(LOCAL.test(from) && LOCAL.test(location.hostname))) return null; return JSON.parse(decodeURIComponent(raw)); } catch (e) { return null; }
}

// The Windows app's news: 'new' (a newer game is on the computer now) or 'online' (the site answers; the game may have started without).
// Either way the page loads again by itself, back where it was: that's under a second. Only when nobody's in the middle of anything.
// game: { free(): is now a good time, place(): where to come back to, offline(): it started without the server, answers(): does it answer now, away(fn): fade out, then fn }
const RETURN = 'hf.back';
export const cameBack = (() => { try { const v = SELF && sessionStorage.getItem(RETURN); sessionStorage.removeItem(RETURN); return v ? JSON.parse(v) : null; } catch (e) { return null; } })();
export function news(game) {
  if (!SELF) return;
  let why = '', going = false;
  const look = async () => {
    if (!why || going || !game.free()) return;
    if (cameBack && performance.now() < (why === 'new' ? 10000 : 60000)) return;   // (it only just did: a connection that comes and goes mustn't make the game do the same)
    going = true;
    if (why === 'online' && !(game.offline() && await game.answers())) { why = ''; going = false; return; }
    if (!game.free()) { going = false; return; }
    game.away(() => { try { sessionStorage.setItem(RETURN, JSON.stringify({ why, was: ARENA_VERSION, ...game.place() })); } catch (e) { /* from the start, then */ } location.reload(); });
  };
  try { window.chrome.webview.addEventListener('message', e => { if (e.data === 'new' || (e.data === 'online' && !why)) { why = e.data; look(); } }); } catch (e) { return; }
  setInterval(look, 500); toApp('ready');
}

const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';               // as the server's: no I or O (they look like 1 and 0)
export const partyCode = () => { let c = ''; while (c.length < 5) for (const b of crypto.getRandomValues(new Uint8Array(8))) if (b < 240 && c.length < 5) c += CODE_ABC[b % 24]; return c; };
// Copy without the clipboard permission (a game inside another page doesn't get it).
export function copyText(text) {
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.appendChild(t); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* not here */ }
  t.remove(); return ok;
}

// Nobody signs in there, so without a picked name everyone would be "You" to everyone else: a guest name for this visit.
export const GUEST = ITCH ? 'Player' + (100 + Math.floor(Math.random() * 900)) : 'You';

// ---- full screen ----
const can = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
// (display-mode: also true when the whole browser is in full screen, by F11 or by the page this game sits in)
export const isFull = () => APP || !!(document.fullscreenElement || document.webkitFullscreenElement) || matchMedia('(display-mode: fullscreen)').matches;
export const needFull = () => ITCH && can() && !isFull();
export async function goFull() {
  if (isFull()) return true;
  try {
    const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
    const p = req.call(el, { navigationUI: 'hide' });
    await Promise.race([p, new Promise(r => setTimeout(r, 4000))]);
  } catch (e) { return false; }
  try { if (matchMedia('(pointer: coarse)').matches && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* fine */ }
  try { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {}); } catch (e) { /* fine */ }   // (where it's allowed, Esc opens the pause menu, and holding it leaves)
  await new Promise(r => setTimeout(r, 60));               // (the page takes its new size)
  return isFull();
}
// game: { playing(): in a match, pause(), resume(), starting(): the title still shows }
export function keepFull(game) {
  if (!ITCH) return;
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('dragstart', e => e.preventDefault());
  if (APP || !can()) return;
  let no = 0, given = false;
  const el = document.createElement('div');
  el.id = 'fsGate'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'fgTitle');
  el.innerHTML = '<div><h2 id="fgTitle"></h2><p id="fgText"></p><button type="button" class="big" id="fgGo"></button><button type="button" class="word" id="fgMenu">Menu</button><button type="button" class="word" id="fgWin" hidden>Play in the window</button><p class="hint" id="fgTip">In a match, P opens the menu without leaving full screen.</p></div>';
  document.body.appendChild(el);
  const $ = id => document.getElementById(id);
  const look = () => {
    if (given || game.starting()) return;
    const out = !isFull();
    if (out === !el.hidden) return;
    document.body.classList.toggle('gated', out);
    if (!out) { el.hidden = true; return; }
    const inMatch = game.playing(); if (inMatch) game.pause();
    $('fgTitle').textContent = inMatch ? (game.live() ? 'The match goes on' : 'Paused') : 'Hearthenfell';
    $('fgText').textContent = 'Hearthenfell plays in full screen.';
    $('fgGo').textContent = inMatch ? 'Resume' : 'Back to the game';
    $('fgMenu').hidden = $('fgTip').hidden = !inMatch;
    el.hidden = false; $('fgGo').focus();
  };
  const hide = () => { el.hidden = true; document.body.classList.remove('gated'); };
  const back = async menu => {
    if (await goFull()) { no = 0; hide(); if (!menu && game.playing()) game.resume(); return; }
    if (++no >= 2) { $('fgText').textContent = 'Your browser isn’t letting the game go full screen.'; $('fgWin').hidden = false; }
    else $('fgText').textContent = 'That didn’t work. Try once more.';
  };
  $('fgGo').addEventListener('click', () => back(false));
  $('fgMenu').addEventListener('click', () => back(true));
  $('fgWin').addEventListener('click', () => { given = true; hide(); if (game.playing()) game.resume(); });
  // the game's keys do nothing behind this screen (Tab, Enter and Space still work its buttons)
  addEventListener('keydown', e => { if (!el.hidden) { e.stopImmediatePropagation(); if (!['Tab', 'Enter', ' ', 'F11'].includes(e.key)) e.preventDefault(); } }, true);
  document.addEventListener('fullscreenchange', look); document.addEventListener('webkitfullscreenchange', look);
  const mq = matchMedia('(display-mode: fullscreen)'); if (mq.addEventListener) mq.addEventListener('change', look);
  addEventListener('resize', look);
  return { look };                                         // (look: once the title is gone, is it full screen? If it was refused, this screen asks again)
}

// The game's own pointers: a pixel arrow in the menus, a hand on what can be pressed, a bar in text fields, a ring with a dot for
// aiming. One sheet for everything on the page, over whatever a part asks for itself (!important): the computer's own pointer never
// shows, and something new can't forget it. (test: every screen, a grid of points; 0.17.0 lost it over the character in the lobby.)
const HAND = ['button', 'a', 'summary', 'label', 'select', 'input', '#meCanvas', '#score', '#chatTo', '.tile', '#meName.pick', '#meLv', '#crTap', '#startScreen.title'];
export function pointers() {
  if (!ITCH || !matchMedia('(any-pointer: fine)').matches) return;
  const arrow = ['kk.........', 'kwk........', 'kwwk.......', 'kwwwk......', 'kwwwwk.....', 'kwwwwwk....', 'kwwwwwwk...', 'kwwwwwwwk..', 'kwwwwkkkkk.', 'kwwkwwk....', 'kwk.kwwk...', 'kk..kwwk...', '.....kk....'];
  const hand = ['...kk......', '..kggk.....', '..kggk.....', '..kggk.....', '..kggkkk...', '..kggkggkk.', '.kkggkggkgk', 'kgkggggggggk', 'kggggggggggk', '.kgggggggggk', '..kgggggggk.', '...kggggggk.', '...kkkkkkkk.'].map(r => r.padEnd(12, '.'));
  const aim = ['....kkk....', '...kwwwk...', '....kkk....', '.k.......k.', 'kwk..k..kwk', 'kwk.kgk.kwk', 'kwk..k..kwk', '.k.......k.', '....kkk....', '...kwwwk...', '....kkk....'];
  const text = ['kkk.kkk', 'kwwkwwk', 'kkkwkkk', '..kwk..', '..kwk..', '..kwk..', '..kwk..', '..kwk..', '..kwk..', 'kkkwkkk', 'kwwkwwk', 'kkk.kkk'];
  const K = 2, col = { k: '#0b0706', w: '#f0e4cc', g: '#ebc152', s: '#b9a88c' }, P = { default: [arrow, 0, 0], pointer: [hand, 3, 0], text: [text, 3, 5], crosshair: [aim, 5, 5] };
  for (const n in P) {
    const [rows, hx, hy] = P[n], c = document.createElement('canvas'); c.width = rows[0].length * K; c.height = rows.length * K; const x = c.getContext('2d');
    rows.forEach((r, j) => [...r].forEach((p, i) => { if (col[p]) { x.fillStyle = col[p]; x.fillRect(i * K, j * K, K, K); } })); P[n] = { url: `url(${c.toDataURL()})`, hx: hx * K, hy: hy * K, w: c.width, h: c.height };
  }
  // A browser drops a pointer's picture where it would hang over the edge of the window. So in full screen the page draws it there itself
  // (EDGE px from the edges; elsewhere the real one, which has no lag), and where the picture is dropped there's none, never the computer's own.
  const EDGE = 40, root = document.documentElement, st = document.createElement('style'), dot = document.createElement('div'), full = () => APP || !!(document.fullscreenElement || document.webkitFullscreenElement);
  const to = (on, n) => `${on.map(s => `html.itch ${s}`).join(',')}{--pt:${n};cursor:${P[n].url} ${P[n].hx} ${P[n].hy},${full() ? 'none' : n}!important}`;
  const sheet = () => { st.textContent = to(['*'], 'default').replace('html.itch *', 'html.itch,html.itch *') + to([`:where(${HAND})`, `:where(${HAND}) *`], 'pointer') + to(['input[type=text]', 'input[type=password]', 'input[type=email]', 'textarea'], 'text') +
    to([':is(.locked,:disabled)', ':is(.locked,:disabled) *'], 'default') + to(['#game'], 'crosshair') + 'html.itch.edge,html.itch.edge *{cursor:none!important}html.itch.edge #game#game{cursor:none!important}'; };
  st.id = 'pointers'; dot.id = 'pointer'; dot.hidden = true; sheet(); document.head.appendChild(st); document.body.appendChild(dot);
  let edge = false, shown = ''; const drawn = on => { if (on !== edge) { edge = on; root.classList.toggle('edge', on); dot.hidden = !on; } };
  addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY, el = e.target; if (e.pointerType === 'touch' || !full() || !(el instanceof Element) || Math.min(x, y, innerWidth - x, innerHeight - y) > EDGE) return drawn(false);
    const n = getComputedStyle(el).getPropertyValue('--pt').trim(), p = P[n] || P.default; if (n !== shown) { shown = n; dot.style.cssText = `width:${p.w}px;height:${p.h}px;background-image:${p.url}`; }
    dot.style.transform = `translate(${Math.round(x - p.hx)}px,${Math.round(y - p.hy)}px)`; drawn(true);
  }, { capture: true, passive: true });
  root.addEventListener('pointerleave', () => drawn(false)); for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { drawn(false); sheet(); });
}
