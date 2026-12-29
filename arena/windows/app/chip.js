// THE GRAPHICS CHIP, through DirectX 11: pictures on the chip, small programs for it, and drawing. (Direct3D and DXGI are parts of Windows.)

import { lib, method, ok, out, ptr, release, ask, guid } from './win.js';

const { toArrayBuffer } = process.getBuiltinModule('node:ffi');
const D3D = lib('d3d11.dll', { D3D11CreateDevice: ['i32', 'uint64', 'uint32', 'uint64', 'uint32', 'uint64', 'uint32', 'uint32', 'uint64', 'uint64', 'uint64'] });
const DXGI = lib('dxgi.dll', { CreateDXGIFactory1: ['i32', 'uint64', 'uint64'] });
// the device
const dBuffer = method(3, 'ppp'), dTexture = method(5, 'ppp'), dView = method(7, 'ppp'), dTarget = method(9, 'ppp'), dLayout = method(11, 'puplp'), dVS = method(12, 'plpp'), dPS = method(15, 'plpp'), dBlend = method(20, 'pp'), dRaster = method(22, 'pp'), dSampler = method(23, 'pp'), dQuery = method(24, 'pp'), dGone = method(39);
// what it does, call by call
const cVSBuf = method(7, 'uup', 'v'), cPSTex = method(8, 'uup', 'v'), cPS = method(9, 'ppu', 'v'), cPSSam = method(10, 'uup', 'v'), cVS = method(11, 'ppu', 'v'), cDraw = method(13, 'uu', 'v'), cMap = method(14, 'puuup'), cUnmap = method(15, 'pu', 'v'), cPSBuf = method(16, 'uup', 'v'), cLayout = method(17, 'p', 'v'), cVerts = method(18, 'uuppp', 'v'), cDrawMany = method(21, 'uuuu', 'v'), cShape = method(24, 'u', 'v'), cBegin = method(27, 'p', 'v'), cEnd = method(28, 'p', 'v'), cData = method(29, 'ppuu'), cOnto = method(33, 'upp', 'v'), cBlend = method(35, 'ppu', 'v'), cRaster = method(43, 'p', 'v'), cView = method(44, 'up', 'v'), cCopy = method(47, 'pp', 'v'), cUpdate = method(48, 'puppuu', 'v'), cClear = method(50, 'pp', 'v'), cFlush = method(111, '', 'v');
const u32 = (...a) => new Uint32Array(new Uint32Array(a).buffer.slice(0)), big = n => new BigUint64Array(new ArrayBuffer(n * 8)), f32 = n => new Float32Array(new ArrayBuffer(n * 4));

export const FORMAT = { rgba8: 28, rgba16f: 10, r8: 61 };
const DEEP = { 28: 4, 10: 8, 61: 1 };

