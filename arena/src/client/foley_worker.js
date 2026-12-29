// What a helper on another core does (helpers.js): one sound at a time, of foley.js or wild.js, as it's asked for. build.mjs puts this in both pages as text.
import { made } from './foley.js';
import { wildSamples } from './wild.js';
onmessage = e => { const j = e.data, { y, sr } = j.wild ? wildSamples(j.wild) : made(j.foley), own = y.slice(); postMessage({ y: own, sr }, [own.buffer]); };
