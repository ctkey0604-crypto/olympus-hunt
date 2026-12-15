// Records the game's music (made in code, client/audio.js) to sound files you can listen to, without opening the game:
// test/listen/music-lobby.mp3 and music-match.mp3 (needs ffmpeg for the mp3; otherwise keeps the .wav).
//   node tools/record_music.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'test', 'listen');
mkdirSync(OUT, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');
let src = readFileSync(join(HERE, '..', 'src', 'client', 'audio.js'), 'utf8').replace(/^export /gm, '');
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('about:blank');
for (const [song, secs] of [['lobby', 84], ['match', 36]]) {
  const b64 = await p.evaluate(async ([src, song, secs]) => {
    const sr = 44100;
    const run = new Function('OAC', 'song', 'secs', 'sr', src + `
      ac = new OAC(2, sr * secs, sr);
      master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, sr, sr); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const S = SONGS[song], sp = 60 / S.bpm / 2;
      musicGain = ac.createGain(); musicGain.gain.value = S.vol / 0.2 * 0.6; musicGain.connect(master);   // louder than in game, so it can be judged on its own
      for (let i = 0, t = 0.05; t < secs - 1; i++, t += sp) stepAt(S, i, t, sp);
      return ac.startRendering();`);
    const buf = await run(OfflineAudioContext, song, secs, sr);
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
    const out = new DataView(new ArrayBuffer(44 + n * 4));
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); ws(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, n * 4, true);
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]));
    for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    let s = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return [btoa(s), peak];
  }, [src, song, secs]);
  const wav = join(OUT, `music-${song}.wav`);
  writeFileSync(wav, Buffer.from(b64[0], 'base64'));
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5', '-b:a', '160k', wav.replace('.wav', '.mp3')]); unlinkSync(wav); } catch (e) { console.log('(no ffmpeg: kept the .wav)'); }
  console.log(song, 'peak', b64[1].toFixed(2));
}
await b.close();
