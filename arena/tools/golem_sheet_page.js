import { mechSprite, mechArm, MECH_SLAM, MECH_ARM } from '../src/client/art.js';
import { dressed } from '../src/client/skins.js';
import { TEAMS } from '../src/shared/data.js';
const Z = 3, W = 72, H = 84, V = ['side', 'fdiag', 'front', 'bdiag', 'back'], c = document.createElement('canvas'), tm = TEAMS[0]; document.body.append(c); c.width = W * Z * MECH_SLAM; c.height = H * Z * V.length;
const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#64883a'; x.fillRect(0, 0, c.width, c.height); window.LONG = { now: 0, is: MECH_ARM[0] + MECH_ARM[1] };
V.forEach((v, j) => { for (let i = 0; i < MECH_SLAM; i++) {
  const s = dressed(mechSprite(v, i, 0, tm.color, tm.shade, tm.light), 'golem', window.SKIN, tm), X = (i + 0.45) * W, Y = (j + 1) * H - 9; x.fillStyle = '#4f6e2d'; x.fillRect(X * Z - 16 * Z, Y * Z - 3 * Z, 32 * Z, 5 * Z);
  x.drawImage(s.c, Math.round(X - s.ax) * Z, (Y - s.ay) * Z, s.c.width * Z, s.c.height * Z);
  for (const q of [-1, 1]) { const [a, b, e] = mechArm(v, i, q, 0, 0); window.LONG.now = Math.max(window.LONG.now, Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(e[0] - b[0], e[1] - b[1])); }
} });
