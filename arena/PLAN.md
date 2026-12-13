# Arena (working title) · the plan

An Inspirapixel game. Top-down pixel-art PvP battle royale inspired by the Hunger Games, drawn in Olympus Hunt's style.
**It's a mobile game first**: built in the browser, shipped as an Android app (Capacitor), then online (Cloudflare Durable Objects).
Greek in flavour (names, places, city-states, the laurel), but not about gods: it must not feel like another Olympus Hunt.
"arena" is the placeholder name in code until the game has a real one (ideas: Last Laurel, Agon, Laurel Royale, Fogbound).

## Milestones

| # | What | Proves |
|---|------|--------|
| **1** | **Offline prototype in the browser: you against bots on one small map** | **Is the combat fun?** |
| 2 | Android app through Capacitor (same page inside an app shell, touch controls already built) | It plays well on a phone |
| 3 | Online matches: one Durable Object runs each match, bots fill empty slots | It works with real people |
| 4 | Content: danger zones (crypts, fog marshes, dungeons), more sponsors, cosmetics, accounts | It's a game people come back to |

### Milestone 1, what this session builds

The must-haves, so combat can be judged:
- One generated map (meadows, forest, rocks, ponds, ruins, bushes to hide in) with the **Cornucopia** in the middle.
  Everyone starts on a pedestal around it; after a countdown you choose: rush the good loot, or run for the woods.
