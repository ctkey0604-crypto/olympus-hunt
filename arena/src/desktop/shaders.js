// WHAT THE GRAPHICS CHIP DOES (Windows). Everything is worked out on the game's own small picture (about 480 x 270) and only then made
// bigger by a whole number, so light, shadow, water and glow come out in the same square pixels as the drawing.

const HEAD = `#version 300 es
precision highp float; precision highp int;
float bayer(ivec2 p){ p &= 7; int v = 0; for (int i = 0; i < 3; i++) { int s = 2 - i; int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v |= ((x ^ y) << (2 * s + 1)) | (y << (2 * s)); } return (float(v) + 0.5) / 64.0; }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p) * 0.55 + noise(p * 2.03 + 7.1) * 0.29 + noise(p * 4.1 + 3.7) * 0.16; }
vec3 lin(vec3 c){ return c * c * (c * 0.305306 + 0.682171) + c * 0.012523; }
vec3 srgb(vec3 c){ c = max(c, 0.0); return max(1.055 * pow(c, vec3(0.416667)) - 0.055, 0.0); }
`;
export const FULL = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

// 1. WIND AND HEAT: the picture and its shapes, with leaves swayed and the air over fires shimmering. (A pixel asks: which of my neighbours is
// blown here just now?)
export const SWAY = HEAD + `
uniform sampler2D uCol, uGeo; uniform vec2 uAt; uniform vec4 uSeen; uniform float uT, uWind, uGrass; uniform int uFires, uLand, uPushes, uShocks; uniform vec4 uFire[8]; uniform vec4 uPush[16]; uniform vec4 uShock[4];
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGeo;
vec4 geo(ivec2 q){ return texelFetch(uGeo, q, 0); }
int push(ivec2 q, vec4 g){ if (int(g.b * 255.0 / 32.0 + 0.5) != 2) return 0; float h = g.g * 255.0; vec2 w = vec2(q) + uAt; float foot = w.y + h;
  float gust = 0.35 + 0.65 * noise(vec2(w.x * 0.006 - uT * 0.16, foot * 0.01)); float a = sin(uT * 0.62 + foot * 0.13 + w.x * 0.008) * 0.7 + 0.3;   // (a breeze, slow and small, a whole tree leaning as one: it was quick and wide enough to make you queasy, Connor, 27 Dec)
  return int(round(a * gust * uWind * smoothstep(6.0, 44.0, h) * 1.35)); }
// Is this bare ground that things grow on? (told by its colour, so nothing lying on it is ever grown over)
bool grows(ivec2 q, ivec2 z, out vec3 c){ if (q.x < 0 || q.y < 0 || q.x >= z.x || q.y >= z.y) return false; if (geo(q).a > 0.5) return false; c = texelFetch(uCol, q, 0).rgb; return uLand == 0 ? c.g > c.r * 1.12 && c.g > c.b * 1.45 : uLand == 1 ? min(c.r, c.g) > 0.66 : c.r > c.b * 1.35 && c.r > 0.55; }
// Tufts and flowers: a few on every little square of ground, more in some places than others, always the same ones. Only a look: they
// stand no higher than an ankle, and never in front of anybody.
void cover(ivec2 q, ivec2 z, vec3 here, inout vec4 col, inout vec4 g){
  vec2 w = vec2(q) + uAt; vec2 cell = vec2(7.0, 5.0); vec2 at = floor(w / cell); float best = -1.0;
  for (int j = 0; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = at + vec2(float(i), float(j)); float r = hash(id + 3.1), r2 = hash(id * 1.7 + 9.2); vec2 b = id * cell + floor(vec2(r * 7.0, r2 * 5.0)); float up = b.y - w.y; if (up < 0.0 || up > 6.0 || b.y < best) continue;
    float thick = smoothstep(0.34, 0.72, noise(b * 0.021 + 4.0)) * (uLand == 0 ? 0.62 : uLand == 1 ? 0.07 : 0.10) + (uLand == 0 ? 0.05 : 0.0); float r3 = hash(id * 2.3 + 1.7); if (r3 > thick * uGrass) continue;
    vec3 root; if (!grows(ivec2(b - uAt), z, root)) continue;
    float gust = noise(vec2(b.x * 0.010 - uT * 0.24, b.y * 0.016)); float bend = 0.0; for (int k = 0; k < uPushes; k++) { vec4 s = uPush[k]; vec2 d = (b - s.xy) * vec2(1.0, 1.5); float far = length(d); if (far < s.z) bend += (d.x < 0.0 ? -1.0 : 1.0) * (1.0 - far / s.z) * s.w; }      // (grass gives way to feet, swings and blasts)
    bend = clamp(bend, -3.0, 3.0); float lean = floor(((sin(uT * 0.9 + b.x * 0.05 + b.y * 0.04) * 0.3 + gust * 0.9 - 0.2) * uWind + bend * 1.5) * up * 0.42 + 0.5); float x = w.x - b.x - lean; float tall = max(2.0, 3.0 + floor(r2 * 3.0) - floor(abs(bend)));
    bool flower = uLand == 0 && hash(id * 4.31 + 2.7) > 0.74 - 0.30 * max(0.0, uGrass - 1.0) && noise(b * 0.017 + 31.0) > 0.62 - 0.12 * max(0.0, uGrass - 1.0); bool on = false; float tip = up / tall;
    if (abs(x) < 0.5 && up <= tall) on = true; if (abs(x + 1.0 + floor(up * 0.4)) < 0.5 && up <= tall - 1.0 && up > 0.0) on = true; if (abs(x - 1.0 - floor(up * 0.4)) < 0.5 && up <= tall - 2.0 + floor(r3 * 30.0 - floor(r3 * 30.0) + 0.5) && up > 0.0) on = true;
    if (flower) { vec3 pet = hash(id * 5.1) < 0.45 ? vec3(0.95, 0.93, 0.86) : hash(id * 5.1) < 0.75 ? vec3(0.72, 0.60, 0.92) : vec3(0.96, 0.78, 0.42); vec2 d = vec2(x, up - tall); if (abs(d.x) + abs(d.y) < 1.5) { col = vec4(abs(d.x) + abs(d.y) < 0.5 ? vec3(0.93, 0.68, 0.24) : pet, 1.0); g = vec4(136.0 / 255.0, up / 255.0, 32.0 / 255.0, 0.8); best = b.y; continue; } if (up > tall || abs(x) > 0.5) on = false; }
    if (!on) continue; best = b.y; vec3 tone = uLand == 0 ? mix(root * vec3(0.62, 0.70, 0.62), root * vec3(1.26, 1.22, 0.98), clamp(tip, 0.0, 1.0)) : uLand == 1 ? mix(vec3(0.42, 0.40, 0.42), vec3(0.62, 0.55, 0.46), tip) : mix(vec3(0.55, 0.42, 0.24), vec3(0.80, 0.68, 0.38), tip);
    tone *= 1.0 + 0.16 * smoothstep(0.55, 0.9, gust) * tip; col = vec4(tone, 1.0); g = vec4(float((8 << 4) | (8 + int(tip * 3.0))) / 255.0, up / 255.0, 32.0 / 255.0, 0.8);      // (0.8 and not 1: it's grass, so what lies on the ground lies on it too)
  }
}
void main(){
  ivec2 z = textureSize(uCol, 0), q = ivec2(gl_FragCoord.xy); vec2 w = vec2(q) + uAt; ivec2 from = q;
  for (int i = 0; i < uFires; i++) { vec4 f = uFire[i]; vec2 d = w - f.xy; float up = -d.y; if (up > 4.0 && up < f.z && abs(d.x) < f.w * (0.5 + up / f.z)) { float k = (1.0 - up / f.z) * (1.0 - abs(d.x) / (f.w * 1.5)); float s = sin(up * 0.55 - uT * 9.0 + float(i)) + 0.5 * sin(up * 1.1 - uT * 14.0); from.x += int(round(s * k * 0.95)); } }
  for (int i = 0; i < uShocks; i++) { vec4 s = uShock[i]; vec2 d = (w - s.xy) * vec2(1.0, 1.35); float far = length(d), e = 1.0 - abs(far - s.z) / 6.0; if (e > 0.0 && far > 1.0 && int(geo(clamp(q, ivec2(0), z - 1)).b * 255.0 / 32.0 + 0.5) != 4) from -= ivec2(round(d / far * e * s.w)); }      // a heavy blow runs out through the ground (never through a fighter)
  from = clamp(from, ivec2(0), z - 1);
  vec4 g = geo(from); ivec2 best = from; bool found = false;
  if (uWind > 0.0) { for (int i = 1; i <= 3 && !found; i++) for (int s = -1; s <= 1; s += 2) { ivec2 a = from - ivec2(i * s, 0); if (a.x < 0 || a.x >= z.x) continue; vec4 h = geo(a); if (push(a, h) == i * s && (h.g >= g.g || int(g.b * 255.0 / 32.0 + 0.5) == 0)) { best = a; found = true; break; } } }
  oCol = texelFetch(uCol, best, 0); oGeo = geo(best); vec3 here;
  // (grass grows a little past the edges too, most on the left where the sun stands: its shadows reach in, and used to pop up there as you walked)
  if (uGrass > 0.0 && float(q.x) >= uSeen.x - 22.0 && float(q.y) >= uSeen.y - 10.0 && float(q.x) <= uSeen.z + 8.0 && float(q.y) <= uSeen.w + 12.0 && all(equal(best, q)) && grows(q, z, here)) cover(q, z, here, oCol, oGeo);
}`;

