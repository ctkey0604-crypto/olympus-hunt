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
import { TEAMS, lookFrom, PAGE } from '../src/shared/data.js';
import { keepSkins } from '../src/shared/save.js';
import { oldPage } from '../src/shared/loot.js';
import { syncCopy, follow, keyframe, gridEdits, newLine, pushInput, takeInputs, lastInput } from '../src/shared/net.js';
import { cleanChat } from '../src/shared/chat.js';

const BASE = '/hearthenfell';
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';               // no I or O (they look like 1 and 0)
const newCode = () => { let c = ''; for (const b of crypto.getRandomValues(new Uint8Array(5))) c += CODE_ABC[b % CODE_ABC.length]; return c; };
const mm = env => env.MM.get(env.MM.idFromName('mm'));
// Which part of the world someone is in, as Cloudflare names them. (Rooms no longer need it: the first person's own
// connection makes a room, near them; see Room.ask.)
function nearTo(cf) {
  const lon = cf ? +cf.longitude : NaN;
  if (!cf || !cf.continent || !Number.isFinite(lon)) return '';
  return { NA: lon < -100 ? 'wnam' : 'enam', SA: 'sam', EU: lon > 20 ? 'eeur' : 'weur', AF: 'afr', OC: 'oc', AS: lon < 60 ? 'me' : 'apac' }[cf.continent] || '';
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === BASE) return Response.redirect(url.origin + BASE + '/' + url.search, 301);
    const path = url.pathname.startsWith(BASE + '/') ? url.pathname.slice(BASE.length) : url.pathname;
    if (path === '/api/ping') return json({ ok: true, online: true });
    if (path === '/api/room' && req.method === 'POST') {
      // a cap on new rooms: 20 a minute from one address (friends make one now and then; a script making thousands can't)
      const ip = req.headers.get('cf-connecting-ip') || 'here', now = Date.now(), seen = (ROOMS_BY_IP.get(ip) || []).filter(t => now - t < 60e3);
      if (seen.length >= 20) return json({ error: 'Too many new rooms. Try again in a minute.' }, 429);
      seen.push(now); ROOMS_BY_IP.set(ip, seen); if (ROOMS_BY_IP.size > 5000) ROOMS_BY_IP.clear();
      let code = '';
      const r = crypto.getRandomValues(new Uint8Array(5));
      for (const b of r) code += CODE_ABC[b % CODE_ABC.length];
      return json({ code });
    }
    if (path.startsWith('/api/friends') || path === '/api/hello' || path === '/api/forget' || path === '/api/save') return friendsApi(req, env, path);
    if (path === '/hub') {                                  // signed in: who's online, invites (one Hub for everyone)
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a websocket' }, 426);
      const me = await who(env, url.searchParams.get('token'));
      if (!me) return json({ error: 'Sign in first' }, 401);
      const u2 = new URL(req.url); u2.searchParams.set('key', me.key); u2.searchParams.set('name', me.name); u2.searchParams.delete('token');
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(new Request(u2, req));
    }
    if (path === '/mm') {                                   // Play: find whoever else is looking for a match right now
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'Expected a websocket' }, 426);
      const u2 = new URL(req.url); u2.searchParams.set('near', nearTo(req.cf));
      return mm(env).fetch(new Request(u2, req));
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
    const res = await env.ASSETS.fetch(new Request(u, req)), to = res.headers.get('Location');
    if (!to || !to.startsWith('/') || path === url.pathname) return res;
    return new Response(null, { status: res.status, headers: { Location: BASE + to } });   // (privacy.html -> privacy: keep people on this side of the site)
  },
};

const ROOMS_BY_IP = new Map();                              // address -> times it made a room in the last minute
const PAST = 130;                                            // updates kept for somebody whose line went quiet: six and a half seconds (about 200 KB a match)
const STEP = 1000 / 60, EVERY = 50;                          // 60 rules steps a second; every 50 ms, the steps due and one update
const MAX_PEOPLE = 12, NAME_MAX = 12;
const cleanName = s => String(s || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, NAME_MAX) || 'Player';