export function openChip() {
  const dev = out(), ctx = out(), lvl = u32(0); let hr = D3D.D3D11CreateDevice(0n, 1, 0n, 0x20, 0n, 0, 7, ptr(dev), ptr(lvl), ptr(ctx)), soft = false;
  if (hr & 0x80000000) { soft = true; hr = ok(D3D.D3D11CreateDevice(0n, 5, 0n, 0x20, 0n, 0, 7, ptr(dev), ptr(lvl), ptr(ctx)), 'DirectX'); }   // (no chip that can: Windows works it out by itself, slowly)
  const d = dev[0], c = ctx[0], C = { d, c, soft, draws: 0 };
  C.texture = (w, h, { format = FORMAT.rgba8, target = false, smooth = false, data = null } = {}) => { const t = { w: 0, h: 0, format, target, smooth, tex: 0n, view: 0n, onto: 0n, res: big(1) }; C.size(t, w, h); if (data) C.write(t, data); return t; };
  C.free = t => { for (const k of ['onto', 'view', 'tex']) if (t[k]) { release(t[k]); t[k] = 0n; } t.w = t.h = 0; };
  C.size = (t, w, h) => {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0); if (t.w === w && t.h === h) return; C.free(t); t.w = w; t.h = h; const o = out();
    ok(dTexture(d, u32(w, h, 1, 1, t.format, 1, 0, 0, 8 | (t.target ? 32 : 0), 0, 0), 0n, o), `a picture of ${w} by ${h}`); t.tex = o[0];
    ok(dView(d, t.tex, 0n, o), 'a view'); t.view = o[0]; t.res[0] = t.view; if (t.target) { ok(dTarget(d, t.tex, 0n, o), 'a target'); t.onto = o[0]; }
  };
  const box = u32(0, 0, 0, 0, 0, 1);
  C.write = (t, data, x = 0, y = 0, w = t.w, h = t.h) => { if (w === t.w && h === t.h) cUpdate(c, t.tex, 0, 0n, data, w * DEEP[t.format], 0); else { box[0] = x; box[1] = y; box[3] = x + w; box[4] = y + h; cUpdate(c, t.tex, 0, box, data, w * DEEP[t.format], 0); } };
  // numbers a program works with, and corners
  C.buffer = (bytes, use) => { const o = out(); ok(dBuffer(d, u32(Math.ceil(bytes / 16) * 16, 2, use, 0x10000, 0, 0), 0n, o), 'a buffer'); return { p: o[0], bytes, one: BigUint64Array.of(o[0]) }; };   // (use: 1 corners, 4 numbers)
  const got = new ArrayBuffer(16), gotP = new BigUint64Array(got, 0, 1);
  const RtlMoveMemory = lib('kernel32.dll', { RtlMoveMemory: ['void', 'uint64', 'uint64', 'uint64'] }).RtlMoveMemory;
  C.fill = (b, data, bytes = data.byteLength) => { ok(cMap(c, b.p, 0, 4, 0, got2), 'a buffer to write in'); RtlMoveMemory(gotP[0], ptr(data), BigInt(bytes)); cUnmap(c, b.p, 0); }; const got2 = new Uint8Array(got);
  C.program = (vs, ps, elements = null) => {                 // vs, ps: made ready beforehand (compile.js); elements: [name number, format, slot, offset, a corner or an item]
    const o = out(), P = { vs: 0n, ps: 0n, layout: 0n }; ok(dVS(d, vs, BigInt(vs.byteLength), 0n, o), 'a corner program'); P.vs = o[0]; ok(dPS(d, ps, BigInt(ps.byteLength), 0n, o), 'a pixel program'); P.ps = o[0];
    if (elements) { const name = Buffer.from('A\0'), E = Buffer.alloc(32 * elements.length); elements.forEach(([i, fmt, slot, off, item], k) => { E.writeBigUInt64LE(ptr(name), k * 32); E.writeUInt32LE(i, k * 32 + 8); E.writeUInt32LE(fmt, k * 32 + 12); E.writeUInt32LE(slot, k * 32 + 16); E.writeUInt32LE(off, k * 32 + 20); E.writeUInt32LE(item ? 1 : 0, k * 32 + 24); E.writeUInt32LE(item ? 1 : 0, k * 32 + 28); }); ok(dLayout(d, E, elements.length, vs, BigInt(vs.byteLength), o), 'a layout'); P.layout = o[0]; }
    return P;
  };
  const sampler = filter => { const m = new ArrayBuffer(52), U = new Uint32Array(m), F = new Float32Array(m), o = out(); U[0] = filter; U[1] = U[2] = U[3] = 3; U[5] = 1; U[6] = 1; F[12] = 3e38; ok(dSampler(d, new Uint8Array(m), o), 'a sampler'); return o[0]; };
  const near = sampler(0), soft_ = sampler(0x15), blend = out(); { const m = new Uint32Array(new ArrayBuffer(8 + 32 * 8)); m.set([1, 2, 6, 1, 2, 6, 1, 15], 2); ok(dBlend(d, m, blend), 'blending'); }   // (colours come already multiplied by how solid they are)
  const rast = out(); { const m = new Uint32Array(new ArrayBuffer(40)); m[0] = 3; m[1] = 1; m[6] = 1; ok(dRaster(d, m, rast), 'the way shapes are filled'); }
  const texs = big(16), sams = big(16), ontos = big(4), port = f32(6), whole = f32(4), stride = u32(0), offs = u32(0);
  C.onto = (list, w, h) => { list.forEach((t, i) => { ontos[i] = typeof t === 'bigint' ? t : t.onto; }); texs.fill(0n); cPSTex(c, 0, 8, texs); cOnto(c, list.length, ontos, 0n); port[2] = w; port[3] = h; port[5] = 1; cView(c, 1, port); };
  C.use = (P, nums, list, blended, shape = 4) => { cVS(c, P.vs, 0n, 0); cPS(c, P.ps, 0n, 0); cLayout(c, P.layout); if (nums) { cVSBuf(c, 0, 1, nums.one); cPSBuf(c, 0, 1, nums.one); } list.forEach((t, i) => { texs[i] = t ? t.view : 0n; sams[i] = t && t.smooth ? soft_ : near; }); if (list.length) { cPSTex(c, 0, list.length, texs); cPSSam(c, 0, list.length, sams); } cBlend(c, blended ? blend[0] : 0n, 0n, 0xffffffff); cRaster(c, rast[0]); cShape(c, shape); };   // (shape: 4 triangles, 5 a strip of them)
  C.verts = b => cVSBuf(c, 0, 1, b.one);                    // (the numbers of the corner program, when they aren't the pixel one's)
  C.samplers = () => { sams[0] = near; sams[1] = soft_; cPSSam(c, 0, 2, sams); };
  C.textures = (from, list) => { list.forEach((t, i) => { texs[i] = t ? t.view : 0n; sams[i] = t && t.smooth ? soft_ : near; }); cPSTex(c, from, list.length, texs); cPSSam(c, from, list.length, sams); };
  C.corners = (b, each) => { stride[0] = each; cVerts(c, 0, 1, b.one, stride, offs); };
  C.draw = (n, items = 0, first = 0) => { C.draws++; if (items) cDrawMany(c, n, items, 0, first); else cDraw(c, n, 0); };
  C.clear = (t, r = 0, g = 0, b = 0, a = 0) => { whole[0] = r; whole[1] = g; whole[2] = b; whole[3] = a; cClear(c, typeof t === 'bigint' ? t : t.onto, whole); };
  // a picture back from the chip (for tests and screenshots: it waits for the chip)
  C.read = (tex, w, h, format = FORMAT.rgba8) => { const o = out(); ok(dTexture(d, u32(w, h, 1, 1, format, 1, 0, 3, 0, 0x20000, 0), 0n, o), 'a copy'); cCopy(c, o[0], tex); ok(cMap(c, o[0], 0, 1, 0, got2), 'reading it'); const row = new Uint32Array(got, 8, 1)[0], n = w * DEEP[format], all = Buffer.from(toArrayBuffer(gotP[0], row * h, false)), px = Buffer.alloc(n * h); for (let y = 0; y < h; y++) all.copy(px, y * n, y * row, y * row + n); cUnmap(c, o[0], 0); release(o[0]); return px; };
  // how long the chip takes over a frame
  const timer = () => { const q = [3, 2, 2].map(k => { const o = out(); ok(dQuery(d, u32(k, 0), o), 'a timer'); return o[0]; }); return { q, on: false }; }, timers = [timer(), timer(), timer(), timer()], res = new BigUint64Array(new ArrayBuffer(16)); let now = 0; C.ms = 0;
  C.begin = () => { const T = timers[now]; if (T.on) return; cBegin(c, T.q[0]); cEnd(c, T.q[1]); T.on = 1; };
  C.end = () => { const T = timers[now]; if (T.on === 1) { cEnd(c, T.q[2]); cEnd(c, T.q[0]); T.on = 2; } now = (now + 1) % timers.length; const L = timers[now]; if (L.on === 2) { if (cData(c, L.q[0], res, 16, 1) === 0) { const hz = Number(res[0]), bad = Number(res[1] & 0xffffffffn); cData(c, L.q[1], res, 8, 1); const a = res[0]; cData(c, L.q[2], res, 8, 1); if (!bad && hz) C.ms = Number(res[0] - a) / hz * 1000; L.on = false; } } };
  C.lost = () => dGone(d) !== 0; C.flush = () => cFlush(c);
  // which chip it is
  const fac = out(), F1 = guid('770aae78-f26f-4dba-a829-253c83d1b387'); ok(DXGI.CreateDXGIFactory1(ptr(F1), ptr(fac)), 'DXGI'); C.factory = fac[0];
  { const dx = out(), ad = out(), desc = Buffer.alloc(304); ok(ask(d, guid('54ec77fa-1377-44e6-8c32-88fd5f44c84c'), dx), 'the device'); ok(method(7, 'p')(dx[0], ad), 'the adapter'); ok(method(8, 'p')(ad[0], desc), 'its name'); C.name = desc.toString('utf16le', 0, 256).split('\0')[0]; const par = out(); ok(method(6, 'pp')(ad[0], F1, par), 'its factory'); C.factory = par[0]; release(ad[0]); release(dx[0]); }
  return C;
}

