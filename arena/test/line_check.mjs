// The sign for a poor connection, tried on made-up lines, minutes of each, without a browser: node test/line_check.mjs      (in the program, over a real slow line: windows/test/line_shot.mjs)
import { newLine, lineSign, SAYS } from '../src/client/line.js'; let bad = 0, s = 7; const ok = (v, t) => { console.log(v ? 'ok  ' : 'FAIL', t); if (!v) bad++; }, rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
// ms: how long an answer takes; an answer every 2 s; at: what else happens at second t. Returns how much of the time each sign showed.
function run(ms, at = () => ({}), secs = 600) { const L = newLine(), N = [0, 0, 0, 0]; let n = 0, pong = 0; for (let i = 0; i < secs * 2; i++) { const t = i / 2; if (i % 4 === 0) { n++; pong = ms(t); } N[lineSign(L, { pong, n, quiet: 0.05, ran: 0, held: 0.02, ...at(t) })]++; } return N.map(v => v / secs / 2); }
let R = run(() => 30 + rnd() * 8); ok(R[0] === 1, 'a good line: never');
R = run(() => (rnd() < 0.05 ? 220 + rnd() * 400 : 60 + rnd() * 40)); ok(R[0] === 1, 'a good line with one late answer in twenty: never (' + R.map(v => v.toFixed(3)) + ')');
R = run(() => 70, t => (t % 60 < 0.5 ? { quiet: 1.4 } : {})); ok(R[0] === 1, 'a second and a half of silence once a minute: never');
R = run(t => (t % 60 < 4 ? 900 : 60), t => (t % 60 < 4 ? { held: 0.9, quiet: 1 } : {})); ok(R[0] === 1, 'the computer itself held up, answers read late: never');
R = run(() => 200 + rnd() * 50); ok(R[1] > 0.9 && !R[2], 'always over 180 ms: "' + SAYS[1] + '" nearly all the time'); R = run(() => 300 + rnd() * 80); ok(R[2] > 0.9, 'always over 260 ms: "' + SAYS[2] + '"');
R = run(() => 60, t => (t > 100 && t < 110 ? { quiet: t - 100 } : {})); ok(R[3] > 0.01 && R[3] < 0.02, 'ten seconds of nothing: "' + SAYS[3] + '" while it lasts, and gone with the first word');
R = run(t => (t < 200 ? 350 : 60)); ok(R[2] > 0.25 && R[2] < 0.4, 'a bad spell that ends: the sign goes with it'); 
R = run(() => 40 + rnd() * 30, () => ({ ran: rnd() < 0.1 ? 0.3 : 0 })); ok(R[0] === 1, 'updates that come unevenly, hidden nearly every time: never');
R = run(() => 60 + rnd() * 60, () => ({ ran: 0.15 + rnd() * 0.2 })); ok(R[1] > 0.9, 'people drawn by guess a quarter of the time: "' + SAYS[1] + '"');
ok(!SAYS.some(t => /your|internet/i.test(t)), 'it blames nobody'); console.log(bad ? `${bad} FAILED` : 'The sign is fair'); process.exit(bad ? 1 : 0);