export class Room {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.people = new Map();                                 // socket -> { pid, name, look, leader, fid, line (their buttons), needKey }
    this.nextPid = 1; this.size = 6; this.phase = 'lobby'; this.m = null; this.timer = 0;
  }
  // A matchmade room: its match starts now, with bots in every seat; people come in.
  autoStart(code, size) {
    if (this.auto) return;
    this.code = code; this.size = [2, 4, 6].includes(size) ? size : 6; this.auto = true; this.pt = {};
    this.start();
    this.emptyT = setTimeout(() => { if (![...this.people.values()].some(p => p.fid)) this.stop(); }, 30000);   // nobody came: close
  }
  // Cloudflare starts a room where it's first asked for. The matchmaker used to make each matchmade room, so it ran near
  // the matchmaker, or at best somewhere in the first player's part of the world (a hint): now the matchmaker only names
  // it, and the first person's own connection makes it, at the data centre nearest them. (Live from New York, 22 Dec:
  // 63 ms to a matchmade room against 37 to one made by the player.) A room nobody named is a private room.
  async ask(code) {
    if (this.auto || this.m || !/^[A-Z]{5}$/.test(code)) return;
    try {
      const r = await this.env.MM.get(this.env.MM.idFromName('mm')).fetch('https://mm/made?code=' + code);
      if (r.ok) { const o = await r.json(); this.autoStart(code, o.size); }
    } catch (e) { /* the matchmaker didn't answer: a private room */ }
  }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/auto') { const o = await req.json(); this.autoStart(o.code, o.size); return json({ ok: true }); }   // (made by the matchmaker: kept for older ways in)
    const code = url.searchParams.get('room') || '';
    if (!this.asked) this.asked = this.ask(code.toUpperCase());   // the first person in: is this a match the matchmaker named?
    await this.asked;
    this.code = code.toUpperCase(); this.near = this.near || nearTo(req.cf);
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    const spare = url.searchParams.get('spare');              // somebody's second line (online.js, spareLine): the same updates, their buttons again; nothing else goes over it
    if (spare !== null) {
      const o = spare.length >= 16 && [...this.people.values()].find(q => q.sid === spare); if (!o || !o.fid) { server.close(1000, 'no'); return new Response(null, { status: 101, webSocket: client }); }
      const nth = +url.searchParams.get('nth') || 0; if (nth && nth < (o.nth || 0)) { server.close(1000, 'older'); return new Response(null, { status: 101, webSocket: client }); } o.nth = nth;      // (one they had given up on can still get here after the one that worked: it changes nothing)
      if (o.spare) try { o.spare.close(1000, 'moved'); } catch (e) { /* gone */ } o.spare = server; if (url.searchParams.has('from')) this.catchUp(o, server, +url.searchParams.get('from')); const off = () => { if (o.spare === server) o.spare = null; if (this.people.has(server)) this.leave(server); try { server.close(1000, 'bye'); } catch (e) { /* already closed */ } };
      server.addEventListener('message', e => { try { const g = JSON.parse(e.data); if (this.people.get(server) === o) { this.onMessage(server, o, g); return; } if (g.t === 'main') { if (o.spare === server) this.promote(o); return; } if (g.t === 'ins') o.heard = Date.now(); if (g.t === 'ins' && Array.isArray(g.a) && o.fid) for (const i of g.a.slice(0, 12)) if (i && i.i && typeof i.i === 'object') pushInput(o.line, i); } catch (err) { /* a bad message: ignore it */ } });
      server.addEventListener('close', off); server.addEventListener('error', off); return new Response(null, { status: 101, webSocket: client });
    }
    if (this.people.size >= MAX_PEOPLE) { server.send(JSON.stringify({ t: 'full' })); server.close(1000, 'full'); return new Response(null, { status: 101, webSocket: client }); }
    const p = { pid: this.nextPid++, name: 'Player', look: null, leader: false, fid: 0, line: newLine(), needKey: false, hello: false };
    this.people.set(server, p);
    server.addEventListener('message', e => { try { this.onMessage(server, p, JSON.parse(e.data)); } catch (err) { /* a bad message: ignore it */ } });
    const bye = () => { if (p.spare && p.spare.readyState === 1 && this.people.get(server) === p) this.promote(p); else this.leave(server); try { server.close(1000, 'bye'); } catch (e) { /* already closed */ } };   // (answer a close, so the player's side finishes closing)
    server.addEventListener('close', bye); server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
  // A line that went quiet: the player opened a new one and says how far they'd got (online.js, freshLine). They get every update since then and the match just goes on; the 137 KB of a whole match, and a bot at their buttons, only if it was too long ago.
  catchUp(p, ws, tick) {
    const L = (this.past || []).filter(q => q.tick > tick); if (!this.m || !Number.isFinite(tick) || (L.length && L[0].p > tick)) { this.send(ws, { t: 'lost' }); return; }
    const f = this.m.fighters.find(g => g.id === p.fid), team = f ? f.team : -9; for (const q of L) this.send(ws, q.teams ? q.teams[team] || q.all : q.all);
  }
  // Their second line becomes the one they're on, seat, buttons and all.
  promote(p) { const s = p.spare, had = [...this.people].find(([, q]) => q === p); if (!s || !had) return; p.spare = null; this.people.delete(had[0]); this.people.set(s, p); try { had[0].close(1000, 'moved'); } catch (e) { /* gone */ } }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { /* gone */ } }
  everyone(o) { const s = JSON.stringify(o); for (const ws of this.people.keys()) this.send(ws, s); }
  roomInfo() {
    return { t: 'room', two: 2, code: this.code, phase: this.phase, size: this.size, auto: !!this.auto,
      people: [...this.people.values()].filter(p => p.hello).map(p => ({ pid: p.pid, name: p.name, look: p.look, leader: p.leader })) };
  }
  tellRoom() { const info = this.roomInfo(); for (const [ws, p] of this.people) this.send(ws, { ...info, you: p.pid }); }

  onMessage(ws, p, msg) {
    p.heard = Date.now();
    if (msg.t === 'ping') { this.send(ws, { t: 'pong', c: +msg.c || 0 }); return; }   // the player's ping: straight back
    if (msg.t === 'hello') {
      p.name = cleanName(msg.name); p.look = msg.look && typeof msg.look === 'object' ? msg.look : null; p.hello = true;
      p.lv = Math.max(1, Math.min(99, msg.lv | 0 || 1));
      p.old = !(msg.pg >= PAGE); p.pg = msg.pg | 0;                             // (a page left open from before an update)
      p.party = /^[A-Z]{5}$/.test(msg.party || '') ? msg.party : '';   // (came from a party: they play together, gold names)
      // The same page again, on a new connection: its old one is dead even if nobody told us (a phone that lost its
      // signal). Close that one first, so a bot takes the seat and this person gets it straight back.
      if (typeof msg.sid === 'string' && msg.sid.length >= 16 && msg.sid.length <= 64) {
        p.sid = msg.sid;
        for (const [ows, o] of [...this.people]) if (o !== p && o.sid === p.sid) { const led = o.leader; this.leave(ows); if (led) { for (const q of this.people.values()) q.leader = false; p.leader = true; } try { ows.close(1000, 'moved'); } catch (e) { /* gone */ } }
      }
      if (![...this.people.values()].some(q => q.leader)) p.leader = true;
      if (this.auto && !(this.m && this.m.phase !== 'over')) { this.send(ws, { t: 'back' }); return; }   // a matchmaker's match that's over: back to the lobby
      if (this.phase === 'match' && this.m && this.m.phase !== 'over') this.seat(p, Number.isInteger(msg.team) ? msg.team : undefined, Number.isInteger(msg.back) ? msg.back : 0);   // a match is on: straight in (on the team the matchmaker picked)
      this.tellRoom();
    } else if (msg.t === 'size' && p.leader && this.phase === 'lobby' && [2, 4, 6].includes(msg.n)) {
      this.size = msg.n; this.tellRoom();
    } else if (msg.t === 'start' && p.leader && (this.phase === 'lobby' || (this.m && this.m.phase === 'over'))) {
      // the leader's Playtest settings (points to win, bot skill, ...), only the choices the game offers
      const pt = {};
      if (msg.pt && typeof msg.pt === 'object') for (const [k, P] of Object.entries(PLAYTEST)) if (k !== 'teamSize' && P.choices.includes(msg.pt[k])) pt[k] = msg.pt[k];
      this.pt = pt;
      if (!this.auto && this.phase === 'lobby' && !Object.keys(pt).length && this.env.MM && !this.finding) { this.findMatch(); return; }   // a party: matched with whoever else is playing now
      this.start();                                         // (from the results screen too: Play again)
    } else if (msg.t === 'join' && this.phase === 'match' && !p.fid && this.m && this.m.phase !== 'over') {
      this.seat(p);                                         // back into a match that's on
    } else if (msg.t === 'out' && p.fid && this.m) {        // left the match, stays in the room
      const f = this.m.fighters.find(g => g.id === p.fid); if (f && f.ctrl === 'human') leaveSeat(this.m, f);
      p.fid = 0; p.line = newLine(); this.tellRoom();
    } else if (msg.t === 'chat' && typeof msg.text === 'string') {
      if (p.fid && this.m) { p.say = p.say || []; if (p.say.length < 3) p.say.push({ text: msg.text.slice(0, 200), all: !!msg.all }); }   // in a match: the rules say it (chat.js)
      else if (this.phase === 'lobby') {                   // in the room between matches: straight to everyone in it
        const now = Date.now(); p.chatT = (p.chatT || []).filter(t => now - t < 8000);
        const text = cleanChat(msg.text);
        if (text && p.chatT.length < 5) { p.chatT.push(now); this.everyone({ t: 'chat', pid: p.pid, name: p.name, text }); }
      }
    } else if (msg.t === 'in' && p.fid && msg.i && typeof msg.i === 'object') {
      pushInput(p.line, msg);                               // (played in order, a tick at a time: net.js)
    }
  }
  seat(p, team, back = 0) {   // (back: the fighter this person had before a dropped connection)
    const m = this.m;
    // Back into a match that's on (after Leave, or a dropped connection): your own team again, else the team your
    // friends from this room are on. (It used to be whichever team had the most people, which could split friends.)
    if (team === undefined) {
      const mate = [...this.people.values()].find(q => q !== p && q.fid && (!this.auto || (p.party && q.party)));
      const mf = mate && m.fighters.find(g => g.id === mate.fid);
      team = p.team !== undefined ? p.team : mf ? mf.team : undefined;
      if (team !== undefined && !m.fighters.some(g => g.team === team && g.ctrl === 'bot')) team = undefined;
    }
    let f = joinSeat(m, p.name, team, back);
    if (!f && team !== undefined) f = joinSeat(m, p.name);   // (that team's full of people: any seat)
    if (!f) { this.send([...this.people].find(([, q]) => q === p)[0], { t: 'note', text: 'Every seat is taken by people' }); return; }
    if (p.look) f.look = lookFrom(p.look, TEAMS[f.team]);
    f.lv = p.lv || 1;
    f.party = this.auto ? (p.party ? 1 : 0) : 1;            // people who came together: gold names (strangers from matchmaking: none)
    p.fid = f.id; p.team = f.team; p.line = newLine(); p.needKey = true;
    if (p.old) { oldPage(m, p.pg); this.send([...this.people].find(([, q]) => q === p)[0], { t: 'note', text: 'A new version is out: refresh the page to get it' }); }
  }
  start() {
    const people = [...this.people.values()].filter(p => p.hello);
    this.m = createMatch({ seed: (Math.random() * 2 ** 31) | 0, cfg: makeConfig({ ...(this.pt || {}), teamSize: this.size }) });
    const team = teamForPeople(this.m, Math.min(people.length, this.size));   // the room plays together, overflow to rivals
    for (const p of people) delete p.team;                // (a new match: last match's team doesn't count)
    for (const p of people) this.seat(p, team >= 0 && this.m.fighters.some(f => f.team === team && f.ctrl === 'bot') ? team : undefined);
    this.phase = 'match'; this.sent = syncCopy(this.m); this.seen = {}; gridEdits(this.m, this.seen);
    this.ev = []; this.steps = 0; this.past = []; this.lastTick = this.m.tick; this.last = Date.now(); this.acc = 0; this.overAt = 0;
    this.tellRoom();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.loop(), EVERY);
  }
  loop() {
    const m = this.m; if (!m) return;
    const now = Date.now();
    this.acc += Math.min(250, now - this.last); this.last = now;
    let due = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      const inputs = botInputs(m, {});
      for (const p of this.people.values()) {
        if (!p.fid) continue;
        const f = m.fighters.find(g => g.id === p.fid);
        if (!f || f.ctrl !== 'human') continue;
        const h = f.alive ? null : lastInput(p.line);
        inputs[f.id] = f.alive ? takeInputs(p.line) : { spawn: (h && h.spawn) || 0, pick: (h && h.pick) || 'sword' };
        if (p.say && p.say.length) inputs[f.id].say = p.say.shift();   // one chat line a tick
      }
      stepMatch(m, inputs);
      if (m.events.length) this.ev.push(...m.events.map(e => ({ ...e })));
      this.steps++; due++;
    }
    // One update each time round, for the 2, 3 or 4 steps it was. (It used to be after every 3rd step, so a timer that
    // came round a moment early sent nothing, and that update went out 50 ms late.)
    if (due) this.broadcast();
    // Nobody at the other end (a page says something every 2 s; a tab in the background, at least once a minute): a bot
    // takes over, instead of a fighter standing still for the rest of the match.
    if (this.steps % 300 < due) for (const [ws, p] of [...this.people]) if (p.fid && p.heard && now - p.heard > (+this.env.QUIET_MS || 90e3)) { this.leave(ws); try { ws.close(1001, 'quiet'); } catch (e) { /* gone */ } }
    if (!this.m) return;
    if (m.phase === 'over' && !this.overAt) this.overAt = now;
    if (this.overAt && now - this.overAt > 8000) this.end();  // the results are on everyone's screen: back to the room
  }
  broadcast() {
    const m = this.m, ops = follow(this.sent, m), g = gridEdits(m, this.seen);      // (this.sent: what everyone has now)
    const acks = {};                                        // how far into each player's buttons these steps got
    for (const p of this.people.values()) if (p.fid && p.line.seq !== undefined) acks[p.fid] = p.line.seq;
    const ev = this.ev, base = { t: 'd', ops, g, ev, tick: m.tick, p: this.lastTick, acks }; this.lastTick = m.tick;   // (p: the update before this one)
    // Team chat goes only to that team: when there's any, each team gets its own copy of the update.
    const teamLines = ev.some(e => e.type === 'chat' && e.team >= 0), only = team => JSON.stringify({ ...base, ev: ev.filter(e => e.type !== 'chat' || e.team < 0 || e.team === team) });
    const said = { p: base.p, tick: m.tick, all: teamLines ? only(-9) : JSON.stringify(base), teams: teamLines ? Object.fromEntries([...new Set(m.fighters.map(f => f.team))].map(t => [t, only(t)])) : null }, msgFor = team => (said.teams && said.teams[team]) || said.all;
    this.past.push(said); while (this.past.length > PAST) this.past.shift();
    this.ev = [];
    for (const [ws, p] of this.people) {
      if (p.needKey) { p.needKey = false; this.send(ws, { t: 'key', k: keyframe(m), you: p.fid }); }   // joiners: the whole match, as of now
      else if (p.fid) { const f = m.fighters.find(g => g.id === p.fid); const s = msgFor(f ? f.team : -9); this.send(ws, s); if (p.spare) this.send(p.spare, s); }
    }
  }
  stop() {
    clearInterval(this.timer); this.timer = 0; clearTimeout(this.emptyT); this.m = null; this.phase = 'lobby';
    if (this.auto) try { mm(this.env).fetch('https://mm/done', { method: 'POST', body: JSON.stringify({ code: this.code }) }); } catch (e) { /* fine */ }   // (no more joining it)
  }
  // The party's leader pressed Play: the matchmaker puts the party in a match with whoever else is looking (as one
  // team: everyone else is an enemy), and everyone here is told where to go.
  async findMatch() {
    const people = [...this.people.values()].filter(p => p.hello);
    this.finding = true; this.phase = 'finding'; this.tellRoom();
    let go = null;
    try { go = await (await mm(this.env).fetch('https://mm/party', { method: 'POST', body: JSON.stringify({ size: this.size, n: people.length, code: this.code, near: this.near }) })).json(); } catch (e) { go = null; }
    this.finding = false; this.phase = 'lobby';
    if (!go || !go.code) { this.start(); return; }          // (no matchmaker: play here, as before)
    for (const [ws, p] of this.people) if (p.hello) this.send(ws, { t: 'move', code: go.code, team: go.team, party: this.code });
    this.tellRoom();
  }
  end() {
    clearInterval(this.timer); this.timer = 0;
    if (this.auto) {                                        // a matchmaker's room: everyone goes back to the lobby (and their party)
      try { mm(this.env).fetch('https://mm/done', { method: 'POST', body: JSON.stringify({ code: this.code }) }); } catch (e) { /* fine */ }
      for (const ws of this.people.keys()) this.send(ws, { t: 'back' });
      this.stop(); return;
    }
    this.m = null; this.phase = 'lobby';
    for (const p of this.people.values()) { p.fid = 0; p.line = newLine(); }
    this.tellRoom();
  }
  leave(ws) {
    const p = this.people.get(ws); if (!p) return;
    this.people.delete(ws); if (p.spare) { try { p.spare.close(1000, 'bye'); } catch (e) { /* gone */ } p.spare = null; }
    if (this.m && p.fid) { const f = this.m.fighters.find(g => g.id === p.fid); if (f && f.ctrl === 'human') leaveSeat(this.m, f); }
    if (p.leader) { const next = [...this.people.values()].find(q => q.hello); if (next) next.leader = true; }
    if (!this.people.size) {
      // Everyone's gone: the matchmaker stops sending people here at once; the match waits 15 s for someone whose
      // connection dropped to come back to their seat, then closes.
      if (this.auto) try { mm(this.env).fetch('https://mm/done', { method: 'POST', body: JSON.stringify({ code: this.code }) }); } catch (e) { /* fine */ }
      clearTimeout(this.emptyT);
      this.emptyT = setTimeout(() => { if (this.people.size) return; if (this.auto) this.stop(); else { clearInterval(this.timer); this.timer = 0; this.m = null; this.phase = 'lobby'; } }, this.m ? 15000 : 0);
      return;
    }
    this.tellRoom();
  }
}


