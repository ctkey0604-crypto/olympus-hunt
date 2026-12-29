// The sounds of foley.js, and of wild.js what the web version has (no birds), worked out on a thread of their own, so the game's pictures never wait for them (audio.js, aside). build.mjs puts this in the page as text.
import { FOLEY, made } from './foley.js';
import { WILD, wildSamples } from './wild.js';
for (let i = 0; i < 4; i++) for (const name in FOLEY) { const { y, sr } = made(name), own = y.slice(); postMessage({ name, y: own, sr }, [own.buffer]); }
for (let i = 0; i < 2; i++) for (const wild of ['crickets', 'trill', 'leaves', 'gale', 'frogs', 'wolf']) if (!i || !WILD[wild].loop) { const { y, sr } = wildSamples(wild); postMessage({ wild, y, sr }, [y.buffer]); }
postMessage({ done: true });
