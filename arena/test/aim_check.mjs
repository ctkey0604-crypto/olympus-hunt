// How good the aim help is, in numbers: node test/aim_check.mjs. The game's own controls (sample, input.js) against somebody who walks, dodges or
// stands, on every way of aiming: J (auto-aim, the same as a phone's button), a trackpad left alone a bit off them, and a pointer kept on them.
import { createMatch, stepMatch } from '../src/shared/match.js';
import { makeConfig } from '../src/shared/config.js';
let clockT = 100; Object.defineProperty(globalThis, 'performance', { value: { now: () => clockT * 1000 }, configurable: true });
globalThis.document = { body: { classList: { toggle() {} } } };
const { Input, sample } = await import('../src/client/input.js');
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; };
let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
Input.enabled = true; Input.vw = 800; Input.vh = 450;
function fight(w, how, dodge, dist, off = 0, secs = 45) {
  const m = createMatch({ seed: 9, cfg: makeConfig({}), people: [{ name: 'Me' }] }), me = m.fighters.find(f => f.ctrl === 'human'), foe = m.fighters.find(f => f.team !== me.team);
  m.phase = 'live'; m.liveT = -999; foe.ctrl = 'human'; m.map.tiles.fill(0); m.map.sKind.fill(0); m.builds = {}; m.chests.length = 0;
  const cx = m.map.cx, cy = m.map.cy; me.weapons = [{ w, r: 0 }, null]; me.slot = 0; Input.lag = 0; Input.down.clear(); Input.held.atk = false; Input.mode = how === 'J' ? 'keys' : 'mouse'; Input.aimInfo.lock = 0;
  let shots = 0, hits = 0, dir = 1, turnT = 0, k = 0;
  for (let i = 0; i < secs * 60; i++) {
    clockT += 1 / 60; for (const f of m.fighters) if (f !== me && f !== foe) { f.x = f.px = 30; f.y = f.py = 30; f.alive = false; f.respawnT = 1e9; }
    me.x = me.px = cx; me.y = me.py = cy; me.hp = 100; me.shieldT = foe.shieldT = 0; foe.hp = 100; foe.alive = true; me.stamina = 100;
    if ((turnT -= 1 / 60) < 0) { dir = -dir; turnT = 0.35 + rand() * 0.6; }
    if (Math.abs(foe.y - cy) > 60) dir = foe.y > cy ? -1 : 1;
    foe.x = cx + dist; if (!i) foe.y = foe.py = cy;
    const real = Math.atan2(foe.y - me.y, foe.x - me.x), a = real + off; Input.mouse.t = clockT; Input.mouse.moveT = how === 'pad' ? -99 : clockT;
    Input.mouse.x = 400 + Math.cos(a) * 180; Input.mouse.y = 225 - 6 + Math.sin(a) * 180;
    const bow = w === 'bow'; k++; const on = bow ? k % 66 < 50 : k % 40 < 4;
    if (how === 'J') { if (on) { if (!Input.down.has('KeyJ')) Input.press('atk'); Input.down.add('KeyJ'); } else Input.down.delete('KeyJ'); } else { if (on && !Input.held.atk) Input.press('atk'); Input.held.atk = on; }
    const b = sample(m, me, (x, y) => ({ x: x - 400 + me.x, y: y - 225 + me.y })), s0 = me.shots + me.swings, h0 = foe.dmgTaken;
    stepMatch(m, { [me.id]: b, [foe.id]: { mx: 0, my: dodge ? dir : 0, aim: 0 } });
    shots += me.shots + me.swings - s0; if (foe.dmgTaken > h0) hits++;
  }
  return shots ? hits / shots : -1;
}
const pc = v => Math.round(v * 100) + '%', row = (what, v) => { console.log('     ', what.padEnd(58), pc(v)); return v; };
const bowJ = row('bow, J, somebody dodging 150 px off', fight('bow', 'J', true, 150)), bowJfar = row('bow, J, dodging 240 px off', fight('bow', 'J', true, 240)), bowStill = row('bow, J, somebody standing still', fight('bow', 'J', false, 150));
const pad = row('bow, trackpad left alone 8° off, dodging 150 px off', fight('bow', 'pad', true, 150, 0.14)), padStill = row('bow, trackpad 8° off, standing still', fight('bow', 'pad', false, 150, 0.14)), padWide = row('bow, trackpad 20° off, standing still', fight('bow', 'pad', false, 150, 0.35)), hand = row('bow, pointer kept right on them, dodging 150 px off', fight('bow', 'mouse', true, 150));
const swJ = row('sword, J, dodging close by', fight('sword', 'J', true, 20)), swPad = row('sword, trackpad left alone 35° off', fight('sword', 'pad', true, 20, 0.6)), swBack = row('sword, trackpad pointing the other way', fight('sword', 'pad', true, 20, Math.PI));
ok(bowStill > 0.9 && padStill > 0.6, 'somebody standing still gets hit'); ok(swJ > 0.7 && swPad > 0.7, 'a sword finds whoever is beside you, with J or a trackpad');
ok(bowJ < 0.75 && bowJfar < 0.6 && pad <= bowJ + 0.1, 'dodging beats a helped bow a good part of the time'); ok(padWide < 0.1 && swBack < 0.1, 'you still have to point at them');
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
