// THE WEATHER (Windows). Told by the match's own number, so it's the same for everyone who sees it, and it comes and goes slowly. Only a look and a
// sound: it never slows, hides or helps anybody.
//   rain   how hard it's raining (0 to 1)      wet   how wet the ground is (puddles take a while to come, and longer to go)
//   fog    low mist drifting over the ground     bolt  far-off lightning, lighting everything for a moment (never a hard flash)

import { clamp } from '../shared/util.js';

export const Weather = { rain: 0, wet: 0, fog: 0, bolt: 0, boom: 0, force: null, seed: null, next: 0, at: -9, t: 0 };
const num = (s, k) => { let n = (Math.imul((s | 0) ^ 0x5bd1e995, 0x27d4eb2d) + Math.imul(k, 0x165667b1)) | 0; n = Math.imul(n ^ (n >>> 15), 0x85ebca6b); return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };
const hump = (t, a, b, ramp) => clamp((t - a) / ramp, 0, 1) * clamp((b - t) / ramp, 0, 1);
export function weatherOf(seed, land, t) {
  if (land !== 'green') return { rain: 0, fog: 0, storm: false };
  const r = num(seed, 1), from = 60 + num(seed, 2) * 200, long = 110 + num(seed, 3) * 130;
  if (r < 0.42) return { rain: hump(t, from, from + long, 22) * (0.55 + 0.45 * num(seed, 4)), fog: hump(t, from + long - 30, from + long + 120, 45) * 0.8, storm: r < 0.2 };        // a spell of rain, and mist rising off the ground after it
  if (r < 0.62) return { rain: 0, fog: hump(t, -60, 90 + long, 60), storm: false };                                                                                                  // a misty start
  return { rain: 0, fog: 0, storm: false };
}
export function stepWeather(m, live, dt, calm) {
  const w = Weather, seed = m.seed, land = m.map.land || 'green'; if (w.seed !== seed) { w.seed = seed; w.wet = 0; w.rain = 0; w.bolt = 0; w.next = 0; }
  const now = w.force || weatherOf(seed, land, live); w.rain = now.rain; w.fog = now.fog; w.t += dt; w.boom = 0;
  w.wet = w.force && w.force.wet !== undefined ? w.force.wet : clamp(w.wet + (w.rain > 0.05 ? w.rain * dt / 26 : -dt / 90), 0, 1);
  if (now.storm && w.rain > 0.3 && !calm) { if (!w.next) w.next = w.t + 6 + Math.random() * 12; if (w.t > w.next) { w.at = w.t; w.next = w.t + 16 + Math.random() * 26; w.boom = 1; } }
  const a = w.t - w.at; w.bolt = a > 1.1 || calm ? 0 : (Math.min(1, a / 0.05) * Math.exp(-a * 7) + 0.55 * clamp((a - 0.2) / 0.05, 0, 1) * Math.exp(-Math.max(0, a - 0.25) * 5)) * 0.85;     // it swells and fades: two soft pulses
  if (w.force && w.force.bolt !== undefined) w.bolt = w.force.bolt;
  return w;
}
