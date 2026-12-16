// CHAT. People type lines (to their team, or to everyone); the lines go out as 'chat' events like anything else that
// happens, so online the server passes them on (team lines only to that team).
// Bots never say anything (Connor, 16 Dec: "make them silent but intelligent"), but they understand a teammate's
// commands and act on them: "help at our Hearth" / "defend" / "home" brings them back, "push with me" / "attack" / "go"
// brings them along (follow.js). Deterministic, so the server and an offline match work the same way.

import { emit } from './events.js';
import { callPush, callHome } from './follow.js';

export const CHAT_MAX = 80;
// Ready-made lines for phones (and anyone who'd rather tap). Bots act on the first two (calls).
export const QUICK = ['Push with me!', 'Help at our Hearth!', 'On my way', 'Need wood', 'Nice!', 'gg'];

const BAD = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fag\w*|retard\w*|whore\w*|slut\w*|kys)\b/gi;
export function cleanChat(t) {
  return String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX).replace(BAD, w => '*'.repeat(w.length));
}

const S = m => m._chat || (m._chat = { said: {}, callT: {} });

// Someone says something. all: to everyone (otherwise their team only). Returns false when it's empty or too fast.
export function say(m, f, text, all) {
  text = cleanChat(text);
  if (!f || !text) return false;
  const C = S(m), times = (C.said[f.id] || []).filter(t => m.time - t < 8);
  if (times.length >= 5) { C.said[f.id] = times; return false; }   // five lines in eight seconds at most
  times.push(m.time); C.said[f.id] = times;
  emit(m, 'chat', { id: f.id, team: all ? -1 : f.team, text });
  if (f.ctrl === 'human') heard(m, f, text);
  return true;
}

// A person said something: if it's a command, their team's bots act on it, without a word. Anything else, they let pass.
function heard(m, h, text) {
  const C = S(m), t = ' ' + text.toLowerCase().replace(/[^a-z0-9' ]/g, ' ') + ' ';
  if (m.time < (C.callT[h.id] || 0)) return;                                  // one call every few seconds is plenty
  const has = re => re.test(t);
  if (has(/ (bot|bots|ai|npc|real) /)) return;                                // a line about bots isn't a command
  if (has(/ (help|defend|def|home|base|back) /) || has(/ hearth /) && !has(/ their /)) {
    if (callHome(m, h).length) C.callT[h.id] = m.time + 4;
  } else if (has(/ (push|attack|raid|follow|come|go|gogo|charge|rush) /) || has(/ with me /)) {
    if (callPush(m, h).length) C.callT[h.id] = m.time + 4;
  }
}
