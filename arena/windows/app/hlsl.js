// The light and weather effects (src/desktop/shaders.js) are written once, in the web's shader language, so they can be tried in a browser too.
// This says the same thing in DirectX's. It knows what those effects use and no more: something new there may need a line here.

const TYPES = { vec2: 'float2', vec3: 'float3', vec4: 'float4', ivec2: 'int2', ivec3: 'int3', ivec4: 'int4', bvec2: 'bool2', sampler2D: 'Texture2D<float4>' };
const SIZE = { float: 1, vec2: 2, vec3: 3, vec4: 4, int: 1, ivec2: 2, ivec3: 3, ivec4: 4 };

// the arguments of the call whose "(" is at `from`: [their texts, where it ends]
function argsAt(s, from) { let d = 0, at = from + 1; const list = []; for (let i = from; i < s.length; i++) { const c = s[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') { if (--d === 0) { list.push(s.slice(at, i)); return [list, i + 1]; } } else if (c === ',' && d === 1) { list.push(s.slice(at, i)); at = i + 1; } } throw new Error('a bracket is missing'); }
function calls(s, name, make) { const re = new RegExp('(?<![\\w.])' + name + '\\s*\\(', 'g'); let m, done = 0, out = ''; while ((m = re.exec(s))) { const open = m.index + m[0].length - 1, [a, end] = argsAt(s, open); out += s.slice(done, m.index) + make(a.map(x => calls(x, name, make))); done = re.lastIndex = end; } return out + s.slice(done); }

export function toHLSL(src, vertex) {
  let s = src.replace(/\/\/[^\n]*/g, '').replace(/^#version.*$/m, '').replace(/precision\s+\w+\s+\w+\s*;/g, '');
  const defines = {}; s = s.replace(/^#define\s+(\w+)\s+(\d+)\s*$/gm, (_, k, v) => { defines[k] = +v; return ''; });
  const uniforms = [], textures = [], ins = [], outs = [];
  s = s.replace(/uniform\s+(\w+)\s+([^;]+);/g, (_, t, names) => { for (const n of names.split(',')) { const m = n.trim().match(/^(\w+)(?:\[(\w+)\])?$/), count = m[2] ? defines[m[2]] || +m[2] : 0; if (t === 'sampler2D') textures.push(m[1]); else uniforms.push({ name: m[1], type: t, count }); } return ''; });
  s = s.replace(/(?:layout\s*\(\s*location\s*=\s*(\d+)\s*\)\s*)?(?<![\w(,]\s?)\b(in|out)\s+(vec[234]|float)\s+(\w+)\s*;/g, (_, loc, way, t, n) => { (way === 'in' ? ins : outs).push({ name: n, type: TYPES[t] || t, loc: loc === undefined ? null : +loc }); return `static ${TYPES[t] || t} ${n};`; });
  let at = 0; for (const u of uniforms) { u.at = at; at += (u.count || 1) * 16; u.n = SIZE[u.type]; u.int = u.type[0] === 'i'; }
  for (const [g, n] of [['texelFetch', a => `${a[0]}.Load(int3(${a[1]}, ${a[2]}))`], ['texture', a => `${a[0].trim()}.SampleLevel(${a[0].trim()}_s, ${a[1]}, 0.0)`], ['textureSize', a => `sizeOfT(${a[0]})`], ['equal', a => `((${a[0]}) == (${a[1]}))`]]) s = calls(s, g, n);
  for (const t of ['vec2', 'vec3', 'vec4', 'ivec2', 'ivec3', 'ivec4']) s = calls(s, t, a => (a.length === 1 ? `((${TYPES[t]})(${a[0]}))` : `${TYPES[t]}(${a.join(',')})`));   // (one argument: every part the same, or another kind of number)
  s = s.replace(/\b(vec[234]|ivec[234]|sampler2D)\b/g, t => TYPES[t]).replace(/\bfract\b/g, 'frac').replace(/\bmix\b/g, 'lerp').replace(/\bmod\b/g, 'modG').replace(/\bbase\b/g, 'base_').replace(/void\s+main\s*\(\s*\)/, 'void main_()');
  const head = `cbuffer U : register(b0) {\n${uniforms.map(u => `  ${TYPES[u.type] || u.type} ${u.name}${u.count ? `[${u.count}]` : ''} : packoffset(c${u.at / 16});`).join('\n')}\n  float4 flip_ : packoffset(c${at / 16});\n}\n${textures.map((t, i) => `Texture2D<float4> ${t} : register(t${i}); SamplerState ${t}_s : register(s${i});`).join('\n')}
int2 sizeOfT(Texture2D<float4> t){ uint w, h; t.GetDimensions(w, h); return int2(w, h); }
float modG(float a, float b){ return a - b * floor(a / b); } float2 modG(float2 a, float b){ return a - b * floor(a / b); } float2 modG(float2 a, float2 b){ return a - b * floor(a / b); }
`;
  // (the web counts a picture's rows from the bottom of the screen but from the top of a texture; DirectX always from the top. flip_: x how tall the screen is, 0 for a texture)
  let code; const size = /gl_PointSize/.test(s);
  if (vertex) code = `${head}static float4 gl_Position; static float gl_PointSize;\n${s}\nstruct VO { float4 at_ : SV_Position;${outs.map(o => ` ${o.type} ${o.name} : V_${o.name};`).join('')} };
VO main(${ins.map((v, i) => `${v.type} ${v.name}_ : A${v.loc === null ? i : v.loc}, `).join('')}uint id_ : SV_VertexID){ ${ins.map(v => `${v.name} = ${v.name}_; `).join('')}main_(); VO r; ${size ? 'float2 k_ = float2(id_ & 1, id_ >> 1) - 0.5; gl_Position.xy += k_ * gl_PointSize * 2.0 * flip_.zw; ' : ''}r.at_ = gl_Position; if (flip_.x == 0.0) r.at_.y = -r.at_.y; ${outs.map(o => `r.${o.name} = ${o.name}; `).join('')}return r; }`;
  else code = `${head}static float4 gl_FragCoord;\n${s}\nstruct PO {${outs.map((o, i) => ` ${o.type} ${o.name} : SV_Target${o.loc === null ? i : o.loc};`).join('')} };
PO main(float4 at_ : SV_Position${ins.map(v => `, ${v.type} ${v.name}_ : V_${v.name}`).join('')}){ gl_FragCoord = at_; if (flip_.x > 0.0) gl_FragCoord.y = flip_.x - at_.y; ${ins.map(v => `${v.name} = ${v.name}_; `).join('')}main_(); PO r; ${outs.map(o => `r.${o.name} = ${o.name}; `).join('')}return r; }`;
  return { code, uniforms, textures, ins, bytes: at + 16, flipAt: at, points: size };
}
