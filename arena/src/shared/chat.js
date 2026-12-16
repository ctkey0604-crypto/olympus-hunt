// CHAT. People type lines (to their team, or to everyone); the lines go out as 'chat' events like anything else that
// happens, so online the server passes them on (team lines only to that team). Bots chat too, the way people do in a
// match: short, lowercase, now and then. Some say nothing all game, some talk a lot. They answer a teammate's call, and
// when a bot says "omw" it really comes (follow.js). They react to what happens: a Hearth going out, their walls being
// hit, a good takedown, the end of the match. Bots never answer a question about who's a bot.
// Each line waits a little before it shows, as long as it would take to type it.
// Deterministic (rnd(m) only), so the server and an offline match work the same way.

import { rnd } from './rng.js';
import { emit } from './events.js';
import { callPush, callHome } from './follow.js';

export const CHAT_MAX = 80;
// Ready-made lines for phones (and anyone who'd rather tap): what bots understand as calls.
export const QUICK = ['Push with me!', 'Help at our Hearth!', 'On my way', 'Need wood', 'Nice!', 'gg'];

const BAD = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fag\w*|retard\w*|whore\w*|slut\w*|kys)\b/gi;
export function cleanChat(t) {
  return String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX).replace(BAD, w => '*'.repeat(w.length));
}

const S = m => m._chat || (m._chat = { q: [], said: {}, p: {}, teamT: {}, plan: {}, replyT: {} });
const pickOf = (m, L) => L[Math.floor(rnd(m) * L.length)];

// Someone says something. all: to everyone (otherwise their team only). Returns false when it's empty or too fast.
export function say(m, f, text, all) {
  text = cleanChat(text);
  if (!f || !text) return false;
  const C = S(m), times = (C.said[f.id] || []).filter(t => m.time - t < 8);
  if (times.length >= 5) { C.said[f.id] = times; return false; }   // five lines in eight seconds at most
  times.push(m.time); C.said[f.id] = times;
  emit(m, 'chat', { id: f.id, team: all ? -1 : f.team, text });
  if (f.ctrl === 'human') heard(m, f, text, !!all);
  return true;
}

// A bot's way of talking, decided the first time it talks: how often, and whether it bothers with capitals.
function voice(m, g) {
  const C = S(m);
  if (!C.p[g.id]) {
    const k = rnd(m);
    C.p[g.id] = { talk: k < 0.3 ? 0.06 : k < 0.8 ? 0.4 : 0.85, caps: rnd(m) < 0.25, speed: 0.07 + rnd(m) * 0.09 };
  }
  return C.p[g.id];
}
// Queue a bot's line: it shows after a moment to notice, plus the time to type it.
function later(m, g, text, all, wait = 1) {
  const v = voice(m, g);
  if (v.caps) text = text[0].toUpperCase() + text.slice(1);
  S(m).q.push({ at: m.time + wait + 0.4 + text.length * v.speed, id: g.id, text, all: !!all });
}
// The teammates (bots) of a team who might speak up, the chattier ones more likely first.
function talkers(m, team, n, boost = 1) {
  const out = [];
  for (const g of m.fighters) {
    if (g.ctrl !== 'bot' || (team >= 0 && g.team !== team)) continue;
    if (rnd(m) < voice(m, g).talk * boost) out.push(g);
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd(m) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, n);
}
const teamName = (m, id) => (m.teams.find(t => t.id === id) || { name: 'they' }).name.toLowerCase();

