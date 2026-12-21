// Matchmaking against the local server (npx wrangler dev): people pressing Play at the same time land in one match,
// each on a different team; someone a moment later joins it on a free team; a party stays together on one team and
// everyone else is an enemy; after the match a party goes back to its own room.
//   npx wrangler dev &   then   node test/mm_check.mjs [http://127.0.0.1:8787]
import { fromKeyframe } from '../src/shared/net.js';
const BASE = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell', WS = BASE.replace('http', 'ws');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0;
const fail = s => { problems++; console.log('PROBLEM:', s); };
const search = size => new Promise(res => { const ws = new WebSocket(`${WS}/mm?size=${size}`); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'go' || m.t === 'solo') { ws.close(); res(m); } }; });
// join a match room with the team the matchmaker gave; resolves with that person's team in the match
const enter = (code, name, team, party) => new Promise(res => {
  const ws = new WebSocket(`${WS}/ws?room=${code}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', name, team, party }));
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'key') { const g = fromKeyframe(m.k), f = g.fighters.find(x => x.id === m.you); res({ ws, team: f && f.team, party: f && f.party }); } else if (m.t === 'back') res({ ws, back: true }); };
});
const size = 4 + 0 * Math.random();
// 1. two at once
const [a, b] = await Promise.all([search(size), search(size)]);
console.log('two at once:', JSON.stringify(a), JSON.stringify(b));
if (a.t !== 'go' || b.t !== 'go' || a.code !== b.code) fail('two people pressing Play together should get one match');
else if (a.team === b.team) fail('they should be on different teams');
// 2. a moment later: joins that match, on the free team
const c = await search(size);
console.log('a moment later:', JSON.stringify(c));
if (c.code !== a.code || !c.late || c.team === a.team || c.team === b.team) fail('someone a moment later should join that match on the free team');
const [ea, eb, ec] = await Promise.all([enter(a.code, 'Ann', a.team), enter(b.code, 'Bob', b.team), enter(c.code, 'Cy', c.team)]);
console.log('in the match, teams:', ea.team, eb.team, ec.team, '· gold party marks:', ea.party, eb.party, ec.party);
if (new Set([ea.team, eb.team, ec.team]).size !== 3) fail('all three should be on different teams in the match');
if (ea.party || eb.party || ec.party) fail('strangers should not get party marks');
for (const e of [ea, eb, ec]) e.ws.close();
// 3. a party of two and someone on their own, at the same time
const { code: pc } = await (await fetch(BASE + '/api/room', { method: 'POST' })).json();
const member = name => new Promise(res => { const ws = new WebSocket(`${WS}/ws?room=${pc}`); const P = { ws, moves: [] };
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', name })); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'move') P.moves.push(m); }; setTimeout(() => res(P), 600); });
const pa = await member('Pat'); const pb = await member('Quin');
pa.ws.send(JSON.stringify({ t: 'size', n: size })); await sleep(200);
pa.ws.send(JSON.stringify({ t: 'start', pt: { teamSize: size } }));
const solo = await search(size);
await sleep(800);
const mv = pa.moves[0], mv2 = pb.moves[0];
console.log('party moved to:', JSON.stringify(mv), '· solo got:', JSON.stringify(solo));
if (!mv || !mv2 || mv.code !== mv2.code || mv.team !== mv2.team) fail('the whole party should be sent to one match, one team');
else if (solo.code !== mv.code || solo.team === mv.team) fail('the person on their own should be in that match, on another team');
else {
  const [x, y, z] = await Promise.all([enter(mv.code, 'Pat', mv.team, pc), enter(mv.code, 'Quin', mv2.team, pc), enter(solo.code, 'Sol', solo.team)]);
  console.log('in the match, teams:', x.team, y.team, z.team, '· party marks:', x.party, y.party, z.party);
  if (x.team !== y.team || z.team === x.team) fail('party together, the other person an enemy');
  if (!x.party || !y.party || z.party) fail('the party should have gold marks, the stranger none');
  for (const e of [x, y, z]) e.ws.close();
}
pa.ws.close(); pb.ws.close();
// 4. someone plays alone and leaves early: the next person must not be sent into that empty match
{
  const s1 = await search(size);
  const e1 = await enter(s1.code, 'Lone', s1.team);
  if (e1.back) fail('sent into a match everyone had left (bounced back to the lobby)');
  e1.ws.close(); await sleep(600);
  const s2 = await search(size);
  console.log('after a lone player left:', JSON.stringify(s1), '->', JSON.stringify(s2));
  if (s2.code === s1.code) fail('a match everyone left should not take new players (they bounce back to the lobby)');
  if (s2.t === 'go') { const e2 = await enter(s2.code, 'Next', s2.team); if (e2.back) fail('the next person was sent back to the lobby'); e2.ws.close(); }
}
console.log(problems ? `${problems} problem(s)` : 'Matchmaking works: same-moment players are enemies, late ones join a free team, parties stay together');
process.exit(problems ? 1 : 0);
