// ONLINE ROOMS, the player's side: talking to Hearthenfell's server (server/worker.js) over a websocket.
// A room is found by a 5-letter code (or an invite link: ...?join=CODE). Everyone in it shows on the lobby stage; the
// first one in leads and presses Play; the server runs the match and sends what changed (shared/net.js).
// Online play needs the website: opened as a file or inside a Claude artifact there's no server, and the Play online
// panel says so.

import { clock, tookMessage } from './perf.js';
import { PAGE } from '../shared/data.js';
import { HOME, partyCode } from './itch.js';

export const Net = {
  ok: null,              // null: not checked yet; true: the server answered; false: no server here
  ws: null, code: '', room: null, you: 0, ping: 0, party: '',
  on: { room: null, key: null, delta: null, note: null, closed: null, move: null, back: null },
};
const here = p => new URL(p, HOME || location.href);            // (HOME: itch.io's own copy, whose server is on another site)
const wsURL = p => { const u = here(p); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; return u; };
// This page, to the server: a long random number, so a new connection from the same page takes over from its old one.
const SID = (() => { try { return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return ''; } })();
// For testing a bad connection: ?lag=100,60,300,3000 makes every message take 50 ms each way, plus up to about 60 more at
// random, and holds everything up for around 300 ms every 3 s or so (in order, as a real connection does: a lost piece
// holds up all that comes after it). ?lag=100 alone: slow, but steady.
const [LAG, JITTER, STALL, STALLS] = (new URLSearchParams(location.search).get('lag') || '').split(',').map(v => Math.max(0, Math.min(5000, +v || 0)));
let stuckTill = 0;
if (LAG && STALL && STALLS) setInterval(() => { if (Math.random() < 0.8) stuckTill = performance.now() + STALL * (0.5 + Math.random()); }, STALLS);
const line = () => {
  let last = 0;
  return fn => {
    if (!LAG) { fn(); return; }
    const now = performance.now();
    last = Math.max(last, Math.max(now, stuckTill) + LAG / 2 + (JITTER ? -Math.log(1 - Math.random() * 0.98) * JITTER / 2 : 0));
    setTimeout(fn, last - now);
  };
};
const later = line(), laterOut = line();

// Is there a server behind this page? (Asked once, quietly.)
export async function checkOnline() {
  if (Net.ok !== null) return Net.ok;
  return (Net.ok = await serverAnswers());
}
export async function serverAnswers() {
  if (!HOME && !/^https?:$/.test(location.protocol)) return false;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch(here('api/ping'), { signal: ctl.signal, cache: 'no-store', mode: HOME ? 'no-cors' : 'cors' });
    clearTimeout(t);
    return HOME ? r.type === 'opaque' || r.ok : r.ok && !!(await r.json()).online;   // (from another site: that it answered is all a page may know)
  } catch (e) { return false; }
}
export async function newRoomCode() {
  if (HOME) return partyCode();
  const r = await fetch(here('api/room'), { method: 'POST' });
  if (!r.ok) throw new Error('The server said no');
  return (await r.json()).code;
}
export const inviteLink = code => { const u = here('./'); u.search = '?join=' + code; return u.href; };