// ---------------- matchmaking ----------------
// Play, online: whoever else presses Play in the next few seconds (with the same team size) goes in the same match,
// each party (or person on their own) on a different team, so people who didn't come together are always enemies;
// bots fill every other seat. More parties than teams: another match. Someone pressing Play while a match is in its
// first minutes joins it, on a team with no people on it yet. Nobody else about: a match with bots, which others can
// still join for a while. (Connor, 16 Dec: at school, whoever's playing at the same time should be up against him.)
const WINDOW = 4000, MM_TEAMS = 3, LATE = 4 * 60e3;
export class Matchmaker {
  constructor(state, env) { this.env = env; this.wait = []; this.open = []; this.timer = 0; this.made = new Map(); }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/made') {                         // a room's first person came in: did we name it? (and what size)
      const o = this.made.get(url.searchParams.get('code') || '');
      return o ? json({ size: o.size }) : json({ no: true }, 404);
    }
    if (url.pathname === '/done') { const { code } = await req.json(); this.open = this.open.filter(o => o.code !== code); return json({ ok: true }); }
    if (url.pathname === '/party') {                       // a party's room asks (it waits for the answer)
      const o = await req.json();
      return new Promise(res => this.add({ size: o.size, n: o.n, near: o.near, party: o.code, alive: () => true, reply: r => { if (r.t === 'go') res(json(r)); } }));
    }
    const size = +url.searchParams.get('size');
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    const u = { size: [2, 4, 6].includes(size) ? size : 6, n: 1, near: url.searchParams.get('near') || '', open: true, alive: () => u.open,
      reply: r => { try { server.send(JSON.stringify(r)); } catch (e) { u.open = false; } } };
    const bye = () => { u.open = false; this.wait = this.wait.filter(w => w !== u); };
    server.addEventListener('close', bye); server.addEventListener('error', bye);
    this.add(u);
    return new Response(null, { status: 101, webSocket: client });
  }
  add(u) {
    const now = Date.now();
    this.open = this.open.filter(o => now - o.at < LATE);
    const o = this.open.find(x => x.size === u.size && x.free.length);   // a match that started a moment ago: join it, as an enemy
    if (o) { const team = o.free.shift(); u.reply({ t: 'go', code: o.code, team, late: true }); return; }
    this.wait.push(u);
    u.reply({ t: 'wait', ms: WINDOW, others: this.wait.length - 1 });
    for (const w of this.wait) if (w !== u && w.size === u.size) w.reply({ t: 'wait', others: this.wait.filter(x => x.size === u.size).length - 1 });
    if (!this.timer) this.timer = setTimeout(() => this.form(), WINDOW);
  }
  async form() {
    this.timer = 0;
    const all = this.wait.filter(u => u.alive()); this.wait = [];
    for (const size of [2, 4, 6]) {
      const group = all.filter(u => u.size === size);
      for (let i = 0; i < group.length; i += MM_TEAMS) {     // one party per team; more parties than teams: another match
        const units = group.slice(i, i + MM_TEAMS), code = newCode(), now = Date.now();
        for (const [k, v] of this.made) if (now - v.at > LATE + 60e3) this.made.delete(k);
        this.made.set(code, { size, at: now });             // named, not made: the first person in makes it, near them (Room.ask)
        units.forEach((u, team) => u.reply({ t: 'go', code, team, others: units.length - 1 }));
        this.open.push({ code, size, at: Date.now(), free: [...Array(MM_TEAMS).keys()].slice(units.length) });
      }
    }
  }
}

