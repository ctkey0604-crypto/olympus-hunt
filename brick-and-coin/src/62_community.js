'use strict';
/* ============================================================================
   COMMUNITY (v0.50, the owner: "a community section like Olympus Hunt"), and the owner's dashboard.
   - Two sides, picked with the switch at the top: Discussion (posts and replies) and Community voting (each player posts one
     idea and votes for someone else's; the idea with the most votes when the round ends gets made).
   - Anyone can read; logged into an Inspirapixel account, you can write. The server filters what's posted (no rude words, no
     links) and keeps it all (server/index.js, "Community").
   - It opens from the main menu (TPAGES.community) and from the game's Menu (the modal 'community'); one renderer draws into
     #cmBox in either place, from its own state (CM), so the screen redrawing around it loses nothing.
   - The owner (the account Theowner) can take anything down, pin posts, open or close voting and start a new round, and has a
     dashboard (TPAGES.owner / the modal 'owner'). The page only hides buttons: the server decides who the owner is.
   ========================================================================== */
const CM = { tab: 'talk', view: 'list', list: null, thread: null, ideas: null, open: null, coms: null, busy: false, msg: '', cmsg: '',
  draft: { title: '', text: '', reply: '', idea: '', com: '' } };
const IDEA_LEN = 150;
const cmOwner = () => (NET.name || '').toLowerCase() === 'theowner';
const cmAgo = at => { const m = Math.max(1, Math.round((Date.now() - at) / 60000)); return m < 2 ? 'just now' : agoTxt(m) + ' ago'; };
const cmBody = s => esc(s).replace(/\n/g, '<br>');
const cmWho = o => `${esc(o.name)}${o.dev ? ' <span class="chip gold cm-dev">DEV</span>' : ''}`;
const cmPlural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function cmBox() { return document.getElementById('cmBox'); }
function cmSignBtn(what) { return `<button class="btn gold" type="button" data-cm="sign">Log in to ${what}</button>`; }