// PEAKS: how tall the tallest thing is that throws a shadow, in every block of 8 by 8 pixels. A ray that's already higher than that jumps over the whole block: the same picture to the dot, for a
// fraction of the looking. (After "Maximum Mipmaps for Fast, Accurate, and Scalable Dynamic Height Field Rendering", Tevs, Ihrke and Seidel.)
export const PEAK = HEAD + `
uniform sampler2D uGeo, uMineGeo; uniform vec2 uAt; uniform vec3 uMineAt; out vec4 o;
void main(){
  ivec2 b = ivec2(gl_FragCoord.xy) * 8, z = textureSize(uGeo, 0), mz = textureSize(uMineGeo, 0); float top = 0.0, bare = 0.0;
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
    ivec2 q = b + ivec2(i, j); if (q.x >= z.x || q.y >= z.y) continue; vec4 g = texelFetch(uGeo, q, 0); int k = int(g.b * 255.0 / 32.0 + 0.5); if (g.a > 0.5 && (k == 1 || k == 2 || k == 4 || k == 6)) { top = max(top, g.g + 0.004); if (g.a > 0.9) bare = max(bare, g.g + 0.004); }
    if (uMineAt.z > 0.5) { ivec2 m = ivec2(vec2(q) + uAt - uMineAt.xy); if (m.x >= 0 && m.y >= 0 && m.x < mz.x && m.y < mz.y) { vec4 n = texelFetch(uMineGeo, m, 0); if (n.a > 0.5) { top = max(top, n.g + 0.004); bare = max(bare, n.g + 0.004); } } }
  }
  o = vec4(top, bare, 0.0, 1.0);      // (red: all of it, green: without the grass, 0: nothing at all)
}`;

