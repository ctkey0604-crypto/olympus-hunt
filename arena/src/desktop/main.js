// THE WINDOWS GAME: the same game, with its own graphics hooked in before it starts.
import { Gfx } from './gfx.js';
import { } from '../client/main.js';
import { Birds } from '../client/birds.js';
import { Straight } from '../client/body.js';
Birds.on = true; Straight.on = false;                     // (the web version has no birds; and arms have to be pictures here, geo.js)
if (!Gfx) throw new Error('no graphics');