function cmRender() {
  const box = cmBox(); if (!box) return;
  const signed = !!NET.token, busy = CM.busy ? 'disabled' : '', err = CM.msg ? `<p class="cm-err" role="alert">${esc(CM.msg)}</p>` : '';
  const tabs = `<div class="cm-tabs" role="tablist" aria-label="Community" data-tab="${CM.tab}"><i class="cm-slide" aria-hidden="true"></i>
    <button type="button" role="tab" data-cm="tab" data-v="talk" aria-selected="${CM.tab === 'talk'}">Discussion</button>
    <button type="button" role="tab" data-cm="tab" data-v="ideas" aria-selected="${CM.tab === 'ideas'}">Community voting</button></div>`;
  if (!NET_API) { box.innerHTML = `${tabs}<p class="cm-lead">The community needs the online version of the game: open it at <b>brickncoin.com</b>.</p>`; return; }
  const tools = `<div class="cm-tools">${CM.tab === 'talk' && CM.view !== 'list' ? `<button class="btn ghost small" type="button" data-cm="list">‹ All posts</button>` : '<span></span>'}
    <button class="btn ghost small" type="button" data-cm="refresh" ${busy}>Refresh</button></div>`;
  let html = '';
  if (CM.tab === 'ideas') html = cmIdeasHTML(signed, busy, err);
  else if (CM.view === 'new') html = `<p class="cm-lead">Start a post. Everyone can read it, so keep it friendly.</p>${err}
      <form class="cm-form" id="cmNew" autocomplete="off"><input id="cmTitle" maxlength="60" placeholder="Title" value="${esc(CM.draft.title)}" aria-label="Title">
      <textarea id="cmText" maxlength="600" rows="6" placeholder="What do you want to say?" aria-label="Your post">${esc(CM.draft.text)}</textarea>
      <div class="cm-row"><button class="btn gold" type="submit" ${busy}>Post</button><button class="btn ghost" type="button" data-cm="list">Cancel</button></div></form>`;
  else if (CM.view === 'thread') {
    const d = CM.thread;
    if (!d) html = `${err}<p class="cm-lead">${CM.msg ? '' : 'Loading…'}</p>`;
    else {
      const T = d.thread, own = cmOwner(), del = (o, rid) => o.yours || own ? `<button class="cm-del" type="button" data-cm="del" data-id="${esc(T.id)}"${rid ? ` data-rid="${esc(rid)}"` : ''} ${busy}>${UI.confirm === 'cmdel' + (rid || T.id) ? 'Tap again to delete' : 'Delete'}</button>` : '';
      html = `<article class="cm-post cm-op"><h3>${T.pin ? '<span class="chip gold">PINNED</span> ' : ''}${esc(T.title)}</h3><p>${cmBody(T.text)}</p>
          <div class="cm-meta"><span>${cmWho(T)} · ${cmAgo(T.at)}</span><span>${own ? `<button class="cm-del cm-pin" type="button" data-cm="pin" data-id="${esc(T.id)}" ${busy}>${T.pin ? 'Unpin' : 'Pin'}</button>` : ''}${del(T)}</span></div></article>
        <h4 class="cm-count">${d.replies.length ? cmPlural(d.replies.length, 'reply', 'replies') : 'No replies yet'}</h4>
        ${d.replies.map(r => `<article class="cm-post"><p>${cmBody(r.text)}</p><div class="cm-meta"><span>${cmWho(r)} · ${cmAgo(r.at)}</span>${del(r, r.id)}</div></article>`).join('')}
        ${err}${signed ? `<form class="cm-form" id="cmReply" autocomplete="off"><textarea id="cmReplyText" maxlength="300" rows="3" placeholder="Write a reply" aria-label="Your reply">${esc(CM.draft.reply)}</textarea>
          <div class="cm-row"><button class="btn gold" type="submit" ${busy}>Reply</button></div></form>` : `<div class="cm-row">${cmSignBtn('reply')}</div>`}`;
    }
  } else {
    const d = CM.list;
    html = `<p class="cm-lead">Talk about the game, share a tip, ask for help or report a bug. Posts are public, so be kind.</p>${err}
      <div class="cm-row">${signed ? `<button class="btn gold" type="button" data-cm="new">New post</button>` : cmSignBtn('post')}</div>
      ${!d ? (CM.msg ? '' : '<p class="muted">Loading…</p>') : d.threads.length ? `<div class="cm-list">${d.threads.map(t => `<button class="cm-item${t.pin ? ' pin' : ''}" type="button" data-cm="open" data-id="${esc(t.id)}">
        <b>${t.pin ? '<span class="chip gold">PINNED</span> ' : ''}${esc(t.title)}</b><span>${cmWho(t)} · ${cmPlural(t.n, 'reply', 'replies')} · ${cmAgo(t.last)}</span></button>`).join('')}</div>`
        : '<p class="muted">No posts yet. Start the first one!</p>'}`;
  }
  box.innerHTML = tabs + tools + `<div class="cm-pane">${html}</div>`;
}
function cmIdeasHTML(signed, busy, err) {
  const d = CM.ideas, own = cmOwner(), mine = d && d.posts.find(p => p.yours);
  const lead = !d ? (CM.msg ? '' : 'Loading…') : d.on ? `Round ${d.round}: post one idea for Brick &amp; Coin, and vote for the one you want most (one vote each, and you can change it). When the round ends, the idea with the most votes gets made.`
    : 'Community voting is closed right now. You can still read the ideas.';
  const ctl = own && d ? `<div class="cm-owner"><span class="chip violet">OWNER</span>
      <button class="btn ghost small" type="button" data-cm="sg" data-v="${d.on ? 'off' : 'on'}" ${busy}>${d.on ? 'Close voting' : 'Open voting'}</button>
      <button class="btn ghost small" type="button" data-cm="sg" data-v="round" ${busy}>${UI.confirm === 'cmround' ? 'Tap again: clear every idea' : 'Start a new round'}</button></div>` : '';
  const form = d && d.on && signed && !mine ? `<form class="cm-form cm-inline" id="cmIdea" autocomplete="off"><input id="cmIdeaText" maxlength="${IDEA_LEN}" placeholder="Your idea (one per player)" value="${esc(CM.draft.idea)}" aria-label="Your idea">
      <button class="btn gold" type="submit" ${busy}>Post idea</button></form>` : '';
  const item = (p, i) => `<article class="cm-idea${p.yours ? ' own' : ''}${d.mine === p.id ? ' on' : ''}"><b class="cm-rank">${i + 1}</b>
      <div class="cm-text"><p>${esc(p.text)}</p><span class="muted">by ${cmWho(p)}</span><button class="cm-link" type="button" data-cm="coms" data-id="${esc(p.id)}">${CM.open === p.id ? 'Hide comments' : p.c ? cmPlural(p.c, 'comment', 'comments') : 'Comment'}</button>
        ${own && !p.yours ? `<button class="cm-del" type="button" data-cm="sgdel" data-id="${esc(p.id)}" ${busy}>${UI.confirm === 'cmsg' + p.id ? 'Tap again to take it down' : 'Take down'}</button>` : ''}</div>
      <div class="cm-side"><span class="cm-n"><b>${p.n}</b> ${p.n === 1 ? 'vote' : 'votes'}</span>${p.yours ? `<button class="btn ghost small" type="button" data-cm="mine" ${busy}>${UI.confirm === 'cmmine' ? 'Tap again' : 'Take it down'}</button>`
        : d.mine === p.id ? '<b class="cm-mine">Your vote</b>' : signed && d.on ? `<button class="btn${d.mine ? ' ghost' : ' gold'} small" type="button" data-cm="vote" data-id="${esc(p.id)}" ${busy}>${d.mine ? 'Change to this' : 'Vote'}</button>` : ''}</div></article>
      ${CM.open === p.id ? cmComsHTML(p.id, signed, busy) : ''}`;
  return `${ctl}${lead ? `<p class="cm-lead">${lead}</p>` : ''}${err}${form}
    ${d ? (d.posts.length ? `<div class="cm-list">${d.posts.map(item).join('')}</div>${d.total > d.posts.length ? `<p class="muted">Showing the top ${d.posts.length} of ${d.total} ideas.</p>` : ''}` : '<p class="muted">No ideas yet. Be the first!</p>') : ''}
    ${d && !signed ? `<div class="cm-row">${cmSignBtn('post and vote')}</div>` : ''}`;
}
function cmComsHTML(id, signed, busy) {
  const d = CM.coms && CM.coms.id === id ? CM.coms : null, own = cmOwner(), err = CM.cmsg ? `<p class="cm-err">${esc(CM.cmsg)}</p>` : '';
  const list = !d ? '<p class="muted">Loading…</p>' : d.comments.length ? d.comments.map(c => `<div class="cm-com"><p>${cmBody(c.text)}</p><div class="cm-meta"><span>${cmWho(c)} · ${cmAgo(c.at)}</span>${c.yours || own ? `<button class="cm-del" type="button" data-cm="comdel" data-id="${esc(c.id)}" ${busy}>Delete</button>` : ''}</div></div>`).join('') : '<p class="muted">No comments yet.</p>';
  const form = signed && CM.ideas && CM.ideas.on ? `<form class="cm-form cm-inline" id="cmCom" autocomplete="off"><input id="cmComText" maxlength="300" placeholder="Add a comment" value="${esc(CM.draft.com)}" aria-label="Your comment"><button class="btn small" type="submit" ${busy}>Send</button></form>` : '';
  return `<div class="cm-coms">${list}${err}${form}</div>`;
}

