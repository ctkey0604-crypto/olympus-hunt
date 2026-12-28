// Where attacks go, in numbers: node test/aim_check.mjs. The game's own controls (sample, input.js) against somebody who walks, dodges or stands.
// On a phone the red button locks on. With a pointer everything goes exactly where it points, by click or by J, and nobody is ever marked
// (Connor, 27 Dec). With keys alone you swing the way you face.
import { createMatch, stepMatch } from '../src/shared/match.js';
import { makeConfig } from '../src/shared/config.js';
let clockT = 100; Object.defineProperty(globalThis, 'performance', { value: { now: () => clockT * 1000 }, configurable: true });
globalThis.document = { body: { classList: { toggle() {} } }, querySelectorAll: () => [], getElementById: () => null, addEventListener() {} };
const { Input, sample } = await import('../src/client/input.js');
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; };
let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
Input.enabled = true; Input.vw = 800; Input.vh = 450;
const marked = {};
function fight(w, how, dodge, dist, off = 0, secs = 45) {
  const m = createMatch({ seed: 9, cfg: makeConfig({}), people: [{ name: 'Me' }] }), me = m.fighters.find(f => f.ctrl === 'human'), foe = m.fighters.find(f => f.team !== me.team);
  m.phase = 'live'; m.liveT = -999; foe.ctrl = 'human'; m.map.tiles.fill(0); m.map.sKind.fill(0); m.builds = {}; m.chests.length = 0;
  const cx = m.map.cx, cy = m.map.cy; me.weapons = [{ w, r: 0 }, null]; me.slot = 0; Input.lag = 0; Input.down.clear(); Input.held.atk = false; Input.mode = how === 'keys' ? 'keys' : how === 'phone' ? 'touch' : 'mouse'; Input.aimInfo.lock = 0; if (how === 'keys') me.aim = off;
  let shots = 0, hits = 0, dir = 1, turnT = 0, k = 0;
  for (let i = 0; i < secs * 60; i++) {
    clockT += 1 / 60; for (const f of m.fighters) if (f !== me && f !== foe) { f.x = f.px = 30; f.y = f.py = 30; f.alive = false; f.respawnT = 1e9; }
    me.x = me.px = cx; me.y = me.py = cy; me.hp = 100; me.shieldT = foe.shieldT = 0; foe.hp = 100; foe.alive = true; me.stamina = 100;
    if ((turnT -= 1 / 60) < 0) { dir = -dir; turnT = 0.35 + rand() * 0.6; }
    if (Math.abs(foe.y - cy) > 60) dir = foe.y > cy ? -1 : 1;
    foe.x = cx + dist; if (!i) foe.y = foe.py = cy;
    const real = Math.atan2(foe.y - me.y, foe.x - me.x), a = real + off; Input.mouse.t = how === 'keys' || how === 'phone' ? -99 : clockT;
    Input.mouse.x = 400 + Math.cos(a) * 180; Input.mouse.y = 225 - 6 + Math.sin(a) * 180;
    const bow = w === 'bow'; k++; const on = bow ? k % 66 < 50 : k % 40 < 4;
    if (how === 'J' || how === 'keys') { if (on) { if (!Input.down.has('KeyJ')) Input.press('atk'); Input.down.add('KeyJ'); } else Input.down.delete('KeyJ'); } else { if (on && !Input.held.atk) Input.press('atk'); Input.held.atk = on; }
    const b = sample(m, me, (x, y) => ({ x: x - 400 + me.x, y: y - 225 + me.y })), s0 = me.shots + me.swings, h0 = foe.dmgTaken;
    stepMatch(m, { [me.id]: b, [foe.id]: { mx: 0, my: dodge ? dir : 0, aim: 0 } });
    if (Input.aimInfo.target) marked[how] = 1;
    shots += me.shots + me.swings - s0; if (foe.dmgTaken > h0) hits++;
  }
  return shots ? hits / shots : -1;
}
const pc = v => Math.round(v * 100) + '%', row = (what, v) => { console.log('     ', what.padEnd(58), pc(v)); return v; };
const bowP = row('phone: bow, somebody dodging 150 px off', fight('bow', 'phone', true, 150)), bowFar = row('phone: bow, dodging 240 px off', fight('bow', 'phone', true, 240)), bowStill = row('phone: bow, somebody standing still', fight('bow', 'phone', false, 150)), swP = row('phone: sword, dodging close by', fight('sword', 'phone', true, 20));
const on = row('mouse: bow, right on somebody standing still', fight('bow', 'mouse', false, 150)), off = row('mouse: bow, 8° off them', fight('bow', 'mouse', false, 150, 0.14)), hand = row('mouse: bow, kept on somebody dodging', fight('bow', 'mouse', true, 150)), sw = row('mouse: sword, pointing at somebody close by', fight('sword', 'mouse', true, 20)), swBack = row('mouse: sword, pointing the other way', fight('sword', 'mouse', true, 20, Math.PI));
const J = row('J: sword, pointing at somebody close by', fight('sword', 'J', true, 20)), JBack = row('J: sword, pointing the other way', fight('sword', 'J', true, 20, Math.PI)), kOn = row('keys alone: sword, facing them', fight('sword', 'keys', false, 20)), kBack = row('keys alone: sword, facing away', fight('sword', 'keys', false, 20, Math.PI));
ok(bowStill > 0.9 && swP > 0.7, 'a phone locks on: somebody standing still, or close by, gets hit'); ok(bowP < 0.75 && bowFar < 0.6, 'dodging still beats a phone\'s bow a good part of the time');
ok(on > 0.9 && sw > 0.7 && J > 0.7 && kOn > 0.7, 'with a pointer, or facing them on keys, you hit what you point at'); ok(off < 0.1 && swBack < 0.1 && JBack < 0.1 && kBack < 0.1, 'and nothing you don\'t: no help');
ok(marked.phone && !marked.mouse && !marked.J && !marked.keys, 'the red corners show on phones only');
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