- You against 5 bots (the number is a setting). Bots play by exactly the same rules you do.
- Weapons found only in the match: fists, dagger, sword, spear, axe, bow, in four rarities. Two weapon slots.
- Dash (with a split second where you can't be hit), health + armor, herbs and ambrosia to heal (healing takes time).
- Chests to open, loot on the ground, everything you carry drops when you die.
- The fog closing in as a shrinking ring, in stages.
- **Touch controls first** (phone held sideways): left thumb moves, right thumb aims and attacks (a tap auto-aims), thumb-sized
  buttons for dash, swap, heal, use and shipments. Keyboard + mouse and keyboard-only also work, for testing on a laptop.
- HUD: health, armor, weapons, minimap, kill feed, players left. Results screen with your stats. Watch the rest after you die.
- Sounds made in code, screen shake, hit flashes, damage numbers.
- A **Playtest** panel to change the important numbers without touching code (players, bot skill, fog speed, and more).

Pulled forward from the full vision (you said to go further if I could), each one small and switchable:
- **Favor** from kills, chests and bounties; **shipments** bought with Favor: a blue lightning beam marks the spot ~30s
  before the drop, the crate takes 3s to open, and anyone can steal it.
- **Sponsors** are Greek city-states (as in the ancient Olympics, you compete for a city): Sparta, Athens, Crete, Thessaly,
  Epidaurus, Corinth. Pick one before the match for a passive bonus that also changes what your shipments hold.
- The **Feast** halfway through: a call to the Cornucopia, where the best loot appears.
- **Bounty**: whoever leads in kills wears a crown and is worth extra Favor.
- **Duos** (you and a bot teammate) as a mode switch.

Left for later on purpose: danger zones and monsters, dungeons, accounts, cosmetics, music.

## The full vision, and where each part plugs in

| Feature | Where it goes in the design |
|---|---|
| Solos and duos, 40–50 players (a config value) | Every fighter has a `team`. Solo is a team of one. The match is won by the last team standing. `CONFIG.match.players` and `teamSize`. Bots fill every slot no person takes. |
| Smart bots fill open slots | Bots are "players without hands": they read the match and press the same buttons a person does (see Decision 2). The same code runs bots on the server later. |
| Sponsors (city-states), passive bonus, change shipment contents | `SPONSORS` table in `shared/data.js`: each has stat bonuses and its own shipment loot weights. |
| Favor from kills, bounties, secret chests, dungeons | `CONFIG.favor`: an amount per source. Dungeons and secret chests add new sources, same mechanism. |
| Shipments, beam ~30s before, 3s to open, anyone can steal | `shared/match.js`, the drop's life: beam, strike, crate, opening. Timings in `CONFIG.shipment`. |
| Danger zones (undead crypts, fog marshes, dungeons), fighting monsters pings your location | The map generator places zones; monsters will be fighters on a "monsters" team with their own brain. The ping is a match event every client draws on its minimap. |
| Fog spreads inward as the closing ring | `CONFIG.ring.stages`: wait, shrink, damage per stage. |
| The Feast at the centre mid-match | `CONFIG.feast`; the ring is kept over the centre until the Feast is over. |
| Gear only in a match, only cosmetics carry over | The match starts everyone empty-handed and nothing from it is saved except stats. Cosmetics will be a separate profile that never touches match rules. |
| Android app (Capacitor) | The build makes one self-contained page. Capacitor wraps exactly that page. Touch controls are already built. |
| Online on Durable Objects | One Durable Object per match runs `shared/` (the rules + bots) 20–30 times a second, takes each player's buttons over a WebSocket, and sends back what changed. The browser keeps drawing the same way. |

## How the project is laid out

```
arena/
  PLAN.md            this file
  NOTES.md           how to build, test and tune, and where things stand
  build.mjs          joins the source files into one playable page (needs only Node, no installs)
  package.json       names the project and its three commands (build, test, play); no packages yet
  wrangler.jsonc     Cloudflare settings for when it goes on a website (serves public/)
  public/index.html  the built game: open it in a browser, upload it anywhere, wrap it in Capacitor
  src/
    shared/          THE RULES. No drawing, no keyboard, no sound. Runs in the browser now, on the server later.
      config.js        every number worth tuning, in one place
      rng.js           seeded random numbers
      util.js          small maths helpers
      data.js          weapons, items, rarities, sponsors, loot tables, bot names
      map.js           builds the map from a seed
      physics.js       moving and bumping into things, line of sight
      match.js         one match: start, one tick, the ring, loot, deaths, the winner
      combat.js        swings, arrows, damage, dashes, healing, deaths, Favor, the crown
      loot.js          what chests and shipments hold, and scattering items on the ground
      bots.js          bot brains: look at the match, decide which buttons to press
      path.js          route-finding for bots
    client/          THE SCREEN. What one person sees, hears and touches.
      main.js          starts everything, runs the loop
      input.js         keyboard, mouse and touch turned into buttons
      art.js           pixel sprites as text grids (Olympus Hunt style)
      terrain.js       paints the ground once, in pieces
      render.js        draws the world every frame
      hud.js           health, weapons, minimap, kill feed
      menus.js         title, playtest settings, sponsor pick, results, pause
      audio.js         sound effects made in code
      font.js          tiny pixel letters for name tags and damage numbers
    page/            the HTML and CSS around the game, and the two pixel fonts (built into the page)
  test/
    sim_check.mjs    plays many bot-only matches with no screen, checks the rules hold, reports balance numbers
    play_check.mjs   opens the built page in a headless browser, plays a bit, takes screenshots
```

## The decisions, in plain words

1. **The rules and the screen are kept apart.** Everything under `shared/` decides what happens; everything under `client/`
   only shows it. The rules never draw anything or read the keyboard. That's what lets the exact same rules run on a
   Cloudflare server for online play without rewriting the game.

2. **Everyone plays through the same buttons.** Each tick, every fighter gets a small list of buttons: which way to move,
   where to aim, attack, dash, use, swap, heal, call a shipment. Your buttons come from the keyboard or the screen, a
   bot's come from its brain, and online a player's come over the internet. The rules can't tell the difference, so
   bots can't cheat and adding online players later changes nothing in the rules.

3. **Fixed ticks and seeded randomness.** The match moves forward in fixed steps (60 a second), and every random thing
   (the map, the loot, the fog's next circle) comes from the match's own seed instead of the browser's dice. The same seed and the
   same buttons always play out the same match. Online, the server and every phone build the same map from a short
   number instead of downloading it, and a bug can be replayed exactly.

4. **The match is plain data.** Positions, health and loot are just numbers and lists, so a server can send them over the
   internet as they are.

5. **The rules announce what happened.** A hit, a death, a chest opening or a beam appearing goes out as a small message
   ("event"). The screen turns events into sounds, sparks and kill-feed lines. Online, the server sends the same events.

6. **Content is data.** Weapons, items, sponsors and loot tables are tables in `shared/data.js`. A new weapon is a new
   row plus a drawing, not new game logic.

7. **One file of numbers.** Speeds, damage, the fog's timing and Favor prices are all in `shared/config.js`. The
   Playtest panel changes the most important ones from inside the game.

8. **One page, no installs.** The source is split into small files so it's easy to work on, and `node build.mjs` joins
   them into one page. That page runs offline, on any website, as a Claude artifact, and inside Capacitor. It needs no
   npm packages until Milestone 2 (Capacitor itself is installed then).

9. **Phone first.** Everything is sized for thumbs on a phone held sideways; the screen never depends on a mouse
   hovering. Nothing loads from the internet to play, so the app works offline.

10. **Crisp pixels on every screen.** The game picks a whole-number zoom for your screen, so every art pixel is a
   perfect square on a laptop and on a phone, and the view stays about 16 by 30 tiles. Online matches will lock the
   view size so a wide screen sees no further than a phone.

## Things to decide later (not blocking)

- The game's real name ("arena" in code until then).
- Portrait play: the prototype asks you to turn the phone sideways (no forced lock); the app can lock it.
- Revives in duos, or whether dead stays dead (prototype: dead is dead).
- Whether arrows are limited (prototype: unlimited).
- What cosmetics exist and how they're earned.