async function cmCall(fn) {
  if (CM.busy) return; CM.busy = true; CM.msg = ''; cmRender();
  try { await fn(); } catch (e) { CM.msg = e.message || 'That didn’t go through. Try again.'; }
  CM.busy = false; cmRender();
}
function cmLoad() {
  if (!NET_API) return cmRender();
  if (CM.tab === 'ideas') { CM.ideas = CM.ideas || null; return cmCall(async () => { CM.ideas = await netCall('/ideas'); if (CM.open) await cmComLoad(CM.open, true); }); }
  if (CM.view === 'thread' && CM.thread) return cmOpen(CM.thread.thread.id);
  CM.view = 'list'; return cmCall(async () => { CM.list = await netCall('/forum'); });
}
function cmOpen(id) { CM.view = 'thread'; if (!CM.thread || CM.thread.thread.id !== id) { CM.thread = null; CM.draft.reply = ''; } return cmCall(async () => { CM.thread = await netCall('/forum/t/' + id); }); }
async function cmComLoad(id, quiet) {
  CM.open = id; CM.cmsg = ''; if (!quiet) cmRender();
  try { const d = await netCall('/ideas/c/' + id); if (CM.open === id) CM.coms = d; } catch (e) { CM.cmsg = e.message; }
  if (!quiet) cmRender();
}
function cmStart() { CM.msg = ''; UI.confirm = ''; cmRender(); cmLoad(); }
// the first look at the community this visit (from the title or the game)
function openCommunity() { if (running) openModal('community'); else renderTitle('community'); }
function cmSign() { if (running) act({ dataset: { act: 'acctpage' } }); else renderTitle('account'); }
function cmTap(b) {
  const a = b.dataset.cm, id = b.dataset.id || '';
  sfx('tap');
  const twice = k => { if (UI.confirm === k) { UI.confirm = ''; return true; } UI.confirm = k; cmRender(); return false; };
  if (a !== 'del' && a !== 'sg' && a !== 'sgdel' && a !== 'mine') UI.confirm = '';
  switch (a) {
    case 'tab': if (CM.tab !== b.dataset.v) { CM.tab = b.dataset.v; CM.msg = ''; cmRender(); cmLoad(); } return;
    case 'refresh': cmLoad(); return;
    case 'list': CM.view = 'list'; CM.msg = ''; cmLoad(); return;
    case 'new': CM.view = 'new'; CM.msg = ''; cmRender(); { const t = $('#cmTitle'); if (t) t.focus(); } return;
    case 'open': cmOpen(id); return;
    case 'sign': cmSign(); return;
    case 'del': { const rid = b.dataset.rid || ''; if (!twice('cmdel' + (rid || id))) return;
      cmCall(async () => { const d = await netCall('/forum/delete', { id, rid }); if (rid) CM.thread = d; else { CM.list = d; CM.view = 'list'; CM.thread = null; } }); return; }
    case 'pin': cmCall(async () => { CM.list = await netCall('/owner/pin', { id }); CM.thread = await netCall('/forum/t/' + id); }); return;
    case 'vote': cmCall(async () => { CM.ideas = await netCall('/ideas/vote', { id }); sfx('coins'); }); return;
    case 'mine': if (!twice('cmmine')) return; cmCall(async () => { CM.ideas = await netCall('/ideas/delete', {}); }); return;
    case 'coms': if (CM.open === id) { CM.open = null; cmRender(); } else { CM.coms = null; CM.draft.com = ''; cmComLoad(id); } return;
    case 'comdel': cmCall(async () => { CM.coms = await netCall('/ideas/uncomment', { id: CM.open, cid: id }); CM.ideas = await netCall('/ideas'); }); return;
    case 'sg': { const v = b.dataset.v; if (v === 'round' && !twice('cmround')) return; cmCall(async () => { CM.ideas = await netCall('/owner/ideas', { do: v }); CM.open = null; }); return; }
    case 'sgdel': if (!twice('cmsg' + id)) return; cmCall(async () => { CM.ideas = await netCall('/owner/ideas', { do: 'delete', id }); if (CM.open === id) CM.open = null; }); return;
  }
}
function cmSubmit(form) {
  const id = form.id;
  if (id === 'cmNew') cmCall(async () => { const d = await netCall('/forum', { title: CM.draft.title, text: CM.draft.text }); CM.thread = d; CM.view = 'thread'; CM.draft.title = CM.draft.text = ''; CM.list = null; sfx('letter'); });
  else if (id === 'cmReply') { const tid = CM.thread && CM.thread.thread.id; if (tid) cmCall(async () => { CM.thread = await netCall('/forum/reply', { id: tid, text: CM.draft.reply }); CM.draft.reply = ''; sfx('letter'); }); }
  else if (id === 'cmIdea') cmCall(async () => { CM.ideas = await netCall('/ideas', { text: CM.draft.idea }); CM.draft.idea = ''; sfx('letter'); });
  else if (id === 'cmCom') { const iid = CM.open; if (iid) { CM.cmsg = ''; cmCall(async () => { try { CM.coms = await netCall('/ideas/comment', { id: iid, text: CM.draft.com }); CM.draft.com = ''; CM.ideas = await netCall('/ideas'); } catch (e) { CM.cmsg = e.message; } }); } }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-cm]'); if (b && !b.disabled && b.closest('#cmBox')) { e.preventDefault(); cmTap(b); } });