// 2. LIGHT. For each pixel: where on the ground it stands, how high it is and which way it faces; then the sky, the sun with its long shadows, and every
// fire near it, each with shadows of its own.
export const LIGHT = HEAD + `
#define MOST 28
uniform sampler2D uCol, uGeo, uFeet, uLow; uniform float uLowK; uniform vec4 uSeen; uniform vec2 uAt, uFeetAt; uniform float uT, uSoft; uniform int uN, uSteps, uSunSteps, uOver, uLand;
uniform vec4 uPos[MOST], uLit[MOST]; uniform vec3 uSky, uSun, uSunDir, uShade; uniform float uCloud, uRain, uWetK, uBolt, uRich;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGlow;
vec4 feet(vec2 w){ return texture(uFeet, (w - uFeetAt) * 0.5 / vec2(textureSize(uFeet, 0))) * 63.75; }
// how much of a light at 'to' reaches 'from', past whatever stands between (0 none, 1 all)
float reach(vec3 from, vec3 to, float skip, int steps, float jit){
  vec3 d = to - from; float far = length(d.xy); if (far < skip + 1.0) return 1.0; float block = 0.0;
  for (int i = 0; i < steps; i++) { float s = (skip + (far - skip - 2.0) * (float(i) + jit) / float(steps)) / far; vec3 p = from + d * s; vec4 f = feet(p.xy); float a = smoothstep(-1.5, 2.5, f.r - p.z) * step(1.5, f.r); block += a * (0.55 + 0.45 * uSoft); if (block > 1.2) break; }
  return 1.0 - clamp(block, 0.0, 1.0);
}
// THE SUN'S SHADOWS ON THE GROUND, cast by what's really drawn. Everything on the picture knows how high each of its pixels is and where it stands (uGeo), so from a spot on the ground this
// goes toward the sun a pixel at a time and looks whether something's there: a tree's own crown and trunk, blown by the wind, a fighter in the middle of a swing. What can't be seen from here
// (behind something, or off the picture) is taken from its footprint instead. 1: in the sun.
// (Before 28 Dec it felt its way through the footprints in a few long steps, with a dot pattern to hide the gaps: speckled bands, people with wedges for shadows, and a second shadow painted on the ground.)
uniform int uSteps_; uniform vec4 uStep[16]; uniform sampler2D uMineGeo, uPeak; uniform float uSkip; uniform vec3 uMineAt; uniform int uRays, uCastSteps, uFireRays, uStand; uniform float uFine, uSpread, uFlame, uStride, uFleck, uRim, uAo; uniform int uPrizes; uniform vec4 uPrize[12];
// (z0: how high over the ground it begins, t0: how far off it starts to look, so nothing shades itself)
float cast(vec2 w, vec3 d, float z0, float t0, float most, int steps, bool grassy){
  vec2 o = w - uAt - vec2(0.0, z0), v = vec2(d.x, d.y - d.z), inv = vec2(abs(v.x) > 0.0001 ? 1.0 / v.x : 100000.0, abs(v.y) > 0.0001 ? 1.0 / v.y : 100000.0), ahead = vec2(v.x > 0.0 ? 8.0 : 0.0, v.y > 0.0 ? 8.0 : 0.0);      // (on the picture a ray is a straight line too: v)
  for (int i = 0; i < steps; i++) {
    float t = t0 + float(i) * uStride; vec2 p = w + d.xy * t; float z = z0 + d.z * t; if (z > 62.0 || t > most) break; vec2 at = floor(vec2(p.x, p.y - z)); ivec2 s = ivec2(at - uAt), n = textureSize(uGeo, 0); bool blind = s.x < 0 || s.y < 0 || s.x >= n.x || s.y >= n.y;
    if (uSkip > 0.5 && !blind) { ivec2 b = s / 8; vec4 pk = texelFetch(uPeak, b, 0); float top = grassy ? pk.r : pk.g; if (top < 0.002 || top * 255.0 < z - 2.5) { vec2 out_ = abs((vec2(b) * 8.0 + ahead - o) * inv); i += max(0, int(ceil((min(out_.x, out_.y) - t) / uStride - 0.001)) - 1); continue; } }      // (nothing here comes up to the ray: on to the next block)
    if (!blind) {
      vec4 g = texelFetch(uGeo, s, 0); int k = int(g.b * 255.0 / 32.0 + 0.5);
      if (g.a > (grassy ? 0.5 : 0.9) && (k == 1 || k == 2 || k == 4 || k == 6)) { float off = at.y + g.g * 255.0 - p.y + 0.5, thick = k == 2 ? (z > 13.0 ? 2.4 : 0.9) : k == 4 ? 1.0 : 1.7; if (abs(off) <= thick) { if (k != 2 || z <= 13.0) return 0.0; return uFleck > 0.0 && noise(vec2(w.x * 0.30 + sin(uT * 0.9 + w.y * 0.05) * 0.5, w.y * 0.42 + uT * 0.12)) > 0.80 - 0.10 * uFleck ? 0.62 : 0.0; } if (off > thick) blind = true; }
    }
    if (uMineAt.z > 0.5) { ivec2 m = ivec2(at - uMineAt.xy), mn = textureSize(uMineGeo, 0); if (m.x >= 0 && m.y >= 0 && m.x < mn.x && m.y < mn.y) { vec4 g = texelFetch(uMineGeo, m, 0); if (g.a > 0.5 && g.b > 0.4 && g.b < 0.6 && abs(at.y + g.g * 255.0 - p.y + 0.5) <= 1.0) return 0.0; } }
    if (blind) { vec4 f = feet(p); if (f.r > z + 1.0 && f.r > 2.0) return 0.0; if (f.b > 5.0 && z > f.g + 1.0 && z < f.b - 2.0) return 0.0; }
  }
  return 1.0;
}
// where a thing meets the ground it's a little darker, all round
float corner(vec2 w){ float s = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 o = vec2(cos(a), sin(a) * 0.7); vec4 n = feet(w + o * 2.5), f = feet(w + o * 5.5); s += step(6.0, n.r) * 0.6 + step(6.0, f.r) * 0.4; } return s / 8.0; }
float sunny(vec3 from, float skip, float jit){
  float open = 1.0; vec3 d = uSunDir; float len = 66.0;
  for (int i = 0; i < uSunSteps; i++) { float t = skip + len * (float(i) + jit) / float(uSunSteps); vec3 p = from + vec3(d.xy, d.z) * t; vec4 f = feet(p.xy); float a = smoothstep(-1.0, 2.0, f.r - p.z) * step(1.5, f.r), b = step(4.0, f.b) * smoothstep(-2.0, 2.0, p.z - f.g) * smoothstep(-2.0, 3.0, f.b - p.z); open = min(open, 1.0 - max(a, b * 0.86)); }
  return open;
}
// Still water is a mirror: what stands by it hangs upside down in it, wavering. (A thing h high shows as far below its foot as it is tall.)
vec4 mirror(ivec2 q, vec2 w, float wob){
  ivec2 z = textureSize(uCol, 0); for (int d = 2; d <= 72; d += 2) { ivec2 a = q - ivec2(int(round(wob * min(1.0, float(d) * 0.1))), d); if (a.y < 0 || a.x < 0 || a.x >= z.x) break; vec4 g = texelFetch(uGeo, a, 0); int k = int(g.b * 255.0 / 32.0 + 0.5); if (g.a < 0.5 || k == 0 || k == 3 || (k == 1 && g.g * 255.0 < 7.0)) continue; if (abs(g.g * 255.0 - float(d) * 0.5) <= 1.6) return vec4(lin(texelFetch(uCol, a, 0).rgb), k == 5 ? 2.0 : 1.0); }
  return vec4(0);
}
// rings spreading where drops land (or a fish rises): how bright this pixel's ring is, and which way it tips the water
float rings(vec2 w, float cell, float rate, float share){
  float s = 0.0; vec2 id0 = floor(w / cell); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 id = id0 + vec2(float(i), float(j)); float n = hash(id * 1.31 + 5.7), tt = uT * rate + n * 17.0, k = fract(tt), turn = floor(tt); if (hash(id + turn * 3.7) > share) continue; vec2 c = (id + 0.15 + 0.7 * vec2(hash(id * 2.1 + turn), hash(id * 3.3 + turn * 1.7))) * cell; float d = length((w - c) * vec2(1.0, 1.7)); s = max(s, step(abs(d - k * cell * 0.62), 0.55) * (1.0 - k)); }
  return s;
}
// How far from the bank a spot on the water is, in pixels (16: far out). Looked for in eight directions, on the bank as it's drawn: what hangs over the water isn't a bank.
bool bank(ivec2 s){ vec4 g = texelFetch(uGeo, s, 0); int k = int(g.b * 255.0 / 32.0 + 0.5); if (g.a < 0.5 || k == 0) return true; vec3 c = texelFetch(uCol, s, 0).rgb; return k == 3 && c.b <= c.r * 1.05; }
float shore(ivec2 q){
  ivec2 z = textureSize(uGeo, 0); float best = 16.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854 + 0.2, last = 0.0; vec2 o = vec2(cos(a), sin(a)); for (int j = 1; j <= 5; j++) { float r = float(j * j) * 0.58 + 0.6; ivec2 s = q + ivec2(round(o * r)); if (r > best || s.x < 0 || s.y < 0 || s.x >= z.x || s.y >= z.y) break; if (bank(s)) { float m = (last + r) * 0.5; float lo = bank(q + ivec2(round(o * m))) ? (last + m) * 0.5 : (m + r) * 0.5; best = min(best, lo); break; } last = r; } }
  return best;
}
void main(){
  vec2 fc = gl_FragCoord.xy / uFine; ivec2 q = ivec2(fc); vec2 sub = uFine > 1.5 ? fract(fc) - 0.5 : vec2(0.0); vec4 c = texelFetch(uCol, q, 0); if (c.a < 0.02 ||      // (sub: where in the art's dot this dot of light is: on Ultra the light is finer than the drawing)
     float(q.x) < uSeen.x - 24.0 || float(q.y) < uSeen.y - 24.0 || float(q.x) > uSeen.z + 24.0 || float(q.y) > uSeen.w + 24.0) {   // (off the screen only its shape is needed; and a little light, for the glow)
     oCol = vec4(0); oGlow = vec4(0); return; }
  vec3 raw = c.rgb / max(c.a, 0.001); vec4 g = texelFetch(uGeo, q, 0); float coal = 0.0;
  if (uLowK > 0.0 && g.a < 0.9) { vec4 d = texelFetch(uLow, q, 0); raw = raw * (1.0 - d.a) + d.rgb; coal = d.a * smoothstep(0.75, 0.95, max(d.r, d.b)) * smoothstep(0.45, 0.65, 1.0 - min(d.r, min(d.g, d.b))); }      // what lies on the ground; coals in it still glow
  vec3 base = lin(raw); vec2 w = vec2(q) + uAt; float dith = bayer(ivec2(gl_FragCoord.xy) + ivec2(mod(uAt * uFine, 8.0)));
  int kind = uOver == 1 ? 1 : int(g.b * 255.0 / 32.0 + 0.5); int nn = int(g.r * 255.0 + 0.5); vec3 N = vec3(float(nn >> 4) / 7.5 - 1.0, float(nn & 15) / 7.5 - 1.0, 0.0);
  float h = g.g * 255.0; float mx = max(raw.r, max(raw.g, raw.b)), mn = min(raw.r, min(raw.g, raw.b)), sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  float self = coal * 0.8;
  if (uOver == 1) { self = smoothstep(0.42, 0.72, sat) * smoothstep(0.55, 0.9, mx); self = max(self, smoothstep(0.93, 1.0, mx) * 0.9); if (raw.g > raw.r * 1.02 && raw.g > raw.b * 1.2 && mx < 0.7) self = 0.0; N = vec3(0, 0.35, 0); h = 12.0; }
  else if (g.a < 0.5 || kind == 0) { // bare ground: its own light and dark marks catch the light a little
    kind = 0; h = 0.0; ivec2 z = textureSize(uCol, 0) - 1; vec3 k = vec3(0.3, 0.59, 0.11); float a = dot(texelFetch(uCol, min(q + ivec2(1,0), z), 0).rgb - texelFetch(uCol, max(q - ivec2(1,0), ivec2(0)), 0).rgb, k), b = dot(texelFetch(uCol, min(q + ivec2(0,1), z), 0).rgb - texelFetch(uCol, max(q - ivec2(0,1), ivec2(0)), 0).rgb, k); N = vec3(-a, -b, 0.0) * 1.7; }
  float soft = 1.0; if (kind == 5) self = 1.0; if (kind == 7) { kind = 4; self = 0.72; soft = 0.26; }      // (an aura shines, but never fogs whoever wears it)
  bool wet = kind == 3 && raw.b > raw.r * 1.05; float pool = 0.0;
  // rain gathers in the low places: puddles, more and wider the longer it's been raining
  if (kind == 0 && uWetK > 0.0) { float low = noise(w * vec2(0.026, 0.050) + 60.0) * 0.72 + noise(w * vec2(0.09, 0.16) + 11.0) * 0.28; pool = smoothstep(0.90 - 0.19 * uWetK, 0.925 - 0.19 * uWetK, low + (dith - 0.5) * 0.015); }
  if (wet) { float r1 = noise(vec2(w.x * 0.16 + uT * 0.5, w.y * 0.42 - uT * 0.35)), r2 = noise(vec2(w.x * 0.3 - uT * 0.7, w.y * 0.8 + uT * 0.4)); N = vec3((r1 - 0.5) * 0.9, (r2 - 0.5) * 0.9, 0.0); h = 0.0; }
  bool body = kind == 4; if (body) dith = 0.5;      // (whoever walks goes THROUGH the dots that soften the light on the ground: on faces and coats they'd crawl. People get smooth light instead)
  N.z = sqrt(max(0.04, 1.0 - dot(N.xy, N.xy))); N = normalize(N);
  vec3 P = vec3(w.x + 0.5 + sub.x, w.y + 0.5 + h + sub.y, h); if (wet) P.z = 0.0; float skip = h > 0.0 || kind > 0 ? 9.0 : 2.5;
  // the sky, and clouds drifting over
  float cloud = uCloud > 0.0 ? smoothstep(0.42, 0.62, fbm(P.xy * 0.0062 + vec2(uT * 0.021, uT * 0.009))) * uCloud : 0.0;
  float ao = kind == 0 ? 1.0 : mix(0.82, 1.0, smoothstep(0.0, 9.0, h));
  vec3 sky = uSky * (0.80 + 0.20 * N.z) * ao; vec3 sum = sky;
  // the sun (or the moon)
  bool flat0 = kind == 0 || wet;
  float steel = uRich > 0.0 && uOver == 0 && (kind == 4 || kind == 1) ? smoothstep(0.20, 0.08, sat) * smoothstep(0.50, 0.72, mx) : 0.0; vec3 gleams = vec3(0);      // (blades and helmets catch every light)
  // ALL THE RAYS, in one place (every other place that shoots them takes the chip's compiler most of a second more, at every start). First the sun, i = -1, then every fire.
  // Neither is a point: a few rays go to different spots of it, so the farther a shadow falls the softer its edge. Which spots differs a little from dot to dot of the GROUND (dith): the few rays blend into one soft edge, and it
  // lies still as you walk. What stands gets its shadows the same way: they climb up walls and over people with the outline of whatever throws them. And by firelight whoever stands there throws the shadow of what they are, sword and all.
  vec3 fire = vec3(0), shine = vec3(0); float sun = 1.0; vec2 wf = w + 0.5 + sub, sunTo = normalize(uSunDir.xy); float sunUp = max(min(uSunDir.z / length(uSunDir.xy), 1.2), 0.36); int many = flat0 ? uRays : kind != 5 && uOver == 0 && uStand > 0 ? (body ? uStand + 4 : uStand) : 0; float wide = body ? uSpread * 2.6 : uSpread;
  for (int i = -1; i < uN; i++) {
    bool day_ = i < 0; int j = max(i, 0); vec3 l = uPos[j].xyz; float R = uPos[j].w; vec3 d = l - P; vec2 flat_ = vec2(d.x, d.y * 1.32); float len = length(vec3(flat_, d.z * 0.8)); if (!day_ && len > R) { if (!wet || abs(d.x) > 14.0 || d.y > 0.0 || -d.y > R) continue; }
    float fall = max(0.0, 1.0 - len / R); fall = fall * fall * (1.0 + 1.6 * exp(-len * 0.07));
    if (!body) fall = floor(fall * 15.0 + (dith - 0.5) * 0.9 + 0.5) / 15.0; if (!day_ && fall <= 0.0 && !wet) continue;
    vec3 dir = normalize(vec3(d.xy, d.z)); float diff = kind == 0 ? 0.42 + 0.58 * max(0.0, dot(N, normalize(vec3(dir.xy, 0.75)))) : 0.12 + 0.95 * max(0.0, dot(N, dir));
    if (uOver == 1) diff = 0.85;
    float open = 1.0; vec2 to = l.xy - wf; float off = length(to); bool lit = !day_ && uLit[j].a > 0.5, traced = lit && uFireRays > 0 && flat0 && len > 12.0; int n = day_ ? many : traced && off >= 23.0 ? (fall * max(uLit[j].r, max(uLit[j].g, uLit[j].b)) > 0.10 ? uFireRays : 1) : 0;
    if (n > 0) {
      float s = 0.0, nf = float(n); vec2 side = day_ ? vec2(-sunTo.y, sunTo.x) : vec2(-to.y, to.x) / off;
      for (int r = 0; r < n; r++) {
        float k = n > 1 ? ((float(r) + dith) / nf - 0.5) * 2.0 : 0.0, k2 = n > 3 ? ((float((r * 2) % n) + 1.0 - dith) / nf - 0.5) * 2.0 : 0.0; vec2 q2 = day_ ? sunTo + side * k * wide : to + side * k * uFlame; float far = length(q2), most = day_ ? 999.0 : far - 21.0;      // (21: the last bit is the fire's own ring of stones)
        s += cast(day_ && !flat0 ? P.xy : wf, vec3(q2 / far, day_ ? sunUp + k2 * wide * 0.9 : (l.z + k * 1.5) / far), day_ && !flat0 ? h : 0.0, !day_ || flat0 ? 1.5 : kind == 2 ? 15.0 : 10.0, most, day_ ? uCastSteps : int(max(0.0, most) / uStride) + 1, day_);
      }
      open = s / nf;
    } else if (day_) open = uSunSteps > 0 ? sunny(P, flat0 ? 2.0 : 10.0, uRays > 0 ? 0.5 : dith) : 1.0;
    else if (lit && !traced && uSteps > 0 && uOver == 0) open = reach(vec3(P.xy, P.z + 1.0), l, skip, uSteps, dith);
    if (day_) { sun = open; continue; }
    if (wet && d.y < 2.0) { float wob = (noise(vec2(w.y * 0.5 - uT * 2.2, l.x)) - 0.5) * 7.0; float s = exp(-abs(d.x + wob) * 0.42) * max(0.0, 1.0 + d.y / (R * 0.9)); shine += uLit[i].rgb * step(dith * 0.9, s) * s * 0.55; }
    fire += uLit[i].rgb * fall * diff * mix(0.06, 1.0, open); if (steel > 0.0) gleams += uLit[i].rgb * fall * open * pow(max(0.0, dot(N, normalize(dir + vec3(0.0, 0.0, 1.0)))), 9.0);
  }
  // the sun (or the moon)
   if (uAo > 0.0 && flat0) sum *= 1.0 - uAo * corner(w + 0.5 + sub); float face = max(0.0, dot(N, normalize(uSunDir))); if (kind == 0) face = mix(face, normalize(uSunDir).z, 0.6);
  if (kind == 2) { sun = mix(sun, 1.0, 0.30 * smoothstep(16.0, 44.0, h)); face = face * 1.25 + 0.10; }
  float day = sun * (1.0 - cloud); sum += uSun * face * day; sum += uBolt * vec3(0.75, 0.85, 1.1) * (0.35 + 0.65 * max(0.0, dot(N, normalize(vec3(0.45, -0.2, 0.7)))));
  // the edge that looks at the sun catches it: gold round a crown at dusk
  if (uRim > 0.0 && kind != 0 && !wet && uOver == 0 && mx > 0.16) { int sx = uSunDir.x < 0.0 ? -1 : 1; ivec2 zz = textureSize(uGeo, 0); float own_ = float(q.y) + h, edge = 0.0; for (int i = 0; i < 3; i++) { ivec2 a = q + (i == 0 ? ivec2(sx * 2, 0) : i == 1 ? ivec2(sx * 2, -1) : ivec2(0, -2)); if (a.x < 0 || a.y < 0 || a.x >= zz.x || a.y >= zz.y) continue; vec4 n = texelFetch(uGeo, a, 0); if (n.a < 0.5 || n.b < 0.06 || float(a.y) + n.g * 255.0 < own_ - 5.0) edge += i == 0 ? 0.6 : 0.3; } sum += uSun * min(edge, 1.0) * uRim * sun * (1.0 - cloud) * (kind == 2 ? 0.8 : 1.0); }
  // every fire
  if (uRich > 0.0 && kind == 2) sum += uSun * vec3(0.52, 0.72, 0.10) * pow(max(0.0, -dot(N.xy, normalize(uSunDir.xy))), 1.5) * day * 0.42;      // (the low sun comes through the leaves on the far side)
  if (uLand == 1 && fire.r > fire.b) fire *= vec3(1.0, 1.0 + 0.55 * smoothstep(0.0, 0.5, body ? (fire.r - fire.b) / max(fire.r, 0.02) : fire.r - fire.b), 0.62);      // (on blue-white snow a red fire's light came out pink: there it's a warm orange. On people by the fire's colour, not by how much of it falls on this dot: half a face went pink)
  sum += fire * (kind == 4 ? 0.9 : 1.0);
  // nobody is ever harder to see than on the web: fighters keep a floor of light under them
  if (kind == 4) sum = max(sum, uShade * 1.12); else sum = max(sum, uShade * 0.62);
  if (kind == 1) for (int i = 0; i < uPrizes; i++) { vec4 z = uPrize[i]; if (w.x >= z.x && w.x <= z.z && w.y >= z.y && w.y <= z.w) sum = max(sum, vec3(1.06, 1.02, 0.94)); }
  vec3 col = base * sum;
  if (steel > 0.0) col += steel * (gleams * 0.75 + uSun * day * 0.30 * pow(max(0.0, dot(N, normalize(normalize(uSunDir) + vec3(0.0, 0.0, 1.0)))), 14.0));
  if (uRich > 0.0) { col += fire * vec3(0.050, 0.038, 0.022) * (kind == 0 ? 1.0 : 0.6);      // (the air round a fire is warm, whatever color the ground is)
    if (kind == 0 && uLand == 1) { float s = hash(w * 0.7311 + 3.3); if (s > 0.9955) col += (uSun * day * 1.5 + uSky * 0.35 + fire * 1.2) * pow(max(0.0, sin(uT * (0.7 + s * 90.0 - floor(s * 90.0)) + hash(w) * 40.0)), 10.0); } }      // snow glitters, here and there, in its own time (it went by where you stood, so walking made it flash)
  if (wet) {
    vec3 body = base; float out_ = 16.0, foam = 0.0;
    if (uRich > 0.0) {      // shallow and clear by the bank, deep farther out; the light in ripples on the bottom, and small waves that break along the edge
      out_ = shore(q) + (noise(w * 0.19 + vec2(uT * 0.22, 0.0)) - 0.5) * 1.8; float low = smoothstep(15.0, 0.5, out_); vec3 clear = uLand == 1 ? vec3(0.30, 0.52, 0.62) : uLand == 2 ? vec3(0.10, 0.44, 0.40) : vec3(0.085, 0.37, 0.38);
      body = mix(base * vec3(0.66, 0.76, 0.92), clear, floor(low * 6.0 + dith) / 6.0 * 0.78); float n1 = noise(w * vec2(0.20, 0.33) + vec2(uT * 0.34, uT * 0.20)), n2 = noise(w * vec2(0.23, 0.36) - vec2(uT * 0.27, uT * 0.31) + 9.0); body *= 1.0 + 0.55 * low * step(0.945, 1.0 - abs(n1 - n2));
      float lap = 0.8 + 1.0 * sin(uT * 0.85 + noise(w * 0.05) * 12.0), run = 1.0 + 6.5 * (1.0 - fract(uT * 0.13 + noise(w * 0.022 + 5.0) * 1.7)); foam = max(step(out_, lap) * 0.62, step(abs(out_ - run), 0.5) * step(0.50, noise(w * vec2(0.17, 0.30) + uT * 0.08)) * 0.42 * (1.0 - run / 9.0));
    }
    vec3 deep = body * (uSky * 0.55 + uSun * 0.18 * day) * (1.0 + 0.35 * uRich); shine *= 1.0 + 0.4 * uRich; float glint = step(0.905 + dith * 0.05, noise(vec2(w.x * 0.21 + uT * 0.32, w.y * 0.75 - uT * 0.21))) * day; col = deep + base * fire * 0.35 + shine + uSun * glint * 0.42 + uSky * 0.10 * step(0.72, noise(vec2(w.x * 0.1 - uT * 0.2, w.y * 0.55 + uT * 0.12))); col += foam * (uSky * 0.62 + uSun * 0.40 * day + fire * 0.5); }
  if (wet || pool > 0.0) {
    float ring = uRain > 0.0 ? rings(w, 11.0, 1.5, 0.15 + 0.4 * uRain) : wet ? rings(w, 34.0, 0.32, 0.16) : 0.0; for (int i = 0; i < uSteps_; i++) { vec2 d = (w - uStep[i].xy) * vec2(1.0, 1.7); float far = length(d), k = uStep[i].z; if (far < 24.0) ring = max(ring, (step(abs(far - 2.0 - k * 19.0), 0.7) + 0.6 * step(abs(far - 1.0 - k * 11.0), 0.6)) * (1.0 - k) * uStep[i].w); }      // (and rings where feet come down)
    vec4 im = mirror(q, w, (noise(vec2(w.y * 0.35 - uT * 1.3, w.x * 0.05)) - 0.5) * (wet ? 3.4 : 1.6) + ring * 2.0);
    vec3 up = uSky * 0.42 + uSun * day * 0.10 + uBolt * vec3(0.5, 0.6, 0.8); vec3 lookAt = im.a > 0.5 ? im.rgb * (im.a > 1.5 ? vec3(1.3) : (uSky * 0.7 + uSun * 0.35 + fire * 0.6)) : up * vec3(0.62, 0.74, 0.86);
    if (wet) col = mix(col, lookAt, im.a > 0.5 ? 0.52 : 0.0) + ring * (uSky * 0.5 + uSun * 0.2);
    else { vec3 gleam = vec3(0); for (int i = 0; i < uN; i++) { vec2 d = uPos[i].xy - w; if (d.y > 2.0 || -d.y > uPos[i].w || abs(d.x) > 10.0) continue; gleam += uLit[i].rgb * exp(-abs(d.x + (noise(vec2(w.y * 0.5 - uT * 1.4, uPos[i].x)) - 0.5) * 4.0) * 0.5) * max(0.0, 1.0 + d.y / uPos[i].w) * 0.5; } col = mix(col, mix(base * sum * 0.55, lookAt, 0.5) + gleam + ring * (uSky * 0.55 + uSun * 0.25 + fire * 0.4), pool * 0.92); }
  } else if (uWetK > 0.0 && kind == 0) { col *= 1.0 - 0.24 * uWetK; if (uRain > 0.0) { vec2 cell = floor(w / vec2(8.0, 6.0)); float n = hash(cell), tt = uT * 3.1 + n * 9.0; vec2 at = floor(vec2(hash(cell + floor(tt)), hash(cell * 1.9 + floor(tt))) * vec2(7.0, 5.0)); vec2 in_ = floor(mod(w, vec2(8.0, 6.0))); if (fract(tt) < 0.24 && n < uRain * 0.75 && abs(in_.x - at.x) + abs(in_.y - at.y) < 0.5) col += uSky * 0.55 + fire * 0.4; } }   // wet ground is darker; a drop splashes here and there
  else if (uWetK > 0.0 && kind != 5) { col *= 1.0 - 0.10 * uWetK; col += uWetK * (uSky * 0.10 + uSun * 0.05 * day) * smoothstep(0.55, 0.95, dot(N, normalize(vec3(-0.3, -0.35, 0.9)))) * (kind == 4 ? 0.4 : 1.0); }
  col = mix(col, base * 1.22 + base * base * 0.42, self);
  oCol = vec4(col * c.a, c.a);
  float hot = max(col.r, max(col.g, col.b)); oGlow = vec4((self * soft * base * 1.25 + (wet ? shine * 0.5 : vec3(0)) + max(vec3(0), col - 0.85) * 0.35 * soft * smoothstep(0.85, 1.6, hot)) * c.a, c.a);
}`;

