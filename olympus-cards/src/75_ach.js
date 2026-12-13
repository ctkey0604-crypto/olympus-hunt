/* ============================== ACHIEVEMENTS ==============================
   How coins are earned: today's three bounties (one can be swapped each day), this week's bounty, then the one-time
   story and mastery achievements. The server works all of it out from the game's saves; this only shows it.
   ========================================================================== */
const coinSvg = () => document.querySelector('#coins .coin').outerHTML;
function fmtIn(ms) {
  const m = Math.max(1, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} day${d > 1 ? 's' : ''}${h ? ` ${h}h` : ''}` : h ? `${h}h ${m % 60}m` : `${m} min`;
}
function achRow(a, swap) {
  const pct = Math.min(100, a.p / a.t * 100), num = a.pct ? `${Math.round(pct)}%` : a.t > 1 ? `${Math.min(a.p, a.t)}/${a.t}` : '';
  // before: done in this game before the reset (12 Dec 2026), so it pays again only in a new game
  return `<div class="arow${a.done ? ' done' : ''}${a.before ? ' before' : ''}${swap ? ' has-swap' : ''}"><span class="an">${esc(a.text || a.name)}${a.before ? '<small>Done before 12 Dec · pays again in a new game</small>' : ''}</span>`
    + (a.t > 1 ? `<span class="ab" aria-hidden="true"><i style="width:${a.done ? 100 : pct}%"></i></span>` : '<span></span>') + `<span class="ap">${num}</span>`
    + `<span class="ac">+${a.coins.toLocaleString('en-US')}${coinSvg()}</span>`
    + (swap ? `<button class="btn swap" type="button" data-swap="${a.i}">Swap</button>` : `<span class="ad" aria-label="${a.done ? 'Done' : 'Not done yet'}">${a.done ? '✓' : ''}</span>`) + '</div>';
}
// A switch between the two games, opening on the one you're in. The other game's page shows what's waiting there,
// read only, with a button that opens that game.
function achRender() {
  const box = document.getElementById('achBody'), here = CFG.game, game = G.achGame || here, S = (game === here ? G.state : G.others[game]) || {};
  const sw = CFG.api ? `<div class="ach-switch" role="group" aria-label="Which game">${['oh', 'bc'].map(g => `<button type="button" data-game="${g}" aria-pressed="${g === game}">${GAME_INFO[g].name}</button>`).join('')}</div>` : '';
  if (G.guest) {
    box.innerHTML = `<div class="ach-head"><div><h2>Achievements</h2></div></div><div class="guest"><h3>Log in to earn coins</h3>`
      + `<p>Coins come from playing: beating gods and Titans in Olympus Hunt, building your company in Brick &amp; Coin, daily and weekly bounties, and a welcome gift. Log in to ${esc(CFG.gameName || 'the game')} with your Inspirapixel account, then come back here.</p></div>`;
    return;
  }
  if (G.state && G.state.local) {
    box.innerHTML = `<div class="ach-head"><div><h2>Achievements</h2><p>This is the test page: it has test coins instead.</p></div></div>`;
    return;
  }
  if (!S.ach) { box.innerHTML = sw + `<div class="ach-head"><div><h2>${esc(GAME_INFO[game].name)}</h2><p>Loading…</p></div></div>`; return; }
  const ach = S.ach || [], story = ach.filter(a => a.kind === 'story'), mastery = ach.filter(a => a.kind === 'mastery');
  const left = ach.filter(a => !a.done).reduce((n, a) => n + a.coins, 0), done = ach.filter(a => a.done).length, away = game !== here;
  const daily = S.daily || { list: [] }, weekly = S.weekly || { list: [] };
  const sec = (title, small, rows) => `<section class="asec"><h3>${title}<small>${small}</small></h3><div class="alist">${rows}</div></section>`;
  box.innerHTML = sw + `<div class="ach-head"><div><h2>${esc(GAME_INFO[game].name)}</h2><p><b>${done}</b> of ${ach.length} achievements · ${left.toLocaleString('en-US')} coins still to earn${away ? ' there' : ''}</p></div>`
    + (away ? `<a class="btn main" href="${GAME_INFO[game].url}" target="_blank" rel="noopener">Play ${esc(GAME_INFO[game].name)}</a>` : '') + '</div>'
    + (away ? `<p class="away">${left.toLocaleString('en-US')} coins are waiting for you in ${esc(GAME_INFO[game].name)}, with the same account. Its coins land here too.</p>` : '')
    + `<p class="away">Achievements pay for what you do from 12 December on${game === 'oh' ? ', on any rank. Beat the god again, forge another armor set, refine another weapon to the top, clear every hunt once more, or reach the wave in a new Endless run. Reaching a rank pays again in a new game.' : '. Each company counts on its own: reach a level or build your first factory with another company, found another company, deliver more orders. A landmark pays again in a new game.'}</p>`
    + sec('Today’s bounties', `New ones in <span data-reset="${Date.now() + (daily.reset || 0)}">${fmtIn(daily.reset || 0)}</span>${daily.reroll && !away ? ' · you can swap one today' : ''}`,
      daily.list.map(b => achRow(b, !away && daily.reroll && !b.done && b.p < b.t)).join(''))
    + sec('This week', `Resets in <span data-reset="${Date.now() + (weekly.reset || 0)}">${fmtIn(weekly.reset || 0)}</span>`, weekly.list.map(b => achRow(b)).join(''))
    + sec('Story', `${story.filter(a => a.done).length} of ${story.length}`, story.map(a => achRow(a)).join(''))
    + sec('Mastery', `${mastery.filter(a => a.done).length} of ${mastery.length}`, mastery.map(a => achRow(a)).join(''));
}
async function achGame(game) {
  if (!GAME_INFO[game] || game === G.achGame) return;
  G.achGame = game; SFX.tap(); achRender();
  if (game !== CFG.game && !G.others[game]) {
    try { G.others[game] = await Bank.load(game); } catch (e) { note(e.message); }
    if (G.achGame === game && G.tab === 'ach') achRender();
  }
}
// the countdowns tick down while the page is open
setInterval(() => { for (const el of document.querySelectorAll('[data-reset]')) el.textContent = fmtIn(Number(el.dataset.reset) - Date.now()); }, 30000);

async function swapBounty(i, btn) {
  btn.disabled = true;
  try { applyState(await Bank.reroll(i)); SFX.tap(); achRender(); }
  catch (e) { note(e.message); btn.disabled = false; }
}
