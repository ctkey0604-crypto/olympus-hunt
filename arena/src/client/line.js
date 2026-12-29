// THE SIGN FOR A POOR CONNECTION, online only: whether it shows, and what it says. No page in here, so it can be tried with made-up lines (test/line_check.mjs).
// It has to be fair. It once came after two bad seconds, one late answer was enough, a busy computer or a server starting again counted as the internet, and it said "Your internet is slow"
// to somebody whose internet wasn't (Connor, 28 Dec). Now: the usual answer counts, not the slowest; five bad seconds; nothing while the computer itself was held up; and it blames nobody.
// And uneven updates only count when you could see it. The game shows everyone else up to a fifth of a second late to hide them, and does it so well that somebody with a fine-looking match was told their connection
// was poor (Connor, 29 Dec): what counts is how much of the time an update still came too late, so people had to be drawn where they were probably going.
export const SAYS = ['', 'Uneven connection', 'Slow connection', 'Waiting for the server'];
export const newLine = () => ({ pongs: [], heard: 0, bad: 0, on: 0, kind: 0, busy: 0, age: 0, rag: 0 });
const middle = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
// Asked every half second. pong: how long the last answer took (ms), n: how many answers so far; quiet: seconds since anything came; ran: how much of the last half second (0 to 1)
// the next update still wasn't there when it was needed; held: the longest the computer itself stood still since the last time (seconds).
export function lineSign(L, { pong, n, quiet, ran, held }) {
  L.age++; if (held > 0.25) L.busy = 6; const busy = L.busy > 0; if (busy) L.busy--;
  if (n !== L.heard) { L.heard = n; if (!busy) { L.pongs.push(pong); if (L.pongs.length > 5) L.pongs.shift(); } }
  L.rag += ((busy ? 0 : ran || 0) - L.rag) * 0.25;
  if (busy || L.age < 12) { L.bad = Math.max(0, L.bad - 1); if (!L.bad) L.on = 0; return L.on; }      // (nor while a match is only just getting going)
  if (quiet > 2.2) { L.bad = 10; return (L.on = 3); } if (L.on === 3) { L.on = 0; L.bad = 0; }      // (nothing at all for over two seconds is plain enough, and over as soon as something comes)
  const usual = L.pongs.length > 2 ? middle(L.pongs) : 0, now = usual > 260 ? 2 : usual > 180 || L.rag > 0.12 ? 1 : 0;
  L.bad = Math.max(0, Math.min(14, L.bad + (now ? 1 : -1))); if (now) L.kind = now; return (L.on = L.bad >= 10 ? L.kind : L.bad > 4 && L.on ? L.kind : 0);
}
