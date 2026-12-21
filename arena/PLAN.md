# Hearthenfell · the plan

An Inspirapixel game, **mobile first**: built in the browser, shipped as an Android app (Capacitor), then online
(Cloudflare Durable Objects). Same font and pixel-art style as Olympus Hunt, but its
own thing: **colors v colors**. Teams are Red, Blue, Yellow (and Purple with four); no Greek theme, no gods. Each
team's Hearth burns in its colour. The game is called **Hearthenfell** (renamed 14 Dec 2026 from Hearthfall, whose .com was taken); "arena" stays as the folder
and code name.


Decisions log: the Greek theme was dropped (Dec 2026) because it felt like an Olympus Hunt sequel; teams became
plain colours, bots got short plain names, Greek fire became firebombs, the marble Agora became a grey stone plaza.

## The game, in one breath

Quick team matches you can drop into and out of. Three teams (2-4 is a setting) of six, each with a fort on its
own side of the map. **Points win**: 1 for a kill, 25 for putting out an enemy Hearth; the first team to 100 wins, or the team ahead after
30 minutes.
Fallen fighters come back at their team's **Hearth** a few seconds later; destroy a team's Hearth and they come back
at a far camp, slower, until it relights. Chop trees and break rocks for wood and stone, **build** walls, doors and
arrow slits round your fort; burn the enemy's down with **firebombs**. Coins from kills and chests buy **shipments**:
a supply crate flung in by catapult (a shadow and a ring show where it lands; don't stand under it). Trees fall and
rocks crumble when you've taken everything from them, and grow back a few minutes later. Rolling (a moment nothing can hurt you), sprinting and a stamina bar
in the style of Monster Hunter.

**Seats, not players.** Every fighter is a seat on a team. A person can join mid-match and take a bot's seat, or
leave and a bot carries on in their place. Real players are kept together: the same match first, then the same team;
only the overflow goes to rivals (to the team with the fewest real players). Bots fill every other seat and get
sharper the more real players they face.

## How we got here (decisions you made)

- 13 Dec, v0.1: a Hunger Games style battle royale (Cornucopia start, closing fog).
- Same day: ditched the bloodbath start and the battle royale; tried extraction, ditched that too.
- Chose: quick respawning team matches in the spirit of Wardogs (join in progress, seats taken over by bots) but
  with our own scoring (kills only), Rust-style base building, three teams, 18 players, a bigger map, sprint and roll
  with stamina, coins instead of Favor, less clutter, smarter bots, whole-body attack animations.

## Milestones

| # | What | Status |
|---|------|--------|
| 1 | Offline prototype: you and bots in the browser | done |
| 2 | Android app (a plain web view app, not Capacitor: see `android/README.md`) | started 20 Dec, paused |
| 3 | Online matches: one Durable Object per match, matchmaking that keeps real players together | **live since 16 Dec** (see `NOTES.md`) |
| 4 | Content and polish: more pieces (spikes, gates, towers), cosmetics, more maps, accounts | cosmetics, friends, spells and stone walls done; more maps and progress on the account later |

## How the project is laid out

```
arena/
  PLAN.md            this file
  NOTES.md           how to build, test and tune, and where things stand
  build.mjs          joins the source files into one playable page (needs only Node, no installs)
  package.json       names the project and its commands; no packages yet
  wrangler.jsonc     Cloudflare settings for when it goes on a website (serves public/)
  public/index.html  the built game: open it in a browser, upload it anywhere, wrap it in Capacitor
  src/
    shared/          THE RULES. No drawing, no keyboard, no sound. Runs in the browser now, on the server later.
      config.js        every number worth tuning, in one place, and the Playtest settings
      data.js          weapons, items, building pieces, teams, loot tables, bot names
      map.js           builds the map from a seed: forts, the stone plaza in the middle, ruins, groves, ponds, roads
      match.js         one match: setup, one tick, respawns, chests, shipments, the score and the end
      combat.js        swings, arrows, rolls, sprint and stamina, healing, firebombs, damage, kills
      build.js         building pieces, damaging them, the Hearth going out
      seats.js         who plays which seat: real players together, bots for the rest
      bots.js          bot brains: builders, guards, fighters, raids, rolls
      physics.js       moving and bumping, line of sight, doors only your team walks through
      path.js          route-finding for bots
      net.js           what goes over the wire: only what changed, and each player's line of buttons
      loot.js · rng.js · util.js · events.js · chat.js · progress.js · nature.js · follow.js · autobuild.js
    client/          THE SCREEN. What one person sees, hears and touches.
      main.js · input.js · render.js · body.js (the fighters' frames) · art.js · terrain.js · hud.js
      menus.js · lobby.js · font.js · sheet.js (a picture of every frame, for checking art)
      audio.js (every sound, made in code) · music.js · parts.js (particles, flames)
      online.js (rooms, friends, invites) · netplay.js (hides lag in an online match) · start.js · guide.js · chatbox.js
    page/            the HTML, the CSS and the two pixel fonts
  test/              sim_check.mjs (rules, balance), play_check.mjs (the real page on a laptop and a phone)
  tools/             sprite_sheet.mjs (draws every fighter frame big)
```

## The decisions underneath, in plain words

1. **The rules and the screen are kept apart.** `shared/` decides what happens; `client/` only shows it. The same
   rules will run on a Cloudflare server for online play without rewriting the game.
2. **Everyone plays through the same buttons** (move, aim, attack, roll, sprint, use, swap, heal, build, fire, call).
   Yours come from the screen, a bot's from its brain, an online player's over the internet. That's also what makes a
   seat changing hands mid-match trivial.
3. **Fixed ticks and seeded randomness.** Same seed and same buttons, same match: the server and every phone agree,
   and bugs can be replayed exactly.
4. **The match is plain data**, sent as is; **the rules announce what happened** as events for sounds and sparks.
5. **Content is data**: weapons, pieces, loot and teams are rows in `shared/data.js`.
6. **One file of numbers** (`shared/config.js`), and a Playtest panel to change the big ones in the game.
7. **One page, no installs**, crisp pixels at a whole-number zoom on every screen, phone first.

## Online play (the vision, Dec 2026; built and live since 16 Dec: how it works now is in `NOTES.md`)

What players get: a Fortnite-style lobby (you on show, friends standing beside you), a Customize area (name, body,
skin, hair style and colour, eyes, outfit colour), friends and invites, all on your InspiraPixel account (the same
one as Olympus Hunt). In a match your tunic shows your team's colour and your outfit colour goes on the trim.

Built so far (works offline): the lobby screen, Customize (saved on the device), your look and name in matches,
bots with varied looks, and a Friends panel that explains what's coming. The look is a few numbers (indexes into
`CUSTOM` in shared/data.js), so a server can check it and an account can store it.

