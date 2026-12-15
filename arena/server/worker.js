// HEARTHENFELL'S SERVER (a Cloudflare Worker), separate from Olympus Hunt's.
// It serves the game under /hearthenfell/ and runs online rooms: one Room (a Durable Object) per group of friends,
// found by a 5-letter code. A room holds its people in a lobby; when the leader presses Play it runs the match itself
// (the same rules as the game, src/shared, bots in every empty seat) and sends everyone what changed ~20 times a
// second (shared/net.js). Players send only their buttons. People can join a match in progress (they take a bot's
// seat) and leave (a bot carries on).
//
//   npx wrangler dev      then open http://localhost:8787/hearthenfell/

import { makeConfig, PLAYTEST } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { joinSeat, leaveSeat, teamForPeople } from '../src/shared/seats.js';
import { TEAMS, lookFrom } from '../src/shared/data.js';
import { syncCopy, diff, keyframe, gridEdits, mergeInput, takeInput } from '../src/shared/net.js';

const BASE = '/hearthenfell';
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';               // no I or O (they look like 1 and 0)
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === BASE) return Response.redirect(url.origin + BASE + '/' + url.search, 301);
    const path = url.pathname.startsWith(BASE + '/') ? url.pathname.slice(BASE.length) : url.pathname;
    if (path === '/api/ping') return json({ ok: true, online: true });
    if (path === '/api/room' && req.method === 'POST') {
      let code = '';
      const r = crypto.getRandomValues(new Uint8Array(5));
      for (const b of r) code += CODE_ABC[b % CODE_ABC.length];
      return json({ code });
    }
    if (path === '/ws') {
      const code = (url.searchParams.get('room') || '').toUpperCase();
      if (!/^[A-Z]{5}$/.test(code)) return json({ error: 'That room code has 5 letters' }, 400);
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a websocket' }, 426);
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    // the game's files
    const u = new URL(req.url);
    u.pathname = path || '/';
    return env.ASSETS.fetch(new Request(u, req));
  },
};

const STEP = 1000 / 60, SEND_EVERY = 3;                      // 60 rules steps a second, an update every 3 (20 a second)
const MAX_PEOPLE = 12, NAME_MAX = 12;
const cleanName = s => String(s || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, NAME_MAX) || 'Player';

