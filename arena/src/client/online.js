// ONLINE ROOMS, the player's side: talking to Hearthenfell's server (server/worker.js) over a websocket.
// A room is found by a 5-letter code (or an invite link: ...?join=CODE). Everyone in it shows on the lobby stage; the
// first one in leads and presses Play; the server runs the match and sends what changed (shared/net.js).
// Online play needs the website: opened as a file or inside a Claude artifact there's no server, and the Play online
// panel says so.

export const Net = {
  ok: null,              // null: not checked yet; true: the server answered; false: no server here
  ws: null, code: '', room: null, you: 0,
  on: { room: null, key: null, delta: null, note: null, closed: null },
};
const here = p => new URL(p, location.href);
// For testing a slow connection: ?lag=150 holds every message 150 ms each way.
const LAG = Math.min(1000, +new URLSearchParams(location.search).get('lag') || 0);
const later = fn => (LAG ? setTimeout(fn, LAG) : fn());

// Is there a server behind this page? (Asked once, quietly.)
export async function checkOnline() {
  if (Net.ok !== null) return Net.ok;
  if (!/^https?:$/.test(location.protocol)) return (Net.ok = false);
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch(here('api/ping'), { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    Net.ok = r.ok && !!(await r.json()).online;
  } catch (e) { Net.ok = false; }
  return Net.ok;
}
export async function newRoomCode() {
  const r = await fetch(here('api/room'), { method: 'POST' });
  if (!r.ok) throw new Error('The server said no');
  return (await r.json()).code;
}
export const inviteLink = code => { const u = here('./'); u.search = '?join=' + code; return u.href; };

// Join (or start) a room. hello: { name, look }.
export function joinRoom(code, hello) {
  leaveRoom();
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
  const u = here('ws'); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; u.search = '?room=' + code;
  const ws = new WebSocket(u.href);
  Net.ws = ws; Net.code = code; Net.room = null; Net.you = 0;
  ws.onopen = () => send({ t: 'hello', ...hello });
  ws.onmessage = e => later(() => {
    let msg; try { msg = JSON.parse(e.data); } catch (err) { return; }
    if (msg.t === 'room') { Net.room = msg; Net.you = msg.you; if (Net.on.room) Net.on.room(msg); }
    else if (msg.t === 'key' && Net.on.key) Net.on.key(msg);
    else if (msg.t === 'd' && Net.on.delta) Net.on.delta(msg);
    else if ((msg.t === 'note' || msg.t === 'full') && Net.on.note) Net.on.note(msg.t === 'full' ? 'That room is full' : msg.text);
  });
  ws.onclose = () => { if (Net.ws !== ws) return; Net.ws = null; const had = !!Net.room; Net.room = null; if (Net.on.closed) Net.on.closed(had); };
  return ws;
}
export function leaveRoom() {
  const ws = Net.ws; Net.ws = null; Net.room = null; Net.code = ''; Net.you = 0;
  if (ws) try { ws.close(); } catch (e) { /* fine */ }
}
export function send(o) { const ws = Net.ws, text = JSON.stringify(o); later(() => { if (ws && ws.readyState === 1) ws.send(text); }); }
export const inRoom = () => !!(Net.ws && Net.room);
export const iLead = () => !!(Net.room && Net.room.people.some(p => p.pid === Net.you && p.leader));