// A person said something: teammates (and, for lines to everyone, anybody) may answer, and calls are acted on.
function heard(m, h, text, all) {
  const C = S(m), t = ' ' + text.toLowerCase().replace(/[^a-z0-9' ]/g, ' ') + ' ';
  if (m.time < (C.replyT[h.id] || 0)) return;
  const has = re => re.test(t);
  if (has(/ (bot|bots|ai|npc|real) /)) return;                                // who's a bot: nobody answers that
  if (has(/ (help|defend|def|home|base|back) /) || has(/ hearth /) && !has(/ their /)) {
    const come = callHome(m, h);
    if (come.length) {
      const fo = m.map.forts[h.team], g = come[0], home = Math.hypot(g.x - fo.x, g.y - fo.y) < 160;
      later(m, g, pickOf(m, home ? ['here', 'im home', 'got it', 'on it'] : ['omw', 'coming', 'on my way', 'coming back', 'omw back', 'ok']), false, 0.6);
      C.replyT[h.id] = m.time + 4;
    }
    return;
  }
  if (has(/ (push|attack|raid|follow|come|go|gogo|charge|rush) /) || has(/ with me /)) {
    const come = callPush(m, h);
    if (come.length) {
      later(m, come[0], pickOf(m, ['ok', 'bet', 'coming', 'right behind u', 'with u', 'omw', 'lets go']), false, 0.6);
      if (come[1] && rnd(m) < 0.3) later(m, come[1], pickOf(m, ['same', 'coming too', 'ok']), false, 2.5);
      C.replyT[h.id] = m.time + 4;
    }
    return;
  }
  if (has(/ (wood|stone|rocks|logs) /)) {
    const b = m.fighters.find(g => g.team === h.team && g.ctrl === 'bot' && g.bot && g.bot.role === 'builder');
    if (b && rnd(m) < 0.7) { later(m, b, pickOf(m, ['on it', 'ill get some', 'getting some', 'ok']), false, 1); C.replyT[h.id] = m.time + 4; }
    return;
  }
  if (has(/ (gg|ggs|ggwp|good game) /)) {
    for (const g of talkers(m, all ? -1 : h.team, 3, 1.6)) later(m, g, pickOf(m, ['gg', 'gg', 'ggs', 'gg wp', 'gg!']), all, 0.5 + rnd(m) * 3);
    C.replyT[h.id] = m.time + 4; return;
  }
  if (has(/ (hi|hey|hello|yo|sup|hii|heyy) /)) {
    const g = talkers(m, all ? -1 : h.team, 1, 1.4)[0];
    if (g) { later(m, g, pickOf(m, ['hey', 'yo', 'hi', 'hey!', 'sup']), all, 1); C.replyT[h.id] = m.time + 4; }
    return;
  }
  if (has(/ (nice|gj|ns|good job|thanks|ty|thx) /)) {
    const g = talkers(m, h.team, 1)[0];
    if (g && rnd(m) < 0.5) later(m, g, pickOf(m, ['ty', 'thx', ':)', 'ty!']), false, 1);
    return;
  }
  if (has(/ (lol|lmao|haha|lmfao|xd) /)) {
    const g = talkers(m, all ? -1 : h.team, 1)[0];
    if (g && rnd(m) < 0.35) later(m, g, pickOf(m, ['lol', 'lmao', 'haha']), all, 1);
  }
}

// Every tick: send the lines whose time has come, and let bots react to what just happened (the tick's events).
export function updateChat(m) {
  const C = S(m);
  if (C.q.length) {
    const due = C.q.filter(l => l.at <= m.time);
    if (due.length) {
      C.q = C.q.filter(l => l.at > m.time);
      for (const l of due) {
        const g = m.fighters.find(f => f.id === l.id);
        if (g && g.ctrl === 'bot') emit(m, 'chat', { id: g.id, team: l.all ? -1 : g.team, text: l.text });   // (a person took the seat: the line's dropped)
      }
    }
  }
  const evs = m.events.slice();
  for (const e of evs) {
    if (e.type === 'start') {
      for (const tm of m.teams) {
        const g = talkers(m, tm.id, 1)[0];
        if (g) later(m, g, pickOf(m, ['gl', 'gl team', 'lets go', 'walls first', 'ill get wood', 'gl!', 'ok build']), false, 1.5 + rnd(m) * 5);
      }
      const g = talkers(m, -1, 1, 0.5)[0];
      if (g) later(m, g, pickOf(m, ['glhf', 'gl all', 'glhf!', 'gl']), true, 2 + rnd(m) * 6);
    } else if (e.type === 'hearthDown') {
      const g = talkers(m, e.team, 1, 1.5)[0];
      if (g) later(m, g, pickOf(m, ['noo our hearth', 'hearth is down!!', 'rip hearth', 'how did they get in', 'our hearth :(', 'NOOO']), false, 0.8);
      const k = e.byTeam >= 0 ? talkers(m, e.byTeam, 1, 1.5)[0] : null;
      if (k) later(m, k, pickOf(m, ['lets gooo', 'got their hearth', 'nice!!', 'W', 'yesss', 'nice push']), false, 1);
    } else if (e.type === 'pieceBreak' && e.byTeam >= 0 && e.byTeam !== e.team) {
      if (m.time < (C.teamT[e.team] || 0)) continue;
      const near = m.fighters.filter(g => g.ctrl === 'bot' && g.team === e.team && g.alive && Math.hypot(g.x - e.x, g.y - e.y) < 260);
      const g = near.find(x => rnd(m) < voice(m, x).talk * 2.2);
      if (!g) continue;
      C.teamT[e.team] = m.time + 75;
      later(m, g, pickOf(m, [`${teamName(m, e.byTeam)} at our walls`, `${teamName(m, e.byTeam)} is hitting our base`, 'theyre at our base', 'help at home', 'they broke a wall']), false, 0.7);
    } else if (e.type === 'death') {
      const v = m.fighters.find(f => f.id === e.id), k = e.by ? m.fighters.find(f => f.id === e.by) : null;
      if (!v) continue;
      if (v.ctrl === 'bot' && rnd(m) < voice(m, v).talk * 0.12) {
        later(m, v, pickOf(m, k ? ['ugh', 'nooo', 'how', 'rip', 'lag', 'they got me', 'so close', `${k.name} is good`, 'bruh'] : ['oops', 'rip', 'ugh']), false, 1.2);
      } else if (k && k.ctrl === 'bot' && v.ctrl === 'human' && rnd(m) < voice(m, k).talk * 0.08) {
        later(m, k, pickOf(m, ['gotcha', 'got one', 'nice']), false, 1);
      }
      if (k && k.ctrl === 'human') {                    // a person's takedown: a teammate nearby might say so
        const g = m.fighters.find(f => f.ctrl === 'bot' && f.team === k.team && f.alive && Math.hypot(f.x - k.x, f.y - k.y) < 220 && rnd(m) < voice(m, f).talk * 0.3);
        if (g) later(m, g, pickOf(m, ['nice', 'nice one', 'ns', 'gj', 'clean']), false, 0.8);
      }
    } else if (e.type === 'win') {
      for (const g of talkers(m, -1, 5, 1.4)) later(m, g, pickOf(m, ['gg', 'gg', 'gg', 'ggs', 'gg wp', 'gg!', 'good game']), true, 0.6 + rnd(m) * 3.5);
    }
  }
  // a teammate answering a push the game noticed by itself (follow.js): sometimes the first one to come says so
  if (m._plans) for (const tm of m.teams) {
    const p = m._plans[tm.id];
    if (!p || p.ping !== 'follow' || C.plan[tm.id] === p) continue;
    C.plan[tm.id] = p;
    const first = Object.keys(p.helpers || {}).map(Number).sort((a, b) => p.helpers[a] - p.helpers[b])[0];
    const g = first && m.fighters.find(f => f.id === first);
    if (g && rnd(m) < 0.45) later(m, g, pickOf(m, ['coming', 'omw', 'right behind u', 'with u', 'im coming']), false, Math.max(0, p.helpers[first] - m.time - 1));
  }
}
