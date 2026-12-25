// Two players in one online room against the local server (npx wrangler dev): both join, the leader starts, both get
// the match, buttons move a player, and a player who leaves is replaced by a bot.
//   npx wrangler dev &   then   node test/online_check.mjs [http://127.0.0.1:8787]
// With 'quiet' as well: only the rule that someone who says nothing for 90 s (a lost connection nobody closed) gives
// their fighter to a bot. Start that server with a short wait: npx wrangler dev --var QUIET_MS:4000
import { fromKeyframe, apply, applyGrids } from '../src/shared/net.js';
const BASE = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0;
const fail = s => { problems++; console.log('PROBLEM:', s); };
const { code } = await (await fetch(BASE + '/api/room', { method: 'POST' })).json();
console.log('room', code);
function player(name, hello = {}) {
  const ws = new WebSocket(BASE.replace('http', 'ws') + '/ws?room=' + code);
  const P = { ws, name, room: null, m: null, you: 0, updates: 0, bytes: 0, chat: [], notes: [] };
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', name, ...hello }));
  ws.onmessage = e => {
    const msg = JSON.parse(e.data); P.bytes += e.data.length;
    if (msg.t === 'room') P.room = msg;
    else if (msg.t === 'note') P.notes.push(msg.text);
    else if (msg.t === 'pong') P.pong = performance.now() - msg.c;
    else if (msg.t === 'key') { P.m = fromKeyframe(msg.k); P.you = msg.you; }
    else if (msg.t === 'd' && P.m) { apply(P.m, msg.ops); applyGrids(P.m, msg.g); P.updates++; for (const ev of msg.ev || []) if (ev.type === 'chat') P.chat.push(ev); }
  };
  return P;
}
if (process.argv.includes('quiet')) {
  const a = player('Ann'); await sleep(800); const b = player('Bob'); await sleep(800);
  const beat = setInterval(() => b.ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 1000);
  a.ws.send(JSON.stringify({ t: 'start', pt: { minutes: 15 } })); await sleep(2500);
  const id = a.you, who = () => b.m.fighters.filter(f => f.ctrl === 'human').map(f => f.id), before = who();
  await sleep(12000); clearInterval(beat);
  console.log('played by people:', before.join(' '), '· after Ann said nothing for a while:', who().join(' '));
  if (before.length !== 2 || who().includes(id) || who().length !== 1) fail('a bot should take over from someone who has gone quiet, and only from them');
  console.log(problems ? problems + ' problem(s)' : 'Quiet players give way to a bot'); process.exit(problems ? 1 : 0);
}
const a = player('Ann', { pg: 99, look: { golem: 3, build: 99, fire: 2 } });                       // (Bob's page is from before the Mortar: it says nothing about its age)
await sleep(1200);                                          // Ann first, so she leads (over the internet, at the same moment either could arrive first)
const b = player('Bob');
await sleep(1500);
if (!a.room || a.room.people.length !== 2) fail('both people should be in the room: ' + JSON.stringify(a.room));
if (!a.room.people.find(p => p.name === 'Ann').leader) fail('the first in should lead');
a.ws.send(JSON.stringify({ t: 'size', n: 4 })); await sleep(200);
a.ws.send(JSON.stringify({ t: 'start', pt: { minutes: 15 } }));   // (custom rules: a private match in this room, no matchmaking)
await sleep(3000);
if (!a.m || !b.m) fail('both should have the match');
else {
  const fa = a.m.fighters.find(f => f.id === a.you), fb = a.m.fighters.find(f => f.id === b.you);
  if (!fa || !fb || fa.team !== fb.team) fail('the room should play on one team');
  { const seen = b.m.fighters.find(f => f.id === a.you); if (JSON.stringify(seen && seen.look.skins) !== '[3,0,2,0,0,0,0]') fail('Bob should see Ann’s skins from crates (and not one that doesn’t exist): ' + JSON.stringify(seen && seen.look)); }
  console.log('teams of', a.m.cfg.match.teamSize, '· Ann is', fa && fa.name, 'on team', fa && fa.team, '· updates so far', a.updates);
  if (!b.notes.some(t => t.includes('refresh')) || a.notes.length || !b.m.noMortar) fail('someone on an old page is told to refresh, and nothing their page can’t draw turns up: ' + JSON.stringify([a.notes, b.notes, b.m.noMortar]));
  await sleep(4500);                                         // past the countdown
  const x0 = a.m.fighters.find(f => f.id === a.you).x;
  for (let i = 0; i < 30; i++) { a.ws.send(JSON.stringify({ t: 'in', i: { mx: 1, my: 0, aim: 0 } })); await sleep(33); }
  a.ws.send(JSON.stringify({ t: 'in', i: { mx: 0, my: 0 } })); await sleep(300);
  const x1 = a.m.fighters.find(f => f.id === a.you).x, xb = b.m.fighters.find(f => f.id === a.you).x;
  console.log('Ann walked', Math.round(x1 - x0), 'px; Bob sees her at', Math.round(xb), 'Ann sees herself at', Math.round(x1));
  if (x1 - x0 < 20) fail('buttons should move the player');
  if (Math.abs(xb - x1) > 2) fail('both copies should agree');
  // chat: Ann's team line reaches Bob; nobody gets another team's own lines (bots chat at the start, on every team)
  a.ws.send(JSON.stringify({ t: 'chat', text: 'hello   team' })); await sleep(600);
  const got = b.chat.find(e => e.id === a.you);
  console.log('Bob got Ann\'s line:', got ? got.text : 'nothing', '· lines Ann has seen:', a.chat.length);
  if (!got || got.text !== 'hello team') fail('a team line should reach a teammate, cleaned');
  const myTeam = a.m.fighters.find(f => f.id === a.you).team;
  if (a.chat.some(e => e.team >= 0 && e.team !== myTeam)) fail('another team\'s own lines should not be sent to us');
  // leave the match and come back (Leave, then Join; a phone that lost its connection does the same): same team as Ann
  b.ws.send(JSON.stringify({ t: 'out' })); await sleep(500); b.ws.send(JSON.stringify({ t: 'join' })); await sleep(1500);
  const fb2 = b.m && b.m.fighters.find(f => f.id === b.you);
  if (!fb2 || !fa || fb2.team !== fa.team) fail(`after leaving and joining again Bob should be on Ann's team (${fa && fa.team}), not ${fb2 && fb2.team}`);
  else console.log('left and came back: still on team', fb2.team);
  a.ws.send(JSON.stringify({ t: 'ping', c: performance.now() })); await sleep(800);
  console.log('ping:', a.pong ? Math.round(a.pong) + ' ms' : 'no answer');
  if (!a.pong) fail('the server should answer a ping');
  b.ws.close(); await sleep(800);
  const fbNow = a.m.fighters.find(f => f.id === b.you);
  if (!fbNow || fbNow.ctrl !== 'bot') fail('a bot should take the seat of someone who left');
  if (!a.room || a.room.people.length !== 1) fail('the room should show one person left');
  console.log(`${a.updates} updates, ${(a.bytes / 1024).toFixed(0)} KB in total for Ann`);
  // a dropped connection: Ann (the last one in) loses hers and comes back a few seconds later to her own fighter
  const fa0 = a.m.fighters.find(f => f.id === a.you), keep = { id: fa0.id, team: fa0.team, kills: fa0.kills, x: fa0.x };
  a.ws.close(); await sleep(3000);
  const a2 = player('Ann', { team: keep.team, back: keep.id }); await sleep(2000);
  const fa2 = a2.m && a2.m.fighters.find(f => f.id === a2.you);
  console.log('dropped and back:', fa2 ? `fighter ${fa2.id} (was ${keep.id}), team ${fa2.team}, ${fa2.ctrl}, alive ${fa2.alive}` : 'not in the match');
  if (!fa2 || fa2.id !== keep.id || fa2.ctrl !== 'human' || !fa2.alive) fail('after a dropped connection, the player should get their own fighter back, alive, even with nobody else in the room');
  // the signal goes: the server never hears the old connection close. The same page (sid) on a new one takes over: its
  // own fighter, and no idle copy of the player left behind
  const sid = 'test-' + Math.random().toString(36).slice(2).padEnd(14, 'x');
  a2.ws.close(); await sleep(500);
  const g1 = player('Ann', { team: keep.team, back: keep.id, sid }); await sleep(1500);
  const g2 = player('Ann', { team: keep.team, back: keep.id, sid }); await sleep(1500);   // (g1 is still open)
  const people = g2.m ? g2.m.fighters.filter(f => f.ctrl === 'human') : [];
  console.log('signal lost and back: fighter', g2.you, '(was ' + keep.id + ') · played by people:', people.map(f => f.id).join(' '));
  if (g2.you !== keep.id || people.length !== 1) fail('a new connection from the same page should take its own fighter back and leave no idle copy');
  if (!g2.room || g2.room.people.length !== 1 || !g2.room.people[0].leader) fail('the room should show that player once, still leading: ' + JSON.stringify(g2.room));
  a.ws = g2.ws;
}
a.ws.close();
console.log(problems ? `${problems} problem(s)` : 'Online room works');
process.exit(problems ? 1 : 0);
