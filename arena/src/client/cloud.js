// YOUR ACCOUNT'S SAVE: signed in, your level, crates, skins, records and look are kept on the server too, so they're there on every device and after
// clearing the browser. The game always plays from this browser's copy, online or not; this joins it with the account's (shared/save.js) when the
// game opens, a moment after anything changes, and when you come back to it. No answer: nothing is lost, it tries again.
//
// This browser remembers, next to the save: whose it is, the copy it last shared (base) and its number (rev), and any push it never heard back
// about (pend), so one that did arrive isn't counted again.

import { Records, Settings, saveRecords, saveSettings, giveCrates, SaveHook, saveKeep, saveLoad } from './menus.js';
import { cleanSave, mergeSave, sameSave } from '../shared/save.js';
import { Acct, accountApi } from './online.js';
import { esc } from './hud.js';
import { HOME, carried } from './itch.js';

const SYNC = 'arena.sync.v1', STASH = 'arena.save.';
export const Cloud = { state: 'off', off: false, S: saveLoad(SYNC, { owner: null, rev: 0, base: null, pend: [] }), busy: false, again: false, timer: 0, wait: 0 };
const mySave = () => cleanSave({ ...Records, look: Settings.look });
const cloudReady = () => !!Acct.name && !Acct.forgot && !Cloud.off;
const cloudState = s => { if (Cloud.state !== s) { Cloud.state = s; document.dispatchEvent(new CustomEvent('cloud')); } };
function putSave(v) {                                       // a joined save becomes this browser's
  const { look, ...rest } = v; Object.assign(Records, rest); Settings.look = look; giveCrates();
  Cloud.quiet = true; saveRecords(); saveSettings(); Cloud.quiet = false; document.dispatchEvent(new CustomEvent('cloud', { detail: 'new' }));
}
// Somebody else signed in on this browser: the one before keeps theirs here, to one side, and this one gets their own.
function cloudOwner() {
  const S = Cloud.S, me = Acct.name.toLowerCase(); if (S.owner === me) return;
  if (S.owner) {
    saveKeep(STASH + S.owner, { save: mySave(), sync: S });
    const old = saveLoad(STASH + me, {}); Cloud.S = old.sync && old.sync.owner === me ? old.sync : { owner: me, rev: 0, base: null, pend: [] }; putSave(cleanSave(old.save));
  } else S.owner = me;                                      // (played without an account till now: it's theirs)
  saveKeep(SYNC, Cloud.S);
}
SaveHook.saved = () => { if (Cloud.off) return; saveKeep(SYNC, Cloud.S); if (!Cloud.quiet) cloudSoon(2000); };
function cloudSoon(ms) { if (!cloudReady()) return; clearTimeout(Cloud.timer); Cloud.timer = setTimeout(() => syncSave(), ms); }
const pushBody = () => { const S = Cloud.S, id = Math.random().toString(36).slice(2, 12), snap = mySave(); S.pend = [...S.pend.slice(-4), { id, snap }]; saveKeep(SYNC, S); return { rev: S.rev, id, data: snap }; };

export async function syncSave(look = false) {
  if (!cloudReady()) return;
  if (Cloud.busy) { Cloud.again = Cloud.again || (look === true ? 'look' : 'push'); return; }
  Cloud.busy = true; clearTimeout(Cloud.timer);
  const who = Acct.name;
  try {
    cloudOwner();
    if (look === true || Cloud.look) { look = true; Cloud.look = false; }
    let got = look === true || !Cloud.S.base || Cloud.S.pend.length ? await accountApi('api/save') : null, ok = false;
    for (let k = 0; k < 5 && !ok; k++) {
      if (Acct.name !== who || !cloudReady()) return;
      const S = Cloud.S;
      if (got) {
        if (got.error) throw new Error(got.error);
        if (!got.rev && S.rev) { Object.assign(S, { rev: 0, base: null, pend: [] }); saveKeep(SYNC, S); Cloud.off = true; cloudState('off'); return; }   // (deleted from another device: not put back behind your back)
        const heard = S.pend.filter(p => (got.ids || []).includes(p.id)).pop(); if (heard) S.base = heard.snap;
        S.pend = [];
        if (got.data) { const mine = mySave(), all = mergeSave(S.base, mine, got.data); S.base = cleanSave(got.data); S.rev = got.rev; if (sameSave(all, mine)) saveKeep(SYNC, S); else putSave(all); }
      }
      if (S.base && sameSave(mySave(), S.base)) { ok = true; break; }
      const body = pushBody(), r = await accountApi('api/save', body);
      if (r.ok) { S.base = body.data; S.rev = r.rev; S.pend = []; saveKeep(SYNC, S); ok = true; } else got = r.clash ? r : { error: r.error || 'No answer' };
    }
    if (!ok) throw new Error('Busy');
    Cloud.wait = 0; cloudState('saved');
  } catch (e) { cloudState('waiting'); Cloud.wait = Math.min(300e3, (Cloud.wait || 7500) * 2); }
  finally { Cloud.busy = false; }
  if (Cloud.again) { Cloud.look = Cloud.look || Cloud.again === 'look'; Cloud.again = false; cloudSoon(300); } else if (Cloud.wait) cloudSoon(Cloud.wait);
}
// The itch.io version: what was played in the file on itch.io (with no server) comes along to olympushunt.com, once: the last copy that came is
// remembered, so only what's new since is added.
const CARRY = 'arena.itch.v1';
export const carryOut = () => ({ save: mySave(), name: Settings.name || '' });
export function carryIn() {
  const got = carried(); if (!got) return;
  const last = saveLoad(CARRY, {}).save || null, now = cleanSave(got.save);
  if (sameSave(last, now)) return;
  if (!sameSave(now, cleanSave({}))) putSave(mergeSave(last, now, mySave()));
  if (!Settings.name && typeof got.name === 'string') { Settings.name = got.name.slice(0, 12); saveSettings(); }
  saveKeep(CARRY, { save: now });
}
// One line for the panels: where your progress is kept.
export function cloudLine() {
  if (Acct.forgot || (Cloud.off && Acct.name)) return 'Your progress is on this device only for now.';
  if (HOME) return 'Your progress is saved in this browser.';
  if (!Acct.token) return 'Your progress is saved on this device only. <button type="button" class="inline" data-account="login">Log in</button> to keep it on every device.';
  if (Cloud.state === 'saved') return `Your progress is saved to your account (${esc(Acct.name || '')}).`;
  return Cloud.state === 'waiting' ? 'Saved on this device. Your account will get it when the server answers.' : 'Saved on this device. Checking your account…';
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!cloudReady()) return;
    if (document.visibilityState === 'visible') { syncSave(true); return; }
    if (!Cloud.busy && Cloud.S.base && Cloud.S.owner === Acct.name.toLowerCase() && !sameSave(mySave(), Cloud.S.base)) accountApi('api/save', pushBody(), true).catch(() => {});   // (going away: sent even if the page closes; the answer is asked for next time)
  });
  addEventListener('online', () => cloudSoon(1000));
}
