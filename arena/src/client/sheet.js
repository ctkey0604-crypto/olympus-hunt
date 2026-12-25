// A picture of every body frame, for checking the art (tools/sprite_sheet.mjs takes a screenshot of it).
import { bodyFrames, FRAME_NAMES, place } from './body.js';
import { LOOKS, CUSTOM, SKINS } from '../shared/data.js';

const S = 6, looks = [
  { skin: LOOKS.skin[0], hair: LOOKS.hair[0], tunic: LOOKS.you },
  { skin: LOOKS.skin[3], hair: LOOKS.hair[1], tunic: LOOKS.tunic[0] },
];
const c = document.createElement('canvas'); document.body.appendChild(c);
c.width = 40 + FRAME_NAMES.length * 30 * S / 1.5; c.height = 40 + 11 * 34 * S / 1.5;
const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
x.fillStyle = '#64883a'; x.fillRect(0, 0, c.width, c.height);
x.font = '14px monospace';
let row = 0;
for (const look of looks) for (const dir of ['side', 'fdiag', 'front', 'bdiag', 'back']) {
  const F = bodyFrames(look)[dir];
  FRAME_NAMES.forEach((n, i) => {
    const fr = F[n]; if (!fr) return;
    const cx = 60 + i * 20 * S, cy = 30 + (row + 1) * 26 * S - 8;
    const p = place(fr, 0, 0, false);
    x.drawImage(fr.n, cx + p.dx * S, cy + p.dy * S, fr.n.width * S, fr.n.height * S);
    x.fillStyle = '#ff0'; x.fillRect(cx + (p.hx) * S, cy + (p.hy) * S, 3, 3);
    if (row === 0) { x.fillStyle = '#fff'; x.fillText(n, cx - 20, 20); }
  });
  x.fillStyle = '#fff'; x.fillText(dir, 4, 30 + (row + 1) * 26 * S - 60);
  row++;
}
const R = bodyFrames(looks[0]).roll;
R.forEach((r, i) => x.drawImage(r, 60 + i * 14 * S, 30 + (row + 1) * 26 * S - 70, r.width * S, r.height * S));
x.drawImage(bodyFrames(looks[0]).dead, 60 + 5 * 14 * S, 30 + (row + 1) * 26 * S - 70, bodyFrames(looks[0]).dead.width * S, bodyFrames(looks[0]).dead.height * S);

// ...and every hairstyle and hat from all five views, on both bodies: standing, and walking the other way (mirrored).
{
  const c2 = document.createElement('canvas'), Z = 5, rows = [...CUSTOM.style.options.map(s => ({ style: s })), ...CUSTOM.hat.options.slice(1).map(h => ({ hat: h })), ...SKINS.head.slice(1).map(s => ({ hat: s.hat }))]; c2.id = 'hats'; document.body.appendChild(c2);
  c2.width = 90 + 21 * 17 * Z; c2.height = 24 + rows.length * 23 * Z; const y = c2.getContext('2d'); y.imageSmoothingEnabled = false; y.fillStyle = '#64883a'; y.fillRect(0, 0, c2.width, c2.height); y.font = '14px monospace';
  rows.forEach((o, j) => { y.fillStyle = '#fff'; y.fillText(o.style || o.hat, 4, 90 + j * 23 * Z); let i = 0;
    for (const body of ['a', 'b']) for (const dir of ['front', 'fdiag', 'side', 'bdiag', 'back']) for (const [k, flip] of [['idle', false], ['walk', true], ...(dir === 'side' && body === 'a' ? [['over', false]] : [])]) {
      const fr = bodyFrames({ ...looks[0], outfit: ['#4a7fd0', '#2c4f8c'], ...o, body })[dir][k], p = place(fr, 0, 0, flip), cx = 90 + (i++ + 0.5) * 17 * Z, cy = 20 + (j + 1) * 23 * Z - 6, s = flip ? fr.f : fr.n;
      y.drawImage(s, cx + p.dx * Z, cy + p.dy * Z, s.width * Z, s.height * Z); if (!j) { y.fillStyle = '#fff'; y.fillText(dir, cx - 20, 14); }
    } });
}