// ---------------- accounts and friends ----------------
// Who someone is: their InspiraPixel sign-in (the same as Olympus Hunt's). The page sends the token Olympus Hunt saved
// in the browser; this server asks Olympus Hunt's own public "who is this?" (/api/me) and remembers the answer for a
// few minutes. Hearthenfell never sees passwords and never reads or writes Olympus Hunt's database.
// (OH_API "stub", for testing on this computer: a token "test:Name" is Name.)
const WHO = new Map();
async function who(env, token) {
  token = String(token || '');
  if (!token || token.length > 200) return null;
  const hit = WHO.get(token);
  if (hit && hit.until > Date.now()) return hit.me;
  let name = null;
  if ((env.OH_API || '') === 'stub') name = token.startsWith('test:') ? cleanName(token.slice(5)) : null;
  else {
    try {
      const r = await fetch((env.OH_API || 'https://olympushunt.com') + '/api/me', { headers: { Authorization: 'Bearer ' + token } });
      if (r.ok) name = (await r.json()).name || null;
    } catch (e) { name = null; }
  }
  const me = name ? { name, key: name.toLowerCase() } : null;
  WHO.set(token, { me, until: Date.now() + (me ? 5 : 1) * 60e3 });
  if (WHO.size > 5000) WHO.clear();
  return me;
}
// Hearthenfell's own database (not Olympus Hunt's): profiles (who has played, their look), friends, requests, saves (progress).
let tablesReady = false;
async function tables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS profiles (key TEXT PRIMARY KEY, name TEXT NOT NULL, look TEXT, seen INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a, b))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS requests (src TEXT NOT NULL, dst TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (src, dst))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS saves (key TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL, ids TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
  tablesReady = true;
}
const hub = env => env.HUB.get(env.HUB.idFromName('hub'));
// How many letters to change to turn one name into the other (for "did you mean").
function dist(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// Your progress (shared/save.js says what's in it and how two copies join; the page does the joining). Every save has a number: a page sends what it wants kept and
// the number it started from, and if somebody else (your phone) saved in between, it gets that one back to join with its own first. `ids`: the last
// few saves that got here, so a page that never heard back can tell. (It can't check that you really won those matches: the page counts them.)
const SAVED = new Map();                                    // key -> times it saved in the last minute
async function saveApi(req, env, key) {
  const now = Date.now(), DB = env.DB;
  const row = async () => { const r = await DB.prepare('SELECT rev, data, ids FROM saves WHERE key = ?').bind(key).first(); return r ? { rev: r.rev, data: JSON.parse(r.data), ids: JSON.parse(r.ids) } : { rev: 0, data: null, ids: [] }; };
  if (req.method === 'GET') return json(await row());
  if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
  const seen = (SAVED.get(key) || []).filter(t => now - t < 60e3); if (seen.length >= 40) return json({ error: 'Saving too often. Try again in a minute.' }, 429);
  seen.push(now); if (SAVED.size > 5000) SAVED.clear(); SAVED.set(key, seen);
  const text = await req.text(); if (text.length > 12000) return json({ error: 'Too big' }, 413);
  let b; try { b = JSON.parse(text); } catch (e) { b = null; }
  if (!b || !Number.isInteger(b.rev) || b.rev < 0 || typeof b.id !== 'string' || !/^[a-z0-9]{4,16}$/.test(b.id) || !b.data || typeof b.data !== 'object') return json({ error: 'Not a save' }, 400);
  const was = await row(), data = JSON.stringify(keepSkins(b.data, was.data));
  if (was.rev === b.rev) {
    const ids = JSON.stringify([...was.ids, b.id].slice(-20));
    const r = b.rev ? await DB.prepare('UPDATE saves SET rev = rev + 1, data = ?, ids = ?, at = ? WHERE key = ? AND rev = ?').bind(data, ids, now, key, b.rev).run()
      : await DB.prepare('INSERT OR IGNORE INTO saves (key, rev, data, ids, at) VALUES (?, 1, ?, ?, ?)').bind(key, data, ids, now).run();
    if (r.meta && r.meta.changes) return json({ ok: true, rev: b.rev + 1 });
  }
  return json({ clash: true, ...(await row()) });
}
async function friendsApi(req, env, path) {
  const h = req.headers.get('Authorization') || '', me = await who(env, h.startsWith('Bearer ') ? h.slice(7).trim() : '');
  if (!me) return json({ error: 'Sign in with your InspiraPixel account first' }, 401);
  await tables(env);
  if (path === '/api/save') return saveApi(req, env, me.key);
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  const now = Date.now(), DB = env.DB;
  const profile = async key => DB.prepare('SELECT key, name FROM profiles WHERE key = ?').bind(key).first();
  const poke = async (keys) => { try { await hub(env).fetch('https://hub/poke', { method: 'POST', body: JSON.stringify({ keys }) }); } catch (e) { /* fine */ } };
  if (path === '/api/hello') {                              // "I'm here": keeps a profile so friends can find you by name
    const look = body.look && typeof body.look === 'object' ? JSON.stringify(body.look).slice(0, 400) : null;
    await DB.prepare('INSERT INTO profiles (key, name, look, seen) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET name = excluded.name, look = COALESCE(excluded.look, profiles.look), seen = excluded.seen')
      .bind(me.key, me.name, look, now).run();
    return json({ name: me.name });
  }
  if (path === '/api/forget' && req.method === 'POST') {   // Delete my online profile: everything this server keeps about you
    const was = ((await DB.prepare('SELECT b FROM friends WHERE a = ? UNION SELECT dst FROM requests WHERE src = ? UNION SELECT src FROM requests WHERE dst = ?').bind(me.key, me.key, me.key).all()).results || []).map(r => Object.values(r)[0]);
    await DB.batch([DB.prepare('DELETE FROM friends WHERE a = ? OR b = ?').bind(me.key, me.key),
      DB.prepare('DELETE FROM requests WHERE src = ? OR dst = ?').bind(me.key, me.key),
      DB.prepare('DELETE FROM saves WHERE key = ?').bind(me.key),
      DB.prepare('DELETE FROM profiles WHERE key = ?').bind(me.key)]);
    if (was.length) await poke(was);                        // (their friends lists drop you)
    return json({ ok: true });
  }
  if (path === '/api/friends' && req.method === 'GET') {
    const fr = (await DB.prepare('SELECT p.key, p.name FROM friends f JOIN profiles p ON p.key = f.b WHERE f.a = ? ORDER BY p.name').bind(me.key).all()).results || [];
    const inc = (await DB.prepare('SELECT p.name FROM requests r JOIN profiles p ON p.key = r.src WHERE r.dst = ? ORDER BY r.at DESC LIMIT 30').bind(me.key).all()).results || [];
    const out = (await DB.prepare('SELECT p.name FROM requests r JOIN profiles p ON p.key = r.dst WHERE r.src = ? ORDER BY r.at DESC LIMIT 30').bind(me.key).all()).results || [];
    let online = {};
    try { online = await (await hub(env).fetch('https://hub/online', { method: 'POST', body: JSON.stringify({ keys: fr.map(f => f.key) }) })).json(); } catch (e) { /* fine */ }
    return json({ me: me.name, friends: fr.map(f => ({ name: f.name, online: !!online[f.key], room: online[f.key] && online[f.key].room || '' })), incoming: inc.map(r => r.name), outgoing: out.map(r => r.name) });
  }
  if (path === '/api/friends/search' && req.method === 'GET') {   // names like what you're typing (people who've played)
    const q = (new URL(req.url).searchParams.get('q') || '').trim().toLowerCase().slice(0, 40);
    if (!q) return json({ names: [] });
    const esc = s => s.replace(/[\\%_]/g, c => '\\' + c), seen = new Set([me.key]), list = [];
    const add = rows => { for (const r of rows || []) if (!seen.has(r.key) && list.length < 6) { seen.add(r.key); list.push(r); } };
    add((await DB.prepare("SELECT key, name FROM profiles WHERE key LIKE ? ESCAPE '\\' ORDER BY seen DESC LIMIT 8").bind(esc(q) + '%').all()).results);   // starts with it
    if (list.length < 6) add((await DB.prepare("SELECT key, name FROM profiles WHERE key LIKE ? ESCAPE '\\' ORDER BY seen DESC LIMIT 8").bind('%' + esc(q) + '%').all()).results);   // has it inside
    if (list.length < 3 && q.length >= 3) {               // a typo: the closest names among people seen lately
      const rows = (await DB.prepare('SELECT key, name FROM profiles ORDER BY seen DESC LIMIT 3000').all()).results || [];
      const near = rows.map(r => ({ r, d: Math.min(dist(q, r.key), dist(q, r.key.slice(0, q.length)) + 1) })).filter(x => x.d <= Math.max(1, Math.floor(q.length / 3)));
      near.sort((a, b) => a.d - b.d); add(near.map(x => x.r));
    }
    const fr = new Set(((await DB.prepare('SELECT b FROM friends WHERE a = ?').bind(me.key).all()).results || []).map(r => r.b));
    return json({ names: list.map(r => ({ name: r.name, friend: fr.has(r.key) })) });
  }
  const other = String(body.name || '').trim().toLowerCase().slice(0, 40);
  if (!other) return json({ error: 'Type a name' }, 400);
  if (other === me.key) return json({ error: 'That’s you' }, 400);
  const them = await profile(other);
  if (path === '/api/friends/add') {
    if (!them) return json({ error: `Nobody called ${body.name} has played Hearthenfell yet` }, 404);
    const already = await DB.prepare('SELECT 1 FROM friends WHERE a = ? AND b = ?').bind(me.key, other).first();
    if (already) return json({ ok: true, friends: true });
    const theyAsked = await DB.prepare('SELECT 1 FROM requests WHERE src = ? AND dst = ?').bind(other, me.key).first();
    if (theyAsked) {                                      // they'd already asked: you're friends now
      await DB.batch([DB.prepare('INSERT OR IGNORE INTO friends (a, b, since) VALUES (?, ?, ?), (?, ?, ?)').bind(me.key, other, now, other, me.key, now),
        DB.prepare('DELETE FROM requests WHERE (src = ? AND dst = ?) OR (src = ? AND dst = ?)').bind(me.key, other, other, me.key)]);
      await poke([other]); return json({ ok: true, friends: true });
    }
    const pending = (await DB.prepare('SELECT COUNT(*) AS n FROM requests WHERE src = ?').bind(me.key).first()).n;
    if (pending >= 50) return json({ error: 'You have 50 requests waiting already' }, 429);
    await DB.prepare('INSERT OR IGNORE INTO requests (src, dst, at) VALUES (?, ?, ?)').bind(me.key, other, now).run();
    await poke([other]); return json({ ok: true, asked: true });
  }
  if (path === '/api/friends/answer') {
    const asked = await DB.prepare('SELECT 1 FROM requests WHERE src = ? AND dst = ?').bind(other, me.key).first();
    if (!asked) return json({ error: 'No request from them' }, 404);
    const stmts = [DB.prepare('DELETE FROM requests WHERE (src = ? AND dst = ?) OR (src = ? AND dst = ?)').bind(other, me.key, me.key, other)];
    if (body.yes) stmts.push(DB.prepare('INSERT OR IGNORE INTO friends (a, b, since) VALUES (?, ?, ?), (?, ?, ?)').bind(me.key, other, now, other, me.key, now));
    await DB.batch(stmts); await poke([other]); return json({ ok: true });
  }
  if (path === '/api/friends/remove') {
    await DB.batch([DB.prepare('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)').bind(me.key, other, other, me.key),
      DB.prepare('DELETE FROM requests WHERE (src = ? AND dst = ?) OR (src = ? AND dst = ?)').bind(me.key, other, other, me.key)]);
    await poke([other]); return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

// The Hub: one object that knows who's signed in and online right now (and which room they're in), and passes invites
// between friends. Nothing here is stored: it's who has the game open.
export class Hub {
  constructor(state, env) { this.env = env; this.socks = new Map(); }      // key -> Set of { ws, name, room }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/online') {
      const { keys } = await req.json(), out = {};
      for (const k of keys || []) { const set = this.socks.get(k); if (set && set.size) out[k] = { room: [...set].map(s => s.room).find(Boolean) || '' }; }
      return json(out);
    }
    if (url.pathname === '/poke') {                       // something about these people's friends changed: they refresh
      const { keys } = await req.json();
      for (const k of keys || []) for (const s of this.socks.get(k) || []) this.say(s.ws, { t: 'friends' });
      return json({ ok: true });
    }
    const key = url.searchParams.get('key'), name = url.searchParams.get('name');
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    const me = { ws: server, name, room: '' };
    if (!this.socks.has(key)) this.socks.set(key, new Set());
    this.socks.get(key).add(me);
    server.addEventListener('message', e => { let msg; try { msg = JSON.parse(e.data); } catch (err) { return; } this.onMessage(key, me, msg); });
    const bye = () => { const set = this.socks.get(key); if (set) { set.delete(me); if (!set.size) { this.socks.delete(key); this.tellFriends(key); } } };
    this.tellFriends(key);                                    // came online
    server.addEventListener('close', bye); server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
  say(ws, o) { try { ws.send(JSON.stringify(o)); } catch (e) { /* gone */ } }
  async tellFriends(key) {                                    // this person's friends who are online refresh their lists
    try {
      await tables(this.env);
      const fr = (await this.env.DB.prepare('SELECT b FROM friends WHERE a = ?').bind(key).all()).results || [];
      for (const f of fr) for (const s of this.socks.get(f.b) || []) this.say(s.ws, { t: 'friends' });
    } catch (e) { /* fine */ }
  }
  async onMessage(key, me, msg) {
    if (msg.t === 'room') {                                 // joined or left a room: friends who are online see it
      me.room = /^[A-Z]{5}$/.test(msg.code || '') ? msg.code : '';
      await this.tellFriends(key);
    }
    else if (msg.t === 'invite' && /^[A-Z]{5}$/.test(msg.code || '')) {
      const to = String(msg.to || '').toLowerCase().slice(0, 40);
      await tables(this.env);
      const ok = await this.env.DB.prepare('SELECT 1 FROM friends WHERE a = ? AND b = ?').bind(key, to).first();
      if (!ok) { this.say(me.ws, { t: 'note', text: 'You can only invite friends' }); return; }
      const set = this.socks.get(to);
      if (!set || !set.size) { this.say(me.ws, { t: 'note', text: 'They’re not online right now' }); return; }
      for (const s of set) this.say(s.ws, { t: 'invited', from: me.name, code: msg.code });
      this.say(me.ws, { t: 'note', text: 'Invite sent' });
    }
  }
}
