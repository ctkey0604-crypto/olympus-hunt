// HELPERS: work that would hold up the pictures, done on other cores of the processor. There's one queue; whichever helper is free takes the next job.
// How many: what this computer can spare. The game, the graphics and the speakers keep two cores to themselves; of the rest, up to four. Web: one (school laptops have little to spare).
// They start when there's work and go home when there has been none for a while, so they cost nothing in between. No helpers at all (a browser without them, a Windows program from before 0.21): ask() says null, and whoever asked does it themselves, a little at a time.
const N = () => globalThis.HF_NATIVE, words = () => { if (N()) return N().helper && globalThis.HF_SIDE; const t = typeof document !== 'undefined' && document.getElementById('foleyWorker'); return t && typeof Worker === 'function' && typeof Blob === 'function' && t.textContent; };
export const canSpare = (cores = navigator.hardwareConcurrency || 2, win = !!N()) => (win ? Math.max(1, Math.min(4, Math.floor(cores / 2) - 2)) : 1);      // (cores: as Windows counts them, two for each real one)
const team = [], queue = []; let no = false, bye = null;
export const helpersNow = () => ({ team: team.length, most: canSpare(), waiting: queue.length, done: helpersNow.done || 0 });      // (for tests)
function hire() {
  const code = words(); if (!code) { no = true; return null; } const h = { w: null, job: null };
  try { const at = N() ? '' : URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); h.w = N() ? N().helper(code) : new Worker(at); h.w.onmessage = e => { if (at) URL.revokeObjectURL(at); const j = h.job; h.job = null; helpersNow.done = (helpersNow.done || 0) + 1; if (j) j.ok(e.data); next(); }; h.w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); no = true; const j = h.job; h.job = null; if (j) j.ok(null); for (const q of queue.splice(0)) q.ok(null); sendHome(); }; } catch (e) { no = true; return null; }
  team.push(h); return h;
}
function sendHome() { for (const h of team.splice(0)) h.w.terminate(); }
function next() {
  while (queue.length) { const h = team.find(t => !t.job) || (team.length < canSpare() && hire()); if (!h) break; h.job = queue.shift(); h.w.postMessage(h.job.what); }
  if (no) for (const q of queue.splice(0)) q.ok(null); clearTimeout(bye); if (!queue.length && !team.some(t => t.job)) bye = setTimeout(sendHome, 15000);
}
// what: { foley: name } or { wild: name } (foley_worker.js). first: before everything that's waiting. Gives back { y, sr }, or null when nobody can.
export function ask(what, first = false) { if (no) return Promise.resolve(null); return new Promise(ok => { queue[first ? 'unshift' : 'push']({ what, ok }); next(); }); }