// (your own fighter has a picture of their own: what shines in it is added to the world's glow, where they stand)
export const PUT = HEAD + `
uniform sampler2D uTex; uniform ivec2 uOff; uniform float uFine; out vec4 o;
void main(){ ivec2 q = ivec2(gl_FragCoord.xy / uFine) - uOff, z = textureSize(uTex, 0); o = q.x < 0 || q.y < 0 || q.x >= z.x || q.y >= z.y ? vec4(0) : vec4(texelFetch(uTex, q, 0).rgb, 0.0); }`;
// 3. GLOW: what shines, spread out softly (twice smaller, across, then down)
export const BLUR = HEAD + `
in vec2 uv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o;
void main(){ vec3 s = texture(uTex, uv).rgb * 0.227; s += (texture(uTex, uv + uStep * 1.385).rgb + texture(uTex, uv - uStep * 1.385).rgb) * 0.316; s += (texture(uTex, uv + uStep * 3.231).rgb + texture(uTex, uv - uStep * 3.231).rgb) * 0.0703; o = vec4(s, 1.0); }`;

// SUNBEAMS: where the low sun gets through between trunks and crowns, the air itself lights up. Only at the edges of shade, or it would be a haze over everything.
export const BEAM = HEAD + `
uniform sampler2D uFeet; uniform vec4 uSeen; uniform vec2 uAt, uFeetAt; uniform vec3 uSunDir; uniform float uT; out vec4 o;
vec4 feet(vec2 w){ return texture(uFeet, (w - uFeetAt) * 0.5 / vec2(textureSize(uFeet, 0))) * 63.75; }
// (Before 29 Dec it took nine long steps toward the sun, begun a little differently at every dot of the SCREEN to hide the gaps. So with every step you took, every patch of light on grass and leaves was shuffled. Now: steps small enough to leave no gaps.)
void main(){
  vec2 px = floor(gl_FragCoord.xy) * 2.0, w = px + uAt + 1.0; if (px.x < uSeen.x - 4.0 || px.y < uSeen.y - 4.0 || px.x > uSeen.z + 4.0 || px.y > uSeen.w + 4.0) { o = vec4(0); return; } float sum = 0.0; vec3 d = uSunDir;
  for (int j = 0; j < 5; j++) { float z = 4.0 + float(j) * 9.0; vec3 a = vec3(w.x, w.y + z, z); float open = 1.0; for (int i = 0; i < 26; i++) { float t = 2.0 + 74.0 * (float(i) + 0.5) / 26.0; vec3 p = a + d * t; vec4 f = feet(p.xy); float b = step(4.0, f.b) * smoothstep(-2.0, 2.0, p.z - f.g) * smoothstep(-2.0, 3.0, f.b - p.z); open = min(open, 1.0 - b); } sum += open; }
  sum /= 5.0; float along = dot(w, normalize(vec2(-d.y, d.x))); float bands = 0.45 + 0.55 * noise(vec2(along * 0.085, uT * 0.07)) * (0.7 + 0.6 * noise(vec2(along * 0.24 + 9.0, uT * 0.11)));
  float edge = smoothstep(0.15, 0.6, sum) * smoothstep(1.0, 0.72, sum); o = vec4(vec3(edge * smoothstep(0.52, 0.80, bands)), 1.0);
}`;

