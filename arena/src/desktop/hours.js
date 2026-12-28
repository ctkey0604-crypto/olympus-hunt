// THE LIGHT OF THE DAY (Windows). A match begins in the late afternoon; the sun goes down over it, and by the end the fires are what
// lights the land. Only a look: nobody sees any further or less far for it, and fighters always keep enough light to be seen by.
//   sky, sun    their light (1 is a bright day)    dir   where the sun stands (left, toward you, up)
//   shade       the least light anything gets      mist, cloud   how much
//   lift, gain, contrast, satur, edge              the colours, as a film would have them

const v = (...a) => a;
export const HOURS = {
  green: [
    { sky: v(0.40, 0.48, 0.62), sun: v(1.38, 1.02, 0.52), dir: v(-0.84, 0.24, 0.50), shade: 0.48, cloud: 0.5, mist: 0.0, mistCol: v(0.5, 0.5, 0.42), lift: v(0.008, 0.012, 0.034), gain: v(1.03, 1.0, 0.95), contrast: 1.08, satur: 1.10, edge: 0.18, glow: 0.5 },
    { sky: v(0.30, 0.31, 0.54), sun: v(1.5, 0.78, 0.32), dir: v(-0.90, 0.20, 0.36), shade: 0.42, cloud: 0.35, mist: 0.30, mistCol: v(0.30, 0.17, 0.12), lift: v(0.022, 0.008, 0.055), gain: v(1.05, 0.98, 0.94), contrast: 1.09, satur: 1.14, edge: 0.24, glow: 0.55 },
    { sky: v(0.15, 0.21, 0.40), sun: v(0.20, 0.29, 0.50), dir: v(-0.62, 0.30, 0.60), shade: 0.34, cloud: 0.35, mist: 0.36, mistCol: v(0.045, 0.075, 0.15), lift: v(0.010, 0.018, 0.055), gain: v(0.98, 1.0, 1.06), contrast: 1.08, satur: 1.08, edge: 0.32, glow: 0.55 },
  ],
  snow: [
    { sky: v(0.54, 0.585, 0.665), sun: v(0.84, 0.72, 0.56), dir: v(-0.84, 0.20, 0.45), shade: 0.48, cloud: 0.4, mist: 0.10, mistCol: v(0.5, 0.56, 0.66), lift: v(0.0, 0.006, 0.02), gain: v(1.0, 1.0, 1.02), contrast: 1.08, satur: 1.05, edge: 0.18, glow: 0.5 },
    { sky: v(0.27, 0.32, 0.47), sun: v(0.80, 0.49, 0.32), dir: v(-0.90, 0.14, 0.32), shade: 0.40, cloud: 0.3, mist: 0.16, mistCol: v(0.34, 0.28, 0.38), lift: v(0.012, 0.008, 0.040), gain: v(1.03, 0.98, 1.02), contrast: 1.08, satur: 1.10, edge: 0.26, glow: 0.7 },
    { sky: v(0.16, 0.22, 0.38), sun: v(0.16, 0.23, 0.38), dir: v(-0.55, 0.30, 0.72), shade: 0.32, cloud: 0.25, mist: 0.18, mistCol: v(0.14, 0.19, 0.30), lift: v(0.008, 0.016, 0.045), gain: v(0.98, 1.0, 1.05), contrast: 1.08, satur: 1.06, edge: 0.32, glow: 0.85 },
  ],
  desert: [
    { sky: v(0.38, 0.40, 0.46), sun: v(1.02, 0.78, 0.48), dir: v(-0.84, 0.20, 0.50), shade: 0.46, cloud: 0.2, mist: 0.0, mistCol: v(0.7, 0.5, 0.3), lift: v(0.012, 0.008, 0.020), gain: v(1.02, 1.0, 0.96), contrast: 1.07, satur: 1.04, edge: 0.18, glow: 0.5 },
    { sky: v(0.25, 0.22, 0.36), sun: v(1.0, 0.44, 0.20), dir: v(-0.90, 0.14, 0.32), shade: 0.38, cloud: 0.15, mist: 0.08, mistCol: v(0.55, 0.26, 0.16), lift: v(0.022, 0.006, 0.040), gain: v(1.04, 0.97, 0.96), contrast: 1.08, satur: 1.08, edge: 0.26, glow: 0.7 },
    { sky: v(0.15, 0.19, 0.36), sun: v(0.18, 0.23, 0.38), dir: v(-0.55, 0.30, 0.72), shade: 0.32, cloud: 0.1, mist: 0.05, mistCol: v(0.12, 0.14, 0.24), lift: v(0.012, 0.014, 0.050), gain: v(0.99, 1.0, 1.05), contrast: 1.07, satur: 1.04, edge: 0.32, glow: 0.85 },
  ],
};
const mix = (a, b, k) => (Array.isArray(a) ? a.map((q, i) => q + (b[i] - q) * k) : a + (b - a) * k);
// hour: 0 late afternoon, 1 sunset, 2 night
export function lightOf(land, hour) {
  const H = HOURS[land] || HOURS.green, i = Math.min(H.length - 2, Math.max(0, Math.floor(hour))), k = Math.min(1, Math.max(0, hour - i)), a = H[i], b = H[i + 1], out = {};
  for (const n in a) out[n] = mix(a[n], b[n], k);
  return out;
}
