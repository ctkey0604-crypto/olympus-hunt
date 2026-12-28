// THE WINDOWS PROGRAM, the bottom of it: calling Windows itself. No packages and no compiler: Node (whose engine runs the game) can call a
// Windows function by its name, and DirectX's objects are called through one of those (DispCallFunc).

const { dlopen, getRawPointer } = process.getBuiltinModule('node:ffi');
export const lib = (file, fns) => dlopen(file, Object.fromEntries(Object.entries(fns).map(([n, [ret, ...args]]) => [n, { return: ret, arguments: args }]))).functions;
export const wide = s => Buffer.from(s + '\0', 'utf16le');
export const ptr = b => (typeof b === 'bigint' ? b : b ? getRawPointer(b) : 0n);
const DispCallFunc = lib('oleaut32.dll', { DispCallFunc: ['i32', 'uint64', 'uint64', 'i32', 'uint16', 'uint32', 'uint64', 'uint64', 'uint64'] }).DispCallFunc;

// A method of a DirectX (COM) object, by its place in the object's list of methods. sig: a letter an argument: u a whole number, p a pointer
// (or a Buffer, or an array of numbers), f a fraction, l a 64-bit number. ret: u a number (0: it went well), v nothing, p a pointer.
const VT = { u: 19, p: 21, l: 21, f: 4 };
const KEEP = [];                                            // (memory Windows points into: never let go)
export function method(slot, sig = '', ret = 'u') {
  const n = sig.length, mem = new ArrayBuffer(24 * (n + 1) + 8 * (n + 1) + 2 * (n + 4)), at = getRawPointer(mem), B = new BigUint64Array(mem, 0, (24 * (n + 1) + 8 * (n + 1)) / 8), U = new Uint32Array(mem, 0, B.length * 2), F = new Float32Array(mem, 0, U.length); KEEP.push(mem);
  const pv = 24 * (n + 1), vt = pv + 8 * (n + 1), T = new Uint16Array(mem, vt, n + 1), W = new Uint16Array(mem, 0, 12 * (n + 1));
  for (let i = 0; i < n; i++) { T[i] = VT[sig[i]]; W[i * 12] = T[i]; B[pv / 8 + i] = at + BigInt(i * 24); }
  const off = BigInt(slot * 8), aT = at + BigInt(vt), aP = at + BigInt(pv), aR = at + BigInt(n * 24), kind = ret === 'v' ? 0 : ret === 'p' ? 21 : 19, kinds = [...sig], res = n * 6 + 2;
  return (obj, ...a) => {
    for (let i = 0; i < n; i++) { const k = kinds[i], v = a[i]; if (k === 'u') U[i * 6 + 2] = v; else if (k === 'f') F[i * 6 + 2] = v; else B[i * 3 + 1] = typeof v === 'bigint' ? v : v ? getRawPointer(v) : 0n; }
    const hr = DispCallFunc(obj, off, 4, kind, n, aT, aP, aR); if (hr) throw new Error('method ' + slot + ' couldn’t be called: ' + (hr >>> 0).toString(16));
    return kind === 21 ? B[n * 3 + 1] : kind ? U[res] : 0;
  };
}
export const ok = (hr, what) => { if (hr & 0x80000000) throw new Error(what + ' said no: 0x' + (hr >>> 0).toString(16)); return hr; };
export const release = method(2);
// An interface's id, from its written form.
export const guid = s => { const h = s.replace(/-/g, ''), b = Buffer.alloc(16), r = Buffer.from(h, 'hex'); b.writeUInt32LE(r.readUInt32BE(0), 0); b.writeUInt16LE(r.readUInt16BE(4), 4); b.writeUInt16LE(r.readUInt16BE(6), 6); r.copy(b, 8, 8); return b; };
export const out = () => { const m = new BigUint64Array(new ArrayBuffer(8)); return m; };
export const ask = method(0, 'pp');                          // QueryInterface