// FIRELIGHT IN THE AIR: smoke and damp near a fire catch its light, and whoever stands in it leaves a dark shaft behind them. Half size (it's soft anyway), and it lies still on the ground.
export const AIR = HEAD + `
#define MOST 28
uniform sampler2D uFeet; uniform vec4 uSeen; uniform vec2 uAt, uFeetAt; uniform float uT; uniform int uN, uAirSteps; uniform vec4 uPos[MOST], uLit[MOST]; out vec4 o;
void main(){
  vec2 px = floor(gl_FragCoord.xy) * 2.0, w = px + uAt + vec2(1.0, 9.0); if (px.x < uSeen.x - 4.0 || px.y < uSeen.y - 4.0 || px.x > uSeen.z + 4.0 || px.y > uSeen.w + 4.0) { o = vec4(0); return; }
  float mix_ = bayer(ivec2(gl_FragCoord.xy) + ivec2(mod(uAt * 0.5, 8.0))); vec3 sum = vec3(0);
  for (int i = 0; i < uN; i++) {
    vec2 d = uPos[i].xy - w; float len = length(d * vec2(1.0, 1.25)), R = uPos[i].w * 1.05, fall = 1.0 - len / R; if (fall <= 0.0) continue; fall = fall * fall * (0.35 + 0.65 * fall);
    float open = 1.0; if (uLit[i].a > 0.5 && len > 16.0) { float far = length(d); for (int k = 0; k < uAirSteps; k++) { float t = (float(k) + mix_) / float(uAirSteps), z = mix(7.0, uPos[i].z, t); vec2 p = w + d * t * (1.0 - 12.0 / far); float h = texture(uFeet, (p - uFeetAt) * 0.5 / vec2(textureSize(uFeet, 0))).r * 63.75; open *= 1.0 - 0.62 * smoothstep(-2.0, 2.0, h - z); } }
    sum += uLit[i].rgb * fall * open;
  }
  float dust = 0.35 + 0.9 * fbm(w * vec2(0.021, 0.034) + vec2(uT * 0.055, -uT * 0.075)); o = vec4(sum * dust, 1.0);
}`;

