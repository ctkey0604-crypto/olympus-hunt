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
uniform sampler2D uCol, uGeo; uniform vec2 uAt; uniform float uT, uWind, uGrass; uniform int uFires, uLand; uniform vec4 uFire[8];
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGeo;
vec4 geo(ivec2 q){ return texelFetch(uGeo, q, 0); }
int push(ivec2 q, vec4 g){ if (int(g.b * 255.0 / 32.0 + 0.5) != 2) return 0; float h = g.g * 255.0; vec2 w = vec2(q) + uAt; float foot = w.y + h;
  float gust = 0.45 + 0.9 * noise(vec2(w.x * 0.012 - uT * 0.55, foot * 0.012)); float a = sin(uT * 1.9 + foot * 0.21 + w.x * 0.045) * 0.6 + sin(uT * 3.7 + foot * 0.6 + h * 0.12) * 0.32 + 0.35;
  return int(round(a * gust * uWind * smoothstep(5.0, 40.0, h) * 2.3)); }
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
    float gust = noise(vec2(b.x * 0.013 - uT * 0.75, b.y * 0.02)); float lean = floor((sin(uT * 2.3 + b.x * 0.16 + b.y * 0.1) * 0.35 + gust * 1.5 - 0.35) * uWind * up * 0.42 + 0.5); float x = w.x - b.x - lean; float tall = 3.0 + floor(r2 * 3.0);
    bool flower = uLand == 0 && r > 0.80 && noise(b * 0.017 + 31.0) > 0.52; bool on = false; float tip = up / tall;
    if (abs(x) < 0.5 && up <= tall) on = true; if (abs(x + 1.0 + floor(up * 0.4)) < 0.5 && up <= tall - 1.0 && up > 0.0) on = true; if (abs(x - 1.0 - floor(up * 0.4)) < 0.5 && up <= tall - 2.0 + floor(r3 * 30.0 - floor(r3 * 30.0) + 0.5) && up > 0.0) on = true;
    if (flower) { vec3 pet = hash(id * 5.1) < 0.45 ? vec3(0.95, 0.93, 0.86) : hash(id * 5.1) < 0.75 ? vec3(0.72, 0.60, 0.92) : vec3(0.96, 0.78, 0.42); vec2 d = vec2(x, up - tall); if (abs(d.x) + abs(d.y) < 1.5) { col = vec4(abs(d.x) + abs(d.y) < 0.5 ? vec3(0.93, 0.68, 0.24) : pet, 1.0); g = vec4(136.0 / 255.0, up / 255.0, 32.0 / 255.0, 1.0); best = b.y; continue; } if (up > tall || abs(x) > 0.5) on = false; }
    if (!on) continue; best = b.y; vec3 k = uLand == 0 ? mix(root * vec3(0.62, 0.70, 0.62), root * vec3(1.26, 1.22, 0.98), clamp(tip, 0.0, 1.0)) : uLand == 1 ? mix(vec3(0.42, 0.40, 0.42), vec3(0.62, 0.55, 0.46), tip) : mix(vec3(0.55, 0.42, 0.24), vec3(0.80, 0.68, 0.38), tip);
    k *= 1.0 + 0.16 * smoothstep(0.55, 0.9, gust) * tip; col = vec4(k, 1.0); g = vec4(float((8 << 4) | (8 + int(tip * 3.0))) / 255.0, up / 255.0, 32.0 / 255.0, 1.0);
  }
}
void main(){
  ivec2 z = textureSize(uCol, 0), q = ivec2(gl_FragCoord.xy); vec2 w = vec2(q) + uAt; ivec2 from = q;
  for (int i = 0; i < uFires; i++) { vec4 f = uFire[i]; vec2 d = w - f.xy; float up = -d.y; if (up > 4.0 && up < f.z && abs(d.x) < f.w * (0.5 + up / f.z)) { float k = (1.0 - up / f.z) * (1.0 - abs(d.x) / (f.w * 1.5)); float s = sin(up * 0.55 - uT * 9.0 + float(i)) + 0.5 * sin(up * 1.1 - uT * 14.0); from.x += int(round(s * k * 0.95)); } }
  from = clamp(from, ivec2(0), z - 1);
  vec4 g = geo(from); ivec2 best = from; bool found = false;
  if (uWind > 0.0) { for (int i = 1; i <= 3 && !found; i++) for (int s = -1; s <= 1; s += 2) { ivec2 a = from - ivec2(i * s, 0); if (a.x < 0 || a.x >= z.x) continue; vec4 h = geo(a); if (push(a, h) == i * s && (h.g >= g.g || int(g.b * 255.0 / 32.0 + 0.5) == 0)) { best = a; found = true; break; } } }
  oCol = texelFetch(uCol, best, 0); oGeo = geo(best); vec3 here;
  if (uGrass > 0.0 && best == q && grows(q, z, here)) cover(q, z, here, oCol, oGeo);
}`;

// 2. LIGHT. For each pixel: where on the ground it stands, how high it is and which way it faces; then the sky, the sun with its long shadows, and every
// fire near it, each with shadows of its own.
export const LIGHT = HEAD + `
#define MOST 28
uniform sampler2D uCol, uGeo, uFeet; uniform vec2 uAt, uFeetAt; uniform float uT, uSoft; uniform int uN, uSteps, uSunSteps, uOver, uLand;
uniform vec4 uPos[MOST], uLit[MOST]; uniform vec3 uSky, uSun, uSunDir, uShade; uniform float uCloud, uMist; uniform vec4 uView;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGlow;
vec4 feet(vec2 w){ return texture(uFeet, (w - uFeetAt) * 0.5 / vec2(textureSize(uFeet, 0))) * 63.75; }
// how much of a light at 'to' reaches 'from', past whatever stands between (0 none, 1 all)
float reach(vec3 from, vec3 to, float skip, int steps, float jit){
  vec3 d = to - from; float far = length(d.xy); if (far < skip + 1.0) return 1.0; float block = 0.0;
  for (int i = 0; i < steps; i++) { float s = (skip + (far - skip - 2.0) * (float(i) + jit) / float(steps)) / far; vec3 p = from + d * s; vec4 f = feet(p.xy); float a = smoothstep(-1.5, 2.5, f.r - p.z) * step(1.5, f.r); block += a * (0.55 + 0.45 * uSoft); if (block > 1.2) break; }
  return 1.0 - clamp(block, 0.0, 1.0);
}
float sunny(vec3 from, float skip, float jit){
  float open = 1.0; vec3 d = uSunDir; float len = 66.0;
  for (int i = 0; i < uSunSteps; i++) { float t = skip + len * (float(i) + jit) / float(uSunSteps); vec3 p = from + vec3(d.xy, d.z) * t; vec4 f = feet(p.xy); float a = smoothstep(-1.0, 2.0, f.r - p.z) * step(1.5, f.r), b = step(4.0, f.b) * smoothstep(-2.0, 2.0, p.z - f.g) * smoothstep(-2.0, 3.0, f.b - p.z); open = min(open, 1.0 - max(a, b * 0.86)); }
  return open;
}
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(uCol, q, 0); if (c.a < 0.02) { oCol = vec4(0); oGlow = vec4(0); return; }
  vec3 raw = c.rgb / max(c.a, 0.001), base = lin(raw); vec4 g = texelFetch(uGeo, q, 0); vec2 w = vec2(q) + uAt; float dith = bayer(q + ivec2(mod(uAt, 8.0)));
  int kind = uOver == 1 ? 1 : int(g.b * 255.0 / 32.0 + 0.5); int nn = int(g.r * 255.0 + 0.5); vec3 N = vec3(float(nn >> 4) / 7.5 - 1.0, float(nn & 15) / 7.5 - 1.0, 0.0);
  float h = g.g * 255.0; float mx = max(raw.r, max(raw.g, raw.b)), mn = min(raw.r, min(raw.g, raw.b)), sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  float self = 0.0;
  if (uOver == 1) { self = smoothstep(0.42, 0.72, sat) * smoothstep(0.55, 0.9, mx); self = max(self, smoothstep(0.93, 1.0, mx) * 0.9); if (raw.g > raw.r * 1.02 && raw.g > raw.b * 1.2 && mx < 0.7) self = 0.0; N = vec3(0, 0.35, 0); h = 12.0; }
  else if (g.a < 0.5 || kind == 0) { // bare ground: its own light and dark marks catch the light a little
    kind = 0; h = 0.0; ivec2 z = textureSize(uCol, 0) - 1; vec3 k = vec3(0.3, 0.59, 0.11); float a = dot(texelFetch(uCol, min(q + ivec2(1,0), z), 0).rgb - texelFetch(uCol, max(q - ivec2(1,0), ivec2(0)), 0).rgb, k), b = dot(texelFetch(uCol, min(q + ivec2(0,1), z), 0).rgb - texelFetch(uCol, max(q - ivec2(0,1), ivec2(0)), 0).rgb, k); N = vec3(-a, -b, 0.0) * 1.7; }
  if (kind == 5) self = 1.0;
  bool wet = kind == 3 && raw.b > raw.r * 1.05;
  if (wet) { float r1 = noise(vec2(w.x * 0.16 + uT * 0.5, w.y * 0.42 - uT * 0.35)), r2 = noise(vec2(w.x * 0.3 - uT * 0.7, w.y * 0.8 + uT * 0.4)); N = vec3((r1 - 0.5) * 0.9, (r2 - 0.5) * 0.9, 0.0); h = 0.0; }
  N.z = sqrt(max(0.04, 1.0 - dot(N.xy, N.xy))); N = normalize(N);
  vec3 P = vec3(w.x + 0.5, w.y + 0.5 + h, h); if (wet) P.z = 0.0; float skip = h > 0.0 || kind > 0 ? 9.0 : 2.5;
  // the sky, and clouds drifting over
  float cloud = uCloud > 0.0 ? smoothstep(0.42, 0.62, fbm(P.xy * 0.0062 + vec2(uT * 0.021, uT * 0.009))) * uCloud : 0.0;
  float ao = kind == 0 ? 1.0 : mix(0.82, 1.0, smoothstep(0.0, 9.0, h));
  vec3 sky = uSky * (0.80 + 0.20 * N.z) * ao; vec3 sum = sky;
  // the sun (or the moon)
  float sun = uSunSteps > 0 ? sunny(P, kind == 0 ? 2.0 : 10.0, dith) : 1.0; float face = max(0.0, dot(N, normalize(uSunDir))); if (kind == 0) face = mix(face, normalize(uSunDir).z, 0.6);
  if (kind == 2) { sun = mix(sun, 1.0, 0.30 * smoothstep(16.0, 44.0, h)); face = face * 1.25 + 0.10; }
  float day = sun * (1.0 - cloud); sum += uSun * face * day;
  // every fire
  vec3 fire = vec3(0), shine = vec3(0);
  for (int i = 0; i < uN; i++) {
    vec3 l = uPos[i].xyz; float R = uPos[i].w; vec3 d = l - P; vec2 flat_ = vec2(d.x, d.y * 1.32); float len = length(vec3(flat_, d.z * 0.8)); if (len > R) { if (!wet || abs(d.x) > 14.0 || d.y > 0.0 || -d.y > R) continue; }
    float fall = max(0.0, 1.0 - len / R); fall = fall * fall * (1.0 + 1.6 * exp(-len * 0.07));
    fall = floor(fall * 15.0 + (dith - 0.5) * 0.9 + 0.5) / 15.0; if (fall <= 0.0 && !wet) continue;
    vec3 dir = normalize(vec3(d.xy, d.z)); float diff = kind == 0 ? 0.42 + 0.58 * max(0.0, dot(N, normalize(vec3(dir.xy, 0.75)))) : 0.12 + 0.95 * max(0.0, dot(N, dir));
    if (uOver == 1) diff = 0.85;
    float open = uLit[i].a > 0.5 && uSteps > 0 && uOver == 0 ? reach(vec3(P.xy, P.z + 1.0), l, skip, uSteps, dith) : 1.0;
    if (wet && d.y < 2.0) { float wob = (noise(vec2(w.y * 0.5 - uT * 2.2, l.x)) - 0.5) * 7.0; float s = exp(-abs(d.x + wob) * 0.42) * max(0.0, 1.0 + d.y / (R * 0.9)); shine += uLit[i].rgb * step(dith * 0.9, s) * s * 0.55; }
    fire += uLit[i].rgb * fall * diff * mix(0.06, 1.0, open);
  }
  sum += fire * (kind == 4 ? 0.9 : 1.0);
  // nobody is ever harder to see than on the web: fighters keep a floor of light under them
  if (kind == 4) sum = max(sum, uShade * 1.12); else sum = max(sum, uShade * 0.62);
  vec3 col = base * sum;
  if (wet) { vec3 deep = base * (uSky * 0.55 + uSun * 0.18 * day); float glint = step(0.905 + dith * 0.05, noise(vec2(w.x * 0.21 + uT * 0.32, w.y * 0.75 - uT * 0.21))) * day; col = deep + base * fire * 0.35 + shine + uSun * glint * 0.42 + uSky * 0.10 * step(0.72, noise(vec2(w.x * 0.1 - uT * 0.2, w.y * 0.55 + uT * 0.12))); }
  col = mix(col, base * 1.55 + base * base * 0.6, self);
  oCol = vec4(col * c.a, c.a);
  float hot = max(col.r, max(col.g, col.b)); oGlow = vec4((self * base * 1.25 + (wet ? shine * 0.5 : vec3(0)) + max(vec3(0), col - 0.85) * 0.35 * smoothstep(0.85, 1.6, hot)) * c.a, c.a);
}`;

// 3. GLOW: what shines, spread out softly (twice smaller, across, then down)
export const BLUR = HEAD + `
in vec2 uv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o;
void main(){ vec3 s = texture(uTex, uv).rgb * 0.227; s += (texture(uTex, uv + uStep * 1.385).rgb + texture(uTex, uv - uStep * 1.385).rgb) * 0.316; s += (texture(uTex, uv + uStep * 3.231).rgb + texture(uTex, uv - uStep * 3.231).rgb) * 0.0703; o = vec4(s, 1.0); }`;

// 4. TOGETHER: the world, what flies over it, embers, glow and mist, then the colours of the hour. Still on the small picture; once for the
// world and once for your own fighter (uPart 1), who stands at a place of their own between two of its pixels.
export const GRADE = HEAD + `
uniform sampler2D uWorld, uOverT, uGlow, uBits; uniform vec2 uAt, uSize; uniform ivec2 uOff; uniform int uPart; uniform float uT, uMist, uGrey, uGlowK, uSatur, uContrast, uEdge; uniform vec3 uLift, uGain, uMistCol;
out vec4 o;
void main(){
  ivec2 me = ivec2(gl_FragCoord.xy), q = me + uOff; vec4 m = texelFetch(uWorld, me, 0); if (m.a < 0.004) { o = vec4(0); return; } vec3 c = m.rgb / m.a; float dith = bayer(q + ivec2(mod(uAt, 8.0)));
  bool inside = q.x >= 0 && q.y >= 0 && q.x < int(uSize.x) && q.y < int(uSize.y); vec3 gl = vec3(0);
  if (inside) { vec4 ov = texelFetch(uOverT, q, 0); c = c * (1.0 - ov.a) + ov.rgb; vec4 bits = texelFetch(uBits, q, 0); c = c * (1.0 - bits.a) + bits.rgb; vec2 gz = vec2(textureSize(uGlow, 0)) * 2.0; gl = texture(uGlow, (vec2(q) + 0.5) / gz).rgb * (uPart == 1 ? 0.5 : 1.0); c += gl * uGlowK; }
  if (uMist > 0.0) { vec2 w = vec2(q) + uAt; float f = fbm(w * vec2(0.0075, 0.016) + vec2(uT * 0.05, uT * 0.012)); f = floor(smoothstep(0.44, 0.86, f) * 7.0 + dith) / 7.0 * uMist * (uPart == 1 ? 0.5 : 1.0); c = c * (1.0 - f * 0.55) + (uMistCol + gl * 0.6) * f; }
  // a soft shoulder (so firelight never burns out to white), then lift, gain, contrast, colour
  c = c * (1.0 + c * 0.16) / (1.0 + c * 0.42) * 1.22; vec3 s = srgb(c); s = s * uGain + uLift * (1.0 - s); s = mix(vec3(0.5), s, uContrast); float L = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(vec3(L), s, uSatur * (1.0 - uGrey * 0.8)); s *= 1.0 - 0.2 * uGrey;
  vec2 e = ((vec2(q) + 0.5) / uSize - 0.5) * vec2(1.0, 0.92); s *= 1.0 - uEdge * smoothstep(0.34, 0.80, length(e) + (dith - 0.5) * 0.02);
  s += (dith - 0.5) / 128.0; o = vec4(clamp(s, 0.0, 1.0) * m.a, m.a);
}`;
// and onto the real screen, a whole number of times bigger
export const SHOW = HEAD + `
uniform sampler2D uWorld, uMine, uUi, uMyUi; uniform vec2 uScreen, uPut, uPutMine; uniform float uScale, uHave; out vec4 o;
vec4 pick(sampler2D s, vec2 px){ ivec2 q = ivec2(floor(px)); ivec2 z = textureSize(s, 0); return q.x < 0 || q.y < 0 || q.x >= z.x || q.y >= z.y ? vec4(0) : texelFetch(s, q, 0); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y), a = (px - uPut) / uScale; vec3 s = pick(uWorld, a).rgb;
  if (uHave > 0.5) { vec2 b = (px - uPutMine) / uScale; vec4 m = pick(uMine, b); s = s * (1.0 - m.a) + m.rgb; vec4 mu = pick(uMyUi, b); s = s * (1.0 - mu.a) + mu.rgb; }
  vec4 u = pick(uUi, a); o = vec4(s * (1.0 - u.a) + u.rgb, 1.0);
}`;

// 5. BITS: embers, sparks, leaves, snow, sand, fireflies: thousands of small squares.
export const BITS_V = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 uAt, uSize; out vec4 c;
void main(){ vec2 p = floor(a.xy - uAt) + 0.5 * mod(a.z, 2.0); gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, p.y / uSize.y * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = a.z; c = b; }`;
export const BITS_F = `#version 300 es
precision highp float; in vec4 c; layout(location=0) out vec4 o; layout(location=1) out vec4 g; uniform float uLitK; uniform vec3 uAmb;
void main(){ float self = step(1.0, c.a); float al = self > 0.5 ? c.a - 1.0 : c.a; vec3 k = self > 0.5 ? c.rgb * 1.5 : c.rgb * uAmb; o = vec4(k * al, al); g = vec4(self > 0.5 ? c.rgb * al * 0.9 : vec3(0), 0.0); }`;