How the online part will work, step by step:
1. **Sign in, profile.** Olympus Hunt's server (Cloudflare Worker + D1 database, root `src/index.js`) already has
   InspiraPixel accounts: register, login, sessions, password reset. Hearthenfell uses the same accounts; your name
   and look are saved to the account (a small JSON profile), so they follow you to any device.
2. **Parties and invites.** A Party (a Durable Object, like Olympus Hunt's rooms) per group, up to a team's size,
   joined by a 5-letter code or an invite link (`?join=CODE`, as Olympus Hunt does). The leader presses Play; the
   whole party goes into one match on one team (the seat rules in `shared/seats.js` already keep people together).
3. **Friends.** Two small tables (friends, friend requests); add by name, accept or decline; see who's online and
   invite them straight into your party.
4. **The match server.** A Match (Durable Object) runs the same rules the browser runs now (`src/shared`: plain data,
   no drawing, the same seed gives the same match). Each player's browser sends its buttons (the same input object
   bots use) about 20 times a second; the server sends back what changed about 15 times a second; browsers smooth
   other players' movement and move their own at once. Join in progress, leave anytime (a bot takes the seat).
5. **Matchmaking.** Fill open matches first (people together, bots for the rest), start new ones as needed.
6. **The Android app** (Capacitor) gets all of this for free: it's the same page.

To decide before step 1: where Hearthenfell lives (alongside Olympus Hunt on the same site and server, sharing
sign-in directly, or its own site that checks the same accounts).
- The name: Hearthenfell (chosen 14 Dec 2026; buy hearthenfell.com, and hearthenfall.com to be safe). Before that, Hearthfall. Checked 14 Dec 2026: hearthfall.com and hearthfall.net are registered
  (by others); hearthfallgame.com, playhearthfall.com and gethearthfall.com were free. Other small games use the
  name (an upcoming Steam game "HearthFall", several itch.io projects), so a trademark check is worth doing before
  launch.

