// The game's sounds and music, for tools/record_music.mjs (bundled the same way as the game).
import { A, wire, recordSound, SOUNDS } from '../src/client/audio.js';
import { stream, LENGTH } from '../src/client/music.js';
window.LISTEN = { A, wire, recordSound, SOUNDS, stream, LENGTH };