// Join (or start) a room. hello: { name, look }.
export function joinRoom(code, hello) {
  leaveRoom();
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
  const u = wsURL('ws'); u.search = '?room=' + code;
  const ws = new WebSocket(u.href);
  Net.ws = ws; Net.code = code; Net.lastCode = code; Net.room = null; Net.you = 0; Net.ping = 0; Net.spares = 0; Net.pongs = 0;
  ws.onopen = () => send({ t: 'hello', lv: Net.lv || 1, sid: SID, pg: PAGE, ...hello });
  // every 2 s: how long a message takes there and back (the ping); it also keeps a quiet connection from being dropped
  // Nothing heard for 6 s in a room (a phone that lost its signal often never sees the connection close): call it lost.
  // (A page that was asleep, such as a locked phone, gets the same 6 s from when it wakes: its messages may be waiting.)
  let heard = performance.now(), woke = heard;
  const beat = setInterval(() => {
    const now = performance.now(); if (now - woke > 5000) heard = Math.max(heard, now); woke = now;
    if (ws.readyState === 1) { const c = performance.now(); laterOut(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', c })); }); } else if (ws.readyState > 1) clearInterval(beat);
    if (Net.ws === ws && Net.room && performance.now() - heard > 6000) { clearInterval(beat); const f = ws.onclose; ws.onclose = null; try { ws.close(); } catch (e) { /* fine */ } if (f) f(); }
  }, 2000);
  ws.onmessage = e => later(() => {
    heard = performance.now();
    const t = clock();
    let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
    if (msg.t === 'room') { Net.room = msg; Net.you = msg.you; if (Net.on.room) Net.on.room(msg); }
    else if (msg.t === 'key' && Net.on.key) Net.on.key(msg);
    else if (msg.t === 'd' && Net.on.delta) Net.on.delta(msg);
    else if (msg.t === 'move' && Net.on.move) Net.on.move(msg);       // your party's off to a match the matchmaker found
    else if (msg.t === 'back' && Net.on.back) Net.on.back();          // a matchmaker's match is over: back to the lobby
    else if (msg.t === 'chat' && typeof msg.text === 'string' && Net.on.chat) Net.on.chat(msg);   // a line from someone in your party, in the lobby
    else if (msg.t === 'pong' && Number.isFinite(msg.c)) { Net.pong = performance.now() - msg.c; Net.pongs = (Net.pongs || 0) + 1; Net.ping = Math.round(Net.ping ? Net.ping * 0.6 + Net.pong * 0.4 : Net.pong); }   // the round trip, smoothed
    else if ((msg.t === 'note' || msg.t === 'full') && Net.on.note) Net.on.note(msg.t === 'full' ? 'That room is full' : msg.text);
    tookMessage(t);
  });
  ws.onclose = () => { if (Net.ws !== ws) return; Net.ws = null; const had = !!Net.room; Net.room = null; if (Net.on.closed) Net.on.closed(had); };
  return ws;
}
// Play, online: the matchmaker puts you in a match with whoever else is looking right now (each party on its own
// team). on: { wait(others), go({ code, team }), fail() }; fail means play on your own here (no answer, or no server).
const MMS = { ws: null };
export function findMatch(size, on) {
  cancelFind();
  const u = wsURL('mm'); u.search = '?size=' + size;
  let ws, done = false, heard = false;
  const fail = () => { if (done) return; done = true; cancelFind(); on.fail(); };
  try { ws = new WebSocket(u.href); } catch (e) { fail(); return; }
  MMS.ws = ws;
  const t = setTimeout(() => { if (!heard) fail(); }, 4000);   // no answer: don't keep anyone waiting
  ws.onmessage = e => {
    let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
    heard = true;
    if (msg.t === 'wait') on.wait(msg.others || 0, msg.ms);
    else if (msg.t === 'go') { done = true; clearTimeout(t); MMS.ws = null; try { ws.close(); } catch (err) { /* fine */ } on.go(msg); }
    else if (msg.t === 'solo') fail();
  };
  ws.onclose = ws.onerror = () => { if (MMS.ws === ws) fail(); };
}
export function cancelFind() { const ws = MMS.ws; MMS.ws = null; if (ws) try { ws.close(); } catch (e) { /* fine */ } }
export const finding = () => !!MMS.ws;
export function leaveRoom() {
  const ws = Net.ws; Net.ws = null; Net.room = null; Net.code = ''; Net.you = 0;
  if (ws) hubRoom('');                               // (friends see you've left the room)
  if (ws) try { ws.close(); } catch (e) { /* fine */ }
  if (Net.spare) { const s = Net.spare; Net.spare = null; try { s.close(); } catch (e) { /* fine */ } }
}
export function send(o) { const ws = Net.ws, text = JSON.stringify(o); laterOut(() => { if (ws && ws.readyState === 1) ws.send(text); }); if (o.t === 'in' && Net.spare && Net.spare.readyState === 1) { Net.kept.push(o); if (Net.kept.length >= 3) { const all = JSON.stringify({ t: 'ins', a: Net.kept }); Net.kept = []; laterOut(() => { try { Net.spare && Net.spare.send(all); } catch (e) { /* gone: the main line has them all */ } }); } } }
// A SECOND LINE TO THE SAME MATCH, only once the first has proved uneven (netplay.js, uneven). On a line that loses something now and then, everything behind it waits until it's been
// sent again, a quarter of a second or more: that's what freezes a match. Two lines seldom lose something at the same moment, so the same updates come over both and the first copy
// counts; your buttons go over both too, three packets in one. Lost or refused, nothing changes: the first line has everything.
export function spareLine() {
  const main = Net.ws; if (!main || Net.spare || !Net.room || !Net.room.two || !SID || (Net.spares || 0) >= 3) return; Net.spares = (Net.spares || 0) + 1;
  const u = wsURL('ws'); u.search = '?room=' + Net.code + '&spare=' + SID; let ws; try { ws = new WebSocket(u.href); } catch (e) { return; } Net.spare = ws; Net.kept = [];
  ws.onmessage = e => later(() => { if (Net.ws !== main) { ws.close(); return; } let msg; try { msg = JSON.parse(e.data); } catch (err) { return; } if (msg.t === 'd' && Net.on.delta) Net.on.delta(msg); });
  ws.onclose = () => { if (Net.spare === ws) Net.spare = null; }; main.addEventListener('close', () => { try { ws.close(); } catch (e) { /* gone */ } });
}
export const inRoom = () => !!(Net.ws && Net.room);
export const iLead = () => !!(Net.room && Net.room.people.some(p => p.pid === Net.you && p.leader));

// ---- your InspiraPixel account: friends, who's online, invites ----
// Signed in on Olympus Hunt means signed in here: both games are on the same site and share the sign-in it saved in
// the browser ("olympus-hunt/session"), whichever of them you logged in on (here: account.js). The server checks it with
// Olympus Hunt and never gets a password.
const KEPT = 'olympus-hunt/session', KEPT_NAME = 'olympus-hunt/user';
let held = null, stale = null;                             // held: where the browser won't save anything, for this visit; stale: a sign-in the server no longer takes
export const Acct = { token: null, name: null, data: null, hub: null, on: { change: null, friends: null, invite: null, note: null } };
export function signedIn() {
  if (HOME) return false;
  let t = null; try { t = localStorage.getItem(KEPT); } catch (e) { /* not here */ }
  t = t || held; Acct.token = t && t !== stale ? t : null; return !!Acct.token;
}
const changed = () => { if (Acct.on.change) Acct.on.change(); document.dispatchEvent(new CustomEvent('account')); };
export function keepSession(token, name) {
  held = stale = null; Acct.forgot = false;
  try { localStorage.setItem(KEPT, token); localStorage.setItem(KEPT_NAME, name); } catch (e) { held = token; }
}
// Log out, here and in Olympus Hunt (tell: the server too, so the sign-in is worth nothing afterwards). What's saved on this device stays.
export async function endSession(tell) {
  const token = Acct.token, ws = Acct.hub;
  Acct.name = null; Acct.data = null; Acct.hub = null; Acct.token = null; held = null;
  try { localStorage.removeItem(KEPT); localStorage.removeItem(KEPT_NAME); } catch (e) { /* fine */ }
  if (ws) try { ws.close(); } catch (e) { /* fine */ }
  if (tell && token) await fetch('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  changed();
}
export const accountApi = (path, body, last = false) => api(path, body, last);
async function api(path, body, last = false) {
  const r = await fetch(here(path), { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + Acct.token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, keepalive: last });
  const d = await r.json().catch(() => ({ error: 'The server didn’t answer' }));
  if (r.status === 401) { stale = Acct.token; Acct.name = null; Acct.data = null; document.dispatchEvent(new CustomEvent('account')); }
  return d;
}
export async function startAccount(look) {
  if (!signedIn() || !(await checkOnline())) return false;
  const r = await api('api/hello', { look });
  if (r.error) { Acct.token = null; changed(); return false; }
  Acct.name = r.name; changed(); connectHub(); await refreshFriends();
  return true;
}
function connectHub() {
  if (Acct.hub || !Acct.token) return;
  const u = wsURL('hub'); u.search = '?token=' + encodeURIComponent(Acct.token);
  const ws = new WebSocket(u.href); Acct.hub = ws;
  ws.onopen = () => hubRoom(Net.code);
  const beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"t":"beat"}'); else if (ws.readyState > 1) clearInterval(beat); }, 25000);
  ws.onmessage = e => later(() => {
    let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
    if (msg.t === 'friends') refreshFriends();
    else if (msg.t === 'invited' && Acct.on.invite) Acct.on.invite(msg.from, msg.code);
    else if (msg.t === 'note' && Acct.on.note) Acct.on.note(msg.text);
  });
  ws.onclose = () => { if (Acct.hub === ws) Acct.hub = null; if (Acct.name) setTimeout(connectHub, 5000); };   // try again in a moment
}
const hubSend = o => { const ws = Acct.hub; if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
export const hubRoom = code => hubSend({ t: 'room', code: code || '' });   // friends see which room you're in
export async function refreshFriends() { if (!Acct.name) return; Acct.data = await api('api/friends'); if (Acct.on.change) Acct.on.change(); if (Acct.on.friends) Acct.on.friends(); }
export async function searchNames(q) { const r = await api('api/friends/search?q=' + encodeURIComponent(q)); return (r && r.names) || []; }
export async function addFriend(name) { const r = await api('api/friends/add', { name }); await refreshFriends(); return r; }
export async function answerFriend(name, yes) { await api('api/friends/answer', { name, yes }); await refreshFriends(); }
export async function removeFriend(name) { await api('api/friends/remove', { name }); await refreshFriends(); }
// Delete my online profile: the server forgets your name, look, friends and requests; you're signed out of friends here
// until the page is opened again (playing online again then starts a new, empty profile).
export async function forgetProfile() {
  const r = await api('api/forget', {});
  if (r.error) return r;
  const ws = Acct.hub; Acct.name = null; Acct.data = null; Acct.hub = null; Acct.forgot = true;
  if (ws) try { ws.close(); } catch (e) { /* fine */ }
  if (Acct.on.change) Acct.on.change();
  return r;
}
// Returns false when the friends connection is down (it's reconnecting: try again in a moment).
export function inviteFriend(name, code) { const ws = Acct.hub; if (!ws || ws.readyState !== 1) { connectHub(); return false; } hubSend({ t: 'invite', to: name, code }); return true; }
// Back to the game after the screen slept or another tab: reconnect to the friends list straight away.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Acct.name && !Acct.hub) connectHub(); });
