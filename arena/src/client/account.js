// YOUR INSPIRAPIXEL ACCOUNT, inside the game: log in, make an account, add an email for getting back in, ask for a new password.
// It's the account Olympus Hunt has: its server (the same site) does all of it already (/api/login, register, forgot, account), so the password goes
// straight there, never to Hearthenfell's own server, and isn't kept. The sign-in is saved where Olympus Hunt saves it: one log-in for both games.
// A reset link in an email opens olympushunt.com/account.html, where the new password is chosen; then you log in here with it.

import { drawWordmark } from './menus.js';
import { Acct, Net, signedIn, keepSession, startAccount, endSession } from './online.js';
import { cloudLine, syncSave } from './cloud.js';
import { ITCH, HOME } from './itch.js';
import { esc } from './hud.js';

const $ = id => document.getElementById(id);
const NAME_OK = /^[A-Za-z0-9_]{3,20}$/, MAIL_OK = /^[^\s@]{1,64}@[^\s@]{1,185}\.[^\s@]{2,}$/;
const ASKED = 'arena.asked.v1', NUDGED = 'arena.nudged.v1';
const flag = k => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
const setFlag = k => { try { localStorage.setItem(k, '1'); } catch (e) { /* fine */ } };
const A = { view: '', first: false, info: null, note: '', bad: false, typed: { name: '', email: '' }, look: () => null, tell: () => {}, poll: 0, back: null };

async function ask(path, body) {
  const headers = { 'content-type': 'application/json' }; if (Acct.token) headers.Authorization = 'Bearer ' + Acct.token;
  let r, d = null;
  try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }); }
  catch (e) { throw new Error('Can’t reach the server. Check your connection and try again.'); }
  try { d = await r.json(); } catch (e) { /* not an answer */ }
  if (!r.ok || !d) { const e = new Error(((d && d.error) || 'Something went wrong. Try again in a minute.').replace(/^Server error: /, '')); e.status = r.status; throw e; }
  return d;
}

// ---- the screens ----
const pw = (label, kind) => `<label>${label}<span class="ac-pw"><input type="password" name="password" autocomplete="${kind}" minlength="6" maxlength="100" required><button type="button" data-ac="show" aria-pressed="false">Show</button></span></label>`;
const nameBox = v => `<label>Account name<input type="text" name="name" value="${esc(v)}" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" required></label>`;
const msg = () => `<p class="ac-msg${A.bad ? ' bad' : ''}" id="acMsg" role="status">${esc(A.note)}</p>`;
const tabs = on => `<div class="ac-tabs">${[['login', 'Log in'], ['create', 'Create account']].map(([v, t]) => `<button type="button" data-ac="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
const VIEWS = {
  login: () => `${tabs('login')}<form id="acForm" novalidate>${nameBox(A.typed.name)}${pw('Password', 'current-password')}${msg()}
    <button type="submit" class="big">Log in</button><button type="button" class="ac-link" data-ac="forgot">Forgot your password?</button></form>`,
  create: () => `${tabs('create')}<form id="acForm" novalidate>${nameBox(A.typed.name)}<small>3 to 20 letters, numbers or underscores. Other players see it.</small>${pw('Password', 'new-password')}<small>At least 6 characters.</small>
    <label>Email, for getting back in<input type="email" name="email" value="${esc(A.typed.email)}" autocomplete="email" maxlength="254" placeholder="you@example.com"></label>
    <small>If you forget your password, the link to a new one goes here. You can skip it, but then a forgotten password can’t be reset.</small>${msg()}
    <button type="submit" class="big">Create account</button></form>`,
  forgot: () => `<h2>Forgot your password?</h2><p>Type your account name, or the email you confirmed. We’ll send a link to choose a new password.</p>
    <form id="acForm" novalidate><label>Account name or email<input type="text" name="who" value="${esc(A.typed.name)}" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="254" required></label>${msg()}
    <button type="submit" class="big">Send the link</button><button type="button" class="ac-link" data-ac="login">Back to log in</button></form>`,
  sent: () => `<h2>Check your email</h2><p>If that account has a confirmed email, a link is on its way. It works for an hour. Look in the spam folder too.</p><p>Choose a new password on the page it opens, then log in here with it.</p>
    <button type="button" class="big" data-ac="login">Back to log in</button>`,
  me: () => {
    const i = A.info;
    if (!i) return `<h2>${esc(Acct.name || '')}</h2>${msg()}<p class="hint">${A.bad ? '' : 'One moment…'}</p>`;
    const state = !i.email ? '<i class="none">None yet</i>' : i.verified ? '<i class="ok">Confirmed</i>' : '<i class="wait">Not confirmed yet</i>';
    return `<h2>${esc(i.name)}</h2><p class="hint">${cloudLine()}</p><form id="acForm" novalidate>
      <label><span>Email for getting back in ${state}</span><input type="email" name="email" value="${esc(i.email)}" autocomplete="email" maxlength="254" placeholder="you@example.com"></label>
      <small>${!i.email ? 'Without one, a forgotten password can’t be reset.' : i.verified ? 'If you forget your password, the link to a new one goes here.' : 'Open the link we sent to this address. Until then it can’t be used to get back in.'}</small>${msg()}
      <div class="ac-row"><button type="submit" class="word on">${i.email ? 'Save' : 'Add email'}</button>${i.email && !i.verified ? '<button type="button" class="word" data-ac="again">Send the link again</button>' : ''}${i.email ? '<button type="button" class="word" data-ac="remove">Remove email</button>' : ''}</div></form>
      <div class="ac-row ac-end"><button type="button" class="big" data-ac="close">Done</button><button type="button" class="word" data-ac="out">Log out</button></div>`;
  },
};
function show(view, note = '', bad = false) {
  A.view = view; A.note = note; A.bad = bad;
  $('acBox').innerHTML = VIEWS[view](); $('acBox').dataset.view = view;
  $('acSkip').textContent = A.first && view !== 'me' ? 'Play as guest' : 'Close'; $('acSkip').hidden = view === 'me';
  clearInterval(A.poll); A.poll = 0;
  if (view === 'me' && A.info && A.info.email && !A.info.verified) A.poll = setInterval(recheck, 6000);   // (the link may be opened on a phone: this screen sees it)
  const i = !matchMedia('(pointer: coarse)').matches && $('acBox').querySelector('input'); if (i && view !== 'me') i.focus(); else $('account').focus();
}
const say = (text, bad = true) => { A.note = text; A.bad = bad; const m = $('acMsg'); if (m) { m.textContent = text; m.classList.toggle('bad', bad); } };

