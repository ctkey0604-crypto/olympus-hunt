// Makes the chip's programs ready (once: kept on the disk, or brought along in the .exe). The slowest takes a third of a second.
import { lib, out, ptr, method } from './win.js';
import { toHLSL } from './hlsl.js';

const { toArrayBuffer } = process.getBuiltinModule('node:ffi'), { createHash } = process.getBuiltinModule('node:crypto');
let D = null; const at = method(3, '', 'p'), size = method(4, '', 'p'), bytes = b => Buffer.from(toArrayBuffer(at(b), Number(size(b)), true));
export const Ready = { map: new Map(), made: 0, used: new Set() };            // a program's words, shortened -> what the chip runs
export const nameOf = (code, kind) => createHash('sha256').update(kind + code).digest('hex').slice(0, 24);
export function compile(code, kind) {
  const key = nameOf(code, kind), had = Ready.map.get(key); Ready.used.add(key); if (had) return had;
  if (!D) D = lib('d3dcompiler_47.dll', { D3DCompile: ['i32', 'uint64', 'uint64', 'uint64', 'uint64', 'uint64', 'uint64', 'uint64', 'uint32', 'uint32', 'uint64', 'uint64'] });
  const src = Buffer.from(code), a = out(), b = out(), m = Buffer.from('main\0'), k = Buffer.from(kind + '_5_0\0');
  if (D.D3DCompile(ptr(src), BigInt(src.length), 0n, 0n, 0n, ptr(m), ptr(k), 1 << 15, 0, ptr(a), ptr(b))) throw new Error('a program for the chip: ' + (b[0] ? bytes(b[0]).toString('latin1').replace(/^.*Shader@/gm, '').slice(0, 900) : 'no reason given') + '\n' + code.split('\n').slice(0, 3).join('\n'));
  const r = bytes(a[0]); Ready.map.set(key, r); Ready.made++; return r;
}
export const fromWeb = (v, f) => { const V = toHLSL(v, true), F = toHLSL(f, false); return { V, F, vs: compile(V.code, 'vs'), ps: compile(F.code, 'ps') }; };
