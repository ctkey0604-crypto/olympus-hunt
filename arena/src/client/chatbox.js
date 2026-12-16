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
// Settings: who you hear.
export function setChatMode(v) { Settings.chat = v; saveSettings(); if (v === 'off') { closeChat(); Chat.lines = []; drawLog(); } }
