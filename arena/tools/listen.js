// The game's sounds and music, for tools/record_music.mjs (bundled the same way as the game).
import { A, wire, recordSound, SOUNDS, play, hit, noise } from '../src/client/audio.js';
import { stream, LENGTH } from '../src/client/music.js';
window.LISTEN = { A, wire, recordSound, SOUNDS, play, hit, noise, stream, LENGTH };