document.addEventListener('submit', e => { if (e.target.closest && e.target.closest('#cmBox')) { e.preventDefault(); cmSubmit(e.target); } });
document.addEventListener('input', e => {
  const k = { cmTitle: 'title', cmText: 'text', cmReplyText: 'reply', cmIdeaText: 'idea', cmComText: 'com' }[e.target.id];
  if (k) CM.draft[k] = e.target.value;
});

/* ---------- where it opens ---------- */
TPAGES.community = () => `<h2>Community</h2><div id="cmBox" class="cm"></div><div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button></div>`;
MODAL.community = () => ({ sig: 'community', title: 'Community', html: '<div id="cmBox" class="cm"></div>', after: cmStart });

/* ============================== THE OWNER'S DASHBOARD ============================== */
// For the account Theowner: who plays and how far they are, the market and community at a glance, daily counts (guests too),
// and any player's earlier saves with Put back. Game progress only: the server never sends anything about signing in.
const OW = { d: null, msg: '', sort: 'seen', find: '', busy: false, bak: null };
function owRender() {
  const box = document.getElementById('owBox'); if (!box) return;
  if (!OW.d) { box.innerHTML = `<p class="cm-lead">${esc(OW.msg || 'Loading…')}</p>`; return; }
  const D = OW.d, now = D.now, P = D.players, day = 86400e3, seen = n => P.filter(p => p.seen && now - p.seen < n * day).length;
  const card = (label, value, sub) => `<div class="ow-card"><b>${value}</b><span>${esc(label)}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const bars = (rows) => { const top = Math.max(1, ...rows.map(r => r[1])); return rows.map(([name, n]) => `<div class="ow-bar"><span>${esc(name)}</span><i><u style="width:${Math.round(n / top * 100)}%"></u></i><b>${n}</b></div>`).join(''); };
  const withCo = P.filter(p => p.company), playing = P.filter(p => p.presence[0] === 2).length, away = P.filter(p => p.presence[0] === 1).length;
  const levels = []; for (let l = 1; l <= 10; l++) { const n = withCo.filter(p => p.level === l).length; if (n || l <= 4) levels.push([`Level ${l}${LEVELS[l] ? ' · ' + LEVELS[l].name : ''}`, n]); }
  const nwAll = withCo.reduce((a, p) => a + (p.nw || 0), 0), C = D.community;
  const week = D.days.slice(0, 7), sum = k => week.reduce((a, r) => a + (r[k] || 0), 0);
  const find = OW.find.toLowerCase(), KEYS = { name: p => p.display.toLowerCase(), level: p => -p.level, nw: p => -(p.nw || 0), seen: p => -(p.seen || 0), joined: p => -(p.created || 0), cos: p => -(p.cos || 0) };
  const list = P.filter(p => !find || p.display.toLowerCase().includes(find) || (p.company || '').toLowerCase().includes(find)).sort((a, b) => { const x = KEYS[OW.sort](a), y = KEYS[OW.sort](b); return x < y ? -1 : x > y ? 1 : 0; }).slice(0, 200);
  const th = (k, name) => `<th><button type="button" data-ow="sort" data-v="${k}" class="${OW.sort === k ? 'on' : ''}">${name}</button></th>`;
  const dot = p => `<i class="ow-dot s${p.presence[0]}" title="${['offline', 'away', 'playing'][p.presence[0]]}"></i>`;
  const ago = t => t ? cmAgo(t) : 'never';
  box.innerHTML = `<div class="ow-cards">${card('Accounts', P.length)}${card('Playing now', playing, away ? `${away} away` : '')}${card('Played today', seen(1))}${card('This week', seen(7))}${card('This month', seen(30))}${card('With a company', withCo.length)}${card('All net worth', money(nwAll, false))}${card('Listed companies', D.listed, D.offers ? `${D.offers} open offers` : '')}</div>
    <div class="ow-split"><section class="card"><h3>Where they are</h3>${bars(levels)}</section>
      <section class="card"><h3>Community</h3>${bars([['Discussion posts', C.threads], ['Replies', C.replies], [`Ideas, round ${C.round}`, C.ideas], ['Votes', C.votes]])}
        <div class="cm-row"><button class="btn ghost small" type="button" data-ow="community">Open Community</button></div></section></div>
    <section class="card"><h3>Everyone who plays, guests included</h3>
      <div class="ow-cards">${card('Visitors, 7 days', sum('visit'))}${card('Guests', sum('visit:guest'))}${card('On a phone', sum('visit:phone'))}${card('Came back', sum('visit:ret'))}${card('Played', sum('play'))}${card('New companies', sum('new'))}</div>
      ${D.days.length ? `<div class="ow-scroll"><table class="ow-table"><thead><tr><th>Day</th><th>Visitors</th><th>Guests</th><th>Logged in</th><th>Phone</th><th>Came back</th><th>Played</th><th>New companies</th></tr></thead><tbody>${D.days.slice(0, 14).map(r => { const n = k => r[k] || 0, [y, m, dd] = r.day.split('-').map(Number);
        return `<tr><td>${new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</td><td>${n('visit')}</td><td>${n('visit:guest')}</td><td>${n('visit:acct')}</td><td>${n('visit:phone')}</td><td>${n('visit:ret')}</td><td>${n('play')}</td><td>${n('new')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">No counts yet. They start with the next visit.</p>'}
      <p class="muted ow-note">Counts only, Chicago time. Each browser counts once a day for each. This account isn’t counted.</p></section>
    ${owBakHTML()}
    <input class="ow-find" id="owFind" placeholder="Find a player or a company" value="${esc(OW.find)}" autocomplete="off" spellcheck="false" aria-label="Find a player or a company">
    <div class="ow-scroll"><table class="ow-table"><thead><tr>${th('name', 'Player')}<th>Company</th>${th('level', 'Level')}${th('cos', 'Cos')}${th('nw', 'Net worth')}${th('seen', 'Last played')}${th('joined', 'Joined')}<th></th></tr></thead>
    <tbody>${list.map(p => `<tr><td>${dot(p)} ${esc(p.display)}</td><td>${esc(p.company || '—')}${p.pubs ? ` <span class="chip dim">${p.pubs} listed</span>` : ''}</td><td>${p.company ? p.level : ''}</td><td>${p.company ? p.cos : ''}</td><td>${p.company ? money(p.nw || 0, false) : ''}</td><td>${ago(p.seen)}</td><td>${ago(p.created)}</td>
      <td>${p.baks ? `<button type="button" class="btn ghost small" data-ow="bak" data-v="${esc(p.name)}" ${OW.busy ? 'disabled' : ''}>Earlier saves (${p.baks})</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Nobody matches that.</td></tr>'}</tbody></table></div>
    <p class="muted ow-note">Last played is the game’s last sync or save. Showing up to 200 players. A green dot: playing now; amber: the game is open but left alone.</p>`;
}
function owBakHTML() {
  const B = OW.bak; if (!B) return '';
  const head = `<section class="card ow-bak"><h3>Earlier saves: ${esc(B.display || B.name)} <button class="btn ghost small" type="button" data-ow="bakclose">Close</button></h3>`;
  if (!B.list) return `${head}<p class="muted">${esc(B.msg || 'Loading…')}</p></section>`;
  const when = t => t ? `${cmAgo(t)} · ${new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '';
  const row = (r, now) => `<tr><td>${now ? '<b>Now</b>' : esc(BAK_WHY[r.why] || r.why || '')}</td><td>${esc(r.company || '—')}</td><td>${r.level || ''}</td><td>${r.cos || 1}</td><td>${money(r.nw || 0, false)}</td><td>${when(r.t)}</td>
    <td>${now ? '' : `<button type="button" class="btn ${UI.confirm === 'owput' + r.id ? 'danger' : 'ghost'} small" data-ow="put" data-v="${r.id}" ${OW.busy ? 'disabled' : ''}>${UI.confirm === 'owput' + r.id ? 'Tap again to put it back' : 'Put back'}</button>`}</td></tr>`;
  return `${head}<div class="ow-scroll"><table class="ow-table"><thead><tr><th>Save</th><th>Company</th><th>Level</th><th>Cos</th><th>Net worth</th><th>Saved</th><th></th></tr></thead><tbody>${row(B.now, true)}${B.list.map(r => row(r, false)).join('')}</tbody></table></div>
    <p class="muted ow-note">Put back makes that copy their save; what they have now is kept here, so it can be undone. A game they have open stops on “Saved somewhere else” and loads it.</p></section>`;
}
async function owLoad() {
  OW.msg = ''; OW.d = null; owRender();
  try { OW.d = await netCall('/owner'); } catch (e) { OW.msg = e.status === 404 ? 'This is only for the owner account.' : e.message; }
  owRender();
}
async function owBak(name, put) {
  OW.busy = true; OW.bak = { name, display: OW.bak && OW.bak.name === name ? OW.bak.display : '', msg: put ? 'Putting it back…' : 'Loading…' }; owRender();
  try { OW.bak = put ? await netCall('/owner/restore', { name, id: put }) : await netCall('/owner/backups?name=' + encodeURIComponent(name)); if (put) toast(`${OW.bak.display}’s save is back to that copy.`, 'good', 4000); }
  catch (e) { OW.bak = { name, msg: e.message }; }
  OW.busy = false; owRender();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ow]'); if (!b || b.disabled || !b.closest('#owBox, #owTools')) return;
  const a = b.dataset.ow, v = b.dataset.v; sfx('tap'); if (a !== 'put') UI.confirm = '';
  if (a === 'sort') { OW.sort = v; owRender(); }
  else if (a === 'refresh') owLoad();
  else if (a === 'community') { if (running) openModal('community'); else renderTitle('community'); }
  else if (a === 'bak') owBak(v);
  else if (a === 'bakclose') { OW.bak = null; owRender(); }
  else if (a === 'put') { if (UI.confirm !== 'owput' + v) { UI.confirm = 'owput' + v; owRender(); return; } UI.confirm = ''; owBak(OW.bak.name, +v); }
});
document.addEventListener('input', e => { if (e.target.id === 'owFind') { OW.find = e.target.value; const pos = e.target.selectionStart; owRender(); const f = document.getElementById('owFind'); if (f) { f.focus(); f.setSelectionRange(pos, pos); } } });
const owTools = '<div class="cm-tools" id="owTools"><span class="chip violet">OWNER</span><button class="btn ghost small" type="button" data-ow="refresh">Refresh</button></div>';
TPAGES.owner = () => `<h2>Dashboard</h2>${owTools}<div id="owBox" class="ow"></div><div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button></div>`;
MODAL.owner = () => ({ sig: 'owner', title: 'Dashboard', html: `${owTools}<div id="owBox" class="ow"></div>`, after: owLoad });

/* ---------- daily counts: one of each per browser per day (the owner's dashboard reads them) ---------- */
const HIT_KEY = 'inspirapixel_bizgame_hits';
function netHit(e) {
  if (!NET_API || cmOwner()) return;
  let o = {}; try { o = JSON.parse(localStorage.getItem(HIT_KEY) || '{}') || {}; } catch (x) {}
  const day = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
  if (o[e] === day) return;
  const ret = e === 'visit' && !!o.visit; o[e] = day;
  try { localStorage.setItem(HIT_KEY, JSON.stringify(o)); } catch (x) {}
  const h = { 'Content-Type': 'application/json' }; if (NET.token) h.Authorization = 'Bearer ' + NET.token;
  fetch(NET_API + '/hit', { method: 'POST', headers: h, body: JSON.stringify({ e, ret, phone: matchMedia('(pointer: coarse)').matches }), keepalive: true }).catch(() => {});
}
