// THE CHAT ON SCREEN. New lines show bottom-left for a few seconds, then fade. The chat button (or Enter; Shift+Enter
// to talk to everyone) opens the chat box: every line so far, ready-made lines to tap (handy on a phone), a line to
// type in, and who hears you (your team, or everyone). The rules side, and what bots say, is shared/chat.js.

import { QUICK, CHAT_MAX } from '../shared/chat.js';
import { TEAMS } from '../shared/data.js';
import { play } from './audio.js';
import { Input } from './input.js';
import { Settings, saveSettings } from './menus.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SHOW = 4, FADE = 9000, KEEP = 60;
export const Chat = { lines: [], open: false, all: false, send: null };
export const chatMode = () => Settings.chat || 'on';   // on · team (only your team's lines) · off

// send(text, all): hands a line to the match (offline) or the server (online).
export function initChat(send) {
  Chat.send = send;
  $('chatBtn').addEventListener('click', () => (Chat.open ? closeChat() : openChat(false)));
  $('chatX').addEventListener('click', () => closeChat());
  $('chatTo').addEventListener('click', () => { Chat.all = !Chat.all; drawBox(); $('chatIn').focus(); });
  $('chatQuick').innerHTML = QUICK.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('');
  $('chatQuick').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { sendLine(b.dataset.q); closeChat(); } });
  $('chatForm').addEventListener('submit', e => { e.preventDefault(); sendLine($('chatIn').value); closeChat(); });
  $('chatIn').maxLength = CHAT_MAX;
  $('chatIn').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeChat(); }
    else if (e.key === 'Tab') { e.preventDefault(); Chat.all = !Chat.all; drawBox(); }
    e.stopPropagation();
  });
  setInterval(() => { if (Chat.lines.length && !Chat.open) drawLog(); }, 1000);   // let old lines fade away
}
function sendLine(text) {
  text = String(text || '').replace(/\s+/g, ' ').trim();
  if (!text || !Chat.send || chatMode() === 'off') return;
  Chat.send(text.slice(0, CHAT_MAX), Chat.all);
  play('chatSend', 0.6);
}
export function openChat(all) {
  if (chatMode() === 'off') return;
  Chat.open = true; Chat.all = !!all;
  Input.down.clear(); Input.held.atk = Input.held.use = false;
  $('chatBox').hidden = false; $('chatIn').value = ''; document.body.classList.add('chatting');
  drawBox(); drawLog();
  if (!document.body.classList.contains('touch')) $('chatIn').focus();   // (on a phone: the ready-made lines first, the keyboard only if you tap the line)
}
export function closeChat() {
  if (!Chat.open) return;
  Chat.open = false; $('chatBox').hidden = true; document.body.classList.remove('chatting');
  const inp = $('chatIn'); if (document.activeElement === inp) inp.blur();
  drawLog();
}
// A new match: a clean slate.
export function resetChat() { Chat.lines = []; closeChat(); drawLog(); }

