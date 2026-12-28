// THE FIRST-MATCH GUIDE: for someone new, one small step at a time in the corner of the screen (wood, walls, an
// armory, a weapon, a takedown), each ticked off as it happens. Once all are done it doesn't show again (Settings
// can bring it back). Where you got to is saved with your records.

import { piecesOf } from './pieces.js';
import { Records, saveRecords } from './menus.js';
import { play } from './audio.js';
import { cap } from './keys.js';

const $ = id => document.getElementById(id);
const hasArmory = (m, team) => piecesOf(m).some(b => b.team === team && b.kind === 'armory');
// Each step: what to do, how far along you are (val), and the goal.
const STEPS = [
  { text: () => 'Punch trees for wood', goal: 20, val: (m, me) => me.wood + me.built * 20 },
  { text: t => t ? 'Tap Build, then tap the ground to wall in your Hearth' : `Press ${cap('build')}, then 1 again and again to wall in your Hearth`, goal: 3, val: (m, me) => me.built },
  { text: () => 'Build an Armory: your team gets weapons', goal: 1, val: (m, me) => (hasArmory(m, me.team) ? 1 : 0) },
  { text: t => `Take a weapon at your Armory${t ? '' : ` (${cap('use')})`}`, goal: 1, val: (m, me) => (me.weapons.some(w => w) ? 1 : 0) },
  { text: () => 'Take down an enemy', goal: 1, val: (m, me) => me.kills },
];
const G = { doneT: 0, last: -1 };
export const guideOn = () => (Records.guide || 0) < STEPS.length;
export function resetGuide() { Records.guide = 0; saveRecords(); }

export function updateGuide(m, me, touch, now) {
  const el = $('guide');
  const i = Records.guide || 0;
  if (!me || m.phase !== 'live' || i >= STEPS.length + 1) { if (!el.hidden) el.hidden = true; return; }
  if (i === STEPS.length) {                          // all done: a last word, then gone for good
    el.hidden = false;
    if (G.last !== i) { G.last = i; G.doneT = now; el.className = 'done'; el.innerHTML = `<small>FIRST MATCH</small><b>You've got it!</b><span>Win on points: takedowns, wrecked buildings and enemy Hearths.</span>`; }
    if (now - G.doneT > 7) { Records.guide = STEPS.length + 1; saveRecords(); el.hidden = true; }
    return;
  }
  const S = STEPS[i], v = Math.min(S.goal, S.val(m, me));
  if (el.hidden === (me.alive && !me.mech)) el.hidden = !(me.alive && !me.mech);
  if (G.last !== i) { G.last = i; G.doneT = 0; el.className = ''; }
  const key = i + ':' + v + ':' + touch;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = `<small>FIRST MATCH · ${i + 1} of ${STEPS.length}</small><b>${S.text(touch)}</b>` + (S.goal > 1 ? `<i style="--p:${Math.round((v / S.goal) * 100)}%"></i><span>${v} / ${S.goal}</span>` : '');
  }
  if (v >= S.goal) {                                 // ticked: a moment to see it, then the next step
    if (!G.doneT) { G.doneT = now; el.classList.add('tick'); play('favor', 0.8); }
    else if (now - G.doneT > 1.2) { Records.guide = i + 1; saveRecords(); }
  }
}