export class Room {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.people = new Map();                                 // socket -> { pid, name, look, leader, fid, held, needKey }
    this.nextPid = 1; this.size = 6; this.phase = 'lobby'; this.m = null; this.timer = 0;
  }
  async fetch(req) {
    const code = new URL(req.url).searchParams.get('room') || '';
    this.code = code.toUpperCase();
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    if (this.people.size >= MAX_PEOPLE) { server.send(JSON.stringify({ t: 'full' })); server.close(1000, 'full'); return new Response(null, { status: 101, webSocket: client }); }
    const p = { pid: this.nextPid++, name: 'Player', look: null, leader: false, fid: 0, held: null, needKey: false, hello: false };
    this.people.set(server, p);
    server.addEventListener('message', e => { try { this.onMessage(server, p, JSON.parse(e.data)); } catch (err) { /* a bad message: ignore it */ } });
    const bye = () => this.leave(server);
    server.addEventListener('close', bye); server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* gone */ } }
  everyone(o) { const s = JSON.stringify(o); for (const ws of this.people.keys()) this.send(ws, s); }
  roomInfo() {
    return { t: 'room', code: this.code, phase: this.phase, size: this.size,
      people: [...this.people.values()].filter(p => p.hello).map(p => ({ pid: p.pid, name: p.name, look: p.look, leader: p.leader })) };
  }
  tellRoom() { const info = this.roomInfo(); for (const [ws, p] of this.people) this.send(ws, { ...info, you: p.pid }); }

  onMessage(ws, p, msg) {
    if (msg.t === 'hello') {
      p.name = cleanName(msg.name); p.look = msg.look && typeof msg.look === 'object' ? msg.look : null; p.hello = true;
      if (![...this.people.values()].some(q => q.leader)) p.leader = true;
      if (this.phase === 'match' && this.m && this.m.phase !== 'over') this.seat(p);   // a match is on: straight in
      this.tellRoom();
    } else if (msg.t === 'size' && p.leader && this.phase === 'lobby' && [2, 4, 6].includes(msg.n)) {
      this.size = msg.n; this.tellRoom();
    } else if (msg.t === 'start' && p.leader && (this.phase === 'lobby' || (this.m && this.m.phase === 'over'))) {
      // the leader's Playtest settings (points to win, bot skill, ...), only the choices the game offers
      const pt = {};
      if (msg.pt && typeof msg.pt === 'object') for (const [k, P] of Object.entries(PLAYTEST)) if (k !== 'teamSize' && P.choices.includes(msg.pt[k])) pt[k] = msg.pt[k];
      this.pt = pt;
      this.start();                                         // (from the results screen too: Play again)
    } else if (msg.t === 'join' && this.phase === 'match' && !p.fid && this.m && this.m.phase !== 'over') {
      this.seat(p);                                         // back into a match that's on
    } else if (msg.t === 'out' && p.fid && this.m) {        // left the match, stays in the room
      const f = this.m.fighters.find(g => g.id === p.fid); if (f && f.ctrl === 'human') leaveSeat(this.m, f);
      p.fid = 0; p.held = null; this.tellRoom();
    } else if (msg.t === 'in' && p.fid && msg.i && typeof msg.i === 'object') {
      p.held = mergeInput(p.held, msg.i);
      if (Number.isFinite(msg.s)) p.seq = msg.s;             // which batch of buttons this was (for the player's own prediction)
    }
  }
  seat(p, team) {
    const m = this.m, f = joinSeat(m, p.name, team);
    if (!f) { this.send([...this.people].find(([, q]) => q === p)[0], { t: 'note', text: 'Every seat is taken by people' }); return; }
    if (p.look) f.look = lookFrom(p.look, TEAMS[f.team]);
    f.party = 1;                                            // everyone in a room came together: gold names
    p.fid = f.id; p.held = null; p.needKey = true;
  }
  start() {
    const people = [...this.people.values()].filter(p => p.hello);
    this.m = createMatch({ seed: (Math.random() * 2 ** 31) | 0, cfg: makeConfig({ ...(this.pt || {}), teamSize: this.size }) });
    const team = teamForPeople(this.m, Math.min(people.length, this.size));   // the room plays together, overflow to rivals
    for (const p of people) this.seat(p, team >= 0 && this.m.fighters.some(f => f.team === team && f.ctrl === 'bot') ? team : undefined);
    this.phase = 'match'; this.sent = syncCopy(this.m); this.seen = {}; gridEdits(this.m, this.seen);
    this.ev = []; this.steps = 0; this.last = Date.now(); this.acc = 0; this.overAt = 0;
    this.tellRoom();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.loop(), 50);
  }
  loop() {
    const m = this.m; if (!m) return;
    const now = Date.now();
    this.acc += Math.min(250, now - this.last); this.last = now;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      const inputs = botInputs(m, {});
      for (const p of this.people.values()) {
        if (!p.fid) continue;
        const f = m.fighters.find(g => g.id === p.fid);
        if (!f || f.ctrl !== 'human') continue;
        const h = p.held;
        inputs[f.id] = f.alive ? (takeInput(h) || {}) : { spawn: (h && h.spawn) || 0, pick: (h && h.pick) || 'sword' };
      }
      stepMatch(m, inputs);
      if (m.events.length) this.ev.push(...m.events.map(e => ({ ...e })));
      this.steps++;
      if (this.steps % SEND_EVERY === 0) this.broadcast();
    }
    if (m.phase === 'over' && !this.overAt) this.overAt = now;
    if (this.overAt && now - this.overAt > 8000) this.end();  // the results are on everyone's screen: back to the room
  }
  broadcast() {
    const m = this.m, cur = syncCopy(m), ops = diff(this.sent, cur), g = gridEdits(m, this.seen);
    this.sent = cur;
    const acks = {};                                        // the last batch of each player's buttons these steps used
    for (const p of this.people.values()) if (p.fid && p.seq !== undefined) acks[p.fid] = p.seq;
    const msg = JSON.stringify({ t: 'd', ops, g, ev: this.ev, tick: m.tick, acks });
    this.ev = [];
    for (const [ws, p] of this.people) {
      if (p.needKey) { p.needKey = false; this.send(ws, { t: 'key', k: keyframe(m), you: p.fid }); }   // joiners: the whole match, as of now
      else if (p.fid) this.send(ws, msg);
    }
  }
  end() {
    clearInterval(this.timer); this.timer = 0;
    this.m = null; this.phase = 'lobby';
    for (const p of this.people.values()) { p.fid = 0; p.held = null; }
    this.tellRoom();
  }
  leave(ws) {
    const p = this.people.get(ws); if (!p) return;
    this.people.delete(ws);
    if (this.m && p.fid) { const f = this.m.fighters.find(g => g.id === p.fid); if (f && f.ctrl === 'human') leaveSeat(this.m, f); }
    if (p.leader) { const next = [...this.people.values()].find(q => q.hello); if (next) next.leader = true; }
    if (!this.people.size) { clearInterval(this.timer); this.timer = 0; this.m = null; this.phase = 'lobby'; return; }
    this.tellRoom();
  }
}