// A 'chat' event from the match. F(id) finds a fighter; me: you.
export function chatEvent(e, F, me) {
  const f = F(e.id), mode = chatMode();
  if (!f || mode === 'off') return;
  if (me && e.team >= 0 && e.team !== me.team) return;              // another team's own talk (offline, every line is here)
  if (mode === 'team' && e.team < 0 && me && f.team !== me.team && f !== me) return;
  Chat.lines.push({ name: f.name, team: f.team, text: e.text, all: e.team < 0, mine: f === me, at: performance.now() });
  if (Chat.lines.length > KEEP) Chat.lines.splice(0, Chat.lines.length - KEEP);
  if (f !== me) play('chatGet', 0.45);
  drawLog();
}
const lineHTML = (l, fade) => `<p${fade}>${l.all ? '<i>[all]</i> ' : ''}<b style="color:${TEAMS[l.team] ? TEAMS[l.team].light || TEAMS[l.team].color : '#fff'}">${esc(l.name)}</b> ${esc(l.text)}</p>`;
function drawLog() {
  const log = $('chatLog'); if (!log) return;
  if (Chat.open) {
    const all = $('chatAll');
    all.innerHTML = Chat.lines.length ? Chat.lines.map(l => lineHTML(l, '')).join('') : '<p class="none">No messages yet</p>';
    all.scrollTop = all.scrollHeight;
    log.hidden = true; return;
  }
  const now = performance.now(), recent = Chat.lines.slice(-SHOW).filter(l => now - l.at < FADE);
  log.innerHTML = recent.map(l => lineHTML(l, ` style="animation-delay:${Math.round(FADE - 1500 - (now - l.at))}ms"`)).join('');
  log.hidden = !recent.length;
}
function drawBox() {
  $('chatTo').textContent = Chat.all ? 'Everyone' : 'Team';
  $('chatTo').classList.toggle('all', Chat.all);
  $('chatIn').placeholder = Chat.all ? 'Say something to everyone' : 'Say something to your team';
}
// ---- the lobby: your party's chat ----
// Shown under the stage while someone else is in your party: the last few lines, and a line to type in. The server
// passes the lines on (cleaned, five in eight seconds at most). They stay until you leave the party.
const Party = { code: '', lines: [] };
export function initPartyChat(send) {
  const inp = $('pcIn'); inp.maxLength = CHAT_MAX;
  $('pcForm').addEventListener('submit', e => {
    e.preventDefault();
    const text = inp.value.replace(/\s+/g, ' ').trim();
    if (text) { send(text.slice(0, CHAT_MAX)); play('chatSend', 0.6); }
    inp.value = '';
  });
  $('pcForm').querySelector('button').addEventListener('pointerdown', e => e.preventDefault());   // (Send keeps a phone's keyboard up)
  inp.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); inp.blur(); } e.stopPropagation(); });
}
// room: your party's room, or null; away: in a match (or on the way to one), so the lines wait.
export function showPartyChat(room, away) {
  const box = $('partyChat');
  if (!away && (!room || (Party.code && Party.code !== room.code))) { Party.code = ''; Party.lines = []; }
  if (!away && room) Party.code = room.code;
  const on = !away && !!room && room.people.length > 1 && chatMode() !== 'off';
  if (!on && box.contains(document.activeElement)) document.activeElement.blur();
  box.hidden = !on;
  document.body.classList.toggle('partychat', on);
  if (on) drawParty();
}
export function partyLine(msg, mine) {
  if (chatMode() === 'off') return;
  Party.lines.push({ name: msg.name, text: msg.text, mine });
  if (Party.lines.length > KEEP) Party.lines.shift();
  if (!mine) play('chatGet', 0.45);
  drawParty();
}
// Someone joins your party, or leaves it: a sound for each. Not when everyone files back in after a match, or goes off to one.
const Who = { code: '', at: 0, back: false, pids: null };
export function partySounds(room, away) {
  if (away || !room) { Who.pids = null; return; }
  const now = performance.now(), pids = new Set(room.people.map(p => p.pid));
  if (Who.pids && Who.code === room.code) {
    const came = [...pids].some(p => !Who.pids.has(p)), went = [...Who.pids].some(p => !pids.has(p));
    if (now - Who.at > 5000 || !Who.back) { if (came) play('partyJoin', 0.8); else if (went) play('partyLeave', 0.7); }
  } else {                                               // you've just come in: a new party, or the same one after a match
    Who.back = Who.code === room.code; Who.at = now; Who.code = room.code;
    if (!Who.back && pids.size > 1) play('partyJoin', 0.8);
  }
  Who.pids = pids;
}
function drawParty() {
  const el = $('pcLines');
  el.innerHTML = Party.lines.map(l => `<p><b${l.mine ? ' class="mine"' : ''}>${esc(l.name)}</b> ${esc(l.text)}</p>`).join('');
  el.hidden = !Party.lines.length; el.scrollTop = el.scrollHeight;
}
// Settings: who you hear.
export function setChatMode(v) { Settings.chat = v; saveSettings(); if (v === 'off') { closeChat(); Chat.lines = []; drawLog(); } }