// 4. TOGETHER: the world, what flies over it, embers, glow and mist, then the colours of the hour. Still on the small picture; once for the
// world and once for your own fighter (uPart 1), who stands at a place of their own between two of its pixels.
export const GRADE = HEAD + `
uniform sampler2D uWorld, uOverT, uGlow, uBits, uBeam, uGeo, uAir; uniform int uPuffs; uniform vec4 uPuff[32], uPuffC[32]; uniform vec2 uRed; uniform float uAirK, uRain, uBeamK, uFog; uniform vec3 uBeamCol, uRainCol, uSmokeCol; uniform vec4 uSmoke[8]; uniform int uSmokes; uniform vec2 uAt, uSize; uniform vec4 uSeen; uniform ivec2 uOff; uniform int uPart; uniform float uFine, uT, uMist, uGrey, uGlowK, uSatur, uContrast, uEdge; uniform vec3 uLift, uGain, uMistCol;
out vec4 o;
void main(){
  ivec2 me = ivec2(gl_FragCoord.xy), q = uPart == 1 ? me + uOff : ivec2(gl_FragCoord.xy / uFine), oq = uPart == 1 ? q * int(uFine) : me; vec4 m = texelFetch(uWorld, me, 0);      // (q: which dot of the art, oq: which dot of the light)
  if (m.a < 0.004) { o = vec4(0); return; } vec3 c = m.rgb / m.a; float dith = bayer(oq + ivec2(mod(uAt * uFine, 8.0))); vec2 fq = uPart == 1 ? vec2(q) + 0.5 : gl_FragCoord.xy / uFine;
  // (rain, fog and mist go easy on anybody standing in them: nobody is ever harder to see for the weather)
  bool body = uPart == 1 || int(texelFetch(uGeo, q, 0).b * 255.0 / 32.0 + 0.5) == 4; if (body) dith = 0.5; float see = uPart == 1 ? 0.35 : int(texelFetch(uGeo, q, 0).b * 255.0 / 32.0 + 0.5) == 4 ? 0.35 : 1.0; bool inside = q.x >= 0 && q.y >= 0 && q.x < int(uSize.x) && q.y < int(uSize.y); vec3 gl = vec3(0);
  if (inside) { vec2 gz = vec2(textureSize(uGlow, 0)) * 2.0; gl = texture(uGlow, fq / gz).rgb * (uPart == 1 ? 0.5 : 1.0);
    // puffs of smoke: billows with a lit side and a dark one, frayed by the air, instead of flat patches. Under the flames, never over them
    for (int i = 0; i < uPuffs; i++) { vec4 p = uPuff[i]; vec2 at = fq + uAt - p.xy, d = at / p.z; float qq = dot(d, d); if (qq > 1.9) continue; float n = fbm(at * (1.9 / (p.z + 3.0)) + p.w * 7.3 + vec2(uT * 0.10, -uT * 0.28));
      float s = smoothstep(0.05, 0.85, 0.82 - qq * 0.80 + (n - 0.5) * 3.0); if (!body) s = floor(s * 7.0 + dith) / 7.0; float l = 0.95 + 0.7 * clamp(-d.y * 0.6 - d.x * 0.35 + (n - 0.5) * 1.6, -0.6, 0.8); c = mix(c, (0.10 + uPuffC[i].rgb * 1.7) * uSmokeCol * 1.5 * l + gl * 0.9, s * uPuffC[i].a * see); }
    vec4 ov = texelFetch(uOverT, oq, 0); c = c * (1.0 - ov.a) + ov.rgb; vec4 bits = texelFetch(uBits, oq, 0); c = c * (1.0 - bits.a) + bits.rgb; c += gl * uGlowK;
    if (uBeamK > 0.0) { float b = texture(uBeam, fq / (vec2(textureSize(uBeam, 0)) * 2.0)).r; b = (body ? b : floor(b * 9.0 + dith) / 9.0) * uBeamK; c = c * (1.0 + b * vec3(1.05, 0.80, 0.30)) + uBeamCol * b * 0.012; }
    if (uAirK > 0.0) { vec3 air = texture(uAir, fq / (vec2(textureSize(uAir, 0)) * 2.0)).rgb; // (several fires add up: it levels off, and it goes easy on what stands in it. In the rain, five fires in one fort made a grey haze over the walls)
      vec3 lit = air * uAirK; int k = uPart == 1 ? 4 : int(texelFetch(uGeo, q, 0).b * 255.0 / 32.0 + 0.5); c += lit / (1.0 + 7.0 * max(lit.r, max(lit.g, lit.b))) * (k == 0 || k == 3 ? 1.0 : 0.45) * see / (1.0 + 1.6 * dot(c, vec3(0.3, 0.59, 0.11))); }
    // smoke going up from every hearth, warm at the foot of it, torn by the wind; thin, and thinner over anybody
    for (int i = 0; i < uSmokes; i++) { vec4 s = uSmoke[i]; vec2 w = vec2(q) + uAt; float up = s.y - w.y; if (up < 9.0 || up > 104.0) continue; float k = up / 104.0, cx = s.x + up * k * 0.42 + sin(uT * 0.6 + up * 0.05 + s.w) * k * 6.0, wide = 3.5 + up * 0.17, off = abs(w.x - cx) / wide; if (off > 1.2) continue;
      float n = fbm(vec2((w.x - cx) * 0.105 + s.w, (w.y + uT * 19.0) * 0.068)), d = smoothstep(0.34, 0.66, n * (1.22 - off * off * 0.85)) * smoothstep(9.0, 24.0, up) * (1.0 - k) * s.z; if (!body) d = floor(d * 5.0 + dith) / 5.0; c = mix(c, uSmokeCol + vec3(0.62, 0.25, 0.07) * exp(-up * 0.050) + gl * 0.7, d * 0.50 * see); }
    // rain: thin slanting streaks, two depths of them, brighter where there's firelight behind
    if (uRain > 0.0) { vec2 w = vec2(q) + uAt; for (int l = 0; l < 2; l++) { float L = float(l), wide = 7.0 + L * 4.0, x = floor(w.x + w.y * 0.22 + L * 31.0), id = floor(x / wide), n = hash(vec2(id, 7.0 + L)); if (n > 0.35 + 0.6 * uRain) continue; float col = floor(n * 977.0 - floor(n * 977.0 / wide) * wide); if (mod(x, wide) != col) continue; float per = 74.0 + n * 60.0, y = mod(w.y - uT * (330.0 + 90.0 * L) - n * 517.0, per); if (y < 7.0 + 4.0 * L) c += (uRainCol + gl * 0.7) * (0.16 + 0.05 * L) * (0.4 + y / 11.0) * see; } } }
  if (uFog > 0.0) { vec2 w = vec2(q) + uAt; float f = fbm(w * vec2(0.0052, 0.013) + vec2(uT * 0.075, 0.0)) * 0.62 + fbm(w * vec2(0.011, 0.024) - vec2(uT * 0.05, uT * 0.01)) * 0.38; f = smoothstep(0.36, 0.72, f); f = (body ? f : floor(f * 8.0 + dith) / 8.0) * uFog * see; c = mix(c, uRainCol * 0.42 + gl * 0.9, f * 0.36); }
  if (uMist > 0.0) { vec2 w = vec2(q) + uAt; float f = fbm(w * vec2(0.0075, 0.016) + vec2(uT * 0.05, uT * 0.012)); f = smoothstep(0.44, 0.86, f); f = (body ? f : floor(f * 7.0 + dith) / 7.0) * uMist * see; c = c * (1.0 - f * 0.55) + (uMistCol + gl * 0.6) * f; }
  // a soft shoulder (so firelight never burns out to white), then lift, gain, contrast, colour
  c = c * (1.0 + c * 0.16) / (1.0 + c * 0.42) * 1.22; vec3 s = srgb(c); s = s * uGain + uLift * (1.0 - s); s = mix(vec3(0.5), s, uContrast); float L = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(vec3(L), s, uSatur * (1.0 - uGrey * 0.8)); s *= 1.0 - 0.2 * uGrey;
  vec2 e = ((vec2(q) + 0.5 - uSeen.xy) / (uSeen.zw - uSeen.xy) - 0.5) * vec2(1.0, 0.92); s *= 1.0 - uEdge * smoothstep(0.34, 0.80, length(e) + (dith - 0.5) * 0.02);
  if (uRed.x + uRed.y > 0.0) { vec2 v = uSeen.zw - uSeen.xy; float r = length(vec2(q) + 0.5 - uSeen.xy - v * 0.5) / (length(v) * 0.5), k = clamp((r - 0.55) / 0.45, 0.0, 1.0); s = mix(s, vec3(0.851, 0.286, 0.231), k * uRed.x); s = mix(s, vec3(0.588, 0.078, 0.039), k * uRed.y); }      // (hurt, or nearly down: red closes in from the edges)
  s += (dith - 0.5) / 128.0; o = vec4(clamp(s, 0.0, 1.0) * m.a, m.a);
}`;
// and onto the real screen, a whole number of times bigger
export const SHOW = HEAD + `
uniform sampler2D uWorld, uMine, uUi, uMyUi; uniform vec2 uScreen, uPut, uPutMine; uniform float uScale, uHave, uFine; out vec4 o;
vec4 pick(sampler2D s, vec2 px){ ivec2 q = ivec2(floor(px)); ivec2 z = textureSize(s, 0); return q.x < 0 || q.y < 0 || q.x >= z.x || q.y >= z.y ? vec4(0) : texelFetch(s, q, 0); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y), a = (px - uPut) / uScale; vec3 s = pick(uWorld, a * uFine).rgb;
  if (uHave > 0.5) { vec2 b = (px - uPutMine) / uScale; vec4 m = pick(uMine, b); s = s * (1.0 - m.a) + m.rgb; vec4 mu = pick(uMyUi, b); s = s * (1.0 - mu.a) + mu.rgb; }
  vec4 u = pick(uUi, a); o = vec4(s * (1.0 - u.a) + u.rgb, 1.0);
}`;

// 5. BITS: embers, sparks, leaves, snow, sand, fireflies: thousands of small squares.
export const BITS_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 uAt, uSize; uniform float uFine; out vec4 c;
void main(){ vec2 p = floor(a.xy - uAt) + 0.5 * mod(a.z, 2.0); gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, p.y / uSize.y * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = a.z * uFine; c = b; }`;
export const BITS_F = `#version 300 es
precision highp float; in vec4 c; layout(location=0) out vec4 o; layout(location=1) out vec4 g; uniform float uLitK; uniform vec3 uAmb;
void main(){ float self = step(1.0, c.a); float al = self > 0.5 ? c.a - 1.0 : c.a; vec3 k = self > 0.5 ? c.rgb * 1.5 : c.rgb * uAmb; o = vec4(k * al, al); g = vec4(self > 0.5 ? c.rgb * al * 0.9 : vec3(0), 0.0); }`;
