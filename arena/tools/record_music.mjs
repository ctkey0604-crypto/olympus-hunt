// Records the game's music and sounds (made in code: src/client/audio.js, music.js) to files you can listen to without
// opening the game, in test/listen/: music-lobby.mp3, music-match.mp3 (calm, then a fight building up and dying down) and
// sounds.mp3 (every sound, one after another; the list with times is printed). Needs ffmpeg for the mp3s; otherwise it
// keeps .wav. It also measures each one, and complains about anything silent, broken or far too loud.
//   node tools/record_music.mjs [out folder]
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '../build.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = process.argv[2] || join(HERE, '..', 'test', 'listen');
mkdirSync(OUT, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');
const src = bundle(join(HERE, 'listen.js'));
const b = await chromium.launch();
let problems = 0;
const take = async what => {
  const p = await b.newPage(); await p.goto('about:blank'); await p.addScriptTag({ content: src });
  const r = await p.evaluate(async what => {
    const L = window.LISTEN, sr = 44100, gap = 1.6, secs = what === 'sounds' ? L.SOUNDS.length * gap + 1.5 : what === 'lobby' ? L.LENGTH.lobby + 3 : 100;
    const ac = new OfflineAudioContext(2, Math.ceil(sr * secs), sr); L.A.recording = true; L.wire(ac);
    // a match: 30 s of nothing much, someone about, a fight, the thick of it, and quiet again
    const song = go => { go(0.6); for (let k = 0.5; k < secs - 2; k += 0.5) ac.suspend(k).then(() => { go(Math.min(secs - 2, k + 0.6)); ac.resume(); }); };
    if (what === 'match') song(L.stream('match', t => (t < 30 ? 0 : t < 45 ? 0.4 : t < 62 ? 0.7 : t < 76 ? 1 : 0)));
    else if (what === 'lobby') song(L.stream('lobby'));
    else L.SOUNDS.forEach((n, i) => L.recordSound(n, 0.1 + i * gap));
    const t0 = performance.now(), buf = await ac.startRendering(), took = performance.now() - t0, l = buf.getChannelData(0), rr = buf.getChannelData(1), n = l.length;
    const out = new DataView(new ArrayBuffer(44 + n * 4)), ws = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); ws(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, n * 4, true);
    const measure = (a, z) => { let pk = 0, e = 0, bad = 0, end = a; for (let i = a; i < z; i++) { const v = Math.max(Math.abs(l[i]), Math.abs(rr[i])); if (!(v >= 0)) bad++; if (v > pk) pk = v; if (v > 0.01) end = i; e += l[i] * l[i]; } let loud = 0, w = Math.floor(sr * 0.05); for (let i = a; i + w < z; i += w) { let x = 0; for (let j = 0; j < w; j++) x += l[i + j] ** 2; loud = Math.max(loud, Math.sqrt(x / w)); } return { pk, rms: Math.sqrt(e / (z - a)), loud, bad, len: (end - a) / sr }; };
    const parts = what === 'sounds' ? L.SOUNDS.map((nm, i) => ({ name: nm, at: i * gap, ...measure(Math.floor(i * gap * sr), Math.floor((i + 1) * gap * sr)) })) : Array.from({ length: Math.floor(secs / 10) }, (_, i) => ({ name: what + ' ' + i * 10 + ' s', ...measure(i * 10 * sr, (i + 1) * 10 * sr) }));
    for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, rr[i])) * 32767, true); }
    let s = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { b64: btoa(s), parts, secs, took };
  }, what);
  await p.close();
  const wav = join(OUT, what === 'sounds' ? 'sounds.wav' : `music-${what}.wav`);
  writeFileSync(wav, Buffer.from(r.b64, 'base64'));
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-b:a', '160k', wav.replace('.wav', '.mp3')]); if (!process.env.KEEP_WAV) unlinkSync(wav); } catch (e) { console.log('(no ffmpeg: kept the .wav)'); }
  console.log(`\n${what}: ${r.secs.toFixed(0)} s, worked out in ${(r.took / 1000).toFixed(1)} s`);
  for (const x of r.parts) {
    const wrong = x.bad ? 'BROKEN' : x.pk > 0.99 ? 'TOO LOUD' : x.pk < 0.004 && what !== 'match' ? 'SILENT' : '';
    if (wrong) problems++;
    console.log(`  ${x.at !== undefined ? x.at.toFixed(1).padStart(5) + ' s ' : ''}${x.name.padEnd(12)} peak ${x.pk.toFixed(2)} loudest ${x.loud.toFixed(3)} ${what === 'sounds' ? 'lasts ' + x.len.toFixed(2) + ' s' : 'average ' + x.rms.toFixed(3)} ${wrong}`);
  }
};
await Promise.all(['lobby', 'match', 'sounds'].map(take));
await b.close();
console.log(problems ? '\n' + problems + ' problem(s)' : '\nAll of it plays');
process.exit(problems ? 1 : 0);
