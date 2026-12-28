// The page where Connor picks the game's sounds by ear (tools/sounds.mjs makes it). Everything plays through the game's own code (audio.js: the room, the distance, the limiter), at the
// volumes the game uses; every version is made as loud as the one in the game now, so the louder one doesn't win.
import { A, OTHER, SOUND_TEST, play, unlockAudio, soundOn } from '../src/client/audio.js';
import { FOLEY, made, loudest } from '../src/client/foley.js';

const wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id);
// what each sound is, in plain words, and how it's heard in the game: [after how many ms, the sound, how loud]
const rep = (n, gap, name, vol) => Array.from({ length: n }, (_, i) => [i ? gap : 0, name, vol]);
const LIST = [
  ['Fighting', [['swing', 'Sword swing', rep(3, 420, 'swing', 0.7)], ['heavy', 'Axe or mace swing', rep(2, 750, 'heavy', 0.8)], ['punch', 'Punch', rep(3, 330, 'punch', 0.7)], ['hit', 'You hit somebody', rep(3, 420, 'hit', 0.9)], ['hitMe', 'You get hit', rep(2, 700, 'hitMe', 1)], ['armor', 'A blow on armor', rep(3, 480, 'armor', 0.9)], ['shatter', 'Armor breaks', rep(1, 0, 'shatter', 1)], ['bow', 'Letting an arrow go', rep(3, 620, 'bow', 1)], ['thunk', 'An arrow sticks', rep(3, 420, 'thunk', 0.6)]]],
  ['Wood and stone', [['chop', 'Chopping a tree', rep(3, 480, 'chop', 0.9)], ['timber', 'The tree falls', rep(1, 0, 'timber', 1)], ['pick', 'Hitting a rock', rep(3, 480, 'pick', 0.9)], ['crumble', 'The rock crumbles', rep(1, 0, 'crumble', 1.1)]]],
  ['Forts', [['place', 'Building with wood', rep(3, 380, 'place', 0.9)], ['placeStone', 'Building with stone', rep(3, 420, 'placeStone', 0.9)], ['woodHit', 'A wooden wall is hit', rep(3, 480, 'woodHit', 0.9)], ['stoneHit', 'A stone wall is hit', rep(3, 480, 'stoneHit', 0.9)], ['splinter', 'A wooden wall breaks', rep(2, 900, 'splinter', 0.9)]]],
  ['Footsteps', [['stepGrass', 'On grass', rep(6, 285, 'stepGrass', 0.42)], ['stepDirt', 'On earth', rep(6, 285, 'stepDirt', 0.42)], ['stepStone', 'On stone', rep(6, 285, 'stepStone', 0.42)], ['stepSnow', 'In snow', rep(6, 285, 'stepSnow', 0.42)], ['stepSand', 'In sand', rep(6, 285, 'stepSand', 0.42)]]],
  ['The Golem', [['mechStep', 'Its steps', rep(4, 460, 'mechStep', 0.8)], ['slam', 'Its fists come down', rep(1, 0, 'slam', 1)], ['golemHit', 'You hit its stone', rep(3, 480, 'golemHit', 0.9)]]],
];
const ALL = LIST.flatMap(g => g[1]), KEY = 'hearthenfell.sound.picks', Made = new Map(); let picks = {}, far = false, turn = 0;
try { picks = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* kept only while the page is open, then */ }
// four recordings of a version, as loud as the game's own
async function ready(name, v) {
  if (!v) return null; const k = name + v; if (Made.has(k)) return Made.get(k); if (!SOUND_TEST.TAKES.get(name)) { play(name, 0.0101); for (let i = 0; i < 80 && !SOUND_TEST.TAKES.get(name); i++) await wait(25); }
  const own = SOUND_TEST.TAKES.get(name), level = own ? loudest(own[0].getChannelData(0), own[0].sampleRate) : 0.2, L = []; for (let i = 0; i < 4; i++) { const { y, sr } = made(name, v, level), b = new AudioBuffer({ length: y.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(y, 0); L.push(b); }
  Made.set(k, L); return L;
}
const use = async (name, v) => { const L = await ready(name, v); if (L) OTHER.set(name, L); else OTHER.delete(name); };
const begin = () => new Promise(r => { if (soundOn()) return r(); unlockAudio(r); setTimeout(r, 600); });
async function hear(steps, mine) { for (const [gap, name, vol, away] of steps) { if (gap) await wait(gap); if (mine !== turn) return; const d = away ?? (far ? 0.75 : 0); play(name, vol * (1 - d * 0.62), d ? 0.35 : 0, d); } }
async function listen(name, v, b) { const mine = ++turn; for (const q of document.querySelectorAll('.on')) q.classList.remove('on'); b.classList.add('on'); await begin(); await use(name, v); if (mine !== turn) return; const steps = ALL.find(s => s[0] === name)[2]; await hear(steps, mine); await wait(500); if (mine === turn) b.classList.remove('on'); }
// a bit of a match with what's been picked (the game's own where nothing is)
const SCENE = [...rep(5, 285, 'stepGrass', 0.42), [350, 'chop', 0.9], [480, 'chop', 0.9], [480, 'chop', 0.9], [420, 'timber', 1], [1100, 'place', 0.9], [400, 'place', 0.9], [500, 'bow', 0.5, 0.75], [260, 'thunk', 0.6], [300, 'stepDirt', 0.42], [230, 'stepDirt', 0.42], [230, 'stepDirt', 0.42], [250, 'swing', 0.7], [110, 'hit', 0.9], [420, 'swing', 0.7], [110, 'armor', 0.9], [330, 'hitMe', 1], [450, 'heavy', 0.8], [330, 'hit', 0.9], [600, 'mechStep', 0.8, 0.75], [460, 'mechStep', 0.8, 0.5], [460, 'mechStep', 0.8, 0.25], [500, 'slam', 1], [180, 'splinter', 0.9]];
function draw() {
  const main = $('list'); main.textContent = '';
  for (const [title, L] of LIST) { const s = document.createElement('section'), h = document.createElement('h2'); h.textContent = title; s.append(h);
    for (const [name, words] of L) { const row = document.createElement('div'); row.className = 'row'; row.dataset.name = name; const t = document.createElement('p'); t.textContent = words; row.append(t);
      for (const v of [0, 1, 2, 3]) { const c = document.createElement('div'), b = document.createElement('button'), p = document.createElement('button'); c.className = 'cell'; b.className = 'hear'; b.textContent = v ? String(v) : 'Now'; b.setAttribute('aria-label', `Listen: ${words}, ${v ? 'version ' + v : 'as it is now'}`); b.onclick = () => listen(name, v, b); p.className = 'pick'; p.dataset.v = v; p.textContent = 'Pick'; p.setAttribute('aria-label', `Pick ${v ? 'version ' + v : 'the one there is now'} for: ${words}`); p.onclick = () => choose(name, picks[name] === v ? undefined : v); c.append(b, p); row.append(c); }
      const c = document.createElement('div'), n = document.createElement('button'); c.className = 'cell none'; n.className = 'pick'; n.dataset.v = 'none'; n.textContent = 'None are good'; n.onclick = () => choose(name, picks[name] === 'none' ? undefined : 'none'); c.append(n); row.append(c); s.append(row); }
    main.append(s); }
  mark();
}
function choose(name, v) { if (v === undefined) delete picks[name]; else picks[name] = v; try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch (e) { /* fine */ } mark(); }
const text = () => 'My sound picks: ' + ALL.map(([n, words]) => `${words}: ${picks[n] === undefined ? 'not picked' : picks[n] === 'none' ? 'none are good' : picks[n] === 0 ? 'keep the one now' : picks[n]}`).join('; ') + '.' + ($('note').value.trim() ? ' Also: ' + $('note').value.trim() : '');
function mark() { for (const r of document.querySelectorAll('.row')) for (const p of r.querySelectorAll('.pick')) { const on = String(picks[r.dataset.name]) === p.dataset.v; p.classList.toggle('mine', on); p.setAttribute('aria-pressed', on); if (p.dataset.v !== 'none') p.textContent = on ? 'Picked' : 'Pick'; } const n = ALL.filter(([k]) => picks[k] !== undefined).length; $('count').textContent = `${n} of ${ALL.length} picked`; $('out').value = text(); }
$('far').onclick = () => { far = !far; $('far').textContent = far ? 'Far away' : 'Right beside you'; $('far').setAttribute('aria-pressed', far); };
$('scene').onclick = async () => { const mine = ++turn; await begin(); $('scene').classList.add('on'); for (const [n] of ALL) await use(n, picks[n] === 'none' ? 0 : picks[n] || 0); await hear(SCENE, mine); await wait(700); $('scene').classList.remove('on'); };
$('copy').onclick = async () => { $('out').value = text(); let ok = false; try { await navigator.clipboard.writeText(text()); ok = true; } catch (e) { $('out').focus(); $('out').select(); try { ok = document.execCommand('copy'); } catch (q) { /* by hand, then */ } } $('copied').textContent = ok ? 'Copied. Paste it in the chat.' : 'Select the text below, copy it, and paste it in the chat.'; };
$('note').oninput = () => { $('out').value = text(); }; draw(); window.PAGE = { Made, OTHER, ready, picks: () => picks, ALL, A };
