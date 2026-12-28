// ALWAYS THE NEWEST GAME. The site keeps the newest version in windows/ (made by build.mjs): latest.json says which it is, game.bin is the game. While the
// program is open and online it asks now and then; a new one is fetched, checked, kept on this computer, and begun when nobody's in the middle of anything
// (the game itself says when: news() in src/client/itch.js). What's kept is also what opens next time, with or without internet.
//   A game that doesn't get going is never tried a third time: the program goes back to the one that came with it.

const fs = process.getBuiltinModule('node:fs'), { join } = process.getBuiltinModule('node:path'), { createHash } = process.getBuiltinModule('node:crypto'), { brotliDecompressSync } = process.getBuiltinModule('node:zlib');
const shaOf = b => createHash('sha256').update(b).digest('hex'), quiet = f => { try { return f(); } catch (e) { return null; } };
export const readable = b => { const t = quiet(() => brotliDecompressSync(b).toString('utf8')); return t && t.length > 200000 && t.includes('ARENA_VERSION') && t.trimEnd().endsWith('</html>') ? t : null; };
export const Update = { from: 'the program', sha: '', version: '', asked: 0, found: 0, last: '', every: 20 * 60, timer: null };

// Which game to open: the one kept from the site, or the one inside the program.
export function choose(folder, own) {                         // own: { bin, about: { sha, at, version } }
  const file = join(folder, 'game.bin'), info = join(folder, 'game.json'), tried = join(folder, 'trying.json'); const kept = quiet(() => JSON.parse(fs.readFileSync(info, 'utf8'))), bin = kept && quiet(() => fs.readFileSync(file)), t = quiet(() => JSON.parse(fs.readFileSync(tried, 'utf8'))) || {};
  const good = kept && bin && shaOf(bin) === kept.sha && (kept.by === own.about.sha || kept.at > own.about.at) && !(t.sha === kept.sha && t.n >= 2), text = good && readable(bin); const pick = text ? { text, sha: kept.sha, version: kept.version, from: 'the site' } : { text: readable(own.bin), sha: own.about.sha, version: own.about.version, from: 'the program' };
  Object.assign(Update, { sha: pick.sha, version: pick.version, from: pick.from, bad: kept && t.sha === kept.sha && t.n >= 2 ? kept.sha : '' });
  if (pick.from === 'the site') quiet(() => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(tried, JSON.stringify({ sha: pick.sha, n: t.sha === pick.sha ? t.n + 1 : 1 })); }); return pick.text;
}
export const giveUp = folder => { quiet(() => fs.writeFileSync(join(folder, 'trying.json'), JSON.stringify({ sha: Update.sha, n: 2 }))); };   // (a new version that won't even start: never again; the program's own plays)
export const itWorks = folder => { quiet(() => fs.rmSync(join(folder, 'trying.json'))); };   // (it's been running for a while: it counts as good)

// Asks the site, while the program is open. tell('new'): there's another game now; tell('online'): the site answers.
export function keepUp({ site, folder, own, tell, every = 20 * 60, note }) {
  Update.every = every; let stopped = false; const at = f => new URL('windows/' + f, site), plan = s => { clearTimeout(Update.timer); if (!stopped) { Update.timer = setTimeout(ask, s * 1000); Update.timer.unref(); } };
  const ask = async () => {
    Update.asked++; let again = 10; try {
      const r = await fetch(at('latest.json'), { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (r.status >= 500) throw new Error('the site is busy'); again = every; tell('online'); if (!r.ok) { Update.last = 'nothing there yet'; plan(again); return; } const L = await r.json();
      if (typeof L.sha !== 'string' || !/^[0-9a-f]{64}$/.test(L.sha) || L.sha === Update.sha || L.sha === Update.bad) { Update.last = 'this is the newest'; plan(again); return; } const have = quiet(() => JSON.parse(fs.readFileSync(join(folder, 'game.json'), 'utf8')));
      if (!have || have.sha !== L.sha || shaOf(quiet(() => fs.readFileSync(join(folder, 'game.bin'))) || '') !== L.sha) { const b = Buffer.from(await (await fetch(at('game.bin') + '?v=' + L.sha.slice(0, 12), { signal: AbortSignal.timeout(120000) })).arrayBuffer()); if (shaOf(b) !== L.sha || !readable(b)) throw new Error('what came isn’t whole'); fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(join(folder, 'game.bin.new'), b); fs.renameSync(join(folder, 'game.bin.new'), join(folder, 'game.bin')); fs.writeFileSync(join(folder, 'game.json'), JSON.stringify({ sha: L.sha, version: L.version, at: L.at, by: own.about.sha })); }
      Update.found++; Update.last = 'version ' + L.version + ' is ready'; tell('new');
    } catch (e) { Update.last = 'no answer: ' + e.message; if (again !== every && note) Update.fails = (Update.fails || 0) + 1; again = Math.min(120, 10 * (1 + (Update.fails || 0))); } plan(again);
  }; plan(1.5); return { ask, stop: () => { stopped = true; clearTimeout(Update.timer); } };
}
