// Friends against the local server in test sign-in mode (npx wrangler dev --var OH_API:stub): two people say hello,
// one asks the other, the other accepts, both see each other online, and an invite arrives.
//   node test/friends_check.mjs [http://127.0.0.1:8787]
const BASE = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0; const fail = s => { problems++; console.log('PROBLEM:', s); };
const api = async (tok, path, body) => (await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json();
const A = 'test:Ann' + Date.now() % 1000, B = 'test:Bob' + Date.now() % 1000, an = A.slice(5), bn = B.slice(5);
console.log(await api(A, '/api/hello', { look: { hair: 2 } }), await api(B, '/api/hello', {}));
const no = await (await fetch(BASE + '/api/friends')).json(); if (!no.error) fail('no sign-in should be refused');
const r1 = await api(A, '/api/friends/add', { name: bn }); if (!r1.asked) fail('asking: ' + JSON.stringify(r1));
const r0 = await api(A, '/api/friends/add', { name: 'Nobody' + Date.now() }); if (!r0.error) fail('unknown names should be refused');
let fb = await api(B, '/api/friends'); if (!fb.incoming.includes(an)) fail('Bob should see the request: ' + JSON.stringify(fb));
// Bob is online (a hub socket) and gets told when something changes
const hubB = new WebSocket(BASE.replace('http', 'ws') + '/hub?token=' + encodeURIComponent(B)), gotB = [];
hubB.onmessage = e => gotB.push(JSON.parse(e.data)); await sleep(600);
await api(B, '/api/friends/answer', { name: an, yes: true });
const fa = await api(A, '/api/friends');
if (!fa.friends.some(f => f.name === bn && f.online)) fail('Ann should see Bob as a friend, online: ' + JSON.stringify(fa));
const hubA = new WebSocket(BASE.replace('http', 'ws') + '/hub?token=' + encodeURIComponent(A)), gotA = [];
hubA.onmessage = e => gotA.push(JSON.parse(e.data)); await sleep(600);
hubA.send(JSON.stringify({ t: 'invite', to: bn, code: 'ABCDE' })); await sleep(600);
if (!gotB.some(m => m.t === 'invited' && m.from === an && m.code === 'ABCDE')) fail('Bob should get the invite: ' + JSON.stringify(gotB));
await api(A, '/api/friends/remove', { name: bn });
if ((await api(B, '/api/friends')).friends.length) fail('removing should work both ways');
// typing a name: the closest names of people who've played (a slip of a letter too)
const typo = bn.slice(0, 1) + bn.slice(2), sug = await api(A, '/api/friends/search?q=' + encodeURIComponent(bn.slice(0, 3)));
if (!(sug.names || []).some(n => n.name === bn)) fail('typing the start of a name should suggest it: ' + JSON.stringify(sug));
const sug2 = await api(A, '/api/friends/search?q=' + encodeURIComponent(typo));
if (!(sug2.names || []).some(n => n.name === bn)) fail('a name with a letter missing should still find it: ' + JSON.stringify(sug2));
// Delete my online profile: Ann's name, look, friends and requests are gone from the server
await api(A, '/api/friends/add', { name: bn }); await api(B, '/api/friends/answer', { name: an, yes: true });
await api(B, '/api/friends/add', { name: an });
if (!(await api(B, '/api/friends')).friends.some(f => f.name === an)) fail('friends again before forgetting');
const fg = await api(A, '/api/forget', {}); if (!fg.ok) fail('forget: ' + JSON.stringify(fg));
const fbB = await api(B, '/api/friends');
if (fbB.friends.some(f => f.name === an) || fbB.incoming.includes(an) || fbB.outgoing.includes(an)) fail('after forgetting, Bob should not see Ann at all: ' + JSON.stringify(fbB));
const sug3 = await api(B, '/api/friends/search?q=' + encodeURIComponent(an.slice(0, 3)));
if ((sug3.names || []).some(n => n.name === an)) fail('after forgetting, Ann\'s name should not be suggested');
if (!(await api(B, '/api/friends/add', { name: an })).error) fail('after forgetting, Ann\'s name should not be found');
hubA.close(); hubB.close();
console.log(problems ? `${problems} problem(s)` : 'Friends work: request, accept, online, invite, remove, name suggestions, delete my online profile');
process.exit(problems ? 1 : 0);
