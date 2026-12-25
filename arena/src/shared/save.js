// YOUR SAVE: what an account keeps (level, crates, skins, records, challenges, the look you wear), and how two copies of it become one.
// Every device plays from its own copy and remembers the last one it shared with the server (its "base"). What it did since then is added to
// whatever the server has by now, so a phone and a laptop never overwrite each other or count anything twice. No screen, no storage: the page and
// the server both use this.

import { SKINS, SKIN_KINDS, CUSTOM } from './data.js';
import { levelOf, cratesFor, CRATE_WINS, winsPaid } from './progress.js';

const SAVE_SUMS = ['matches', 'wins', 'kills', 'built', 'xp', 'days'], SAVE_TOPS = ['bestKills', 'top', 'crated', 'cratedWins'];
const SAVE_SKINS = SKIN_KINDS.flatMap(k => SKINS[k].map((s, i) => k + ':' + i).slice(1));
const whole = (v, max = 1e8) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
const isDay = d => (typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) ? d : '');
export const sameSave = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Only what a save should hold, in range and always in the same order (whatever a page sends).
export function cleanSave(o) {
  o = o && typeof o === 'object' ? o : {};
  const out = {}, list = v => { const s = new Set(Array.isArray(v) ? v : []); return SAVE_SKINS.filter(k => s.has(k)); };
  for (const k of [...SAVE_SUMS, 'bestKills']) out[k] = whole(o[k]);
  out.crated = whole(o.crated, 9999); out.cratedWins = Math.min(out.wins, whole(o.cratedWins)); out.top = Math.max(whole(o.top, 9999), levelOf(out.xp).level);
  out.skins = list(o.skins); out.skinsSeen = list(o.skinsSeen);
  out.crates = whole(o.crates, SAVE_SKINS.length - out.skins.length); out.guide = whole(o.guide, 99); out.winDay = isDay(o.winDay);
  const d = o.daily, three = (v, f) => [0, 1, 2].map(i => f(Array.isArray(v) ? v[i] : 0));
  out.daily = d && isDay(d.day) ? { day: d.day, prog: three(d.prog, v => whole(v, 1e6)), done: three(d.done, v => v === true), crate: d.crate === true } : null;
  const L = o.look && typeof o.look === 'object' ? o.look : null, look = {};
  if (L) { for (const k of Object.keys(CUSTOM)) if (Number.isInteger(L[k]) && L[k] >= 0 && L[k] < CUSTOM[k].options.length) look[k] = L[k]; for (const k of SKIN_KINDS) if (Number.isInteger(L[k]) && L[k] > 0 && L[k] < SKINS[k].length) look[k] = L[k]; }
  out.look = Object.keys(look).length ? look : null;
  return out;
}

const paidWins = s => s.cratedWins || winsPaid(s.wins);
// What the server keeps of a save that a page sends: skins never go away, so the ones it had stay (a page from before a skin existed leaves it out).
export function keepSkins(sent, had) {
  const S = cleanSave(sent); if (!had) return S;
  const H = cleanSave(had); return cleanSave({ ...S, skins: [...S.skins, ...H.skins], skinsSeen: [...S.skinsSeen, ...H.skinsSeen], cratedWins: Math.max(S.cratedWins, H.cratedWins) });
}

// base: what this device and the server last agreed on (null: never, so this device's progress joins an account that may have its own).
export function mergeSave(base, mine, theirs) {
  const M = cleanSave(mine), T = cleanSave(theirs), B = base ? cleanSave(base) : null, out = {};
  for (const k of SAVE_SUMS) out[k] = B ? Math.max(0, T[k] + M[k] - B[k]) : Math.max(M[k], T[k]);
  for (const k of SAVE_TOPS) out[k] = Math.max(M[k], T[k]);
  out.skins = [...new Set([...T.skins, ...M.skins])]; out.skinsSeen = [...new Set([...T.skinsSeen, ...M.skinsSeen])];
  if (B) {
    const had = new Set(B.skins), theirsNew = new Set(T.skins.filter(k => !had.has(k))), twice = M.skins.filter(k => theirsNew.has(k)).length;   // (the same skin out of a crate on both: that crate back)
    const both = (B.crated ? cratesFor(B.crated, Math.min(M.crated, T.crated)) : 0) + cratesFor(paidWins(B), Math.min(M.cratedWins, T.cratedWins), CRATE_WINS);   // (a level both gave a crate for, or a number of wins: once)
    const day = M.daily && T.daily && M.daily.day === T.daily.day && M.daily.crate && T.daily.crate && !(B.daily && B.daily.day === M.daily.day && B.daily.crate) ? 1 : 0;   // (and a day both finished: once, and its crate)
    out.days = Math.max(0, out.days - day);
    out.crates = T.crates + M.crates - B.crates + twice - both - day;
  } else out.crates = T.crates + Math.min(M.crates, cratesFor(T.crated, M.crated) + cratesFor(paidWins(T), M.cratedWins, CRATE_WINS));   // (never two lots for the same levels or wins)
  out.guide = B && M.guide !== B.guide ? M.guide : B ? T.guide : Math.max(M.guide, T.guide);
  out.winDay = M.winDay > T.winDay ? M.winDay : T.winDay;
  const a = M.daily, b = T.daily;
  out.daily = !a ? b : !b ? a : a.day !== b.day ? (a.day > b.day ? a : b) : { day: a.day, prog: a.prog.map((v, i) => Math.max(v, b.prog[i])), done: a.done.map((v, i) => v || b.done[i]), crate: a.crate || b.crate };
  out.look = B ? (sameSave(M.look, B.look) ? T.look : M.look) : T.look || M.look;
  return cleanSave(out);
}
