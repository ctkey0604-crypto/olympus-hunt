/* ============================== ITCH.IO ============================== */
// What's on itch.io is a window onto olympushunt.com: when it opens it goes there by itself, in the same frame (itchHome), so everybody has the newest
// game, multiplayer and safe logins (every game on itch.io shares one storage area: a login kept there could be read by any other game), and it never has
// to be uploaded again for a new version. The saves in this browser come along. Only when the site doesn't answer does this file's own copy play, without
// accounts; it keeps asking while its title is up, and its Play online button asks once more.
// (To try it on this computer: ?itch=http://127.0.0.1:8791 on another local address, in a frame.)
const ITCH_TRY = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('itch') || '';
const ITCH = !!ITCH_TRY || /(^|\.)itch\.(io|zone)$/.test(location.hostname), ITCH_SITE = ITCH_TRY || 'https://olympushunt.com';
let itchBusy = false, itchMoved = [], itchBegun = false;
const itchAsk = ms => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(ITCH_SITE + '/api/health', { mode: 'no-cors', cache: 'no-store', signal: c.signal }).finally(() => clearTimeout(t)); };
function itchHome() {
  if (!ITCH || window.top === window) return;
  const root = document.documentElement, go = () => { if (!itchBegun) location.replace(ITCH_SITE + '/?from=itch&go=1#itch=' + itchBundle()); };
  const again = () => { if (!itchBegun && G.mode === 'title') itchAsk(8000).then(go, () => setTimeout(again, 2000)); };
  root.classList.add('going');
  itchAsk(3000).then(go).catch(() => { root.classList.remove('going'); $('btnPlay').addEventListener('click', () => { itchBegun = true; }, { capture: true, once: true }); again(); });
}
// this browser's saves, as save codes: "1.OH1…,3.OH1…"
function itchBundle() {
  const out = [];
  for (let n = 1; n <= 3; n++) { const s = sanitize(Store.readLocal(n, null)); if (s) out.push(n + '.' + encodeURIComponent(encodeSave(s))); }
  return out.join(',');
}
async function itchGoOnline() {
  if (itchBusy) return; itchBusy = true;
  if (G.save && G.slot) persist(true);
  // is it up? (no-cors: only whether it answers)
  try { await itchAsk(6000); } catch (e) { itchBusy = false; toast('Can’t reach olympushunt.com right now. Try again in a moment.', 6000); return; }
  const b = itchBundle();
  location.href = ITCH_SITE + '/?from=itch' + (b ? '#itch=' + b : '#itch=');
}
// On olympushunt.com, inside the itch.io page: take the saves that came along. They go in the signed-out slots, so making an
// account moves them into it, and logging into an account that has saves leaves that account's saves alone. A save already
// here is only replaced by a later copy of the same game.
function itchTakeSaves() {
  if (ITCH || !/^#itch=/.test(location.hash)) return;
  const raw = location.hash.slice(6);
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  if (window.top === window) return;
  G.fromItch = new URLSearchParams(location.search).get('go') ? 'home' : 'asked';
  for (const part of raw.split(',')) {
    const m = part.match(/^([123])\.(.+)$/); if (!m) continue;
    let s = null; try { s = decodeSave(decodeURIComponent(m[2])); } catch (e) {} if (!s) continue;
    const n = +m[1], mine = sanitize(Store.readLocal(n, null));
    if (mine && (mine.createdAt !== s.createdAt || (mine.playtime || 0) >= (s.playtime || 0))) continue;
    if (mine) try { localStorage.setItem(Store.key(n, null) + '.bak', JSON.stringify(mine)); } catch (e) {}
    if (Store.writeLocal(n, s, null)) itchMoved.push(n);
  }
}
// just arrived from itch.io by pressing Play online: straight to the saves, where the log in box is (come here by itself: the title, as always)
async function itchArrive() {
  await Store.ready; if (G.fromItch !== 'asked' || G.mode !== 'title') return;
  if (Store.user) { toast(`You’re online as ${Store.user}.`, 5000); return; }
  if (!Store.api) return;
  acctMsg = 'You’re online now. Log in, or create an account.' + (itchMoved.length ? ` Your itch.io ${itchMoved.length > 1 ? 'saves' : 'save'} came along, and a new account keeps ${itchMoved.length > 1 ? 'them' : 'it'}.` : '');
  G.mode = 'slots'; show('scrSlots'); renderSlots();
}
const itchCard = text => `<div class="acct-row"><span>${text}</span><button class="btn small" type="button" data-itch="1">Play online</button></div>`;
document.addEventListener('click', ev => { if (ev.target.closest('[data-itch]')) { Sound.init(); Sound.play('click'); itchGoOnline(); } });
