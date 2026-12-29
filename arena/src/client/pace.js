// EVEN FRAMES. A 120 Hz screen gives a frame 8.3 ms. A mid-range phone makes some and misses others, so the picture comes
// at 8, 17, 8, 17 ms: choppier to look at than a steady 60, and drawing 120 a second heats the phone until it slows
// down. So: on a fast screen (110 Hz or more) that keeps missing, draw every second one instead, and try full speed again
// later. A 60 or 90 Hz screen is never halved.
// Nothing here reads a clock: it's given each frame callback's own time in ms (test/smooth_check.mjs makes them up).

const FAST = 1000 / 110;                                 // a screen quicker than this may be halved
const LOOK = 2000, MISSED = 0.1;                         // missing more than a tenth of its frames over this long (ms): halve
const RETRY = 20000, RETRY_MAX = 640000, GOOD = 60000;   // full speed again after this, twice as long after each failure; this long without one: forgiven

export const newPace = () => ({ last: 0, gaps: [], at: 0, period: 1000 / 60, top: 1000 / 60, half: false, drawn: 0, t: 0, want: 0, lost: 0, wait: RETRY, until: 0, since: 0, all: !!globalThis.HF_NATIVE });      // (all: draw every one, whatever comes. The Windows program: a computer isn't a phone that gets hot, and has a limit of its own in Settings.
// Without it one hitch, rain setting in, put a good computer at half its pictures for 20 seconds to ten minutes: "my PC went down to like 50 frames per second ... my GPU is going to like 40% usage", Connor, 29 Dec)

// A frame callback at ts. True: draw this one.
export function pace(P, ts) {
  const gap = ts - P.last;
  if (P.last && gap < 1) return false;                   // (the same moment twice)
  P.last = ts;
  if (gap > 250 || !P.drawn) { P.drawn = ts; P.t = P.want = P.lost = 0; if (!P.since) P.since = ts; return true; }   // the first, or back from another tab: nothing to learn from
  // The screen's own time between frames: the short end of the last two seconds or so (a missed frame only makes gaps
  // longer). It's looked at again all the time: battery saver takes a 120 Hz screen down to 60.
  P.gaps[P.at++ % 160] = gap;
  if (P.at % 20 === 0) { const s = P.gaps.slice().sort((a, b) => a - b); P.period = s[Math.floor(s.length * 0.15)]; P.top = Math.min(P.top, P.period); }
  if (P.all) { P.drawn = ts; return true; }
  if (P.period > FAST) P.half = false;
  else if (P.half) { if (ts >= P.until) { P.half = false; P.since = ts; P.t = P.want = P.lost = 0; } }
  else {
    const n = Math.max(1, Math.round(gap / P.period));
    P.t += gap; P.want += n; P.lost += n - 1;
    if (ts - P.since > GOOD) P.wait = RETRY;
    if (P.t >= LOOK) {
      if (P.lost > P.want * MISSED) { P.half = true; P.until = ts + P.wait; P.wait = Math.min(RETRY_MAX, P.wait * 2); }
      P.t = P.want = P.lost = 0;
    }
  }
  if (P.half && ts - P.drawn < P.period * 1.5) return false;   // (by the time since the last one drawn, not by counting: a callback that never came would put it out of step)
  P.drawn = ts;
  return true;
}
// How long a drawn frame should last right now (ms).
export const frameTime = P => P.period * (P.half ? 2 : 1);
