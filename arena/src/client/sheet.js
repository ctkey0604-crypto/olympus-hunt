// A picture of every body frame, for checking the art (tools/sprite_sheet.mjs takes a screenshot of it).
import { bodyFrames, FRAME_NAMES, place } from './body.js';
import { LOOKS } from '../shared/data.js';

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