// The picture on the screen: two of them, one shown while the other's drawn, handed over at the screen's own beat.
const sPresent = method(8, 'uu'), sBuffer = method(9, 'upp'), sSize = method(13, 'uuuuu'), s2Most = method(31, 'u'), s2Wait = method(33, '', 'p');
const K32 = lib('kernel32.dll', { WaitForSingleObject: ['uint32', 'uint64', 'uint32'] });
export function openScreen(C, hwnd, w, h) {
  const f2 = out(), sc = out(), sc2 = out(), T2D = guid('6f15aaf2-d208-4e89-9ab4-489535d34f9c'); ok(ask(C.factory, guid('50c83a1c-e072-4c48-87b0-3630fa36a6d0'), f2), 'DXGI 1.2');
  let FLAGS = 64, tear = false;                            // (64: it can be waited for)
  { const f5 = out(); if (!(ask(C.factory, guid('7632e1f5-ee65-4dca-87fd-84cd75f8838d'), f5) & 0x80000000)) { const yes = new Uint32Array(new ArrayBuffer(8)); if (!(method(28, 'upu')(f5[0], 0, ptr(yes), 4) & 0x80000000) && yes[0]) { FLAGS |= 2048; tear = true; } release(f5[0]); } }      // (2048: with no limit on pictures a second, one may go up in the middle of the screen's own beat)
  const make = (n, flags) => method(15, 'pppppp')(f2[0], C.d, hwnd, u32(w, h, 28, 0, 1, 0, 0x20, n, 0, 4, 0, flags), 0n, 0n, sc); if (make(3, FLAGS) & 0x80000000) { FLAGS = 64; tear = false; ok(make(2, FLAGS), 'the window’s picture'); } method(8, 'pu')(C.factory, hwnd, 3);
  const S = { p: sc[0], w, h, onto: 0n, tex: 0n, wait: 0n, shown: 0 };
  if (!(ask(sc[0], guid('a8be2ac4-199f-4946-b331-79599fb98de7'), sc2) & 0x80000000)) { s2Most(sc2[0], 1); S.wait = s2Wait(sc2[0]); }
  // How many pictures may be in the works. One: what you see is never more than one behind your hand, but the processor and the chip take turns, each waiting for the other. Two: they work side by side, up to twice the pictures.
  // (It was always one: on a good computer half of it stood idle, "my GPU is going to like 40% usage", Connor, 29 Dec. main.js says when.)
  S.most = 1; S.atOnce = n => { if (n !== S.most && S.wait) { S.most = n; s2Most(sc2[0], n); } };
  const back = () => { const o = out(); ok(sBuffer(S.p, 0, T2D, o), 'the back picture'); S.tex = o[0]; ok(dTarget(C.d, S.tex, 0n, o), 'its target'); S.onto = o[0]; };
  back();
  S.size = (W, H) => { if (W === S.w && H === S.h || !W || !H) return; C.onto([], 1, 1); release(S.onto); release(S.tex); ok(sSize(S.p, 0, W, H, 0, FLAGS), 'the new size'); S.w = W; S.h = H; back(); };
  S.ready = ms => !S.wait || K32.WaitForSingleObject(S.wait, ms) === 0;
  S.show = (beat = 1) => { S.shown++; return sPresent(S.p, beat, beat === 0 && tear ? 512 : 0); };   // (0x087a0001: nobody can see it now)
  return S;
}
