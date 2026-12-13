# Arena (working title) · notes

Updated 13 Dec 2026, version **0.1**: Milestone 1, the offline prototype. `PLAN.md` (same folder) has the vision,
the milestones and why the code is shaped the way it is. This file is how to work on it.

## Where things stand

- **Playable**: you against bots on a generated map, in any browser, with touch, mouse or keyboard. One page:
  `public/index.html` (246 KB, fonts included, needs no internet).
- **Built so far**: the Cornucopia start on pedestals, 6 weapons x 4 rarities, dash with a moment you can't be hurt, armor and
  heals, chests, the closing fog in 5 stages, bushes to hide in, Favor, shipments with the blue beam (anyone can steal one),
  six city-state sponsors, the Feast, the crowned kill leader, Solos and Duos, 6 to 48 players, three bot skills,
  watching the rest after you fall, results and records, pause, sound effects.
- **Not built yet** (on purpose): danger zones and monsters, dungeons and secret chests, revives in Duos, accounts,
  cosmetics, music, the Android app, online play.
- **Not on any website yet.** Nothing in this folder changes Olympus Hunt or Brick & Coin.

## Playing it

- Open `public/index.html` in a browser (double-click works), or the private Claude artifact made from it.
- The **Playtest** tab on the title screen changes players (6/12/24/48), Solos/Duos, bot skill, fog speed, the beam
  time, run speed, damage and how fast dash recharges. Choices are saved in that browser.

## Changing it

1. Edit files in `src/`. The rules are in `src/shared/` (no drawing, no keyboard: this part will run on the server
   later); everything you see and hear is in `src/client/`; the HTML and CSS around the game are in `src/page/`.
2. `node build.mjs` joins them into `public/index.html` (and `dist/artifact.html`, the same page for a Claude artifact).
3. `node test/sim_check.mjs` plays about 110 bot-only matches with no screen (10 seconds) and checks the rules: nobody
   in a wall, every team placed once, the same seed replays the same match, no stuck bots. It also prints the
   balance report below. `node test/sim_check.mjs quick` runs a handful.
4. `node test/play_check.mjs` opens the built page in a headless browser on a laptop-sized screen and a phone held
   sideways, plays a little, checks for errors, and saves screenshots in `test/shots/` (not committed).

Rules for the source, so the build stays simple (it explains itself if broken):
imports on one line (`import { a, b } from './file.js';`); export only with `export function`, `export const`,
`export class` or `export { a, b }`; never `export let`. **Rules code must never use `Math.random()` or the clock**:
use `rnd(m)` from `shared/rng.js`, or the same seed stops giving the same match (the sim check catches this).

## Tuning: which number does what

Everything is in `src/shared/config.js` (match, map, fighter, ring, favor, shipment, feast, bots) and
`src/shared/data.js` (weapons, rarities, items, sponsors, loot tables).

- **Weapons** (`WEAPONS` in data.js): `dmg` per hit, `reach` in pixels (a tile is 16), `arc` (how wide, in radians:
  3.14 is a half circle), `windup` (the warning before it lands, when an opponent can dash away), `recover` (when
  you're open after), `moveMul` (walking speed while swinging), `knock`. The bow: `minDmg`/`maxDmg` for a tap or a
  full draw, `drawTime`.
- **Time to kill** is the big one for fun. At the moment a common sword does 18 per hit roughly every half second, so
  an unarmored fighter at 100 health falls in about 2.5 seconds of steady hits; armor (up to 100 more) makes that up to
  5. The Playtest "Damage" setting scales every hit (0.8, 1, 1.25).
- **Dash**: `fighter.dashTime` (the window you can't be hurt), `dashCooldown`, `dashSpeed`.
- **Fog**: `ring.stages`, each a wait, a shrink, the size it shrinks to and the damage per second outside it. Bigger
  matches stretch it automatically (`makeConfig`).
- **Favor and shipments**: `favor.kill` / `chest` / `bountyPerKill`, `shipment.cost`, `beamTime`, `openTime`,
  `strikeDamage`. What a sponsor's shipment holds: `SPONSORS[...].ship` in data.js.
- **Bots**: `bots.skills` (reaction time, aim error, how often they dodge, how far they draw a bow, how aggressive).
  Their brains are in `shared/bots.js`.

## Balance report (`node test/sim_check.mjs`, bots only, 13 Dec)

| Match | Length | Kills by weapon |
|---|---|---|
| 6 players | ~60 s (27–118) | sword 32%, axe 24%, spear 21%, dagger 12%, bow 9% |
| 12 players | ~100 s | spear 26%, sword 25%, axe 20%, fists 12%, dagger 10%, bow 7% |
| 48 players | ~3 min | axe 24%, fists 22% (the Cornucopia bloodbath), sword 16%, spear 16%, bow 13% |

Bots are poor archers, so bows look weak here; with a mouse or a finger, people may find them strong. With you in the
match these numbers shift. Treat them as a baseline to compare against after a change, not as targets.

## What to watch for while playtesting ("is it fun?")

- Do fights last long enough to react (dash out of an axe, back off and heal), or are they over before you understand them?
- Is any weapon the obvious best pick? Is the bow worth carrying?
- Is the Cornucopia rush worth the risk, or is running always better?
- Do shipments start fights, or does the caller just get free loot?
- Does the fog push people together at the right pace, or is there long empty wandering?
- On the phone: can you dodge, aim and heal comfortably with two thumbs?

## Next (Milestone 2 onward)

- **Android (Capacitor)**: `npm init`, add Capacitor, point it at `public/`, lock landscape in the app, test on a device.
  Nothing in the game needs changing for that: it's one offline page with touch controls.
- **Online (Durable Objects)**: one Durable Object per match runs `src/shared/` 20–30 times a second with real players'
  buttons arriving over WebSockets and bots for the rest; phones send buttons and draw what comes back. Things to do
  then: send only what each player may see (nobody gets the position of someone hidden in a bush), lock the view size so
  a wide screen sees no further, and move the "hit pause" effect (`G.hitstop` in `client/main.js`) to the screen only.
- `wrangler.jsonc` here is ready to serve `public/` as a static site when wanted (a new Worker with root directory `arena`).

## Rules for working on this (from the owner's other projects)

- Ask before pushing to `main`. This session's work is on the branch `claude/pensive-lamport-hycwyu`.
- Commits use Claude's identity. One commit for `src/` (+ tests, notes), one for the built `public/index.html`.
- Don't touch Olympus Hunt (repo root `public/`, `src/`, `wrangler.jsonc`, `game-src/`) or Brick & Coin.
- Anything visual: look at a screenshot before calling it done (`test/play_check.mjs`).