export function openAccount(view = '', first = false) {
  const el = $('account'); if (!el.hidden) return;
  A.first = first; A.back = document.activeElement; el.hidden = false; $('menu').inert = true;
  drawWordmark($('acBrand'), 4);
  if (HOME || Net.ok === false) { $('acBox').innerHTML = '<h2>No connection</h2><p>The game’s server isn’t answering right now, so nobody can log in. You can play against bots, and your progress is saved on this device.</p>'; $('acSkip').hidden = false; $('acSkip').textContent = 'Close'; el.focus(); return; }
  if (Acct.name) { A.info = null; show('me'); load(); } else show(view === 'create' ? 'create' : 'login');
}
export function closeAccount() {
  const el = $('account'); if (!el || el.hidden) return false;
  if (A.first) setFlag(ASKED);
  clearInterval(A.poll); A.poll = 0; A.info = null; A.first = false; el.hidden = true; $('acBox').innerHTML = ''; $('menu').inert = false;
  if (A.back && A.back.isConnected && A.back.focus && A.back !== document.body) A.back.focus({ preventScroll: true }); A.back = null;
  return true;
}
// The itch.io version opens on this once: log in, make an account, or play as a guest.
export function firstAccount() { if (ITCH && !HOME && Net.ok !== false && !signedIn() && !flag(ASKED)) openAccount('create', true); }

async function load(note = '', bad = false) {
  try { A.info = await ask('account'); if (A.view === 'me' && !$('account').hidden) show('me', note, bad); }
  catch (e) { if (A.view !== 'me') return; if (e.status === 401) { await endSession(false); show('login', 'Please log in again.', true); } else show('me', e.message, true); }
}
async function recheck() {                                  // was the email confirmed meanwhile? (whatever is being typed stays)
  if (A.view !== 'me' || !A.info || $('account').hidden) return;
  const d = await ask('account').catch(() => null); if (!d || A.view !== 'me' || !A.info || d.verified === A.info.verified) return;
  A.info = d; show('me', d.verified ? 'Email confirmed. You can always get back in with it now.' : '');
}

