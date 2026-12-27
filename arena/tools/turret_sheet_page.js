import { buildingSprite } from '../src/client/art.js';
import { turretFire } from '../src/client/render.js';
import { TEAMS } from '../src/shared/data.js';
const Z = 4, W = 44, H = 76, K = [0, 0.1, 0.2, 0.3, 0.42, 0.55, 0.7, 0.8, 0.9, 0.97, 1], c = document.createElement('canvas'), x = c.getContext('2d'); document.body.append(c); c.width = W * K.length * Z; c.height = H * 2 * Z;
x.imageSmoothingEnabled = false; x.scale(Z, Z); x.fillStyle = '#64883a'; x.fillRect(0, 0, 9999, 9999);
[0, 1].forEach(j => K.forEach((k, i) => { const tm = TEAMS[j], s = buildingSprite('turret', tm.color, tm.shade, tm.light, 0, 1), X = i * W + 6, B = (j + 1) * H - 5; x.drawImage(s.c, X - s.ax, B - s.ay); turretFire(x, X + 16, B, k, 3 + k * 3.2, tm.flame, i); }));