// ---- what the buttons do ----
async function into(d) {                                    // logged in (or just made): this browser remembers it, then friends and progress
  keepSession(d.token, d.name);
  const ok = await startAccount(A.look()); if (ok) syncSave(true);
  return ok;
}
const DO = {
  async login(f) {
    const name = f.name.value.trim(), password = f.password.value; A.typed.name = name;
    if (!name || !password) return say('Type your account name and password.');
    const d = await ask('login', { name, password });
    if (!(await into(d))) { await endSession(false); return say('You’re logged in, but the game’s server didn’t answer. Try again in a moment.'); }
    setFlag(ASKED); A.info = await ask('account').catch(() => null);
    if (A.info && !A.info.email && A.info.mail && !flag(NUDGED)) { setFlag(NUDGED); return show('me', 'You’re logged in. Add an email so you can get back in if you forget your password.'); }
    closeAccount(); A.tell(`Logged in as ${Acct.name}`);
  },
  async create(f) {
    const name = f.name.value.trim(), password = f.password.value, email = f.email.value.trim(); Object.assign(A.typed, { name, email });
    if (!NAME_OK.test(name)) return say('Names are 3 to 20 letters, numbers or underscores.');
    if (password.length < 6) return say('Passwords need at least 6 characters.');
    if (email && !MAIL_OK.test(email)) return say('That doesn’t look like an email address.');   // (checked first, so an account isn't made with it left out)
    const d = await ask('register', { name, password });
    setFlag(ASKED); setFlag(NUDGED); await into(d);
    let note = `Welcome, ${d.name}. Your account is ready.`, bad = false;
    if (email) try { await ask('account/email', { email }); note = `Welcome, ${d.name}. We sent a link to ${email}: open it to confirm your email.`; } catch (e) { note = `Your account is ready, but the email didn’t go out: ${e.message}`; bad = true; }
    A.info = null; A.view = 'me'; await load(note, bad);
  },
  async forgot(f) {
    const who = f.who.value.trim(); if (!who) return say('Type your account name or email.');
    await ask('forgot', { who }); show('sent');
  },
  async me(f) {
    const email = f.email.value.trim();
    if (!email) return say('Type an email address.');
    if (!MAIL_OK.test(email)) return say('That doesn’t look like an email address.');
    if (email.toLowerCase() === A.info.email) return say(A.info.verified ? 'That’s the email you have now.' : 'We already sent a link there. Use Send the link again if it’s lost.', false);
    await ask('account/email', { email, news: A.info.news }); await load(`We sent a link to ${email.toLowerCase()}: open it to confirm.`);
  },
};
const PRESS = {
  login: () => show('login'), create: () => show('create'), forgot: () => show('forgot'), close: () => closeAccount(),
  show(b) { const i = b.parentElement.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on); i.focus(); },
  async again() { await ask('account/email', { email: A.info.email, news: A.info.news, resend: true }); say(`Sent again to ${A.info.email}.`, false); },
  async remove(b) {                                         // two taps: the first asks
    if (!b.classList.contains('sure')) { b.classList.add('sure', 'danger'); b.textContent = 'Tap again: remove it'; return; }
    await ask('account/email', { email: '' }); await load('Email removed.');
  },
  async out() { const who = Acct.name; await Promise.race([syncSave(), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); await endSession(true); closeAccount(); A.tell(`${who} is logged out`); },
};
async function busy(fn) {                                   // one thing at a time; whatever goes wrong is said on the screen
  const el = $('account'); if (el.classList.contains('busy')) return;
  try { const p = fn(); if (p && p.then) { el.classList.add('busy'); await p; } } catch (e) { say(e.message || 'Something went wrong. Try again in a minute.'); } finally { el.classList.remove('busy'); }
}
export const accountButton = () => {
  const b = $('acctBtn'); if (!b) return;
  b.querySelector('span').textContent = Acct.name || 'Log in'; b.classList.toggle('in', !!Acct.name);
  b.title = Acct.name ? 'Your InspiraPixel account' : 'Log in with your InspiraPixel account';
};

// look(): your fighter's look, for the friends who see it. tell(text): a line in the lobby.
export function initAccount({ look, tell }) {
  Object.assign(A, { look, tell });
  const el = $('account');
  document.addEventListener('click', e => { const b = e.target.closest('[data-account]'); if (b) openAccount(b.dataset.account); });
  $('acSkip').addEventListener('click', closeAccount);
  el.addEventListener('click', e => { const b = e.target.closest('[data-ac]'); if (b) { const f = b.closest('form') || {}; if (f.name && f.name.value !== undefined) A.typed.name = f.name.value.trim(); busy(() => PRESS[b.dataset.ac](b)); } });
  el.addEventListener('submit', e => { e.preventDefault(); busy(() => { say('', false); return DO[A.view](e.target.elements); }); });
  // the game's keys do nothing under this screen; Esc closes it, and Tab stays inside
  addEventListener('keydown', e => {
    if (el.hidden || document.body.classList.contains('gated')) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); closeAccount(); return; }
    if (e.key !== 'Tab') return;
    const all = [...el.querySelectorAll('input,button')].filter(x => x.offsetWidth), i = all.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  }, true);
  addEventListener('focus', () => { if (A.poll) recheck(); });
  document.addEventListener('account', accountButton); accountButton();
}
